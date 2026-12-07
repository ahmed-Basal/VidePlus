import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { NotificationDto } from '@/types/api';

export interface NotificationsState {
  items: NotificationDto[];
  unreadCount: number;
  sseConnected: boolean;
  lastError: string | null;
}

const initialState: NotificationsState = {
  items: [],
  unreadCount: 0,
  sseConnected: false,
  lastError: null,
};

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    setNotifications(
      state,
      action: PayloadAction<{ items: NotificationDto[]; unreadCount: number }>
    ) {
      state.items = action.payload.items;
      state.unreadCount = action.payload.unreadCount;
    },
    notificationReceived(state, action: PayloadAction<NotificationDto>) {
      const incoming = action.payload;
      const exists = state.items.some((n) => n.id === incoming.id);
      if (!exists) {
        state.items = [incoming, ...state.items].slice(0, 50);
        if (!incoming.isRead) {
          state.unreadCount += 1;
        }
      }
    },
    markNotificationRead(state, action: PayloadAction<number>) {
      const target = state.items.find((n) => n.id === action.payload);
      if (target && !target.isRead) {
        target.isRead = true;
        state.unreadCount = Math.max(0, state.unreadCount - 1);
      }
    },
    markAllNotificationsRead(state) {
      state.items.forEach((n) => {
        n.isRead = true;
      });
      state.unreadCount = 0;
    },
    setSseConnected(state, action: PayloadAction<boolean>) {
      state.sseConnected = action.payload;
      if (action.payload) state.lastError = null;
    },
    setSseError(state, action: PayloadAction<string | null>) {
      state.lastError = action.payload;
    },
    clearNotifications() {
      return initialState;
    },
  },
});

export const {
  setNotifications,
  notificationReceived,
  markNotificationRead,
  markAllNotificationsRead,
  setSseConnected,
  setSseError,
  clearNotifications,
} = notificationsSlice.actions;

export default notificationsSlice.reducer;
