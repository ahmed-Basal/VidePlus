using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Threading.Channels;
using VidPulse.Api.Infrastructure.Data;

namespace VidPulse.Api.Infrastructure.Notifications;

public sealed record NotificationDto(
    int Id,
    int ActorUserId,
    string ActorName,
    string Type,
    string Message,
    string? TargetUrl,
    bool IsRead,
    DateTime CreatedAtUtc)
{
    public string Title => Type switch
    {
        "NewVideo" => $"New video from {ActorName}",
        "Comment" => $"New comment from {ActorName}",
        "Like" => $"{ActorName} liked your video",
        "Subscribe" => $"New subscriber: {ActorName}",
        _ => ActorName
    };

    public string? LinkUrl => TargetUrl;
    public DateTime CreatedAt => CreatedAtUtc;
}

public sealed class SseNotificationBroker
{
    private readonly ConcurrentDictionary<int, ConcurrentDictionary<Guid, Channel<NotificationDto>>> _clients = new();
    private readonly ConcurrentDictionary<string, (int UserId, DateTime ExpiresAtUtc)> _tickets = new();

    public string CreateTicket(int userId)
    {
        // Prune expired tickets opportunistically
        var now = DateTime.UtcNow;
        foreach (var kv in _tickets)
        {
            if (kv.Value.ExpiresAtUtc < now)
            {
                _tickets.TryRemove(kv.Key, out _);
            }
        }

        var ticket = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24))
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
        _tickets[ticket] = (userId, now.AddSeconds(30));
        return ticket;
    }

    public int? RedeemTicket(string? ticket)
    {
        if (string.IsNullOrWhiteSpace(ticket)) return null;
        if (!_tickets.TryRemove(ticket, out var entry)) return null;
        return entry.ExpiresAtUtc >= DateTime.UtcNow ? entry.UserId : null;
    }

    public (Guid ClientId, ChannelReader<NotificationDto> Reader) Subscribe(int userId)
    {
        var clientId = Guid.NewGuid();
        var channel = System.Threading.Channels.Channel.CreateBounded<NotificationDto>(new BoundedChannelOptions(50)
        {
            FullMode = BoundedChannelFullMode.DropOldest
        });

        var userChannels = _clients.GetOrAdd(userId, _ => new ConcurrentDictionary<Guid, Channel<NotificationDto>>());
        userChannels[clientId] = channel;
        return (clientId, channel.Reader);
    }

    public void Unsubscribe(int userId, Guid clientId)
    {
        if (_clients.TryGetValue(userId, out var userChannels) && userChannels.TryRemove(clientId, out var ch))
        {
            ch.Writer.TryComplete();
            if (userChannels.IsEmpty)
            {
                _clients.TryRemove(userId, out _);
            }
        }
    }

    public async Task PublishAsync(
        AppDbContext db,
        int recipientUserId,
        int actorUserId,
        string actorName,
        string type,
        string message,
        string? targetUrl,
        CancellationToken ct = default)
    {
        if (recipientUserId <= 0 || recipientUserId == actorUserId) return;

        var entity = new Notification
        {
            RecipientUserId = recipientUserId,
            ActorUserId = actorUserId,
            ActorName = actorName,
            Type = type,
            Message = message,
            TargetUrl = targetUrl,
            IsRead = false,
            CreatedAtUtc = DateTime.UtcNow
        };

        db.Notifications.Add(entity);
        await db.SaveChangesAsync(ct);

        var dto = new NotificationDto(
            entity.Id,
            entity.ActorUserId,
            entity.ActorName,
            entity.Type,
            entity.Message,
            entity.TargetUrl,
            entity.IsRead,
            entity.CreatedAtUtc);

        PushLive(recipientUserId, dto);
    }

    public async Task PublishBatchAsync(
        AppDbContext db,
        IEnumerable<int> recipientUserIds,
        int actorUserId,
        string actorName,
        string type,
        string message,
        string? targetUrl,
        CancellationToken ct = default)
    {
        var distinctRecipients = recipientUserIds
            .Where(id => id > 0 && id != actorUserId)
            .Distinct()
            .ToList();

        if (distinctRecipients.Count == 0) return;

        var now = DateTime.UtcNow;
        var entities = distinctRecipients.Select(recipientId => new Notification
        {
            RecipientUserId = recipientId,
            ActorUserId = actorUserId,
            ActorName = actorName,
            Type = type,
            Message = message,
            TargetUrl = targetUrl,
            IsRead = false,
            CreatedAtUtc = now
        }).ToList();

        db.Notifications.AddRange(entities);
        await db.SaveChangesAsync(ct);

        foreach (var entity in entities)
        {
            var dto = new NotificationDto(
                entity.Id,
                entity.ActorUserId,
                entity.ActorName,
                entity.Type,
                entity.Message,
                entity.TargetUrl,
                entity.IsRead,
                entity.CreatedAtUtc);

            PushLive(entity.RecipientUserId, dto);
        }
    }

    public void PushLive(int recipientUserId, NotificationDto dto)
    {
        if (_clients.TryGetValue(recipientUserId, out var userChannels))
        {
            foreach (var (_, ch) in userChannels)
            {
                ch.Writer.TryWrite(dto);
            }
        }
    }
}
