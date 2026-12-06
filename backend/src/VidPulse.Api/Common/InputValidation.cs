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

    public static bool IsValidEmail(string? email) =>
        !string.IsNullOrWhiteSpace(email) && MailAddress.TryCreate(email.Trim(), out _);

    public static bool IsValidUsername(string? username) =>
        !string.IsNullOrWhiteSpace(username) && UsernameRegex().IsMatch(username.Trim());

    public static bool IsSafeMediaUrl(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return false;
        var trimmed = url.Trim();
        if (trimmed.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
        {
            return !trimmed.Contains("..", StringComparison.Ordinal);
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
