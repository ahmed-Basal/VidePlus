using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Notifications;
using VidPulse.Api.Infrastructure.Storage;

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

public sealed class VideoEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/videos").WithTags("Videos");

        group.MapGet("/", GetFeedAsync).AllowAnonymous();
        group.MapGet("/{id:int}", GetByIdAsync).AllowAnonymous();
        group.MapGet("/{id:int}/stream", StreamVideoAsync).AllowAnonymous();
        group.MapPost("/", CreateVideoAsync).RequireAuthorization();
        group.MapPut("/{id:int}", UpdateVideoAsync).RequireAuthorization();
        group.MapDelete("/{id:int}", DeleteVideoAsync).RequireAuthorization();
        group.MapPost("/upload", UploadMediaAsync).RequireAuthorization().DisableAntiforgery();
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

        return Results.Ok(new VideoDetailDto(
            video.Id,
            video.Title,
            video.Description,
            video.ThumbnailUrl,
            video.VideoUrl,
            isYt,
            isYt ? YouTubeHelper.GetEmbedUrl(video.VideoUrl) : null,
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

    private static async Task<IResult> CreateVideoAsync(
        SaveVideoRequest req,
        HttpContext http,
        AppDbContext db,
        SseNotificationBroker broker,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (string.IsNullOrWhiteSpace(req.Title) || string.IsNullOrWhiteSpace(req.Description) ||
            string.IsNullOrWhiteSpace(req.VideoUrl) || req.CategoryId <= 0)
        {
            return Results.BadRequest(new { message = "Title, description, category, and video URL are required." });
        }

        var channel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == userId.Value, ct);
        if (channel == null) return Results.BadRequest(new { message = "Create a channel in Studio before uploading." });

        var videoUrl = req.VideoUrl.Trim();
        var thumbUrl = req.ThumbnailUrl?.Trim() ?? string.Empty;

        if (YouTubeHelper.IsYouTubeUrl(videoUrl))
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
            Title = req.Title.Trim(),
            Description = req.Description.Trim(),
            CategoryId = req.CategoryId,
            ChannelId = channel.Id,
            VideoUrl = videoUrl,
            ThumbnailUrl = thumbUrl,
            CreatedAt = DateTime.UtcNow,
            Views = 0
        };

        db.Videos.Add(entity);
        await db.SaveChangesAsync(ct);

        // Notify subscribers in real time via SSE
        var subscriberIds = await db.Subscriptions.AsNoTracking()
            .Where(s => s.ChannalId == channel.Id)
            .Select(s => s.AppUserId)
            .ToListAsync(ct);

        foreach (var subUserId in subscriberIds)
        {
            await broker.PublishAsync(
                db,
                subUserId,
                userId.Value,
                channel.Name,
                "NewVideo",
                $"{channel.Name} uploaded: {entity.Title}",
                $"/watch/{entity.Id}",
                ct);
        }

        return Results.Created($"/api/videos/{entity.Id}", new { id = entity.Id, title = entity.Title });
    }

    private static async Task<IResult> UpdateVideoAsync(
        int id,
        SaveVideoRequest req,
        HttpContext http,
        AppDbContext db,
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

        video.Title = req.Title.Trim();
        video.Description = req.Description.Trim();
        video.CategoryId = req.CategoryId;

        var videoUrl = req.VideoUrl.Trim();
        if (!string.IsNullOrWhiteSpace(videoUrl))
        {
            video.VideoUrl = YouTubeHelper.IsYouTubeUrl(videoUrl) ? YouTubeHelper.GetWatchUrl(videoUrl) : videoUrl;
        }

        if (!string.IsNullOrWhiteSpace(req.ThumbnailUrl))
        {
            video.ThumbnailUrl = req.ThumbnailUrl.Trim();
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new { id = video.Id, title = video.Title });
    }

    private static async Task<IResult> DeleteVideoAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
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
        db.Videos.Remove(video);
        await db.SaveChangesAsync(ct);

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> UploadMediaAsync(
        IFormFile file,
        string kind,
        IMediaStorageService storage,
        CancellationToken ct)
    {
        if (file == null || file.Length == 0)
        {
            return Results.BadRequest(new { message = "No file uploaded." });
        }

        var url = string.Equals(kind, "video", StringComparison.OrdinalIgnoreCase)
            ? await storage.UploadVideoAsync(file, ct)
            : await storage.UploadImageAsync(file, ct);

        if (string.IsNullOrEmpty(url))
        {
            return Results.Problem("Media upload failed.");
        }

        return Results.Ok(new { url });
    }
}
