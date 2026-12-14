using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Features.Videos;
using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Features.Playlists;

public sealed record CreatePlaylistRequest(string Name);
public sealed record AddPlaylistVideoRequest(int VideoId);

public sealed record PlaylistSummaryDto(
    int Id,
    string Name,
    bool IsWatchLater,
    int VideoCount,
    string? ThumbnailUrl,
    IReadOnlyList<int> VideoIds,
    DateTime CreatedAtUtc);

public sealed class PlaylistEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/playlists").WithTags("Playlists").RequireAuthorization();

        group.MapGet("/", GetPlaylistsAsync);
        group.MapGet("/{id:int}", GetPlaylistByIdAsync);
        group.MapPost("/", CreatePlaylistAsync).RequireRateLimiting("mutations");
        group.MapDelete("/{id:int}", DeletePlaylistAsync).RequireRateLimiting("mutations");
        group.MapPost("/{id:int}/videos", AddVideoToPlaylistAsync).RequireRateLimiting("mutations");
        group.MapDelete("/{id:int}/videos/{videoId:int}", RemoveVideoFromPlaylistAsync).RequireRateLimiting("mutations");
        group.MapPost("/watch-later/{videoId:int}", ToggleWatchLaterAsync).RequireRateLimiting("mutations");
    }

    private static async Task<Playlist> EnsureWatchLaterAsync(AppDbContext db, int userId, CancellationToken ct)
    {
        var watchLater = await db.Playlists
            .FirstOrDefaultAsync(p => p.AppUserId == userId && p.IsWatchLater, ct);

        if (watchLater != null) return watchLater;

        watchLater = new Playlist
        {
            AppUserId = userId,
            Name = "Watch Later",
            IsWatchLater = true,
            CreatedAtUtc = DateTime.UtcNow
        };
        db.Playlists.Add(watchLater);
        await db.SaveChangesAsync(ct);
        return watchLater;
    }

    private static async Task<IResult> GetPlaylistsAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        await EnsureWatchLaterAsync(db, userId.Value, ct);

        var playlists = await db.Playlists.AsNoTracking()
            .Where(p => p.AppUserId == userId.Value)
            .OrderByDescending(p => p.IsWatchLater)
            .ThenByDescending(p => p.CreatedAtUtc)
            .Select(p => new PlaylistSummaryDto(
                p.Id,
                p.Name,
                p.IsWatchLater,
                p.Videos.Count,
                p.Videos.OrderByDescending(pv => pv.AddedAtUtc)
                    .Select(pv => pv.Video != null ? pv.Video.ThumbnailUrl : null)
                    .FirstOrDefault(),
                p.Videos.Select(pv => pv.VideoId).ToList(),
                p.CreatedAtUtc))
            .ToListAsync(ct);

        return Results.Ok(playlists);
    }

    private static async Task<IResult> GetPlaylistByIdAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var playlist = await db.Playlists.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == id && p.AppUserId == userId.Value, ct);
        if (playlist == null) return Results.NotFound();

        var items = await db.PlaylistVideos.AsNoTracking()
            .Where(pv => pv.PlaylistId == id && pv.Video != null)
            .OrderByDescending(pv => pv.AddedAtUtc)
            .Select(pv => new VideoCardDto(
                pv.Video!.Id,
                pv.Video.Title,
                pv.Video.ThumbnailUrl,
                pv.Video.VideoUrl,
                pv.Video.Views,
                pv.Video.CreatedAt,
                pv.Video.CategoryId,
                pv.Video.Category != null ? pv.Video.Category.Name : "General",
                pv.Video.ChannelId,
                pv.Video.Channel != null ? pv.Video.Channel.Name : "Creator",
                pv.Video.Channel != null ? pv.Video.Channel.Handle : null,
                pv.Video.Channel != null ? pv.Video.Channel.AvatarUrl : null))
            .ToListAsync(ct);

        return Results.Ok(new
        {
            playlist.Id,
            playlist.Name,
            playlist.IsWatchLater,
            playlist.CreatedAtUtc,
            items
        });
    }

    private static async Task<IResult> CreatePlaylistAsync(
        CreatePlaylistRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var name = req.Name?.Trim() ?? string.Empty;
        if (name.Length < 2 || name.Length > 80)
        {
            return Results.BadRequest(new { message = "Playlist name must be between 2 and 80 characters." });
        }

        if (await db.Playlists.AnyAsync(p => p.AppUserId == userId.Value && p.Name == name, ct))
        {
            return Results.Conflict(new { message = "A playlist with that name already exists." });
        }

        var playlist = new Playlist
        {
            AppUserId = userId.Value,
            Name = name,
            IsWatchLater = false,
            CreatedAtUtc = DateTime.UtcNow
        };
        db.Playlists.Add(playlist);
        await db.SaveChangesAsync(ct);

        return Results.Created($"/api/playlists/{playlist.Id}", new PlaylistSummaryDto(
            playlist.Id, playlist.Name, playlist.IsWatchLater, 0, null, [], playlist.CreatedAtUtc));
    }

    private static async Task<IResult> DeletePlaylistAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var playlist = await db.Playlists.FirstOrDefaultAsync(p => p.Id == id && p.AppUserId == userId.Value, ct);
        if (playlist == null) return Results.NotFound();
        if (playlist.IsWatchLater)
        {
            return Results.BadRequest(new { message = "The Watch Later playlist cannot be deleted." });
        }

        db.Playlists.Remove(playlist);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> AddVideoToPlaylistAsync(
        int id,
        AddPlaylistVideoRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var playlist = await db.Playlists.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == id && p.AppUserId == userId.Value, ct);
        if (playlist == null) return Results.NotFound();

        var (_, allowed, _, _, _) = await WorkspaceAccessHelper.CheckVideoAccessByIdAsync(
            db, req.VideoId, userId, http.User.IsAdmin(), ct);
        if (!allowed)
        {
            return Results.NotFound(new { message = "Video not found." });
        }

        var exists = await db.PlaylistVideos.AnyAsync(pv => pv.PlaylistId == id && pv.VideoId == req.VideoId, ct);
        if (!exists)
        {
            db.PlaylistVideos.Add(new PlaylistVideo
            {
                PlaylistId = id,
                VideoId = req.VideoId,
                AddedAtUtc = DateTime.UtcNow
            });
            await db.SaveChangesAsync(ct);
        }

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> RemoveVideoFromPlaylistAsync(
        int id,
        int videoId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var owns = await db.Playlists.AnyAsync(p => p.Id == id && p.AppUserId == userId.Value, ct);
        if (!owns) return Results.NotFound();

        await db.PlaylistVideos
            .Where(pv => pv.PlaylistId == id && pv.VideoId == videoId)
            .ExecuteDeleteAsync(ct);

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> ToggleWatchLaterAsync(
        int videoId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var (_, allowed, _, _, _) = await WorkspaceAccessHelper.CheckVideoAccessByIdAsync(
            db, videoId, userId, http.User.IsAdmin(), ct);
        if (!allowed)
        {
            return Results.NotFound(new { message = "Video not found." });
        }

        var watchLater = await EnsureWatchLaterAsync(db, userId.Value, ct);
        var existing = await db.PlaylistVideos
            .FirstOrDefaultAsync(pv => pv.PlaylistId == watchLater.Id && pv.VideoId == videoId, ct);

        bool isInWatchLater;
        if (existing != null)
        {
            db.PlaylistVideos.Remove(existing);
            isInWatchLater = false;
        }
        else
        {
            db.PlaylistVideos.Add(new PlaylistVideo
            {
                PlaylistId = watchLater.Id,
                VideoId = videoId,
                AddedAtUtc = DateTime.UtcNow
            });
            isInWatchLater = true;
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new { isInWatchLater, playlistId = watchLater.Id });
    }
}
