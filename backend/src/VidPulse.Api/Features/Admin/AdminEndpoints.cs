using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;

namespace VidPulse.Api.Features.Admin;

public sealed record UpdateUserRolesRequest(string[] Roles);
public sealed record SaveCategoryRequest(string Name);
public sealed record TestEmailRequest(string ToEmail);

public sealed class AdminEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/categories", GetCategoriesAsync).AllowAnonymous().WithTags("Categories");

        var admin = app.MapGroup("/api/admin")
            .RequireAuthorization(policy => policy.RequireRole(Roles.Admin))
            .WithTags("Admin");

        admin.MapGet("/users", GetUsersAsync);
        admin.MapPut("/users/{id:int}/roles", UpdateUserRolesAsync);
        admin.MapDelete("/users/{id:int}", DeleteUserAsync);

        admin.MapPost("/categories", CreateCategoryAsync);
        admin.MapPut("/categories/{id:int}", UpdateCategoryAsync);
        admin.MapDelete("/categories/{id:int}", DeleteCategoryAsync);
        admin.MapPost("/email/test", SendTestEmailAsync);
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
        UserManager<AppUser> userManager,
        string? search,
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

        var users = await query.OrderByDescending(u => u.CreateAt).ToListAsync(ct);
        var channels = await db.Channels.AsNoTracking().ToListAsync(ct);
        var videoCounts = await db.Videos.AsNoTracking()
            .GroupBy(v => v.ChannelId)
            .Select(g => new { ChannelId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.ChannelId, x => x.Count, ct);

        var result = new List<object>(users.Count);
        foreach (var u in users)
        {
            var roles = await userManager.GetRolesAsync(u);
            var ch = channels.FirstOrDefault(c => c.AppUserId == u.Id);
            var vCount = ch != null && videoCounts.TryGetValue(ch.Id, out var cnt) ? cnt : 0;

            result.Add(new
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
            });
        }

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
        CancellationToken ct)
    {
        var currentUserId = http.User.GetUserId() ?? 0;
        if (id == currentUserId)
        {
            return Results.BadRequest(new { message = "You cannot delete your own account." });
        }

        var user = await userManager.FindByIdAsync(id.ToString());
        if (user == null) return Results.NotFound(new { message = "User not found." });

        var channel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == id, ct);
        if (channel != null)
        {
            var videoIds = await db.Videos.Where(v => v.ChannelId == channel.Id).Select(v => v.Id).ToListAsync(ct);
            if (videoIds.Count > 0)
            {
                await db.Comments.Where(c => videoIds.Contains(c.VideoId)).ExecuteDeleteAsync(ct);
                await db.LikesDislikes.Where(l => videoIds.Contains(l.VideoId)).ExecuteDeleteAsync(ct);
                await db.Videos.Where(v => v.ChannelId == channel.Id).ExecuteDeleteAsync(ct);
            }
            await db.Subscriptions.Where(s => s.ChannalId == channel.Id).ExecuteDeleteAsync(ct);
            db.Channels.Remove(channel);
        }

        await db.Subscriptions.Where(s => s.AppUserId == id).ExecuteDeleteAsync(ct);
        await db.Comments.Where(c => c.AppUserId == id).ExecuteDeleteAsync(ct);
        await db.LikesDislikes.Where(l => l.AppUserId == id).ExecuteDeleteAsync(ct);
        await db.Notifications.Where(n => n.RecipientUserId == id || n.ActorUserId == id).ExecuteDeleteAsync(ct);
        await db.RefreshTokens.Where(r => r.UserId == id).ExecuteDeleteAsync(ct);
        await db.SaveChangesAsync(ct);

        await userManager.DeleteAsync(user);
        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> CreateCategoryAsync(SaveCategoryRequest req, AppDbContext db, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Name))
        {
            return Results.BadRequest(new { message = "Category name is required." });
        }

        var name = req.Name.Trim();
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
        if (string.IsNullOrWhiteSpace(req.Name))
        {
            return Results.BadRequest(new { message = "Category name is required." });
        }

        var cat = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct);
        if (cat == null) return Results.NotFound(new { message = "Category not found." });

        cat.Name = req.Name.Trim();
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
