using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.AspNetCore.Identity;

namespace VidPulse.Api.Infrastructure.Data;

public class AppUser : IdentityUser<int>
{
    [Required]
    public string Name { get; set; } = string.Empty;
    public DateTime CreateAt { get; set; } = DateTime.UtcNow;
}

public class AppRole : IdentityRole<int>
{
    public DateTime CreateAt { get; set; } = DateTime.UtcNow;
}

[Table("Channals")]
public class Channel
{
    public int Id { get; set; }

    [Required]
    public string Name { get; set; } = string.Empty;

    public string? About { get; set; }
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

    [Required]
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
    public int CategoryId { get; set; }
    public int ChannelId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(CategoryId))]
    public Category? Category { get; set; }

    [ForeignKey(nameof(ChannelId))]
    public Channel? Channel { get; set; }
}

[Table("Comments")]
public class Comment
{
    public int Id { get; set; }
    public int AppUserId { get; set; }
    public int VideoId { get; set; }

    [Required]
    public string Content { get; set; } = string.Empty;

    public DateTime PostAt { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(AppUserId))]
    public AppUser? AppUser { get; set; }
}

[Table("LikesDislikes")]
public class LikeDislike
{
    public int AppUserId { get; set; }
    public int VideoId { get; set; }
    public bool like { get; set; } = true;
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
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;

    public ICollection<PlaylistVideo> Videos { get; set; } = [];
}

[Table("PlaylistVideos")]
public class PlaylistVideo
{
    public int PlaylistId { get; set; }
    public int VideoId { get; set; }
    public DateTime AddedAtUtc { get; set; } = DateTime.UtcNow;

    [ForeignKey(nameof(PlaylistId))]
    public Playlist? Playlist { get; set; }

    [ForeignKey(nameof(VideoId))]
    public Video? Video { get; set; }
}
