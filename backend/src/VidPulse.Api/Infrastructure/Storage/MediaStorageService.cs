using System.Security.Cryptography;
using Azure.Identity;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Azure.Storage.Sas;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Microsoft.Extensions.Options;

namespace VidPulse.Api.Infrastructure.Storage;

public sealed class AzureBlobSettings
{
    public string? ServiceUri { get; set; }
    public string? ConnectionString { get; set; }
    public string ThumbnailsContainer { get; set; } = "vidpulse-thumbnails";
    public string VideosContainer { get; set; } = "vidpulse-videos";
    public string PrivateVideosContainer { get; set; } = "vidpulse-private-videos";
}

public sealed class CloudinarySettings
{
    public string? CloudName { get; set; }
    public string? ApiKey { get; set; }
    public string? ApiSecret { get; set; }
}

public interface IMediaStorageService
{
    Task<string?> UploadImageAsync(IFormFile file, CancellationToken ct = default);
    Task<string?> UploadVideoAsync(IFormFile file, bool isPrivate = false, CancellationToken ct = default);
    Task<(Stream Stream, string ContentType)?> OpenReadAsync(string videoUrl, CancellationToken ct = default);
    Task<string?> TryCreateBlobReadSasUrlAsync(string videoUrl, TimeSpan ttl, CancellationToken ct = default);
    Task<(string UploadUrl, string BlobUrl, DateTime ExpiresAtUtc)?> TryCreateBlobWriteSasUrlAsync(string fileExtension, TimeSpan ttl, CancellationToken ct = default);
    Task DeleteAsync(string? mediaUrl, CancellationToken ct = default);
}

public sealed class MediaStorageService : IMediaStorageService
{
    private readonly BlobServiceClient? _blobClient;
    private readonly AzureBlobSettings _blobSettings;
    private readonly Cloudinary? _cloudinary;
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<MediaStorageService> _logger;

    public MediaStorageService(
        IOptions<AzureBlobSettings> blobOptions,
        IOptions<CloudinarySettings> cloudinaryOptions,
        IWebHostEnvironment env,
        ILogger<MediaStorageService> logger)
    {
        _blobSettings = blobOptions.Value;
        _env = env;
        _logger = logger;

        if (!string.IsNullOrWhiteSpace(_blobSettings.ServiceUri))
        {
            _blobClient = new BlobServiceClient(new Uri(_blobSettings.ServiceUri), new DefaultAzureCredential());
        }
        else if (!string.IsNullOrWhiteSpace(_blobSettings.ConnectionString))
        {
            _blobClient = new BlobServiceClient(_blobSettings.ConnectionString);
        }

        var cld = cloudinaryOptions.Value;
        if (!string.IsNullOrWhiteSpace(cld.CloudName))
        {
            _cloudinary = new Cloudinary(new Account(cld.CloudName, cld.ApiKey, cld.ApiSecret));
        }
    }

    public Task<string?> UploadImageAsync(IFormFile file, CancellationToken ct = default) =>
        UploadInternalAsync(file, isVideo: false, isPrivate: false, ct);

    public Task<string?> UploadVideoAsync(IFormFile file, bool isPrivate = false, CancellationToken ct = default) =>
        UploadInternalAsync(file, isVideo: true, isPrivate, ct);

