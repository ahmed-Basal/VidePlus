jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

import { configureStore } from '@reduxjs/toolkit';
import {
  dynamicBaseQueryWithReauth,
  resetRefreshLockForTests,
} from '@/store/api/baseQuery';
import authReducer, { setCredentials } from '@/store/slices/authSlice';
import uiReducer from '@/store/slices/uiSlice';
import type { AuthResponse } from '@/types/api';

function createTestStore() {
  const store = configureStore({
    reducer: {
      ui: uiReducer,
      auth: authReducer,
    },
  });
  const initialAuth: AuthResponse = {
    accessToken: 'expired-token',
    refreshToken: 'valid-refresh-1',
    expiresInSeconds: 900,
    user: {
      id: 2,
      name: 'Johan',
      userName: 'johan',
      email: 'johan@gmail.com',
      roles: ['User'],
      channelId: 2,
      channelName: 'Johan',
    },
  };
  store.dispatch(setCredentials(initialAuth));
  return store;
}

describe('dynamicBaseQueryWithReauth', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetRefreshLockForTests();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('performs single-flight 401 token refresh across concurrent requests and retries with new Bearer token', async () => {
    const store = createTestStore();
    let refreshCalls = 0;

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);

      if (url.endsWith('/api/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        const nextAuth: AuthResponse = {
          accessToken: 'fresh-token-2',
          refreshToken: 'fresh-refresh-2',
          expiresInSeconds: 900,
          user: store.getState().auth.user!,
        };
        return new Response(JSON.stringify(nextAuth), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const authHeader =
        init?.headers instanceof Headers
          ? init.headers.get('Authorization')
          : input instanceof Request
            ? input.headers.get('Authorization')
            : (init?.headers as Record<string, string> | undefined)?.Authorization;

      if (authHeader === 'Bearer expired-token') {
        return new Response(JSON.stringify({ message: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (authHeader === 'Bearer fresh-token-2') {
        return new Response(JSON.stringify({ ok: true, url }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response('Unexpected', { status: 500 });
    }) as typeof fetch;

    const apiMock = {
      dispatch: store.dispatch,
      getState: store.getState,
      extra: undefined,
      endpoint: 'test',
      type: 'query' as const,
      signal: new AbortController().signal,
      abort: () => {},
      forced: false,
    };

    const [res1, res2] = await Promise.all([
      dynamicBaseQueryWithReauth('/api/history', apiMock, {}),
      dynamicBaseQueryWithReauth('/api/playlists', apiMock, {}),
    ]);

    expect(refreshCalls).toBe(1);
    expect(res1.error).toBeUndefined();
    expect(res2.error).toBeUndefined();
    expect((res1.data as { ok: boolean }).ok).toBe(true);
    expect(store.getState().auth.accessToken).toBe('fresh-token-2');
    expect(store.getState().auth.refreshToken).toBe('fresh-refresh-2');
  });

  it('clears credentials when refresh fails', async () => {
    const store = createTestStore();

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (url.endsWith('/api/auth/refresh')) {
        return new Response(JSON.stringify({ message: 'Revoked' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ message: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const apiMock = {
      dispatch: store.dispatch,
      getState: store.getState,
      extra: undefined,
      endpoint: 'test',
      type: 'query' as const,
      signal: new AbortController().signal,
      abort: () => {},
      forced: false,
    };

    const res = await dynamicBaseQueryWithReauth('/api/history', apiMock, {});
    expect(res.error?.status).toBe(401);
    expect(store.getState().auth.accessToken).toBeNull();
    expect(store.getState().auth.status).toBe('guest');
  });
});
