import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const API_BASE = (process.env.E2E_API_URL || "http://localhost:5000").replace(/\/$/, "");

function attachRuntimeMonitors(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("response", (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });

  return () => {
    expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toEqual([]);
    expect(serverErrors, `5xx responses: ${serverErrors.join("; ")}`).toEqual([]);
  };
}

async function loginAsCreator(page: Page) {
  await page.goto("/login");
  await page.getByRole("button", { name: /Creator/i }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Notifications")).toBeVisible({ timeout: 25_000 });
}

async function getApiAccessToken(page: Page, identifier: string, password: string): Promise<string> {
  const res = await page.request.post(`${API_BASE}/api/auth/login`, {
    data: { identifier, password },
  });
  expect(res.status()).toBe(200);
  const json = await res.json();
  return json.accessToken as string;
}

test.describe("VidPulse End-to-End Verification", () => {
  test("1. Login quick-fill, Hybrid Auth persistence across reload, and live SSE indicator", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    // Wait for live SSE connection indicator (green dot with title "Real-time SSE connected")
    await expect(page.locator('[title="Real-time SSE connected"]')).toBeVisible({ timeout: 25_000 });

    await page.reload();
    await expect(page.getByRole("link", { name: "Subscriptions" })).toBeVisible();
    await expect(page.getByRole("link", { name: "History" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Playlists" })).toBeVisible();
    assertClean();
  });

  test("2. Subscriptions Feed updates on subscribe and unsubscribe (plus /watch/:id rewrite)", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    // Also verifies /watch/1 server rewrite to /watch/index.html
    await page.goto("/watch/1");
    const subBtn = page.getByRole("button", { name: /^Subscribe$|^Subscribed$/ });
    await expect(subBtn).toBeVisible();

    const wasSubscribed = (await subBtn.textContent())?.includes("Subscribed") ?? false;
    if (!wasSubscribed) {
      await subBtn.click();
      await expect(page.getByRole("button", { name: "Subscribed" })).toBeVisible();
    }

    await page.goto("/subscriptions");
    await expect(page.getByRole("heading", { name: "Subscriptions" })).toBeVisible();
    await expect(page.getByText(/Last To Take Hand Off Jet/i)).toBeVisible();

    // Unsubscribe to leave clean state
    await page.goto("/watch?id=1");
    await page.getByRole("button", { name: "Subscribed" }).click();
    await expect(page.getByRole("button", { name: "Subscribe", exact: true })).toBeVisible();
    assertClean();
  });

  test("3. Watch History persists to DB and supports removal/clear", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    await page.goto("/watch?id=2");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(800);

    await page.goto("/history");
    await expect(page.getByRole("heading", { name: "Watch History" })).toBeVisible();
    await expect(page.getByText(/Full Stack Web Development/i)).toBeVisible();

    await page.reload();
    await expect(page.getByText(/Full Stack Web Development/i)).toBeVisible();

    await page.getByRole("button", { name: "Clear All History" }).click();
    await expect(page.getByText("Your watch history is empty")).toBeVisible();
    assertClean();
  });

  test("4. Watch Later and Custom Playlists CRUD flow", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    await page.goto("/watch?id=1");

    const wlBtn = page.getByRole("button", { name: /Watch Later/i });
    const alreadyInWl = (await wlBtn.textContent())?.includes("In Watch Later") ?? false;
    if (!alreadyInWl) {
      await wlBtn.click();
      await expect(page.getByRole("button", { name: "In Watch Later" })).toBeVisible();
    }

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByPlaceholder("New playlist name...").fill("E2E Playlist");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByRole("button", { name: "E2E Playlist" })).toBeVisible();
    await page.keyboard.press("Escape").catch(() => {});

    await page.goto("/playlists");
    await expect(page.getByRole("heading", { name: /Playlists/i })).toBeVisible();

    await page.getByRole("button", { name: /Watch Later/i }).first().click();
    await expect(page.getByText(/Last To Take Hand Off Jet/i)).toBeVisible();

    await page.getByRole("button", { name: /E2E Playlist/i }).click();
    await expect(page.getByText(/Last To Take Hand Off Jet/i)).toBeVisible();
    await page.getByRole("button", { name: "Delete Playlist" }).click();
    await expect(page.getByRole("button", { name: /E2E Playlist/i })).toHaveCount(0);

    await page.goto("/watch?id=1");
    await page.getByRole("button", { name: "In Watch Later" }).click();
    await expect(page.getByRole("button", { name: "Watch Later", exact: true })).toBeVisible();
    assertClean();
  });

  test("5. Video upload (Azure Blob / Local) + HTTP 206 Byte-Range streaming or HLS", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);
    const token = await getApiAccessToken(page, "johan@gmail.com", "johan123");

    const sampleDir = path.resolve("test-results");
    fs.mkdirSync(sampleDir, { recursive: true });
    const sampleMp4 = path.join(sampleDir, "sample.mp4");

    try {
      execFileSync("ffmpeg", [
        "-y",
        "-f", "lavfi", "-i", "testsrc=duration=2:size=640x360:rate=24",
        "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
        "-t", "2",
        "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-c:a", "aac",
        sampleMp4,
      ], { stdio: "pipe" });
    } catch {
      // Minimal valid MP4 header ('ftypmp42') fallback if local test runner lacks ffmpeg
      fs.writeFileSync(
        sampleMp4,
        Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00, 0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d])
      );
    }

    await page.goto("/studio/upload");
    await page.getByPlaceholder("How to build Vertical Slices in .NET 10").fill("E2E Cloud Stream Test Video");
    await page.getByPlaceholder("Describe your video...").fill("Automated Playwright test for Azure Blob upload and streaming.");

    const fileInput = page.locator('input[type="file"][accept="video/*"]');
    await fileInput.setInputFiles(sampleMp4);

    const videoUrlInput = page.getByPlaceholder("https://www.youtube.com/watch?v=...");
    await expect(videoUrlInput).toHaveValue(/(^\/uploads\/videos\/|\.blob\.core\.windows\.net\/)/, { timeout: 30_000 });

    await page.getByRole("button", { name: "Publish Video" }).click();
    await page.waitForURL(/\/watch\/?(\?id=|\/)\d+/, { timeout: 25_000 });

    const match = page.url().match(/(?:\?id=|\/watch\/)(\d+)/);
    expect(match).not.toBeNull();
    const createdId = Number(match![1]);

    // Verify HLS resolves cleanly to either Ready (local ffmpeg) or Direct (Azure F1)
    let finalStatus = "";
    await expect.poll(async () => {
      const res = await page.request.get(`${API_BASE}/api/videos/${createdId}/hls-status`);
      const json = await res.json();
      finalStatus = json.status;
      return json.status;
    }, { timeout: 45_000, intervals: [1500] }).toMatch(/^(Ready|Direct)$/);

    // Verify HTTP 206 Byte-Range streaming endpoint works
    const rangeRes = await page.request.get(`${API_BASE}/api/videos/${createdId}/stream`, {
      headers: { Range: "bytes=0-15" },
    });
    expect([200, 206]).toContain(rangeRes.status());

    if (finalStatus === "Ready") {
      const manifestRes = await page.request.get(`${API_BASE}/api/videos/${createdId}/hls/master.m3u8`);
      expect(manifestRes.status()).toBe(200);
    }

    // Cleanup test video
    await page.request.delete(`${API_BASE}/api/videos/${createdId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assertClean();
  });

  test("6. Rate Limiting (429), Upload Hardening (400), and Forgot Password UI", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    const token = await getApiAccessToken(page, "johan@gmail.com", "johan123");

    // 1) Spoofed upload rejected with 400
    const badUploadRes = await page.request.post(`${API_BASE}/api/videos/upload?kind=video`, {
      headers: { Authorization: `Bearer ${token}` },
      multipart: {
        file: {
          name: "malware.exe",
          mimeType: "application/octet-stream",
          buffer: Buffer.from("MZ\x90\x00ThisIsNotAVideo"),
        },
      },
    });
    expect(badUploadRes.status()).toBe(400);

    // 2) Auth rate limiter returns 429 on isolated X-Forwarded-For IP
    let hit429 = false;
    let retryAfterHeader = "";
    for (let i = 0; i < 12; i++) {
      const res = await page.request.post(`${API_BASE}/api/auth/login`, {
        headers: { "X-Forwarded-For": "203.0.113.77" },
        data: { identifier: "nobody@example.com", password: "wrongpassword" },
      });
      if (res.status() === 429) {
        hit429 = true;
        retryAfterHeader = res.headers()["retry-after"] || "";
        break;
      }
    }
    expect(hit429).toBe(true);
    expect(retryAfterHeader).not.toBe("");

    // 3) Forgot Password flow renders & responds cleanly
    await page.goto("/forgot-password");
    await page.getByPlaceholder("you@example.com").fill("johan@gmail.com");
    await page.getByRole("button", { name: "Send Reset Link" }).click();
    await expect(page.getByText(/password reset link has been sent/i)).toBeVisible();
    assertClean();
  });

  test("7. Mobile responsive layout check (375x812)", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await loginAsCreator(page);

    await page.getByLabel("Toggle menu").click();
    await expect(page.getByRole("link", { name: "Subscriptions" })).toBeVisible();
    await page.getByLabel("Toggle menu").click();

    for (const route of ["/", "/subscriptions", "/history", "/playlists"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow detected on ${route}`).toBe(false);
    }
    assertClean();
  });

  test("8. Full 4-Role RBAC & UI Matrix (Guest, Creator, Moderator, Admin)", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);

    // A) GUEST ROLE: public feed & watch work, protected endpoints return 401
    await page.goto("/");
    await expect(page.getByRole("link", { name: /VidPulse/i }).first()).toBeVisible();
    for (const protectedPath of ["/api/auth/me", "/api/history", "/api/playlists", "/api/admin/users"]) {
      const res = await page.request.get(`${API_BASE}${protectedPath}`);
      expect(res.status(), `Guest must get 401 on ${protectedPath}`).toBe(401);
    }
    const guestComment = await page.request.post(`${API_BASE}/api/videos/1/comments`, {
      data: { content: "guest blocked" },
    });
    expect(guestComment.status()).toBe(401);

    // B) CREATOR (User) ROLE: can post comment & open /studio, blocked from /api/admin (403)
    const creatorToken = await getApiAccessToken(page, "johan@gmail.com", "johan123");
    const creatorAdminAttempt = await page.request.get(`${API_BASE}/api/admin/users`, {
      headers: { Authorization: `Bearer ${creatorToken}` },
    });
    expect(creatorAdminAttempt.status()).toBe(403);

    const createdCommentRes = await page.request.post(`${API_BASE}/api/videos/1/comments`, {
      headers: { Authorization: `Bearer ${creatorToken}` },
      data: { content: "RBAC E2E moderation test comment" },
    });
    expect(createdCommentRes.status()).toBe(201);
    const createdComment = await createdCommentRes.json();
    expect(createdComment.id).toBeGreaterThan(0);

    // C) MODERATOR ROLE (mary@gmail.com): UI login via Moderator Quick-Fill, blocked from /api/admin (403), CAN delete Creator's comment (200)
    await page.goto("/login");
    await page.getByRole("button", { name: /Moderator/i }).click();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByLabel("Notifications")).toBeVisible({ timeout: 25_000 });

    const modToken = await getApiAccessToken(page, "mary@gmail.com", "Mary@123");
    const modAdminAttempt = await page.request.get(`${API_BASE}/api/admin/users`, {
      headers: { Authorization: `Bearer ${modToken}` },
    });
    expect(modAdminAttempt.status()).toBe(403);

    const modDeleteComment = await page.request.delete(`${API_BASE}/api/comments/${createdComment.id}`, {
      headers: { Authorization: `Bearer ${modToken}` },
    });
    expect(modDeleteComment.status()).toBe(200);

    await page.goto("/studio");
    await expect(page.getByRole("heading", { name: /Creator Studio/i })).toBeVisible({ timeout: 20_000 });

    // Verify Moderator sees RBAC guard on /admin UI, then Sign out cleanly
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: /Admin Access Required/i })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible({ timeout: 15_000 });

    // D) ADMIN ROLE (adminexample@gmail.com): UI access to /admin, users list, categories CRUD, and email test endpoint
    await page.goto("/login");
    await page.getByRole("button", { name: /Admin/i }).click();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("link", { name: "Admin", exact: true }).first()).toBeVisible({ timeout: 25_000 });

    await page.goto("/admin");
    await expect(page.getByText(/adminexample@gmail.com/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/johan@gmail.com/i)).toBeVisible();
    await expect(page.getByText(/mary@gmail.com/i)).toBeVisible();

    const adminToken = await getApiAccessToken(page, "adminexample@gmail.com", "password123");
    const catName = `E2E-Cat-${Date.now()}`;
    const createCatRes = await page.request.post(`${API_BASE}/api/admin/categories`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { name: catName },
    });
    expect(createCatRes.status()).toBe(201);
    const createdCat = await createCatRes.json();

    const delCatRes = await page.request.delete(`${API_BASE}/api/admin/categories/${createdCat.id}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delCatRes.status()).toBe(200);

    const emailTestRes = await page.request.post(`${API_BASE}/api/admin/email/test`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { toEmail: "adminexample@gmail.com" },
    });
    expect(emailTestRes.status()).toBe(200);
    const emailPayload = await emailTestRes.json();
    expect(typeof emailPayload.mode).toBe("string");

    assertClean();
  });
});
