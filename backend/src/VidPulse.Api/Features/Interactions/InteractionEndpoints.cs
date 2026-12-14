using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Features.Videos;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Notifications;

namespace VidPulse.Api.Features.Interactions;

public sealed record ToggleLikeRequest(bool IsLike);
public sealed record AddCommentRequest(string Content, int? ParentCommentId = null);
public sealed record EditCommentRequest(string Content);

public sealed class InteractionEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapPost("/api/videos/{id:int}/like", ToggleLikeAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Interactions");
        app.MapGet("/api/videos/{id:int}/comments", GetCommentsAsync).AllowAnonymous().WithTags("Interactions");
        app.MapGet("/api/comments/{id:int}/replies", GetRepliesAsync).AllowAnonymous().WithTags("Interactions");
        app.MapPost("/api/videos/{id:int}/comments", AddCommentAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Interactions");
        app.MapPut("/api/comments/{id:int}", EditCommentAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Interactions");
        app.MapPost("/api/comments/{id:int}/like", ToggleCommentLikeAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Interactions");
        app.MapPost("/api/comments/{id:int}/pin", ToggleCommentPinAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Interactions");
        app.MapPost("/api/comments/{id:int}/heart", ToggleCommentHeartAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Interactions");
        app.MapDelete("/api/comments/{id:int}", DeleteCommentAsync).RequireAuthorization().RequireRateLimiting("mutations").WithTags("Interactions");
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
            .Select(v => new { v.Id, v.Title, v.Visibility, v.WorkspaceId, v.ChannelId, OwnerUserId = v.Channel != null ? v.Channel.AppUserId : 0 })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound();

        if (!await WorkspaceAccessHelper.CanAccessVideoAsync(db, video.Visibility, video.WorkspaceId, video.ChannelId, userId, http.User.IsAdmin(), ct))
        {
            return Results.NotFound();
        }

        var existing = await db.LikesDislikes.FirstOrDefaultAsync(l => l.VideoId == id && l.AppUserId == userId.Value, ct);
        var isNewLike = false;

        if (existing == null)
        {
            db.LikesDislikes.Add(new LikeDislike
            {
                AppUserId = userId.Value,
                VideoId = id,
                like = req.IsLike,
                CreatedAtUtc = DateTime.UtcNow
            });
            isNewLike = req.IsLike;
        }
        else if (existing.like == req.IsLike)
        {
            db.LikesDislikes.Remove(existing);
        }
        else
        {
            existing.like = req.IsLike;
            existing.CreatedAtUtc = DateTime.UtcNow;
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

    private static async Task<IResult> GetCommentsAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        string? sort = "top",
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var (_, allowed, _, _, _) = await WorkspaceAccessHelper.CheckVideoAccessByIdAsync(
            db, id, http.User.GetUserId(), http.User.IsAdmin(), ct);
        if (!allowed)
        {
            return Results.NotFound(new { message = "Video not found." });
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);
        var currentUserId = http.User.GetUserId();

        var rootQuery = db.Comments.AsNoTracking()
            .Where(c => c.VideoId == id && c.ParentCommentId == null);

        var totalCount = await rootQuery.CountAsync(ct);
        var totalCommentsCount = await db.Comments.AsNoTracking().CountAsync(c => c.VideoId == id, ct);

        var ordered = string.Equals(sort, "newest", StringComparison.OrdinalIgnoreCase)
            ? rootQuery
                .OrderByDescending(c => c.IsPinned)
                .ThenByDescending(c => c.PostAt)
                .ThenByDescending(c => c.Id)
            : rootQuery
                .OrderByDescending(c => c.IsPinned)
                .ThenByDescending(c => c.Likes.Count)
                .ThenByDescending(c => c.PostAt)
                .ThenByDescending(c => c.Id);

        var items = await ordered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new CommentDto(
                c.Id,
                c.AppUserId,
                c.AppUser != null ? c.AppUser.Name : "User",
                c.Content,
                c.PostAt,
                c.AppUser != null ? c.AppUser.AvatarUrl : null,
                c.ParentCommentId,
                c.UpdatedAtUtc,
                c.IsPinned,
                c.IsCreatorHearted,
                c.Likes.Count,
                currentUserId.HasValue && c.Likes.Any(l => l.AppUserId == currentUserId.Value),
                c.Replies.Count))
            .ToListAsync(ct);

        return Results.Ok(new
        {
            items,
            totalCount,
            totalCommentsCount,
            page,
            pageSize,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> GetRepliesAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var parentComment = await db.Comments.AsNoTracking()
            .Where(c => c.Id == id)
            .Select(c => new { c.Id, c.VideoId })
            .FirstOrDefaultAsync(ct);
        if (parentComment == null)
        {
            return Results.NotFound(new { message = "Comment not found." });
        }

        var (_, allowed, _, _, _) = await WorkspaceAccessHelper.CheckVideoAccessByIdAsync(
            db, parentComment.VideoId, http.User.GetUserId(), http.User.IsAdmin(), ct);
        if (!allowed)
        {
            return Results.NotFound(new { message = "Comment not found." });
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);
        var currentUserId = http.User.GetUserId();

        var query = db.Comments.AsNoTracking()
            .Where(c => c.ParentCommentId == id)
            .OrderBy(c => c.PostAt)
            .ThenBy(c => c.Id);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new CommentDto(
                c.Id,
                c.AppUserId,
                c.AppUser != null ? c.AppUser.Name : "User",
                c.Content,
                c.PostAt,
                c.AppUser != null ? c.AppUser.AvatarUrl : null,
                c.ParentCommentId,
                c.UpdatedAtUtc,
                false,
                c.IsCreatorHearted,
                c.Likes.Count,
                currentUserId.HasValue && c.Likes.Any(l => l.AppUserId == currentUserId.Value),
                0))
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

        var content = req.Content?.Trim() ?? string.Empty;
        if (content.Length is < 1 or > 2000)
        {
            return Results.BadRequest(new { message = "Comment must be between 1 and 2000 characters." });
        }

        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == id)
            .Select(v => new { v.Id, v.Title, v.Visibility, v.WorkspaceId, v.ChannelId, OwnerUserId = v.Channel != null ? v.Channel.AppUserId : 0 })
            .FirstOrDefaultAsync(ct);

        if (video == null) return Results.NotFound();

        if (!await WorkspaceAccessHelper.CanAccessVideoAsync(db, video.Visibility, video.WorkspaceId, video.ChannelId, userId, http.User.IsAdmin(), ct))
        {
            return Results.NotFound();
        }

        int? effectiveParentId = null;
        int? parentAuthorUserId = null;
        if (req.ParentCommentId.HasValue)
        {
            var parent = await db.Comments.AsNoTracking()
                .Where(c => c.Id == req.ParentCommentId.Value && c.VideoId == id)
                .Select(c => new { c.Id, c.ParentCommentId, c.AppUserId })
                .FirstOrDefaultAsync(ct);
            if (parent == null)
            {
                return Results.BadRequest(new { message = "Parent comment not found on this video." });
            }

            // Enforce 1-level threading by flattening replies-to-replies onto the root parent
            effectiveParentId = parent.ParentCommentId ?? parent.Id;
            parentAuthorUserId = parent.AppUserId;
        }

        var author = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => new { u.Name, u.AvatarUrl })
            .FirstOrDefaultAsync(ct);
        var authorName = author?.Name ?? "User";

        var entity = new Comment
        {
            AppUserId = userId.Value,
            VideoId = id,
            ParentCommentId = effectiveParentId,
            Content = content,
            PostAt = DateTime.UtcNow
        };

        db.Comments.Add(entity);
        await db.SaveChangesAsync(ct);

        if (effectiveParentId.HasValue && parentAuthorUserId.HasValue && parentAuthorUserId.Value != userId.Value)
        {
            await broker.PublishAsync(
                db,
                parentAuthorUserId.Value,
                userId.Value,
                authorName,
                "Reply",
                $"{authorName} replied to your comment on \"{video.Title}\"",
                $"/watch/{video.Id}",
                ct);
        }

        if (video.OwnerUserId > 0 && video.OwnerUserId != userId.Value && video.OwnerUserId != parentAuthorUserId)
        {
            await broker.PublishAsync(
                db,
                video.OwnerUserId,
                userId.Value,
                authorName,
                "Comment",
                $"{authorName} commented on \"{video.Title}\"",
                $"/watch/{video.Id}",
                ct);
        }

        if (!effectiveParentId.HasValue && video.OwnerUserId > 0 && video.OwnerUserId != userId.Value)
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
            entity.PostAt,
            author?.AvatarUrl,
            entity.ParentCommentId,
            entity.UpdatedAtUtc,
            entity.IsPinned,
            entity.IsCreatorHearted,
            0,
            false,
            0));
    }

    private static async Task<IResult> EditCommentAsync(
        int id,
        EditCommentRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var content = req.Content?.Trim() ?? string.Empty;
        if (content.Length is < 1 or > 2000)
        {
            return Results.BadRequest(new { message = "Comment must be between 1 and 2000 characters." });
        }

        var comment = await db.Comments
            .Include(c => c.AppUser)
            .FirstOrDefaultAsync(c => c.Id == id, ct);
        if (comment == null) return Results.NotFound();

        if (comment.AppUserId != userId.Value)
        {
            return Results.Forbid();
        }

        comment.Content = content;
        comment.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        var likesCount = await db.CommentLikes.AsNoTracking().CountAsync(cl => cl.CommentId == id, ct);
        var isLiked = await db.CommentLikes.AsNoTracking().AnyAsync(cl => cl.CommentId == id && cl.AppUserId == userId.Value, ct);
        var replyCount = await db.Comments.AsNoTracking().CountAsync(c => c.ParentCommentId == id, ct);

        return Results.Ok(new CommentDto(
            comment.Id,
            comment.AppUserId,
            comment.AppUser?.Name ?? "User",
            comment.Content,
            comment.PostAt,
            comment.AppUser?.AvatarUrl,
            comment.ParentCommentId,
            comment.UpdatedAtUtc,
            comment.IsPinned,
            comment.IsCreatorHearted,
            likesCount,
            isLiked,
            replyCount));
    }

    private static async Task<IResult> ToggleCommentLikeAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await db.Comments.AsNoTracking().AnyAsync(c => c.Id == id, ct))
        {
            return Results.NotFound();
        }

        var existing = await db.CommentLikes.FirstOrDefaultAsync(cl => cl.CommentId == id && cl.AppUserId == userId.Value, ct);
        bool isLiked;
        if (existing == null)
        {
            db.CommentLikes.Add(new CommentLike
            {
                AppUserId = userId.Value,
                CommentId = id,
                CreatedAtUtc = DateTime.UtcNow
            });
            isLiked = true;
        }
        else
        {
            db.CommentLikes.Remove(existing);
            isLiked = false;
        }

        await db.SaveChangesAsync(ct);
        var likesCount = await db.CommentLikes.AsNoTracking().CountAsync(cl => cl.CommentId == id, ct);

        return Results.Ok(new { likesCount, isLiked });
    }

    private static async Task<IResult> ToggleCommentPinAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var comment = await db.Comments.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (comment == null) return Results.NotFound();

        if (comment.ParentCommentId.HasValue)
        {
            return Results.BadRequest(new { message = "Only top-level comments can be pinned." });
        }

        var videoOwnerId = await db.Videos.AsNoTracking()
            .Where(v => v.Id == comment.VideoId)
            .Select(v => v.Channel != null ? v.Channel.AppUserId : 0)
            .FirstOrDefaultAsync(ct);

        if (videoOwnerId != userId.Value)
        {
            return Results.Forbid();
        }

        var targetPinned = !comment.IsPinned;
        if (targetPinned)
        {
            // Enforce single-pin invariant per video
            await db.Comments
                .Where(c => c.VideoId == comment.VideoId && c.Id != comment.Id && c.IsPinned)
                .ExecuteUpdateAsync(s => s.SetProperty(c => c.IsPinned, false), ct);
        }

        comment.IsPinned = targetPinned;
        await db.SaveChangesAsync(ct);

        return Results.Ok(new { id = comment.Id, isPinned = comment.IsPinned });
    }

    private static async Task<IResult> ToggleCommentHeartAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        SseNotificationBroker broker,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var comment = await db.Comments.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (comment == null) return Results.NotFound();

        var video = await db.Videos.AsNoTracking()
            .Where(v => v.Id == comment.VideoId)
            .Select(v => new
            {
                v.Id,
                v.Title,
                OwnerUserId = v.Channel != null ? v.Channel.AppUserId : 0,
                ChannelName = v.Channel != null ? v.Channel.Name : "Creator"
            })
            .FirstOrDefaultAsync(ct);

        if (video == null || video.OwnerUserId != userId.Value)
        {
            return Results.Forbid();
        }

        comment.IsCreatorHearted = !comment.IsCreatorHearted;
        await db.SaveChangesAsync(ct);

        if (comment.IsCreatorHearted && comment.AppUserId != userId.Value)
        {
            await broker.PublishAsync(
                db,
                comment.AppUserId,
                userId.Value,
                video.ChannelName,
                "CommentHeart",
                $"{video.ChannelName} loved your comment on \"{video.Title}\"",
                $"/watch/{video.Id}",
                ct);
        }

        return Results.Ok(new { id = comment.Id, isCreatorHearted = comment.IsCreatorHearted });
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

        var replyIds = await db.Comments.AsNoTracking()
            .Where(c => c.ParentCommentId == id)
            .Select(c => c.Id)
            .ToListAsync(ct);

        if (replyIds.Count > 0)
        {
            await db.CommentLikes.Where(cl => replyIds.Contains(cl.CommentId)).ExecuteDeleteAsync(ct);
            await db.Comments.Where(c => c.ParentCommentId == id).ExecuteDeleteAsync(ct);
        }

        await db.CommentLikes.Where(cl => cl.CommentId == id).ExecuteDeleteAsync(ct);
        db.Comments.Remove(comment);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }
}
