using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Features.Billing;

public sealed record BillingCheckoutRequest(string TargetPlan);

public sealed record BillingWebhookPayload(
    string EventId,
    string EventType,
    int WorkspaceId,
    string? TargetPlan = null,
    string? Provider = null);

public sealed class BillingEndpoints : IEndpoint
{
    public static void Map(IEndpointRouteBuilder app)
    {
        app.MapGet("/api/billing/plans", GetPlansAsync).AllowAnonymous().WithTags("Billing");

        app.MapPost("/api/workspaces/{id:int}/billing/checkout", CreateCheckoutAsync)
            .RequireAuthorization()
            .RequireRateLimiting("mutations")
            .WithTags("Billing");

        app.MapPost("/api/webhooks/billing", HandleBillingWebhookAsync)
            .AllowAnonymous()
            .RequireRateLimiting("mutations")
            .WithTags("Billing");
    }

    private static byte[] GetWebhookKey(IConfiguration config)
    {
        var secret = config["Billing:WebhookSecret"];
        if (string.IsNullOrWhiteSpace(secret))
        {
            var jwtSecret = config["Jwt:Secret"]
                ?? throw new InvalidOperationException("Jwt:Secret is required for Billing webhook signing.");
            secret = $"{jwtSecret}|VidPulse.BillingWebhook.v1";
        }
        return SHA256.HashData(Encoding.UTF8.GetBytes(secret));
    }

    internal static string ComputeWebhookSignature(string rawBody, IConfiguration config)
    {
        var mac = HMACSHA256.HashData(GetWebhookKey(config), Encoding.UTF8.GetBytes(rawBody));
        return Convert.ToHexStringLower(mac);
    }

