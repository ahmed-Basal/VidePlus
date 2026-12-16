using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Auth;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Storage;

namespace VidPulse.Api.Features.Auth;

public sealed record RegisterRequest(string Name, string UserName, string Email, string Password);
public sealed record LoginRequest(string Identifier, string Password);
public sealed record RefreshRequest(string? RefreshToken);
public sealed record LogoutRequest(string? RefreshToken);
public sealed record VerifyEmailRequest(int UserId, string Token);
public sealed record ForgotPasswordRequest(string Email);
public sealed record ResetPasswordRequest(string Email, string Token, string NewPassword);
public sealed record UpdateProfileRequest(string Name, string UserName, string? Bio = null, string? AvatarUrl = null);
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword, string? CurrentRefreshToken = null);
public sealed record DeleteAccountRequest(string Password);
public sealed record SessionDto(int Id, string DeviceInfo, string? IpAddress, DateTime CreatedAtUtc, DateTime ExpiresAtUtc, bool IsCurrent);
public sealed record UserDto(
    int Id,
    string Name,
    string UserName,
    string Email,
    IList<string> Roles,
    int? ChannelId,
    string? ChannelName,
    bool EmailConfirmed = true,
    string? AvatarUrl = null,
    string? Bio = null,
    string? ChannelHandle = null);
public sealed record AuthResponse(string AccessToken, string RefreshToken, int ExpiresInSeconds, UserDto User);

public sealed class AuthEndpoints : IEndpoint
{
    public const string AccessCookieName = "vidpulse_access";
    public const string RefreshCookieName = "vidpulse_refresh";

    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth").WithTags("Auth");

        group.MapPost("/register", RegisterAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/login", LoginAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/refresh", RefreshAsync).AllowAnonymous().RequireRateLimiting("mutations");
        group.MapPost("/logout", LogoutAsync).AllowAnonymous().RequireRateLimiting("mutations");
        group.MapGet("/me", GetMeAsync).RequireAuthorization();
        group.MapPost("/verify-email", VerifyEmailAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/resend-verification", ResendVerificationAsync).RequireAuthorization().RequireRateLimiting("auth");
        group.MapPost("/forgot-password", ForgotPasswordAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/reset-password", ResetPasswordAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/change-password", ChangePasswordAsync).RequireAuthorization().RequireRateLimiting("auth");
        group.MapGet("/sessions", GetSessionsAsync).RequireAuthorization();
        group.MapDelete("/sessions/{id:int}", RevokeSessionAsync).RequireAuthorization().RequireRateLimiting("mutations");
        group.MapDelete("/sessions", RevokeOtherSessionsAsync).RequireAuthorization().RequireRateLimiting("mutations");

        var users = app.MapGroup("/api/users").WithTags("Users").RequireAuthorization();
        users.MapPut("/me", UpdateProfileAsync).RequireRateLimiting("mutations");
        users.MapDelete("/me", DeleteMyAccountAsync).RequireRateLimiting("auth");
    }

    private static async Task<IResult> RegisterAsync(
        RegisterRequest req,
        HttpContext http,
        UserManager<AppUser> userManager,
        AppDbContext db,
        IJwtTokenService jwt,
        IEmailService emailService,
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
            EmailConfirmed = false,
            CreateAt = DateTime.UtcNow
        };

        var created = await userManager.CreateAsync(user, req.Password);
        if (!created.Succeeded)
        {
            return Results.BadRequest(new { message = string.Join("; ", created.Errors.Select(e => e.Description)) });
        }

        await userManager.AddToRoleAsync(user, Roles.User);

        var baseSlug = InputValidation.SlugifyHandle(user.UserName ?? user.Name);
        var uniqueHandle = baseSlug;
        var suffix = 2;
        while (await db.Channels.AsNoTracking().AnyAsync(c => c.Handle != null && c.Handle.ToLower() == uniqueHandle, ct))
        {
            uniqueHandle = $"{baseSlug}-{suffix++}";
        }

        var channel = new Channel
        {
            Name = user.Name,
            Handle = uniqueHandle,
            About = $"Welcome to {user.Name}'s VidPulse channel!",
            AppUserId = user.Id,
            CreatedAt = DateTime.UtcNow
        };
        db.Channels.Add(channel);
        await db.SaveChangesAsync(ct);

