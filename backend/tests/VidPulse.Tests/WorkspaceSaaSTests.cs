using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using VidPulse.Api.Infrastructure.Data;
using Xunit;

namespace VidPulse.Tests;

public sealed class WorkspaceSaaSTests
{
    private static async Task<(string AccessToken, int UserId)> LoginAsync(
        HttpClient client,
        string identifier,
        string password,
        string forwardedIp)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { identifier, password })
        };
        req.Headers.Add("X-Forwarded-For", forwardedIp);

        var res = await client.SendAsync(req);
        res.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        var root = doc.RootElement;
        return (
            root.GetProperty("accessToken").GetString()!,
            root.GetProperty("user").GetProperty("id").GetInt32()
        );
    }

    private static HttpRequestMessage Authed(HttpMethod method, string url, string token, object? body = null, string forwardedIp = "198.51.100.200")
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        req.Headers.Add("X-Forwarded-For", forwardedIp);
        if (body != null)
        {
            req.Content = JsonContent.Create(body);
        }
        return req;
    }

    private static byte[] CreateMinimalValidMp4()
    {
        // Minimal MP4 header with 'ftypisom' at offset 4
        var bytes = new byte[64];
        bytes[0] = 0x00;
        bytes[1] = 0x00;
        bytes[2] = 0x00;
        bytes[3] = 0x18;
        bytes[4] = (byte)'f';
        bytes[5] = (byte)'t';
        bytes[6] = (byte)'y';
        bytes[7] = (byte)'p';
        bytes[8] = (byte)'i';
        bytes[9] = (byte)'s';
        bytes[10] = (byte)'o';
        bytes[11] = (byte)'m';
        return bytes;
    }

    [Fact]
    public async Task PrivateWorkspaceVideo_ShouldBeIsolatedFromPublicFeedsAndNonMembers()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        int privateVideoId;
        int initialViews;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var pv = await db.Videos.AsNoTracking().FirstAsync(v => v.Visibility == "WorkspaceOnly");
            privateVideoId = pv.Id;
            initialViews = pv.Views;
        }

        // 1. Guest cannot see private video in feed, trending, or search
        var feedRes = await client.GetAsync("/api/videos?pageSize=50");
        feedRes.EnsureSuccessStatusCode();
        var feedJson = await feedRes.Content.ReadAsStringAsync();
        Assert.DoesNotContain("Internal Architecture: Zero-Cost Azure", feedJson);

        var trendingRes = await client.GetAsync("/api/videos/trending?pageSize=50");
        trendingRes.EnsureSuccessStatusCode();
        Assert.DoesNotContain("Internal Architecture: Zero-Cost Azure", await trendingRes.Content.ReadAsStringAsync());

        var suggestRes = await client.GetAsync("/api/search/suggestions?q=Internal");
        suggestRes.EnsureSuccessStatusCode();
        Assert.DoesNotContain("Internal Architecture", await suggestRes.Content.ReadAsStringAsync());

        // 2. Guest gets 404 on watch, comments, and views must NOT increment
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{privateVideoId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/videos/{privateVideoId}/comments")).StatusCode);

        // 3. Non-member (mary) gets 404 on watch, like, comment, playback-grant, and history
        var (maryToken, _) = await LoginAsync(client, "mary@gmail.com", "Mary@123", "198.51.100.201");
        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Authed(HttpMethod.Get, $"/api/videos/{privateVideoId}", maryToken))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/videos/{privateVideoId}/playback-grant", maryToken))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/videos/{privateVideoId}/like", maryToken, new { isLike = true }))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/history/{privateVideoId}", maryToken, new { progressSeconds = 10, durationSeconds = 100 }))).StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var viewsAfterDenied = await db.Videos.AsNoTracking().Where(v => v.Id == privateVideoId).Select(v => v.Views).FirstAsync();
            Assert.Equal(initialViews, viewsAfterDenied);
        }

        // 4. Member (johan) CAN access private video and get a playback grant
        var (johanToken, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.202");
        var watchRes = await client.SendAsync(Authed(HttpMethod.Get, $"/api/videos/{privateVideoId}", johanToken));
        Assert.Equal(HttpStatusCode.OK, watchRes.StatusCode);

        var grantRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/videos/{privateVideoId}/playback-grant", johanToken));
        Assert.Equal(HttpStatusCode.OK, grantRes.StatusCode);
        using var grantDoc = JsonDocument.Parse(await grantRes.Content.ReadAsStringAsync());
        Assert.Contains("johan@gmail.com", grantDoc.RootElement.GetProperty("watermarkText").GetString());
    }

    [Fact]
    public async Task PrivateStream_ShouldRequireValidSignatureAndNeverExposeViaStaticFiles()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (adminToken, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.203");
        int workspaceId;
        int categoryId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            workspaceId = await db.Workspaces.Select(w => w.Id).FirstAsync();
            categoryId = await db.Categories.Select(c => c.Id).FirstAsync();
        }

        // Upload a private MP4 to the workspace
        using var mp4Content = new ByteArrayContent(CreateMinimalValidMp4());
        mp4Content.Headers.ContentType = new MediaTypeHeaderValue("video/mp4");
        using var form = new MultipartFormDataContent();
        form.Add(mp4Content, "file", "lesson.mp4");

        using var uploadReq = new HttpRequestMessage(HttpMethod.Post, $"/api/videos/upload?kind=video&workspaceId={workspaceId}")
        {
            Content = form
        };
        uploadReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        uploadReq.Headers.Add("X-Forwarded-For", "198.51.100.203");
        var uploadRes = await client.SendAsync(uploadReq);
        Assert.Equal(HttpStatusCode.OK, uploadRes.StatusCode);

        using var uploadDoc = JsonDocument.Parse(await uploadRes.Content.ReadAsStringAsync());
        var mediaUrl = uploadDoc.RootElement.GetProperty("url").GetString()!;
        Assert.StartsWith("private://videos/", mediaUrl);

        var fileName = mediaUrl["private://videos/".Length..];
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/uploads/videos/{fileName}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/private_uploads/videos/{fileName}")).StatusCode);

        var createRes = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", adminToken, new
        {
            title = "Signed Stream Test Lesson",
            description = "Confidential training",
            categoryId,
            videoUrl = mediaUrl,
            visibility = "WorkspaceOnly",
            workspaceId,
            fileSizeBytes = 64L
        }));
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        using var createDoc = JsonDocument.Parse(await createRes.Content.ReadAsStringAsync());
        var videoId = createDoc.RootElement.GetProperty("id").GetInt32();

        // Unsigned / tampered / expired stream calls MUST be rejected with 403
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/videos/{videoId}/stream")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/videos/{videoId}/stream?uid=1&exp=9999999999&sig=deadbeef")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync($"/api/videos/{videoId}/stream?uid=1&exp=1000&sig=deadbeef")).StatusCode);

        // Valid grant stream MUST return 200 OK
        var (johanToken, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.204");
        var grantRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/videos/{videoId}/playback-grant", johanToken));
        Assert.Equal(HttpStatusCode.OK, grantRes.StatusCode);
        using var grantDoc = JsonDocument.Parse(await grantRes.Content.ReadAsStringAsync());
        var signedStreamUrl = grantDoc.RootElement.GetProperty("streamUrl").GetString()!;

        var streamRes = await client.GetAsync(signedStreamUrl);
        Assert.Equal(HttpStatusCode.OK, streamRes.StatusCode);

        // Cleanup uploaded file
        await client.SendAsync(Authed(HttpMethod.Delete, $"/api/videos/{videoId}", adminToken));
    }

    [Fact]
    public async Task WorkspaceInvites_ShouldEnforceMaxUsesDomainAndIdempotency()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (adminToken, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.205");
        var (maryToken, _) = await LoginAsync(client, "mary@gmail.com", "Mary@123", "198.51.100.206");
        var (johanToken, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.207");

        // Create a workspace
        var createWsRes = await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces", adminToken, new
        {
            name = "Acme Engineering",
            description = "Onboarding workspace"
        }));
        Assert.Equal(HttpStatusCode.Created, createWsRes.StatusCode);
        using var wsDoc = JsonDocument.Parse(await createWsRes.Content.ReadAsStringAsync());
        var wsId = wsDoc.RootElement.GetProperty("id").GetInt32();

        // Create invite with MaxUses = 1
        var inviteRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/invites", adminToken, new
        {
            role = "Learner",
            maxUses = 1,
            expiresInDays = 7
        }));
        Assert.Equal(HttpStatusCode.Created, inviteRes.StatusCode);
        using var invDoc = JsonDocument.Parse(await inviteRes.Content.ReadAsStringAsync());
        var rawToken = invDoc.RootElement.GetProperty("token").GetString()!;

        // Mary accepts -> 200 OK
        var accept1 = await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces/invites/accept", maryToken, new { token = rawToken }));
        Assert.Equal(HttpStatusCode.OK, accept1.StatusCode);

        // Mary accepts again -> idempotent 200 OK (alreadyMember = true)
        var acceptAgain = await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces/invites/accept", maryToken, new { token = rawToken }));
        Assert.Equal(HttpStatusCode.OK, acceptAgain.StatusCode);
        using var againDoc = JsonDocument.Parse(await acceptAgain.Content.ReadAsStringAsync());
        Assert.True(againDoc.RootElement.GetProperty("alreadyMember").GetBoolean());

        // Johan tries same MaxUses=1 invite -> 409 Conflict
        var accept2 = await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces/invites/accept", johanToken, new { token = rawToken }));
        Assert.Equal(HttpStatusCode.Conflict, accept2.StatusCode);

        // Learner (mary) cannot create invites or courses -> 403 Forbidden
        var forbiddenInvite = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/invites", maryToken, new { role = "Learner" }));
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenInvite.StatusCode);
    }

    [Fact]
    public async Task WorkspaceQuotaAndCourseProgressCsv_ShouldEnforceLimitsAndSanitizeFormulaInjection()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (adminToken, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.208");
        var (johanToken, johanId) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.209");

        int workspaceId;
        int categoryId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            workspaceId = await db.Workspaces.Select(w => w.Id).FirstAsync();
            categoryId = await db.Categories.Select(c => c.Id).FirstAsync();

            // Set tight quota = 100 bytes so 64-byte upload succeeds once, then second upload fails 402
            await db.Workspaces.Where(w => w.Id == workspaceId)
                .ExecuteUpdateAsync(s => s.SetProperty(w => w.StorageQuotaBytes, 100L).SetProperty(w => w.UsedStorageBytes, 0L));

            // Set johan's name to a CSV formula-injection payload to test CSV sanitization
            await db.Users.Where(u => u.Id == johanId)
                .ExecuteUpdateAsync(s => s.SetProperty(u => u.Name, "=CMD|'/C calc'!A0"));
        }

        async Task<HttpResponseMessage> UploadPrivateAsync()
        {
            var mp4 = new ByteArrayContent(CreateMinimalValidMp4());
            mp4.Headers.ContentType = new MediaTypeHeaderValue("video/mp4");
            var form = new MultipartFormDataContent();
            form.Add(mp4, "file", "quota.mp4");
            var req = new HttpRequestMessage(HttpMethod.Post, $"/api/videos/upload?kind=video&workspaceId={workspaceId}")
            {
                Content = form
            };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
            req.Headers.Add("X-Forwarded-For", "198.51.100.208");
            return await client.SendAsync(req);
        }

        // First 64-byte upload succeeds (Used = 64 / 100)
        var up1 = await UploadPrivateAsync();
        Assert.Equal(HttpStatusCode.OK, up1.StatusCode);
        using var up1Doc = JsonDocument.Parse(await up1.Content.ReadAsStringAsync());
        var videoUrl = up1Doc.RootElement.GetProperty("url").GetString()!;

        // Second 64-byte upload exceeds 100-byte quota -> 402 PaymentRequired
        var up2 = await UploadPrivateAsync();
        Assert.Equal(HttpStatusCode.PaymentRequired, up2.StatusCode);

        // Create video + course + add video to course
        var createVid = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", adminToken, new
        {
            title = "Quota Lesson 1",
            description = "Desc",
            categoryId,
            videoUrl,
            visibility = "WorkspaceOnly",
            workspaceId,
            fileSizeBytes = 64L
        }));
        Assert.Equal(HttpStatusCode.Created, createVid.StatusCode);
        var vidId = JsonDocument.Parse(await createVid.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();

        var createCourse = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{workspaceId}/courses", adminToken, new
        {
            name = "Compliance Track"
        }));
        Assert.Equal(HttpStatusCode.Created, createCourse.StatusCode);
        var courseId = JsonDocument.Parse(await createCourse.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();

        var addLesson = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{workspaceId}/courses/{courseId}/videos", adminToken, new
        {
            videoId = vidId,
            sortOrder = 1
        }));
        Assert.Equal(HttpStatusCode.OK, addLesson.StatusCode);

        // Johan watches >= 90% -> IsCompleted = true
        var histRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/history/{vidId}", johanToken, new
        {
            progressSeconds = 95,
            durationSeconds = 100,
            watchedDeltaSeconds = 30
        }));
        Assert.Equal(HttpStatusCode.OK, histRes.StatusCode);
        Assert.True(JsonDocument.Parse(await histRes.Content.ReadAsStringAsync()).RootElement.GetProperty("isCompleted").GetBoolean());

        // Progress report shows 100% for Johan, and Learner cannot access report (403)
        Assert.Equal(HttpStatusCode.Forbidden, (await client.SendAsync(Authed(HttpMethod.Get, $"/api/workspaces/{workspaceId}/courses/{courseId}/progress", johanToken))).StatusCode);
        var reportRes = await client.SendAsync(Authed(HttpMethod.Get, $"/api/workspaces/{workspaceId}/courses/{courseId}/progress", adminToken));
        Assert.Equal(HttpStatusCode.OK, reportRes.StatusCode);
        var reportJson = await reportRes.Content.ReadAsStringAsync();
        Assert.Contains("100", reportJson);

        // CSV export neutralizes formula injection (=CMD... -> '=CMD...)
        var csvRes = await client.SendAsync(Authed(HttpMethod.Get, $"/api/workspaces/{workspaceId}/courses/{courseId}/progress/export", adminToken));
        Assert.Equal(HttpStatusCode.OK, csvRes.StatusCode);
        var csvText = await csvRes.Content.ReadAsStringAsync();
        Assert.Contains("'=CMD|'/C calc'!A0", csvText);

        // Delete video -> quota reclaimed -> next 64-byte upload succeeds again
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Delete, $"/api/videos/{vidId}", adminToken))).StatusCode);
        var up3 = await UploadPrivateAsync();
        Assert.Equal(HttpStatusCode.OK, up3.StatusCode);
    }

    [Fact]
    public async Task CommercialSaas_BillingWebhooksSeatGatesGovernanceAuditAndCertificates_ShouldWorkEndToEnd()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (johanToken, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.210");
        var (maryToken, _) = await LoginAsync(client, "mary@gmail.com", "Mary@123", "198.51.100.211");
        var (adminToken, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.212");

        // 1. Creator creates workspace -> locked to Free plan (500 MB, 5 seats) even if requesting Academy
        var createWs = await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces", johanToken, new
        {
            name = "Johan Free Academy",
            planTier = "Academy"
        }));
        Assert.Equal(HttpStatusCode.Created, createWs.StatusCode);
        using var wsDoc = JsonDocument.Parse(await createWs.Content.ReadAsStringAsync());
        var wsId = wsDoc.RootElement.GetProperty("id").GetInt32();
        Assert.Equal("Free", wsDoc.RootElement.GetProperty("planTier").GetString());
        Assert.Equal(5, wsDoc.RootElement.GetProperty("maxSeats").GetInt32());

        // 2. Plan Lock & 402 Feature Gates on Free tier
        var selfUpgrade = await client.SendAsync(Authed(HttpMethod.Put, $"/api/workspaces/{wsId}", johanToken, new
        {
            name = "Johan Free Academy",
            planTier = "Academy"
        }));
        Assert.Equal(HttpStatusCode.PaymentRequired, selfUpgrade.StatusCode);

        var brandingOnFree = await client.SendAsync(Authed(HttpMethod.Put, $"/api/workspaces/{wsId}", johanToken, new
        {
            name = "Johan Free Academy",
            brandPrimaryColor = "#ef4444"
        }));
        Assert.Equal(HttpStatusCode.PaymentRequired, brandingOnFree.StatusCode);

        var createCourse = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/courses", johanToken, new
        {
            name = "Backend Mastery"
        }));
        Assert.Equal(HttpStatusCode.Created, createCourse.StatusCode);
        var courseId = JsonDocument.Parse(await createCourse.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();

        var csvOnFree = await client.SendAsync(Authed(HttpMethod.Get, $"/api/workspaces/{wsId}/courses/{courseId}/progress/export", johanToken));
        Assert.Equal(HttpStatusCode.PaymentRequired, csvOnFree.StatusCode);

        // 3. Billing Checkout + Unsigned Webhook 401 + Valid Signed Webhook + Idempotency Replay
        var checkoutRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/billing/checkout", johanToken, new
        {
            targetPlan = "Team"
        }));
        Assert.Equal(HttpStatusCode.OK, checkoutRes.StatusCode);
        using var chkDoc = JsonDocument.Parse(await checkoutRes.Content.ReadAsStringAsync());
        var webhookPayload = chkDoc.RootElement.GetProperty("webhookPayload").GetString()!;
        var webhookSig = chkDoc.RootElement.GetProperty("webhookSignature").GetString()!;

        using var badSigReq = new HttpRequestMessage(HttpMethod.Post, "/api/webhooks/billing")
        {
            Content = new StringContent(webhookPayload, System.Text.Encoding.UTF8, "application/json")
        };
        badSigReq.Headers.Add("X-VidPulse-Signature", "invalid-signature");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(badSigReq)).StatusCode);

        using var goodSigReq = new HttpRequestMessage(HttpMethod.Post, "/api/webhooks/billing")
        {
            Content = new StringContent(webhookPayload, System.Text.Encoding.UTF8, "application/json")
        };
        goodSigReq.Headers.Add("X-VidPulse-Signature", webhookSig);
        var webhookRes = await client.SendAsync(goodSigReq);
        Assert.Equal(HttpStatusCode.OK, webhookRes.StatusCode);
        using var whDoc = JsonDocument.Parse(await webhookRes.Content.ReadAsStringAsync());
        Assert.False(whDoc.RootElement.GetProperty("alreadyProcessed").GetBoolean());
        Assert.Equal("Team", whDoc.RootElement.GetProperty("planTier").GetString());
        Assert.Equal(50, whDoc.RootElement.GetProperty("maxSeats").GetInt32());

        // Replay same EventId -> idempotent alreadyProcessed = true
        using var replayReq = new HttpRequestMessage(HttpMethod.Post, "/api/webhooks/billing")
        {
            Content = new StringContent(webhookPayload, System.Text.Encoding.UTF8, "application/json")
        };
        replayReq.Headers.Add("X-VidPulse-Signature", webhookSig);
        var replayRes = await client.SendAsync(replayReq);
        Assert.Equal(HttpStatusCode.OK, replayRes.StatusCode);
        Assert.True(JsonDocument.Parse(await replayRes.Content.ReadAsStringAsync()).RootElement.GetProperty("alreadyProcessed").GetBoolean());

        // 4. Now Team features (Branding + CSV Export + Direct Upload SAS) succeed
        var brandingOnTeam = await client.SendAsync(Authed(HttpMethod.Put, $"/api/workspaces/{wsId}", johanToken, new
        {
            name = "Johan Pro Academy",
            brandPrimaryColor = "#10b981",
            allowedEmbedDomains = "academy.example.com"
        }));
        Assert.Equal(HttpStatusCode.OK, brandingOnTeam.StatusCode);

        var sasRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/uploads/sas", johanToken, new
        {
            fileName = "module1.mp4",
            fileSizeBytes = 1024L
        }));
        Assert.Equal(HttpStatusCode.OK, sasRes.StatusCode);
        Assert.Equal("ApiProxy", JsonDocument.Parse(await sasRes.Content.ReadAsStringAsync()).RootElement.GetProperty("mode").GetString());

        // 5. Scheduled lesson (PublishAtUtc in future) hidden from Learner, visible to Owner
        var catId = 1;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            catId = await db.Categories.Select(c => c.Id).FirstAsync();
        }

        // Invite Mary as Learner
        var invRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/invites", johanToken, new { role = "Learner", maxUses = 5 }));
        var invToken = JsonDocument.Parse(await invRes.Content.ReadAsStringAsync()).RootElement.GetProperty("token").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces/invites/accept", maryToken, new { token = invToken }))).StatusCode);

        var scheduledCreate = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", johanToken, new
        {
            title = "Future Drip Lesson",
            description = "Scheduled",
            categoryId = catId,
            videoUrl = "https://www.youtube.com/watch?v=nu_pCVPKzTk",
            visibility = "WorkspaceOnly",
            workspaceId = wsId,
            publishAtUtc = DateTime.UtcNow.AddDays(3)
        }));
        Assert.Equal(HttpStatusCode.Created, scheduledCreate.StatusCode);
        var scheduledId = JsonDocument.Parse(await scheduledCreate.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Get, $"/api/videos/{scheduledId}", johanToken))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(Authed(HttpMethod.Get, $"/api/videos/{scheduledId}", maryToken))).StatusCode);

        // 6. Course Certificate: 400 when incomplete -> 201 when 100% complete -> public verify works
        var pubLessonRes = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", johanToken, new
        {
            title = "Released Lesson 1",
            description = "Live",
            categoryId = catId,
            videoUrl = "https://www.youtube.com/watch?v=nu_pCVPKzTk",
            visibility = "WorkspaceOnly",
            workspaceId = wsId
        }));
        var pubLessonId = JsonDocument.Parse(await pubLessonRes.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/courses/{courseId}/videos", johanToken, new { videoId = pubLessonId }))).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/courses/{courseId}/certificate", maryToken))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/history/{pubLessonId}", maryToken, new { progressSeconds = 95, durationSeconds = 100 }))).StatusCode);

        var certRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/courses/{courseId}/certificate", maryToken));
        Assert.Equal(HttpStatusCode.Created, certRes.StatusCode);
        var certCode = JsonDocument.Parse(await certRes.Content.ReadAsStringAsync()).RootElement.GetProperty("certificateCode").GetString()!;

        var verifyRes = await client.GetAsync($"/api/certificates/{certCode}");
        Assert.Equal(HttpStatusCode.OK, verifyRes.StatusCode);
        Assert.True(JsonDocument.Parse(await verifyRes.Content.ReadAsStringAsync()).RootElement.GetProperty("verified").GetBoolean());

        // 7. Platform Admin Tenants Overview + Suspend Kill Switch + Audit Logs
        var tenantsRes = await client.SendAsync(Authed(HttpMethod.Get, "/api/admin/tenants", adminToken));
        Assert.Equal(HttpStatusCode.OK, tenantsRes.StatusCode);
        Assert.True(JsonDocument.Parse(await tenantsRes.Content.ReadAsStringAsync()).RootElement.GetProperty("estimatedMrrUsd").GetInt32() >= 29);

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/admin/tenants/{wsId}/suspend", adminToken, new { reason = "Policy check" }))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/videos/{pubLessonId}/playback-grant", maryToken))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/admin/tenants/{wsId}/unsuspend", adminToken))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/videos/{pubLessonId}/playback-grant", maryToken))).StatusCode);

        var auditRes = await client.SendAsync(Authed(HttpMethod.Get, $"/api/workspaces/{wsId}/audit-logs", johanToken));
        Assert.Equal(HttpStatusCode.OK, auditRes.StatusCode);
        var auditJson = await auditRes.Content.ReadAsStringAsync();
        Assert.Contains("billing.checkout.session.completed", auditJson);
        Assert.Contains("tenant.suspended", auditJson);
        Assert.Contains("certificate.issued", auditJson);
    }

    [Fact]
    public async Task SecurityHardening_ShouldBlockCrossTenantPrivateUrlsInvalidSasExtensionsAndLikedLeaks()
    {
        await using var factory = new VidPulseWebFactory();
        using var client = factory.CreateClient();

        var (johanToken, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.220");
        var (maryToken, _) = await LoginAsync(client, "mary@gmail.com", "Mary@123", "198.51.100.221");
        var (adminToken, _) = await LoginAsync(client, "adminexample@gmail.com", "password123", "198.51.100.222");

        int categoryId;
        int seededWorkspaceId;
        int seededPrivateVideoId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            categoryId = await db.Categories.Select(c => c.Id).FirstAsync();
            var pv = await db.Videos.AsNoTracking().FirstAsync(v => v.Visibility == "WorkspaceOnly");
            seededPrivateVideoId = pv.Id;
            seededWorkspaceId = pv.WorkspaceId!.Value;
        }

        // 1. Public video referencing private:// or private Azure Blob container MUST be rejected (400)
        var fakePrivateUrl = "private://videos/" + new string('a', 64) + ".mp4";
        var pubPrivateRef = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", maryToken, new
        {
            title = "Cross Tenant Attempt",
            description = "Should fail",
            categoryId,
            videoUrl = fakePrivateUrl,
            visibility = "Public"
        }));
        Assert.Equal(HttpStatusCode.BadRequest, pubPrivateRef.StatusCode);

        var blobPrivateRef = await client.SendAsync(Authed(HttpMethod.Post, "/api/videos", maryToken, new
        {
            title = "Blob Private Container Attempt",
            description = "Should fail",
            categoryId,
            videoUrl = "https://stvidpulseas26.blob.core.windows.net/vidpulse-private-videos/secret.mp4",
            visibility = "Public"
        }));
        Assert.Equal(HttpStatusCode.BadRequest, blobPrivateRef.StatusCode);

        // 2. Direct Upload SAS MUST reject non-video extensions like .html / .exe (400)
        var badSas = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{seededWorkspaceId}/uploads/sas", adminToken, new
        {
            fileName = "malicious.html",
            fileSizeBytes = 1024L
        }));
        Assert.Equal(HttpStatusCode.BadRequest, badSas.StatusCode);

        // 3. Unauthorized user requesting CSV export on a Free workspace MUST get 403 (never leak 402 plan tier)
        var createFreeWs = await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces", johanToken, new { name = "Enum Guard WS" }));
        Assert.Equal(HttpStatusCode.Created, createFreeWs.StatusCode);
        var freeWsId = JsonDocument.Parse(await createFreeWs.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();
        var createFreeCourse = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{freeWsId}/courses", johanToken, new { name = "Free Track" }));
        var freeCourseId = JsonDocument.Parse(await createFreeCourse.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();

        var unauthCsv = await client.SendAsync(Authed(HttpMethod.Get, $"/api/workspaces/{freeWsId}/courses/{freeCourseId}/progress/export", maryToken));
        Assert.Equal(HttpStatusCode.Forbidden, unauthCsv.StatusCode);

        // 4. Liked private video MUST disappear from GET /api/videos/liked once workspace is suspended
        var likePrivate = await client.SendAsync(Authed(HttpMethod.Post, $"/api/videos/{seededPrivateVideoId}/like", johanToken, new { isLike = true }));
        Assert.Equal(HttpStatusCode.OK, likePrivate.StatusCode);

        var likedBefore = await (await client.SendAsync(Authed(HttpMethod.Get, "/api/videos/liked?page=1&pageSize=50", johanToken))).Content.ReadAsStringAsync();
        Assert.Contains($"\"id\":{seededPrivateVideoId}", likedBefore);

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/admin/tenants/{seededWorkspaceId}/suspend", adminToken, new { reason = "Audit test" }))).StatusCode);

        var likedWhileSuspended = await (await client.SendAsync(Authed(HttpMethod.Get, "/api/videos/liked?page=1&pageSize=50", johanToken))).Content.ReadAsStringAsync();
        Assert.DoesNotContain($"\"id\":{seededPrivateVideoId}", likedWhileSuspended);

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(Authed(HttpMethod.Post, $"/api/admin/tenants/{seededWorkspaceId}/unsuspend", adminToken))).StatusCode);
    }

    [Fact]
    public async Task SandboxBillingCheckout_ShouldReturn503WhenDisabledViaConfiguration()
    {
        await using var factory = new VidPulseWebFactory();
        using var prodLikeFactory = factory.WithWebHostBuilder(b =>
        {
            b.ConfigureAppConfiguration((_, cfg) =>
            {
                cfg.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Billing:AllowSandboxCheckout"] = "false"
                });
            });
        });
        using var client = prodLikeFactory.CreateClient();

        var (johanToken, _) = await LoginAsync(client, "johan@gmail.com", "johan123", "198.51.100.223");
        var wsRes = await client.SendAsync(Authed(HttpMethod.Post, "/api/workspaces", johanToken, new { name = "Prod Billing Guard WS" }));
        Assert.Equal(HttpStatusCode.Created, wsRes.StatusCode);
        var wsId = JsonDocument.Parse(await wsRes.Content.ReadAsStringAsync()).RootElement.GetProperty("id").GetInt32();

        var checkoutRes = await client.SendAsync(Authed(HttpMethod.Post, $"/api/workspaces/{wsId}/billing/checkout", johanToken, new { targetPlan = "Academy" }));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, checkoutRes.StatusCode);
        var body = await checkoutRes.Content.ReadAsStringAsync();
        Assert.DoesNotContain("webhookSignature", body);
    }
}
