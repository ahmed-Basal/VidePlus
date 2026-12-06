import { NextRequest, NextResponse } from "next/server";
import { API_BASE_URL, AuthTokens, setAuthCookies } from "@/lib/bff";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: "Invalid email/username or password." }));
    return NextResponse.json(err, { status: res.status });
  }

  const data = (await res.json()) as AuthTokens;
  await setAuthCookies(data);
  return NextResponse.json({ user: data.user });
}
