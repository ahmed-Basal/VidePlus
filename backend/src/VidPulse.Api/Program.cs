using System.Net;
using System.Text;
using System.Threading.RateLimiting;
using Azure.Identity;
using Azure.Monitor.OpenTelemetry.AspNetCore;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Auth;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Notifications;
using VidPulse.Api.Infrastructure.Storage;
using VidPulse.Api.Infrastructure.Streaming;

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = WebApplication.CreateBuilder(args);

var railwayPort = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(railwayPort))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{railwayPort}");
}

var keyVaultUri = builder.Configuration["KeyVaultUri"];
if (!string.IsNullOrWhiteSpace(keyVaultUri))
{
    builder.Configuration.AddAzureKeyVault(new Uri(keyVaultUri), new DefaultAzureCredential());
}

if (!string.IsNullOrWhiteSpace(builder.Configuration["APPLICATIONINSIGHTS_CONNECTION_STRING"]))
{
    builder.Services.AddOpenTelemetry().UseAzureMonitor();
}

builder.Services.AddProblemDetails();

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
    // Trust only loopback and RFC1918/link-local reverse proxies (e.g. Azure App Service frontend load balancer),
    // preventing arbitrary internet clients from spoofing X-Forwarded-For to bypass rate limits.
    options.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("10.0.0.0"), 8));
    options.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("100.64.0.0"), 10));
    options.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("172.16.0.0"), 12));
    options.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("192.168.0.0"), 16));
    options.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("169.254.0.0"), 16));
    options.KnownIPNetworks.Add(new System.Net.IPNetwork(IPAddress.Parse("fc00::"), 7));
});

var rawDatabaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
var rawConnectionString = !string.IsNullOrWhiteSpace(rawDatabaseUrl)
    ? rawDatabaseUrl
    : builder.Configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("DATABASE_URL or ConnectionStrings:DefaultConnection is required.");

var usePostgres = rawConnectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
    || rawConnectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)
    || rawConnectionString.Contains("Host=", StringComparison.OrdinalIgnoreCase);

if (usePostgres)
{
    var npgsqlConnectionString = BuildPostgresConnectionString(rawConnectionString);
    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseNpgsql(npgsqlConnectionString, npgsql =>
            npgsql.EnableRetryOnFailure(maxRetryCount: 5, maxRetryDelay: TimeSpan.FromSeconds(10), errorCodesToAdd: null)));
}
else
{
    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseSqlServer(rawConnectionString, sql =>
            sql.EnableRetryOnFailure(maxRetryCount: 5, maxRetryDelay: TimeSpan.FromSeconds(15), errorNumbersToAdd: null)));
}

builder.Services.AddIdentityCore<AppUser>(options =>
{
    options.Password.RequiredLength = 6;
    options.Password.RequireDigit = false;
    options.Password.RequireLowercase = false;
    options.Password.RequireUppercase = false;
    options.Password.RequireNonAlphanumeric = false;
    options.Lockout.AllowedForNewUsers = true;
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);
})
.AddRoles<AppRole>()
.AddEntityFrameworkStores<AppDbContext>()
.AddDefaultTokenProviders();

