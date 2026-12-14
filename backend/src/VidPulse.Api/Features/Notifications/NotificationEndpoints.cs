using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Notifications;

namespace VidPulse.Api.Features.Notifications;

public sealed class NotificationEndpoints : IEndpoint
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public static void Map(IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/notifications").WithTags("Notifications");

        group.MapPost("/ticket", CreateTicket).RequireAuthorization().RequireRateLimiting("notifications");
        group.MapGet("/stream", StreamAsync).AllowAnonymous().RequireRateLimiting("notifications");
        group.MapGet("/", GetListAsync).RequireAuthorization();
        group.MapPatch("/{id:int}/read", MarkReadAsync).RequireAuthorization().RequireRateLimiting("notifications");
        group.MapPatch("/read-all", MarkAllReadAsync).RequireAuthorization().RequireRateLimiting("notifications");
    }

    private static IResult CreateTicket(HttpContext http, SseNotificationBroker broker)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var ticket = broker.CreateTicket(userId.Value);
        return Results.Ok(new { ticket, expiresInSeconds = 30 });
    }

    private static async Task StreamAsync(
        string? ticket,
        HttpContext http,
        SseNotificationBroker broker,
        CancellationToken ct)
    {
        var userId = broker.RedeemTicket(ticket);
        if (userId == null)
        {
            http.Response.StatusCode = StatusCodes.Status401Unauthorized;
            return;
        }

        http.Response.Headers.ContentType = "text/event-stream";
        http.Response.Headers.CacheControl = "no-cache";
        http.Response.Headers["X-Accel-Buffering"] = "no";
        http.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpResponseBodyFeature>()?.DisableBuffering();

        await http.Response.WriteAsync("event: connected\ndata: {\"status\":\"connected\"}\n\n", ct);
        await http.Response.Body.FlushAsync(ct);

        var (clientId, reader) = broker.Subscribe(userId.Value);
        try
        {
            using var keepAliveTimer = new PeriodicTimer(TimeSpan.FromSeconds(20));
            var readTask = reader.WaitToReadAsync(ct).AsTask();
            var tickTask = keepAliveTimer.WaitForNextTickAsync(ct).AsTask();

            while (!ct.IsCancellationRequested)
            {
                var completed = await Task.WhenAny(readTask, tickTask);

                if (completed == readTask)
                {
                    if (!await readTask) break;
                    while (reader.TryRead(out var dto))
                    {
                        var json = JsonSerializer.Serialize(dto, JsonOptions);
                        await http.Response.WriteAsync($"event: notification\ndata: {json}\n\n", ct);
                        await http.Response.Body.FlushAsync(ct);
                    }
                    readTask = reader.WaitToReadAsync(ct).AsTask();
                }
                else
                {
                    if (!await tickTask) break;
                    await http.Response.WriteAsync(": keepalive\n\n", ct);
                    await http.Response.Body.FlushAsync(ct);
                    tickTask = keepAliveTimer.WaitForNextTickAsync(ct).AsTask();
                }
            }
        }
        catch (OperationCanceledException)
        {
            // Client disconnected
        }
        finally
        {
            broker.Unsubscribe(userId.Value, clientId);
        }
    }

    private static async Task<IResult> GetListAsync(
        HttpContext http,
        AppDbContext db,
        int page = 1,
        int pageSize = 20,
        CancellationToken ct = default)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = db.Notifications.AsNoTracking()
            .Where(n => n.RecipientUserId == userId.Value)
            .OrderByDescending(n => n.CreatedAtUtc);

        var totalCount = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(n => new NotificationDto(
                n.Id,
                n.ActorUserId,
                n.ActorName,
                n.Type,
                n.Message,
                n.TargetUrl,
                n.IsRead,
                n.CreatedAtUtc))
            .ToListAsync(ct);

        var unreadCount = await db.Notifications.AsNoTracking()
            .CountAsync(n => n.RecipientUserId == userId.Value && !n.IsRead, ct);

        return Results.Ok(new
        {
            items,
            unreadCount,
            page,
            pageSize,
            totalCount,
            totalPages = (int)Math.Ceiling(totalCount / (double)pageSize)
        });
    }

    private static async Task<IResult> MarkReadAsync(int id, HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        var updated = await db.Notifications
            .Where(n => n.Id == id && n.RecipientUserId == userId.Value)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true), ct);

        return updated == 0 ? Results.NotFound() : Results.Ok(new { success = true });
    }

    private static async Task<IResult> MarkAllReadAsync(HttpContext http, AppDbContext db, CancellationToken ct)
    {
        var userId = http.User.GetUserId();
        if (userId == null) return Results.Unauthorized();

        await db.Notifications
            .Where(n => n.RecipientUserId == userId.Value && !n.IsRead)
            .ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true), ct);

        return Results.Ok(new { success = true });
    }
}
