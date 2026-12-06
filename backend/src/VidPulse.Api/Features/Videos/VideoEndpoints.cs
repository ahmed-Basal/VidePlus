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
    string ChannelName);

public sealed record CommentDto(int Id, int AppUserId, string AuthorName, string Content, DateTime CreatedAt);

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
    IReadOnlyList<VideoCardDto> RelatedVideos);

public sealed record SaveVideoRequest(string Title, string Description, int CategoryId, string VideoUrl, string? ThumbnailUrl);

public sealed partial class VideoEndpoints : IEndpoint
{
    [GeneratedRegex(@"^[a-zA-Z0-9._-]+\.(m3u8|ts)$")]
    private static partial Regex HlsFileRegex();

    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/videos").WithTags("Videos");

        group.MapGet("/", GetFeedAsync).AllowAnonymous();
        group.MapGet("/subscriptions", GetSubscriptionsFeedAsync).RequireAuthorization();
        group.MapGet("/{id:int}", GetByIdAsync).AllowAnonymous();
        group.MapGet("/{id:int}/stream", StreamVideoAsync).AllowAnonymous();
        group.MapGet("/{id:int}/hls-status", GetHlsStatusAsync).AllowAnonymous();
        group.MapGet("/{id:int}/hls/{fileName}", ServeHlsFileAsync).AllowAnonymous();
        group.MapPost("/", CreateVideoAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapPut("/{id:int}", UpdateVideoAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapDelete("/{id:int}", DeleteVideoAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapPost("/upload", UploadMediaAsync).RequireAuthorization().RequireRateLimiting("upload").DisableAntiforgery();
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
            .Where(v => subscribedChannelIds.Contains(v.ChannelId))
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
                v.Channel != null ? v.Channel.Name : "Creator"))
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
        int page = 1,
        int pageSize = 12,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Videos.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(v => v.Title.Contains(term) || v.Description.Contains(term) || (v.Channel != null && v.Channel.Name.Contains(term)));
        }

        if (categoryId.HasValue && categoryId.Value > 0)
        {
            query = query.Where(v => v.CategoryId == categoryId.Value);
        }

