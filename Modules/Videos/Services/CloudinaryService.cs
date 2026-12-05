using System;
using System.IO;
using System.Threading.Tasks;
using Azure.Identity;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using CloudinaryDotNet;
using CloudinaryDotNet.Actions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace youtube.Modules.Videos.Services
{
    public interface ICloudinaryService
    {
        Task<string> UploadImageAsync(IFormFile file, string folder = "vidpulse_thumbnails");
        Task<string> UploadVideoAsync(IFormFile file, string folder = "vidpulse_videos");
    }

    public class CloudinaryService : ICloudinaryService
    {
        private readonly Cloudinary _cloudinary;
        private readonly BlobServiceClient _blobServiceClient;
        private readonly AzureBlobSettings _azureBlobSettings;
        private readonly IHashingService _hashingService;
        private readonly ILogger<CloudinaryService> _logger;

        public CloudinaryService(
            IOptions<CloudinarySettings> config,
            IOptions<AzureBlobSettings> azureBlobConfig,
            IHashingService hashingService,
            ILogger<CloudinaryService> logger)
        {
            _hashingService = hashingService;
            _logger = logger;
            _azureBlobSettings = azureBlobConfig?.Value;

            if (!string.IsNullOrWhiteSpace(_azureBlobSettings?.ServiceUri))
            {
                _blobServiceClient = new BlobServiceClient(new Uri(_azureBlobSettings.ServiceUri), new DefaultAzureCredential());
            }
            else if (!string.IsNullOrWhiteSpace(_azureBlobSettings?.ConnectionString))
            {
                _blobServiceClient = new BlobServiceClient(_azureBlobSettings.ConnectionString);
            }

            if (config != null && !string.IsNullOrEmpty(config.Value?.CloudName))
            {
                var acc = new Account(
                    config.Value.CloudName,
                    config.Value.ApiKey,
                    config.Value.ApiSecret
                );
                _cloudinary = new Cloudinary(acc);
            }
        }

        public async Task<string> UploadImageAsync(IFormFile file, string folder = "vidpulse_thumbnails")
        {
            if (file == null || file.Length == 0) return null;

            var fileHash = await _hashingService.ComputeFileHashAsync(file);

            var blobUrl = await TryUploadToAzureBlobAsync(
                file,
                _azureBlobSettings?.ThumbnailsContainer ?? "vidpulse-thumbnails",
                fileHash);
            if (!string.IsNullOrEmpty(blobUrl))
            {
                return blobUrl;
            }

            try
            {
                if (_cloudinary != null)
                {
                    await using var stream = file.OpenReadStream();
                    var uploadParams = new ImageUploadParams
                    {
                        File = new FileDescription(file.FileName, stream),
                        PublicId = $"{folder}/{fileHash}",
                        Overwrite = true
                    };

                    var result = await _cloudinary.UploadAsync(uploadParams);
                    if (result?.SecureUrl != null)
                    {
                        return result.SecureUrl.ToString();
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Cloudinary image upload failed. Falling back to local disk.");
            }

            return await SaveLocallyAsync(file, "thumbnails", fileHash);
        }

        public async Task<string> UploadVideoAsync(IFormFile file, string folder = "vidpulse_videos")
        {
            if (file == null || file.Length == 0) return null;

            var fileHash = await _hashingService.ComputeFileHashAsync(file);

            var blobUrl = await TryUploadToAzureBlobAsync(
                file,
                _azureBlobSettings?.VideosContainer ?? "vidpulse-videos",
                fileHash);
            if (!string.IsNullOrEmpty(blobUrl))
            {
                return blobUrl;
            }

            try
            {
                if (_cloudinary != null)
                {
                    await using var stream = file.OpenReadStream();
                    var uploadParams = new VideoUploadParams
                    {
                        File = new FileDescription(file.FileName, stream),
                        PublicId = $"{folder}/{fileHash}",
                        Overwrite = true
                    };

                    var result = await _cloudinary.UploadLargeAsync(uploadParams);
                    if (result?.SecureUrl != null)
                    {
                        return result.SecureUrl.ToString();
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Cloudinary video upload failed. Falling back to local disk.");
            }

            return await SaveLocallyAsync(file, "videos", fileHash);
        }

        private async Task<string> TryUploadToAzureBlobAsync(IFormFile file, string containerName, string fileHash)
        {
            if (_blobServiceClient == null) return null;

            try
            {
                var containerClient = _blobServiceClient.GetBlobContainerClient(containerName);
                await containerClient.CreateIfNotExistsAsync(PublicAccessType.Blob);

                var ext = Path.GetExtension(file.FileName);
                var blobName = $"{fileHash}{ext}";
                var blobClient = containerClient.GetBlobClient(blobName);

                if (!await blobClient.ExistsAsync())
                {
                    await using var stream = file.OpenReadStream();
                    var options = new BlobUploadOptions
                    {
                        HttpHeaders = new BlobHttpHeaders { ContentType = file.ContentType }
                    };
                    await blobClient.UploadAsync(stream, options);
                }

                return blobClient.Uri.ToString();
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Azure Blob Storage upload failed for container {Container}. Falling back to Cloudinary/local disk.", containerName);
                return null;
            }
        }

        private async Task<string> SaveLocallyAsync(IFormFile file, string subFolder, string hash)
        {
            var uploadsDir = Path.Combine(Directory.GetCurrentDirectory(), "wwwroot", "uploads", subFolder);
            if (!Directory.Exists(uploadsDir))
            {
                uploadsDir = Path.Combine(Directory.GetCurrentDirectory(), "youtube", "wwwroot", "uploads", subFolder);
            }
            Directory.CreateDirectory(uploadsDir);

            var ext = Path.GetExtension(file.FileName);
            var fileName = $"{hash}{ext}";
            var fullPath = Path.Combine(uploadsDir, fileName);

            await using (var stream = new FileStream(fullPath, FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            return $"/uploads/{subFolder}/{fileName}";
        }
    }
}
