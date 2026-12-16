using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Storage;

namespace VidPulse.Api.Features.Workspaces;

public sealed record CreateWorkspaceRequest(
    string Name,
    string? Description = null,
    string? AllowedEmailDomain = null,
    string? PlanTier = null);

public sealed record UpdateWorkspaceRequest(
    string Name,
    string? Description = null,
    string? AllowedEmailDomain = null,
    string? PlanTier = null,
    string? BrandLogoUrl = null,
    string? BrandPrimaryColor = null,
    string? AllowedEmbedDomains = null);

public sealed record DirectUploadSasRequest(string FileName, long FileSizeBytes);

public sealed record UpdateMemberRoleRequest(string Role);

public sealed record CreateInviteRequest(
    string? InvitedEmail = null,
    string? Role = null,
    int MaxUses = 1,
    int ExpiresInDays = 7);

public sealed record AcceptInviteRequest(string Token);
public sealed record CreateCourseRequest(string Name, string? Description = null);
public sealed record AddCourseVideoRequest(int VideoId, int? SortOrder = null);

public sealed record WorkspaceSummaryDto(
    int Id,
    string Name,
    string Slug,
    string? Description,
    string? AllowedEmailDomain,
    string PlanTier,
    long StorageQuotaBytes,
    long UsedStorageBytes,
    string Role,
    int MemberCount,
    int VideoCount,
    int CourseCount,
    DateTime CreatedAtUtc,
    string BillingStatus = "Active",
    int MaxSeats = 5,
    bool IsSuspended = false,
    string? BrandLogoUrl = null,
    string? BrandPrimaryColor = null);

public sealed record WorkspaceLessonDto(
    int Id,
    string Title,
    string ThumbnailUrl,
    int Views,
    long FileSizeBytes,
    int CategoryId,
    string CategoryName,
    DateTime CreatedAt,
    double ProgressSeconds,
    double DurationSeconds,
    bool IsCompleted,
    DateTime? PublishAtUtc = null,
    bool IsScheduled = false);

public sealed record WorkspaceCourseLessonDto(
    int VideoId,
    string Title,
    string ThumbnailUrl,
    int SortOrder,
    bool IsCompleted,
    double ProgressSeconds,
    double DurationSeconds);

public sealed record WorkspaceCourseDto(
    int Id,
    string Name,
    string? Description,
    int LessonCount,
    int CompletedCount,
    IReadOnlyList<WorkspaceCourseLessonDto> Lessons,
    DateTime CreatedAtUtc);

public sealed record WorkspaceDetailDto(
    int Id,
    string Name,
    string Slug,
    string? Description,
    string? AllowedEmailDomain,
    string PlanTier,
    long StorageQuotaBytes,
    long UsedStorageBytes,
    string Role,
    int MemberCount,
    DateTime CreatedAtUtc,
    IReadOnlyList<WorkspaceLessonDto> Videos,
    IReadOnlyList<WorkspaceCourseDto> Courses,
    string BillingStatus = "Active",
    int MaxSeats = 5,
    bool IsSuspended = false,
    string? SuspendedReason = null,
    string? BrandLogoUrl = null,
    string? BrandPrimaryColor = null,
    string? AllowedEmbedDomains = null);

