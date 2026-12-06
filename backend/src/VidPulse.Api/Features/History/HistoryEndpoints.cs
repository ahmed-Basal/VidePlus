using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Features.History;

public sealed record UpsertHistoryRequest(double ProgressSeconds, double DurationSeconds);

public sealed record WatchHistoryItemDto(
    int VideoId,
    string Title,
    string ThumbnailUrl,
    string ChannelName,
    int Views,
    double ProgressSeconds,
    double DurationSeconds,
    DateTime WatchedAtUtc);

public sealed class HistoryEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/history").WithTags("History").RequireAuthorization();

        group.MapGet("/", GetHistoryAsync);
        group.MapPost("/{videoId:int}", UpsertHistoryAsync).RequireRateLimiting("mutations");
        group.MapDelete("/{videoId:int}", RemoveHistoryItemAsync).RequireRateLimiting("mutations");
        group.MapDelete("/", ClearHistoryAsync).RequireRateLimiting("mutations");
    }

    private static async Task<IResult> GetHistoryAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var items = await db.WatchHistories.AsNoTracking()
            .Where(w => w.AppUserId == userId.Value && w.Video != null)
            .OrderByDescending(w => w.WatchedAtUtc)
            .Take(50)
            .Select(w => new WatchHistoryItemDto(
                w.VideoId,
                w.Video!.Title,
                w.Video.ThumbnailUrl,
                w.Video.Channel != null ? w.Video.Channel.Name : "Creator",
                w.Video.Views,
                w.ProgressSeconds,
                w.DurationSeconds,
                w.WatchedAtUtc))
            .ToListAsync(ct);

        return Results.Ok(new { items });
    }

    private static async Task<IResult> UpsertHistoryAsync(
        int videoId,
        UpsertHistoryRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (req.ProgressSeconds < 0 || req.ProgressSeconds > 86400 ||
            req.DurationSeconds < 0 || req.DurationSeconds > 86400)
        {
            return Results.BadRequest(new { message = "Invalid playback progress values." });
        }

        if (!await db.Videos.AnyAsync(v => v.Id == videoId, ct))
        {
            return Results.NotFound(new { message = "Video not found." });
        }

        var existing = await db.WatchHistories
            .FirstOrDefaultAsync(w => w.AppUserId == userId.Value && w.VideoId == videoId, ct);

        if (existing == null)
        {
            db.WatchHistories.Add(new WatchHistory
            {
                AppUserId = userId.Value,
                VideoId = videoId,
                ProgressSeconds = req.ProgressSeconds,
                DurationSeconds = req.DurationSeconds,
                WatchedAtUtc = DateTime.UtcNow
            });
        }
        else
        {
            existing.ProgressSeconds = req.ProgressSeconds;
            if (req.DurationSeconds > 0) existing.DurationSeconds = req.DurationSeconds;
            existing.WatchedAtUtc = DateTime.UtcNow;
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> RemoveHistoryItemAsync(
        int videoId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        await db.WatchHistories
            .Where(w => w.AppUserId == userId.Value && w.VideoId == videoId)
            .ExecuteDeleteAsync(ct);

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> ClearHistoryAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        await db.WatchHistories
            .Where(w => w.AppUserId == userId.Value)
            .ExecuteDeleteAsync(ct);

        return Results.Ok(new { success = true });
    }
}
