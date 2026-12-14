using System.Security.Cryptography;
using System.Text;

namespace VidPulse.Api.Infrastructure.Streaming;

public interface IPlaybackTokenService
{
    (string Signature, long ExpiresUnix) CreateToken(int videoId, int userId, TimeSpan ttl);
    bool ValidateToken(int videoId, int userId, long expiresUnix, string? signature);
}

public sealed class PlaybackTokenService : IPlaybackTokenService
{
    private readonly byte[] _key;

    public PlaybackTokenService(IConfiguration config)
    {
        var jwtSecret = config["Jwt:Secret"]
            ?? throw new InvalidOperationException("Jwt:Secret is required for PlaybackTokenService.");
        _key = SHA256.HashData(Encoding.UTF8.GetBytes($"{jwtSecret}|VidPulse.PlaybackGrant.v1"));
    }

    public (string Signature, long ExpiresUnix) CreateToken(int videoId, int userId, TimeSpan ttl)
    {
        var expiresUnix = DateTimeOffset.UtcNow.Add(ttl).ToUnixTimeSeconds();
        var sig = ComputeSignature(videoId, userId, expiresUnix);
        return (sig, expiresUnix);
    }

    public bool ValidateToken(int videoId, int userId, long expiresUnix, string? signature)
    {
        if (videoId <= 0 || userId <= 0 || string.IsNullOrWhiteSpace(signature))
            return false;

        if (expiresUnix <= DateTimeOffset.UtcNow.ToUnixTimeSeconds())
            return false;

        var expected = ComputeSignature(videoId, userId, expiresUnix);
        var expectedBytes = Encoding.UTF8.GetBytes(expected);
        var actualBytes = Encoding.UTF8.GetBytes(signature.Trim());
        return expectedBytes.Length == actualBytes.Length &&
               CryptographicOperations.FixedTimeEquals(expectedBytes, actualBytes);
    }

    private string ComputeSignature(int videoId, int userId, long expiresUnix)
    {
        var payload = Encoding.UTF8.GetBytes($"{videoId}:{userId}:{expiresUnix}");
        var mac = HMACSHA256.HashData(_key, payload);
        return Convert.ToHexStringLower(mac);
    }
}
