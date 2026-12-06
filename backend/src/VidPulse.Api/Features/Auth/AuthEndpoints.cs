using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Auth;
using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Features.Auth;

public sealed record RegisterRequest(string Name, string UserName, string Email, string Password);
public sealed record LoginRequest(string Identifier, string Password);
public sealed record RefreshRequest(string RefreshToken);
public sealed record LogoutRequest(string? RefreshToken);
public sealed record UserDto(int Id, string Name, string UserName, string Email, IList<string> Roles, int? ChannelId, string? ChannelName);
public sealed record AuthResponse(string AccessToken, string RefreshToken, int ExpiresInSeconds, UserDto User);

public sealed class AuthEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        group.MapPost("/register", RegisterAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/login", LoginAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/refresh", RefreshAsync).AllowAnonymous();
        group.MapPost("/logout", LogoutAsync).AllowAnonymous();
        group.MapGet("/me", GetMeAsync).RequireAuthorization();
    }

    private static async Task<IResult> RegisterAsync(
        RegisterRequest req,
        UserManager<AppUser> userManager,
        AppDbContext db,
        IJwtTokenService jwt,
        IConfiguration config,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Name) || req.Name.Trim().Length is < 2 or > 80)
        {
            return Results.BadRequest(new { message = "Name must be between 2 and 80 characters." });
        }

        if (!InputValidation.IsValidUsername(req.UserName))
        {
            return Results.BadRequest(new { message = "Username must be 3-30 alphanumeric or underscore characters." });
        }

        if (!InputValidation.IsValidEmail(req.Email))
        {
            return Results.BadRequest(new { message = "A valid email address is required." });
        }

        if (string.IsNullOrWhiteSpace(req.Password) || req.Password.Length < 6)
        {
            return Results.BadRequest(new { message = "Password must be at least 6 characters." });
        }

        if (await userManager.FindByEmailAsync(req.Email.Trim()) != null)
        {
            return Results.Conflict(new { message = "Email is already registered." });
        }

        if (await userManager.FindByNameAsync(req.UserName.Trim()) != null)
        {
            return Results.Conflict(new { message = "Username is already taken." });
        }

        var user = new AppUser
        {
            Name = req.Name.Trim(),
            UserName = req.UserName.Trim(),
            Email = req.Email.Trim(),
            EmailConfirmed = true,
            CreateAt = DateTime.UtcNow
        };

        var created = await userManager.CreateAsync(user, req.Password);
        if (!created.Succeeded)
        {
            return Results.BadRequest(new { message = string.Join("; ", created.Errors.Select(e => e.Description)) });
        }

        await userManager.AddToRoleAsync(user, Roles.User);

        var channel = new Channel
        {
            Name = user.Name,
            About = $"Welcome to {user.Name}'s VidPulse channel!",
            AppUserId = user.Id,
            CreatedAt = DateTime.UtcNow
        };
        db.Channels.Add(channel);
        await db.SaveChangesAsync(ct);

        var roles = await userManager.GetRolesAsync(user);
        return Results.Ok(await IssueTokensAsync(user, roles, channel, db, jwt, config, ct));
    }

    private static async Task<IResult> LoginAsync(
        LoginRequest req,
        UserManager<AppUser> userManager,
        AppDbContext db,
        IJwtTokenService jwt,
        IConfiguration config,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Identifier) || string.IsNullOrWhiteSpace(req.Password))
        {
            return Results.BadRequest(new { message = "Email/username and password are required." });
        }

        var id = req.Identifier.Trim();
        var user = await userManager.FindByEmailAsync(id) ?? await userManager.FindByNameAsync(id);
        if (user == null || !await userManager.CheckPasswordAsync(user, req.Password))
        {
            return Results.Unauthorized();
        }

        var roles = await userManager.GetRolesAsync(user);
        var channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.AppUserId == user.Id, ct);
        return Results.Ok(await IssueTokensAsync(user, roles, channel, db, jwt, config, ct));
    }

    private static async Task<IResult> RefreshAsync(
        RefreshRequest req,
        UserManager<AppUser> userManager,
        AppDbContext db,
        IJwtTokenService jwt,
        IConfiguration config,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.RefreshToken)) return Results.Unauthorized();

        var hash = jwt.HashToken(req.RefreshToken);
        var existing = await db.RefreshTokens.FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
        if (existing == null || existing.RevokedAtUtc != null || existing.ExpiresAtUtc <= DateTime.UtcNow)
        {
            return Results.Unauthorized();
        }

        var user = await userManager.FindByIdAsync(existing.UserId.ToString());
        if (user == null) return Results.Unauthorized();

        var newRawRefresh = jwt.CreateRefreshToken();
        var newHash = jwt.HashToken(newRawRefresh);
        var refreshDays = config.GetValue("Jwt:RefreshTokenDays", 7);

        existing.RevokedAtUtc = DateTime.UtcNow;
        existing.ReplacedByTokenHash = newHash;

        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = newHash,
            CreatedAtUtc = DateTime.UtcNow,
            ExpiresAtUtc = DateTime.UtcNow.AddDays(refreshDays)
        });
        await db.SaveChangesAsync(ct);

        var roles = await userManager.GetRolesAsync(user);
        var channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.AppUserId == user.Id, ct);
        var access = jwt.CreateAccessToken(user, roles);
        var mins = config.GetValue("Jwt:AccessTokenMinutes", 15);

        return Results.Ok(new AuthResponse(
            access,
            newRawRefresh,
            mins * 60,
            new UserDto(user.Id, user.Name, user.UserName ?? string.Empty, user.Email ?? string.Empty, roles, channel?.Id, channel?.Name)));
    }

    private static async Task<IResult> LogoutAsync(
        LogoutRequest req,
        AppDbContext db,
        IJwtTokenService jwt,
        CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(req.RefreshToken))
        {
            var hash = jwt.HashToken(req.RefreshToken);
            var existing = await db.RefreshTokens.FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
            if (existing != null && existing.RevokedAtUtc == null)
            {
                existing.RevokedAtUtc = DateTime.UtcNow;
                await db.SaveChangesAsync(ct);
            }
        }
        return Results.Ok(new { success = true });
    }

    private static async Task<IResult> GetMeAsync(
        HttpContext http,
        UserManager<AppUser> userManager,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var user = await userManager.FindByIdAsync(userId.Value.ToString());
        if (user == null) return Results.Unauthorized();

        var roles = await userManager.GetRolesAsync(user);
        var channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.AppUserId == user.Id, ct);

        return Results.Ok(new UserDto(user.Id, user.Name, user.UserName ?? string.Empty, user.Email ?? string.Empty, roles, channel?.Id, channel?.Name));
    }

    private static async Task<AuthResponse> IssueTokensAsync(
        AppUser user,
        IList<string> roles,
        Channel? channel,
        AppDbContext db,
        IJwtTokenService jwt,
        IConfiguration config,
        CancellationToken ct)
    {
        var access = jwt.CreateAccessToken(user, roles);
        var refresh = jwt.CreateRefreshToken();
        var mins = config.GetValue("Jwt:AccessTokenMinutes", 15);
        var days = config.GetValue("Jwt:RefreshTokenDays", 7);

        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = jwt.HashToken(refresh),
            CreatedAtUtc = DateTime.UtcNow,
            ExpiresAtUtc = DateTime.UtcNow.AddDays(days)
        });
        await db.SaveChangesAsync(ct);

        return new AuthResponse(
            access,
            refresh,
            mins * 60,
            new UserDto(user.Id, user.Name, user.UserName ?? string.Empty, user.Email ?? string.Empty, roles, channel?.Id, channel?.Name));
    }
}
