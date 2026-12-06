using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Auth;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;

namespace VidPulse.Api.Features.Auth;

public sealed record RegisterRequest(string Name, string UserName, string Email, string Password);
public sealed record LoginRequest(string Identifier, string Password);
public sealed record RefreshRequest(string? RefreshToken);
public sealed record LogoutRequest(string? RefreshToken);
public sealed record VerifyEmailRequest(int UserId, string Token);
public sealed record ForgotPasswordRequest(string Email);
public sealed record ResetPasswordRequest(string Email, string Token, string NewPassword);
public sealed record UserDto(
    int Id,
    string Name,
    string UserName,
    string Email,
    IList<string> Roles,
    int? ChannelId,
    string? ChannelName,
    bool EmailConfirmed = true);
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
        group.MapPost("/refresh", RefreshAsync).AllowAnonymous();
        group.MapPost("/logout", LogoutAsync).AllowAnonymous();
        group.MapGet("/me", GetMeAsync).RequireAuthorization();
        group.MapPost("/verify-email", VerifyEmailAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/resend-verification", ResendVerificationAsync).RequireAuthorization().RequireRateLimiting("auth");
        group.MapPost("/forgot-password", ForgotPasswordAsync).AllowAnonymous().RequireRateLimiting("auth");
        group.MapPost("/reset-password", ResetPasswordAsync).AllowAnonymous().RequireRateLimiting("auth");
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

        var channel = new Channel
        {
            Name = user.Name,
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
        var user = await userManager.FindByEmailAsync(id) ?? await userManager.FindByNameAsync(id);
        if (user == null || !await userManager.CheckPasswordAsync(user, req.Password))
        {
            return Results.Unauthorized();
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
        if (existing == null || existing.RevokedAtUtc != null || existing.ExpiresAtUtc <= DateTime.UtcNow)
        {
            ClearAuthCookies(http);
            return Results.Unauthorized();
        }

        var user = await userManager.FindByIdAsync(existing.UserId.ToString());
        if (user == null)
        {
            ClearAuthCookies(http);
            return Results.Unauthorized();
        }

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
                : "Verification request processed (Brevo email delivery will activate once configured)."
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
            user.EmailConfirmed);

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

        var origin = http.Request.Headers.Origin.FirstOrDefault();
        if (!string.IsNullOrWhiteSpace(origin))
        {
            return origin.TrimEnd('/');
        }

        return "http://localhost:3000";
    }
}
