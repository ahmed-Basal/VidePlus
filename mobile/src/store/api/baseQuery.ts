import {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
  fetchBaseQuery,
} from '@reduxjs/toolkit/query/react';
import { clearStoredTokens, saveStoredTokens } from '@/lib/secureStorage';
import type { AuthResponse } from '@/types/api';
import { clearCredentials, setCredentials } from '../slices/authSlice';
import { setColdStartVisible } from '../slices/uiSlice';

interface RootLikeState {
  ui: { apiBaseUrl: string };
  auth: { accessToken: string | null; refreshToken: string | null };
}

let inFlightRefresh: Promise<AuthResponse | null> | null = null;
let slowRequestsCount = 0;

export function resetRefreshLockForTests(): void {
  inFlightRefresh = null;
  slowRequestsCount = 0;
}

export async function performSingleFlightRefresh(
  apiBaseUrl: string,
  refreshToken: string | null
): Promise<AuthResponse | null> {
  if (!refreshToken) return null;
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    try {
      const base = apiBaseUrl.replace(/\/$/, '');
      const res = await fetch(`${base}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as AuthResponse;
      if (!data?.accessToken) return null;
      await saveStoredTokens(data.accessToken, data.refreshToken);
      return data;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

const rawFetchBaseQuery = fetchBaseQuery({
  baseUrl: '',
  prepareHeaders: (headers, { getState }) => {
    const state = getState() as RootLikeState;
    const token = state.auth.accessToken;
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

export const dynamicBaseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  const state = api.getState() as RootLikeState;
  const baseUrl = state.ui.apiBaseUrl.replace(/\/$/, '');

  const normalizedArgs: FetchArgs =
    typeof args === 'string'
      ? { url: `${baseUrl}${args.startsWith('/') ? args : `/${args}`}` }
      : {
          ...args,
          url: /^https?:\/\//i.test(args.url)
            ? args.url
            : `${baseUrl}${args.url.startsWith('/') ? args.url : `/${args.url}`}`,
        };

  const urlStr = normalizedArgs.url;
  const isAuthBypass =
    urlStr.includes('/api/auth/login') ||
    urlStr.includes('/api/auth/register') ||
    urlStr.includes('/api/auth/refresh');

  let markedSlow = false;
  const coldStartTimer = setTimeout(() => {
    markedSlow = true;
    slowRequestsCount += 1;
    api.dispatch(setColdStartVisible(true));
  }, 3500);

  const clearSlowTimer = () => {
    clearTimeout(coldStartTimer);
    if (markedSlow) {
      slowRequestsCount = Math.max(0, slowRequestsCount - 1);
      if (slowRequestsCount === 0) {
        api.dispatch(setColdStartVisible(false));
      }
    }
  };

  try {
    let result = await rawFetchBaseQuery(normalizedArgs, api, extraOptions);

    if (result.error && result.error.status === 401 && !isAuthBypass) {
      const latestState = api.getState() as RootLikeState;
      const refreshed = await performSingleFlightRefresh(
        latestState.ui.apiBaseUrl,
        latestState.auth.refreshToken
      );

      if (refreshed) {
        api.dispatch(setCredentials(refreshed));
        result = await rawFetchBaseQuery(normalizedArgs, api, extraOptions);
      } else {
        await clearStoredTokens();
        api.dispatch(clearCredentials());
      }
    }

    return result;
  } finally {
    clearSlowTimer();
  }
};
