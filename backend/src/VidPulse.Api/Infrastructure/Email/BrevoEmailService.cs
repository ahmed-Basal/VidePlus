using System.Net;
using System.Net.Http.Json;
using System.Net.Mail;
using System.Text.Json;
using System.Threading.Channels;
using Microsoft.Extensions.Options;

namespace VidPulse.Api.Infrastructure.Email;

public sealed class BrevoSettings
{
    public string ApiKey { get; set; } = string.Empty;
    public string SenderEmail { get; set; } = "noreply@vidpulse.app";
    public string SenderName { get; set; } = "VidPulse";
    public string ApiBaseUrl { get; set; } = "https://api.brevo.com/v3";
}

public sealed class GmailSmtpSettings
{
    public string Host { get; set; } = "smtp.gmail.com";
    public int Port { get; set; } = 587;
    public string Username { get; set; } = string.Empty;
    public string AppPassword { get; set; } = string.Empty;
    public string SenderEmail { get; set; } = string.Empty;
    public string SenderName { get; set; } = "VidPulse";
}

public sealed record EmailSendResult(bool Sent, string Mode, string? MessageId = null, string? Error = null);

public interface IEmailService
{
    bool IsConfigured { get; }
    string ActiveProvider { get; }
    Task<EmailSendResult> SendWelcomeAndVerificationAsync(string toEmail, string toName, string verificationUrl, CancellationToken ct = default);
    Task<EmailSendResult> SendPasswordResetAsync(string toEmail, string toName, string resetUrl, CancellationToken ct = default);
    Task<EmailSendResult> SendNotificationAsync(
        string toEmail,
        string toName,
        string subject,
        string headline,
        string bodyText,
        string actionUrl,
        string actionLabel,
        CancellationToken ct = default);
    Task<EmailSendResult> SendRawAsync(string toEmail, string toName, string subject, string htmlContent, CancellationToken ct = default);
}

public sealed class BrevoEmailService : IEmailService
{
    public const string HttpClientName = "Brevo";

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IOptionsMonitor<BrevoSettings> _settingsMonitor;
    private readonly IOptionsMonitor<GmailSmtpSettings>? _gmailMonitor;
    private readonly ILogger<BrevoEmailService> _logger;
    private readonly Func<GmailSmtpSettings, MailMessage, CancellationToken, Task>? _smtpSender;

    [ActivatorUtilitiesConstructor]
    public BrevoEmailService(
        IHttpClientFactory httpClientFactory,
        IOptionsMonitor<BrevoSettings> settingsMonitor,
        IOptionsMonitor<GmailSmtpSettings> gmailMonitor,
        ILogger<BrevoEmailService> logger)
        : this(httpClientFactory, settingsMonitor, logger, gmailMonitor, null)
    {
    }

    public BrevoEmailService(
        IHttpClientFactory httpClientFactory,
        IOptionsMonitor<BrevoSettings> settingsMonitor,
        ILogger<BrevoEmailService> logger,
        IOptionsMonitor<GmailSmtpSettings>? gmailMonitor = null,
        Func<GmailSmtpSettings, MailMessage, CancellationToken, Task>? smtpSender = null)
    {
        _httpClientFactory = httpClientFactory;
        _settingsMonitor = settingsMonitor;
        _gmailMonitor = gmailMonitor;
        _logger = logger;
        _smtpSender = smtpSender;
    }

    private bool IsGmailConfigured
    {
        get
        {
            var g = _gmailMonitor?.CurrentValue;
            return g is not null &&
                   !string.IsNullOrWhiteSpace(g.Username) &&
                   !string.IsNullOrWhiteSpace(g.AppPassword);
        }
    }

    private bool IsBrevoConfigured =>
        !string.IsNullOrWhiteSpace(_settingsMonitor.CurrentValue.ApiKey) &&
        !string.IsNullOrWhiteSpace(_settingsMonitor.CurrentValue.SenderEmail);

    public bool IsConfigured => IsGmailConfigured || IsBrevoConfigured;

    public string ActiveProvider =>
        IsGmailConfigured ? "GmailSMTP" :
        IsBrevoConfigured ? "Brevo" :
        "DryRun";

    public Task<EmailSendResult> SendWelcomeAndVerificationAsync(
        string toEmail,
        string toName,
        string verificationUrl,
        CancellationToken ct = default)
    {
        var safeName = WebUtility.HtmlEncode(toName);
        var html = BuildLayout(
            preheader: "Welcome to VidPulse — confirm your email address",
            headline: $"Welcome to VidPulse, {safeName}!",
            bodyHtml: $"""
                <p style="margin:0 0 16px;color:#d4d4d8;font-size:15px;line-height:1.6;">
                  Your creator account and channel are ready. Please confirm your email address to verify your account and unlock full trust badges.
                </p>
                <p style="margin:0 0 24px;color:#a1a1aa;font-size:13px;line-height:1.5;">
                  You can start watching, uploading, and receiving real-time SSE notifications right away.
                </p>
                """,
            actionUrl: verificationUrl,
            actionLabel: "Verify Email Address",
            footerNote: "If you didn't create a VidPulse account, you can safely ignore this email.");

        return SendRawAsync(toEmail, toName, "Welcome to VidPulse — Verify your email", html, ct);
    }

