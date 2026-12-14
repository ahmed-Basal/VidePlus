using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.AspNetCore.Identity;

namespace VidPulse.Api.Infrastructure.Data;

public class AppUser : IdentityUser<int>
{
    [Required]
    public string Name { get; set; } = string.Empty;
    public DateTime CreateAt { get; set; } = DateTime.UtcNow;

    [MaxLength(500)]
    public string? AvatarUrl { get; set; }

    [MaxLength(300)]
    public string? Bio { get; set; }

    public bool WatchHistoryPaused { get; set; }
}

public class AppRole : IdentityRole<int>
{
    public DateTime CreateAt { get; set; } = DateTime.UtcNow;
}

[Table("Channals")]
public class Channel
{
    public int Id { get; set; }

    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(40)]
    public string? Handle { get; set; }

    [MaxLength(1000)]
    public string? About { get; set; }

    [MaxLength(500)]
    public string? AvatarUrl { get; set; }

    [MaxLength(500)]
    public string? BannerUrl { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public int AppUserId { get; set; }

    [ForeignKey(nameof(AppUserId))]
    public AppUser? AppUser { get; set; }

    public ICollection<Subscription> Subscriptions { get; set; } = [];
    public ICollection<Video> Videos { get; set; } = [];
}

[Table("Subscriptions")]
public class Subscription
{
    public int AppUserId { get; set; }
    public int ChannalId { get; set; }

    [ForeignKey(nameof(ChannalId))]
    public Channel? Channel { get; set; }
}

[Table("Categories")]
public class Category
{
    public int Id { get; set; }

    [Required, MaxLength(60)]
    public string Name { get; set; } = string.Empty;
}

[Table("videos")]
public class Video
{
    public int Id { get; set; }

    [Required]
    public string ThumbnailUrl { get; set; } = string.Empty;

    [Required]
    public string Title { get; set; } = string.Empty;

    [Required]
    public string Description { get; set; } = string.Empty;

    [Required]
    public string VideoUrl { get; set; } = string.Empty;

    [MaxLength(300)]
    public string? HlsManifestUrl { get; set; }

    [MaxLength(30)]
    public string HlsStatus { get; set; } = "None";

    public int Views { get; set; }
    public int? DurationSeconds { get; set; }
    public int CategoryId { get; set; }
    public int ChannelId { get; set; }

    [Required, MaxLength(20)]
    public string Visibility { get; set; } = "Public"; // Public | WorkspaceOnly | Unlisted

    public int? WorkspaceId { get; set; }
    public long FileSizeBytes { get; set; }
    public DateTime? PublishAtUtc { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(CategoryId))]
    public Category? Category { get; set; }

    [ForeignKey(nameof(ChannelId))]
    public Channel? Channel { get; set; }

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }
}

[Table("Comments")]
public class Comment
{
    public int Id { get; set; }
    public int AppUserId { get; set; }
    public int VideoId { get; set; }
    public int? ParentCommentId { get; set; }

    [Required, MaxLength(2000)]
    public string Content { get; set; } = string.Empty;

    public DateTime PostAt { get; set; } = DateTime.UtcNow;
    public DateTime? UpdatedAtUtc { get; set; }
    public bool IsPinned { get; set; }
    public bool IsCreatorHearted { get; set; }

    [ForeignKey(nameof(AppUserId))]
    public AppUser? AppUser { get; set; }

    [ForeignKey(nameof(VideoId))]
    public Video? Video { get; set; }

    [ForeignKey(nameof(ParentCommentId))]
    public Comment? ParentComment { get; set; }

    public ICollection<Comment> Replies { get; set; } = [];
    public ICollection<CommentLike> Likes { get; set; } = [];
}

[Table("CommentLikes")]
public class CommentLike
{
    public int AppUserId { get; set; }
    public int CommentId { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(CommentId))]
    public Comment? Comment { get; set; }
}

[Table("LikesDislikes")]
public class LikeDislike
{
    public int AppUserId { get; set; }
    public int VideoId { get; set; }
    public bool like { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

[Table("RefreshTokens")]
public class RefreshToken
{
    public int Id { get; set; }
    public int UserId { get; set; }

    [Required, MaxLength(128)]
    public string TokenHash { get; set; } = string.Empty;

    public DateTime ExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAtUtc { get; set; }

    [MaxLength(128)]
    public string? ReplacedByTokenHash { get; set; }

    [MaxLength(64)]
    public string FamilyId { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? DeviceInfo { get; set; }

    [MaxLength(64)]
    public string? IpAddress { get; set; }
}

[Table("Notifications")]
public class Notification
{
    public int Id { get; set; }
    public int RecipientUserId { get; set; }
    public int ActorUserId { get; set; }

    [Required, MaxLength(120)]
    public string ActorName { get; set; } = string.Empty;

    [Required, MaxLength(40)]
    public string Type { get; set; } = string.Empty; // Comment | Like | Subscribe | NewVideo

    [Required, MaxLength(300)]
    public string Message { get; set; } = string.Empty;

    [MaxLength(300)]
    public string? TargetUrl { get; set; }

    public bool IsRead { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
}

[Table("WatchHistories")]
public class WatchHistory
{
    public int AppUserId { get; set; }
    public int VideoId { get; set; }
    public double ProgressSeconds { get; set; }
    public double DurationSeconds { get; set; }
    public double MaxWatchedSeconds { get; set; }
    public double TotalWatchedSeconds { get; set; }
    public bool IsCompleted { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public DateTime WatchedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(AppUserId))]
    public AppUser? AppUser { get; set; }

    [ForeignKey(nameof(VideoId))]
    public Video? Video { get; set; }
}

[Table("Playlists")]
public class Playlist
{
    public int Id { get; set; }
    public int AppUserId { get; set; }

    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    public bool IsWatchLater { get; set; }
    public int? WorkspaceId { get; set; }
    public bool IsCourse { get; set; }

    [MaxLength(500)]
    public string? Description { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }

    public ICollection<PlaylistVideo> Videos { get; set; } = [];
}

[Table("PlaylistVideos")]
public class PlaylistVideo
{
    public int PlaylistId { get; set; }
    public int VideoId { get; set; }
    public int SortOrder { get; set; }
    public DateTime AddedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(PlaylistId))]
    public Playlist? Playlist { get; set; }

    [ForeignKey(nameof(VideoId))]
    public Video? Video { get; set; }
}

[Table("Workspaces")]
public class Workspace
{
    public int Id { get; set; }
    public int OwnerUserId { get; set; }

    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [Required, MaxLength(60)]
    public string Slug { get; set; } = string.Empty;

