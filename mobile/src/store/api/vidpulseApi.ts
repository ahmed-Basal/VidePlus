import { createApi } from '@reduxjs/toolkit/query/react';
import { saveStoredTokens } from '@/lib/secureStorage';
import type {
  AdminUserDto,
  AuthResponse,
  CategoryDto,
  ChangePasswordPayload,
  ChannelAnalyticsDto,
  ChannelProfileDto,
  ChannelVideosResponse,
  CommentDto,
  EmailSendResultDto,
  NotificationsResponse,
  PlaylistDetailDto,
  PlaylistSummaryDto,
  PublicChannelDto,
  PublicChannelVideosResponse,
  SaveVideoPayload,
  SessionDto,
  SubscribedChannelsResponse,
  SubscriptionsFeedResponse,
  UpdateChannelPayload,
  UpdateProfilePayload,
  UserDto,
  VideoDetailDto,
  VideoFeedResponse,
  WatchHistoryItemDto,
} from '@/types/api';
import { setCredentials, setUser } from '../slices/authSlice';
import {
  markAllNotificationsRead,
  markNotificationRead,
  setNotifications,
} from '../slices/notificationsSlice';
import { dynamicBaseQueryWithReauth } from './baseQuery';

export const vidpulseApi = createApi({
  reducerPath: 'vidpulseApi',
  baseQuery: dynamicBaseQueryWithReauth,
  tagTypes: [
    'Videos',
    'Video',
    'Subscriptions',
    'History',
    'Playlists',
    'Playlist',
    'Channel',
    'PublicChannel',
    'MyVideos',
    'Analytics',
    'Notifications',
    'Categories',
    'AdminUsers',
    'Sessions',
  ],
  endpoints: (builder) => ({
    // ==================== AUTH ====================
    login: builder.mutation<AuthResponse, { identifier: string; password: string }>({
      query: (body) => ({ url: '/api/auth/login', method: 'POST', body }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setCredentials(data));
          await saveStoredTokens(data.accessToken, data.refreshToken);
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Videos', 'Video', 'Subscriptions', 'History', 'Playlists', 'Notifications', 'Channel'],
    }),
    register: builder.mutation<
      AuthResponse,
      { name: string; userName: string; email: string; password: string }
    >({
      query: (body) => ({ url: '/api/auth/register', method: 'POST', body }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setCredentials(data));
          await saveStoredTokens(data.accessToken, data.refreshToken);
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Videos', 'Channel', 'Playlists'],
    }),
    getMe: builder.query<UserDto, void>({
      query: () => '/api/auth/me',
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setUser(data));
        } catch {
          // Handled by baseQuery
        }
      },
    }),
    verifyEmail: builder.mutation<
      { verified: boolean; message: string },
      { userId: number; token: string }
    >({
      query: (body) => ({ url: '/api/auth/verify-email', method: 'POST', body }),
    }),
    resendVerification: builder.mutation<
      { sent: boolean; mode: string; message: string },
      void
    >({
      query: () => ({ url: '/api/auth/resend-verification', method: 'POST' }),
    }),
    forgotPassword: builder.mutation<{ message: string }, { email: string }>({
      query: (body) => ({ url: '/api/auth/forgot-password', method: 'POST', body }),
    }),
    resetPassword: builder.mutation<
      { message: string },
      { email: string; token: string; newPassword: string }
    >({
      query: (body) => ({ url: '/api/auth/reset-password', method: 'POST', body }),
    }),
    updateProfile: builder.mutation<UserDto, UpdateProfilePayload>({
      query: (body) => ({ url: '/api/users/me', method: 'PUT', body }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setUser(data));
        } catch {
          // Handled by caller
        }
      },
      invalidatesTags: ['Channel', 'PublicChannel', 'Videos'],
    }),
    changePassword: builder.mutation<{ message: string }, ChangePasswordPayload>({
      query: (body) => ({ url: '/api/auth/change-password', method: 'POST', body }),
      invalidatesTags: ['Sessions'],
    }),
    getSessions: builder.query<SessionDto[], string | null | void>({
      query: (currentRefreshToken) =>
        currentRefreshToken
          ? `/api/auth/sessions?currentRefreshToken=${encodeURIComponent(currentRefreshToken)}`
          : '/api/auth/sessions',
      providesTags: ['Sessions'],
    }),
    revokeSession: builder.mutation<{ success: boolean }, number>({
      query: (id) => ({ url: `/api/auth/sessions/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Sessions'],
    }),
    revokeOtherSessions: builder.mutation<
      { revokedCount: number },
      string | null | void
    >({
      query: (currentRefreshToken) => ({
        url: currentRefreshToken
          ? `/api/auth/sessions?currentRefreshToken=${encodeURIComponent(currentRefreshToken)}`
          : '/api/auth/sessions',
        method: 'DELETE',
      }),
      invalidatesTags: ['Sessions'],
    }),
    deleteMyAccount: builder.mutation<{ deleted: boolean }, { password: string }>({
      query: (body) => ({ url: '/api/users/me', method: 'DELETE', body }),
    }),

    // ==================== VIDEOS & STREAMING ====================
    getVideosFeed: builder.query<
      VideoFeedResponse,
      { search?: string; categoryId?: number | null; sort?: 'newest' | 'views'; page?: number; pageSize?: number }
    >({
      query: ({ search, categoryId, sort = 'newest', page = 1, pageSize = 12 }) => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (categoryId && categoryId > 0) params.set('categoryId', String(categoryId));
        params.set('sort', sort);
        params.set('page', String(page));
        params.set('pageSize', String(pageSize));
        return `/api/videos?${params.toString()}`;
      },
      providesTags: ['Videos'],
    }),
    getSubscriptionsFeed: builder.query<
      SubscriptionsFeedResponse,
      { page?: number; pageSize?: number }
    >({
      query: ({ page = 1, pageSize = 12 }) =>
        `/api/videos/subscriptions?page=${page}&pageSize=${pageSize}`,
      providesTags: ['Subscriptions'],
    }),
    getVideoById: builder.query<VideoDetailDto, number>({
      query: (id) => `/api/videos/${id}`,
      providesTags: (_result, _err, id) => [{ type: 'Video', id }],
    }),
    getHlsStatus: builder.query<
      { status: string; hlsManifestUrl: string | null },
      number
    >({
      query: (id) => `/api/videos/${id}/hls-status`,
    }),
    createVideo: builder.mutation<{ id: number; title: string }, SaveVideoPayload>({
      query: (body) => ({ url: '/api/videos', method: 'POST', body }),
      invalidatesTags: ['Videos', 'MyVideos', 'Analytics', 'Subscriptions'],
    }),
    updateVideo: builder.mutation<
      { id: number; title: string },
      { id: number; data: SaveVideoPayload }
    >({
      query: ({ id, data }) => ({ url: `/api/videos/${id}`, method: 'PUT', body: data }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Video', id },
        'Videos',
        'MyVideos',
        'Analytics',
      ],
    }),
    deleteVideo: builder.mutation<{ success: boolean }, number>({
      query: (id) => ({ url: `/api/videos/${id}`, method: 'DELETE' }),
      invalidatesTags: (_r, _e, id) => [
        { type: 'Video', id },
        'Videos',
        'MyVideos',
        'Analytics',
        'History',
        'Playlists',
      ],
    }),

    // ==================== INTERACTIONS ====================
    toggleLike: builder.mutation<
      { likesCount: number; dislikesCount: number; isLiked: boolean; isDisliked: boolean },
      { videoId: number; isLike: boolean }
    >({
      query: ({ videoId, isLike }) => ({
        url: `/api/videos/${videoId}/like`,
        method: 'POST',
        body: { isLike },
      }),
      async onQueryStarted({ videoId, isLike }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
            if (isLike) {
              if (draft.isLiked) {
                draft.isLiked = false;
                draft.likesCount = Math.max(0, draft.likesCount - 1);
              } else {
                draft.isLiked = true;
                draft.likesCount += 1;
                if (draft.isDisliked) {
                  draft.isDisliked = false;
                  draft.dislikesCount = Math.max(0, draft.dislikesCount - 1);
                }
              }
            } else {
              if (draft.isDisliked) {
                draft.isDisliked = false;
                draft.dislikesCount = Math.max(0, draft.dislikesCount - 1);
              } else {
                draft.isDisliked = true;
                draft.dislikesCount += 1;
                if (draft.isLiked) {
                  draft.isLiked = false;
                  draft.likesCount = Math.max(0, draft.likesCount - 1);
                }
              }
            }
          })
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
              draft.likesCount = data.likesCount;
              draft.dislikesCount = data.dislikesCount;
              draft.isLiked = data.isLiked;
              draft.isDisliked = data.isDisliked;
            })
          );
        } catch {
          patch.undo();
        }
      },
    }),
    addComment: builder.mutation<CommentDto, { videoId: number; content: string }>({
      query: ({ videoId, content }) => ({
        url: `/api/videos/${videoId}/comments`,
        method: 'POST',
        body: { content },
      }),
      async onQueryStarted({ videoId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
              draft.comments.unshift(data);
            })
          );
        } catch {
          // Handled by caller
        }
      },
    }),
    deleteComment: builder.mutation<
      { success: boolean },
      { commentId: number; videoId: number }
    >({
      query: ({ commentId }) => ({
        url: `/api/comments/${commentId}`,
        method: 'DELETE',
      }),
      async onQueryStarted({ commentId, videoId }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
            draft.comments = draft.comments.filter((c) => c.id !== commentId);
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    // ==================== CHANNELS & STUDIO ====================
    getPublicChannel: builder.query<PublicChannelDto, string | number>({
      query: (idOrHandle) =>
        `/api/channels/${encodeURIComponent(String(idOrHandle))}`,
      providesTags: (_r, _e, idOrHandle) => [
        'PublicChannel',
        { type: 'PublicChannel', id: String(idOrHandle) },
      ],
    }),
    getPublicChannelVideos: builder.query<
      PublicChannelVideosResponse,
      { id: number; sort?: 'newest' | 'views'; page?: number; pageSize?: number }
    >({
      query: ({ id, sort = 'newest', page = 1, pageSize = 12 }) =>
        `/api/channels/${id}/videos?sort=${sort}&page=${page}&pageSize=${pageSize}`,
      providesTags: ['Videos'],
    }),
    getSubscribedChannels: builder.query<SubscribedChannelsResponse, void>({
      query: () => '/api/subscriptions',
      providesTags: ['Subscriptions'],
    }),
    getMyChannel: builder.query<ChannelProfileDto, void>({
      query: () => '/api/channels/me',
      providesTags: ['Channel'],
    }),
    updateMyChannel: builder.mutation<
      {
        id: number;
        name: string;
        handle: string | null;
        about: string | null;
        avatarUrl: string | null;
        bannerUrl: string | null;
      },
      UpdateChannelPayload
    >({
      query: (body) => ({ url: '/api/channels/me', method: 'PUT', body }),
      invalidatesTags: ['Channel', 'PublicChannel', 'Analytics', 'Videos'],
    }),
    getMyVideos: builder.query<
      ChannelVideosResponse,
      { search?: string; sort?: 'newest' | 'views' | 'title'; page?: number; pageSize?: number }
    >({
      query: ({ search, sort = 'newest', page = 1, pageSize = 20 }) => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        params.set('sort', sort);
        params.set('page', String(page));
        params.set('pageSize', String(pageSize));
        return `/api/channels/me/videos?${params.toString()}`;
      },
      providesTags: ['MyVideos'],
    }),
    getMyAnalytics: builder.query<ChannelAnalyticsDto, void>({
      query: () => '/api/channels/me/analytics',
      providesTags: ['Analytics'],
    }),
    toggleSubscribe: builder.mutation<
      { isSubscribed: boolean; subscribersCount: number },
      { channelId: number; videoId?: number }
    >({
      query: ({ channelId }) => ({
        url: `/api/channels/${channelId}/subscribe`,
        method: 'POST',
      }),
      async onQueryStarted({ videoId }, { dispatch, queryFulfilled }) {
        let patch: { undo: () => void } | null = null;
        if (videoId) {
          patch = dispatch(
            vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
              draft.isSubscribed = !draft.isSubscribed;
              draft.subscribersCount = Math.max(
                0,
                draft.subscribersCount + (draft.isSubscribed ? 1 : -1)
              );
            })
          );
        }
        try {
          const { data } = await queryFulfilled;
          if (videoId) {
            dispatch(
              vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
                draft.isSubscribed = data.isSubscribed;
                draft.subscribersCount = data.subscribersCount;
              })
            );
          }
        } catch {
          patch?.undo();
        }
      },
      invalidatesTags: ['Subscriptions', 'PublicChannel'],
    }),

    // ==================== WATCH HISTORY ====================
    getHistory: builder.query<{ items: WatchHistoryItemDto[] }, void>({
      query: () => '/api/history',
      providesTags: ['History'],
    }),
    upsertHistory: builder.mutation<
      { success: boolean },
      { videoId: number; progressSeconds: number; durationSeconds: number }
    >({
      query: ({ videoId, progressSeconds, durationSeconds }) => ({
        url: `/api/history/${videoId}`,
        method: 'POST',
        body: { progressSeconds, durationSeconds },
      }),
      invalidatesTags: ['History'],
    }),
    removeHistoryItem: builder.mutation<{ success: boolean }, number>({
      query: (videoId) => ({ url: `/api/history/${videoId}`, method: 'DELETE' }),
      invalidatesTags: ['History'],
    }),
    clearHistory: builder.mutation<{ success: boolean }, void>({
      query: () => ({ url: '/api/history', method: 'DELETE' }),
      invalidatesTags: ['History'],
    }),

    // ==================== PLAYLISTS ====================
    getPlaylists: builder.query<PlaylistSummaryDto[], void>({
      query: () => '/api/playlists',
      providesTags: ['Playlists'],
    }),
    getPlaylistById: builder.query<PlaylistDetailDto, number>({
      query: (id) => `/api/playlists/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Playlist', id }],
    }),
    createPlaylist: builder.mutation<PlaylistSummaryDto, { name: string }>({
      query: (body) => ({ url: '/api/playlists', method: 'POST', body }),
      invalidatesTags: ['Playlists'],
    }),
    deletePlaylist: builder.mutation<{ success: boolean }, number>({
      query: (id) => ({ url: `/api/playlists/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Playlists'],
    }),
    addVideoToPlaylist: builder.mutation<
      { success: boolean },
      { playlistId: number; videoId: number }
    >({
      query: ({ playlistId, videoId }) => ({
        url: `/api/playlists/${playlistId}/videos`,
        method: 'POST',
        body: { videoId },
      }),
      invalidatesTags: (_r, _e, { playlistId }) => [
        'Playlists',
        { type: 'Playlist', id: playlistId },
      ],
    }),
    removeVideoFromPlaylist: builder.mutation<
      { success: boolean },
      { playlistId: number; videoId: number }
    >({
      query: ({ playlistId, videoId }) => ({
        url: `/api/playlists/${playlistId}/videos/${videoId}`,
        method: 'DELETE',
      }),
      invalidatesTags: (_r, _e, { playlistId }) => [
        'Playlists',
        { type: 'Playlist', id: playlistId },
      ],
    }),
    toggleWatchLater: builder.mutation<
      { isInWatchLater: boolean; playlistId: number },
      number
    >({
      query: (videoId) => ({
        url: `/api/playlists/watch-later/${videoId}`,
        method: 'POST',
      }),
      async onQueryStarted(videoId, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
            draft.isInWatchLater = !draft.isInWatchLater;
          })
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            vidpulseApi.util.updateQueryData('getVideoById', videoId, (draft) => {
              draft.isInWatchLater = data.isInWatchLater;
            })
          );
        } catch {
          patch.undo();
        }
      },
      invalidatesTags: ['Playlists'],
    }),

    // ==================== NOTIFICATIONS ====================
    getNotifications: builder.query<NotificationsResponse, void>({
      query: () => '/api/notifications',
      providesTags: ['Notifications'],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(setNotifications(data));
        } catch {
          // Ignore
        }
      },
    }),
    markNotificationRead: builder.mutation<{ success: boolean }, number>({
      query: (id) => ({ url: `/api/notifications/${id}/read`, method: 'PATCH' }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        dispatch(markNotificationRead(id));
        try {
          await queryFulfilled;
        } catch {
          // Next fetch reconciles
        }
      },
    }),
    markAllNotificationsRead: builder.mutation<{ success: boolean }, void>({
      query: () => ({ url: '/api/notifications/read-all', method: 'PATCH' }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        dispatch(markAllNotificationsRead());
        try {
          await queryFulfilled;
        } catch {
          // Next fetch reconciles
        }
      },
    }),

    // ==================== CATEGORIES & ADMIN ====================
    getCategories: builder.query<CategoryDto[], void>({
      query: () => '/api/categories',
      providesTags: ['Categories'],
    }),
    getAdminUsers: builder.query<AdminUserDto[], { search?: string }>({
      query: ({ search }) =>
        search
          ? `/api/admin/users?search=${encodeURIComponent(search)}`
          : '/api/admin/users',
      providesTags: ['AdminUsers'],
    }),
    updateUserRoles: builder.mutation<
      { id: number; roles: string[] },
      { userId: number; roles: string[] }
    >({
      query: ({ userId, roles }) => ({
        url: `/api/admin/users/${userId}/roles`,
        method: 'PUT',
        body: { roles },
      }),
      invalidatesTags: ['AdminUsers'],
    }),
    deleteAdminUser: builder.mutation<{ success: boolean }, number>({
      query: (userId) => ({ url: `/api/admin/users/${userId}`, method: 'DELETE' }),
      invalidatesTags: ['AdminUsers', 'Videos'],
    }),
    createCategory: builder.mutation<CategoryDto, { name: string }>({
      query: (body) => ({ url: '/api/admin/categories', method: 'POST', body }),
      invalidatesTags: ['Categories', 'Videos'],
    }),
    updateCategory: builder.mutation<CategoryDto, { id: number; name: string }>({
      query: ({ id, name }) => ({
        url: `/api/admin/categories/${id}`,
        method: 'PUT',
        body: { name },
      }),
      invalidatesTags: ['Categories', 'Videos'],
    }),
    deleteCategory: builder.mutation<{ success: boolean }, number>({
      query: (id) => ({ url: `/api/admin/categories/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Categories', 'Videos'],
    }),
    sendAdminTestEmail: builder.mutation<EmailSendResultDto, { toEmail: string }>({
      query: (body) => ({ url: '/api/admin/email/test', method: 'POST', body }),
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useGetMeQuery,
  useVerifyEmailMutation,
  useResendVerificationMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useGetSessionsQuery,
  useRevokeSessionMutation,
  useRevokeOtherSessionsMutation,
  useDeleteMyAccountMutation,
  useGetVideosFeedQuery,
  useGetSubscriptionsFeedQuery,
  useGetVideoByIdQuery,
  useGetHlsStatusQuery,
  useCreateVideoMutation,
  useUpdateVideoMutation,
  useDeleteVideoMutation,
  useToggleLikeMutation,
  useAddCommentMutation,
  useDeleteCommentMutation,
  useGetPublicChannelQuery,
  useGetPublicChannelVideosQuery,
  useGetSubscribedChannelsQuery,
  useGetMyChannelQuery,
  useUpdateMyChannelMutation,
  useGetMyVideosQuery,
  useGetMyAnalyticsQuery,
  useToggleSubscribeMutation,
  useGetHistoryQuery,
  useUpsertHistoryMutation,
  useRemoveHistoryItemMutation,
  useClearHistoryMutation,
  useGetPlaylistsQuery,
  useGetPlaylistByIdQuery,
  useCreatePlaylistMutation,
  useDeletePlaylistMutation,
  useAddVideoToPlaylistMutation,
  useRemoveVideoFromPlaylistMutation,
  useToggleWatchLaterMutation,
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
  useGetCategoriesQuery,
  useGetAdminUsersQuery,
  useUpdateUserRolesMutation,
  useDeleteAdminUserMutation,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useDeleteCategoryMutation,
  useSendAdminTestEmailMutation,
} = vidpulseApi;
