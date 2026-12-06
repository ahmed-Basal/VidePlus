import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const API_BASE = "http://localhost:5000";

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
  await expect(page.getByLabel("Notifications")).toBeVisible();
}

test.describe("VidPulse End-to-End Verification", () => {
  test("1. Login quick-fill and auth persistence across reload", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    await page.reload();
    await expect(page.getByRole("link", { name: "Subscriptions" })).toBeVisible();
    await expect(page.getByRole("link", { name: "History" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Playlists" })).toBeVisible();
    assertClean();
  });

  test("2. Subscriptions Feed updates on subscribe and unsubscribe", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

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
    await page.goto("/watch/1");
    await page.getByRole("button", { name: "Subscribed" }).click();
    await expect(page.getByRole("button", { name: "Subscribe", exact: true })).toBeVisible();
    assertClean();
  });

  test("3. Watch History persists to DB and supports removal/clear", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    await page.goto("/watch/2");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Wait briefly for initial POST /api/history/2 to complete
    await page.waitForTimeout(500);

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

    await page.goto("/watch/1");

    // Toggle Watch Later ON
    const wlBtn = page.getByRole("button", { name: /Watch Later/i });
    const alreadyInWl = (await wlBtn.textContent())?.includes("In Watch Later") ?? false;
    if (!alreadyInWl) {
      await wlBtn.click();
      await expect(page.getByRole("button", { name: "In Watch Later" })).toBeVisible();
    }

    // Create custom playlist via Save modal
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByPlaceholder("New playlist name...").fill("E2E Playlist");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect(page.getByRole("button", { name: "E2E Playlist" })).toBeVisible();
    await page.keyboard.press("Escape").catch(() => {});

    await page.goto("/playlists");
    await expect(page.getByRole("heading", { name: /Playlists/i })).toBeVisible();

    // Verify Watch Later has the video
    await page.getByRole("button", { name: /Watch Later/i }).first().click();
    await expect(page.getByText(/Last To Take Hand Off Jet/i)).toBeVisible();

    // Select E2E Playlist and delete it
    await page.getByRole("button", { name: /E2E Playlist/i }).click();
    await expect(page.getByText(/Last To Take Hand Off Jet/i)).toBeVisible();
    await page.getByRole("button", { name: "Delete Playlist" }).click();
    await expect(page.getByRole("button", { name: /E2E Playlist/i })).toHaveCount(0);

    // Untoggle Watch Later
    await page.goto("/watch/1");
    await page.getByRole("button", { name: "In Watch Later" }).click();
    await expect(page.getByRole("button", { name: "Watch Later", exact: true })).toBeVisible();
    assertClean();
  });

  test("5. Adaptive Bitrate HLS upload, ffmpeg transcode, and hls.js quality selector", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    const sampleDir = path.resolve("test-results");
    fs.mkdirSync(sampleDir, { recursive: true });
    const sampleMp4 = path.join(sampleDir, "sample.mp4");

    execFileSync("ffmpeg", [
      "-y",
      "-f", "lavfi", "-i", "testsrc=duration=3:size=1280x720:rate=24",
      "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
      "-t", "3",
      "-c:v", "libx264", "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      sampleMp4,
    ], { stdio: "pipe" });

    await page.goto("/studio/upload");
    await page.getByPlaceholder("How to build Vertical Slices in .NET 10").fill("E2E Adaptive HLS Test Video");
    await page.getByPlaceholder("Describe your video...").fill("Automated Playwright test for HLS 360p/720p adaptive streaming.");

    const fileInput = page.locator('input[type="file"][accept="video/*"]');
    await fileInput.setInputFiles(sampleMp4);

    // Wait for upload to populate Video URL input
    const videoUrlInput = page.getByPlaceholder("https://www.youtube.com/watch?v=...");
    await expect(videoUrlInput).toHaveValue(/^\/uploads\/videos\//, { timeout: 20_000 });

    await page.getByRole("button", { name: "Publish Video" }).click();
    await page.waitForURL(/\/watch\/\d+/, { timeout: 20_000 });

    const match = page.url().match(/\/watch\/(\d+)/);
    expect(match).not.toBeNull();
    const createdId = Number(match![1]);

    // Poll HLS status until Ready
    await expect.poll(async () => {
      const res = await page.request.get(`${API_BASE}/api/videos/${createdId}/hls-status`);
      const json = await res.json();
      return json.status;
    }, { timeout: 45_000, intervals: [1500] }).toBe("Ready");

    // Verify master.m3u8 lists both 360p and 720p
    const manifestRes = await page.request.get(`${API_BASE}/api/videos/${createdId}/hls/master.m3u8`);
    expect(manifestRes.status()).toBe(200);
    const manifestText = await manifestRes.text();
    expect(manifestText).toContain("360p.m3u8");
    expect(manifestText).toContain("720p.m3u8");

    // Reload watch page and verify hls.js UI (HLS Adaptive badge + Quality selector)
    await page.reload();
    await expect(page.getByText("HLS Adaptive")).toBeVisible();
    const qualitySelect = page.getByLabel("Video quality");
    await expect(qualitySelect).toBeVisible();
    await expect(qualitySelect).toContainText("360p");
    await expect(qualitySelect).toContainText("720p");

    // Cleanup test video
    await page.request.delete(`/api/proxy/videos/${createdId}`);
    assertClean();
  });

  test("6. Rate Limiting (429) and Upload Validation Hardening (400)", async ({ page }) => {
    const assertClean = attachRuntimeMonitors(page);
    await loginAsCreator(page);

    // 1) Spoofed upload rejected with 400
    const badUploadRes = await page.request.post("/api/proxy/videos/upload?kind=video", {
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
});