    public Task<EmailSendResult> SendPasswordResetAsync(
        string toEmail,
        string toName,
        string resetUrl,
        CancellationToken ct = default)
    {
        var safeName = WebUtility.HtmlEncode(toName);
        var html = BuildLayout(
            preheader: "Reset your VidPulse password",
            headline: "Reset your password",
            bodyHtml: $"""
                <p style="margin:0 0 16px;color:#d4d4d8;font-size:15px;line-height:1.6;">
                  Hi {safeName}, we received a request to reset the password for your VidPulse account.
                </p>
                <p style="margin:0 0 24px;color:#a1a1aa;font-size:13px;line-height:1.5;">
                  Click the button below to choose a new password. For your security, this link expires soon.
                </p>
                """,
            actionUrl: resetUrl,
            actionLabel: "Reset Password",
            footerNote: "If you didn't request a password reset, no action is needed.");

        return SendRawAsync(toEmail, toName, "Reset your VidPulse password", html, ct);
    }

    public Task<EmailSendResult> SendNotificationAsync(
        string toEmail,
        string toName,
        string subject,
        string headline,
        string bodyText,
        string actionUrl,
        string actionLabel,
        CancellationToken ct = default)
    {
        var safeBody = WebUtility.HtmlEncode(bodyText);
        var html = BuildLayout(
            preheader: subject,
            headline: WebUtility.HtmlEncode(headline),
            bodyHtml: $"""
                <p style="margin:0 0 24px;color:#d4d4d8;font-size:15px;line-height:1.6;">
                  {safeBody}
                </p>
                """,
            actionUrl: actionUrl,
            actionLabel: WebUtility.HtmlEncode(actionLabel),
            footerNote: "You received this alert because of activity on your VidPulse account.");

        return SendRawAsync(toEmail, toName, subject, html, ct);
    }

    public async Task<EmailSendResult> SendRawAsync(
        string toEmail,
        string toName,
        string subject,
        string htmlContent,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(toEmail))
        {
            return new EmailSendResult(false, "Skipped", Error: "Recipient email is empty.");
        }

        if (IsGmailConfigured)
        {
            return await SendViaGmailSmtpAsync(toEmail, toName, subject, htmlContent, ct);
        }

        var settings = _settingsMonitor.CurrentValue;
        if (string.IsNullOrWhiteSpace(settings.ApiKey))
        {
            _logger.LogInformation("[Email Dry-Run] Would send '{Subject}' to {Recipient}", subject, toEmail);
            return new EmailSendResult(false, "DryRun", Error: "Neither GmailSmtp nor Brevo:ApiKey is configured.");
        }

