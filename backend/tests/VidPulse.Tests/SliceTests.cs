using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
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

        await broker.PublishAsync(db, recipientUserId: 10, actorUserId: 10, "Ahmed", "Like", "Self", "/watch/1");
        Assert.Equal(0, await db.Notifications.CountAsync());
        Assert.False(reader.TryRead(out _));

        await broker.PublishAsync(db, recipientUserId: 10, actorUserId: 20, "Johan", "Comment", "Great tutorial!", "/watch/1");
        Assert.Equal(1, await db.Notifications.CountAsync());
        Assert.True(reader.TryRead(out var live));
        Assert.Equal("Great tutorial!", live!.Message);

        broker.Unsubscribe(10, clientId);
    }

    [Fact]
    public async Task InputValidation_ShouldRejectUnsafeUrlsAndSpoofedUploads()
    {
        Assert.True(InputValidation.IsSafeMediaUrl("https://www.youtube.com/watch?v=kX3nB4PpJko"));
        Assert.True(InputValidation.IsSafeMediaUrl("/uploads/videos/sample.mp4"));
        Assert.False(InputValidation.IsSafeMediaUrl("javascript:alert(1)"));
        Assert.False(InputValidation.IsSafeMediaUrl("data:text/html,<script>alert(1)</script>"));
        Assert.False(InputValidation.IsSafeMediaUrl("/uploads/../appsettings.json"));

        // Spoofed .mp4 with non-video magic bytes (MZ executable header)
        var fakeBytes = new byte[] { 0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00 };
        await using var fakeStream = new MemoryStream(fakeBytes);
        IFormFile fakeMp4 = new FormFile(fakeStream, 0, fakeBytes.Length, "file", "evil.mp4");
        var (validFake, errFake) = await InputValidation.ValidateUploadedFileAsync(fakeMp4, isVideo: true);
        Assert.False(validFake);
        Assert.NotNull(errFake);

        // Valid MP4 header ('ftyp' at bytes 4..7)
        var mp4Bytes = new byte[] { 0x00, 0x00, 0x00, 0x18, (byte)'f', (byte)'t', (byte)'y', (byte)'p', (byte)'m', (byte)'p', (byte)'4', (byte)'2' };
        await using var mp4Stream = new MemoryStream(mp4Bytes);
        IFormFile validMp4 = new FormFile(mp4Stream, 0, mp4Bytes.Length, "file", "clip.mp4");
        var (validOk, errOk) = await InputValidation.ValidateUploadedFileAsync(validMp4, isVideo: true);
        Assert.True(validOk);
        Assert.Null(errOk);
    }

    [Fact]
    public async Task WatchHistoryAndPlaylists_ShouldPersistAndCascade()
    {
        await using var db = CreateInMemoryDb();

        db.Categories.Add(new Category { Id = 1, Name = "Tech" });
        db.Channels.Add(new Channel { Id = 1, Name = "VidPulse", AppUserId = 1 });
        db.Videos.Add(new Video
        {
            Id = 1,
            Title = "Adaptive HLS",
            Description = "Test",
            VideoUrl = "/uploads/videos/test.mp4",
            ThumbnailUrl = "/uploads/images/test.png",
            CategoryId = 1,
            ChannelId = 1
        });
        await db.SaveChangesAsync();

        db.WatchHistories.Add(new WatchHistory
        {
            AppUserId = 2,
            VideoId = 1,
            ProgressSeconds = 42.5,
            DurationSeconds = 120
        });

        var playlist = new Playlist { AppUserId = 2, Name = "Watch Later", IsWatchLater = true };
        db.Playlists.Add(playlist);
        await db.SaveChangesAsync();

        db.PlaylistVideos.Add(new PlaylistVideo { PlaylistId = playlist.Id, VideoId = 1 });
        await db.SaveChangesAsync();

        var history = await db.WatchHistories.FirstOrDefaultAsync(h => h.AppUserId == 2 && h.VideoId == 1);
        Assert.NotNull(history);
        Assert.Equal(42.5, history!.ProgressSeconds);

        var savedCount = await db.PlaylistVideos.CountAsync(pv => pv.PlaylistId == playlist.Id);
        Assert.Equal(1, savedCount);
    }
}