    [MaxLength(1000)]
    public string? Description { get; set; }

    [MaxLength(120)]
    public string? AllowedEmailDomain { get; set; }

    [Required, MaxLength(30)]
    public string PlanTier { get; set; } = "Free";

    [Required, MaxLength(30)]
    public string BillingStatus { get; set; } = "Active"; // Active | PastDue | Canceled

    public int MaxSeats { get; set; } = 5;
    public long StorageQuotaBytes { get; set; } = 524_288_000; // 500 MB
    public long UsedStorageBytes { get; set; }
    public bool IsSuspended { get; set; }

    [MaxLength(300)]
    public string? SuspendedReason { get; set; }

    public DateTime? SuspendedAtUtc { get; set; }

    [MaxLength(500)]
    public string? BrandLogoUrl { get; set; }

    [MaxLength(20)]
    public string? BrandPrimaryColor { get; set; }

    [MaxLength(500)]
    public string? AllowedEmbedDomains { get; set; }

    [MaxLength(100)]
    public string? StripeCustomerId { get; set; }

    [MaxLength(100)]
    public string? StripeSubscriptionId { get; set; }

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(OwnerUserId))]
    public AppUser? Owner { get; set; }

    public ICollection<WorkspaceMember> Members { get; set; } = [];
    public ICollection<WorkspaceInvite> Invites { get; set; } = [];
    public ICollection<Video> Videos { get; set; } = [];
    public ICollection<Playlist> Courses { get; set; } = [];
}

[Table("WorkspaceMembers")]
public class WorkspaceMember
{
    public int WorkspaceId { get; set; }
    public int AppUserId { get; set; }

    [Required, MaxLength(20)]
    public string Role { get; set; } = "Learner"; // Owner | Instructor | Learner

    public DateTime JoinedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? ExpiresAtUtc { get; set; }

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }

    [ForeignKey(nameof(AppUserId))]
    public AppUser? User { get; set; }
}

[Table("WorkspaceInvites")]
public class WorkspaceInvite
{
    public int Id { get; set; }
    public int WorkspaceId { get; set; }
    public int CreatedByUserId { get; set; }

    [Required, MaxLength(128)]
    public string TokenHash { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? InvitedEmail { get; set; }

    [Required, MaxLength(20)]
    public string Role { get; set; } = "Learner"; // Instructor | Learner

    public int MaxUses { get; set; } = 1;
    public int UsedCount { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAtUtc { get; set; }

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }

    [ForeignKey(nameof(CreatedByUserId))]
    public AppUser? CreatedBy { get; set; }
}

[Table("ProcessedWebhookEvents")]
public class ProcessedWebhookEvent
{
    [Key, MaxLength(128)]
    public string EventId { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Provider { get; set; } = "Sandbox";

    [Required, MaxLength(80)]
    public string EventType { get; set; } = string.Empty;

    public int? WorkspaceId { get; set; }
    public DateTime ProcessedAtUtc { get; set; } = DateTime.UtcNow;
}

[Table("WorkspaceAuditLogs")]
public class WorkspaceAuditLog
{
    public int Id { get; set; }
    public int WorkspaceId { get; set; }
    public int? ActorUserId { get; set; }

    [Required, MaxLength(200)]
    public string ActorEmail { get; set; } = string.Empty;

    [Required, MaxLength(80)]
    public string Action { get; set; } = string.Empty;

    [Required, MaxLength(50)]
    public string TargetType { get; set; } = string.Empty;

    [MaxLength(80)]
    public string TargetId { get; set; } = string.Empty;

    [MaxLength(500)]
    public string Details { get; set; } = string.Empty;

    [MaxLength(64)]
    public string IpAddress { get; set; } = string.Empty;

    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }
}

[Table("CourseCertificates")]
public class CourseCertificate
{
    public int Id { get; set; }

    [Required, MaxLength(40)]
    public string CertificateCode { get; set; } = string.Empty;

    public int WorkspaceId { get; set; }
    public int CourseId { get; set; }
    public int AppUserId { get; set; }

    [Required, MaxLength(120)]
    public string LearnerName { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string CourseName { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string WorkspaceName { get; set; } = string.Empty;

    public DateTime IssuedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(WorkspaceId))]
    public Workspace? Workspace { get; set; }

    [ForeignKey(nameof(CourseId))]
    public Playlist? Course { get; set; }

    [ForeignKey(nameof(AppUserId))]
    public AppUser? User { get; set; }
}