        query = sort?.ToLowerInvariant() switch
        {
            "views" => query.OrderByDescending(v => v.Views).ThenByDescending(v => v.Id),
            _ => query.OrderByDescending(v => v.CreatedAt).ThenByDescending(v => v.Id)
        };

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
                v.Channel != null ? v.Channel.Name : "Creator"))
            .ToListAsync(ct);

        var categories = await db.Categories.AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new { c.Id, c.Name })
            .ToListAsync(ct);

        return Results.Ok(new
        {
            items,
            categories,
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> GetByIdAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        // Atomic view count increment avoiding read-modify-write race conditions
        var updated = await db.Videos
            .Where(v => v.Id == id)
            .ExecuteUpdateAsync(s => s.SetProperty(v => v.Views, v => v.Views + 1), ct);

        if (updated == 0) return Results.NotFound(new { message = "Video not found." });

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
                ChannelOwnerUserId = v.Channel != null ? v.Channel.AppUserId : 0
            })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound();

        var currentUserId = http.User.GetUserId();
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

        var comments = await db.Comments.AsNoTracking()
            .Where(c => c.VideoId == id)
            .OrderByDescending(c => c.PostAt)
            .Select(c => new CommentDto(
                c.Id,
                c.AppUserId,
                c.AppUser != null ? c.AppUser.Name : "User",
                c.Content,
                c.PostAt))
            .ToListAsync(ct);

        var related = await db.Videos.AsNoTracking()
            .Where(v => v.Id != id)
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
                v.Channel != null ? v.Channel.Name : "Creator"))
            .ToListAsync(ct);

        var isYt = YouTubeHelper.IsYouTubeUrl(video.VideoUrl);

        double resumeSeconds = 0;
        bool isInWatchLater = false;
        if (currentUserId.HasValue)
        {
            resumeSeconds = await db.WatchHistories.AsNoTracking()
                .Where(w => w.AppUserId == currentUserId.Value && w.VideoId == id)
                .Select(w => w.ProgressSeconds)
                .FirstOrDefaultAsync(ct);

            isInWatchLater = await db.PlaylistVideos.AsNoTracking()
                .AnyAsync(pv => pv.VideoId == id && pv.Playlist != null && pv.Playlist.AppUserId == currentUserId.Value && pv.Playlist.IsWatchLater, ct);
        }

        return Results.Ok(new VideoDetailDto(
            video.Id,
            video.Title,
            video.Description,
            video.ThumbnailUrl,
            video.VideoUrl,
            isYt,
            isYt ? YouTubeHelper.GetEmbedUrl(video.VideoUrl) : null,
            video.HlsManifestUrl,
            video.HlsStatus,
            resumeSeconds,
            isInWatchLater,
            video.Views,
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
            comments,
            related));
    }

    private static async Task<IResult> StreamVideoAsync(
        int id,
        AppDbContext db,
        IMediaStorageService storage,
        CancellationToken ct)
    {
        var videoUrl = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => v.VideoUrl)
            .FirstOrDefaultAsync(ct);

        if (string.IsNullOrWhiteSpace(videoUrl)) return Results.NotFound();

        var opened = await storage.OpenReadAsync(videoUrl, ct);
        if (opened != null)
        {
            return Results.File(opened.Value.Stream, opened.Value.ContentType, enableRangeProcessing: true);
        }

        return Results.Redirect(videoUrl);
    }

    private static async Task<IResult> GetHlsStatusAsync(int id, AppDbContext db, CancellationToken ct)
    {
        var data = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new { status = v.HlsStatus, hlsManifestUrl = v.HlsManifestUrl })
            .FirstOrDefaultAsync(ct);

        return data == null ? Results.NotFound() : Results.Ok(data);
    }

    private static IResult ServeHlsFileAsync(int id, string fileName, IWebHostEnvironment env)
    {
        if (string.IsNullOrWhiteSpace(fileName) || !HlsFileRegex().IsMatch(fileName))
        {
            return Results.BadRequest(new { message = "Invalid HLS segment name." });
        }

        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var fullPath = Path.Combine(webRoot, "hls", id.ToString(), fileName);
        if (!File.Exists(fullPath))
        {
            return Results.NotFound();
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

        var entity = new Video
        {
            Title = title,
            Description = description,
            CategoryId = req.CategoryId,
            ChannelId = channel.Id,
            VideoUrl = videoUrl,
            ThumbnailUrl = thumbUrl,
            HlsStatus = isYouTube ? "None" : "Processing",
            CreatedAt = DateTime.UtcNow,
            Views = 0
        };

        db.Videos.Add(entity);
        await db.SaveChangesAsync(ct);

        if (!isYouTube)
        {
            hlsQueue.Enqueue(entity.Id);
        }

        // Notify subscribers in real time via SSE + Brevo email
        var subscribers = await db.Subscriptions.AsNoTracking()
            .Where(s => s.ChannalId == channel.Id)
            .Join(db.Users.AsNoTracking(),
                s => s.AppUserId,
                u => u.Id,
                (s, u) => new { u.Id, u.Email, u.Name })
            .ToListAsync(ct);

        var frontendBaseUrl = (config["Frontend:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
        foreach (var sub in subscribers)
        {
            await broker.PublishAsync(
                db,
                sub.Id,
                userId.Value,
                channel.Name,
                "NewVideo",
                $"{channel.Name} uploaded: {entity.Title}",
                $"/watch/{entity.Id}",
                ct);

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

        return Results.Created($"/api/videos/{entity.Id}", new { id = entity.Id, title = entity.Title });
    }

    private static async Task<IResult> UpdateVideoAsync(
        int id,
        SaveVideoRequest req,
        HttpContext http,
        AppDbContext db,
        IHlsTranscodeQueue hlsQueue,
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

        video.Title = title;
        video.Description = description;
        video.CategoryId = req.CategoryId;

        var videoUrl = req.VideoUrl?.Trim() ?? string.Empty;
        var reencodeHls = false;
        if (!string.IsNullOrWhiteSpace(videoUrl))
        {
            if (!InputValidation.IsSafeMediaUrl(videoUrl))
            {
                return Results.BadRequest(new { message = "Invalid video URL." });
            }

            var normalized = YouTubeHelper.IsYouTubeUrl(videoUrl) ? YouTubeHelper.GetWatchUrl(videoUrl) : videoUrl;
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

        await db.SaveChangesAsync(ct);
        if (reencodeHls) hlsQueue.Enqueue(video.Id);
        return Results.Ok(new { id = video.Id, title = video.Title });
    }

    private static async Task<IResult> DeleteVideoAsync(int id, HttpContext http, AppDbContext db, IWebHostEnvironment env, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var video = await db.Videos.Include(v => v.Channel).FirstOrDefaultAsync(v => v.Id == id, ct);
        if (video == null) return Results.NotFound();

        if (video.Channel?.AppUserId != userId.Value && !http.User.IsAdmin())
        {
            return Results.Forbid();
        }

        await db.Comments.Where(c => c.VideoId == id).ExecuteDeleteAsync(ct);
        await db.LikesDislikes.Where(l => l.VideoId == id).ExecuteDeleteAsync(ct);
        await db.WatchHistories.Where(w => w.VideoId == id).ExecuteDeleteAsync(ct);
        await db.PlaylistVideos.Where(pv => pv.VideoId == id).ExecuteDeleteAsync(ct);
        db.Videos.Remove(video);
        await db.SaveChangesAsync(ct);

        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var hlsDir = Path.Combine(webRoot, "hls", id.ToString());
        if (Directory.Exists(hlsDir))
        {
            try { Directory.Delete(hlsDir, recursive: true); } catch { /* ignore */ }
        }

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> UploadMediaAsync(
        IFormFile file,
        string kind,
        IMediaStorageService storage,
        CancellationToken ct)
    {
        var isVideo = string.Equals(kind, "video", StringComparison.OrdinalIgnoreCase);
        var (valid, error) = await InputValidation.ValidateUploadedFileAsync(file, isVideo, ct);
        if (!valid)
        {
            return Results.BadRequest(new { message = error ?? "Invalid media file." });
        }

        var url = isVideo
            ? await storage.UploadVideoAsync(file, ct)
            : await storage.UploadImageAsync(file, ct);

        if (string.IsNullOrEmpty(url))
        {
            return Results.Problem("Media upload failed.");
        }

        return Results.Ok(new { url });
    }
}