        try
        {
            var client = _httpClientFactory.CreateClient(HttpClientName);
            var endpoint = $"{settings.ApiBaseUrl.TrimEnd('/')}/smtp/email";

            using var req = new HttpRequestMessage(HttpMethod.Post, endpoint);
            req.Headers.TryAddWithoutValidation("api-key", settings.ApiKey);
            req.Headers.TryAddWithoutValidation("accept", "application/json");
            req.Content = JsonContent.Create(new
            {
                sender = new { name = settings.SenderName, email = settings.SenderEmail },
                to = new[] { new { email = toEmail, name = string.IsNullOrWhiteSpace(toName) ? toEmail : toName } },
                subject,
                htmlContent
            });

            using var res = await client.SendAsync(req, ct);
            var payload = await res.Content.ReadAsStringAsync(ct);

            if (!res.IsSuccessStatusCode)
            {
                _logger.LogWarning("Brevo API returned {StatusCode} for {Recipient}: {Body}", (int)res.StatusCode, toEmail, payload);
                return new EmailSendResult(false, "Brevo", Error: $"Brevo HTTP {(int)res.StatusCode}: {payload}");
            }

            string? messageId = null;
            try
            {
                using var doc = JsonDocument.Parse(payload);
                if (doc.RootElement.TryGetProperty("messageId", out var idProp))
                {
                    messageId = idProp.GetString();
                }
            }
            catch
            {
                // Non-critical if response shape differs
            }

            _logger.LogInformation("Brevo email '{Subject}' sent to {Recipient} (messageId={MessageId})", subject, toEmail, messageId);
            return new EmailSendResult(true, "Brevo", MessageId: messageId);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed sending Brevo email '{Subject}' to {Recipient}", subject, toEmail);
            return new EmailSendResult(false, "Brevo", Error: ex.Message);
        }
    }

    private async Task<EmailSendResult> SendViaGmailSmtpAsync(
        string toEmail,
        string toName,
        string subject,
        string htmlContent,
        CancellationToken ct)
    {
        var gmail = _gmailMonitor!.CurrentValue;
        var senderEmail = string.IsNullOrWhiteSpace(gmail.SenderEmail) ? gmail.Username.Trim() : gmail.SenderEmail.Trim();
        var senderName = string.IsNullOrWhiteSpace(gmail.SenderName) ? "VidPulse" : gmail.SenderName.Trim();
        var cleanAppPassword = gmail.AppPassword.Replace(" ", string.Empty).Trim();

        try
        {
            using var msg = new MailMessage
            {
                From = new MailAddress(senderEmail, senderName),
                Subject = subject,
                Body = htmlContent,
                IsBodyHtml = true
            };
            msg.To.Add(new MailAddress(toEmail.Trim(), string.IsNullOrWhiteSpace(toName) ? toEmail.Trim() : toName.Trim()));

            if (_smtpSender is not null)
            {
                await _smtpSender(gmail, msg, ct);
            }
            else
            {
                using var smtp = new SmtpClient(gmail.Host, gmail.Port)
                {
                    EnableSsl = true,
                    DeliveryMethod = SmtpDeliveryMethod.Network,
                    UseDefaultCredentials = false,
                    Credentials = new NetworkCredential(gmail.Username.Trim(), cleanAppPassword),
                    Timeout = 15_000
                };
                await smtp.SendMailAsync(msg, ct);
            }

            var messageId = $"<gmail-{Guid.NewGuid():N}@vidpulse>";
            _logger.LogInformation("Gmail SMTP email '{Subject}' sent to {Recipient} (messageId={MessageId})", subject, toEmail, messageId);
            return new EmailSendResult(true, "GmailSMTP", MessageId: messageId);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed sending Gmail SMTP email '{Subject}' to {Recipient}", subject, toEmail);
            return new EmailSendResult(false, "GmailSMTP", Error: ex.Message);
        }
    }

    private static string BuildLayout(
        string preheader,
        string headline,
        string bodyHtml,
        string actionUrl,
        string actionLabel,
        string footerNote)
    {
        var safePreheader = WebUtility.HtmlEncode(preheader);
        var safeUrl = WebUtility.HtmlEncode(actionUrl);
        var safeFooter = WebUtility.HtmlEncode(footerNote);

        return $"""
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width,initial-scale=1" />
              <title>{headline}</title>
            </head>
            <body style="margin:0;padding:0;background-color:#09090b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
              <div style="display:none;max-height:0;overflow:hidden;opacity:0;">{safePreheader}</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#09090b;padding:32px 16px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#18181b;border:1px solid #27272a;border-radius:16px;overflow:hidden;">
                      <tr>
                        <td style="padding:24px 28px;border-bottom:1px solid #27272a;">
                          <span style="display:inline-block;background:#dc2626;color:#ffffff;font-weight:800;font-size:13px;padding:6px 10px;border-radius:8px;letter-spacing:0.3px;">&#9654; VidPulse</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:28px;">
                          <h1 style="margin:0 0 16px;color:#ffffff;font-size:22px;font-weight:700;line-height:1.3;">{headline}</h1>
                          {bodyHtml}
                          <table role="presentation" cellspacing="0" cellpadding="0">
                            <tr>
                              <td style="border-radius:10px;background-color:#dc2626;">
                                <a href="{safeUrl}" target="_blank" style="display:inline-block;padding:12px 24px;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;">{actionLabel}</a>
                              </td>
                            </tr>
                          </table>
                          <p style="margin:20px 0 0;color:#71717a;font-size:12px;word-break:break-all;">
                            Or copy this link: <a href="{safeUrl}" style="color:#f87171;">{safeUrl}</a>
                          </p>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:18px 28px;background-color:#111113;border-top:1px solid #27272a;color:#71717a;font-size:12px;line-height:1.5;">
                          {safeFooter}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """;
    }
}

public sealed record QueuedNotificationEmail(
    string ToEmail,
    string ToName,
    string Subject,
    string Headline,
    string BodyText,
    string ActionUrl,
    string ActionLabel);

public interface IBackgroundEmailQueue
{
    void EnqueueNotification(QueuedNotificationEmail job);
}

public sealed class BackgroundEmailService : BackgroundService, IBackgroundEmailQueue
{
    private readonly Channel<QueuedNotificationEmail> _channel =
        Channel.CreateBounded<QueuedNotificationEmail>(new BoundedChannelOptions(250)
        {
            FullMode = BoundedChannelFullMode.DropOldest
        });

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<BackgroundEmailService> _logger;

    public BackgroundEmailService(IServiceScopeFactory scopeFactory, ILogger<BackgroundEmailService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    public void EnqueueNotification(QueuedNotificationEmail job)
    {
        _channel.Writer.TryWrite(job);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var job in _channel.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var emailService = scope.ServiceProvider.GetRequiredService<IEmailService>();
                await emailService.SendNotificationAsync(
                    job.ToEmail,
                    job.ToName,
                    job.Subject,
                    job.Headline,
                    job.BodyText,
                    job.ActionUrl,
                    job.ActionLabel,
                    stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Background Brevo email dispatch failed for {Recipient}", job.ToEmail);
            }
        }
    }
}
