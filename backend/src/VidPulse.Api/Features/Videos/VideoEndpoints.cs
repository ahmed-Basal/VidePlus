using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Notifications;
using VidPulse.Api.Infrastructure.Storage;
using VidPulse.Api.Infrastructure.Streaming;

namespace VidPulse.Api.Features.Videos;

public sealed record VideoCardDto(
    int Id,
    string Title,
    string ThumbnailUrl,
    string VideoUrl,
    int Views,
    DateTime CreatedAt,
    int CategoryId,
    string CategoryName,
    int ChannelId,
    string ChannelName,
    string? ChannelHandle = null,
    string? ChannelAvatarUrl = null);

public sealed record CommentDto(
    int Id,
    int AppUserId,
    string AuthorName,
    string Content,
    DateTime CreatedAt,
    string? AuthorAvatarUrl = null,
    int? ParentCommentId = null,
    DateTime? UpdatedAtUtc = null,
    bool IsPinned = false,
    bool IsCreatorHearted = false,
    int LikesCount = 0,
    bool IsLiked = false,
    int ReplyCount = 0);

public sealed record SearchChannelSummaryDto(
    int Id,
    string Name,
    string? Handle,
    string? AvatarUrl,
    int SubscribersCount,
    int VideoCount);

public sealed record VideoDetailDto(
    int Id,
    string Title,
    string Description,
    string ThumbnailUrl,
    string VideoUrl,
    bool IsYouTube,
    string? EmbedUrl,
    string? HlsManifestUrl,
    string HlsStatus,
    double ResumeSeconds,
    bool IsInWatchLater,
    int Views,
    DateTime CreatedAt,
    int CategoryId,
    string CategoryName,
    int ChannelId,
    string ChannelName,
    int ChannelOwnerUserId,
    int SubscribersCount,
    bool IsSubscribed,
    bool IsChannelOwner,
    int LikesCount,
    int DislikesCount,
    bool IsLiked,
    bool IsDisliked,
    IReadOnlyList<CommentDto> Comments,
    IReadOnlyList<VideoCardDto> RelatedVideos,
    string? ChannelHandle = null,
    string? ChannelAvatarUrl = null,
    int CommentsCount = 0,
    string Visibility = "Public",
    int? WorkspaceId = null,
    string? WorkspaceName = null,
    bool RequiresPlaybackGrant = false,
    bool IsCompleted = false);

public sealed record SaveVideoRequest(
    string Title,
    string Description,
    int CategoryId,
    string VideoUrl,
    string? ThumbnailUrl,
    string? Visibility = null,
    int? WorkspaceId = null,
    long? FileSizeBytes = null,
    DateTime? PublishAtUtc = null);

public sealed partial class VideoEndpoints : IEndpoint
{
    [GeneratedRegex(@"^[a-zA-Z0-9._-]+\.(m3u8|ts)$")]
    private static partial Regex HlsFileRegex();

    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/videos").WithTags("Videos");