        var rawVerifyToken = await userManager.GenerateEmailConfirmationTokenAsync(user);
        var encodedVerifyToken = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(rawVerifyToken));
        var frontendUrl = GetFrontendBaseUrl(config, http);
        var verifyLink = $"{frontendUrl}/verify-email?userId={user.Id}&token={Uri.EscapeDataString(encodedVerifyToken)}";

        _ = await emailService.SendWelcomeAndVerificationAsync(user.Email!, user.Name, verifyLink, ct);

        var roles = await userManager.GetRolesAsync(user);
        var auth = await IssueTokensAsync(http, user, roles, channel, db, jwt, config, ct);
        return Results.Ok(auth);
    }

    private static async Task<IResult> LoginAsync(
        LoginRequest req,
        HttpContext http,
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
        var user = id.Contains('@')
            ? await userManager.FindByEmailAsync(id) ?? await userManager.FindByNameAsync(id)
            : await userManager.FindByNameAsync(id) ?? await userManager.FindByEmailAsync(id);
        if (user == null)
        {
            return Results.Unauthorized();
        }

        if (await userManager.IsLockedOutAsync(user))
        {
            return Results.Json(
                new { message = "Account temporarily locked due to too many failed sign-in attempts. Please try again later." },
                statusCode: StatusCodes.Status423Locked);
        }

        if (!await userManager.CheckPasswordAsync(user, req.Password))
        {
            await userManager.AccessFailedAsync(user);
            return Results.Unauthorized();
        }

        if (user.AccessFailedCount > 0)
        {
            await userManager.ResetAccessFailedCountAsync(user);
        }

        var roles = await userManager.GetRolesAsync(user);
        var channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.AppUserId == user.Id, ct);
        return Results.Ok(await IssueTokensAsync(http, user, roles, channel, db, jwt, config, ct));
    }

    private static async Task<IResult> RefreshAsync(
        RefreshRequest? req,
        HttpContext http,
        UserManager<AppUser> userManager,
        AppDbContext db,
        IJwtTokenService jwt,
        IConfiguration config,
        CancellationToken ct)
    {
        var rawRefresh = !string.IsNullOrWhiteSpace(req?.RefreshToken)
            ? req!.RefreshToken
            : http.Request.Cookies[RefreshCookieName];

        if (string.IsNullOrWhiteSpace(rawRefresh))
        {
            ClearAuthCookies(http);
            return Results.Unauthorized();
        }

        var hash = jwt.HashToken(rawRefresh);
        var existing = await db.RefreshTokens.FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
        if (existing == null)
        {
            ClearAuthCookies(http);
            return Results.Unauthorized();
        }

        // Refresh token reuse detection: if a revoked token is replayed, revoke its entire family
        if (existing.RevokedAtUtc != null)
        {
            var now = DateTime.UtcNow;
            if (!string.IsNullOrWhiteSpace(existing.FamilyId))
            {
                await db.RefreshTokens
                    .Where(r => r.FamilyId == existing.FamilyId && r.RevokedAtUtc == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAtUtc, now), ct);
            }
            else
            {
                await db.RefreshTokens
                    .Where(r => r.UserId == existing.UserId && r.RevokedAtUtc == null)
                    .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAtUtc, now), ct);
            }

            ClearAuthCookies(http);
            return Results.Unauthorized();
        }

        if (existing.ExpiresAtUtc <= DateTime.UtcNow)
        {
            ClearAuthCookies(http);
            return Results.Unauthorized();
        }

        var user = await userManager.FindByIdAsync(existing.UserId.ToString());
        if (user == null || await userManager.IsLockedOutAsync(user))
        {
            ClearAuthCookies(http);
            return Results.Unauthorized();
        }

        var newRawRefresh = jwt.CreateRefreshToken();
        var newHash = jwt.HashToken(newRawRefresh);
        var refreshDays = config.GetValue("Jwt:RefreshTokenDays", 7);
        var familyId = string.IsNullOrWhiteSpace(existing.FamilyId)
            ? Guid.NewGuid().ToString("N")
            : existing.FamilyId;

        existing.FamilyId = familyId;
        existing.RevokedAtUtc = DateTime.UtcNow;
        existing.ReplacedByTokenHash = newHash;

        db.RefreshTokens.Add(new RefreshToken
        {
            UserId = user.Id,
            TokenHash = newHash,
            FamilyId = familyId,
            DeviceInfo = GetDeviceInfo(http),
            IpAddress = http.Connection.RemoteIpAddress?.ToString(),
            CreatedAtUtc = DateTime.UtcNow,
            ExpiresAtUtc = DateTime.UtcNow.AddDays(refreshDays)
        });
        await db.SaveChangesAsync(ct);

        var roles = await userManager.GetRolesAsync(user);
        var channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.AppUserId == user.Id, ct);
        var access = jwt.CreateAccessToken(user, roles);
        var mins = config.GetValue("Jwt:AccessTokenMinutes", 15);

        AppendAuthCookies(http, access, newRawRefresh, mins, refreshDays);

        return Results.Ok(new AuthResponse(
            access,
            newRawRefresh,
            mins * 60,
            ToUserDto(user, roles, channel)));
    }

    private static async Task<IResult> LogoutAsync(
        LogoutRequest? req,
        HttpContext http,
        AppDbContext db,
        IJwtTokenService jwt,
        CancellationToken ct)
    {
        var rawRefresh = !string.IsNullOrWhiteSpace(req?.RefreshToken)
            ? req!.RefreshToken
            : http.Request.Cookies[RefreshCookieName];

        if (!string.IsNullOrWhiteSpace(rawRefresh))
        {
            var hash = jwt.HashToken(rawRefresh);
            var existing = await db.RefreshTokens.FirstOrDefaultAsync(r => r.TokenHash == hash, ct);
            if (existing != null && existing.RevokedAtUtc == null)
            {
                existing.RevokedAtUtc = DateTime.UtcNow;
                await db.SaveChangesAsync(ct);
            }
        }

        ClearAuthCookies(http);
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

        return Results.Ok(ToUserDto(user, roles, channel));
    }

    private static async Task<IResult> VerifyEmailAsync(
        VerifyEmailRequest req,
        UserManager<AppUser> userManager)
    {
        if (req.UserId <= 0 || string.IsNullOrWhiteSpace(req.Token))
        {
            return Results.BadRequest(new { message = "Invalid verification link." });
        }

        var user = await userManager.FindByIdAsync(req.UserId.ToString());
        if (user == null)
        {
            return Results.BadRequest(new { message = "Invalid verification link." });
        }

        if (user.EmailConfirmed)
        {
            return Results.Ok(new { verified = true, message = "Your email is already verified." });
        }

        string decodedToken;
        try
        {
            decodedToken = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(req.Token.Trim()));
        }
        catch
        {
            return Results.BadRequest(new { message = "Malformed verification token." });
        }

        var result = await userManager.ConfirmEmailAsync(user, decodedToken);
        if (!result.Succeeded)
        {
            return Results.BadRequest(new
            {
                message = string.Join("; ", result.Errors.Select(e => e.Description))
            });
        }

        return Results.Ok(new { verified = true, message = "Email verified successfully!" });
    }

    private static async Task<IResult> ResendVerificationAsync(
        HttpContext http,
        UserManager<AppUser> userManager,
        IEmailService emailService,
        IConfiguration config,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var user = await userManager.FindByIdAsync(userId.Value.ToString());
        if (user == null || string.IsNullOrWhiteSpace(user.Email))
        {
            return Results.NotFound(new { message = "User not found." });
        }

        if (user.EmailConfirmed)
        {
            return Results.Ok(new { sent = false, mode = "AlreadyVerified", message = "Your email is already verified." });
        }

        var rawToken = await userManager.GenerateEmailConfirmationTokenAsync(user);
        var encodedToken = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(rawToken));
        var frontendUrl = GetFrontendBaseUrl(config, http);
        var verifyLink = $"{frontendUrl}/verify-email?userId={user.Id}&token={Uri.EscapeDataString(encodedToken)}";

        var sendResult = await emailService.SendWelcomeAndVerificationAsync(user.Email, user.Name, verifyLink, ct);
        return Results.Ok(new
        {
            sent = sendResult.Sent,
            mode = sendResult.Mode,
            message = sendResult.Sent
                ? "Verification email sent! Please check your inbox."
                : $"Verification request processed ({emailService.ActiveProvider} email delivery will activate once configured)."
        });
    }

    private static async Task<IResult> ForgotPasswordAsync(
        ForgotPasswordRequest req,
        HttpContext http,
        UserManager<AppUser> userManager,
        IEmailService emailService,
        IConfiguration config,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || !InputValidation.IsValidEmail(req.Email))
        {
            return Results.BadRequest(new { message = "Please enter a valid email address." });
        }

        var email = req.Email.Trim();
        var user = await userManager.FindByEmailAsync(email);
        if (user != null)
        {
            var rawToken = await userManager.GeneratePasswordResetTokenAsync(user);
            var encodedToken = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(rawToken));
            var frontendUrl = GetFrontendBaseUrl(config, http);
            var resetLink = $"{frontendUrl}/reset-password?email={Uri.EscapeDataString(email)}&token={Uri.EscapeDataString(encodedToken)}";

            _ = await emailService.SendPasswordResetAsync(email, user.Name, resetLink, ct);
        }

        return Results.Ok(new
        {
            message = "If an account exists with that email, a password reset link has been sent."
        });
    }

    private static async Task<IResult> ResetPasswordAsync(
        ResetPasswordRequest req,
        UserManager<AppUser> userManager,
        AppDbContext db,
        CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Token))
        {
            return Results.BadRequest(new { message = "Email and reset token are required." });
        }

        if (string.IsNullOrWhiteSpace(req.NewPassword) || req.NewPassword.Length < 6)
        {
            return Results.BadRequest(new { message = "New password must be at least 6 characters." });
        }

        var user = await userManager.FindByEmailAsync(req.Email.Trim());
        if (user == null)
        {
            return Results.BadRequest(new { message = "Invalid or expired reset link." });
        }

        string decodedToken;
        try
        {
            decodedToken = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(req.Token.Trim()));
        }
        catch
        {
            return Results.BadRequest(new { message = "Malformed reset token." });
        }

        var result = await userManager.ResetPasswordAsync(user, decodedToken, req.NewPassword);
        if (!result.Succeeded)
        {
            return Results.BadRequest(new
            {
                message = string.Join("; ", result.Errors.Select(e => e.Description))
            });
        }

        // Revoke existing refresh tokens after password reset
        await db.RefreshTokens
            .Where(r => r.UserId == user.Id && r.RevokedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAtUtc, DateTime.UtcNow), ct);

        return Results.Ok(new { success = true, message = "Password updated successfully. You can now sign in." });
    }

    private static async Task<IResult> UpdateProfileAsync(
        UpdateProfileRequest req,
        HttpContext http,
        UserManager<AppUser> userManager,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var name = req.Name?.Trim() ?? string.Empty;
        var userName = req.UserName?.Trim() ?? string.Empty;
        var bio = req.Bio?.Trim();

        if (name.Length is < 2 or > 80)
            return Results.BadRequest(new { message = "Name must be between 2 and 80 characters." });

        if (!InputValidation.IsValidUsername(userName))
            return Results.BadRequest(new { message = "Username must be 3-30 alphanumeric or underscore characters." });

        if (bio != null && bio.Length > 300)
            return Results.BadRequest(new { message = "Bio must be at most 300 characters." });

        if (!string.IsNullOrWhiteSpace(req.AvatarUrl) && !InputValidation.IsSafeMediaUrl(req.AvatarUrl))
            return Results.BadRequest(new { message = "Invalid avatar URL." });

        var user = await userManager.FindByIdAsync(userId.Value.ToString());
        if (user == null) return Results.Unauthorized();

        if (!string.Equals(user.UserName, userName, StringComparison.OrdinalIgnoreCase))
        {
            var taken = await userManager.FindByNameAsync(userName);
            if (taken != null && taken.Id != user.Id)
                return Results.Conflict(new { message = "Username is already taken." });
            var setNameRes = await userManager.SetUserNameAsync(user, userName);
            if (!setNameRes.Succeeded)
                return Results.BadRequest(new { message = string.Join("; ", setNameRes.Errors.Select(e => e.Description)) });
        }

        user.Name = name;
        if (req.Bio != null) user.Bio = string.IsNullOrWhiteSpace(bio) ? null : bio;
        if (req.AvatarUrl != null) user.AvatarUrl = string.IsNullOrWhiteSpace(req.AvatarUrl) ? null : req.AvatarUrl.Trim();

        var updateRes = await userManager.UpdateAsync(user);
        if (!updateRes.Succeeded)
            return Results.BadRequest(new { message = string.Join("; ", updateRes.Errors.Select(e => e.Description)) });

        var roles = await userManager.GetRolesAsync(user);
        var channel = await db.Channels.AsNoTracking().FirstOrDefaultAsync(c => c.AppUserId == user.Id, ct);
        return Results.Ok(ToUserDto(user, roles, channel));
    }

    private static async Task<IResult> ChangePasswordAsync(
        ChangePasswordRequest req,
        HttpContext http,
        UserManager<AppUser> userManager,
        AppDbContext db,
        IJwtTokenService jwt,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (string.IsNullOrWhiteSpace(req.CurrentPassword) || string.IsNullOrWhiteSpace(req.NewPassword) || req.NewPassword.Length < 6)
            return Results.BadRequest(new { message = "Current password and a new password (min 6 characters) are required." });

        var user = await userManager.FindByIdAsync(userId.Value.ToString());
        if (user == null) return Results.Unauthorized();

        var result = await userManager.ChangePasswordAsync(user, req.CurrentPassword, req.NewPassword);
        if (!result.Succeeded)
            return Results.BadRequest(new { message = string.Join("; ", result.Errors.Select(e => e.Description)) });

        // Revoke all OTHER active refresh sessions (keep current session active if presented)
        var currentRaw = !string.IsNullOrWhiteSpace(req.CurrentRefreshToken)
            ? req.CurrentRefreshToken
            : http.Request.Cookies[RefreshCookieName];
        var currentHash = !string.IsNullOrWhiteSpace(currentRaw) ? jwt.HashToken(currentRaw) : null;

        var now = DateTime.UtcNow;
        var tokensToRevoke = db.RefreshTokens.Where(r => r.UserId == user.Id && r.RevokedAtUtc == null);
        if (currentHash != null)
        {
            tokensToRevoke = tokensToRevoke.Where(r => r.TokenHash != currentHash);
        }
        await tokensToRevoke.ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAtUtc, now), ct);

        return Results.Ok(new { success = true, message = "Password updated and other sessions signed out." });
    }

    private static async Task<IResult> GetSessionsAsync(
        HttpContext http,
        AppDbContext db,
        IJwtTokenService jwt,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var headerRefresh = http.Request.Headers["X-Refresh-Token"].FirstOrDefault();
        var raw = !string.IsNullOrWhiteSpace(headerRefresh)
            ? headerRefresh
            : http.Request.Cookies[RefreshCookieName];
        var currentHash = !string.IsNullOrWhiteSpace(raw) ? jwt.HashToken(raw) : null;

        var now = DateTime.UtcNow;
        var sessions = await db.RefreshTokens.AsNoTracking()
            .Where(r => r.UserId == userId.Value && r.RevokedAtUtc == null && r.ExpiresAtUtc > now)
            .OrderByDescending(r => r.CreatedAtUtc)
            .Select(r => new SessionDto(
                r.Id,
                string.IsNullOrWhiteSpace(r.DeviceInfo) ? "Unknown Device" : r.DeviceInfo,
                r.IpAddress,
                r.CreatedAtUtc,
                r.ExpiresAtUtc,
                currentHash != null && r.TokenHash == currentHash))
            .ToListAsync(ct);

        return Results.Ok(sessions);
    }

    private static async Task<IResult> RevokeSessionAsync(
        int id,
        HttpContext http,
        AppDbContext db,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var updated = await db.RefreshTokens
            .Where(r => r.Id == id && r.UserId == userId.Value && r.RevokedAtUtc == null)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAtUtc, DateTime.UtcNow), ct);

        return updated == 0 ? Results.NotFound(new { message = "Session not found." }) : Results.Ok(new { success = true });
    }

    private static async Task<IResult> RevokeOtherSessionsAsync(
        HttpContext http,
        AppDbContext db,
        IJwtTokenService jwt,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var headerRefresh = http.Request.Headers["X-Refresh-Token"].FirstOrDefault();
        var raw = !string.IsNullOrWhiteSpace(headerRefresh)
            ? headerRefresh
            : http.Request.Cookies[RefreshCookieName];
        var currentHash = !string.IsNullOrWhiteSpace(raw) ? jwt.HashToken(raw) : null;

        var query = db.RefreshTokens.Where(r => r.UserId == userId.Value && r.RevokedAtUtc == null);
        if (currentHash != null)
        {
            query = query.Where(r => r.TokenHash != currentHash);
        }

        var revokedCount = await query.ExecuteUpdateAsync(s => s.SetProperty(r => r.RevokedAtUtc, DateTime.UtcNow), ct);
        return Results.Ok(new { success = true, revokedCount });
    }

    private static async Task<IResult> DeleteMyAccountAsync(
        [FromBody] DeleteAccountRequest req,
        HttpContext http,
        UserManager<AppUser> userManager,
        AppDbContext db,
        IMediaStorageService storage,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        if (string.IsNullOrWhiteSpace(req.Password))
            return Results.BadRequest(new { message = "Password confirmation is required to delete your account." });

        var user = await userManager.FindByIdAsync(userId.Value.ToString());
        if (user == null) return Results.Unauthorized();

        if (!await userManager.CheckPasswordAsync(user, req.Password))
            return Results.BadRequest(new { message = "Incorrect password." });

        var (succeeded, error) = await UserDeletionHelper.DeleteUserWithDataAsync(user, db, userManager, storage, env, ct);
        if (!succeeded)
            return Results.Problem(error ?? "Could not delete account.");

        ClearAuthCookies(http);
        return Results.Ok(new { success = true });
    }

    private static string GetDeviceInfo(HttpContext http)
    {
        var ua = http.Request.Headers.UserAgent.FirstOrDefault()?.Trim();
        if (string.IsNullOrWhiteSpace(ua)) return "Unknown Device";
        return ua.Length > 200 ? ua[..200] : ua;
    }

    private static async Task<AuthResponse> IssueTokensAsync(
        HttpContext http,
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
            FamilyId = Guid.NewGuid().ToString("N"),
            DeviceInfo = GetDeviceInfo(http),
            IpAddress = http.Connection.RemoteIpAddress?.ToString(),
            CreatedAtUtc = DateTime.UtcNow,
            ExpiresAtUtc = DateTime.UtcNow.AddDays(days)
        });
        await db.SaveChangesAsync(ct);

        AppendAuthCookies(http, access, refresh, mins, days);

        return new AuthResponse(
            access,
            refresh,
            mins * 60,
            ToUserDto(user, roles, channel));
    }

    private static UserDto ToUserDto(AppUser user, IList<string> roles, Channel? channel) =>
        new(
            user.Id,
            user.Name,
            user.UserName ?? string.Empty,
            user.Email ?? string.Empty,
            roles,
            channel?.Id,
            channel?.Name,
            user.EmailConfirmed,
            user.AvatarUrl,
            user.Bio,
            channel?.Handle);

    private static void AppendAuthCookies(HttpContext http, string accessToken, string refreshToken, int accessMins, int refreshDays)
    {
        var isHttps = http.Request.IsHttps;
        var sameSite = isHttps ? SameSiteMode.None : SameSiteMode.Lax;

        http.Response.Cookies.Append(AccessCookieName, accessToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = isHttps,
            SameSite = sameSite,
            Path = "/",
            MaxAge = TimeSpan.FromMinutes(Math.Max(1, accessMins))
        });

        http.Response.Cookies.Append(RefreshCookieName, refreshToken, new CookieOptions
        {
            HttpOnly = true,
            Secure = isHttps,
            SameSite = sameSite,
            Path = "/",
            MaxAge = TimeSpan.FromDays(Math.Max(1, refreshDays))
        });
    }

    private static void ClearAuthCookies(HttpContext http)
    {
        var isHttps = http.Request.IsHttps;
        var sameSite = isHttps ? SameSiteMode.None : SameSiteMode.Lax;
        var opts = new CookieOptions
        {
            HttpOnly = true,
            Secure = isHttps,
            SameSite = sameSite,
            Path = "/"
        };

        http.Response.Cookies.Delete(AccessCookieName, opts);
        http.Response.Cookies.Delete(RefreshCookieName, opts);
    }

    private static string GetFrontendBaseUrl(IConfiguration config, HttpContext http)
    {
        var configured = config["Frontend:BaseUrl"];
        if (!string.IsNullOrWhiteSpace(configured))
        {
            return configured.TrimEnd('/');
        }

        var origin = http.Request.Headers.Origin.FirstOrDefault()?.TrimEnd('/');
        if (!string.IsNullOrWhiteSpace(origin))
        {
            var allowed = config.GetSection("Cors:AllowedOrigins").Get<string[]>()
                ?? ["http://localhost:3000", "https://vidpulse-web-ahmed.azurewebsites.net", "https://ahmed-basal.github.io"];
            if (allowed.Any(a => string.Equals(a.TrimEnd('/'), origin, StringComparison.OrdinalIgnoreCase)))
            {
                return origin;
            }
        }

        return "http://localhost:3000";
    }
}
