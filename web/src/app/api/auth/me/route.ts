import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  API_BASE_URL,
  REFRESH_COOKIE,
  clearAuthCookies,
  refreshSingleFlight,
  setAuthCookies,
} from "@/lib/bff";

export async function GET() {
  const jar = await cookies();
  let access = jar.get(ACCESS_COOKIE)?.value;
  const refresh = jar.get(REFRESH_COOKIE)?.value;

  if (!access && !refresh) {
    return NextResponse.json({ user: null });
  }

  if (access) {
    const me = await fetch(`${API_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${access}` },
      cache: "no-store",
    });
    if (me.ok) {
      const user = await me.json();
      return NextResponse.json({ user });
    }
  }

  if (refresh) {
    const tokens = await refreshSingleFlight(refresh);
    if (tokens) {
      await setAuthCookies(tokens);
      return NextResponse.json({ user: tokens.user });
    }
  }

  await clearAuthCookies();
  return NextResponse.json({ user: null });
}
