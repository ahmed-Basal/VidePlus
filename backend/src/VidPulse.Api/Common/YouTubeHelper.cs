using System.Text.RegularExpressions;

namespace VidPulse.Api.Common;

public static class YouTubeHelper
{
    private static readonly Regex YouTubeRegex = new(
        @"(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public static bool IsYouTubeUrl(string? url) =>
        !string.IsNullOrWhiteSpace(url) && YouTubeRegex.IsMatch(url.Trim());

    public static string? ExtractVideoId(string? url)
    {
        if (string.IsNullOrWhiteSpace(url)) return null;
        var trimmed = url.Trim();
        var match = YouTubeRegex.Match(trimmed);
        if (match.Success && match.Groups.Count > 1) return match.Groups[1].Value;
        return trimmed.Length == 11 && Regex.IsMatch(trimmed, @"^[a-zA-Z0-9_-]{11}$") ? trimmed : null;
    }

    public static string GetWatchUrl(string urlOrId)
    {
        var id = ExtractVideoId(urlOrId);
        return string.IsNullOrEmpty(id) ? urlOrId : $"https://www.youtube.com/watch?v={id}";
    }

    public static string? GetEmbedUrl(string? urlOrId)
    {
        var id = ExtractVideoId(urlOrId);
        return string.IsNullOrEmpty(id) ? null : $"https://www.youtube-nocookie.com/embed/{id}?rel=0&modestbranding=1";
    }

    public static string? GetThumbnailUrl(string? urlOrId)
    {
        var id = ExtractVideoId(urlOrId);
        return string.IsNullOrEmpty(id) ? null : $"https://img.youtube.com/vi/{id}/hqdefault.jpg";
    }
}
