import { create } from "zustand";
import type { UserDto } from "@/lib/types";
import {
  apiFetch,
  clearAuthSession,
  getAccessToken,
  getFallbackRefreshToken,
  refreshAuthSession,
} from "@/lib/api";

let authEpoch = 0;

interface AuthState {
  user: UserDto | null;
  isLoading: boolean;
  setUser: (user: UserDto | null) => void;
  fetchMe: () => Promise<UserDto | null>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: true,
  setUser: (user) => {
    authEpoch += 1;
    set({ user, isLoading: false });
  },
  fetchMe: async () => {
    const startEpoch = authEpoch;
    try {
      const user = await apiFetch<UserDto>("/api/auth/me");
      if (startEpoch !== authEpoch) return get().user;
      set({ user, isLoading: false });
      return user;
    } catch {
      if (startEpoch !== authEpoch) return get().user;
      if (!getAccessToken()) {
        const refreshed = await refreshAuthSession();
        if (startEpoch !== authEpoch) return get().user;
        if (refreshed?.user) {
          set({ user: refreshed.user, isLoading: false });
          return refreshed.user;
        }
      }
      if (startEpoch !== authEpoch) return get().user;
      set({ user: null, isLoading: false });
      return null;
    }
  },
  logout: async () => {
    authEpoch += 1;
    const rt = getFallbackRefreshToken();
    try {
      await apiFetch("/api/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken: rt }),
      });
    } catch {
      // Clear local session regardless of network response
    } finally {
      clearAuthSession();
      set({ user: null, isLoading: false });
    }
  },
}));
