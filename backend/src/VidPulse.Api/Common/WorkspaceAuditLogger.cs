using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Common;

public static class WorkspaceAuditLogger
{
    public static async Task LogAsync(
        AppDbContext db,
        int workspaceId,
        int? actorUserId,
        string actorEmail,
        string action,
        string targetType,
        string targetId,
        string details,
        string? ipAddress,
        CancellationToken ct = default)
    {
        db.WorkspaceAuditLogs.Add(new WorkspaceAuditLog
        {
            WorkspaceId = workspaceId,
            ActorUserId = actorUserId,
            ActorEmail = (actorEmail.Length > 200 ? actorEmail[..200] : actorEmail),
            Action = action.Length > 80 ? action[..80] : action,
            TargetType = targetType.Length > 50 ? targetType[..50] : targetType,
            TargetId = targetId.Length > 80 ? targetId[..80] : targetId,
            Details = details.Length > 500 ? details[..500] : details,
            IpAddress = (ipAddress ?? string.Empty).Length > 64 ? ipAddress![..64] : (ipAddress ?? string.Empty),
            CreatedAtUtc = DateTime.UtcNow
        });
        await db.SaveChangesAsync(ct);
    }
}
