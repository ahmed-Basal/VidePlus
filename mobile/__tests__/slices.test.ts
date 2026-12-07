jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

import authReducer, {
  clearCredentials,
  setCredentials,
} from '@/store/slices/authSlice';
import notificationsReducer, {
  markAllNotificationsRead,
  markNotificationRead,
  notificationReceived,
  setNotifications,
} from '@/store/slices/notificationsSlice';
import playerReducer, {
  closePlayer,
  expandPlayer,
  minimizePlayer,
  setPlaybackRate,
  setProgress,
  startVideo,
} from '@/store/slices/playerSlice';
import uiReducer, {
  addSearchHistory,
  addToast,
  removeToast,
  setApiBaseUrl,
  toggleTheme,
} from '@/store/slices/uiSlice';
import type { AuthResponse, NotificationDto } from '@/types/api';

describe('Redux slices', () => {
  it('uiSlice toggles theme, switches apiBaseUrl, caps searchHistory at 10, and manages toasts', () => {
    let state = uiReducer(undefined, { type: 'init' });
    expect(state.theme).toBe('dark');

    state = uiReducer(state, toggleTheme());
    expect(state.theme).toBe('light');

    state = uiReducer(state, setApiBaseUrl('http://10.0.2.2:5000/'));
    expect(state.apiBaseUrl).toBe('http://10.0.2.2:5000');

    for (let i = 1; i <= 12; i++) {
      state = uiReducer(state, addSearchHistory(`query-${i}`));
    }
    expect(state.searchHistory).toHaveLength(10);
    expect(state.searchHistory[0]).toBe('query-12');

    state = uiReducer(state, addToast({ id: 't1', message: 'Saved', type: 'success' }));
    expect(state.toasts).toHaveLength(1);
    state = uiReducer(state, removeToast('t1'));
    expect(state.toasts).toHaveLength(0);
  });

  it('playerSlice transitions full -> mini -> full -> hidden and tracks speed/progress', () => {
    let state = playerReducer(undefined, { type: 'init' });
    expect(state.mode).toBe('hidden');

    state = playerReducer(
      state,
      startVideo({
        video: {
          id: 42,
          title: 'Test Video',
          thumbnailUrl: '/thumb.jpg',
          channelId: 7,
          channelName: 'Johan',
        },
        isYouTube: false,
        streamUrl: 'https://vidpulse.test/api/videos/42/stream',
        resumeSeconds: 15,
      })
    );
    expect(state.mode).toBe('full');
    expect(state.isPlaying).toBe(true);
    expect(state.currentTime).toBe(15);

    state = playerReducer(state, minimizePlayer());
    expect(state.mode).toBe('mini');

    state = playerReducer(state, setPlaybackRate(1.5));
    state = playerReducer(state, setProgress({ currentTime: 40, duration: 120 }));
    expect(state.playbackRate).toBe(1.5);
    expect(state.currentTime).toBe(40);
    expect(state.duration).toBe(120);

    state = playerReducer(state, expandPlayer());
    expect(state.mode).toBe('full');

    state = playerReducer(state, closePlayer());
    expect(state.mode).toBe('hidden');
    expect(state.activeVideo).toBeNull();
  });

  it('notificationsSlice deduplicates live SSE pushes and updates unread counts', () => {
    const n1: NotificationDto = {
      id: 1,
      type: 'Like',
      title: 'Johan liked your video',
      message: 'Johan liked "Intro"',
      linkUrl: '/watch/1',
      isRead: false,
      createdAt: '2026-12-07T00:00:00Z',
    };
    const n2: NotificationDto = { ...n1, id: 2, isRead: false };

    let state = notificationsReducer(
      undefined,
      setNotifications({ items: [n1], unreadCount: 1 })
    );
    state = notificationsReducer(state, notificationReceived(n1)); // duplicate ignored
    expect(state.items).toHaveLength(1);
    expect(state.unreadCount).toBe(1);

    state = notificationsReducer(state, notificationReceived(n2));
    expect(state.items).toHaveLength(2);
    expect(state.unreadCount).toBe(2);

    state = notificationsReducer(state, markNotificationRead(2));
    expect(state.unreadCount).toBe(1);

    state = notificationsReducer(state, markAllNotificationsRead());
    expect(state.unreadCount).toBe(0);
    expect(state.items.every((i) => i.isRead)).toBe(true);
  });

  it('authSlice sets and clears credentials', () => {
    const authPayload: AuthResponse = {
      accessToken: 'acc-1',
      refreshToken: 'ref-1',
      expiresInSeconds: 900,
      user: {
        id: 1,
        name: 'Johan',
        userName: 'johan',
        email: 'johan@gmail.com',
        roles: ['User'],
        channelId: 1,
        channelName: 'Johan',
        emailConfirmed: true,
      },
    };
    let state = authReducer(undefined, setCredentials(authPayload));
    expect(state.status).toBe('authenticated');
    expect(state.accessToken).toBe('acc-1');

    state = authReducer(state, clearCredentials());
    expect(state.status).toBe('guest');
    expect(state.user).toBeNull();
    expect(state.accessToken).toBeNull();
  });
});
