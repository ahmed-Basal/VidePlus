export interface UserDto {
  id: number;
  name: string;
  userName: string;
  email: string;
  roles: string[];
  channelId: number | null;
  channelName: string | null;
  emailConfirmed?: boolean;
  avatarUrl?: string | null;
  bio?: string | null;
  channelHandle?: string | null;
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
  channelHandle?: string | null;
  channelAvatarUrl?: string | null;
  categoryId: number;
  categoryName: string;
  isYouTube: boolean;
}

export interface SearchChannelSummaryDto {
  id: number;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  subscribersCount: number;
  videoCount: number;
}

export interface SearchSuggestionsResponse {
  videos: string[];
  channels: SearchChannelSummaryDto[];
}

export interface VideoFeedResponse {
  items: VideoCardDto[];
  categories: CategoryDto[];
  channels?: SearchChannelSummaryDto[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface LikedVideosResponse {
  items: VideoCardDto[];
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
  authorAvatarUrl?: string | null;
  parentCommentId?: number | null;
  updatedAtUtc?: string | null;
  isPinned?: boolean;
  isCreatorHearted?: boolean;
  likesCount?: number;
  isLiked?: boolean;
  replyCount?: number;
}

export interface CommentsPageResponse {
  items: CommentDto[];
  totalCount: number;
  totalCommentsCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface RepliesPageResponse {
  items: CommentDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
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
  channelHandle?: string | null;
  channelAvatarUrl?: string | null;
  commentsCount?: number;
  visibility?: "Public" | "WorkspaceOnly" | "Unlisted" | string;
  workspaceId?: number | null;
  workspaceName?: string | null;
  requiresPlaybackGrant?: boolean;
  isCompleted?: boolean;
}

export interface PlaybackGrantDto {
  streamUrl: string;
  azureSasUrl: string | null;
  hlsManifestUrl: string | null;
  expiresAtUtc: string;
  watermarkText: string;
}

export interface WorkspaceSummaryDto {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  allowedEmailDomain: string | null;
  planTier: string;
  storageQuotaBytes: number;
  usedStorageBytes: number;
  role: "Owner" | "Instructor" | "Learner" | string;
  memberCount: number;
  videoCount: number;
  courseCount: number;
  createdAtUtc: string;
  billingStatus?: string;
  maxSeats?: number;
  isSuspended?: boolean;
  brandLogoUrl?: string | null;
  brandPrimaryColor?: string | null;
}

export interface WorkspaceLessonDto {
  id: number;
  title: string;
  thumbnailUrl: string;
  views: number;
  fileSizeBytes: number;
  categoryId: number;
  categoryName: string;
  createdAt: string;
  progressSeconds: number;
  durationSeconds: number;
  isCompleted: boolean;
  publishAtUtc?: string | null;
  isScheduled?: boolean;
}

export interface WorkspaceCourseLessonDto {
  videoId: number;
  title: string;
  thumbnailUrl: string;
  sortOrder: number;
  isCompleted: boolean;
  progressSeconds: number;
  durationSeconds: number;
}

export interface WorkspaceCourseDto {
  id: number;
  name: string;
  description: string | null;
  lessonCount: number;
  completedCount: number;
  lessons: WorkspaceCourseLessonDto[];
  createdAtUtc: string;
}

export interface WorkspaceDetailDto {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  allowedEmailDomain: string | null;
  planTier: string;
  storageQuotaBytes: number;
  usedStorageBytes: number;
  role: "Owner" | "Instructor" | "Learner" | string;
  memberCount: number;
  createdAtUtc: string;
  videos: WorkspaceLessonDto[];
  courses: WorkspaceCourseDto[];
  billingStatus?: string;
  maxSeats?: number;
  isSuspended?: boolean;
  suspendedReason?: string | null;
  brandLogoUrl?: string | null;
  brandPrimaryColor?: string | null;
  allowedEmbedDomains?: string | null;
}

export interface PlanCatalogItemDto {
  tier: string;
  priceMonthlyUsd: number;
  storageQuotaBytes: number;
  maxSeats: number;
  allowEmailDomainRestriction: boolean;
  allowCsvExport: boolean;
  allowCustomBranding: boolean;
  allowEmbedDomains: boolean;
}

export interface BillingCheckoutResponse {
  mode: string;
  workspaceId: number;
  targetPlan: string;
  amountUsd: number;
  webhookUrl: string;
  webhookPayload: string;
  webhookSignature: string;
}

export interface WorkspaceAuditLogDto {
  id: number;
  actorUserId: number | null;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  ipAddress: string;
  createdAtUtc: string;
}

export interface CourseCertificateDto {
  certificateCode: string;
  learnerName: string;
  courseName: string;
  workspaceName: string;
  issuedAtUtc: string;
  verified?: boolean;
}

export interface AdminTenantItemDto {
  id: number;
  name: string;
  slug: string;
  ownerName: string;
  ownerEmail: string;
  planTier: string;
  billingStatus: string;
  maxSeats: number;
  memberCount: number;
  videoCount: number;
  storageQuotaBytes: number;
  usedStorageBytes: number;
  isSuspended: boolean;
  suspendedReason: string | null;
  createdAtUtc: string;
}

export interface AdminTenantsOverviewDto {
  totalWorkspaces: number;
  paidWorkspaces: number;
  suspendedWorkspaces: number;
  estimatedMrrUsd: number;
  totalStorageUsedBytes: number;
  tenants: AdminTenantItemDto[];
}

export interface WorkspaceMemberDto {
  userId: number;
  name: string;
  email: string;
  role: string;
  joinedAtUtc: string;
  expiresAtUtc: string | null;
}

export interface WorkspaceInviteDto {
  id: number;
  invitedEmail: string | null;
  role: string;
  maxUses: number;
  usedCount: number;
  expiresAtUtc: string;
  createdAtUtc: string;
  revokedAtUtc: string | null;
  token?: string;
  inviteUrl?: string;
}

export interface CourseLearnerProgressDto {
  userId: number;
  name: string;
  email: string;
  role: string;
  totalLessons: number;
  completedLessons: number;
  completionPercent: number;
  totalWatchedSeconds: number;
  lastActivityUtc: string | null;
}

export interface CourseProgressReportDto {
  courseId: number;
  courseName: string;
  totalLessons: number;
  learners: CourseLearnerProgressDto[];
}

export interface ChannelProfileDto {
  id: number;
  handle?: string | null;
  name: string;
  about: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  createdAt: string;
  subscribersCount: number;
}

export interface PublicChannelDto {
  id: number;
  handle: string | null;
  name: string;
  about: string | null;
  avatarUrl: string | null;
  bannerUrl: string | null;
  createdAt: string;
  subscribersCount: number;
  totalVideos: number;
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
  handle: string | null;
  name: string;
  avatarUrl: string | null;
  subscribersCount: number;
  videoCount: number;
}

export interface SubscribedChannelsResponse {
  items: SubscribedChannelDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface SessionDto {
  id: number;
  deviceInfo: string;
  ipAddress: string | null;
  createdAtUtc: string;
  expiresAtUtc: string;
  isCurrent: boolean;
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

export interface WatchHistoryResponse {
  items: WatchHistoryItemDto[];
  watchHistoryPaused: boolean;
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
  channelId?: number;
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
