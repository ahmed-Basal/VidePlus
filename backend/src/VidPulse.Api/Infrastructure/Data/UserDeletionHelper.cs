using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Infrastructure.Storage;

namespace VidPulse.Api.Infrastructure.Data;

public static class UserDeletionHelper
{
    public static async Task<(bool Succeeded, string? Error)> DeleteUserWithDataAsync(
        AppUser user,
        AppDbContext db,
        UserManager<AppUser> userManager,
        IMediaStorageService storage,
        IWebHostEnvironment env,
        CancellationToken ct = default)
    {
        var id = user.Id;
        var ownedVideos = new List<(int Id, string VideoUrl, string ThumbnailUrl)>();
        var mediaUrlsToCheck = new List<string?> { user.AvatarUrl };

        var tx = db.Database.IsRelational()
            ? await db.Database.BeginTransactionAsync(ct)
            : null;
        try
        {
            var channel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == id, ct);
            if (channel != null)
            {
                mediaUrlsToCheck.Add(channel.AvatarUrl);
                mediaUrlsToCheck.Add(channel.BannerUrl);

                var videos = await db.Videos.AsNoTracking()
                    .Where(v => v.ChannelId == channel.Id)
                    .Select(v => new { v.Id, v.VideoUrl, v.ThumbnailUrl })
                    .ToListAsync(ct);

                var videoIds = videos.Select(v => v.Id).ToList();
                ownedVideos.AddRange(videos.Select(v => (v.Id, v.VideoUrl, v.ThumbnailUrl)));

                if (videoIds.Count > 0)
                {
                    var watchUrls = videoIds.Select(vid => $"/watch/{vid}").ToList();
                    var videoCommentIds = await db.Comments.AsNoTracking()
                        .Where(c => videoIds.Contains(c.VideoId))
                        .Select(c => c.Id)
                        .ToListAsync(ct);
                    if (videoCommentIds.Count > 0)
                    {
                        await db.CommentLikes.Where(cl => videoCommentIds.Contains(cl.CommentId)).ExecuteDeleteAsync(ct);
                    }
                    await db.Comments.Where(c => videoIds.Contains(c.VideoId) && c.ParentCommentId != null).ExecuteDeleteAsync(ct);
                    await db.Comments.Where(c => videoIds.Contains(c.VideoId)).ExecuteDeleteAsync(ct);
                    await db.LikesDislikes.Where(l => videoIds.Contains(l.VideoId)).ExecuteDeleteAsync(ct);
                    await db.WatchHistories.Where(w => videoIds.Contains(w.VideoId)).ExecuteDeleteAsync(ct);
                    await db.PlaylistVideos.Where(pv => videoIds.Contains(pv.VideoId)).ExecuteDeleteAsync(ct);
                    await db.Notifications.Where(n => n.TargetUrl != null && watchUrls.Contains(n.TargetUrl)).ExecuteDeleteAsync(ct);
                    await db.Videos.Where(v => v.ChannelId == channel.Id).ExecuteDeleteAsync(ct);
                }

                await db.Subscriptions.Where(s => s.ChannalId == channel.Id).ExecuteDeleteAsync(ct);
                db.Channels.Remove(channel);
            }

            // Clean up Workspaces owned by the deleted user, plus memberships and invites
            var ownedWorkspaceIds = await db.Workspaces.AsNoTracking()
                .Where(w => w.OwnerUserId == id)
                .Select(w => w.Id)
                .ToListAsync(ct);
            if (ownedWorkspaceIds.Count > 0)
            {
                await db.CourseCertificates.Where(c => ownedWorkspaceIds.Contains(c.WorkspaceId)).ExecuteDeleteAsync(ct);
                var wsCourses = await db.Playlists.AsNoTracking()
                    .Where(p => p.WorkspaceId != null && ownedWorkspaceIds.Contains(p.WorkspaceId.Value))
                    .Select(p => p.Id)
                    .ToListAsync(ct);
                if (wsCourses.Count > 0)
                {
                    await db.PlaylistVideos.Where(pv => wsCourses.Contains(pv.PlaylistId)).ExecuteDeleteAsync(ct);
                    await db.Playlists.Where(p => wsCourses.Contains(p.Id)).ExecuteDeleteAsync(ct);
                }
                await db.Videos.Where(v => v.WorkspaceId != null && ownedWorkspaceIds.Contains(v.WorkspaceId.Value))
                    .ExecuteUpdateAsync(s => s.SetProperty(v => v.WorkspaceId, (int?)null).SetProperty(v => v.Visibility, "Public"), ct);
                await db.WorkspaceAuditLogs.Where(l => ownedWorkspaceIds.Contains(l.WorkspaceId)).ExecuteDeleteAsync(ct);
                await db.WorkspaceInvites.Where(i => ownedWorkspaceIds.Contains(i.WorkspaceId)).ExecuteDeleteAsync(ct);
                await db.WorkspaceMembers.Where(m => ownedWorkspaceIds.Contains(m.WorkspaceId)).ExecuteDeleteAsync(ct);
                await db.Workspaces.Where(w => ownedWorkspaceIds.Contains(w.Id)).ExecuteDeleteAsync(ct);
            }

            await db.CourseCertificates.Where(c => c.AppUserId == id).ExecuteDeleteAsync(ct);
            await db.WorkspaceMembers.Where(m => m.AppUserId == id).ExecuteDeleteAsync(ct);
            await db.WorkspaceInvites.Where(i => i.CreatedByUserId == id).ExecuteDeleteAsync(ct);

            var userPlaylistIds = await db.Playlists.AsNoTracking()
                .Where(p => p.AppUserId == id)
                .Select(p => p.Id)
                .ToListAsync(ct);
            if (userPlaylistIds.Count > 0)
            {
                await db.PlaylistVideos.Where(pv => userPlaylistIds.Contains(pv.PlaylistId)).ExecuteDeleteAsync(ct);
                await db.Playlists.Where(p => p.AppUserId == id).ExecuteDeleteAsync(ct);
            }

            await db.WatchHistories.Where(w => w.AppUserId == id).ExecuteDeleteAsync(ct);
            await db.Subscriptions.Where(s => s.AppUserId == id).ExecuteDeleteAsync(ct);
            await db.CommentLikes.Where(cl => cl.AppUserId == id).ExecuteDeleteAsync(ct);
            var userCommentIds = await db.Comments.AsNoTracking()
                .Where(c => c.AppUserId == id)
                .Select(c => c.Id)
                .ToListAsync(ct);
            if (userCommentIds.Count > 0)
            {
                await db.CommentLikes.Where(cl => userCommentIds.Contains(cl.CommentId)).ExecuteDeleteAsync(ct);
                // Detach or remove replies to the deleted user's root comments to avoid self-FK errors
                await db.Comments.Where(c => c.ParentCommentId != null && userCommentIds.Contains(c.ParentCommentId.Value)).ExecuteDeleteAsync(ct);
            }
            await db.Comments.Where(c => c.AppUserId == id && c.ParentCommentId != null).ExecuteDeleteAsync(ct);
            await db.Comments.Where(c => c.AppUserId == id).ExecuteDeleteAsync(ct);
            await db.LikesDislikes.Where(l => l.AppUserId == id).ExecuteDeleteAsync(ct);
            await db.Notifications.Where(n => n.RecipientUserId == id || n.ActorUserId == id).ExecuteDeleteAsync(ct);
            await db.RefreshTokens.Where(r => r.UserId == id).ExecuteDeleteAsync(ct);
            await db.SaveChangesAsync(ct);

            var deleteRes = await userManager.DeleteAsync(user);
            if (!deleteRes.Succeeded)
            {
                if (tx != null) await tx.RollbackAsync(ct);
                return (false, string.Join("; ", deleteRes.Errors.Select(e => e.Description)));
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

        // Best-effort cleanup of local HLS dirs & unreferenced storage blobs after commit
        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        foreach (var (vid, videoUrl, thumbUrl) in ownedVideos)
        {
            var hlsDir = Path.Combine(webRoot, "hls", vid.ToString());
            if (Directory.Exists(hlsDir))
            {
                try { Directory.Delete(hlsDir, recursive: true); } catch { /* ignore */ }
            }

            if (!await db.Videos.AnyAsync(v => v.VideoUrl == videoUrl, ct))
            {
                await storage.DeleteAsync(videoUrl, ct);
            }
            if (!await db.Videos.AnyAsync(v => v.ThumbnailUrl == thumbUrl, ct))
            {
                await storage.DeleteAsync(thumbUrl, ct);
            }
        }

        foreach (var url in mediaUrlsToCheck.Where(u => !string.IsNullOrWhiteSpace(u)).Distinct())
        {
            var stillUsed =
                await db.Users.AnyAsync(u => u.AvatarUrl == url, ct) ||
                await db.Channels.AnyAsync(c => c.AvatarUrl == url || c.BannerUrl == url, ct);
            if (!stillUsed)
            {
                await storage.DeleteAsync(url, ct);
            }
        }

        return (true, null);
    }
}
