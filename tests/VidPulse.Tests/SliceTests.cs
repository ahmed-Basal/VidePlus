using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Notifications;
using Xunit;

namespace VidPulse.Tests;

public class SliceTests
{
    private static AppDbContext CreateInMemoryDb()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString("N"))
            .Options;
        return new AppDbContext(options);
    }

    [Fact]
    public async Task NotificationBroker_ShouldPersistAndSkipSelfNotifications()
    {
        await using var db = CreateInMemoryDb();
        var broker = new SseNotificationBroker();
        var (clientId, reader) = broker.Subscribe(10);

        // Self-notification should be skipped
        await broker.PublishAsync(db, recipientUserId: 10, actorUserId: 10, "Ahmed", "Like", "Self", "/watch/1");
        Assert.Equal(0, await db.Notifications.CountAsync());
        Assert.False(reader.TryRead(out _));

        // Cross-user notification should persist and stream
        await broker.PublishAsync(db, recipientUserId: 10, actorUserId: 20, "Johan", "Comment", "Great tutorial!", "/watch/1");
        Assert.Equal(1, await db.Notifications.CountAsync());
        Assert.True(reader.TryRead(out var live));
        Assert.Equal("Great tutorial!", live!.Message);

        broker.Unsubscribe(10, clientId);
    }
}