        group.MapGet("/", GetFeedAsync).AllowAnonymous();
        group.MapGet("/trending", GetTrendingAsync).AllowAnonymous();
        group.MapGet("/liked", GetLikedVideosAsync).RequireAuthorization();
        group.MapGet("/subscriptions", GetSubscriptionsFeedAsync).RequireAuthorization();
        group.MapGet("/{id:int}", GetByIdAsync).AllowAnonymous();
        group.MapPost("/{id:int}/playback-grant", CreatePlaybackGrantAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapGet("/{id:int}/embed-config", GetEmbedConfigAsync).RequireAuthorization();
        group.MapGet("/{id:int}/stream", StreamVideoAsync).AllowAnonymous();
        group.MapGet("/{id:int}/hls-status", GetHlsStatusAsync).AllowAnonymous();
        group.MapGet("/{id:int}/hls/{fileName}", ServeHlsFileAsync).AllowAnonymous();
        group.MapPost("/", CreateVideoAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapPut("/{id:int}", UpdateVideoAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapDelete("/{id:int}", DeleteVideoAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapPost("/upload", UploadMediaAsync).RequireAuthorization().RequireRateLimiting("upload").DisableAntiforgery();

        app.MapGet("/api/search/suggestions", GetSearchSuggestionsAsync).AllowAnonymous().WithTags("Videos");
    }

    private static async Task<IResult> GetLikedVideosAsync(
        HttpContext http,
        AppDbContext db,
        int page = 1,
        int pageSize = 12,
        CancellationToken ct = default)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var isAdmin = http.User.IsAdmin();
        var nowUtc = DateTime.UtcNow;

        var likedQuery = from l in db.LikesDislikes.AsNoTracking()
                         join v in db.Videos.AsNoTracking() on l.VideoId equals v.Id
                         where l.AppUserId == userId.Value && l.like &&
                               (v.Visibility != VideoVisibilities.WorkspaceOnly ||
                                isAdmin ||
                                (v.Channel != null && v.Channel.AppUserId == userId.Value) ||
                                (v.WorkspaceId != null &&
                                 v.Workspace != null &&
                                 !v.Workspace.IsSuspended &&
                                 db.WorkspaceMembers.Any(m =>
                                     m.WorkspaceId == v.WorkspaceId &&
                                     m.AppUserId == userId.Value &&
                                     (m.ExpiresAtUtc == null || m.ExpiresAtUtc > nowUtc) &&
                                     (v.PublishAtUtc == null || v.PublishAtUtc <= nowUtc ||
                                      m.Role == WorkspaceRoles.Owner || m.Role == WorkspaceRoles.Instructor))))
                         orderby l.CreatedAtUtc descending, v.Id descending
                         select new VideoCardDto(
                             v.Id,
                             v.Title,
                             v.ThumbnailUrl,
                             v.VideoUrl,
                             v.Views,
                             v.CreatedAt,
                             v.CategoryId,
                             v.Category != null ? v.Category.Name : "General",
                             v.ChannelId,
                             v.Channel != null ? v.Channel.Name : "Creator",
                             v.Channel != null ? v.Channel.Handle : null,
                             v.Channel != null ? v.Channel.AvatarUrl : null);

        var totalCount = await likedQuery.CountAsync(ct);
        var items = await likedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return Results.Ok(new
        {
            items,
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private const int TrendingCandidateWindow = 250;

    private static async Task<(List<VideoCardDto> Items, int TotalCount)> QueryTrendingPageAsync(
        IQueryable<Video> query,
        AppDbContext db,
        int page,
        int pageSize,
        CancellationToken ct)
    {
        var totalCount = await query.CountAsync(ct);

        // Bound candidate pool in SQL to prevent loading unbounded tables into application memory
        var candidates = await query
            .OrderByDescending(v => v.CreatedAt)
            .ThenByDescending(v => v.Views)
            .Take(TrendingCandidateWindow)
            .Select(v => new
            {
                Dto = new VideoCardDto(
                    v.Id,
                    v.Title,
                    v.ThumbnailUrl,
                    v.VideoUrl,
                    v.Views,
                    v.CreatedAt,
                    v.CategoryId,
                    v.Category != null ? v.Category.Name : "General",
                    v.ChannelId,
                    v.Channel != null ? v.Channel.Name : "Creator",
                    v.Channel != null ? v.Channel.Handle : null,
                    v.Channel != null ? v.Channel.AvatarUrl : null),
                LikesCount = db.LikesDislikes.Count(l => l.VideoId == v.Id && l.like),
                CommentsCount = db.Comments.Count(c => c.VideoId == v.Id)
            })
            .ToListAsync(ct);

        var now = DateTime.UtcNow;
        var ranked = candidates
            .Select(x =>
            {
                var ageHours = Math.Max(0.5, (now - x.Dto.CreatedAt).TotalHours);
                var engagement = x.Dto.Views + (x.LikesCount * 10.0) + (x.CommentsCount * 15.0);
                var score = engagement / Math.Pow(ageHours + 2.0, 1.2);
                return new { x.Dto, Score = score };
            })
            .OrderByDescending(x => x.Score)
            .ThenByDescending(x => x.Dto.Id)
            .ToList();

        var items = ranked
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => x.Dto)
            .ToList();

        return (items, Math.Min(totalCount, ranked.Count));
    }

    private static async Task<IResult> GetTrendingAsync(
        AppDbContext db,
        int? categoryId = null,
        int page = 1,
        int pageSize = 12,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Videos.AsNoTracking().Where(v => v.Visibility == VideoVisibilities.Public);
        if (categoryId.HasValue && categoryId.Value > 0)
        {
            query = query.Where(v => v.CategoryId == categoryId.Value);
        }

        var (items, totalCount) = await QueryTrendingPageAsync(query, db, page, pageSize, ct);

        return Results.Ok(new
        {
            items,
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> GetSearchSuggestionsAsync(
        AppDbContext db,
        string? q,
        CancellationToken ct = default)
    {
        var term = q?.Trim() ?? string.Empty;
        if (term.Length < 2)
        {
            return Results.Ok(new
            {
                videos = Array.Empty<string>(),
                channels = Array.Empty<SearchChannelSummaryDto>()
            });
        }

        var videos = await db.Videos.AsNoTracking()
            .Where(v => v.Visibility == VideoVisibilities.Public && v.Title.Contains(term))
            .OrderByDescending(v => v.Views)
            .Select(v => v.Title)
            .Distinct()
            .Take(6)
            .ToListAsync(ct);

        var channels = await db.Channels.AsNoTracking()
            .Where(c => c.Name.Contains(term) || (c.Handle != null && c.Handle.Contains(term)))
            .OrderByDescending(c => c.Subscriptions.Count)
            .Take(4)
            .Select(c => new SearchChannelSummaryDto(
                c.Id,
                c.Name,
                c.Handle,
                c.AvatarUrl,
                c.Subscriptions.Count,
                c.Videos.Count))
            .ToListAsync(ct);

        return Results.Ok(new { videos, channels });
    }

    private static async Task<IResult> GetSubscriptionsFeedAsync(
        HttpContext http,
        AppDbContext db,
        int page = 1,
        int pageSize = 12,
        CancellationToken ct = default)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var subscribedChannelIds = await db.Subscriptions.AsNoTracking()
            .Where(s => s.AppUserId == userId.Value)
            .Select(s => s.ChannalId)
            .ToListAsync(ct);

        if (subscribedChannelIds.Count == 0)
        {
            return Results.Ok(new
            {
                items = Array.Empty<VideoCardDto>(),
                subscribedChannelCount = 0,
                page,
                pageSize,
                totalCount = 0,
                totalPages = 0
            });
        }

        var query = db.Videos.AsNoTracking()
            .Where(v => v.Visibility == VideoVisibilities.Public && subscribedChannelIds.Contains(v.ChannelId))
            .OrderByDescending(v => v.CreatedAt)
            .ThenByDescending(v => v.Id);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(v => new VideoCardDto(
                v.Id,
                v.Title,
                v.ThumbnailUrl,
                v.VideoUrl,
                v.Views,
                v.CreatedAt,
                v.CategoryId,
                v.Category != null ? v.Category.Name : "General",
                v.ChannelId,
                v.Channel != null ? v.Channel.Name : "Creator",
                v.Channel != null ? v.Channel.Handle : null,
                v.Channel != null ? v.Channel.AvatarUrl : null))
            .ToListAsync(ct);

        return Results.Ok(new
        {
            items,
            subscribedChannelCount = subscribedChannelIds.Count,
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> GetFeedAsync(
        AppDbContext db,
        string? search,
        int? categoryId,
        string? sort,
        string? uploadedAfter = null,
        string? durationBucket = null,
        int page = 1,
        int pageSize = 12,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Videos.AsNoTracking().Where(v => v.Visibility == VideoVisibilities.Public);
        var trimmedSearch = search?.Trim();

        if (!string.IsNullOrWhiteSpace(trimmedSearch))
        {
            query = query.Where(v =>
                v.Title.Contains(trimmedSearch) ||
                v.Description.Contains(trimmedSearch) ||
                (v.Channel != null && (v.Channel.Name.Contains(trimmedSearch) || (v.Channel.Handle != null && v.Channel.Handle.Contains(trimmedSearch)))));
        }

        if (categoryId.HasValue && categoryId.Value > 0)
        {
            query = query.Where(v => v.CategoryId == categoryId.Value);
        }

        if (!string.IsNullOrWhiteSpace(uploadedAfter))
        {
            var now = DateTime.UtcNow;
            DateTime? cutoff = uploadedAfter.Trim().ToLowerInvariant() switch
            {
                "today" => now.AddDays(-1),
                "week" => now.AddDays(-7),
                "month" => now.AddDays(-30),
                "year" => now.AddDays(-365),
                _ => null
            };
            if (cutoff.HasValue)
            {
                query = query.Where(v => v.CreatedAt >= cutoff.Value);
            }
        }

        if (!string.IsNullOrWhiteSpace(durationBucket))
        {
            query = durationBucket.Trim().ToLowerInvariant() switch
            {
                "short" => query.Where(v => v.DurationSeconds.HasValue && v.DurationSeconds.Value < 240),
                "medium" => query.Where(v => v.DurationSeconds.HasValue && v.DurationSeconds.Value >= 240 && v.DurationSeconds.Value <= 1200),
                "long" => query.Where(v => v.DurationSeconds.HasValue && v.DurationSeconds.Value > 1200),
                _ => query
            };
        }

        var isTrendingSort = string.Equals(sort, "trending", StringComparison.OrdinalIgnoreCase);
        int totalCount;
        List<VideoCardDto> items;

        if (isTrendingSort)
        {
            (items, totalCount) = await QueryTrendingPageAsync(query, db, page, pageSize, ct);
        }
        else
        {
            query = sort?.ToLowerInvariant() switch
            {
                "views" => query.OrderByDescending(v => v.Views).ThenByDescending(v => v.Id),
                _ => query.OrderByDescending(v => v.CreatedAt).ThenByDescending(v => v.Id)
            };

            totalCount = await query.CountAsync(ct);
            items = await query
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(v => new VideoCardDto(
                    v.Id,
                    v.Title,
                    v.ThumbnailUrl,
                    v.VideoUrl,
                    v.Views,
                    v.CreatedAt,
                    v.CategoryId,
                    v.Category != null ? v.Category.Name : "General",
                    v.ChannelId,
                    v.Channel != null ? v.Channel.Name : "Creator",
                    v.Channel != null ? v.Channel.Handle : null,
                    v.Channel != null ? v.Channel.AvatarUrl : null))
                .ToListAsync(ct);
        }

        var categories = await db.Categories.AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new { c.Id, c.Name })
            .ToListAsync(ct);

        IReadOnlyList<SearchChannelSummaryDto> channels = Array.Empty<SearchChannelSummaryDto>();
        if (!string.IsNullOrWhiteSpace(trimmedSearch) && page == 1)
        {
            channels = await db.Channels.AsNoTracking()
                .Where(c => c.Name.Contains(trimmedSearch) || (c.Handle != null && c.Handle.Contains(trimmedSearch)))
                .OrderByDescending(c => c.Subscriptions.Count)
                .Take(4)
                .Select(c => new SearchChannelSummaryDto(
                    c.Id,
                    c.Name,
                    c.Handle,
                    c.AvatarUrl,
                    c.Subscriptions.Count,
                    c.Videos.Count))
                .ToListAsync(ct);
        }

        return Results.Ok(new
        {
            items,
            categories,
            channels,
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> GetByIdAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new
            {
                v.Id,
                v.Title,
                v.Description,
                v.ThumbnailUrl,
                v.VideoUrl,
                v.HlsManifestUrl,
                v.HlsStatus,
                v.Views,
                v.CreatedAt,
                v.CategoryId,
                CategoryName = v.Category != null ? v.Category.Name : "General",
                v.ChannelId,
                ChannelName = v.Channel != null ? v.Channel.Name : "Creator",
                ChannelHandle = v.Channel != null ? v.Channel.Handle : null,
                ChannelAvatarUrl = v.Channel != null ? v.Channel.AvatarUrl : null,
                ChannelOwnerUserId = v.Channel != null ? v.Channel.AppUserId : 0,
                v.Visibility,
                v.WorkspaceId,
                WorkspaceName = v.Workspace != null ? v.Workspace.Name : null,
                v.PublishAtUtc
            })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound(new { message = "Video not found." });

        var currentUserId = http.User.GetUserId();
        var allowed = await WorkspaceAccessHelper.CanAccessVideoAsync(
            db, video.Visibility, video.WorkspaceId, video.ChannelId, currentUserId, http.User.IsAdmin(), ct, video.PublishAtUtc);
        if (!allowed)
        {
            return Results.NotFound(new { message = "Video not found." });
        }

        // Atomic view count increment after authorization succeeds
        await db.Videos
            .Where(v => v.Id == id)
            .ExecuteUpdateAsync(s => s.SetProperty(v => v.Views, v => v.Views + 1), ct);
        var currentViews = video.Views + 1;

        var subscribersCount = await db.Subscriptions.AsNoTracking().CountAsync(s => s.ChannalId == video.ChannelId, ct);
        var isSubscribed = currentUserId.HasValue && await db.Subscriptions.AsNoTracking()
            .AnyAsync(s => s.ChannalId == video.ChannelId && s.AppUserId == currentUserId.Value, ct);

        var likesCount = await db.LikesDislikes.AsNoTracking().CountAsync(l => l.VideoId == id && l.like, ct);
        var dislikesCount = await db.LikesDislikes.AsNoTracking().CountAsync(l => l.VideoId == id && !l.like, ct);

        var userReaction = currentUserId.HasValue
            ? await db.LikesDislikes.AsNoTracking()
                .Where(l => l.VideoId == id && l.AppUserId == currentUserId.Value)
                .Select(l => (bool?)l.like)
                .FirstOrDefaultAsync(ct)
            : null;

        var commentsCount = await db.Comments.AsNoTracking()
            .CountAsync(c => c.VideoId == id, ct);

        var related = await db.Videos.AsNoTracking()
            .Where(v => v.Id != id && v.Visibility == VideoVisibilities.Public)
            .OrderByDescending(v => v.CategoryId == video.CategoryId)
            .ThenByDescending(v => v.Views)
            .Take(6)
            .Select(v => new VideoCardDto(
                v.Id,
                v.Title,
                v.ThumbnailUrl,
                v.VideoUrl,
                v.Views,
                v.CreatedAt,
                v.CategoryId,
                v.Category != null ? v.Category.Name : "General",
                v.ChannelId,
                v.Channel != null ? v.Channel.Name : "Creator",
                v.Channel != null ? v.Channel.Handle : null,
                v.Channel != null ? v.Channel.AvatarUrl : null))
            .ToListAsync(ct);

        var isYt = YouTubeHelper.IsYouTubeUrl(video.VideoUrl);
        var requiresPlaybackGrant = !isYt && string.Equals(video.Visibility, VideoVisibilities.WorkspaceOnly, StringComparison.OrdinalIgnoreCase);

        double resumeSeconds = 0;
        bool isCompleted = false;
        bool isInWatchLater = false;
        if (currentUserId.HasValue)
        {
            var hist = await db.WatchHistories.AsNoTracking()
                .Where(w => w.AppUserId == currentUserId.Value && w.VideoId == id)
                .Select(w => new { w.ProgressSeconds, w.IsCompleted })
                .FirstOrDefaultAsync(ct);
            if (hist != null)
            {
                resumeSeconds = hist.ProgressSeconds;
                isCompleted = hist.IsCompleted;
            }

            isInWatchLater = await db.PlaylistVideos.AsNoTracking()
                .AnyAsync(pv => pv.VideoId == id && pv.Playlist != null && pv.Playlist.AppUserId == currentUserId.Value && pv.Playlist.IsWatchLater, ct);
        }

        return Results.Ok(new VideoDetailDto(
            video.Id,
            video.Title,
            video.Description,
            video.ThumbnailUrl,
            requiresPlaybackGrant ? $"/api/videos/{video.Id}/stream" : video.VideoUrl,
            isYt,
            isYt ? YouTubeHelper.GetEmbedUrl(video.VideoUrl) : null,
            requiresPlaybackGrant ? null : video.HlsManifestUrl,
            video.HlsStatus,
            resumeSeconds,
            isInWatchLater,
            currentViews,
            video.CreatedAt,
            video.CategoryId,
            video.CategoryName,
            video.ChannelId,
            video.ChannelName,
            video.ChannelOwnerUserId,
            subscribersCount,
            isSubscribed,
            currentUserId.HasValue && currentUserId.Value == video.ChannelOwnerUserId,
            likesCount,
            dislikesCount,
            userReaction == true,
            userReaction == false,
            Array.Empty<CommentDto>(),
            related,
            video.ChannelHandle,
            video.ChannelAvatarUrl,
            commentsCount,
            video.Visibility,
            video.WorkspaceId,
            video.WorkspaceName,
            requiresPlaybackGrant,
            isCompleted));
    }

    private static async Task<IResult> CreatePlaybackGrantAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        IPlaybackTokenService tokenService,
        IMediaStorageService storage,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new
            {
                v.Id,
                v.VideoUrl,
                v.HlsManifestUrl,
                v.HlsStatus,
                v.Visibility,
                v.WorkspaceId,
                v.ChannelId,
                v.PublishAtUtc,
                WorkspaceSuspended = v.Workspace != null && v.Workspace.IsSuspended
            })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound(new { message = "Video not found." });

        if (video.WorkspaceSuspended)
        {
            return Results.Json(new { message = "This workspace is currently suspended." }, statusCode: StatusCodes.Status403Forbidden);
        }

        var allowed = await WorkspaceAccessHelper.CanAccessVideoAsync(
            db, video.Visibility, video.WorkspaceId, video.ChannelId, userId, http.User.IsAdmin(), ct, video.PublishAtUtc);
        if (!allowed) return Results.NotFound(new { message = "Video not found." });

        var ttl = TimeSpan.FromMinutes(10);
        var (sig, exp) = tokenService.CreateToken(id, userId.Value, ttl);
        var qs = $"uid={userId.Value}&exp={exp}&sig={Uri.EscapeDataString(sig)}";
        var streamUrl = $"/api/videos/{id}/stream?{qs}";
        var hlsManifestUrl = string.Equals(video.HlsStatus, "Ready", StringComparison.OrdinalIgnoreCase) && !string.IsNullOrWhiteSpace(video.HlsManifestUrl)
            ? $"{video.HlsManifestUrl}?{qs}"
            : null;
        var azureSasUrl = await storage.TryCreateBlobReadSasUrlAsync(video.VideoUrl, ttl, ct);

        var userEmail = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.Email ?? u.Name)
            .FirstOrDefaultAsync(ct) ?? $"user-{userId.Value}";

        return Results.Ok(new
        {
            streamUrl,
            azureSasUrl,
            hlsManifestUrl,
            expiresAtUtc = DateTimeOffset.FromUnixTimeSeconds(exp).UtcDateTime,
            watermarkText = $"{userEmail} • VidPulse"
        });
    }

    private static async Task<IResult> GetEmbedConfigAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new
            {
                v.Id,
                v.Visibility,
                v.WorkspaceId,
                v.ChannelId,
                v.PublishAtUtc,
                AllowedEmbedDomains = v.Workspace != null ? v.Workspace.AllowedEmbedDomains : null
            })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound(new { message = "Video not found." });

        var allowed = await WorkspaceAccessHelper.CanAccessVideoAsync(
            db, video.Visibility, video.WorkspaceId, video.ChannelId, userId, http.User.IsAdmin(), ct, video.PublishAtUtc);
        if (!allowed) return Results.NotFound(new { message = "Video not found." });

        var domains = (video.AllowedEmbedDomains ?? string.Empty)
            .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToArray();

        var frameAncestors = domains.Length == 0
            ? "'self'"
            : $"'self' {string.Join(' ', domains.Select(d => d.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? d : $"https://{d}"))}";

        return Results.Ok(new
        {
            videoId = id,
            allowedEmbedDomains = domains,
            cspHeader = $"frame-ancestors {frameAncestors}"
        });
    }

    private static async Task<IResult> StreamVideoAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        IMediaStorageService storage,
        IPlaybackTokenService tokenService,
        IConfiguration config,
        CancellationToken ct)
    {
        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new
            {
                v.VideoUrl,
                v.Visibility,
                WorkspaceSuspended = v.Workspace != null && v.Workspace.IsSuspended,
                AllowedEmbedDomains = v.Workspace != null ? v.Workspace.AllowedEmbedDomains : null
            })
            .FirstOrDefaultAsync(ct);

        if (video == null || string.IsNullOrWhiteSpace(video.VideoUrl)) return Results.NotFound();

        if (video.WorkspaceSuspended)
        {
            return Results.Json(new { message = "This workspace is currently suspended." }, statusCode: StatusCodes.Status403Forbidden);
        }

        if (string.Equals(video.Visibility, VideoVisibilities.WorkspaceOnly, StringComparison.OrdinalIgnoreCase))
        {
            if (!TryValidatePlaybackQuery(http, id, tokenService))
            {
                return Results.Json(new { message = "A valid signed playback grant is required." }, statusCode: StatusCodes.Status403Forbidden);
            }

            if (!string.IsNullOrWhiteSpace(video.AllowedEmbedDomains))
            {
                var domains = video.AllowedEmbedDomains
                    .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    .Select(d => d.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? d : $"https://{d}");
                http.Response.Headers["Content-Security-Policy"] = $"frame-ancestors 'self' {string.Join(' ', domains)}";
            }
        }

        var opened = await storage.OpenReadAsync(video.VideoUrl, ct);
        if (opened != null)
        {
            return Results.File(opened.Value.Stream, opened.Value.ContentType, enableRangeProcessing: true);
        }

        if (!IsAllowedStreamRedirect(video.VideoUrl, http, config))
        {
            return Results.BadRequest(new { message = "External video stream redirect host is not permitted." });
        }

        return Results.Redirect(video.VideoUrl);
    }

    private static bool TryValidatePlaybackQuery(HttpContext http, int videoId, IPlaybackTokenService tokenService)
    {
        var uidRaw = http.Request.Query["uid"].FirstOrDefault();
        var expRaw = http.Request.Query["exp"].FirstOrDefault();
        var sig = http.Request.Query["sig"].FirstOrDefault();

        return int.TryParse(uidRaw, out var uid) &&
               long.TryParse(expRaw, out var exp) &&
               tokenService.ValidateToken(videoId, uid, exp, sig);
    }

    private static bool IsAllowedStreamRedirect(string videoUrl, HttpContext http, IConfiguration config)
    {
        if (!Uri.TryCreate(videoUrl, UriKind.Absolute, out var uri)) return false;
        if (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) return false;

        var host = uri.Host;
        if (host.EndsWith(".blob.core.windows.net", StringComparison.OrdinalIgnoreCase) ||
            host.EndsWith(".cloudinary.com", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(host, "cloudinary.com", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(host, "youtube.com", StringComparison.OrdinalIgnoreCase) ||
            host.EndsWith(".youtube.com", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(host, "youtu.be", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(host, http.Request.Host.Host, StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        var extra = config.GetSection("Security:AllowedRedirectHosts").Get<string[]>() ?? [];
        return extra.Any(allowed =>
            !string.IsNullOrWhiteSpace(allowed) &&
            (string.Equals(host, allowed.Trim(), StringComparison.OrdinalIgnoreCase) ||
             host.EndsWith("." + allowed.Trim().TrimStart('.'), StringComparison.OrdinalIgnoreCase)));
    }

    private static async Task<IResult> GetHlsStatusAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var data = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new { status = v.HlsStatus, hlsManifestUrl = v.HlsManifestUrl, v.Visibility, v.WorkspaceId, v.ChannelId })
            .FirstOrDefaultAsync(ct);

        if (data == null) return Results.NotFound();

        var allowed = await WorkspaceAccessHelper.CanAccessVideoAsync(
            db, data.Visibility, data.WorkspaceId, data.ChannelId, http.User.GetUserId(), http.User.IsAdmin(), ct);
        if (!allowed) return Results.NotFound();

        var isPrivate = string.Equals(data.Visibility, VideoVisibilities.WorkspaceOnly, StringComparison.OrdinalIgnoreCase);
        return Results.Ok(new
        {
            data.status,
            hlsManifestUrl = isPrivate ? null : data.hlsManifestUrl
        });
    }

    private static async Task<IResult> ServeHlsFileAsync(
        int id,
        string fileName,
        HttpContext http,
        AppDbContext db,
        IPlaybackTokenService tokenService,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(fileName) || !HlsFileRegex().IsMatch(fileName))
        {
            return Results.BadRequest(new { message = "Invalid HLS segment name." });
        }

        var visibility = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => v.Visibility)
            .FirstOrDefaultAsync(ct);

        if (visibility == null) return Results.NotFound();

        var isPrivate = string.Equals(visibility, VideoVisibilities.WorkspaceOnly, StringComparison.OrdinalIgnoreCase);
        if (isPrivate && !TryValidatePlaybackQuery(http, id, tokenService))
        {
            return Results.Json(new { message = "A valid signed playback grant is required." }, statusCode: StatusCodes.Status403Forbidden);
        }

        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var hlsRoot = isPrivate
            ? Path.Combine(env.ContentRootPath, "private_hls")
            : Path.Combine(webRoot, "hls");
        var fullPath = Path.Combine(hlsRoot, id.ToString(), fileName);
        if (!File.Exists(fullPath))
        {
            return Results.NotFound();
        }

        if (isPrivate && fileName.EndsWith(".m3u8", StringComparison.OrdinalIgnoreCase))
        {
            var qs = http.Request.QueryString.Value ?? string.Empty;
            var lines = await File.ReadAllLinesAsync(fullPath, ct);
            var rewritten = lines.Select(line =>
            {
                var trimmed = line.Trim();
                if (string.IsNullOrEmpty(trimmed) || trimmed.StartsWith('#')) return line;
                return trimmed.Contains('?') ? line : $"{trimmed}{qs}";
            });
            return Results.Text(string.Join('\n', rewritten), "application/vnd.apple.mpegurl");
        }

        var contentType = fileName.EndsWith(".m3u8", StringComparison.OrdinalIgnoreCase)
            ? "application/vnd.apple.mpegurl"
            : "video/mp2t";

        return Results.File(fullPath, contentType);
    }

    private static async Task<IResult> CreateVideoAsync(
        SaveVideoRequest req,
        HttpContext http,
        AppDbContext db,
        SseNotificationBroker broker,
        IBackgroundEmailQueue emailQueue,
        IHlsTranscodeQueue hlsQueue,
        IConfiguration config,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var title = req.Title?.Trim() ?? string.Empty;
        var description = req.Description?.Trim() ?? string.Empty;
        var videoUrlInput = req.VideoUrl?.Trim() ?? string.Empty;

        if (title.Length is < 3 or > 150 || description.Length > 4000 || req.CategoryId <= 0 || !InputValidation.IsSafeMediaUrl(videoUrlInput))
        {
            return Results.BadRequest(new { message = "Invalid title (3-150 chars), description, category, or media URL." });
        }

        if (!await db.Categories.AnyAsync(c => c.Id == req.CategoryId, ct))
        {
            return Results.BadRequest(new { message = "Selected category does not exist." });
        }

        var channel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == userId.Value, ct);
        if (channel == null) return Results.BadRequest(new { message = "Create a channel in Studio before uploading." });

        var videoUrl = videoUrlInput;
        var thumbUrl = req.ThumbnailUrl?.Trim() ?? string.Empty;

        if (!string.IsNullOrWhiteSpace(thumbUrl) && !InputValidation.IsSafeMediaUrl(thumbUrl))
        {
            return Results.BadRequest(new { message = "Invalid thumbnail URL." });
        }

        var isYouTube = YouTubeHelper.IsYouTubeUrl(videoUrl);
        if (isYouTube)
        {
            videoUrl = YouTubeHelper.GetWatchUrl(videoUrl);
            if (string.IsNullOrWhiteSpace(thumbUrl))
            {
                thumbUrl = YouTubeHelper.GetThumbnailUrl(videoUrl) ?? string.Empty;
            }
        }

        if (string.IsNullOrWhiteSpace(thumbUrl))
        {
            thumbUrl = "https://placehold.co/640x360/18181b/ffffff?text=VidPulse";
        }

        var visibility = VideoVisibilities.Normalize(req.Visibility);
        if (req.Visibility != null && !VideoVisibilities.IsValid(req.Visibility))
        {
            return Results.BadRequest(new { message = "Invalid visibility. Use Public, WorkspaceOnly, or Unlisted." });
        }

        int? workspaceId = null;
        if (string.Equals(visibility, VideoVisibilities.WorkspaceOnly, StringComparison.Ordinal))
        {
            if (!req.WorkspaceId.HasValue || req.WorkspaceId.Value <= 0)
            {
                return Results.BadRequest(new { message = "WorkspaceId is required for WorkspaceOnly videos." });
            }

            var wsMeta = await db.Workspaces.AsNoTracking()
                .Where(w => w.Id == req.WorkspaceId.Value)
                .Select(w => new { w.Id, w.IsSuspended })
                .FirstOrDefaultAsync(ct);
            if (wsMeta == null)
            {
                return Results.NotFound(new { message = "Workspace not found." });
            }
            if (wsMeta.IsSuspended)
            {
                return Results.Json(new { message = "This workspace is currently suspended." }, statusCode: StatusCodes.Status403Forbidden);
            }

            if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, req.WorkspaceId.Value, userId.Value, http.User.IsAdmin(), ct))
            {
                return Results.Forbid();
            }

            workspaceId = req.WorkspaceId.Value;
        }

        var privateContainer = config["AzureBlobSettings:PrivateVideosContainer"] ?? "vidpulse-private-videos";
        var isPrivateMediaUrl = InputValidation.IsPrivateMediaUrl(videoUrl, privateContainer);
        if (isPrivateMediaUrl && !string.Equals(visibility, VideoVisibilities.WorkspaceOnly, StringComparison.Ordinal))
        {
            return Results.BadRequest(new { message = "Private storage URLs can only be attached to WorkspaceOnly videos." });
        }

        if (isPrivateMediaUrl && workspaceId.HasValue)
        {
            var ownedByOtherWorkspace = await db.Videos.AsNoTracking()
                .AnyAsync(v => v.VideoUrl == videoUrl && v.WorkspaceId != null && v.WorkspaceId != workspaceId.Value, ct);
            if (ownedByOtherWorkspace && !http.User.IsAdmin())
            {
                return Results.Forbid();
            }
        }

        var entity = new Video
        {
            Title = title,
            Description = description,
            CategoryId = req.CategoryId,
            ChannelId = channel.Id,
            VideoUrl = videoUrl,
            ThumbnailUrl = thumbUrl,
            HlsStatus = isYouTube ? "None" : "Processing",
            Visibility = visibility,
            WorkspaceId = workspaceId,
            FileSizeBytes = Math.Max(0, req.FileSizeBytes ?? 0),
            PublishAtUtc = req.PublishAtUtc,
            CreatedAt = DateTime.UtcNow,
            Views = 0
        };

        db.Videos.Add(entity);
        await db.SaveChangesAsync(ct);

        if (!isYouTube)
        {
            hlsQueue.Enqueue(entity.Id);
        }

        var frontendBaseUrl = (config["Frontend:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
        if (workspaceId.HasValue)
        {
            var memberIds = await db.WorkspaceMembers.AsNoTracking()
                .Where(m => m.WorkspaceId == workspaceId.Value && m.AppUserId != userId.Value)
                .Select(m => m.AppUserId)
                .ToListAsync(ct);

            await broker.PublishBatchAsync(
                db,
                memberIds,
                userId.Value,
                channel.Name,
                "NewVideo",
                $"New lesson added: {entity.Title}",
                $"/watch/{entity.Id}",
                ct);
        }
        else if (string.Equals(visibility, VideoVisibilities.Public, StringComparison.Ordinal))
        {
            // Notify subscribers in real time via SSE (single SQL batch) + Brevo email for public uploads
            var subscribers = await db.Subscriptions.AsNoTracking()
                .Where(s => s.ChannalId == channel.Id)
                .Join(db.Users.AsNoTracking(),
                    s => s.AppUserId,
                    u => u.Id,
                    (s, u) => new { u.Id, u.Email, u.Name })
                .ToListAsync(ct);

            await broker.PublishBatchAsync(
                db,
                subscribers.Select(s => s.Id),
                userId.Value,
                channel.Name,
                "NewVideo",
                $"{channel.Name} uploaded: {entity.Title}",
                $"/watch/{entity.Id}",
                ct);

            foreach (var sub in subscribers)
            {
                if (sub.Id != userId.Value && !string.IsNullOrWhiteSpace(sub.Email))
                {
                    emailQueue.EnqueueNotification(new QueuedNotificationEmail(
                        sub.Email,
                        sub.Name,
                        $"{channel.Name} uploaded a new video",
                        $"New upload from {channel.Name}",
                        $"{channel.Name} just published \"{entity.Title}\" on VidPulse.",
                        $"{frontendBaseUrl}/watch/{entity.Id}",
                        "Watch Now"));
                }
            }
        }

        return Results.Created($"/api/videos/{entity.Id}", new { id = entity.Id, title = entity.Title, visibility = entity.Visibility, workspaceId = entity.WorkspaceId });
    }

    private static async Task<IResult> UpdateVideoAsync(
        int id,
        SaveVideoRequest req,
        HttpContext http,
        AppDbContext db,
        IHlsTranscodeQueue hlsQueue,
        IConfiguration config,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var video = await db.Videos.Include(v => v.Channel).FirstOrDefaultAsync(v => v.Id == id, ct);
        if (video == null) return Results.NotFound();

        if (video.Channel?.AppUserId != userId.Value && !http.User.IsAdmin())
        {
            return Results.Forbid();
        }

        var title = req.Title?.Trim() ?? string.Empty;
        var description = req.Description?.Trim() ?? string.Empty;
        if (title.Length is < 3 or > 150 || description.Length > 4000 || req.CategoryId <= 0)
        {
            return Results.BadRequest(new { message = "Invalid title, description, or category." });
        }

        if (!await db.Categories.AnyAsync(c => c.Id == req.CategoryId, ct))
        {
            return Results.BadRequest(new { message = "Selected category does not exist." });
        }

        video.Title = title;
        video.Description = description;
        video.CategoryId = req.CategoryId;

        if (req.PublishAtUtc.HasValue)
        {
            video.PublishAtUtc = req.PublishAtUtc.Value;
        }

        if (!string.IsNullOrWhiteSpace(req.Visibility))
        {
            if (!VideoVisibilities.IsValid(req.Visibility))
                return Results.BadRequest(new { message = "Invalid visibility." });

            var nextVisibility = VideoVisibilities.Normalize(req.Visibility);
            if (nextVisibility == VideoVisibilities.WorkspaceOnly)
            {
                var targetWsId = req.WorkspaceId ?? video.WorkspaceId;
                if (!targetWsId.HasValue || !await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, targetWsId.Value, userId.Value, http.User.IsAdmin(), ct))
                    return Results.Forbid();
                video.WorkspaceId = targetWsId.Value;
            }
            else
            {
                video.WorkspaceId = null;
            }
            video.Visibility = nextVisibility;
        }

        var videoUrl = req.VideoUrl?.Trim() ?? string.Empty;
        var reencodeHls = false;
        if (!string.IsNullOrWhiteSpace(videoUrl))
        {
            if (!InputValidation.IsSafeMediaUrl(videoUrl))
            {
                return Results.BadRequest(new { message = "Invalid video URL." });
            }

            var normalized = YouTubeHelper.IsYouTubeUrl(videoUrl) ? YouTubeHelper.GetWatchUrl(videoUrl) : videoUrl;
            var privateContainer = config["AzureBlobSettings:PrivateVideosContainer"] ?? "vidpulse-private-videos";
            if (InputValidation.IsPrivateMediaUrl(normalized, privateContainer))
            {
                if (!string.Equals(video.Visibility, VideoVisibilities.WorkspaceOnly, StringComparison.Ordinal))
                {
                    return Results.BadRequest(new { message = "Private storage URLs can only be attached to WorkspaceOnly videos." });
                }

                var ownedByOtherWorkspace = await db.Videos.AsNoTracking()
                    .AnyAsync(v => v.Id != video.Id && v.VideoUrl == normalized && v.WorkspaceId != null && v.WorkspaceId != video.WorkspaceId, ct);
                if (ownedByOtherWorkspace && !http.User.IsAdmin())
                {
                    return Results.Forbid();
                }
            }

            if (!string.Equals(video.VideoUrl, normalized, StringComparison.Ordinal))
            {
                video.VideoUrl = normalized;
                if (YouTubeHelper.IsYouTubeUrl(normalized))
                {
                    video.HlsStatus = "None";
                    video.HlsManifestUrl = null;
                }
                else
                {
                    video.HlsStatus = "Processing";
                    video.HlsManifestUrl = null;
                    reencodeHls = true;
                }
            }
        }

        if (!string.IsNullOrWhiteSpace(req.ThumbnailUrl))
        {
            if (!InputValidation.IsSafeMediaUrl(req.ThumbnailUrl))
            {
                return Results.BadRequest(new { message = "Invalid thumbnail URL." });
            }
            video.ThumbnailUrl = req.ThumbnailUrl.Trim();
        }

        var finalPrivateContainer = config["AzureBlobSettings:PrivateVideosContainer"] ?? "vidpulse-private-videos";
        if (InputValidation.IsPrivateMediaUrl(video.VideoUrl, finalPrivateContainer) &&
            !string.Equals(video.Visibility, VideoVisibilities.WorkspaceOnly, StringComparison.Ordinal))
        {
            return Results.BadRequest(new { message = "Videos backed by private workspace storage cannot be made Public or Unlisted." });
        }

        await db.SaveChangesAsync(ct);
        if (reencodeHls) hlsQueue.Enqueue(video.Id);
        return Results.Ok(new { id = video.Id, title = video.Title });
    }

    private static async Task<IResult> DeleteVideoAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        IMediaStorageService storage,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var video = await db.Videos.Include(v => v.Channel).FirstOrDefaultAsync(v => v.Id == id, ct);
        if (video == null) return Results.NotFound();

        if (video.Channel?.AppUserId != userId.Value && !http.User.IsAdmin())
        {
            return Results.Forbid();
        }

        var oldVideoUrl = video.VideoUrl;
        var oldThumbUrl = video.ThumbnailUrl;
        var oldWorkspaceId = video.WorkspaceId;
        var oldFileSize = video.FileSizeBytes;
        var targetUrl = $"/watch/{id}";

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            var tx = db.Database.IsRelational() ? await db.Database.BeginTransactionAsync(ct) : null;
            try
            {
                var videoCommentIds = await db.Comments.AsNoTracking()
                    .Where(c => c.VideoId == id)
                    .Select(c => c.Id)
                    .ToListAsync(ct);
                if (videoCommentIds.Count > 0)
                {
                    await db.CommentLikes.Where(cl => videoCommentIds.Contains(cl.CommentId)).ExecuteDeleteAsync(ct);
                }
                await db.Comments.Where(c => c.VideoId == id && c.ParentCommentId != null).ExecuteDeleteAsync(ct);
                await db.Comments.Where(c => c.VideoId == id).ExecuteDeleteAsync(ct);
                await db.LikesDislikes.Where(l => l.VideoId == id).ExecuteDeleteAsync(ct);
                await db.WatchHistories.Where(w => w.VideoId == id).ExecuteDeleteAsync(ct);
                await db.PlaylistVideos.Where(pv => pv.VideoId == id).ExecuteDeleteAsync(ct);
                await db.Notifications.Where(n => n.TargetUrl == targetUrl).ExecuteDeleteAsync(ct);
                db.Videos.Remove(video);
                await db.SaveChangesAsync(ct);

                if (oldWorkspaceId.HasValue && oldFileSize > 0)
                {
                    await db.Workspaces
                        .Where(w => w.Id == oldWorkspaceId.Value)
                        .ExecuteUpdateAsync(s => s.SetProperty(
                            w => w.UsedStorageBytes,
                            w => w.UsedStorageBytes > oldFileSize ? w.UsedStorageBytes - oldFileSize : 0), ct);
                }

                if (tx != null) await tx.CommitAsync(ct);
            }
            catch
            {
                if (tx != null) await tx.RollbackAsync(ct);
                throw;
            }
            finally
            {
                if (tx != null) await tx.DisposeAsync();
            }
        });

        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        foreach (var hlsDir in new[]
        {
            Path.Combine(webRoot, "hls", id.ToString()),
            Path.Combine(env.ContentRootPath, "private_hls", id.ToString())
        })
        {
            if (Directory.Exists(hlsDir))
            {
                try { Directory.Delete(hlsDir, recursive: true); } catch { /* ignore */ }
            }
        }

