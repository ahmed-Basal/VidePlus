using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Common;

public static class WorkspaceRoles
{
    public const string Owner = "Owner";
    public const string Instructor = "Instructor";
    public const string Learner = "Learner";

    public static readonly HashSet<string> AssignableInviteRoles = new(StringComparer.OrdinalIgnoreCase)
    {
        Instructor,
        Learner
    };
}

public static class VideoVisibilities
{
    public const string Public = "Public";
    public const string WorkspaceOnly = "WorkspaceOnly";
    public const string Unlisted = "Unlisted";

    public static bool IsValid(string? value) =>
        string.Equals(value, Public, StringComparison.OrdinalIgnoreCase) ||
        string.Equals(value, WorkspaceOnly, StringComparison.OrdinalIgnoreCase) ||
        string.Equals(value, Unlisted, StringComparison.OrdinalIgnoreCase);

    public static string Normalize(string? value) => value?.Trim().ToLowerInvariant() switch
    {
        "workspaceonly" => WorkspaceOnly,
        "unlisted" => Unlisted,
        _ => Public
    };
}

public static class WorkspaceAccessHelper
{
    public static async Task<bool> IsActiveMemberAsync(
        AppDbContext db,
        int workspaceId,
        int userId,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        return await db.WorkspaceMembers.AsNoTracking()
            .AnyAsync(m =>
                m.WorkspaceId == workspaceId &&
                m.AppUserId == userId &&
                (m.ExpiresAtUtc == null || m.ExpiresAtUtc > now), ct);
    }

    public static async Task<string?> GetMemberRoleAsync(
        AppDbContext db,
        int workspaceId,
        int userId,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        return await db.WorkspaceMembers.AsNoTracking()
            .Where(m =>
                m.WorkspaceId == workspaceId &&
                m.AppUserId == userId &&
                (m.ExpiresAtUtc == null || m.ExpiresAtUtc > now))
            .Select(m => m.Role)
            .FirstOrDefaultAsync(ct);
    }

    public static async Task<bool> CanManageWorkspaceAsync(
        AppDbContext db,
        int workspaceId,
        int userId,
        bool isPlatformAdmin,
        CancellationToken ct = default)
    {
        if (isPlatformAdmin) return true;
        var role = await GetMemberRoleAsync(db, workspaceId, userId, ct);
        return string.Equals(role, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase) ||
               string.Equals(role, WorkspaceRoles.Instructor, StringComparison.OrdinalIgnoreCase);
    }

    public static async Task<bool> CanAccessVideoAsync(
        AppDbContext db,
        string visibility,
        int? workspaceId,
        int channelId,
        int? userId,
        bool isPlatformAdmin,
        CancellationToken ct = default,
        DateTime? publishAtUtc = null)
    {
        if (!string.Equals(visibility, VideoVisibilities.WorkspaceOnly, StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }

        if (!userId.HasValue) return false;
        if (isPlatformAdmin) return true;

        var isChannelOwner = await db.Channels.AsNoTracking()
            .AnyAsync(c => c.Id == channelId && c.AppUserId == userId.Value, ct);
        if (isChannelOwner) return true;

        if (!workspaceId.HasValue) return false;

        var ws = await db.Workspaces.AsNoTracking()
            .Where(w => w.Id == workspaceId.Value)
            .Select(w => new { w.IsSuspended })
            .FirstOrDefaultAsync(ct);
        if (ws == null || ws.IsSuspended) return false;

        var role = await GetMemberRoleAsync(db, workspaceId.Value, userId.Value, ct);
        if (role == null) return false;

        if (publishAtUtc.HasValue && publishAtUtc.Value > DateTime.UtcNow)
        {
            return string.Equals(role, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase) ||
                   string.Equals(role, WorkspaceRoles.Instructor, StringComparison.OrdinalIgnoreCase);
        }

        return true;
    }

    public static async Task<(bool Exists, bool Allowed, int? WorkspaceId, string Visibility, int ChannelId)>
        CheckVideoAccessByIdAsync(
            AppDbContext db,
            int videoId,
            int? userId,
            bool isPlatformAdmin,
            CancellationToken ct = default)
    {
        var info = await db.Videos.AsNoTracking()
            .Where(v => v.Id == videoId)
            .Select(v => new { v.Visibility, v.WorkspaceId, v.ChannelId, v.PublishAtUtc })
            .FirstOrDefaultAsync(ct);

        if (info == null)
        {
            return (false, false, null, VideoVisibilities.Public, 0);
        }

        var allowed = await CanAccessVideoAsync(
            db,
            info.Visibility,
            info.WorkspaceId,
            info.ChannelId,
            userId,
            isPlatformAdmin,
            ct,
            info.PublishAtUtc);

        return (true, allowed, info.WorkspaceId, info.Visibility, info.ChannelId);
    }
}
