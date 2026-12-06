using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Notifications;

namespace VidPulse.Api.Features.Channels;

public sealed record UpdateChannelRequest(string Name, string? About);

public sealed class ChannelEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/channels/me", GetMyChannelAsync).RequireAuthorization().WithTags("Channels");
        app.MapPut("/api/channels/me", UpdateMyChannelAsync).RequireAuthorization().WithTags("Channels");
        app.MapGet("/api/channels/me/videos", GetMyVideosAsync).RequireAuthorization().WithTags("Channels");
        app.MapGet("/api/channels/me/analytics", GetMyAnalyticsAsync).RequireAuthorization().WithTags("Channels");
        app.MapPost("/api/channels/{id:int}/subscribe", ToggleSubscribeAsync).RequireAuthorization().WithTags("Channels");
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
                c.Name,
                c.About,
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

        if (string.IsNullOrWhiteSpace(req.Name))
        {
            return Results.BadRequest(new { message = "Channel name is required." });
        }

        var channel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == userId.Value, ct);
        if (channel == null)
        {
            channel = new Channel
            {
                AppUserId = userId.Value,
                Name = req.Name.Trim(),
                About = req.About?.Trim(),
                CreatedAt = DateTime.UtcNow
            };
            db.Channels.Add(channel);
        }
        else
        {
            channel.Name = req.Name.Trim();
            channel.About = req.About?.Trim();
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new { channel.Id, channel.Name, channel.About });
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
