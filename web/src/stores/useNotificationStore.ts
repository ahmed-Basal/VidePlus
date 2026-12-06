import { create } from "zustand";
import type { NotificationDto } from "@/lib/types";

interface NotificationState {
  items: NotificationDto[];
  unreadCount: number;
  connected: boolean;
  setInitial: (items: NotificationDto[], unreadCount: number) => void;
  pushLive: (item: NotificationDto) => void;
  markRead: (id: number) => void;
  markAllRead: () => void;
  setConnected: (connected: boolean) => void;
  reset: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  items: [],
  unreadCount: 0,
  connected: false,
  setInitial: (items, unreadCount) => set({ items, unreadCount }),
  pushLive: (item) =>
    set((s) => {
      if (s.items.some((x) => x.id === item.id)) return s;
      return {
        items: [item, ...s.items].slice(0, 30),
        unreadCount: s.unreadCount + (item.isRead ? 0 : 1),
      };
    }),
  markRead: (id) =>
    set((s) => {
      const target = s.items.find((x) => x.id === id);
      if (!target || target.isRead) return s;
      return {
        items: s.items.map((x) => (x.id === id ? { ...x, isRead: true } : x)),
        unreadCount: Math.max(0, s.unreadCount - 1),
      };
    }),
  markAllRead: () =>
    set((s) => ({
      items: s.items.map((x) => ({ ...x, isRead: true })),
      unreadCount: 0,
    })),
  setConnected: (connected) => set({ connected }),
  reset: () => set({ items: [], unreadCount: 0, connected: false }),
}));
