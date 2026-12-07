import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  clearStoredTokens,
  getStoredTokens,
  saveStoredTokens,
} from '@/lib/secureStorage';
import type { AuthResponse, UserDto } from '@/types/api';
import { clearNotifications } from './notificationsSlice';
import { closePlayer } from './playerSlice';

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'guest';

export interface AuthState {
  user: UserDto | null;
  accessToken: string | null;
  refreshToken: string | null;
  hydrated: boolean;
  status: AuthStatus;
}

const initialState: AuthState = {
  user: null,
  accessToken: null,
  refreshToken: null,
  hydrated: false,
  status: 'idle',
};

interface RootLikeState {
  ui: { apiBaseUrl: string };
  auth: AuthState;
}

export const hydrateAuthSession = createAsyncThunk<
  void,
  void,
  { state: RootLikeState }
>('auth/hydrateSession', async (_, { getState, dispatch }) => {
  dispatch(setAuthStatus('loading'));
  try {
    const { accessToken, refreshToken } = await getStoredTokens();
    if (!accessToken && !refreshToken) {
      dispatch(clearCredentials());
      dispatch(setHydrated(true));
      return;
    }

    const baseUrl = getState().ui.apiBaseUrl.replace(/\/$/, '');

    if (accessToken) {
      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (meRes.ok) {
        const user = (await meRes.json()) as UserDto;
        dispatch(
          setCredentials({
            accessToken,
            refreshToken: refreshToken ?? '',
            expiresInSeconds: 900,
            user,
          })
        );
        dispatch(setHydrated(true));
        return;
      }
    }

    if (refreshToken) {
      const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (refreshRes.ok) {
        const auth = (await refreshRes.json()) as AuthResponse;
        await saveStoredTokens(auth.accessToken, auth.refreshToken);
        dispatch(setCredentials(auth));
        dispatch(setHydrated(true));
        return;
      }
    }

    await clearStoredTokens();
    dispatch(clearCredentials());
  } catch {
    dispatch(clearCredentials());
  } finally {
    dispatch(setHydrated(true));
  }
});

export const logoutSession = createAsyncThunk<
  void,
  void,
  { state: RootLikeState }
>('auth/logoutSession', async (_, { getState, dispatch }) => {
  const { auth, ui } = getState();
  const baseUrl = ui.apiBaseUrl.replace(/\/$/, '');
  try {
    if (auth.refreshToken) {
      await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: auth.refreshToken }),
      });
    }
  } catch {
    // Best-effort server revocation
  } finally {
    await clearStoredTokens();
    dispatch(clearCredentials());
    dispatch(clearNotifications());
    dispatch(closePlayer());
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action: PayloadAction<AuthResponse>) {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.refreshToken = action.payload.refreshToken;
      state.status = 'authenticated';
      state.hydrated = true;
    },
    setUser(state, action: PayloadAction<UserDto>) {
      state.user = action.payload;
      state.status = 'authenticated';
    },
    setAuthStatus(state, action: PayloadAction<AuthStatus>) {
      state.status = action.payload;
    },
    setHydrated(state, action: PayloadAction<boolean>) {
      state.hydrated = action.payload;
      if (action.payload && !state.user) {
        state.status = 'guest';
      }
    },
    clearCredentials(state) {
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      state.status = 'guest';
    },
  },
});

export const {
  setCredentials,
  setUser,
  setAuthStatus,
  setHydrated,
  clearCredentials,
} = authSlice.actions;

export default authSlice.reducer;
