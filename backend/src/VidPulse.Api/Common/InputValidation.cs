using System.Net.Mail;
using System.Text.RegularExpressions;

namespace VidPulse.Api.Common;

public static partial class InputValidation
{
    private static readonly HashSet<string> AllowedVideoExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".mp4", ".webm", ".mov", ".mkv"
    };

    private static readonly HashSet<string> AllowedImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    };

    public const long MaxVideoBytes = 104_857_600; // 100 MB
    public const long MaxImageBytes = 5_242_880;   // 5 MB

    [GeneratedRegex("^[a-zA-Z0-9_]{3,30}$")]
    private static partial Regex UsernameRegex();

    [GeneratedRegex("^[a-z0-9][a-z0-9._-]{2,29}$")]
    private static partial Regex ChannelHandleRegex();

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonSlugRegex();

    [GeneratedRegex("^private://videos/[a-f0-9]{64}\\.(mp4|webm|mov|mkv)$", RegexOptions.IgnoreCase)]
    private static partial Regex PrivateVideoUrlRegex();

    public static bool IsValidEmail(string? email) =>
        !string.IsNullOrWhiteSpace(email) && MailAddress.TryCreate(email.Trim(), out _);

    public static bool IsValidUsername(string? username) =>
        !string.IsNullOrWhiteSpace(username) && UsernameRegex().IsMatch(username.Trim());

    public static string NormalizeHandle(string raw) =>
        raw.Trim().TrimStart('@').ToLowerInvariant();

    public static bool IsValidChannelHandle(string? handle)
    {
        if (string.IsNullOrWhiteSpace(handle)) return false;
        var norm = NormalizeHandle(handle);
        return ChannelHandleRegex().IsMatch(norm);
    }

    public static string SlugifyHandle(string source)
    {
        var lower = (source ?? string.Empty).Trim().ToLowerInvariant();
        var slug = NonSlugRegex().Replace(lower, "-").Trim('-');
        if (slug.Length < 3) slug = $"channel-{slug}".Trim('-');
        if (slug.Length < 3) slug = "vidpulse-creator";
        return slug.Length > 26 ? slug[..26].TrimEnd('-') : slug;
    }

    public static string SlugifyWorkspace(string source)
    {
        var lower = (source ?? string.Empty).Trim().ToLowerInvariant();
        var slug = NonSlugRegex().Replace(lower, "-").Trim('-');
        if (slug.Length < 3) slug = $"workspace-{slug}".Trim('-');
        if (slug.Length < 3) slug = "vidpulse-workspace";
        return slug.Length > 48 ? slug[..48].TrimEnd('-') : slug;
    }

    public static bool IsAllowedVideoExtension(string? ext) =>
        !string.IsNullOrWhiteSpace(ext) && AllowedVideoExtensions.Contains(ext.Trim());

    public static bool IsAllowedImageExtension(string? ext) =>
        !string.IsNullOrWhiteSpace(ext) && AllowedImageExtensions.Contains(ext.Trim());

    public static bool IsPrivateMediaUrl(string? url, string? privateBlobContainer = null)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        var trimmed = url.Trim();
        if (trimmed.StartsWith("private://", StringComparison.OrdinalIgnoreCase))
            return true;

        var container = string.IsNullOrWhiteSpace(privateBlobContainer)
            ? "vidpulse-private-videos"
            : privateBlobContainer.Trim().Trim('/');

        if (Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) &&
            uri.Host.EndsWith(".blob.core.windows.net", StringComparison.OrdinalIgnoreCase))
        {
            var segments = uri.AbsolutePath.TrimStart('/').Split('/', 2);
            if (segments.Length >= 1 && string.Equals(segments[0], container, StringComparison.OrdinalIgnoreCase))
                return true;
        }

        return false;
    }

    public static bool IsSafeMediaUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        var trimmed = url.Trim();
        if (trimmed.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
        {
            return !trimmed.Contains("..", StringComparison.Ordinal);
        }

        if (PrivateVideoUrlRegex().IsMatch(trimmed))
        {
            return true;
        }

        return Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) &&
               (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
    }

    public static async Task<(bool Valid, string? Error)> ValidateUploadedFileAsync(
        IFormFile? file,
        bool isVideo,
        CancellationToken ct = default)
    {
        if (file == null || file.Length == 0)
        {
            return (false, "No file uploaded.");
        }

        var maxBytes = isVideo ? MaxVideoBytes : MaxImageBytes;
        if (file.Length > maxBytes)
        {
            return (false, isVideo
                ? "Video exceeds maximum allowed size (100 MB)."
                : "Image exceeds maximum allowed size (5 MB).");
        }

        var ext = Path.GetExtension(file.FileName);
        var allowed = isVideo ? AllowedVideoExtensions : AllowedImageExtensions;
        if (string.IsNullOrWhiteSpace(ext) || !allowed.Contains(ext))
        {
            return (false, $"Unsupported file extension '{ext}'.");
        }

        var header = new byte[12];
        await using var stream = file.OpenReadStream();
        var read = await stream.ReadAsync(header.AsMemory(0, 12), ct);
        if (read < 4)
        {
            return (false, "File is too small or corrupted.");
        }

        var magicValid = isVideo ? HasValidVideoSignature(header, read) : HasValidImageSignature(header, read);
        return magicValid
            ? (true, null)
            : (false, "File content does not match an allowed media format.");
    }

    private static bool HasValidVideoSignature(byte[] b, int len)
    {
        // ISO BMFF / MP4 / MOV: 'ftyp' at bytes 4..7
        if (len >= 8 && b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p')
            return true;

        // EBML / WebM / MKV: 1A 45 DF A3
        if (b[0] == 0x1A && b[1] == 0x45 && b[2] == 0xDF && b[3] == 0xA3)
            return true;

        return false;
    }

    private static bool HasValidImageSignature(byte[] b, int len)
    {
        // JPEG: FF D8 FF
        if (b[0] == 0xFF && b[1] == 0xD8 && b[2] == 0xFF)
            return true;

        // PNG: 89 50 4E 47
        if (b[0] == 0x89 && b[1] == 0x50 && b[2] == 0x4E && b[3] == 0x47)
            return true;

        // GIF: GIF8
        if (b[0] == 'G' && b[1] == 'I' && b[2] == 'F' && b[3] == '8')
            return true;

        // WebP: RIFF....WEBP
        if (len >= 12 &&
            b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' &&
            b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P')
            return true;

        return false;
    }
}
