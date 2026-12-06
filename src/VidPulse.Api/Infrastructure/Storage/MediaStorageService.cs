using System.Security.Cryptography;
using Azure.Identity;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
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
    Task<string?> UploadVideoAsync(IFormFile file, CancellationToken ct = default);
    Task<(Stream Stream, string ContentType)?> OpenReadAsync(string videoUrl, CancellationToken ct = default);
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
        UploadInternalAsync(file, isVideo: false, ct);

    public Task<string?> UploadVideoAsync(IFormFile file, CancellationToken ct = default) =>
        UploadInternalAsync(file, isVideo: true, ct);

    public async Task<(Stream Stream, string ContentType)?> OpenReadAsync(string videoUrl, CancellationToken ct = default)
    {
        if (videoUrl.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
        {
            var rel = videoUrl.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
            var fullPath = Path.Combine(_env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"), rel);
            if (File.Exists(fullPath))
            {
                return (new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read), "video/mp4");
            }
        }

        if (_blobClient != null && Uri.TryCreate(videoUrl, UriKind.Absolute, out var uri) && uri.Host.Contains(".blob.core.windows.net", StringComparison.OrdinalIgnoreCase))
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

    private async Task<string?> UploadInternalAsync(IFormFile file, bool isVideo, CancellationToken ct)
    {
        if (file == null || file.Length == 0) return null;

        var hash = await ComputeSha256Async(file, ct);
        var ext = Path.GetExtension(file.FileName);
        var containerName = isVideo ? _blobSettings.VideosContainer : _blobSettings.ThumbnailsContainer;

        if (_blobClient != null)
        {
            try
            {
                var container = _blobClient.GetBlobContainerClient(containerName);
                await container.CreateIfNotExistsAsync(PublicAccessType.Blob, cancellationToken: ct);

                var blob = container.GetBlobClient($"{hash}{ext}");
                if (!await blob.ExistsAsync(ct))
                {
                    await using var s = file.OpenReadStream();
                    await blob.UploadAsync(s, new BlobUploadOptions
                    {
                        HttpHeaders = new BlobHttpHeaders { ContentType = file.ContentType }
                    }, ct);
                }

                return blob.Uri.ToString();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Azure Blob upload failed for {Container}; falling back.", containerName);
            }
        }

        if (_cloudinary != null)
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
        var dir = Path.Combine(_env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"), "uploads", sub);
        Directory.CreateDirectory(dir);
        var fileName = $"{hash}{ext}";
        var full = Path.Combine(dir, fileName);
        await using (var fs = new FileStream(full, FileMode.Create))
        {
            await file.CopyToAsync(fs, ct);
        }

        return $"/uploads/{sub}/{fileName}";
    }

    private static async Task<string> ComputeSha256Async(IFormFile file, CancellationToken ct)
    {
        await using var stream = file.OpenReadStream();
        var hash = await SHA256.HashDataAsync(stream, ct);
        return Convert.ToHexStringLower(hash);
    }
}