public sealed class WorkspaceEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/workspaces").WithTags("Workspaces").RequireAuthorization();

        group.MapPost("/", CreateWorkspaceAsync).RequireRateLimiting("mutations");
        group.MapGet("/", GetMyWorkspacesAsync);
        group.MapGet("/{id:int}", GetWorkspaceByIdAsync);
        group.MapPut("/{id:int}", UpdateWorkspaceAsync).RequireRateLimiting("mutations");
        group.MapDelete("/{id:int}", DeleteWorkspaceAsync).RequireRateLimiting("mutations");

        group.MapGet("/{id:int}/members", GetMembersAsync);
        group.MapPut("/{id:int}/members/{memberUserId:int}/role", UpdateMemberRoleAsync).RequireRateLimiting("mutations");
        group.MapDelete("/{id:int}/members/{memberUserId:int}", RemoveMemberAsync).RequireRateLimiting("mutations");

        group.MapPost("/{id:int}/invites", CreateInviteAsync).RequireRateLimiting("mutations");
        group.MapGet("/{id:int}/invites", GetInvitesAsync);
        group.MapDelete("/{id:int}/invites/{inviteId:int}", RevokeInviteAsync).RequireRateLimiting("mutations");
        group.MapPost("/invites/accept", AcceptInviteAsync).RequireRateLimiting("auth");

        group.MapPost("/{id:int}/courses", CreateCourseAsync).RequireRateLimiting("mutations");
        group.MapPost("/{id:int}/courses/{courseId:int}/videos", AddVideoToCourseAsync).RequireRateLimiting("mutations");
        group.MapDelete("/{id:int}/courses/{courseId:int}/videos/{videoId:int}", RemoveVideoFromCourseAsync).RequireRateLimiting("mutations");
        group.MapGet("/{id:int}/courses/{courseId:int}/progress", GetCourseProgressAsync);
        group.MapGet("/{id:int}/courses/{courseId:int}/progress/export", ExportCourseProgressCsvAsync);
        group.MapPost("/{id:int}/courses/{courseId:int}/certificate", ClaimCertificateAsync).RequireRateLimiting("mutations");
        group.MapGet("/{id:int}/audit-logs", GetAuditLogsAsync);
        group.MapPost("/{id:int}/uploads/sas", CreateDirectUploadSasAsync).RequireRateLimiting("upload");

        app.MapGet("/api/certificates/{code}", GetCertificateByCodeAsync).AllowAnonymous().WithTags("Workspaces");
    }

    private static string? NormalizeEmailDomain(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var d = raw.Trim().TrimStart('@').ToLowerInvariant();
        return d.Length is >= 3 and <= 120 && d.Contains('.') && !d.Contains(' ') ? d : null;
    }

    private static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken.Trim()));
        return Convert.ToHexStringLower(bytes);
    }

    private static async Task<IResult> CreateWorkspaceAsync(
        CreateWorkspaceRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var name = req.Name?.Trim() ?? string.Empty;
        var description = req.Description?.Trim();
        if (name.Length is < 3 or > 100)
        {
            return Results.BadRequest(new { message = "Workspace name must be between 3 and 100 characters." });
        }
        if (description != null && description.Length > 1000)
        {
            return Results.BadRequest(new { message = "Workspace description must be at most 1000 characters." });
        }

        string? domain = null;
        if (!string.IsNullOrWhiteSpace(req.AllowedEmailDomain))
        {
            domain = NormalizeEmailDomain(req.AllowedEmailDomain);
            if (domain == null)
            {
                return Results.BadRequest(new { message = "Allowed email domain must be a valid domain like company.com." });
            }
        }

        var baseSlug = InputValidation.SlugifyWorkspace(name);
        var slug = baseSlug;
        var suffix = 2;
        while (await db.Workspaces.AsNoTracking().AnyAsync(w => w.Slug == slug, ct))
        {
            slug = $"{baseSlug}-{suffix++}";
        }

        var spec = WorkspacePlanCatalog.Get(http.User.IsAdmin() ? req.PlanTier : WorkspacePlanCatalog.Free);
        var workspace = new Workspace
        {
            OwnerUserId = userId.Value,
            Name = name,
            Slug = slug,
            Description = description,
            AllowedEmailDomain = spec.AllowEmailDomainRestriction ? domain : null,
            PlanTier = spec.Tier,
            BillingStatus = "Active",
            MaxSeats = spec.MaxSeats,
            StorageQuotaBytes = spec.StorageQuotaBytes,
            UsedStorageBytes = 0,
            CreatedAtUtc = DateTime.UtcNow
        };

        db.Workspaces.Add(workspace);
        await db.SaveChangesAsync(ct);

        db.WorkspaceMembers.Add(new WorkspaceMember
        {
            WorkspaceId = workspace.Id,
            AppUserId = userId.Value,
            Role = WorkspaceRoles.Owner,
            JoinedAtUtc = DateTime.UtcNow
        });
        await db.SaveChangesAsync(ct);

        await WorkspaceAuditLogger.LogAsync(
            db,
            workspace.Id,
            userId.Value,
            http.User.Identity?.Name ?? $"user-{userId.Value}",
            "workspace.created",
            "Workspace",
            workspace.Id.ToString(),
            $"Created workspace '{workspace.Name}' on {workspace.PlanTier} plan",
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        return Results.Created($"/api/workspaces/{workspace.Id}", new WorkspaceSummaryDto(
            workspace.Id,
            workspace.Name,
            workspace.Slug,
            workspace.Description,
            workspace.AllowedEmailDomain,
            workspace.PlanTier,
            workspace.StorageQuotaBytes,
            workspace.UsedStorageBytes,
            WorkspaceRoles.Owner,
            1,
            0,
            0,
            workspace.CreatedAtUtc,
            workspace.BillingStatus,
            workspace.MaxSeats,
            workspace.IsSuspended,
            workspace.BrandLogoUrl,
            workspace.BrandPrimaryColor));
    }

    private static async Task<IResult> GetMyWorkspacesAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var now = DateTime.UtcNow;
        var items = await db.WorkspaceMembers.AsNoTracking()
            .Where(m => m.AppUserId == userId.Value && (m.ExpiresAtUtc == null || m.ExpiresAtUtc > now) && m.Workspace != null)
            .OrderByDescending(m => m.Workspace!.CreatedAtUtc)
            .Select(m => new WorkspaceSummaryDto(
                m.Workspace!.Id,
                m.Workspace.Name,
                m.Workspace.Slug,
                m.Workspace.Description,
                m.Workspace.AllowedEmailDomain,
                m.Workspace.PlanTier,
                m.Workspace.StorageQuotaBytes,
                m.Workspace.UsedStorageBytes,
                m.Role,
                m.Workspace.Members.Count,
                m.Workspace.Videos.Count,
                m.Workspace.Courses.Count(c => c.IsCourse),
                m.Workspace.CreatedAtUtc,
                m.Workspace.BillingStatus,
                m.Workspace.MaxSeats,
                m.Workspace.IsSuspended,
                m.Workspace.BrandLogoUrl,
                m.Workspace.BrandPrimaryColor))
            .ToListAsync(ct);

        return Results.Ok(items);
    }

    private static async Task<IResult> GetWorkspaceByIdAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var isAdmin = http.User.IsAdmin();
        var memberRole = await WorkspaceAccessHelper.GetMemberRoleAsync(db, id, userId.Value, ct);
        if (memberRole == null && !isAdmin)
        {
            return Results.NotFound(new { message = "Workspace not found." });
        }

        var ws = await db.Workspaces.AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => new
            {
                w.Id,
                w.Name,
                w.Slug,
                w.Description,
                w.AllowedEmailDomain,
                w.PlanTier,
                w.BillingStatus,
                w.MaxSeats,
                w.StorageQuotaBytes,
                w.UsedStorageBytes,
                w.IsSuspended,
                w.SuspendedReason,
                w.BrandLogoUrl,
                w.BrandPrimaryColor,
                w.AllowedEmbedDomains,
                w.CreatedAtUtc,
                MemberCount = w.Members.Count
            })
            .FirstOrDefaultAsync(ct);

        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        var canManage = isAdmin ||
                        string.Equals(memberRole, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(memberRole, WorkspaceRoles.Instructor, StringComparison.OrdinalIgnoreCase);

        var nowUtc = DateTime.UtcNow;
        var rawVideos = await db.Videos.AsNoTracking()
            .Where(v => v.WorkspaceId == id && (canManage || v.PublishAtUtc == null || v.PublishAtUtc <= nowUtc))
            .OrderByDescending(v => v.CreatedAt)
            .Select(v => new
            {
                v.Id,
                v.Title,
                v.ThumbnailUrl,
                v.Views,
                v.FileSizeBytes,
                v.CategoryId,
                CategoryName = v.Category != null ? v.Category.Name : "General",
                v.CreatedAt,
                v.PublishAtUtc
            })
            .ToListAsync(ct);

        var videoIds = rawVideos.Select(v => v.Id).ToList();
        var progressMap = videoIds.Count == 0
            ? new Dictionary<int, (double Progress, double Duration, bool Completed)>()
            : await db.WatchHistories.AsNoTracking()
                .Where(w => w.AppUserId == userId.Value && videoIds.Contains(w.VideoId))
                .ToDictionaryAsync(
                    w => w.VideoId,
                    w => (Progress: w.ProgressSeconds, Duration: w.DurationSeconds, Completed: w.IsCompleted),
                    ct);

        var videos = rawVideos.Select(v =>
        {
            progressMap.TryGetValue(v.Id, out var prog);
            var isScheduled = v.PublishAtUtc.HasValue && v.PublishAtUtc.Value > nowUtc;
            return new WorkspaceLessonDto(
                v.Id,
                v.Title,
                v.ThumbnailUrl,
                v.Views,
                v.FileSizeBytes,
                v.CategoryId,
                v.CategoryName,
                v.CreatedAt,
                prog.Progress,
                prog.Duration,
                prog.Completed,
                v.PublishAtUtc,
                isScheduled);
        }).ToList();

        var rawCourses = await db.Playlists.AsNoTracking()
            .Where(p => p.WorkspaceId == id && p.IsCourse)
            .OrderByDescending(p => p.CreatedAtUtc)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Description,
                p.CreatedAtUtc,
                Lessons = p.Videos
                    .Where(pv => pv.Video != null)
                    .OrderBy(pv => pv.SortOrder)
                    .ThenBy(pv => pv.AddedAtUtc)
                    .Select(pv => new
                    {
                        pv.VideoId,
                        pv.Video!.Title,
                        pv.Video.ThumbnailUrl,
                        pv.SortOrder
                    })
                    .ToList()
            })
            .ToListAsync(ct);

        var courses = rawCourses.Select(c =>
        {
            var lessons = c.Lessons.Select(l =>
            {
                progressMap.TryGetValue(l.VideoId, out var prog);
                return new WorkspaceCourseLessonDto(
                    l.VideoId,
                    l.Title,
                    l.ThumbnailUrl,
                    l.SortOrder,
                    prog.Completed,
                    prog.Progress,
                    prog.Duration);
            }).ToList();

            return new WorkspaceCourseDto(
                c.Id,
                c.Name,
                c.Description,
                lessons.Count,
                lessons.Count(l => l.IsCompleted),
                lessons,
                c.CreatedAtUtc);
        }).ToList();

        return Results.Ok(new WorkspaceDetailDto(
            ws.Id,
            ws.Name,
            ws.Slug,
            ws.Description,
            ws.AllowedEmailDomain,
            ws.PlanTier,
            ws.StorageQuotaBytes,
            ws.UsedStorageBytes,
            memberRole ?? WorkspaceRoles.Owner,
            ws.MemberCount,
            ws.CreatedAtUtc,
            videos,
            courses,
            ws.BillingStatus,
            ws.MaxSeats,
            ws.IsSuspended,
            ws.SuspendedReason,
            ws.BrandLogoUrl,
            ws.BrandPrimaryColor,
            ws.AllowedEmbedDomains));
    }

    private static async Task<IResult> UpdateWorkspaceAsync(
        int id,
        UpdateWorkspaceRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var ws = await db.Workspaces.FirstOrDefaultAsync(w => w.Id == id, ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        var role = await WorkspaceAccessHelper.GetMemberRoleAsync(db, id, userId.Value, ct);
        if (!http.User.IsAdmin() && !string.Equals(role, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase))
        {
            return Results.Forbid();
        }

        var name = req.Name?.Trim() ?? string.Empty;
        if (name.Length is < 3 or > 100)
        {
            return Results.BadRequest(new { message = "Workspace name must be between 3 and 100 characters." });
        }

        var spec = WorkspacePlanCatalog.Get(ws.PlanTier);

        string? domain = null;
        if (!string.IsNullOrWhiteSpace(req.AllowedEmailDomain))
        {
            if (!spec.AllowEmailDomainRestriction && !http.User.IsAdmin())
            {
                return Results.Json(
                    new { message = "Email domain restriction requires Team or Academy plan." },
                    statusCode: StatusCodes.Status402PaymentRequired);
            }
            domain = NormalizeEmailDomain(req.AllowedEmailDomain);
            if (domain == null)
            {
                return Results.BadRequest(new { message = "Invalid email domain." });
            }
        }

        if (!string.IsNullOrWhiteSpace(req.BrandLogoUrl) || !string.IsNullOrWhiteSpace(req.BrandPrimaryColor))
        {
            if (!spec.AllowCustomBranding && !http.User.IsAdmin())
            {
                return Results.Json(
                    new { message = "Custom workspace branding requires Team or Academy plan." },
                    statusCode: StatusCodes.Status402PaymentRequired);
            }
        }

        if (!string.IsNullOrWhiteSpace(req.AllowedEmbedDomains) && !spec.AllowEmbedDomains && !http.User.IsAdmin())
        {
            return Results.Json(
                new { message = "Domain-restricted embeds require Team or Academy plan." },
                statusCode: StatusCodes.Status402PaymentRequired);
        }

        if (!string.IsNullOrWhiteSpace(req.BrandLogoUrl) && !InputValidation.IsSafeMediaUrl(req.BrandLogoUrl))
        {
            return Results.BadRequest(new { message = "Invalid brand logo URL." });
        }

        // Plan tier upgrades are locked to Billing Webhooks or Platform Admin
        if (!string.IsNullOrWhiteSpace(req.PlanTier) &&
            !string.Equals(req.PlanTier.Trim(), ws.PlanTier, StringComparison.OrdinalIgnoreCase))
        {
            if (!http.User.IsAdmin())
            {
                return Results.Json(
                    new { message = "Plan upgrades must go through Billing Checkout." },
                    statusCode: StatusCodes.Status402PaymentRequired);
            }
            var nextSpec = WorkspacePlanCatalog.Get(req.PlanTier);
            ws.PlanTier = nextSpec.Tier;
            ws.StorageQuotaBytes = nextSpec.StorageQuotaBytes;
            ws.MaxSeats = nextSpec.MaxSeats;
        }

        ws.Name = name;
        ws.Description = req.Description?.Trim();
        ws.AllowedEmailDomain = domain;
        if (req.BrandLogoUrl != null) ws.BrandLogoUrl = string.IsNullOrWhiteSpace(req.BrandLogoUrl) ? null : req.BrandLogoUrl.Trim();
        if (req.BrandPrimaryColor != null) ws.BrandPrimaryColor = string.IsNullOrWhiteSpace(req.BrandPrimaryColor) ? null : req.BrandPrimaryColor.Trim();
        if (req.AllowedEmbedDomains != null) ws.AllowedEmbedDomains = string.IsNullOrWhiteSpace(req.AllowedEmbedDomains) ? null : req.AllowedEmbedDomains.Trim();

        await db.SaveChangesAsync(ct);

        await WorkspaceAuditLogger.LogAsync(
            db,
            ws.Id,
            userId.Value,
            http.User.Identity?.Name ?? $"user-{userId.Value}",
            "workspace.updated",
            "Workspace",
            ws.Id.ToString(),
            $"Updated settings (Plan={ws.PlanTier})",
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        return Results.Ok(new
        {
            id = ws.Id,
            ws.Name,
            ws.Description,
            ws.AllowedEmailDomain,
            ws.PlanTier,
            ws.StorageQuotaBytes,
            ws.MaxSeats,
            ws.BrandLogoUrl,
            ws.BrandPrimaryColor,
            ws.AllowedEmbedDomains
        });
    }

    private static async Task<IResult> DeleteWorkspaceAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        IMediaStorageService storage,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var ws = await db.Workspaces.FirstOrDefaultAsync(w => w.Id == id, ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        var role = await WorkspaceAccessHelper.GetMemberRoleAsync(db, id, userId.Value, ct);
        if (!http.User.IsAdmin() && !string.Equals(role, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase))
        {
            return Results.Forbid();
        }

        var wsVideos = await db.Videos.AsNoTracking()
            .Where(v => v.WorkspaceId == id)
            .Select(v => new { v.Id, v.VideoUrl, v.ThumbnailUrl })
            .ToListAsync(ct);
        var videoIds = wsVideos.Select(v => v.Id).ToList();

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            var tx = db.Database.IsRelational() ? await db.Database.BeginTransactionAsync(ct) : null;
            try
            {
                var courseIds = await db.Playlists.AsNoTracking()
                    .Where(p => p.WorkspaceId == id)
                    .Select(p => p.Id)
                    .ToListAsync(ct);
                await db.CourseCertificates
                    .Where(c => c.WorkspaceId == id || courseIds.Contains(c.CourseId))
                    .ExecuteDeleteAsync(ct);
                if (courseIds.Count > 0)
                {
                    await db.PlaylistVideos.Where(pv => courseIds.Contains(pv.PlaylistId)).ExecuteDeleteAsync(ct);
                    await db.Playlists.Where(p => courseIds.Contains(p.Id)).ExecuteDeleteAsync(ct);
                }

                if (videoIds.Count > 0)
                {
                    var commentIds = await db.Comments.AsNoTracking()
                        .Where(c => videoIds.Contains(c.VideoId))
                        .Select(c => c.Id)
                        .ToListAsync(ct);
                    if (commentIds.Count > 0)
                    {
                        await db.CommentLikes.Where(cl => commentIds.Contains(cl.CommentId)).ExecuteDeleteAsync(ct);
                    }
                    await db.Comments.Where(c => videoIds.Contains(c.VideoId) && c.ParentCommentId != null).ExecuteDeleteAsync(ct);
                    await db.Comments.Where(c => videoIds.Contains(c.VideoId)).ExecuteDeleteAsync(ct);
                    await db.LikesDislikes.Where(l => videoIds.Contains(l.VideoId)).ExecuteDeleteAsync(ct);
                    await db.WatchHistories.Where(w => videoIds.Contains(w.VideoId)).ExecuteDeleteAsync(ct);
                    await db.PlaylistVideos.Where(pv => videoIds.Contains(pv.VideoId)).ExecuteDeleteAsync(ct);
                    await db.Videos.Where(v => v.WorkspaceId == id).ExecuteDeleteAsync(ct);
                }

                await db.WorkspaceAuditLogs.Where(l => l.WorkspaceId == id).ExecuteDeleteAsync(ct);
                await db.WorkspaceInvites.Where(i => i.WorkspaceId == id).ExecuteDeleteAsync(ct);
                await db.WorkspaceMembers.Where(m => m.WorkspaceId == id).ExecuteDeleteAsync(ct);
                db.Workspaces.Remove(ws);
                await db.SaveChangesAsync(ct);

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
        });

        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        foreach (var v in wsVideos)
        {
            var hlsDir = Path.Combine(webRoot, "hls", v.Id.ToString());
            if (Directory.Exists(hlsDir))
            {
                try { Directory.Delete(hlsDir, recursive: true); } catch { /* ignore */ }
            }
            if (!await db.Videos.AnyAsync(other => other.VideoUrl == v.VideoUrl, ct))
            {
                await storage.DeleteAsync(v.VideoUrl, ct);
            }
            if (!await db.Videos.AnyAsync(other => other.ThumbnailUrl == v.ThumbnailUrl, ct))
            {
                await storage.DeleteAsync(v.ThumbnailUrl, ct);
            }
        }

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> GetMembersAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        var members = await db.WorkspaceMembers.AsNoTracking()
            .Where(m => m.WorkspaceId == id && m.User != null)
            .OrderBy(m => m.JoinedAtUtc)
            .Select(m => new
            {
                userId = m.AppUserId,
                name = m.User!.Name,
                email = m.User.Email,
                role = m.Role,
                joinedAtUtc = m.JoinedAtUtc,
                expiresAtUtc = m.ExpiresAtUtc
            })
            .ToListAsync(ct);

        return Results.Ok(members);
    }

    private static async Task<IResult> UpdateMemberRoleAsync(
        int id,
        int memberUserId,
        UpdateMemberRoleRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var callerRole = await WorkspaceAccessHelper.GetMemberRoleAsync(db, id, userId.Value, ct);
        if (!http.User.IsAdmin() && !string.Equals(callerRole, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase))
        {
            return Results.Forbid();
        }

        var nextRole = req.Role?.Trim() ?? string.Empty;
        if (nextRole is not (WorkspaceRoles.Owner or WorkspaceRoles.Instructor or WorkspaceRoles.Learner))
        {
            return Results.BadRequest(new { message = "Role must be Owner, Instructor, or Learner." });
        }

        var member = await db.WorkspaceMembers.FirstOrDefaultAsync(m => m.WorkspaceId == id && m.AppUserId == memberUserId, ct);
        if (member == null) return Results.NotFound(new { message = "Member not found." });

        if (member.Role == WorkspaceRoles.Owner && nextRole != WorkspaceRoles.Owner)
        {
            var ownerCount = await db.WorkspaceMembers.CountAsync(m => m.WorkspaceId == id && m.Role == WorkspaceRoles.Owner, ct);
            if (ownerCount <= 1)
            {
                return Results.BadRequest(new { message = "Cannot demote the last workspace Owner." });
            }
        }

        member.Role = nextRole;
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { userId = memberUserId, role = member.Role });
    }

    private static async Task<IResult> RemoveMemberAsync(
        int id,
        int memberUserId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var callerRole = await WorkspaceAccessHelper.GetMemberRoleAsync(db, id, userId.Value, ct);
        if (!http.User.IsAdmin() && !string.Equals(callerRole, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase))
        {
            return Results.Forbid();
        }

        var member = await db.WorkspaceMembers.FirstOrDefaultAsync(m => m.WorkspaceId == id && m.AppUserId == memberUserId, ct);
        if (member == null) return Results.NotFound(new { message = "Member not found." });

        if (member.Role == WorkspaceRoles.Owner)
        {
            var ownerCount = await db.WorkspaceMembers.CountAsync(m => m.WorkspaceId == id && m.Role == WorkspaceRoles.Owner, ct);
            if (ownerCount <= 1)
            {
                return Results.BadRequest(new { message = "Cannot remove the last workspace Owner." });
            }
        }

        db.WorkspaceMembers.Remove(member);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> CreateInviteAsync(
        int id,
        CreateInviteRequest req,
        HttpContext http,
        AppDbContext db,
        IBackgroundEmailQueue emailQueue,
        IConfiguration config,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var ws = await db.Workspaces.AsNoTracking().FirstOrDefaultAsync(w => w.Id == id, ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        if (ws.IsSuspended)
        {
            return Results.Json(new { message = "This workspace is currently suspended." }, statusCode: StatusCodes.Status403Forbidden);
        }

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        var role = string.IsNullOrWhiteSpace(req.Role) ? WorkspaceRoles.Learner : req.Role.Trim();
        if (!WorkspaceRoles.AssignableInviteRoles.Contains(role))
        {
            return Results.BadRequest(new { message = "Invite role must be Learner or Instructor." });
        }
        role = string.Equals(role, WorkspaceRoles.Instructor, StringComparison.OrdinalIgnoreCase)
            ? WorkspaceRoles.Instructor
            : WorkspaceRoles.Learner;

        string? invitedEmail = null;
        if (!string.IsNullOrWhiteSpace(req.InvitedEmail))
        {
            if (!InputValidation.IsValidEmail(req.InvitedEmail))
            {
                return Results.BadRequest(new { message = "Invalid invited email address." });
            }
            invitedEmail = req.InvitedEmail.Trim().ToLowerInvariant();
        }

        var maxUses = Math.Clamp(req.MaxUses, 1, 500);
        var expiresInDays = Math.Clamp(req.ExpiresInDays, 1, 90);
        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .Replace("+", "-")
            .Replace("/", "_")
            .TrimEnd('=');

        var invite = new WorkspaceInvite
        {
            WorkspaceId = id,
            CreatedByUserId = userId.Value,
            TokenHash = HashToken(rawToken),
            InvitedEmail = invitedEmail,
            Role = role,
            MaxUses = maxUses,
            UsedCount = 0,
            ExpiresAtUtc = DateTime.UtcNow.AddDays(expiresInDays),
            CreatedAtUtc = DateTime.UtcNow
        };
        db.WorkspaceInvites.Add(invite);
        await db.SaveChangesAsync(ct);

        var frontendBaseUrl = (config["Frontend:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
        var inviteUrl = $"{frontendBaseUrl}/invite?token={Uri.EscapeDataString(rawToken)}";

        if (!string.IsNullOrWhiteSpace(invitedEmail))
        {
            emailQueue.EnqueueNotification(new QueuedNotificationEmail(
                invitedEmail,
                invitedEmail,
                $"You're invited to {ws.Name} on VidPulse",
                $"Workspace Invitation: {ws.Name}",
                $"You have been invited as a {role} to join the private workspace \"{ws.Name}\".",
                inviteUrl,
                "Accept Invitation"));
        }

        return Results.Created($"/api/workspaces/{id}/invites/{invite.Id}", new
        {
            invite.Id,
            invite.Role,
            invite.InvitedEmail,
            invite.MaxUses,
            invite.UsedCount,
            invite.ExpiresAtUtc,
            token = rawToken,
            inviteUrl
        });
    }

    private static async Task<IResult> GetInvitesAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        var invites = await db.WorkspaceInvites.AsNoTracking()
            .Where(i => i.WorkspaceId == id)
            .OrderByDescending(i => i.CreatedAtUtc)
            .Select(i => new
            {
                i.Id,
                i.InvitedEmail,
                i.Role,
                i.MaxUses,
                i.UsedCount,
                i.ExpiresAtUtc,
                i.CreatedAtUtc,
                i.RevokedAtUtc
            })
            .ToListAsync(ct);

        return Results.Ok(invites);
    }

    private static async Task<IResult> RevokeInviteAsync(int id, int inviteId, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        var invite = await db.WorkspaceInvites.FirstOrDefaultAsync(i => i.Id == inviteId && i.WorkspaceId == id, ct);
        if (invite == null) return Results.NotFound(new { message = "Invite not found." });

        invite.RevokedAtUtc ??= DateTime.UtcNow;
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> AcceptInviteAsync(
        AcceptInviteRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (string.IsNullOrWhiteSpace(req.Token))
        {
            return Results.BadRequest(new { message = "Invite token is required." });
        }

        var tokenHash = HashToken(req.Token);
        var now = DateTime.UtcNow;

        var invite = await db.WorkspaceInvites.AsNoTracking()
            .Include(i => i.Workspace)
            .FirstOrDefaultAsync(i => i.TokenHash == tokenHash, ct);

        if (invite == null || invite.Workspace == null)
        {
            return Results.NotFound(new { message = "Invite not found." });
        }

        if (invite.Workspace.IsSuspended)
        {
            return Results.Json(
                new { message = "This workspace is currently suspended." },
                statusCode: StatusCodes.Status403Forbidden);
        }

        if (invite.RevokedAtUtc != null || invite.ExpiresAtUtc <= now)
        {
            return Results.BadRequest(new { message = "This invitation has expired or been revoked." });
        }

        var userEmail = (await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => u.Email)
            .FirstOrDefaultAsync(ct))?.Trim() ?? string.Empty;

        if (!string.IsNullOrWhiteSpace(invite.InvitedEmail) &&
            !string.Equals(invite.InvitedEmail, userEmail, StringComparison.OrdinalIgnoreCase))
        {
            return Results.Json(
                new { message = "This invitation was issued for a different email address." },
                statusCode: StatusCodes.Status403Forbidden);
        }

        if (!string.IsNullOrWhiteSpace(invite.Workspace.AllowedEmailDomain) &&
            !userEmail.EndsWith($"@{invite.Workspace.AllowedEmailDomain}", StringComparison.OrdinalIgnoreCase))
        {
            return Results.Json(
                new { message = $"This workspace requires an @{invite.Workspace.AllowedEmailDomain} email address." },
                statusCode: StatusCodes.Status403Forbidden);
        }

        var existingMember = await db.WorkspaceMembers
            .FirstOrDefaultAsync(m => m.WorkspaceId == invite.WorkspaceId && m.AppUserId == userId.Value, ct);
        if (existingMember != null && (existingMember.ExpiresAtUtc == null || existingMember.ExpiresAtUtc > now))
        {
            return Results.Ok(new
            {
                workspaceId = invite.WorkspaceId,
                workspaceName = invite.Workspace.Name,
                role = existingMember.Role,
                alreadyMember = true
            });
        }

        var activeMembersCount = await db.WorkspaceMembers.AsNoTracking()
            .CountAsync(m => m.WorkspaceId == invite.WorkspaceId && (m.ExpiresAtUtc == null || m.ExpiresAtUtc > now), ct);
        if (activeMembersCount >= invite.Workspace.MaxSeats)
        {
            return Results.Json(
                new { message = $"Workspace seat limit ({invite.Workspace.MaxSeats}) reached. Ask the workspace owner to upgrade." },
                statusCode: StatusCodes.Status402PaymentRequired);
        }

        // Atomic invite seat reservation preventing concurrent MaxUses oversubscription
        var claimed = await db.WorkspaceInvites
            .Where(i => i.Id == invite.Id && i.RevokedAtUtc == null && i.ExpiresAtUtc > now && i.UsedCount < i.MaxUses)
            .ExecuteUpdateAsync(s => s.SetProperty(i => i.UsedCount, i => i.UsedCount + 1), ct);

        if (claimed == 0)
        {
            return Results.Conflict(new { message = "This invitation has reached its usage limit or expired." });
        }

        if (existingMember == null)
        {
            db.WorkspaceMembers.Add(new WorkspaceMember
            {
                WorkspaceId = invite.WorkspaceId,
                AppUserId = userId.Value,
                Role = invite.Role,
                JoinedAtUtc = now
            });
        }
        else
        {
            existingMember.Role = invite.Role;
            existingMember.ExpiresAtUtc = null;
            existingMember.JoinedAtUtc = now;
        }
        await db.SaveChangesAsync(ct);

        await WorkspaceAuditLogger.LogAsync(
            db,
            invite.WorkspaceId,
            userId.Value,
            userEmail,
            "member.joined",
            "User",
            userId.Value.ToString(),
            $"Joined via invite as {invite.Role}",
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        return Results.Ok(new
        {
            workspaceId = invite.WorkspaceId,
            workspaceName = invite.Workspace.Name,
            role = invite.Role,
            alreadyMember = false
        });
    }

    private static async Task<IResult> CreateCourseAsync(
        int id,
        CreateCourseRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await db.Workspaces.AsNoTracking().AnyAsync(w => w.Id == id, ct))
        {
            return Results.NotFound(new { message = "Workspace not found." });
        }

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        var name = req.Name?.Trim() ?? string.Empty;
        if (name.Length is < 2 or > 100)
        {
            return Results.BadRequest(new { message = "Course name must be between 2 and 100 characters." });
        }

        var course = new Playlist
        {
            AppUserId = userId.Value,
            WorkspaceId = id,
            IsCourse = true,
            IsWatchLater = false,
            Name = name,
            Description = req.Description?.Trim(),
            CreatedAtUtc = DateTime.UtcNow
        };
        db.Playlists.Add(course);
        await db.SaveChangesAsync(ct);

        return Results.Created($"/api/workspaces/{id}/courses/{course.Id}", new WorkspaceCourseDto(
            course.Id,
            course.Name,
            course.Description,
            0,
            0,
            [],
            course.CreatedAtUtc));
    }

    private static async Task<IResult> AddVideoToCourseAsync(
        int id,
        int courseId,
        AddCourseVideoRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        var course = await db.Playlists.AsNoTracking().FirstOrDefaultAsync(p => p.Id == courseId && p.WorkspaceId == id && p.IsCourse, ct);
        if (course == null) return Results.NotFound(new { message = "Course not found." });

        var video = await db.Videos.AsNoTracking().FirstOrDefaultAsync(v => v.Id == req.VideoId && v.WorkspaceId == id, ct);
        if (video == null) return Results.BadRequest(new { message = "Video does not belong to this workspace." });

        var existing = await db.PlaylistVideos.FirstOrDefaultAsync(pv => pv.PlaylistId == courseId && pv.VideoId == req.VideoId, ct);
        if (existing == null)
        {
            var nextOrder = req.SortOrder ?? ((await db.PlaylistVideos.Where(pv => pv.PlaylistId == courseId).MaxAsync(pv => (int?)pv.SortOrder, ct)) ?? 0) + 1;
            db.PlaylistVideos.Add(new PlaylistVideo
            {
                PlaylistId = courseId,
                VideoId = req.VideoId,
                SortOrder = nextOrder,
                AddedAtUtc = DateTime.UtcNow
            });
        }
        else if (req.SortOrder.HasValue)
        {
            existing.SortOrder = req.SortOrder.Value;
        }

        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> RemoveVideoFromCourseAsync(
        int id,
        int courseId,
        int videoId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        if (!await db.Playlists.AsNoTracking().AnyAsync(p => p.Id == courseId && p.WorkspaceId == id && p.IsCourse, ct))
        {
            return Results.NotFound(new { message = "Course not found." });
        }

        await db.PlaylistVideos
            .Where(pv => pv.PlaylistId == courseId && pv.VideoId == videoId)
            .ExecuteDeleteAsync(ct);

        return Results.Ok(new { success = true });
    }

    private static async Task<(bool Authorized, CourseProgressData? Data)> BuildCourseProgressAsync(
        int workspaceId,
        int courseId,
        int callerUserId,
        bool isAdmin,
        AppDbContext db,
        CancellationToken ct)
    {
        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, workspaceId, callerUserId, isAdmin, ct))
        {
            return (false, null);
        }

        var course = await db.Playlists.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == courseId && p.WorkspaceId == workspaceId && p.IsCourse, ct);
        if (course == null)
        {
            return (true, null);
        }

        var lessonIds = await db.PlaylistVideos.AsNoTracking()
            .Where(pv => pv.PlaylistId == courseId)
            .OrderBy(pv => pv.SortOrder)
            .Select(pv => pv.VideoId)
            .ToListAsync(ct);

        var now = DateTime.UtcNow;
        var members = await db.WorkspaceMembers.AsNoTracking()
            .Where(m => m.WorkspaceId == workspaceId && (m.ExpiresAtUtc == null || m.ExpiresAtUtc > now) && m.User != null)
            .OrderBy(m => m.User!.Name)
            .Select(m => new
            {
                m.AppUserId,
                Name = m.User != null ? m.User.Name : "User",
                Email = m.User != null && m.User.Email != null ? m.User.Email : string.Empty,
                m.Role,
                m.JoinedAtUtc
            })
            .ToListAsync(ct);

        var histories = lessonIds.Count == 0
            ? []
            : await db.WatchHistories.AsNoTracking()
                .Where(w => lessonIds.Contains(w.VideoId))
                .Select(w => new { w.AppUserId, w.VideoId, w.IsCompleted, w.TotalWatchedSeconds, w.WatchedAtUtc })
                .ToListAsync(ct);

        var memberRows = members.Select(m =>
        {
            var userHist = histories.Where(h => h.AppUserId == m.AppUserId).ToList();
            var completedLessons = userHist.Count(h => h.IsCompleted);
            var totalLessons = lessonIds.Count;
            var pct = totalLessons == 0 ? 0 : Math.Round(completedLessons * 100.0 / totalLessons, 1);
            var totalWatched = Math.Round(userHist.Sum(h => h.TotalWatchedSeconds), 1);
            DateTime? lastActivity = userHist.Count > 0 ? userHist.Max(h => h.WatchedAtUtc) : null;

            return new CourseLearnerProgressDto(
                m.AppUserId,
                m.Name,
                m.Email,
                m.Role,
                totalLessons,
                completedLessons,
                pct,
                totalWatched,
                lastActivity);
        }).ToList();

        return (true, new CourseProgressData(course.Id, course.Name, lessonIds.Count, memberRows));
    }

    private static async Task<IResult> GetCourseProgressAsync(
        int id,
        int courseId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var (authorized, data) = await BuildCourseProgressAsync(id, courseId, userId.Value, http.User.IsAdmin(), db, ct);
        if (!authorized) return Results.Forbid();
        if (data == null) return Results.NotFound(new { message = "Course not found." });

        return Results.Ok(data);
    }

    private static async Task<IResult> ExportCourseProgressCsvAsync(
        int id,
        int courseId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        // Enforce tenant authorization BEFORE checking plan tier to prevent unauthorized 402 plan enumeration
        var (authorized, data) = await BuildCourseProgressAsync(id, courseId, userId.Value, http.User.IsAdmin(), db, ct);
        if (!authorized) return Results.Forbid();
        if (data == null) return Results.NotFound(new { message = "Course not found." });

        var wsPlan = await db.Workspaces.AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => w.PlanTier)
            .FirstOrDefaultAsync(ct);
        var spec = WorkspacePlanCatalog.Get(wsPlan);
        if (!spec.AllowCsvExport && !http.User.IsAdmin())
        {
            return Results.Json(
                new { message = "CSV compliance export requires Team or Academy plan." },
                statusCode: StatusCodes.Status402PaymentRequired);
        }

        await WorkspaceAuditLogger.LogAsync(
            db,
            id,
            userId.Value,
            http.User.Identity?.Name ?? $"user-{userId.Value}",
            "course.progress_exported",
            "Course",
            courseId.ToString(),
            $"Exported CSV progress report for '{data.CourseName}'",
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        var sb = new StringBuilder();
        sb.AppendLine("UserId,Name,Email,Role,CompletedLessons,TotalLessons,CompletionPercent,TotalWatchedSeconds,LastActivityUtc");
        foreach (var row in data.Learners)
        {
            sb.Append(row.UserId).Append(',')
              .Append(CsvCell(row.Name)).Append(',')
              .Append(CsvCell(row.Email)).Append(',')
              .Append(CsvCell(row.Role)).Append(',')
              .Append(row.CompletedLessons).Append(',')
              .Append(row.TotalLessons).Append(',')
              .Append(row.CompletionPercent).Append(',')
              .Append(row.TotalWatchedSeconds).Append(',')
              .Append(CsvCell(row.LastActivityUtc?.ToString("O") ?? ""))
              .AppendLine();
        }

        var safeFileName = $"{InputValidation.SlugifyWorkspace(data.CourseName)}-progress.csv";
        return Results.File(Encoding.UTF8.GetBytes(sb.ToString()), "text/csv; charset=utf-8", safeFileName);
    }

    private static string CsvCell(string? raw)
    {
        var val = raw ?? string.Empty;
        // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
        if (val.Length > 0 && val[0] is '=' or '+' or '-' or '@' or '\t' or '\r')
        {
            val = "'" + val;
        }
        return $"\"{val.Replace("\"", "\"\"")}\"";
    }

    private static async Task<IResult> GetAuditLogsAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        int page = 1,
        int pageSize = 30,
        CancellationToken ct = default)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var query = db.WorkspaceAuditLogs.AsNoTracking()
            .Where(l => l.WorkspaceId == id)
            .OrderByDescending(l => l.CreatedAtUtc)
            .ThenByDescending(l => l.Id);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new
            {
                l.Id,
                l.ActorUserId,
                l.ActorEmail,
                l.Action,
                l.TargetType,
                l.TargetId,
                l.Details,
                l.IpAddress,
                l.CreatedAtUtc
            })
            .ToListAsync(ct);

        return Results.Ok(new { items, page, pageSize, totalCount });
    }

    private static async Task<IResult> CreateDirectUploadSasAsync(
        int id,
        DirectUploadSasRequest req,
        HttpContext http,
        AppDbContext db,
        IMediaStorageService storage,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var ws = await db.Workspaces.AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => new { w.Id, w.IsSuspended, w.UsedStorageBytes, w.StorageQuotaBytes })
            .FirstOrDefaultAsync(ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });
        if (ws.IsSuspended)
        {
            return Results.Json(new { message = "This workspace is currently suspended." }, statusCode: StatusCodes.Status403Forbidden);
        }
        if (!await WorkspaceAccessHelper.CanManageWorkspaceAsync(db, id, userId.Value, http.User.IsAdmin(), ct))
        {
            return Results.Forbid();
        }
        if (req.FileSizeBytes <= 0 || req.FileSizeBytes > InputValidation.MaxVideoBytes)
        {
            return Results.BadRequest(new { message = "Invalid file size." });
        }
        if (ws.UsedStorageBytes + req.FileSizeBytes > ws.StorageQuotaBytes)
        {
            return Results.Json(new { message = "Workspace storage quota exceeded." }, statusCode: StatusCodes.Status402PaymentRequired);
        }

        var ext = Path.GetExtension(req.FileName);
        if (!InputValidation.IsAllowedVideoExtension(ext))
        {
            return Results.BadRequest(new { message = $"Unsupported video file extension '{ext}'." });
        }
        var sas = await storage.TryCreateBlobWriteSasUrlAsync(ext, TimeSpan.FromMinutes(15), ct);
        if (sas == null)
        {
            return Results.Ok(new
            {
                mode = "ApiProxy",
                uploadUrl = $"/api/videos/upload?kind=video&workspaceId={id}",
                blobUrl = (string?)null,
                expiresAtUtc = DateTime.UtcNow.AddMinutes(15)
            });
        }

        return Results.Ok(new
        {
            mode = "AzureDirectSas",
            uploadUrl = sas.Value.UploadUrl,
            blobUrl = sas.Value.BlobUrl,
            expiresAtUtc = sas.Value.ExpiresAtUtc
        });
    }

    private static async Task<IResult> ClaimCertificateAsync(
        int id,
        int courseId,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (!await WorkspaceAccessHelper.IsActiveMemberAsync(db, id, userId.Value, ct) && !http.User.IsAdmin())
        {
            return Results.NotFound(new { message = "Workspace not found." });
        }

        var ws = await db.Workspaces.AsNoTracking()
            .Where(w => w.Id == id)
            .Select(w => new { w.Id, w.Name, w.IsSuspended })
            .FirstOrDefaultAsync(ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });
        if (ws.IsSuspended)
        {
            return Results.Json(new { message = "This workspace is currently suspended." }, statusCode: StatusCodes.Status403Forbidden);
        }

        var course = await db.Playlists.AsNoTracking()
            .Where(p => p.Id == courseId && p.WorkspaceId == id && p.IsCourse)
            .Select(p => new { p.Id, p.Name })
            .FirstOrDefaultAsync(ct);
        if (course == null) return Results.NotFound(new { message = "Course not found." });

        var existing = await db.CourseCertificates.AsNoTracking()
            .FirstOrDefaultAsync(c => c.CourseId == courseId && c.AppUserId == userId.Value, ct);
        if (existing != null)
        {
            return Results.Ok(new
            {
                existing.CertificateCode,
                existing.LearnerName,
                existing.CourseName,
                existing.WorkspaceName,
                existing.IssuedAtUtc
            });
        }

        var lessonIds = await db.PlaylistVideos.AsNoTracking()
            .Where(pv => pv.PlaylistId == courseId)
            .Select(pv => pv.VideoId)
            .ToListAsync(ct);

        if (lessonIds.Count == 0)
        {
            return Results.BadRequest(new { message = "Course has no lessons yet." });
        }

        var completedCount = await db.WatchHistories.AsNoTracking()
            .CountAsync(w => w.AppUserId == userId.Value && lessonIds.Contains(w.VideoId) && w.IsCompleted, ct);

        if (completedCount < lessonIds.Count)
        {
            return Results.BadRequest(new
            {
                message = $"Complete all {lessonIds.Count} lessons to claim your certificate ({completedCount}/{lessonIds.Count} completed)."
            });
        }

        var user = await db.Users.AsNoTracking()
            .Where(u => u.Id == userId.Value)
            .Select(u => new { u.Name, u.Email })
            .FirstOrDefaultAsync(ct);

        var code = $"VP-{DateTime.UtcNow:yyyyMM}-{Convert.ToHexString(RandomNumberGenerator.GetBytes(4))}";
        var cert = new CourseCertificate
        {
            CertificateCode = code,
            WorkspaceId = ws.Id,
            CourseId = course.Id,
            AppUserId = userId.Value,
            LearnerName = user?.Name ?? "Learner",
            CourseName = course.Name,
            WorkspaceName = ws.Name,
            IssuedAtUtc = DateTime.UtcNow
        };
        db.CourseCertificates.Add(cert);
        await db.SaveChangesAsync(ct);

        await WorkspaceAuditLogger.LogAsync(
            db,
            ws.Id,
            userId.Value,
            user?.Email ?? $"user-{userId.Value}",
            "certificate.issued",
            "Course",
            course.Id.ToString(),
            $"Issued certificate {cert.CertificateCode} for '{course.Name}'",
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        return Results.Created($"/api/certificates/{cert.CertificateCode}", new
        {
            cert.CertificateCode,
            cert.LearnerName,
            cert.CourseName,
            cert.WorkspaceName,
            cert.IssuedAtUtc
        });
    }

    private static async Task<IResult> GetCertificateByCodeAsync(string code, AppDbContext db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(code)) return Results.NotFound();

        var cert = await db.CourseCertificates.AsNoTracking()
            .Where(c => c.CertificateCode == code.Trim())
            .Select(c => new
            {
                c.CertificateCode,
                c.LearnerName,
                c.CourseName,
                c.WorkspaceName,
                c.IssuedAtUtc,
                verified = true
            })
            .FirstOrDefaultAsync(ct);

        return cert == null ? Results.NotFound(new { message = "Certificate not found." }) : Results.Ok(cert);
    }

    private sealed record CourseLearnerProgressDto(
        int UserId,
        string Name,
        string Email,
        string Role,
        int TotalLessons,
        int CompletedLessons,
        double CompletionPercent,
        double TotalWatchedSeconds,
        DateTime? LastActivityUtc);

    private sealed record CourseProgressData(
        int CourseId,
        string CourseName,
        int TotalLessons,
        IReadOnlyList<CourseLearnerProgressDto> Learners);
}
