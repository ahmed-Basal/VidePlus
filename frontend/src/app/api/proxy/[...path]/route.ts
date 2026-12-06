import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE,
  API_BASE_URL,
  REFRESH_COOKIE,
  clearAuthCookies,
  refreshSingleFlight,
  setAuthCookies,
} from "@/lib/bff";

async function forward(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const targetUrl = `${API_BASE_URL}/api/${path.join("/")}${req.nextUrl.search}`;

  const jar = await cookies();
  let accessToken = jar.get(ACCESS_COOKIE)?.value;
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;

  const method = req.method;
  const hasBody = method !== "GET" && method !== "HEAD";
  const bodyBuffer = hasBody ? await req.arrayBuffer() : undefined;
  const contentType = req.headers.get("content-type");

  const doFetch = async (token?: string) => {
    const headers = new Headers();
    if (contentType) headers.set("Content-Type", contentType);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const range = req.headers.get("range");
    if (range) headers.set("Range", range);

    return fetch(targetUrl, {
      method,
      headers,
      body: bodyBuffer,
      cache: "no-store",
    });
  };

  let upstream = await doFetch(accessToken);

  if (upstream.status === 401 && refreshToken) {
    const tokens = await refreshSingleFlight(refreshToken);
    if (tokens) {
      await setAuthCookies(tokens);
      accessToken = tokens.accessToken;
      upstream = await doFetch(accessToken);
    } else {
      await clearAuthCookies();
    }
  }

  const resHeaders = new Headers();
  const upstreamCt = upstream.headers.get("content-type");
  if (upstreamCt) resHeaders.set("Content-Type", upstreamCt);

  const resBody = await upstream.arrayBuffer();
  return new NextResponse(resBody, {
    status: upstream.status,
    headers: resHeaders,
  });
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
