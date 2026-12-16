using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using VidPulse.Api.Infrastructure.Data;
using Xunit;

namespace VidPulse.Tests;

public sealed class VidPulseWebFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _connectionString =
        $"Data Source=vidpulse_test_{Guid.NewGuid():N};Mode=Memory;Cache=Shared";
    private SqliteConnection? _keepAliveConnection;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.ConfigureAppConfiguration((_, cfg) =>
        {
            cfg.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = _connectionString,
                ["KeyVaultUri"] = "",
                ["APPLICATIONINSIGHTS_CONNECTION_STRING"] = "",
                ["AzureBlobSettings:ServiceUri"] = "",
                ["AzureBlobSettings:ConnectionString"] = "",
                ["CloudinarySettings:CloudName"] = "",
                ["Brevo:ApiKey"] = "",
                ["GmailSmtp:AppPassword"] = "",
                ["Security:SeedDemoAccounts"] = "true",
                ["Frontend:BaseUrl"] = "http://localhost:3000"
            });
        });

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
            services.RemoveAll<AppDbContext>();

            _keepAliveConnection = new SqliteConnection(_connectionString);
            _keepAliveConnection.Open();

            services.AddDbContext<AppDbContext>(options =>
                options.UseSqlite(_connectionString));
        });
    }

    public Task InitializeAsync() => Task.CompletedTask;

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
        if (_keepAliveConnection != null)
        {
            await _keepAliveConnection.DisposeAsync();
        }
    }
}

