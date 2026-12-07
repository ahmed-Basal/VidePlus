jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

import { configureStore } from '@reduxjs/toolkit';
import { performSingleFlightRefresh } from '@/store/api/baseQuery';
import { vidpulseApi } from '@/store/api/vidpulseApi';
import authReducer, {
  logoutSession,
  setCredentials,
} from '@/store/slices/authSlice';
import notificationsReducer from '@/store/slices/notificationsSlice';
import playerReducer from '@/store/slices/playerSlice';
import uiReducer, { setApiBaseUrl } from '@/store/slices/uiSlice';

const LIVE_API_URL = process.env.LIVE_API_URL;
const describeLive = LIVE_API_URL ? describe : describe.skip;

function createLiveStore(baseUrl: string) {
  const store = configureStore({
    reducer: {
      ui: uiReducer,
      auth: authReducer,
      player: playerReducer,
      notifications: notificationsReducer,
      [vidpulseApi.reducerPath]: vidpulseApi.reducer,
    },
    middleware: (getDefault) => getDefault().concat(vidpulseApi.middleware),
  });
  store.dispatch(setApiBaseUrl(baseUrl));
  return store;
}

describeLive('Live .NET 10 Backend Integration (all 8 vertical slices)', () => {
  jest.setTimeout(30_000);

  it('exercises Auth, Refresh, Videos, Interactions, History, Playlists, Studio, SSE, and Admin against real API', async () => {
    const store = createLiveStore(LIVE_API_URL!);

    // 1. Auth: Login as Creator (johan) -> getMe -> single-flight refresh rotation
    const loginRes = await store
      .dispatch(
        vidpulseApi.endpoints.login.initiate({
          identifier: 'johan@gmail.com',
          password: 'johan123',
        })
      )
      .unwrap();

    expect(loginRes.accessToken).toBeTruthy();
    expect(loginRes.refreshToken).toBeTruthy();
    expect(store.getState().auth.user?.email).toBe('johan@gmail.com');

    const meRes = await store
      .dispatch(vidpulseApi.endpoints.getMe.initiate())
      .unwrap();
    expect(meRes.userName).toBe(loginRes.user.userName);

    const refreshed = await performSingleFlightRefresh(
      LIVE_API_URL!,
      store.getState().auth.refreshToken
    );
    expect(refreshed).not.toBeNull();
    expect(refreshed!.accessToken).toBeTruthy();
    expect(refreshed!.refreshToken).not.toBe(loginRes.refreshToken);
    store.dispatch(setCredentials(refreshed!));

    // 2. Categories & Videos Feed + Video Detail
    const categories = await store
      .dispatch(vidpulseApi.endpoints.getCategories.initiate())
      .unwrap();
    expect(categories.length).toBeGreaterThan(0);

    const feed = await store
      .dispatch(vidpulseApi.endpoints.getVideosFeed.initiate({ page: 1, pageSize: 5 }))
      .unwrap();
    expect(Array.isArray(feed.items)).toBe(true);

    let targetVideoId: number;
    let createdTempVideo = false;

    if (feed.items.length > 0) {
      targetVideoId = feed.items[0].id;
    } else {
      const created = await store
        .dispatch(
          vidpulseApi.endpoints.createVideo.initiate({
            title: 'Mobile Integration Test Video',
            description: 'Temporary video created by live integration test',
            categoryId: categories[0].id,
            videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          })
        )
        .unwrap();
      targetVideoId = created.id;
      createdTempVideo = true;
    }

    try {
      const detail = await store
        .dispatch(vidpulseApi.endpoints.getVideoById.initiate(targetVideoId))
        .unwrap();
      expect(detail.id).toBe(targetVideoId);

      // 3. Interactions: Like toggle (on & revert) + Add & Delete Comment
      const likeOn = await store
        .dispatch(
          vidpulseApi.endpoints.toggleLike.initiate({
            videoId: targetVideoId,
            isLike: true,
          })
        )
        .unwrap();
      expect(typeof likeOn.likesCount).toBe('number');
      await store
        .dispatch(
          vidpulseApi.endpoints.toggleLike.initiate({
            videoId: targetVideoId,
            isLike: true,
          })
        )
        .unwrap();

      const comment = await store
        .dispatch(
          vidpulseApi.endpoints.addComment.initiate({
            videoId: targetVideoId,
            content: 'Integration test comment',
          })
        )
        .unwrap();
      expect(comment.content).toBe('Integration test comment');

      const delComment = await store
        .dispatch(
          vidpulseApi.endpoints.deleteComment.initiate({
            commentId: comment.id,
            videoId: targetVideoId,
          })
        )
        .unwrap();
      expect(delComment.success).toBe(true);

      // 4. Watch History: Upsert -> Get -> Remove
      await store
        .dispatch(
          vidpulseApi.endpoints.upsertHistory.initiate({
            videoId: targetVideoId,
            progressSeconds: 12,
            durationSeconds: 120,
          })
        )
        .unwrap();
      const history = await store
        .dispatch(
          vidpulseApi.endpoints.getHistory.initiate(undefined, { forceRefetch: true })
        )
        .unwrap();
      expect(history.items.some((h) => h.videoId === targetVideoId)).toBe(true);
      await store
        .dispatch(vidpulseApi.endpoints.removeHistoryItem.initiate(targetVideoId))
        .unwrap();

      // 5. Playlists: Watch Later + Create -> Add Video -> Get -> Remove -> Delete
      const playlists = await store
        .dispatch(vidpulseApi.endpoints.getPlaylists.initiate())
        .unwrap();
      expect(playlists.some((p) => p.isWatchLater)).toBe(true);

      const newPl = await store
        .dispatch(
          vidpulseApi.endpoints.createPlaylist.initiate({
            name: `IntTest-${Date.now()}`,
          })
        )
        .unwrap();
      await store
        .dispatch(
          vidpulseApi.endpoints.addVideoToPlaylist.initiate({
            playlistId: newPl.id,
            videoId: targetVideoId,
          })
        )
        .unwrap();
      const plDetail = await store
        .dispatch(vidpulseApi.endpoints.getPlaylistById.initiate(newPl.id))
        .unwrap();
      expect(plDetail.items.some((v) => v.id === targetVideoId)).toBe(true);
      await store
        .dispatch(
          vidpulseApi.endpoints.removeVideoFromPlaylist.initiate({
            playlistId: newPl.id,
            videoId: targetVideoId,
          })
        )
        .unwrap();
      await store
        .dispatch(vidpulseApi.endpoints.deletePlaylist.initiate(newPl.id))
        .unwrap();

      // 6. Studio & Subscriptions
      const channel = await store
        .dispatch(vidpulseApi.endpoints.getMyChannel.initiate())
        .unwrap();
      expect(channel.id).toBeGreaterThan(0);

      const analytics = await store
        .dispatch(vidpulseApi.endpoints.getMyAnalytics.initiate())
        .unwrap();
      expect(typeof analytics.totalViews).toBe('number');

      const myVideos = await store
        .dispatch(vidpulseApi.endpoints.getMyVideos.initiate({ page: 1, pageSize: 5 }))
        .unwrap();
      expect(Array.isArray(myVideos.items)).toBe(true);

      const subs = await store
        .dispatch(
          vidpulseApi.endpoints.getSubscriptionsFeed.initiate({ page: 1, pageSize: 5 })
        )
        .unwrap();
      expect(Array.isArray(subs.items)).toBe(true);

      // 7. Notifications + Real SSE Ticket & Stream Handshake
      const notifs = await store
        .dispatch(vidpulseApi.endpoints.getNotifications.initiate())
        .unwrap();
      expect(Array.isArray(notifs.items)).toBe(true);

      const token = store.getState().auth.accessToken!;
      const ticketRes = await fetch(`${LIVE_API_URL}/api/notifications/ticket`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(ticketRes.status).toBe(200);
      const { ticket } = (await ticketRes.json()) as { ticket: string };
      expect(ticket).toBeTruthy();

      const controller = new AbortController();
      const sseRes = await fetch(
        `${LIVE_API_URL}/api/notifications/stream?ticket=${encodeURIComponent(ticket)}`,
        { signal: controller.signal }
      );
      expect(sseRes.status).toBe(200);
      expect(sseRes.headers.get('content-type')).toContain('text/event-stream');
      const reader = sseRes.body?.getReader();
      if (reader) {
        const firstChunk = await reader.read();
        const text = new TextDecoder().decode(firstChunk.value);
        expect(text).toContain('event: connected');
        controller.abort();
      }
    } finally {
      if (createdTempVideo) {
        await store
          .dispatch(vidpulseApi.endpoints.deleteVideo.initiate(targetVideoId))
          .unwrap();
      }
    }

    // 8. Admin RBAC: Login as Admin -> Users -> Brevo Test Email -> Logout
    await store
      .dispatch(
        vidpulseApi.endpoints.login.initiate({
          identifier: 'adminexample@gmail.com',
          password: 'password123',
        })
      )
      .unwrap();

    const adminUsers = await store
      .dispatch(vidpulseApi.endpoints.getAdminUsers.initiate({}))
      .unwrap();
    expect(adminUsers.length).toBeGreaterThan(0);

    const emailTest = await store
      .dispatch(
        vidpulseApi.endpoints.sendAdminTestEmail.initiate({
          toEmail: 'test@example.com',
        })
      )
      .unwrap();
    expect(emailTest.mode).toBeTruthy();

    await store.dispatch(logoutSession());
    expect(store.getState().auth.accessToken).toBeNull();
  });
});