        // Respect SHA-256 deduplication: only delete blobs when no other video references them
        if (!await db.Videos.AnyAsync(v => v.VideoUrl == oldVideoUrl, ct))
        {
            await storage.DeleteAsync(oldVideoUrl, ct);
        }
        if (!await db.Videos.AnyAsync(v => v.ThumbnailUrl == oldThumbUrl, ct))
        {
            await storage.DeleteAsync(oldThumbUrl, ct);
        }

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> UploadMediaAsync(
        IFormFile file,
        string kind,
        int? workspaceId,
        HttpContext http,
        AppDbContext db,
        IMediaStorageService storage,
        CancellationToken ct)
    {
        var isVideo = string.Equals(kind, "video", StringComparison.OrdinalIgnoreCase);
        var (valid, error) = await InputValidation.ValidateUploadedFileAsync(file, isVideo, ct);
        if (!valid)
        {
            return Results.BadRequest(new { message = error ?? "Invalid media file." });
        }

        var isPrivate = isVideo && workspaceId is > 0;
        var targetWsId = workspaceId ?? 0;
        if (isPrivate)
        {
            var userId = http.User.GetUserId();
            if (userId == null) return Results.Unauthorized();

            var wsMeta = await db.Workspaces.AsNoTracking()
                .Where(w => w.Id == targetWsId)
                .Select(w => new { w.Id, w.IsSuspended })
                .FirstOrDefaultAsync(ct);
            if (wsMeta == null)
            {
                return Results.NotFound(new { message = "Workspace not found." });
            }
            if (wsMeta.IsSuspended)
            {
                return Results.Json(new { message = "This workspace is currently suspended." }, statusCode: StatusCodes.Status403Forbidden);
            }

            if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, targetWsId, userId.Value, http.User.IsAdmin(), ct))
            {
                return Results.Forbid();
            }

