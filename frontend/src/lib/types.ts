export interface UserDto {
  id: number;
  name: string;
  userName: string;
  email: string;
  roles: string[];
  channelId: number | null;
  channelName: string | null;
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
  views: number;
  createdAt: string;
  channelId: number;
  channelName: string;
  categoryId: number;
  categoryName: string;
  isYouTube: boolean;
}

export interface VideoFeedResponse {
  items: VideoCardDto[];
  categories: CategoryDto[];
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
  about: string;
  createdAt: string;
  subscribersCount: number;
}

export interface ChannelVideosResponse {
  items: {
    id: number;
    title: string;
    thumbnailUrl: string;
    views: number;
    likesCount: number;
    commentsCount: number;
    categoryName: string;
    createdAt: string;
    isYouTube: boolean;
  }[];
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
  type: string;
  title: string;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  items: NotificationDto[];
  unreadCount: number;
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

export interface SubscriptionsFeedResponse {
  items: VideoCardDto[];
  subscribedChannelCount: number;
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface WatchHistoryItemDto {
  videoId: number;
  title: string;
  thumbnailUrl: string;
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
