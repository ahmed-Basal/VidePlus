export interface UserDto {
  id: number;
  name: string;
  userName: string;
  email: string;
  roles: string[];
  channelId: number | null;
  channelName: string | null;
  channelHandle?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  emailConfirmed?: boolean;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: UserDto;
}

export interface CategoryDto {
  id: number;
  name: string;
  videoCount?: number;
}

export interface VideoCardDto {
  id: number;
  title: string;
  thumbnailUrl: string;
  videoUrl?: string;
  views: number;
  createdAt: string;
  channelId: number;
  channelName: string;
  channelHandle?: string | null;
  channelAvatarUrl?: string | null;
  categoryId: number;
  categoryName: string;
  isYouTube?: boolean;
}

export interface VideoFeedResponse {
  items: VideoCardDto[];
  categories: CategoryDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface SubscriptionsFeedResponse {
  items: VideoCardDto[];
  subscribedChannelCount: number;
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface CommentDto {
  id: number;
  appUserId: number;
  authorName: string;
  content: string;
  createdAt: string;
}

export interface VideoDetailDto {
  id: number;
  title: string;
  description: string;
  thumbnailUrl: string;
  videoUrl: string;
  isYouTube: boolean;
  embedUrl: string | null;
  hlsManifestUrl: string | null;
  hlsStatus: string;
  resumeSeconds: number;
  isInWatchLater: boolean;
  views: number;
  createdAt: string;
  categoryId: number;
  categoryName: string;
  channelId: number;
  channelName: string;
  channelHandle?: string | null;
  channelAvatarUrl?: string | null;
  channelOwnerUserId: number;
  subscribersCount: number;
  isSubscribed: boolean;
  isChannelOwner: boolean;
  likesCount: number;
  dislikesCount: number;
  isLiked: boolean;
  isDisliked: boolean;
  comments: CommentDto[];
  relatedVideos: VideoCardDto[];
}

export interface ChannelProfileDto {
  id: number;
  name: string;
  handle: string | null;
  about: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  createdAt: string;
  subscribersCount: number;
}

export interface PublicChannelDto {
  id: number;
  name: string;
  handle: string | null;
  about: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  createdAt: string;
  subscribersCount: number;
  videoCount: number;
  totalViews: number;
  isSubscribed: boolean;
  isOwner: boolean;
}

export interface PublicChannelVideosResponse {
  items: VideoCardDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface SubscribedChannelDto {
  id: number;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  subscribersCount: number;
  videoCount: number;
  subscribedAt: string;
}

export interface SubscribedChannelsResponse {
  items: SubscribedChannelDto[];
  totalCount: number;
}

export interface SessionDto {
  id: number;
  deviceInfo: string | null;
  ipAddress: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface UpdateChannelPayload {
  name: string;
  handle?: string | null;
  about?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
}

export interface UpdateProfilePayload {
  name: string;
  userName: string;
  bio?: string | null;
  avatarUrl?: string | null;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  currentRefreshToken?: string | null;
}

export interface ChannelVideoItemDto {
  id: number;
  title: string;
  thumbnailUrl: string;
  videoUrl?: string;
  views: number;
  likesCount: number;
  commentsCount: number;
  categoryName: string;
  createdAt: string;
  isYouTube?: boolean;
}

export interface ChannelVideosResponse {
  items: ChannelVideoItemDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ChannelAnalyticsDto {
  id: number;
  name: string;
  subscribersCount: number;
  totalVideos: number;
  totalViews: number;
  totalLikes: number;
  totalDislikes: number;
  totalComments: number;
  topVideos: {
    id: number;
    title: string;
    views: number;
    likesCount: number;
    commentsCount: number;
  }[];
  viewsByCategory: {
    category: string;
    videoCount: number;
    totalViews: number;
  }[];
}

export interface NotificationDto {
  id: number;
  actorUserId?: number;
  actorName?: string;
  type: string;
  title: string;
  message: string;
  linkUrl: string | null;
  targetUrl?: string | null;
  isRead: boolean;
  createdAt: string;
  createdAtUtc?: string;
}

export interface NotificationsResponse {
  items: NotificationDto[];
  unreadCount: number;
}

export interface WatchHistoryItemDto {
  videoId: number;
  title: string;
  thumbnailUrl: string;
  channelId: number;
  channelName: string;
  views: number;
  progressSeconds: number;
  durationSeconds: number;
  watchedAtUtc: string;
}

export interface PlaylistSummaryDto {
  id: number;
  name: string;
  isWatchLater: boolean;
  videoCount: number;
  thumbnailUrl: string | null;
  videoIds: number[];
  createdAtUtc: string;
}

export interface PlaylistDetailDto {
  id: number;
  name: string;
  isWatchLater: boolean;
  createdAtUtc: string;
  items: VideoCardDto[];
}

export interface AdminUserDto {
  id: number;
  name: string;
  userName: string;
  email: string;
  createdAt: string;
  roles: string[];
  channelId: number | null;
  channelName: string | null;
  videoCount: number;
  isCurrentAdmin: boolean;
}

export interface SaveVideoPayload {
  title: string;
  description: string;
  categoryId: number;
  videoUrl: string;
  thumbnailUrl?: string | null;
}

export interface EmailSendResultDto {
  sent: boolean;
  mode: string;
  message?: string;
  messageId?: string;
}
