using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Features.Videos;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Notifications;

namespace VidPulse.Api.Features.Channels;

public sealed record UpdateChannelRequest(
    string Name,
    string? About,
    string? Handle = null,
    string? AvatarUrl = null,
    string? BannerUrl = null);

public sealed record PublicChannelDto(
    int Id,
    string? Handle,
    string Name,
    string? About,
    string? AvatarUrl,
    string? BannerUrl,
    DateTime CreatedAt,
    int SubscribersCount,
    int TotalVideos,
    long TotalViews,
    bool IsSubscribed,
    bool IsOwner);

public sealed record SubscribedChannelDto(
    int Id,
    string? Handle,
    string Name,
    string? AvatarUrl,
    int SubscribersCount,
    int VideoCount);

public sealed class ChannelEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/channels/me", GetMyChannelAsync).RequireAuthorization().WithTags("Channels");
        app.MapPut("/api/channels/me", UpdateMyChannelAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Channels");
        app.MapGet("/api/channels/me/videos", GetMyVideosAsync).RequireAuthorization().WithTags("Channels");
        app.MapGet("/api/channels/me/analytics", GetMyAnalyticsAsync).RequireAuthorization().WithTags("Channels");
        app.MapGet("/api/channels/{id:int}/videos", GetPublicChannelVideosAsync).AllowAnonymous().WithTags("Channels");
        app.MapGet("/api/channels/{idOrHandle}", GetPublicChannelAsync).AllowAnonymous().WithTags("Channels");
        app.MapPost("/api/channels/{id:int}/subscribe", ToggleSubscribeAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Channels");
        app.MapGet("/api/subscriptions", GetSubscribedChannelsAsync).RequireAuthorization().WithTags("Channels");
    }

    private static async Task<IResult> GetPublicChannelAsync(
        string idOrHandle,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(idOrHandle))
            return Results.NotFound(new { message = "Channel not found." });

        Channel? channel;
        if (int.TryParse(idOrHandle, out var numericId) && numericId > 0)
        {
            channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.Id == numericId, ct);
        }
        else
        {
            var normalized = InputValidation.NormalizeHandle(idOrHandle);
            channel = await db.Channels.AsNoTracking()
                .FirstOrDefaultAsync(c => c.Handle != null && c.Handle.ToLower() == normalized, ct);
        }

        if (channel == null)
            return Results.NotFound(new { message = "Channel not found." });

        var currentUserId = http.User.GetUserId();
        var isOwner = currentUserId.HasValue && currentUserId.Value == channel.AppUserId;
        var subscribersCount = await db.Subscriptions.AsNoTracking()
            .CountAsync(s => s.ChannalId == channel.Id, ct);
        var totalVideos = await db.Videos.AsNoTracking()
            .CountAsync(v => v.ChannelId == channel.Id && (isOwner || v.Visibility == VideoVisibilities.Public), ct);
        var totalViews = await db.Videos.AsNoTracking()
            .Where(v => v.ChannelId == channel.Id && (isOwner || v.Visibility == VideoVisibilities.Public))
            .SumAsync(v => (long?)v.Views, ct) ?? 0L;
        var isSubscribed = currentUserId.HasValue && await db.Subscriptions.AsNoTracking()
            .AnyAsync(s => s.ChannalId == channel.Id && s.AppUserId == currentUserId.Value, ct);

        return Results.Ok(new PublicChannelDto(
            channel.Id,
            channel.Handle,
            channel.Name,
            channel.About,
            channel.AvatarUrl,
            channel.BannerUrl,
            channel.CreatedAt,
            subscribersCount,
            totalVideos,
            totalViews,
            isSubscribed,
            isOwner));
    }

    private static async Task<IResult> GetPublicChannelVideosAsync(
        int id,
        AppDbContext db,
        string? sort,
        int page = 1,
        int pageSize = 12,
        CancellationToken ct = default)
    {
        if (!await db.Channels.AsNoTracking().AnyAsync(c => c.Id == id, ct))
            return Results.NotFound(new { message = "Channel not found." });

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Videos.AsNoTracking().Where(v => v.ChannelId == id && v.Visibility == VideoVisibilities.Public);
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
                v.Channel != null ? v.Channel.Name : "Creator",
                v.Channel != null ? v.Channel.Handle : null,
                v.Channel != null ? v.Channel.AvatarUrl : null))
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

    private static async Task<IResult> GetSubscribedChannelsAsync(
        HttpContext http,
        AppDbContext db,
        int page = 1,
        int pageSize = 30,
        CancellationToken ct = default)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Subscriptions.AsNoTracking()
            .Where(s => s.AppUserId == userId.Value && s.Channel != null)
            .OrderBy(s => s.Channel!.Name);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(s => new SubscribedChannelDto(
                s.Channel!.Id,
                s.Channel.Handle,
                s.Channel.Name,
                s.Channel.AvatarUrl,
                s.Channel.Subscriptions.Count,
                s.Channel.Videos.Count))
            .ToListAsync(ct);

        return Results.Ok(new
        {
            items,
            totalCount,
            page,
            pageSize,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> GetMyChannelAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var channel = await db.Channels.AsNoTracking()
            .Where(c => c.AppUserId == userId.Value)
            .Select(c => new
            {
                c.Id,
                c.Handle,
                c.Name,
                c.About,
                c.AvatarUrl,
                c.BannerUrl,
                c.CreatedAt,
                SubscribersCount = c.Subscriptions.Count
            })
            .FirstOrDefaultAsync(ct);

        return channel == null ? Results.NotFound(new { message = "Channel not found." }) : Results.Ok(channel);
    }

    private static async Task<IResult> UpdateMyChannelAsync(
        UpdateChannelRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var name = req.Name?.Trim() ?? string.Empty;
        var about = req.About?.Trim();
        if (name.Length is < 2 or > 100)
        {
            return Results.BadRequest(new { message = "Channel name must be between 2 and 100 characters." });
        }

        if (about != null && about.Length > 1000)
        {
            return Results.BadRequest(new { message = "Channel description must be at most 1000 characters." });
        }

        string? normalizedHandle = null;
        var handleProvided = req.Handle != null;
        if (handleProvided && !string.IsNullOrWhiteSpace(req.Handle))
        {
            if (!InputValidation.IsValidChannelHandle(req.Handle))
            {
                return Results.BadRequest(new
                {
                    message = "Channel handle must be 3-30 lowercase letters, numbers, dots, underscores, or hyphens."
                });
            }
            normalizedHandle = InputValidation.NormalizeHandle(req.Handle);
        }

        if (!string.IsNullOrWhiteSpace(req.AvatarUrl) && !InputValidation.IsSafeMediaUrl(req.AvatarUrl))
        {
            return Results.BadRequest(new { message = "Invalid channel avatar URL." });
        }

        if (!string.IsNullOrWhiteSpace(req.BannerUrl) && !InputValidation.IsSafeMediaUrl(req.BannerUrl))
        {
            return Results.BadRequest(new { message = "Invalid channel banner URL." });
        }

        var channel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == userId.Value, ct);

        if (normalizedHandle != null)
        {
            var handleTaken = await db.Channels.AsNoTracking()
                .AnyAsync(c => c.Handle != null &&
                               c.Handle.ToLower() == normalizedHandle &&
                               (channel == null || c.Id != channel.Id), ct);
            if (handleTaken)
            {
                return Results.Conflict(new { message = $"Handle '@{normalizedHandle}' is already taken." });
            }
        }

        if (channel == null)
        {
            channel = new Channel
            {
                AppUserId = userId.Value,
                Name = name,
                About = about,
                Handle = normalizedHandle ?? InputValidation.SlugifyHandle(name),
                AvatarUrl = string.IsNullOrWhiteSpace(req.AvatarUrl) ? null : req.AvatarUrl.Trim(),
                BannerUrl = string.IsNullOrWhiteSpace(req.BannerUrl) ? null : req.BannerUrl.Trim(),
                CreatedAt = DateTime.UtcNow
            };
            db.Channels.Add(channel);
        }
        else
        {
            channel.Name = name;
            channel.About = about;
            if (handleProvided && normalizedHandle != null)
            {
                channel.Handle = normalizedHandle;
            }
            if (req.AvatarUrl != null)
            {
                channel.AvatarUrl = string.IsNullOrWhiteSpace(req.AvatarUrl) ? null : req.AvatarUrl.Trim();
            }
            if (req.BannerUrl != null)
            {
                channel.BannerUrl = string.IsNullOrWhiteSpace(req.BannerUrl) ? null : req.BannerUrl.Trim();
            }
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new
        {
            channel.Id,
            channel.Handle,
            channel.Name,
            channel.About,
            channel.AvatarUrl,
            channel.BannerUrl
        });
    }

    private static async Task<IResult> GetMyVideosAsync(
        HttpContext http,
        AppDbContext db,
        string? search,
        string? sort,
        int page = 1,
        int pageSize = 10,
        CancellationToken ct = default)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var channelId = await db.Channels.AsNoTracking()
            .Where(c => c.AppUserId == userId.Value)
            .Select(c => c.Id)
            .FirstOrDefaultAsync(ct);

        if (channelId == 0) return Results.Ok(new { items = Array.Empty<object>(), totalCount = 0, page = 1, pageSize, totalPages = 0 });

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Videos.AsNoTracking().Where(v => v.ChannelId == channelId);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(v => v.Title.Contains(term));
        }

        query = sort?.ToLowerInvariant() switch
        {
            "views" => query.OrderByDescending(v => v.Views),
            "title" => query.OrderBy(v => v.Title),
            _ => query.OrderByDescending(v => v.CreatedAt)
        };

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(v => new
            {
                v.Id,
                v.Title,
                v.ThumbnailUrl,
                v.VideoUrl,
                v.Views,
                v.CreatedAt,
                CategoryName = v.Category != null ? v.Category.Name : "General",
                LikesCount = db.LikesDislikes.Count(l => l.VideoId == v.Id && l.like),
                CommentsCount = db.Comments.Count(c => c.VideoId == v.Id)
            })
            .ToListAsync(ct);

        return Results.Ok(new
        {
            items,
            totalCount,
            page,
            pageSize,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> GetMyAnalyticsAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var channel = await db.Channels.AsNoTracking()
            .Where(c => c.AppUserId == userId.Value)
            .Select(c => new { c.Id, c.Name, SubscribersCount = c.Subscriptions.Count })
            .FirstOrDefaultAsync(ct);

        if (channel == null) return Results.NotFound();

        var videoIds = db.Videos.AsNoTracking().Where(v => v.ChannelId == channel.Id).Select(v => v.Id);

        var totalVideos = await db.Videos.AsNoTracking().CountAsync(v => v.ChannelId == channel.Id, ct);
        var totalViews = await db.Videos.AsNoTracking().Where(v => v.ChannelId == channel.Id).SumAsync(v => (long?)v.Views, ct) ?? 0L;
        var totalLikes = await db.LikesDislikes.AsNoTracking().CountAsync(l => videoIds.Contains(l.VideoId) && l.like, ct);
        var totalDislikes = await db.LikesDislikes.AsNoTracking().CountAsync(l => videoIds.Contains(l.VideoId) && !l.like, ct);
        var totalComments = await db.Comments.AsNoTracking().CountAsync(c => videoIds.Contains(c.VideoId), ct);

        var topVideos = await db.Videos.AsNoTracking()
            .Where(v => v.ChannelId == channel.Id)
            .OrderByDescending(v => v.Views)
            .Take(5)
            .Select(v => new
            {
                v.Id,
                v.Title,
                v.Views,
                LikesCount = db.LikesDislikes.Count(l => l.VideoId == v.Id && l.like),
                CommentsCount = db.Comments.Count(c => c.VideoId == v.Id)
            })
            .ToListAsync(ct);

        var viewsByCategory = await db.Videos.AsNoTracking()
            .Where(v => v.ChannelId == channel.Id)
            .GroupBy(v => v.Category != null ? v.Category.Name : "General")
            .Select(g => new
            {
                Category = g.Key,
                VideoCount = g.Count(),
                TotalViews = g.Sum(v => (long)v.Views)
            })
            .OrderByDescending(x => x.TotalViews)
            .ToListAsync(ct);

        return Results.Ok(new
        {
            channel.Id,
            channel.Name,
            channel.SubscribersCount,
            totalVideos,
            totalViews,
            totalLikes,
            totalDislikes,
            totalComments,
            topVideos,
            viewsByCategory
        });
    }

    private static async Task<IResult> ToggleSubscribeAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        SseNotificationBroker broker,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id, ct);
        if (channel == null) return Results.NotFound();

        if (channel.AppUserId == userId.Value)
        {
            return Results.BadRequest(new { message = "You cannot subscribe to your own channel." });
        }

        var existing = await db.Subscriptions.FirstOrDefaultAsync(s => s.ChannalId == id && s.AppUserId == userId.Value, ct);
        var isSubscribed = false;

        if (existing == null)
        {
            db.Subscriptions.Add(new Subscription { AppUserId = userId.Value, ChannalId = id });
            isSubscribed = true;
        }
        else
        {
            db.Subscriptions.Remove(existing);
        }

        await db.SaveChangesAsync(ct);

        if (isSubscribed)
        {
            var actorName = http.User.Identity?.Name ?? "Someone";
            await broker.PublishAsync(
                db,
                channel.AppUserId,
                userId.Value,
                actorName,
                "Subscribe",
                $"{actorName} subscribed to {channel.Name}",
                "/studio",
                ct);
        }

        var subscribersCount = await db.Subscriptions.AsNoTracking().CountAsync(s => s.ChannalId == id, ct);
        return Results.Ok(new { isSubscribed, subscribersCount });
    }
}