public sealed class IntegrationTests
{
    private static async Task<(string AccessToken, string RefreshToken, int UserId)> LoginAsync(
        HttpClient client,
        string identifier,
        string password,
        string? forwardedIp = null)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { identifier, password })
        };
        if (!string.IsNullOrWhiteSpace(forwardedIp))
        {
            req.Headers.Add("X-Forwarded-For", forwardedIp);
        }

        var res = await client.SendAsync(req);
        res.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        var root = doc.RootElement;
        return (
            root.GetProperty("accessToken").GetString()!,
            root.GetProperty("refreshToken").GetString()!,
            root.GetProperty("user").GetProperty("id").GetInt32()
        );
    }

    private static HttpRequestMessage Authed(HttpMethod method, string url, string token, object? body = null)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body != null)
        {
            req.Content = JsonContent.Create(body);
        }
        return req;
    }

    [Fact]
    public async Task HealthEndpoint_ShouldReturnHealthyWithDatabaseConnected()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var res = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        Assert.Equal("Healthy", doc.RootElement.GetProperty("status").GetString());
        Assert.Equal("Connected", doc.RootElement.GetProperty("database").GetString());
    }

    [Fact]
    public async Task DeleteUser_ShouldCascadeWatchHistoryPlaylistsAndVideosWithoutFkErrors()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        // Register victim creator + viewer
        var victimReg = await client.PostAsJsonAsync("/api/auth/register", new
        {
            name = "Victim Creator",
            userName = "victim_creator",
            email = "victim@example.com",
            password = "password123"
        });
        victimReg.EnsureSuccessStatusCode();
        using var victimDoc = JsonDocument.Parse(await victimReg.Content.ReadAsStringAsync());
        var victimToken = victimDoc.RootElement.GetProperty("accessToken").GetString()!;
        var victimId = victimDoc.RootElement.GetProperty("user").GetProperty("id").GetInt32();

        // Victim creates a video, a playlist, and watches a seeded video
        var createVid = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", victimToken, new
        {
            title = "Victim Video Title",
            description = "Desc",
            categoryId = 1,
            videoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            thumbnailUrl = "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
        }));
        createVid.EnsureSuccessStatusCode();
        using var vidDoc = JsonDocument.Parse(await createVid.Content.ReadAsStringAsync());
        var victimVideoId = vidDoc.RootElement.GetProperty("id").GetInt32();

        (await client.SendAsync(Authed(HttpMethod.Post, $"/api/history/{victimVideoId}", victimToken, new { progressSeconds = 12.0, durationSeconds = 100.0 }))).EnsureSuccessStatusCode();
        (await client.SendAsync(Authed(HttpMethod.Post, $"/api/playlists/watch-later/{victimVideoId}", victimToken))).EnsureSuccessStatusCode();

        // Another user (johan) watches and saves victim's video into their Watch Later
        var (johanToken, _, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.10");
        (await client.SendAsync(Authed(HttpMethod.Post, $"/api/history/{victimVideoId}", johanToken, new { progressSeconds = 30.0, durationSeconds = 100.0 }))).EnsureSuccessStatusCode();
        (await client.SendAsync(Authed(HttpMethod.Post, $"/api/playlists/watch-later/{victimVideoId}", johanToken))).EnsureSuccessStatusCode();

        // Admin deletes victim user — must succeed cleanly with zero FK violations
        var (adminToken, _, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.11");
        var delRes = await client.SendAsync(Authed(HttpMethod.Delete, $"/api/admin/users/{victimId}", adminToken));
        Assert.Equal(HttpStatusCode.OK, delRes.StatusCode);

        // Verify victim video is gone
        var getVid = await client.GetAsync($"/api/videos/{victimVideoId}");
        Assert.Equal(HttpStatusCode.NotFound, getVid.StatusCode);
    }

    [Fact]
    public async Task RefreshTokenReuse_ShouldRevokeEntireTokenFamily()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (_, token1, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.20");

        // Legitimate rotation: token1 -> token2
        var r1 = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = token1 });
        Assert.Equal(HttpStatusCode.OK, r1.StatusCode);
        using var d1 = JsonDocument.Parse(await r1.Content.ReadAsStringAsync());
        var token2 = d1.RootElement.GetProperty("refreshToken").GetString()!;

        // Attacker replays revoked token1 -> must fail AND revoke token2's family
        var replay = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = token1 });
        Assert.Equal(HttpStatusCode.Unauthorized, replay.StatusCode);

        // Now token2 must also be rejected
        var r2 = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = token2 });
        Assert.Equal(HttpStatusCode.Unauthorized, r2.StatusCode);
    }

    [Fact]
    public async Task AccountLockout_ShouldReturn423AfterFiveFailedAttempts()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var reg = await client.PostAsJsonAsync("/api/auth/register", new
        {
            name = "Lockout User",
            userName = "lockout_user",
            email = "lockout@example.com",
            password = "CorrectPassword123"
        });
        reg.EnsureSuccessStatusCode();

        for (var i = 0; i < 5; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
            {
                Content = JsonContent.Create(new { identifier = "lockout@example.com", password = "WrongPassword" })
            };
            req.Headers.Add("X-Forwarded-For", $"198.51.100.{30 + i}");
            var attempt = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.Unauthorized, attempt.StatusCode);
        }

        using var lockedReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { identifier = "lockout@example.com", password = "CorrectPassword123" })
        };
        lockedReq.Headers.Add("X-Forwarded-For", "198.51.100.39");
        var lockedRes = await client.SendAsync(lockedReq);
        Assert.Equal(HttpStatusCode.Locked, lockedRes.StatusCode);
    }

    [Fact]
    public async Task StreamEndpoint_ShouldBlockUntrustedExternalRedirectHost()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

        var (johanToken, _, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.40");

        var createVid = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", johanToken, new
        {
            title = "External Redirect Test",
            description = "Testing open redirect defense",
            categoryId = 1,
            videoUrl = "https://evil.example.com/phishing.mp4",
            thumbnailUrl = "https://placehold.co/640x360"
        }));
        createVid.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await createVid.Content.ReadAsStringAsync());
        var vidId = doc.RootElement.GetProperty("id").GetInt32();

        var streamRes = await client.GetAsync($"/api/videos/{vidId}/stream");
        Assert.Equal(HttpStatusCode.BadRequest, streamRes.StatusCode);
    }

    [Fact]
    public async Task Validation_ShouldRejectInvalidCategoryDuplicateRenameAndOversizedInputs()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (adminToken, _, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.50");

        // Update video with nonexistent category -> 400 (not 500)
        var badUpdate = await client.SendAsync(Authed(HttpMethod.Put, "/api/videos/1", adminToken, new
        {
            title = "Valid Title Here",
            description = "Desc",
            categoryId = 99999,
            videoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            thumbnailUrl = "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg"
        }));
        Assert.Equal(HttpStatusCode.BadRequest, badUpdate.StatusCode);

        // Duplicate category rename -> 409 Conflict
        var dupCat = await client.SendAsync(Authed(HttpMethod.Put, "/api/admin/categories/1", adminToken, new
        {
            name = "Tech"
        }));
        Assert.True(dupCat.StatusCode is HttpStatusCode.Conflict or HttpStatusCode.OK);
        if (dupCat.StatusCode == HttpStatusCode.OK)
        {
            var dupCat2 = await client.SendAsync(Authed(HttpMethod.Put, "/api/admin/categories/2", adminToken, new
            {
                name = "Tech"
            }));
            Assert.Equal(HttpStatusCode.Conflict, dupCat2.StatusCode);
        }

        // Oversized comment (> 2000 chars) -> 400
        var bigComment = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos/1/comments", adminToken, new
        {
            content = new string('a', 2001)
        }));
        Assert.Equal(HttpStatusCode.BadRequest, bigComment.StatusCode);

        // Oversized channel name (> 100 chars) -> 400
        var bigChannel = await client.SendAsync(Authed(HttpMethod.Put, "/api/channels/me", adminToken, new
        {
            name = new string('x', 101),
            about = "ok"
        }));
        Assert.Equal(HttpStatusCode.BadRequest, bigChannel.StatusCode);

        // Admin users returns X-Total-Count and supports pagination
        var usersRes = await client.SendAsync(Authed(HttpMethod.Get, "/api/admin/users?page=1&pageSize=2", adminToken));
        Assert.Equal(HttpStatusCode.OK, usersRes.StatusCode);
        Assert.True(usersRes.Headers.Contains("X-Total-Count"));
        using var usersDoc = JsonDocument.Parse(await usersRes.Content.ReadAsStringAsync());
        Assert.Equal(2, usersDoc.RootElement.GetArrayLength());
    }

    [Fact]
    public async Task LocalUploadedThumbnail_ShouldBeServedViaStaticFiles_AndCleanedOnVideoDelete()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (johanToken, _, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.60");

        // Upload valid tiny PNG image (PNG magic bytes + padding)
        var pngBytes = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D };
        using var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(pngBytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(fileContent, "file", "test-thumb.png");

        using var uploadReq = new HttpRequestMessage(HttpMethod.Post, "/api/videos/upload?kind=image") { Content = form };
        uploadReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", johanToken);
        var uploadRes = await client.SendAsync(uploadReq);
        Assert.Equal(HttpStatusCode.OK, uploadRes.StatusCode);

        using var uploadDoc = JsonDocument.Parse(await uploadRes.Content.ReadAsStringAsync());
        var thumbUrl = uploadDoc.RootElement.GetProperty("url").GetString()!;
        Assert.StartsWith("/uploads/thumbnails/", thumbUrl);

        // Verify UseStaticFiles serves it with 200 OK
        var staticRes = await client.GetAsync(thumbUrl);
        Assert.Equal(HttpStatusCode.OK, staticRes.StatusCode);

        // Attach to a new video and delete the video -> file should be cleaned up
        var createVid = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", johanToken, new
        {
            title = "Static Cleanup Video",
            description = "Desc",
            categoryId = 1,
            videoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            thumbnailUrl = thumbUrl
        }));
        createVid.EnsureSuccessStatusCode();
        using var vidDoc = JsonDocument.Parse(await createVid.Content.ReadAsStringAsync());
        var vidId = vidDoc.RootElement.GetProperty("id").GetInt32();

        var delRes = await client.SendAsync(Authed(HttpMethod.Delete, $"/api/videos/{vidId}", johanToken));
        Assert.Equal(HttpStatusCode.OK, delRes.StatusCode);

        var afterDel = await client.GetAsync(thumbUrl);
        Assert.Equal(HttpStatusCode.NotFound, afterDel.StatusCode);
    }

    [Fact]
    public async Task PublicChannel_ShouldSupportLookupByIdAndHandle_BrandingAndSubscriptionsDirectory()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        // Seeded channel #1 should have backfilled handle and be fetchable by ID and @handle
        var chByIdRes = await client.GetAsync("/api/channels/1");
        Assert.Equal(HttpStatusCode.OK, chByIdRes.StatusCode);
        using var chByIdDoc = JsonDocument.Parse(await chByIdRes.Content.ReadAsStringAsync());
        var handle = chByIdDoc.RootElement.GetProperty("handle").GetString();
        Assert.False(string.IsNullOrWhiteSpace(handle));

        var chByHandleRes = await client.GetAsync($"/api/channels/@{handle}");
        Assert.Equal(HttpStatusCode.OK, chByHandleRes.StatusCode);
        using var chByHandleDoc = JsonDocument.Parse(await chByHandleRes.Content.ReadAsStringAsync());
        Assert.Equal(1, chByHandleDoc.RootElement.GetProperty("id").GetInt32());

        // Channel public videos endpoint works with sort
        var chVideosRes = await client.GetAsync("/api/channels/1/videos?sort=views&page=1&pageSize=5");
        Assert.Equal(HttpStatusCode.OK, chVideosRes.StatusCode);
        using var chVideosDoc = JsonDocument.Parse(await chVideosRes.Content.ReadAsStringAsync());
        Assert.True(chVideosDoc.RootElement.GetProperty("totalCount").GetInt32() > 0);

        // Johan updates channel branding (handle, avatar, banner) and cannot take channel #1's handle
        var (johanToken, _, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.70");

        var conflictHandle = await client.SendAsync(Authed(HttpMethod.Put, "/api/channels/me", johanToken, new
        {
            name = "Johan Gaming",
            about = "Updated about",
            handle
        }));
        Assert.Equal(HttpStatusCode.Conflict, conflictHandle.StatusCode);

        var updateOk = await client.SendAsync(Authed(HttpMethod.Put, "/api/channels/me", johanToken, new
        {
            name = "Johan Gaming Pro",
            about = "Pro gaming channel",
            handle = "johan-pro",
            avatarUrl = "https://placehold.co/200x200",
            bannerUrl = "https://placehold.co/1280x360"
        }));
        Assert.Equal(HttpStatusCode.OK, updateOk.StatusCode);

        var updatedPublic = await client.GetAsync("/api/channels/@johan-pro");
        Assert.Equal(HttpStatusCode.OK, updatedPublic.StatusCode);
        using var updDoc = JsonDocument.Parse(await updatedPublic.Content.ReadAsStringAsync());
        Assert.Equal("Johan Gaming Pro", updDoc.RootElement.GetProperty("name").GetString());
        Assert.Equal("https://placehold.co/200x200", updDoc.RootElement.GetProperty("avatarUrl").GetString());

        // Subscribe to channel #1 and verify GET /api/subscriptions directory lists it
        var subToggle = await client.SendAsync(Authed(HttpMethod.Post, "/api/channels/1/subscribe", johanToken));
        subToggle.EnsureSuccessStatusCode();

        var subsRes = await client.SendAsync(Authed(HttpMethod.Get, "/api/subscriptions", johanToken));
        Assert.Equal(HttpStatusCode.OK, subsRes.StatusCode);
        using var subsDoc = JsonDocument.Parse(await subsRes.Content.ReadAsStringAsync());
        Assert.Equal(1, subsDoc.RootElement.GetProperty("totalCount").GetInt32());
        Assert.Equal(1, subsDoc.RootElement.GetProperty("items")[0].GetProperty("id").GetInt32());
    }

    [Fact]
    public async Task UserSettings_ShouldSupportProfileUpdateChangePasswordSessionsAndSelfDelete()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        // Register new user
        var reg = await client.PostAsJsonAsync("/api/auth/register", new
        {
            name = "Settings User",
            userName = "settings_user",
            email = "settings@example.com",
            password = "OldPassword123"
        });
        reg.EnsureSuccessStatusCode();
        using var regDoc = JsonDocument.Parse(await reg.Content.ReadAsStringAsync());
        var tokenA = regDoc.RootElement.GetProperty("accessToken").GetString()!;
        var refreshA = regDoc.RootElement.GetProperty("refreshToken").GetString()!;

        // Sign in from a second device to create a 2nd active session
        var (_, refreshB, _) = await LoginAsync(client, "settings@example.com", "OldPassword123", "198.51.100.80");

        // Update profile
        var profRes = await client.SendAsync(Authed(HttpMethod.Put, "/api/users/me", tokenA, new
        {
            name = "Settings User Updated",
            userName = "settings_user_v2",
            bio = "Building VidPulse!",
            avatarUrl = "https://placehold.co/128x128"
        }));
        Assert.Equal(HttpStatusCode.OK, profRes.StatusCode);
        using var profDoc = JsonDocument.Parse(await profRes.Content.ReadAsStringAsync());
        Assert.Equal("Settings User Updated", profDoc.RootElement.GetProperty("name").GetString());
        Assert.Equal("Building VidPulse!", profDoc.RootElement.GetProperty("bio").GetString());

        // List active sessions -> should see 2 sessions (token passed via header, never query string)
        var sessReq = Authed(HttpMethod.Get, "/api/auth/sessions", tokenA);
        sessReq.Headers.Add("X-Refresh-Token", refreshA);
        var sessRes = await client.SendAsync(sessReq);
        Assert.Equal(HttpStatusCode.OK, sessRes.StatusCode);
        using var sessDoc = JsonDocument.Parse(await sessRes.Content.ReadAsStringAsync());
        Assert.Equal(2, sessDoc.RootElement.GetArrayLength());
        Assert.Contains(sessDoc.RootElement.EnumerateArray(), s => s.GetProperty("isCurrent").GetBoolean());

        // Change password -> revokes other session (refreshB) while keeping refreshA valid
        var chPass = await client.SendAsync(Authed(HttpMethod.Post, "/api/auth/change-password", tokenA, new
        {
            currentPassword = "OldPassword123",
            newPassword = "NewPassword456",
            currentRefreshToken = refreshA
        }));
        Assert.Equal(HttpStatusCode.OK, chPass.StatusCode);

        var refreshBRes = await client.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = refreshB });
        Assert.Equal(HttpStatusCode.Unauthorized, refreshBRes.StatusCode);

        // New password works for login
        var (newToken, _, _) = await LoginAsync(client, "settings@example.com", "NewPassword456", "198.51.100.81");

        // Delete account with wrong password -> 400
        var badDel = await client.SendAsync(Authed(HttpMethod.Delete, "/api/users/me", newToken, new { password = "WrongPassword" }));
        Assert.Equal(HttpStatusCode.BadRequest, badDel.StatusCode);

        // Delete account with correct password -> 200 and user can no longer sign in
        var okDel = await client.SendAsync(Authed(HttpMethod.Delete, "/api/users/me", newToken, new { password = "NewPassword456" }));
        Assert.Equal(HttpStatusCode.OK, okDel.StatusCode);

        var afterDelLogin = await client.PostAsJsonAsync("/api/auth/login", new { identifier = "settings@example.com", password = "NewPassword456" });
        Assert.Equal(HttpStatusCode.Unauthorized, afterDelLogin.StatusCode);
    }

    [Fact]
    public async Task ThreadedComments_ShouldSupportRepliesEditLikesSinglePinHeartAndCascadeDelete()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        // Admin owns video #1 (seeded channel #1 is admin's VidPulse Official)
        var (adminToken, _, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.90");
        var (johanToken, _, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.91");
        var (maryToken, _, _) = await LoginAsync(client, "mary@gmail.com", "Mary@123", "198.51.100.92");

        // Johan posts root comment #1 and Mary posts root comment #2
        var c1Res = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos/1/comments", johanToken, new { content = "First root comment" }));
        Assert.Equal(HttpStatusCode.Created, c1Res.StatusCode);
        using var c1Doc = JsonDocument.Parse(await c1Res.Content.ReadAsStringAsync());
        var c1Id = c1Doc.RootElement.GetProperty("id").GetInt32();

        var c2Res = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos/1/comments", maryToken, new { content = "Second root comment" }));
        Assert.Equal(HttpStatusCode.Created, c2Res.StatusCode);
        using var c2Doc = JsonDocument.Parse(await c2Res.Content.ReadAsStringAsync());
        var c2Id = c2Doc.RootElement.GetProperty("id").GetInt32();

        // Reply to root comment #1, then reply to that reply -> must flatten to c1Id
        var r1Res = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos/1/comments", maryToken, new { content = "Direct reply", parentCommentId = c1Id }));
        Assert.Equal(HttpStatusCode.Created, r1Res.StatusCode);
        using var r1Doc = JsonDocument.Parse(await r1Res.Content.ReadAsStringAsync());
        var r1Id = r1Doc.RootElement.GetProperty("id").GetInt32();
        Assert.Equal(c1Id, r1Doc.RootElement.GetProperty("parentCommentId").GetInt32());

        var r2Res = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos/1/comments", johanToken, new { content = "Flattened reply", parentCommentId = r1Id }));
        Assert.Equal(HttpStatusCode.Created, r2Res.StatusCode);
        using var r2Doc = JsonDocument.Parse(await r2Res.Content.ReadAsStringAsync());
        Assert.Equal(c1Id, r2Doc.RootElement.GetProperty("parentCommentId").GetInt32());

        // Replies endpoint returns both replies chronologically
        var repliesRes = await client.GetAsync($"/api/comments/{c1Id}/replies?page=1&pageSize=10");
        Assert.Equal(HttpStatusCode.OK, repliesRes.StatusCode);
        using var repliesDoc = JsonDocument.Parse(await repliesRes.Content.ReadAsStringAsync());
        Assert.Equal(2, repliesDoc.RootElement.GetProperty("totalCount").GetInt32());

        // Edit ownership: Mary cannot edit Johan's comment (403); Johan can (200 + updatedAtUtc)
        var badEdit = await client.SendAsync(Authed(HttpMethod.Put, $"/api/comments/{c1Id}", maryToken, new { content = "Hacked" }));
        Assert.Equal(HttpStatusCode.Forbidden, badEdit.StatusCode);

        var okEdit = await client.SendAsync(Authed(HttpMethod.Put, $"/api/comments/{c1Id}", johanToken, new { content = "First root comment edited" }));
        Assert.Equal(HttpStatusCode.OK, okEdit.StatusCode);
        using var editDoc = JsonDocument.Parse(await okEdit.Content.ReadAsStringAsync());
        Assert.Equal("First root comment edited", editDoc.RootElement.GetProperty("content").GetString());
        Assert.NotEqual(JsonValueKind.Null, editDoc.RootElement.GetProperty("updatedAtUtc").ValueKind);

        // Like comment c2 twice (Johan + Admin) -> Top sort should rank c2 above c1 before pinning
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/comments/{c2Id}/like", johanToken))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/comments/{c2Id}/like", adminToken))).StatusCode);

        var topRes = await client.GetAsync("/api/videos/1/comments?sort=top&page=1&pageSize=10");
        Assert.Equal(HttpStatusCode.OK, topRes.StatusCode);
        using var topDoc = JsonDocument.Parse(await topRes.Content.ReadAsStringAsync());
        Assert.Equal(c2Id, topDoc.RootElement.GetProperty("items")[0].GetProperty("id").GetInt32());
        Assert.Equal(2, topDoc.RootElement.GetProperty("items")[0].GetProperty("likesCount").GetInt32());
        Assert.Equal(4, topDoc.RootElement.GetProperty("totalCommentsCount").GetInt32());

        // Non-owner cannot pin (403); owner cannot pin reply (400); owner pins c1 then c2 (single-pin invariant)
        Assert.Equal(HttpStatusCode.Forbidden, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/comments/{c1Id}/pin", johanToken))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/comments/{r1Id}/pin", adminToken))).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/comments/{c1Id}/pin", adminToken))).StatusCode);
        var afterPin1 = await client.GetAsync("/api/videos/1/comments?sort=top&page=1&pageSize=10");
        using var pin1Doc = JsonDocument.Parse(await afterPin1.Content.ReadAsStringAsync());
        Assert.Equal(c1Id, pin1Doc.RootElement.GetProperty("items")[0].GetProperty("id").GetInt32());
        Assert.True(pin1Doc.RootElement.GetProperty("items")[0].GetProperty("isPinned").GetBoolean());

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/comments/{c2Id}/pin", adminToken))).StatusCode);
        var afterPin2 = await client.GetAsync("/api/videos/1/comments?sort=top&page=1&pageSize=10");
        using var pin2Doc = JsonDocument.Parse(await afterPin2.Content.ReadAsStringAsync());
        Assert.Equal(c2Id, pin2Doc.RootElement.GetProperty("items")[0].GetProperty("id").GetInt32());
        Assert.True(pin2Doc.RootElement.GetProperty("items")[0].GetProperty("isPinned").GetBoolean());
        Assert.False(pin2Doc.RootElement.GetProperty("items")[1].GetProperty("isPinned").GetBoolean());

        // Creator heart toggles on c1 and notifies Johan
        var heartRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/comments/{c1Id}/heart", adminToken));
        Assert.Equal(HttpStatusCode.OK, heartRes.StatusCode);
        using var heartDoc = JsonDocument.Parse(await heartRes.Content.ReadAsStringAsync());
        Assert.True(heartDoc.RootElement.GetProperty("isCreatorHearted").GetBoolean());

        // Deleting root comment c1 cleanly cascades replies & likes without FK error
        var delRoot = await client.SendAsync(Authed(HttpMethod.Delete, $"/api/comments/{c1Id}", johanToken));
        Assert.Equal(HttpStatusCode.OK, delRoot.StatusCode);

        var afterDel = await client.GetAsync("/api/videos/1/comments?sort=newest&page=1&pageSize=10");
        using var afterDelDoc = JsonDocument.Parse(await afterDel.Content.ReadAsStringAsync());
        Assert.Equal(1, afterDelDoc.RootElement.GetProperty("totalCommentsCount").GetInt32());
    }

    [Fact]
    public async Task LikedVideos_PausedWatchHistory_TrendingAndSearchSuggestions_ShouldWork()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (johanToken, _, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.95");

        // Like video 1 then video 2 -> GET /api/videos/liked returns video 2 first (newest liked)
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, "/api/videos/1/like", johanToken, new { isLike = true }))).StatusCode);
        await Task.Delay(15);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, "/api/videos/2/like", johanToken, new { isLike = true }))).StatusCode);

        var likedRes = await client.SendAsync(Authed(HttpMethod.Get, "/api/videos/liked?page=1&pageSize=10", johanToken));
        Assert.Equal(HttpStatusCode.OK, likedRes.StatusCode);
        using var likedDoc = JsonDocument.Parse(await likedRes.Content.ReadAsStringAsync());
        Assert.Equal(2, likedDoc.RootElement.GetProperty("totalCount").GetInt32());
        Assert.Equal(2, likedDoc.RootElement.GetProperty("items")[0].GetProperty("id").GetInt32());

        // Pause watch history -> POST /api/history/3 must NOT add to WatchHistories
        var pauseRes = await client.SendAsync(Authed(HttpMethod.Patch, "/api/history/pause", johanToken, new { paused = true }));
        Assert.Equal(HttpStatusCode.OK, pauseRes.StatusCode);

        var upsertPaused = await client.SendAsync(Authed(HttpMethod.Post, "/api/history/3", johanToken, new { progressSeconds = 42, durationSeconds = 100 }));
        Assert.Equal(HttpStatusCode.OK, upsertPaused.StatusCode);
        using var upsertDoc = JsonDocument.Parse(await upsertPaused.Content.ReadAsStringAsync());
        Assert.True(upsertDoc.RootElement.GetProperty("paused").GetBoolean());

        var histRes = await client.SendAsync(Authed(HttpMethod.Get, "/api/history?page=1&pageSize=10", johanToken));
        Assert.Equal(HttpStatusCode.OK, histRes.StatusCode);
        using var histDoc = JsonDocument.Parse(await histRes.Content.ReadAsStringAsync());
        Assert.True(histDoc.RootElement.GetProperty("watchHistoryPaused").GetBoolean());
        Assert.Equal(0, histDoc.RootElement.GetProperty("totalCount").GetInt32());

        // Unpause -> POST /api/history/3 records properly
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Patch, "/api/history/pause", johanToken, new { paused = false }))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, "/api/history/3", johanToken, new { progressSeconds = 42, durationSeconds = 100 }))).StatusCode);

        var histRes2 = await client.SendAsync(Authed(HttpMethod.Get, "/api/history?page=1&pageSize=10", johanToken));
        using var histDoc2 = JsonDocument.Parse(await histRes2.Content.ReadAsStringAsync());
        Assert.Equal(1, histDoc2.RootElement.GetProperty("totalCount").GetInt32());

        // Trending, Search Suggestions, and Feed with channel results + uploadedAfter filter
        var trendingRes = await client.GetAsync("/api/videos/trending?page=1&pageSize=5");
        Assert.Equal(HttpStatusCode.OK, trendingRes.StatusCode);
        using var trendDoc = JsonDocument.Parse(await trendingRes.Content.ReadAsStringAsync());
        Assert.True(trendDoc.RootElement.GetProperty("items").GetArrayLength() > 0);

        var suggestRes = await client.GetAsync("/api/search/suggestions?q=Johan");
        Assert.Equal(HttpStatusCode.OK, suggestRes.StatusCode);
        using var suggestDoc = JsonDocument.Parse(await suggestRes.Content.ReadAsStringAsync());
        Assert.True(suggestDoc.RootElement.GetProperty("channels").GetArrayLength() > 0);

        var feedSearchRes = await client.GetAsync("/api/videos?search=Johan&uploadedAfter=year&sort=trending");
        Assert.Equal(HttpStatusCode.OK, feedSearchRes.StatusCode);
        using var feedDoc = JsonDocument.Parse(await feedSearchRes.Content.ReadAsStringAsync());
        Assert.True(feedDoc.RootElement.GetProperty("channels").GetArrayLength() > 0);

        // Notifications pagination fields present
        var notifRes = await client.SendAsync(Authed(HttpMethod.Get, "/api/notifications?page=1&pageSize=5", johanToken));
        Assert.Equal(HttpStatusCode.OK, notifRes.StatusCode);
        using var notifDoc = JsonDocument.Parse(await notifRes.Content.ReadAsStringAsync());
        Assert.True(notifDoc.RootElement.TryGetProperty("totalPages", out _));
    }
}
