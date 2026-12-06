using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Features.Videos;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Notifications;

namespace VidPulse.Api.Features.Interactions;

public sealed record ToggleLikeRequest(bool IsLike);
public sealed record AddCommentRequest(string Content);

public sealed class InteractionEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapPost("/api/videos/{id:int}/like", ToggleLikeAsync).RequireAuthorization().WithTags("Interactions");
        app.MapPost("/api/videos/{id:int}/comments", AddCommentAsync).RequireAuthorization().WithTags("Interactions");
        app.MapDelete("/api/comments/{id:int}", DeleteCommentAsync).RequireAuthorization().WithTags("Interactions");
    }

    private static async Task<IResult> ToggleLikeAsync(
        int id,
        ToggleLikeRequest req,
        HttpContext http,
        AppDbContext db,
        SseNotificationBroker broker,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new { v.Id, v.Title, OwnerUserId = v.Channel != null ? v.Channel.AppUserId : 0 })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound();

        var existing = await db.LikesDislikes.FirstOrDefaultAsync(l => l.VideoId == id && l.AppUserId == userId.Value, ct);
        var isNewLike = false;

        if (existing == null)
        {
            db.LikesDislikes.Add(new LikeDislike { AppUserId = userId.Value, VideoId = id, like = req.IsLike });
            isNewLike = req.IsLike;
        }
        else if (existing.like == req.IsLike)
        {
            db.LikesDislikes.Remove(existing);
        }
        else
        {
            existing.like = req.IsLike;
            isNewLike = req.IsLike;
        }

        await db.SaveChangesAsync(ct);

        if (isNewLike)
        {
            var actorName = http.User.Identity?.Name ?? "Someone";
            await broker.PublishAsync(
                db,
                video.OwnerUserId,
                userId.Value,
                actorName,
                "Like",
                $"{actorName} liked your video \"{video.Title}\"",
                $"/watch/{video.Id}",
                ct);
        }

        var likesCount = await db.LikesDislikes.AsNoTracking().CountAsync(l => l.VideoId == id && l.like, ct);
        var dislikesCount = await db.LikesDislikes.AsNoTracking().CountAsync(l => l.VideoId == id && !l.like, ct);
        var reaction = await db.LikesDislikes.AsNoTracking()
            .Where(l => l.VideoId == id && l.AppUserId == userId.Value)
            .Select(l => (bool?)l.like)
            .FirstOrDefaultAsync(ct);

        return Results.Ok(new
        {
            likesCount,
            dislikesCount,
            isLiked = reaction == true,
            isDisliked = reaction == false
        });
    }

    private static async Task<IResult> AddCommentAsync(
        int id,
        AddCommentRequest req,
        HttpContext http,
        AppDbContext db,
        SseNotificationBroker broker,
        IBackgroundEmailQueue emailQueue,
        IConfiguration config,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (string.IsNullOrWhiteSpace(req.Content))
        {
            return Results.BadRequest(new { message = "Comment cannot be empty." });
        }

        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new { v.Id, v.Title, OwnerUserId = v.Channel != null ? v.Channel.AppUserId : 0 })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound();

        var authorName = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.Name)
            .FirstOrDefaultAsync(ct) ?? "User";

        var entity = new Comment
        {
            AppUserId = userId.Value,
            VideoId = id,
            Content = req.Content.Trim(),
            PostAt = DateTime.UtcNow
        };

        db.Comments.Add(entity);
        await db.SaveChangesAsync(ct);

        await broker.PublishAsync(
            db,
            video.OwnerUserId,
            userId.Value,
            authorName,
            "Comment",
            $"{authorName} commented on \"{video.Title}\"",
            $"/watch/{video.Id}",
            ct);

        if (video.OwnerUserId > 0 && video.OwnerUserId != userId.Value)
        {
            var owner = await db.Users.AsNoTracking()
                .Where(u => u.Id == video.OwnerUserId)
                .Select(u => new { u.Email, u.Name })
                .FirstOrDefaultAsync(ct);

            if (!string.IsNullOrWhiteSpace(owner?.Email))
            {
                var baseUrl = (config["Frontend:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
                var preview = entity.Content.Length > 180 ? entity.Content[..180] + "..." : entity.Content;
                emailQueue.EnqueueNotification(new QueuedNotificationEmail(
                    owner.Email,
                    owner.Name,
                    $"New comment on \"{video.Title}\"",
                    $"{authorName} commented on your video",
                    $"\"{preview}\"",
                    $"{baseUrl}/watch/{video.Id}",
                    "View Comment"));
            }
        }

        return Results.Created($"/api/comments/{entity.Id}", new CommentDto(
            entity.Id,
            entity.AppUserId,
            authorName,
            entity.Content,
            entity.PostAt));
    }

    private static async Task<IResult> DeleteCommentAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var comment = await db.Comments.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (comment == null) return Results.NotFound();

        var videoOwnerId = await db.Videos.AsNoTracking()
            .Where(v => v.Id == comment.VideoId)
            .Select(v => v.Channel != null ? v.Channel.AppUserId : 0)
            .FirstOrDefaultAsync(ct);

        var canDelete = comment.AppUserId == userId.Value ||
                        videoOwnerId == userId.Value ||
                        http.User.IsAdmin() ||
                        http.User.IsInRole(Roles.Moderator);

        if (!canDelete) return Results.Forbid();

        db.Comments.Remove(comment);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }
}
