import { create } from "zustand";
import type { UserDto } from "@/lib/types";
import { apiFetch } from "@/lib/api";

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
      const data = await apiFetch<{ user: UserDto | null }>("/api/auth/me");
      set({ user: data.user, isLoading: false });
      return data.user;
    } catch {
      set({ user: null, isLoading: false });
      return null;
    }
  },
  logout: async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      set({ user: null, isLoading: false });
    }
  },
}));
