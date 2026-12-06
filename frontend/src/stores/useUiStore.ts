import { create } from "zustand";

export interface ToastItem {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

interface UiState {
  mobileMenuOpen: boolean;
  mobileSearchOpen: boolean;
  theaterMode: boolean;
  toasts: ToastItem[];
  setMobileMenuOpen: (open: boolean) => void;
  setMobileSearchOpen: (open: boolean) => void;
  toggleTheaterMode: () => void;
  addToast: (message: string, type?: ToastItem["type"]) => void;
  removeToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  mobileMenuOpen: false,
  mobileSearchOpen: false,
  theaterMode: false,
  toasts: [],
  setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setMobileSearchOpen: (mobileSearchOpen) => set({ mobileSearchOpen }),
  toggleTheaterMode: () => set((s) => ({ theaterMode: !s.theaterMode })),
  addToast: (message, type = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3500);
  },
  removeToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
