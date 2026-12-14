using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Features.History;

public sealed record UpsertHistoryRequest(double ProgressSeconds, double DurationSeconds, double? WatchedDeltaSeconds = null);
public sealed record PauseHistoryRequest(bool Paused);

public sealed record WatchHistoryItemDto(
    int VideoId,
    string Title,
    string ThumbnailUrl,
    string ChannelName,
    int Views,
    double ProgressSeconds,
    double DurationSeconds,
    DateTime WatchedAtUtc,
    int ChannelId = 0);

public sealed class HistoryEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/history").WithTags("History").RequireAuthorization();

        group.MapGet("/", GetHistoryAsync);
        group.MapPatch("/pause", TogglePauseHistoryAsync).RequireRateLimiting("mutations");
        group.MapPost("/{videoId:int}", UpsertHistoryAsync).RequireRateLimiting("mutations");
        group.MapDelete("/{videoId:int}", RemoveHistoryItemAsync).RequireRateLimiting("mutations");
        group.MapDelete("/", ClearHistoryAsync).RequireRateLimiting("mutations");
    }

    private static async Task<IResult> GetHistoryAsync(
        HttpContext http,
        AppDbContext db,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var watchHistoryPaused = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.WatchHistoryPaused)
            .FirstOrDefaultAsync(ct);

        var query = db.WatchHistories.AsNoTracking()
            .Where(w => w.AppUserId == userId.Value && w.Video != null)
            .OrderByDescending(w => w.WatchedAtUtc);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(w => new WatchHistoryItemDto(
                w.VideoId,
                w.Video!.Title,
                w.Video.ThumbnailUrl,
                w.Video.Channel != null ? w.Video.Channel.Name : "Creator",
                w.Video.Views,
                w.ProgressSeconds,
                w.DurationSeconds,
                w.WatchedAtUtc,
                w.Video.ChannelId))
            .ToListAsync(ct);

        return Results.Ok(new
        {
            items,
            watchHistoryPaused,
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> TogglePauseHistoryAsync(
        PauseHistoryRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var updated = await db.Users
            .Where(u => u.Id == userId.Value)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.WatchHistoryPaused, req.Paused), ct);

        return updated == 0
            ? Results.Unauthorized()
            : Results.Ok(new { watchHistoryPaused = req.Paused });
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

        var isPaused = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.WatchHistoryPaused)
            .FirstOrDefaultAsync(ct);

        if (isPaused)
        {
            return Results.Ok(new { success = true, paused = true });
        }

        var (exists, allowed, _, _, _) = await WorkspaceAccessHelper.CheckVideoAccessByIdAsync(
            db, videoId, userId, http.User.IsAdmin(), ct);
        if (!exists || !allowed)
        {
            return Results.NotFound(new { message = "Video not found." });
        }

        var existing = await db.WatchHistories
            .FirstOrDefaultAsync(w => w.AppUserId == userId.Value && w.VideoId == videoId, ct);

        var now = DateTime.UtcNow;
        bool isCompleted;
        if (existing == null)
        {
            var effectiveDuration = req.DurationSeconds;
            isCompleted = effectiveDuration > 0 && (req.ProgressSeconds / effectiveDuration) >= 0.90;
            var delta = req.WatchedDeltaSeconds.HasValue
                ? Math.Clamp(req.WatchedDeltaSeconds.Value, 0, 60)
                : Math.Clamp(req.ProgressSeconds, 0, 15);

            db.WatchHistories.Add(new WatchHistory
            {
                AppUserId = userId.Value,
                VideoId = videoId,
                ProgressSeconds = req.ProgressSeconds,
                DurationSeconds = req.DurationSeconds,
                MaxWatchedSeconds = req.ProgressSeconds,
                TotalWatchedSeconds = delta,
                IsCompleted = isCompleted,
                CompletedAtUtc = isCompleted ? now : null,
                WatchedAtUtc = now
            });
        }
        else
        {
            var delta = req.WatchedDeltaSeconds.HasValue
                ? Math.Clamp(req.WatchedDeltaSeconds.Value, 0, 60)
                : Math.Clamp(req.ProgressSeconds - existing.ProgressSeconds, 0, 15);

            existing.ProgressSeconds = req.ProgressSeconds;
            if (req.DurationSeconds > 0) existing.DurationSeconds = req.DurationSeconds;
            existing.MaxWatchedSeconds = Math.Max(existing.MaxWatchedSeconds, req.ProgressSeconds);
            existing.TotalWatchedSeconds += delta;

            var effectiveDuration = existing.DurationSeconds > 0 ? existing.DurationSeconds : req.DurationSeconds;
            if (!existing.IsCompleted && effectiveDuration > 0 && (req.ProgressSeconds / effectiveDuration) >= 0.90)
            {
                existing.IsCompleted = true;
                existing.CompletedAtUtc = now;
            }
            isCompleted = existing.IsCompleted;
            existing.WatchedAtUtc = now;
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true, paused = false, isCompleted });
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
