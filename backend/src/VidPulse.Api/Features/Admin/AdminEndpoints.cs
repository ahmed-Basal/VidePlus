using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Storage;

namespace VidPulse.Api.Features.Admin;

public sealed record UpdateUserRolesRequest(string[] Roles);
public sealed record SaveCategoryRequest(string Name);
public sealed record TestEmailRequest(string ToEmail);
public sealed record SuspendTenantRequest(string? Reason = null);
public sealed record AdminOverridePlanRequest(string PlanTier);

public sealed class AdminEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/categories", GetCategoriesAsync).AllowAnonymous().WithTags("Categories");

        var admin = app.MapGroup("/api/admin")
            .RequireAuthorization(policy => policy.RequireRole(Roles.Admin))
            .WithTags("Admin");

        admin.MapGet("/users", GetUsersAsync);
        admin.MapPut("/users/{id:int}/roles", UpdateUserRolesAsync).RequireRateLimiting("mutations");
        admin.MapDelete("/users/{id:int}", DeleteUserAsync).RequireRateLimiting("mutations");

        admin.MapPost("/categories", CreateCategoryAsync).RequireRateLimiting("mutations");
        admin.MapPut("/categories/{id:int}", UpdateCategoryAsync).RequireRateLimiting("mutations");
        admin.MapDelete("/categories/{id:int}", DeleteCategoryAsync).RequireRateLimiting("mutations");
        admin.MapPost("/email/test", SendTestEmailAsync).RequireRateLimiting("mutations");

        admin.MapGet("/tenants", GetTenantsOverviewAsync);
        admin.MapPost("/tenants/{id:int}/suspend", SuspendTenantAsync).RequireRateLimiting("mutations");
        admin.MapPost("/tenants/{id:int}/unsuspend", UnsuspendTenantAsync).RequireRateLimiting("mutations");
        admin.MapPut("/tenants/{id:int}/plan", OverrideTenantPlanAsync).RequireRateLimiting("mutations");
    }

    private static async Task<IResult> GetTenantsOverviewAsync(AppDbContext db, CancellationToken ct)
    {
        var tenants = await db.Workspaces.AsNoTracking()
            .OrderByDescending(w => w.CreatedAtUtc)
            .Select(w => new
            {
                w.Id,
                w.Name,
                w.Slug,
                OwnerName = w.Owner != null ? w.Owner.Name : "Owner",
                OwnerEmail = w.Owner != null ? w.Owner.Email : "",
                w.PlanTier,
                w.BillingStatus,
                w.MaxSeats,
                MemberCount = w.Members.Count,
                VideoCount = w.Videos.Count,
                w.StorageQuotaBytes,
                w.UsedStorageBytes,
                w.IsSuspended,
                w.SuspendedReason,
                w.CreatedAtUtc
            })
            .ToListAsync(ct);

        var estimatedMrrUsd = tenants
            .Where(t => !t.IsSuspended && string.Equals(t.BillingStatus, "Active", StringComparison.OrdinalIgnoreCase))
            .Sum(t => WorkspacePlanCatalog.Get(t.PlanTier).PriceMonthlyUsd);

        return Results.Ok(new
        {
            totalWorkspaces = tenants.Count,
            paidWorkspaces = tenants.Count(t => !string.Equals(t.PlanTier, WorkspacePlanCatalog.Free, StringComparison.OrdinalIgnoreCase)),
            suspendedWorkspaces = tenants.Count(t => t.IsSuspended),
            estimatedMrrUsd,
            totalStorageUsedBytes = tenants.Sum(t => t.UsedStorageBytes),
            tenants
        });
    }

    private static async Task<IResult> SuspendTenantAsync(
        int id,
        SuspendTenantRequest? req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var ws = await db.Workspaces.FirstOrDefaultAsync(w => w.Id == id, ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        ws.IsSuspended = true;
        ws.SuspendedReason = string.IsNullOrWhiteSpace(req?.Reason)
            ? "Suspended by platform administrator."
            : req.Reason.Trim();
        ws.SuspendedAtUtc = DateTime.UtcNow;

        await WorkspaceAuditLogger.LogAsync(
            db,
            ws.Id,
            http.User.GetUserId(),
            http.User.Identity?.Name ?? "admin",
            "tenant.suspended",
            "Workspace",
            ws.Id.ToString(),
            ws.SuspendedReason,
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        return Results.Ok(new { ws.Id, ws.IsSuspended, ws.SuspendedReason });
    }

    private static async Task<IResult> UnsuspendTenantAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var ws = await db.Workspaces.FirstOrDefaultAsync(w => w.Id == id, ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        ws.IsSuspended = false;
        ws.SuspendedReason = null;
        ws.SuspendedAtUtc = null;

        await WorkspaceAuditLogger.LogAsync(
            db,
            ws.Id,
            http.User.GetUserId(),
            http.User.Identity?.Name ?? "admin",
            "tenant.unsuspended",
            "Workspace",
            ws.Id.ToString(),
            "Tenant access restored by platform administrator.",
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        return Results.Ok(new { ws.Id, ws.IsSuspended });
    }

    private static async Task<IResult> OverrideTenantPlanAsync(
        int id,
        AdminOverridePlanRequest req,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        if (!WorkspacePlanCatalog.IsValidTier(req.PlanTier))
        {
            return Results.BadRequest(new { message = "PlanTier must be Free, Team, or Academy." });
        }

        var ws = await db.Workspaces.FirstOrDefaultAsync(w => w.Id == id, ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        var spec = WorkspacePlanCatalog.Get(req.PlanTier);
        ws.PlanTier = spec.Tier;
        ws.StorageQuotaBytes = spec.StorageQuotaBytes;
        ws.MaxSeats = spec.MaxSeats;
        ws.BillingStatus = "Active";

        await WorkspaceAuditLogger.LogAsync(
            db,
            ws.Id,
            http.User.GetUserId(),
            http.User.Identity?.Name ?? "admin",
            "tenant.plan_overridden",
            "Workspace",
            ws.Id.ToString(),
            $"Admin set plan to {spec.Tier} ({spec.MaxSeats} seats)",
            http.Connection.RemoteIpAddress?.ToString(),
            ct);

        return Results.Ok(new { ws.Id, ws.PlanTier, ws.MaxSeats, ws.StorageQuotaBytes });
    }

    private static async Task<IResult> SendTestEmailAsync(
        TestEmailRequest req,
        IEmailService emailService,
        IConfiguration config,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.ToEmail) || !InputValidation.IsValidEmail(req.ToEmail))
        {
            return Results.BadRequest(new { message = "A valid recipient email address is required." });
        }

        var frontendUrl = (config["Frontend:BaseUrl"] ?? "http://localhost:3000").TrimEnd('/');
        var res = await emailService.SendNotificationAsync(
            req.ToEmail.Trim(),
            "VidPulse Admin",
            "VidPulse Email Delivery Test",
            "VidPulse Email Integration is Live!",
            $"This test email confirms that VidPulse on Azure is successfully delivering transactional emails via {emailService.ActiveProvider}.",
            frontendUrl,
            "Open VidPulse",
            ct);

        return Results.Ok(res);
    }

    private static async Task<IResult> GetCategoriesAsync(AppDbContext db, CancellationToken ct)
    {
        var items = await db.Categories.AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new
            {
                c.Id,
                c.Name,
                VideoCount = db.Videos.Count(v => v.CategoryId == c.Id)
            })
            .ToListAsync(ct);

        return Results.Ok(items);
    }

    private static async Task<IResult> GetUsersAsync(
        HttpContext http,
        AppDbContext db,
        string? search,
        int? page,
        int? pageSize,
        CancellationToken ct)
    {
        var currentUserId = http.User.GetUserId() ?? 0;

        var query = db.Users.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(u =>
                u.Name.Contains(term) ||
                (u.UserName != null && u.UserName.Contains(term)) ||
                (u.Email != null && u.Email.Contains(term)));
        }

        var totalCount = await query.CountAsync(ct);
        http.Response.Headers["X-Total-Count"] = totalCount.ToString();

        var ordered = query.OrderByDescending(u => u.CreateAt);
        var pagedQuery = page.HasValue || pageSize.HasValue
            ? ordered
                .Skip((Math.Max(1, page ?? 1) - 1) * Math.Clamp(pageSize ?? 50, 1, 200))
                .Take(Math.Clamp(pageSize ?? 50, 1, 200))
            : ordered.Take(200);

        var users = await pagedQuery
            .Select(u => new { u.Id, u.Name, u.UserName, u.Email, u.CreateAt })
            .ToListAsync(ct);

        var userIds = users.Select(u => u.Id).ToList();

        // Single batch query for user roles (eliminating N+1 GetRolesAsync calls)
        var userRolesRows = await (
            from ur in db.UserRoles.AsNoTracking()
            join r in db.Roles.AsNoTracking() on ur.RoleId equals r.Id
            where userIds.Contains(ur.UserId) && r.Name != null
            select new { ur.UserId, RoleName = r.Name! }
        ).ToListAsync(ct);

        var rolesByUser = userRolesRows
            .GroupBy(x => x.UserId)
            .ToDictionary(g => g.Key, g => (IList<string>)g.Select(x => x.RoleName).ToList());

        var channelsByUser = await db.Channels.AsNoTracking()
            .Where(c => userIds.Contains(c.AppUserId))
            .GroupBy(c => c.AppUserId)
            .Select(g => g.OrderBy(c => c.Id).First())
            .ToDictionaryAsync(c => c.AppUserId, ct);

        var channelIds = channelsByUser.Values.Select(c => c.Id).ToList();
        var videoCounts = await db.Videos.AsNoTracking()
            .Where(v => channelIds.Contains(v.ChannelId))
            .GroupBy(v => v.ChannelId)
            .Select(g => new { ChannelId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ChannelId, x => x.Count, ct);

        var result = users.Select(u =>
        {
            var roles = rolesByUser.TryGetValue(u.Id, out var r) ? r : [];
            channelsByUser.TryGetValue(u.Id, out var ch);
            var vCount = ch != null && videoCounts.TryGetValue(ch.Id, out var cnt) ? cnt : 0;

            return (object)new
            {
                u.Id,
                u.Name,
                u.UserName,
                u.Email,
                CreatedAt = u.CreateAt,
                Roles = roles,
                ChannelId = ch?.Id,
                ChannelName = ch?.Name,
                VideoCount = vCount,
                IsCurrentAdmin = u.Id == currentUserId
            };
        }).ToList();

        return Results.Ok(result);
    }

    private static async Task<IResult> UpdateUserRolesAsync(
        int id,
        UpdateUserRolesRequest req,
        HttpContext http,
        UserManager<AppUser> userManager)
    {
        var currentUserId = http.User.GetUserId() ?? 0;
        var user = await userManager.FindByIdAsync(id.ToString());
        if (user == null) return Results.NotFound(new { message = "User not found." });

        var requested = (req.Roles ?? [])
            .Where(r => Roles.All.Contains(r, StringComparer.OrdinalIgnoreCase))
            .Select(r => Roles.All.First(x => x.Equals(r, StringComparison.OrdinalIgnoreCase)))
            .Distinct()
            .ToList();

        if (requested.Count == 0)
        {
            return Results.BadRequest(new { message = "At least one valid role is required." });
        }

        if (id == currentUserId && !requested.Contains(Roles.Admin))
        {
            return Results.BadRequest(new { message = "You cannot remove your own Admin role." });
        }

        var current = await userManager.GetRolesAsync(user);
        var toRemove = current.Except(requested).ToList();
        var toAdd = requested.Except(current).ToList();

        if (toRemove.Count > 0) await userManager.RemoveFromRolesAsync(user, toRemove);
        if (toAdd.Count > 0) await userManager.AddToRolesAsync(user, toAdd);

        var updated = await userManager.GetRolesAsync(user);
        return Results.Ok(new { user.Id, Roles = updated });
    }

    private static async Task<IResult> DeleteUserAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        UserManager<AppUser> userManager,
        IMediaStorageService storage,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        var currentUserId = http.User.GetUserId() ?? 0;
        if (id == currentUserId)
        {
            return Results.BadRequest(new { message = "You cannot delete your own account." });
        }

        var user = await userManager.FindByIdAsync(id.ToString());
        if (user == null) return Results.NotFound(new { message = "User not found." });

        var (succeeded, error) = await UserDeletionHelper.DeleteUserWithDataAsync(
            user, db, userManager, storage, env, ct);
        if (!succeeded)
        {
            return Results.Problem(error ?? "Failed to delete user.");
        }

        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> CreateCategoryAsync(SaveCategoryRequest req, AppDbContext db, CancellationToken ct)
    {
        var name = req.Name?.Trim() ?? string.Empty;
        if (name.Length is < 2 or > 60)
        {
            return Results.BadRequest(new { message = "Category name must be between 2 and 60 characters." });
        }

        if (await db.Categories.AnyAsync(c => c.Name == name, ct))
        {
            return Results.Conflict(new { message = "Category already exists." });
        }

        var cat = new Category { Name = name };
        db.Categories.Add(cat);
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/categories/{cat.Id}", new { cat.Id, cat.Name });
    }

    private static async Task<IResult> UpdateCategoryAsync(int id, SaveCategoryRequest req, AppDbContext db, CancellationToken ct)
    {
        var name = req.Name?.Trim() ?? string.Empty;
        if (name.Length is < 2 or > 60)
        {
            return Results.BadRequest(new { message = "Category name must be between 2 and 60 characters." });
        }

        var cat = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (cat == null) return Results.NotFound(new { message = "Category not found." });

        if (await db.Categories.AnyAsync(c => c.Id != id && c.Name == name, ct))
        {
            return Results.Conflict(new { message = "Category already exists." });
        }

        cat.Name = name;
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { cat.Id, cat.Name });
    }

    private static async Task<IResult> DeleteCategoryAsync(int id, AppDbContext db, CancellationToken ct)
    {
        var cat = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (cat == null) return Results.NotFound(new { message = "Category not found." });

        if (await db.Videos.AnyAsync(v => v.CategoryId == id, ct))
        {
            return Results.BadRequest(new { message = "Cannot delete a category that has videos." });
        }

        db.Categories.Remove(cat);
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { success = true });
    }
}
