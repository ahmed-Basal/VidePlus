using System.IdentityModel.Tokens.Jwt;
using Microsoft.Extensions.Configuration;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Auth;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Notifications;
using Xunit;

namespace VidPulse.Tests;

public class AuthAndSseTests
{
    [Fact]
    public void JwtTokenService_ShouldIssueHmacSha512TokenWithUserClaims()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Secret"] = "UnitTest-Super-Secret-Key-At-Least-64-Characters-Long-1234567890!",
                ["Jwt:Issuer"] = "VidPulse.Api",
                ["Jwt:Audience"] = "VidPulse.Web",
                ["Jwt:AccessTokenMinutes"] = "15"
            })
            .Build();

        var service = new JwtTokenService(config);
        var user = new AppUser { Id = 42, Name = "Ahmed", UserName = "ahmed", Email = "ahmed@test.com" };

        var token = service.CreateAccessToken(user, [Roles.Admin, Roles.User]);
        var parsed = new JwtSecurityTokenHandler().ReadJwtToken(token);

        Assert.Equal("HS512", parsed.Header.Alg);
        Assert.Equal("42", parsed.Subject);
        Assert.Contains(parsed.Claims, c => c.Value == Roles.Admin);
    }

    [Fact]
    public void SseBroker_TicketShouldBeSingleUse()
    {
        var broker = new SseNotificationBroker();
        var ticket = broker.CreateTicket(7);

        Assert.Equal(7, broker.RedeemTicket(ticket));
        Assert.Null(broker.RedeemTicket(ticket));
    }

    [Fact]
    public void SseBroker_ShouldDeliverLiveNotificationToSubscriber()
    {
        var broker = new SseNotificationBroker();
        var (clientId, reader) = broker.Subscribe(99);

        var dto = new NotificationDto(1, 2, "Johan", "Comment", "Nice video", "/watch/1", false, DateTime.UtcNow);
        broker.PushLive(99, dto);

        Assert.True(reader.TryRead(out var received));
        Assert.Equal("Nice video", received!.Message);

        broker.Unsubscribe(99, clientId);
    }

    [Theory]
    [InlineData("https://www.youtube.com/watch?v=aqz-KE-bpKQ", "aqz-KE-bpKQ")]
    [InlineData("https://youtu.be/dQw4w9WgXcQ", "dQw4w9WgXcQ")]
    public void YouTubeHelper_ShouldExtractVideoId(string url, string expectedId)
    {
        Assert.True(YouTubeHelper.IsYouTubeUrl(url));
        Assert.Equal(expectedId, YouTubeHelper.ExtractVideoId(url));
        Assert.Equal($"https://img.youtube.com/vi/{expectedId}/hqdefault.jpg", YouTubeHelper.GetThumbnailUrl(url));
    }
}
