import { create } from "zustand";
import type { UserDto } from "@/lib/types";
import { apiFetch, clearAuthSession, getAccessToken, refreshAuthSession } from "@/lib/api";

interface AuthState {
  user: UserDto | null;
  isLoading: boolean;
  setUser: (user: UserDto | null) => void;
  fetchMe: () => Promise<UserDto | null>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  setUser: (user) => set({ user, isLoading: false }),
  fetchMe: async () => {
    try {
      // If we don't have an in-memory access token yet (e.g. after full page reload),
      // try direct /api/auth/me (works via HttpOnly cookie) which auto-refreshes on 401.
      const user = await apiFetch<UserDto>("/api/auth/me");
      set({ user, isLoading: false });
      return user;
    } catch {
      if (!getAccessToken()) {
        const refreshed = await refreshAuthSession();
        if (refreshed?.user) {
          set({ user: refreshed.user, isLoading: false });
          return refreshed.user;
        }
      }
      set({ user: null, isLoading: false });
      return null;
    }
  },
  logout: async () => {
    try {
      await apiFetch("/api/auth/logout", {
        method: "POST",
        body: JSON.stringify({}),
      });
    } catch {
      // Clear local session regardless of network response
    } finally {
      clearAuthSession();
      set({ user: null, isLoading: false });
    }
  },
}));
