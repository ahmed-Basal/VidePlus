using System.Net;
using System.Net.Mail;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using VidPulse.Api.Infrastructure.Email;
using VidPulse.Api.Infrastructure.Notifications;
using Xunit;

namespace VidPulse.Tests;

public class BrevoEmailTests
{
    private sealed class StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> handler) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(handler(request));
    }

    private sealed class StubHttpClientFactory(HttpClient client) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => client;
    }

    private sealed class StaticOptionsMonitor<T>(T value) : IOptionsMonitor<T>
    {
        public T CurrentValue => value;
        public T Get(string? name) => value;
        public IDisposable? OnChange(Action<T, string?> listener) => null;
    }

    [Fact]
    public async Task BrevoEmailService_ShouldReturnDryRunWhenApiKeyMissing()
    {
        var client = new HttpClient(new StubHttpMessageHandler(_ => throw new InvalidOperationException("Should not call HTTP")));
        var service = new BrevoEmailService(
            new StubHttpClientFactory(client),
            new StaticOptionsMonitor<BrevoSettings>(new BrevoSettings { ApiKey = "" }),
            NullLogger<BrevoEmailService>.Instance);

        Assert.False(service.IsConfigured);

        var result = await service.SendWelcomeAndVerificationAsync("user@example.com", "Ahmed", "https://demo.app/verify-email?token=abc");
        Assert.False(result.Sent);
        Assert.Equal("DryRun", result.Mode);
    }

    [Fact]
    public async Task BrevoEmailService_ShouldPostToBrevoV3AndReturnMessageId()
    {
        string? capturedApiKey = null;
        string? capturedUrl = null;
        string? capturedBody = null;

        var handler = new StubHttpMessageHandler(req =>
        {
            capturedUrl = req.RequestUri?.ToString();
            capturedApiKey = req.Headers.TryGetValues("api-key", out var vals) ? vals.FirstOrDefault() : null;
            capturedBody = req.Content?.ReadAsStringAsync().GetAwaiter().GetResult();

            return new HttpResponseMessage(HttpStatusCode.Created)
            {
                Content = new StringContent("""{"messageId":"<brevo-test-123@smtp-relay.mailin.fr>"}""", Encoding.UTF8, "application/json")
            };
        });

        var client = new HttpClient(handler);
        var settings = new BrevoSettings
        {
            ApiKey = "xkeysib-test-key-123",
            SenderEmail = "noreply@vidpulse.app",
            SenderName = "VidPulse",
            ApiBaseUrl = "https://api.brevo.com/v3"
        };

        var service = new BrevoEmailService(
            new StubHttpClientFactory(client),
            new StaticOptionsMonitor<BrevoSettings>(settings),
            NullLogger<BrevoEmailService>.Instance);

        Assert.True(service.IsConfigured);

        var result = await service.SendPasswordResetAsync("viewer@example.com", "Sara", "https://demo.app/reset-password?token=xyz");

        Assert.True(result.Sent);
        Assert.Equal("Brevo", result.Mode);
        Assert.Equal("<brevo-test-123@smtp-relay.mailin.fr>", result.MessageId);
        Assert.Equal("https://api.brevo.com/v3/smtp/email", capturedUrl);
        Assert.Equal("xkeysib-test-key-123", capturedApiKey);

        using var json = JsonDocument.Parse(capturedBody!);
        Assert.Equal("noreply@vidpulse.app", json.RootElement.GetProperty("sender").GetProperty("email").GetString());
        Assert.Equal("viewer@example.com", json.RootElement.GetProperty("to")[0].GetProperty("email").GetString());
        Assert.Contains("https://demo.app/reset-password?token=xyz", json.RootElement.GetProperty("htmlContent").GetString());
    }

    [Fact]
    public void NotificationDto_ShouldExposeFrontendFriendlyTitleAndLinkUrl()
    {
        var now = DateTime.UtcNow;
        var dto = new NotificationDto(5, 2, "Johan Gaming", "NewVideo", "Johan Gaming uploaded: Ep 1", "/watch/9", false, now);

        Assert.Equal("New video from Johan Gaming", dto.Title);
        Assert.Equal("/watch/9", dto.LinkUrl);
        Assert.Equal(now, dto.CreatedAt);
    }

    [Fact]
    public async Task EmailService_ShouldUseGmailSmtpWhenConfigured()
    {
        MailMessage? captured = null;
        var client = new HttpClient(new StubHttpMessageHandler(_ => throw new InvalidOperationException("Brevo should not be called when Gmail SMTP is active")));
        var gmail = new GmailSmtpSettings
        {
            Username = "demo.sender@gmail.com",
            AppPassword = "abcd efgh ijkl mnop",
            SenderName = "VidPulse"
        };

        var service = new BrevoEmailService(
            new StubHttpClientFactory(client),
            new StaticOptionsMonitor<BrevoSettings>(new BrevoSettings { ApiKey = "" }),
            NullLogger<BrevoEmailService>.Instance,
            new StaticOptionsMonitor<GmailSmtpSettings>(gmail),
            (_, msg, _) =>
            {
                captured = new MailMessage(msg.From!, msg.To[0])
                {
                    Subject = msg.Subject,
                    Body = msg.Body,
                    IsBodyHtml = msg.IsBodyHtml
                };
                return Task.CompletedTask;
            });

        Assert.True(service.IsConfigured);
        Assert.Equal("GmailSMTP", service.ActiveProvider);

        var result = await service.SendWelcomeAndVerificationAsync("target@gmail.com", "Ahmed", "https://vidpulse-web-ahmed.azurewebsites.net/verify-email?userId=1&token=abc");
        Assert.True(result.Sent);
        Assert.Equal("GmailSMTP", result.Mode);
        Assert.NotNull(captured);
        Assert.Equal("demo.sender@gmail.com", captured!.From!.Address);
        Assert.Equal("target@gmail.com", captured.To[0].Address);
        Assert.True(captured.IsBodyHtml);
        Assert.Contains("verify-email?userId=1&amp;token=abc", captured.Body);
    }

    [Fact]
    public void EmailService_ShouldResolveCleanlyFromAspNetCoreDI()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddHttpClient(BrevoEmailService.HttpClientName);
        services.Configure<BrevoSettings>(_ => { });
        services.Configure<GmailSmtpSettings>(_ => { });
        services.AddScoped<IEmailService, BrevoEmailService>();

        using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();

        Assert.NotNull(emailService);
        Assert.Equal("DryRun", emailService.ActiveProvider);
    }
}