            // Atomic quota reservation
            var reserved = await db.Workspaces
                .Where(w => w.Id == targetWsId && w.UsedStorageBytes + file.Length <= w.StorageQuotaBytes)
                .ExecuteUpdateAsync(s => s.SetProperty(w => w.UsedStorageBytes, w => w.UsedStorageBytes + file.Length), ct);

            if (reserved == 0)
            {
                return Results.Json(
                    new { message = "Workspace storage quota exceeded. Delete unused videos or upgrade your plan." },
                    statusCode: StatusCodes.Status402PaymentRequired);
            }
        }

        string? url;
        try
        {
            url = isVideo
                ? await storage.UploadVideoAsync(file, isPrivate, ct)
                : await storage.UploadImageAsync(file, ct);
        }
        catch
        {
            if (isPrivate)
            {
                await db.Workspaces
                    .Where(w => w.Id == targetWsId)
                    .ExecuteUpdateAsync(s => s.SetProperty(
                        w => w.UsedStorageBytes,
                        w => w.UsedStorageBytes > file.Length ? w.UsedStorageBytes - file.Length : 0), ct);
            }
            throw;
        }

        if (string.IsNullOrEmpty(url))
        {
            if (isPrivate)
            {
                await db.Workspaces
                    .Where(w => w.Id == targetWsId)
                    .ExecuteUpdateAsync(s => s.SetProperty(
                        w => w.UsedStorageBytes,
                        w => w.UsedStorageBytes > file.Length ? w.UsedStorageBytes - file.Length : 0), ct);
            }
            return Results.Problem("Media upload failed.");
        }

        return Results.Ok(new { url, fileSizeBytes = file.Length, isPrivate });
    }
}
