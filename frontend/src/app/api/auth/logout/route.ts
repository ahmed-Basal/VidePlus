import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { API_BASE_URL, REFRESH_COOKIE, clearAuthCookies } from "@/lib/bff";

export async function POST() {
  const jar = await cookies();
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;

  if (refreshToken) {
    await fetch(`${API_BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    }).catch(() => null);
  }

  await clearAuthCookies();
  return NextResponse.json({ success: true });
}