var jwtSection = builder.Configuration.GetSection("Jwt");
var jwtSecret = jwtSection["Secret"] ?? throw new InvalidOperationException("Jwt:Secret is required.");
if (!builder.Environment.IsDevelopment() &&
    !builder.Configuration.GetValue("Security:AllowWeakJwtSecret", false) &&
    (jwtSecret.Length < 32 || jwtSecret.Contains("Change-In-Azure-KeyVault", StringComparison.OrdinalIgnoreCase)))
{
    throw new InvalidOperationException(
        "A strong production Jwt:Secret (minimum 32 characters, not the default dev placeholder) must be configured via Key Vault or environment variables.");
}
var jwtIssuer = jwtSection["Issuer"] ?? "VidPulse.Api";
var jwtAudience = jwtSection["Audience"] ?? "VidPulse.Web";

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSecret)),
            ClockSkew = TimeSpan.FromSeconds(30)
        };
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var hasBearerHeader = context.Request.Headers.Authorization.ToString()
                    .StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase);
                if (!hasBearerHeader &&
                    string.IsNullOrEmpty(context.Token) &&
                    context.Request.Cookies.TryGetValue("vidpulse_access", out var cookieToken) &&
                    !string.IsNullOrWhiteSpace(cookieToken))
                {
                    context.Token = cookieToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

var allowedOriginsList = new HashSet<string>(
    builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
        ?? ["http://localhost:3000", "https://vidpulse-web-ahmed.azurewebsites.net"],
    StringComparer.OrdinalIgnoreCase);

var extraCorsCsv = builder.Configuration["Cors:ExtraOrigins"];
if (!string.IsNullOrWhiteSpace(extraCorsCsv))
{
    foreach (var origin in extraCorsCsv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
    {
        allowedOriginsList.Add(origin.TrimEnd('/'));
    }
}

var configuredFrontendUrl = builder.Configuration["Frontend:BaseUrl"];
if (!string.IsNullOrWhiteSpace(configuredFrontendUrl))
{
    allowedOriginsList.Add(configuredFrontendUrl.TrimEnd('/'));
}
allowedOriginsList.Add("https://ahmed-basal.github.io");

var allowedOrigins = allowedOriginsList.ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials());
});

builder.Services.Configure<AzureBlobSettings>(builder.Configuration.GetSection("AzureBlobSettings"));
builder.Services.Configure<CloudinarySettings>(builder.Configuration.GetSection("CloudinarySettings"));
builder.Services.Configure<BrevoSettings>(builder.Configuration.GetSection("Brevo"));
builder.Services.Configure<GmailSmtpSettings>(builder.Configuration.GetSection("GmailSmtp"));
builder.Services.AddHttpClient(BrevoEmailService.HttpClientName, client =>
{
    client.Timeout = TimeSpan.FromSeconds(15);
});
builder.Services.AddScoped<IEmailService, BrevoEmailService>();
builder.Services.AddSingleton<BackgroundEmailService>();
builder.Services.AddSingleton<IBackgroundEmailQueue>(sp => sp.GetRequiredService<BackgroundEmailService>());
builder.Services.AddHostedService(sp => sp.GetRequiredService<BackgroundEmailService>());
builder.Services.AddSingleton<IJwtTokenService, JwtTokenService>();
builder.Services.AddHostedService<RefreshTokenCleanupService>();
builder.Services.AddSingleton<SseNotificationBroker>();
builder.Services.AddSingleton<IPlaybackTokenService, PlaybackTokenService>();
builder.Services.AddSingleton<IMediaStorageService, MediaStorageService>();
builder.Services.AddSingleton<HlsTranscodingService>();
builder.Services.AddSingleton<IHlsTranscodeQueue>(sp => sp.GetRequiredService<HlsTranscodingService>());
builder.Services.AddHostedService(sp => sp.GetRequiredService<HlsTranscodingService>());

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, ct) =>
    {
        var retryAfter = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var ts)
            ? Math.Max(1, (int)Math.Ceiling(ts.TotalSeconds))
            : 60;
        context.HttpContext.Response.Headers.RetryAfter = retryAfter.ToString();
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(new
        {
            message = "Too many requests. Please try again later.",
            retryAfterSeconds = retryAfter
        }, ct);
    };

    static string GetClientIp(HttpContext ctx) =>
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    options.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        GetClientIp(ctx),
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        }));

    options.AddPolicy("upload", ctx => RateLimitPartition.GetFixedWindowLimiter(
        GetClientIp(ctx),
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(5),
            QueueLimit = 0
        }));

    options.AddPolicy("mutations", ctx => RateLimitPartition.GetSlidingWindowLimiter(
        GetClientIp(ctx),
        _ => new SlidingWindowRateLimiterOptions
        {
            PermitLimit = 60,
            Window = TimeSpan.FromMinutes(1),
            SegmentsPerWindow = 4,
            QueueLimit = 0
        }));

    options.AddPolicy("notifications", ctx => RateLimitPartition.GetFixedWindowLimiter(
        GetClientIp(ctx),
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 30,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0
        }));
});

builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 104_857_600; // 100 MB
});
builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 104_857_600;
});

var app = builder.Build();

var webRootPath = app.Environment.WebRootPath;
if (string.IsNullOrWhiteSpace(webRootPath))
{
    webRootPath = Path.Combine(app.Environment.ContentRootPath, "wwwroot");
}
Directory.CreateDirectory(webRootPath);
app.Environment.WebRootPath = webRootPath;

app.UseForwardedHeaders();
app.UseExceptionHandler();
if (string.IsNullOrWhiteSpace(railwayPort))
{
    app.UseHttpsRedirection();
}
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(webRootPath)
});
app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", async (AppDbContext db, IEmailService emailService, IConfiguration config, CancellationToken ct) =>
{
    bool dbConnected;
    try
    {
        dbConnected = await db.Database.CanConnectAsync(ct);
    }
    catch
    {
        dbConnected = false;
    }

    var payload = new
    {
        status = dbConnected ? "Healthy" : "Unhealthy",
        database = dbConnected ? "Connected" : "Unreachable",
        databaseProvider = db.Database.IsNpgsql() ? "PostgreSQL" : db.Database.IsSqlServer() ? "SqlServer" : "SQLite",
        app = "VidPulse.Api",
        architecture = "Feature-First Vertical Slice (.NET 10 Minimal APIs)",
        cloud = !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("RAILWAY_ENVIRONMENT")) ? "Railway" : "Azure",
        sseEnabled = true,
        emailProvider = emailService.ActiveProvider,
        emailConfigured = emailService.IsConfigured,
        blobConfigured = !string.IsNullOrWhiteSpace(config["AzureBlobSettings:ServiceUri"]) ||
                         !string.IsNullOrWhiteSpace(config["AzureBlobSettings:ConnectionString"]),
        privateBlobContainer = config["AzureBlobSettings:PrivateVideosContainer"] ?? "vidpulse-private-videos",
        saasWorkspacesEnabled = true,
        billingMode = !string.IsNullOrWhiteSpace(config["Stripe:SecretKey"])
            ? "Stripe"
            : config.GetValue("Billing:AllowSandboxCheckout", app.Environment.IsDevelopment())
                ? "SandboxSignedWebhook"
                : "Disabled"
    };

    return dbConnected
        ? Results.Ok(payload)
        : Results.Json(payload, statusCode: StatusCodes.Status503ServiceUnavailable);
});

app.MapFeatureEndpoints();

using (var scope = app.Services.CreateScope())
{
    var sp = scope.ServiceProvider;
    try
    {
        var db = sp.GetRequiredService<AppDbContext>();
        var userManager = sp.GetRequiredService<UserManager<AppUser>>();
        var roleManager = sp.GetRequiredService<RoleManager<AppRole>>();
        var seedDemoAccounts = builder.Configuration.GetValue("Security:SeedDemoAccounts", true);
        await DatabaseInitializer.InitializeAsync(db, userManager, roleManager, seedDemoAccounts);
    }
    catch (Exception ex)
    {
        var logger = sp.GetRequiredService<ILogger<Program>>();
        logger.LogCritical(ex, "Database initialization failed.");
        if (!builder.Environment.IsDevelopment() &&
            !builder.Configuration.GetValue("Database:IgnoreInitFailure", false))
        {
            throw;
        }
    }
}

app.Run();

static string BuildPostgresConnectionString(string raw)
{
    if (!raw.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
        !raw.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        return raw;
    }

    var uri = new Uri(raw);
    var userInfo = uri.UserInfo.Split(':', 2);
    var csb = new NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.Port > 0 ? uri.Port : 5432,
        Username = Uri.UnescapeDataString(userInfo[0]),
        Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
        Database = uri.AbsolutePath.TrimStart('/'),
        Pooling = true,
        SslMode = SslMode.Prefer
    };

    return csb.ConnectionString;
}

public partial class Program { }