    private static bool VerifyWebhookSignature(string rawBody, string? providedSig, IConfiguration config)
    {
        if (string.IsNullOrWhiteSpace(providedSig)) return false;
        var expected = ComputeWebhookSignature(rawBody, config);
        var expectedBytes = Encoding.UTF8.GetBytes(expected);
        var actualBytes = Encoding.UTF8.GetBytes(providedSig.Trim());
        return expectedBytes.Length == actualBytes.Length &&
               CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);
    }

    private static IResult GetPlansAsync() => Results.Ok(WorkspacePlanCatalog.All);

    private static async Task<IResult> CreateCheckoutAsync(
        int id,
        BillingCheckoutRequest req,
        HttpContext http,
        AppDbContext db,
        IConfiguration config,
        IWebHostEnvironment env,
        CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var ws = await db.Workspaces.AsNoTracking().FirstOrDefaultAsync(w => w.Id == id, ct);
        if (ws == null) return Results.NotFound(new { message = "Workspace not found." });

        var role = await WorkspaceAccessHelper.GetMemberRoleAsync(db, id, userId.Value, ct);
        if (!http.User.IsAdmin() && !string.Equals(role, WorkspaceRoles.Owner, StringComparison.OrdinalIgnoreCase))
        {
            return Results.Forbid();
        }

        if (!WorkspacePlanCatalog.IsValidTier(req.TargetPlan) ||
            string.Equals(req.TargetPlan.Trim(), WorkspacePlanCatalog.Free, StringComparison.OrdinalIgnoreCase))
        {
            return Results.BadRequest(new { message = "TargetPlan must be Team or Academy." });
        }

        var hasStripe = !string.IsNullOrWhiteSpace(config["Stripe:SecretKey"]);
        if (hasStripe)
        {
            return Results.Json(
                new { message = "Stripe Checkout session creation must be handled by the configured payment provider; sandbox self-signing is disabled when Stripe is active." },
                statusCode: StatusCodes.Status501NotImplemented);
        }

        var allowSandbox = config.GetValue("Billing:AllowSandboxCheckout", env.IsDevelopment());
        if (!allowSandbox)
        {
            return Results.Json(
                new { message = "Self-service sandbox billing checkout is disabled in this environment." },
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        var plan = WorkspacePlanCatalog.Get(req.TargetPlan);
        var eventId = $"evt_{Guid.NewGuid():N}";
        var payloadObj = new BillingWebhookPayload(
            eventId,
            "checkout.session.completed",
            id,
            plan.Tier,
            "Sandbox");

        var rawPayload = JsonSerializer.Serialize(payloadObj, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase
        });
        var signature = ComputeWebhookSignature(rawPayload, config);

        return Results.Ok(new
        {
            mode = "SandboxSignedWebhook",
            workspaceId = id,
            targetPlan = plan.Tier,
            amountUsd = plan.PriceMonthlyUsd,
            webhookUrl = "/api/webhooks/billing",
            webhookPayload = rawPayload,
            webhookSignature = signature
        });
    }

    private static async Task<IResult> HandleBillingWebhookAsync(
        HttpContext http,
        AppDbContext db,
        IConfiguration config,
        CancellationToken ct)
    {
        using var reader = new StreamReader(http.Request.Body, Encoding.UTF8);
        var rawBody = await reader.ReadToEndAsync(ct);

        var sigHeader = http.Request.Headers["X-VidPulse-Signature"].FirstOrDefault();
        if (!VerifyWebhookSignature(rawBody, sigHeader, config))
        {
            return Results.Unauthorized();
        }

        BillingWebhookPayload? payload;
        try
        {
            payload = JsonSerializer.Deserialize<BillingWebhookPayload>(rawBody, new JsonSerializerOptions
            {
                PropertyNameCaseInsensitive = true
            });
        }
        catch
        {
            return Results.BadRequest(new { message = "Invalid webhook JSON payload." });
        }

        if (payload == null || string.IsNullOrWhiteSpace(payload.EventId) || string.IsNullOrWhiteSpace(payload.EventType))
        {
            return Results.BadRequest(new { message = "EventId and EventType are required." });
        }

        if (await db.ProcessedWebhookEvents.AsNoTracking().AnyAsync(e => e.EventId == payload.EventId, ct))
        {
            return Results.Ok(new { received = true, alreadyProcessed = true, eventId = payload.EventId });
        }

        var ws = await db.Workspaces.FirstOrDefaultAsync(w => w.Id == payload.WorkspaceId, ct);
        if (ws == null)
        {
            return Results.NotFound(new { message = "Workspace not found." });
        }

        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            var tx = db.Database.IsRelational() ? await db.Database.BeginTransactionAsync(ct) : null;
            try
            {
                switch (payload.EventType.Trim().ToLowerInvariant())
                {
                    case "checkout.session.completed":
                    case "invoice.paid":
                    {
                        var spec = WorkspacePlanCatalog.Get(payload.TargetPlan ?? ws.PlanTier);
                        ws.PlanTier = spec.Tier;
                        ws.StorageQuotaBytes = spec.StorageQuotaBytes;
                        ws.MaxSeats = spec.MaxSeats;
                        ws.BillingStatus = "Active";
                        break;
                    }
                    case "invoice.payment_failed":
                    {
                        ws.BillingStatus = "PastDue";
                        break;
                    }
                    case "customer.subscription.deleted":
                    {
                        var freeSpec = WorkspacePlanCatalog.Get(WorkspacePlanCatalog.Free);
                        ws.PlanTier = freeSpec.Tier;
                        ws.StorageQuotaBytes = freeSpec.StorageQuotaBytes;
                        ws.MaxSeats = freeSpec.MaxSeats;
                        ws.BillingStatus = "Canceled";
                        break;
                    }
                    default:
                        break;
                }

                db.ProcessedWebhookEvents.Add(new ProcessedWebhookEvent
                {
                    EventId = payload.EventId,
                    Provider = string.IsNullOrWhiteSpace(payload.Provider) ? "Sandbox" : payload.Provider.Trim(),
                    EventType = payload.EventType.Trim(),
                    WorkspaceId = ws.Id,
                    ProcessedAtUtc = DateTime.UtcNow
                });

                db.WorkspaceAuditLogs.Add(new WorkspaceAuditLog
                {
                    WorkspaceId = ws.Id,
                    ActorUserId = null,
                    ActorEmail = $"billing:{(payload.Provider ?? "Sandbox").ToLowerInvariant()}",
                    Action = $"billing.{payload.EventType.Trim()}",
                    TargetType = "Workspace",
                    TargetId = ws.Id.ToString(),
                    Details = $"Plan={ws.PlanTier}, BillingStatus={ws.BillingStatus}, EventId={payload.EventId}",
                    IpAddress = http.Connection.RemoteIpAddress?.ToString() ?? string.Empty,
                    CreatedAtUtc = DateTime.UtcNow
                });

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

        return Results.Ok(new
        {
            received = true,
            alreadyProcessed = false,
            eventId = payload.EventId,
            planTier = ws.PlanTier,
            billingStatus = ws.BillingStatus,
            maxSeats = ws.MaxSeats,
            storageQuotaBytes = ws.StorageQuotaBytes
        });
    }
}