    public async Task<string?> TryCreateBlobReadSasUrlAsync(string videoUrl, TimeSpan ttl, CancellationToken ct = default)
    {
        if (_blobClient == null || string.IsNullOrWhiteSpace(_blobSettings.ServiceUri))
            return null;

        if (!Uri.TryCreate(videoUrl, UriKind.Absolute, out var uri) ||
            !uri.Host.EndsWith(".blob.core.windows.net", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        try
        {
            var segments = uri.AbsolutePath.TrimStart('/').Split('/', 2);
            if (segments.Length != 2) return null;

            var startsOn = DateTimeOffset.UtcNow.AddMinutes(-2);
            var expiresOn = DateTimeOffset.UtcNow.Add(ttl);
            var delegationKey = await _blobClient.GetUserDelegationKeyAsync(startsOn, expiresOn, ct);

            var sasBuilder = new BlobSasBuilder
            {
                BlobContainerName = segments[0],
                BlobName = segments[1],
                Resource = "b",
                StartsOn = startsOn,
                ExpiresOn = expiresOn
            };
            sasBuilder.SetPermissions(BlobSasPermissions.Read);

            var sasUri = new BlobUriBuilder(uri)
            {
                Sas = sasBuilder.ToSasQueryParameters(delegationKey.Value, _blobClient.AccountName)
            };
            return sasUri.ToUri().ToString();
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not generate Azure Blob User Delegation SAS for {Url}; falling back to signed API stream.", videoUrl);
            return null;
        }
    }

    public async Task<(string UploadUrl, string BlobUrl, DateTime ExpiresAtUtc)?> TryCreateBlobWriteSasUrlAsync(
        string fileExtension,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        if (_blobClient == null || string.IsNullOrWhiteSpace(_blobSettings.ServiceUri))
            return null;

        try
        {
            var container = _blobClient.GetBlobContainerClient(_blobSettings.PrivateVideosContainer);
            await container.CreateIfNotExistsAsync(PublicAccessType.None, cancellationToken: ct);

            var cleanExt = string.IsNullOrWhiteSpace(fileExtension) ? ".mp4" : fileExtension.Trim().ToLowerInvariant();
            var blobName = $"direct/{Guid.NewGuid():N}{cleanExt}";
            var blob = container.GetBlobClient(blobName);

            var startsOn = DateTimeOffset.UtcNow.AddMinutes(-2);
            var expiresOn = DateTimeOffset.UtcNow.Add(ttl);
            var delegationKey = await _blobClient.GetUserDelegationKeyAsync(startsOn, expiresOn, ct);

            var sasBuilder = new BlobSasBuilder
            {
                BlobContainerName = _blobSettings.PrivateVideosContainer,
                BlobName = blobName,
                Resource = "b",
                StartsOn = startsOn,
                ExpiresOn = expiresOn
            };
            sasBuilder.SetPermissions(BlobSasPermissions.Create | BlobSasPermissions.Write);

            var sasUri = new BlobUriBuilder(blob.Uri)
            {
                Sas = sasBuilder.ToSasQueryParameters(delegationKey.Value, _blobClient.AccountName)
            };

            return (sasUri.ToUri().ToString(), blob.Uri.ToString(), expiresOn.UtcDateTime);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not generate Azure Blob Write SAS; client should use API proxy upload.");
            return null;
        }
    }

    public async Task<(Stream Stream, string ContentType)?> OpenReadAsync(string videoUrl, CancellationToken ct = default)
    {
        if (videoUrl.StartsWith("private://videos/", StringComparison.OrdinalIgnoreCase))
        {
            var fileName = Path.GetFileName(videoUrl["private://videos/".Length..]);
            var privateRoot = Path.GetFullPath(Path.Combine(_env.ContentRootPath, "private_uploads", "videos"));
            var fullPath = Path.GetFullPath(Path.Combine(privateRoot, fileName));
            if (fullPath.StartsWith(privateRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
                File.Exists(fullPath))
            {
                return (new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read), GetContentTypeFromPath(fullPath));
            }
            return null;
        }

        if (videoUrl.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
        {
            var rel = videoUrl.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            var webRoot = Path.GetFullPath(_env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"));
            var fullPath = Path.GetFullPath(Path.Combine(webRoot, rel));
            if (fullPath.StartsWith(webRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
                File.Exists(fullPath))
            {
                return (new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read), GetContentTypeFromPath(fullPath));
            }
        }

        if (_blobClient != null && Uri.TryCreate(videoUrl, UriKind.Absolute, out var uri) && uri.Host.EndsWith(".blob.core.windows.net", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                var segments = uri.AbsolutePath.TrimStart('/').Split('/', 2);
                if (segments.Length == 2)
                {
                    var blob = _blobClient.GetBlobContainerClient(segments[0]).GetBlobClient(segments[1]);
                    var stream = await blob.OpenReadAsync(new BlobOpenReadOptions(false), ct);
                    var props = await blob.GetPropertiesAsync(cancellationToken: ct);
                    return (stream, props.Value.ContentType ?? "video/mp4");
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed opening Azure Blob stream for {Url}", videoUrl);
            }
        }

        return null;
    }

    public async Task DeleteAsync(string? mediaUrl, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(mediaUrl)) return;

        if (mediaUrl.StartsWith("private://videos/", StringComparison.OrdinalIgnoreCase))
        {
            var fileName = Path.GetFileName(mediaUrl["private://videos/".Length..]);
            var privateRoot = Path.GetFullPath(Path.Combine(_env.ContentRootPath, "private_uploads", "videos"));
            var fullPath = Path.GetFullPath(Path.Combine(privateRoot, fileName));
            if (fullPath.StartsWith(privateRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
                File.Exists(fullPath))
            {
                try { File.Delete(fullPath); }
                catch (Exception ex) { _logger.LogWarning(ex, "Failed deleting private local media {Path}", fullPath); }
            }
            return;
        }

        if (mediaUrl.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
        {
            var rel = mediaUrl.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            var webRoot = Path.GetFullPath(_env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"));
            var fullPath = Path.GetFullPath(Path.Combine(webRoot, rel));
            if (fullPath.StartsWith(webRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
                File.Exists(fullPath))
            {
                try { File.Delete(fullPath); }
                catch (Exception ex) { _logger.LogWarning(ex, "Failed deleting local media {Path}", fullPath); }
            }
            return;
        }

        if (_blobClient != null &&
            Uri.TryCreate(mediaUrl, UriKind.Absolute, out var uri) &&
            uri.Host.EndsWith(".blob.core.windows.net", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                var segments = uri.AbsolutePath.TrimStart('/').Split('/', 2);
                if (segments.Length == 2)
                {
                    var blob = _blobClient.GetBlobContainerClient(segments[0]).GetBlobClient(segments[1]);
                    await blob.DeleteIfExistsAsync(cancellationToken: ct);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed deleting Azure Blob {Url}", mediaUrl);
            }
            return;
        }

        if (_cloudinary != null &&
            Uri.TryCreate(mediaUrl, UriKind.Absolute, out var cldUri) &&
            cldUri.Host.EndsWith("cloudinary.com", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                var isVideo = cldUri.AbsolutePath.Contains("/video/", StringComparison.OrdinalIgnoreCase);
                var folder = isVideo ? "vidpulse_videos" : "vidpulse_thumbnails";
                var fileName = Path.GetFileNameWithoutExtension(cldUri.AbsolutePath);
                if (!string.IsNullOrWhiteSpace(fileName))
                {
                    await _cloudinary.DestroyAsync(new DeletionParams($"{folder}/{fileName}")
                    {
                        ResourceType = isVideo ? ResourceType.Video : ResourceType.Image
                    });
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed deleting Cloudinary media {Url}", mediaUrl);
            }
        }
    }

    private async Task<string?> UploadInternalAsync(IFormFile file, bool isVideo, bool isPrivate, CancellationToken ct)
    {
        if (file == null || file.Length == 0) return null;

        var hash = await ComputeSha256Async(file, ct);
        var ext = Path.GetExtension(file.FileName);
        var containerName = !isVideo
            ? _blobSettings.ThumbnailsContainer
            : isPrivate
                ? _blobSettings.PrivateVideosContainer
                : _blobSettings.VideosContainer;

        if (_blobClient != null)
        {
            try
            {
                var container = _blobClient.GetBlobContainerClient(containerName);
                var accessType = isPrivate ? PublicAccessType.None : PublicAccessType.Blob;
                await container.CreateIfNotExistsAsync(accessType, cancellationToken: ct);

                var blob = container.GetBlobClient($"{hash}{ext}");
                if (!await blob.ExistsAsync(ct))
                {
                    await using var s = file.OpenReadStream();
                    await blob.UploadAsync(s, new BlobUploadOptions
                    {
                        HttpHeaders = new BlobHttpHeaders { ContentType = GetContentTypeFromPath($"{hash}{ext}") }
                    }, ct);
                }

                return blob.Uri.ToString();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Azure Blob upload failed for {Container}; falling back.", containerName);
            }
        }

        if (!isPrivate && _cloudinary != null)
        {
            try
            {
                await using var s = file.OpenReadStream();
                if (isVideo)
                {
                    var res = await _cloudinary.UploadLargeAsync(new VideoUploadParams
                    {
                        File = new FileDescription(file.FileName, s),
                        PublicId = $"vidpulse_videos/{hash}",
                        Overwrite = true
                    });
                    if (res?.SecureUrl != null) return res.SecureUrl.ToString();
                }
                else
                {
                    var res = await _cloudinary.UploadAsync(new ImageUploadParams
                    {
                        File = new FileDescription(file.FileName, s),
                        PublicId = $"vidpulse_thumbnails/{hash}",
                        Overwrite = true
                    });
                    if (res?.SecureUrl != null) return res.SecureUrl.ToString();
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Cloudinary upload failed; falling back to local disk.");
            }
        }

        var sub = isVideo ? "videos" : "thumbnails";
        var dir = isPrivate
            ? Path.Combine(_env.ContentRootPath, "private_uploads", "videos")
            : Path.Combine(_env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"), "uploads", sub);
        Directory.CreateDirectory(dir);
        var fileName = $"{hash}{ext}";
        var full = Path.Combine(dir, fileName);
        if (!File.Exists(full))
        {
            var temp = Path.Combine(dir, $".tmp_{Guid.NewGuid():N}{ext}");
            try
            {
                await using (var fs = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                {
                    await file.CopyToAsync(fs, ct);
                }
                File.Move(temp, full, overwrite: true);
            }
            catch
            {
                if (File.Exists(temp))
                {
                    try { File.Delete(temp); } catch { /* ignore */ }
                }
                if (!File.Exists(full)) throw;
            }
        }

        return isPrivate ? $"private://videos/{fileName}" : $"/uploads/{sub}/{fileName}";
    }

    private static string GetContentTypeFromPath(string path) =>
        Path.GetExtension(path).ToLowerInvariant() switch
        {
            ".mp4" => "video/mp4",
            ".webm" => "video/webm",
            ".mov" => "video/quicktime",
            ".mkv" => "video/x-matroska",
            ".jpg" or ".jpeg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".gif" => "image/gif",
            _ => "application/octet-stream"
        };

    private static async Task<string> ComputeSha256Async(IFormFile file, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        var hash = await SHA256.HashDataAsync(stream, ct);
        return Convert.ToHexStringLower(hash);
    }
}
