import type { AuthResponse } from "@/lib/types";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

const ACCESS_FALLBACK_KEY = "vidpulse_at_fallback";
const REFRESH_FALLBACK_KEY = "vidpulse_rt_fallback";

let inMemoryAccessToken: string | null = null;
let inFlightRefresh: Promise<AuthResponse | null> | null = null;
let sessionVersion = 0;

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getAccessToken(): string | null {
  if (inMemoryAccessToken) return inMemoryAccessToken;
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(ACCESS_FALLBACK_KEY);
    if (stored) inMemoryAccessToken = stored;
    return inMemoryAccessToken;
  } catch {
    return null;
  }
}

export function getFallbackRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(REFRESH_FALLBACK_KEY);
  } catch {
    return null;
  }
}

export function setAuthSession(auth: AuthResponse): void {
  sessionVersion += 1;
  inMemoryAccessToken = auth.accessToken || null;
  if (typeof window !== "undefined") {
    try {
      if (auth.accessToken) {
        window.sessionStorage.setItem(ACCESS_FALLBACK_KEY, auth.accessToken);
      }
      if (auth.refreshToken) {
        window.sessionStorage.setItem(REFRESH_FALLBACK_KEY, auth.refreshToken);
      }
    } catch {
      // Ignore storage restrictions
    }
  }
}

export function clearAuthSession(): void {
  sessionVersion += 1;
  inMemoryAccessToken = null;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(ACCESS_FALLBACK_KEY);
      window.sessionStorage.removeItem(REFRESH_FALLBACK_KEY);
    } catch {
      // Ignore storage restrictions
    }
  }
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export function normalizeAppRoute(url: string | null | undefined): string {
  if (!url) return "/";
  const watchMatch = url.match(/^\/watch\/(\d+)(?:\/)?$/);
  if (watchMatch) return `/watch?id=${watchMatch[1]}`;
  const editMatch = url.match(/^\/studio\/edit\/(\d+)(?:\/)?$/);
  if (editMatch) return `/studio/edit?id=${editMatch[1]}`;
  const chMatch = url.match(/^\/channel\/([^/]+)(?:\/)?$/);
  if (chMatch) return `/channel?id=${encodeURIComponent(chMatch[1])}`;
  const handleMatch = url.match(/^\/@([^/]+)(?:\/)?$/);
  if (handleMatch) return `/channel?id=${encodeURIComponent("@" + handleMatch[1])}`;
  const wsMatch = url.match(/^\/workspace\/(\d+)(?:\/)?$/);
  if (wsMatch) return `/workspace?id=${wsMatch[1]}`;
  const invMatch = url.match(/^\/invite\/([^/]+)(?:\/)?$/);
  if (invMatch) return `/invite?token=${encodeURIComponent(invMatch[1])}`;
  const certMatch = url.match(/^\/certificate\/([^/]+)(?:\/)?$/);
  if (certMatch) return `/certificate?code=${encodeURIComponent(certMatch[1])}`;
  return url;
}

export async function refreshAuthSession(): Promise<AuthResponse | null> {
  if (inFlightRefresh) return inFlightRefresh;

  const startVersion = sessionVersion;
  inFlightRefresh = (async () => {
    try {
      const fallbackToken = getFallbackRefreshToken();
      const res = await fetch(resolveApiUrl("/api/auth/refresh"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ refreshToken: fallbackToken }),
        cache: "no-store",
      });

      if (sessionVersion !== startVersion) {
        // A newer login or logout happened while this refresh was in-flight; never overwrite it
        return null;
      }

      if (!res.ok) {
        clearAuthSession();
        return null;
      }

      const data = (await res.json()) as AuthResponse;
      if (sessionVersion !== startVersion) return null;
      setAuthSession(data);
      return data;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = resolveApiUrl(path);
  const isRefreshCall = path.includes("/api/auth/refresh");
  const isLoginOrRegister =
    path.includes("/api/auth/login") || path.includes("/api/auth/register");

  const execute = (token: string | null) => {
    const headers = new Headers(options.headers);
    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers.has("Content-Type")
    ) {
      headers.set("Content-Type", "application/json");
    }
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    return fetch(url, {
      ...options,
      headers,
      credentials: "include",
    });
  };

  const initialToken = getAccessToken();
  let res = await execute(initialToken);

  if (res.status === 401 && !isRefreshCall && !isLoginOrRegister) {
    const latestToken = getAccessToken();
    if (!initialToken && latestToken) {
      // User logged in concurrently while this unauthenticated request was in-flight
      res = await execute(latestToken);
    } else {
      const refreshed = await refreshAuthSession();
      if (refreshed?.accessToken) {
        res = await execute(refreshed.accessToken);
      }
    }
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      message = data?.message || data?.error || data?.title || message;
    } catch {
      const text = await res.text().catch(() => "");
      if (text) message = text;
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : (undefined as T);
}

export function uploadWithProgress(
  kind: "video" | "image",
  file: File,
  onProgress: (percent: number) => void,
  options?: { workspaceId?: number }
): Promise<{ url: string; fileSizeBytes?: number; isPrivate?: boolean }> {
  return new Promise((resolve, reject) => {
    const send = (token: string | null, retried: boolean) => {
      const formData = new FormData();
      formData.append("file", file);

      const qs = new URLSearchParams({ kind });
      if (options?.workspaceId && options.workspaceId > 0) {
        qs.set("workspaceId", String(options.workspaceId));
      }

      const xhr = new XMLHttpRequest();
      xhr.open(
        "POST",
        resolveApiUrl(`/api/videos/upload?${qs.toString()}`),
        true
      );
      xhr.withCredentials = true;
      if (token) {
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = async () => {
        if (xhr.status === 401 && !retried) {
          const refreshed = await refreshAuthSession();
          if (refreshed?.accessToken) {
            send(refreshed.accessToken, true);
            return;
          }
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new ApiError("Invalid upload response", xhr.status));
          }
        } else {
          let msg = `Upload failed (${xhr.status})`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            msg = parsed?.message || parsed?.error || msg;
          } catch {
            // ignore
          }
          reject(new ApiError(msg, xhr.status));
        }
      };

      xhr.onerror = () => reject(new ApiError("Network error during upload", 0));
      xhr.send(formData);
    };

    send(getAccessToken(), false);
  });
}

export async function downloadAuthenticatedCsv(path: string, filename: string): Promise<void> {
  const url = resolveApiUrl(path);
  const execute = (token: string | null) => {
    const headers = new Headers();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(url, { headers, credentials: "include" });
  };

  let res = await execute(getAccessToken());
  if (res.status === 401) {
    const refreshed = await refreshAuthSession();
    if (refreshed?.accessToken) {
      res = await execute(refreshed.accessToken);
    }
  }
  if (!res.ok) {
    throw new ApiError(`Failed to export CSV (${res.status})`, res.status);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

export function formatViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
  return `${views}`;
}

export function formatRelativeDate(iso: string): string {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}
