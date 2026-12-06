import { cookies } from "next/headers";

export const API_BASE_URL =
  process.env.API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "https://vidpulse-ahmed.azurewebsites.net";

export const ACCESS_COOKIE = "vidpulse_access";
export const REFRESH_COOKIE = "vidpulse_refresh";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: {
    id: number;
    name: string;
    userName: string;
    email: string;
    roles: string[];
    channelId?: number | null;
    channelName?: string | null;
  };
}

const inFlightRefreshes = new Map<string, Promise<AuthTokens | null>>();

export async function refreshSingleFlight(refreshToken: string): Promise<AuthTokens | null> {
  const existing = inFlightRefreshes.get(refreshToken);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
        cache: "no-store",
      });
      if (!res.ok) return null;
      return (await res.json()) as AuthTokens;
    } catch {
      return null;
    } finally {
      inFlightRefreshes.delete(refreshToken);
    }
  })();

  inFlightRefreshes.set(refreshToken, promise);
  return promise;
}

export async function setAuthCookies(tokens: AuthTokens) {
  const jar = await cookies();
  const isProd = process.env.NODE_ENV === "production";

  jar.set(ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: tokens.expiresInSeconds || 900,
  });

  jar.set(REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearAuthCookies() {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}
