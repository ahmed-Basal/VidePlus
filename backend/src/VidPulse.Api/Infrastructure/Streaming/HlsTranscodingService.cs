using System.Diagnostics;
using System.Threading.Channels;
using Microsoft.EntityFrameworkCore;
using VidPulse.Api.Common;
using VidPulse.Api.Infrastructure.Data;
using VidPulse.Api.Infrastructure.Storage;

namespace VidPulse.Api.Infrastructure.Streaming;

public interface IHlsTranscodeQueue
{
    void Enqueue(int videoId);
}

public sealed class HlsTranscodingService : BackgroundService, IHlsTranscodeQueue
{
    private readonly System.Threading.Channels.Channel<int> _queue =
        System.Threading.Channels.Channel.CreateBounded<int>(
            new BoundedChannelOptions(100) { FullMode = BoundedChannelFullMode.Wait });

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<HlsTranscodingService> _logger;
    private readonly Lazy<bool> _ffmpegAvailable;

    public HlsTranscodingService(
        IServiceScopeFactory scopeFactory,
        IWebHostEnvironment env,
        ILogger<HlsTranscodingService> logger)
    {
        _scopeFactory = scopeFactory;
        _env = env;
        _logger = logger;
        _ffmpegAvailable = new Lazy<bool>(ProbeFfmpeg);
    }

    private bool ProbeFfmpeg()
    {
        try
        {
            using var proc = Process.Start(new ProcessStartInfo("ffmpeg", "-version")
            {
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false,
                CreateNoWindow = true
            });
            if (proc == null) return false;
            proc.WaitForExit(3000);
            return proc.ExitCode == 0;
        }
        catch
        {
            _logger.LogInformation("FFmpeg not found on host; uploaded videos will stream directly via HTTP 206 byte-range.");
            return false;
        }
    }

    public void Enqueue(int videoId)
    {
        if (!_queue.Writer.TryWrite(videoId))
        {
            _logger.LogWarning("HLS transcode queue is full; video {VideoId} was skipped.", videoId);
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await RecoverStuckProcessingVideosAsync(stoppingToken);

        await foreach (var videoId in _queue.Reader.ReadAllAsync(stoppingToken))
        {
            try
            {
                await TranscodeVideoAsync(videoId, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Unhandled error transcoding video {VideoId} to HLS.", videoId);
            }
        }
    }

    private async Task RecoverStuckProcessingVideosAsync(CancellationToken ct)
    {
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var stuckIds = await db.Videos.AsNoTracking()
                .Where(v => v.HlsStatus == "Processing")
                .Select(v => v.Id)
                .ToListAsync(ct);

            if (stuckIds.Count == 0) return;

            if (!_ffmpegAvailable.Value)
            {
                await db.Videos
                    .Where(v => v.HlsStatus == "Processing")
                    .ExecuteUpdateAsync(s => s.SetProperty(v => v.HlsStatus, "Direct"), ct);
                return;
            }

            foreach (var id in stuckIds)
            {
                Enqueue(id);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not recover stuck HLS processing videos on startup.");
        }
    }

    private async Task TranscodeVideoAsync(int videoId, CancellationToken ct)
    {
        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var storage = scope.ServiceProvider.GetRequiredService<IMediaStorageService>();

        var video = await db.Videos.FirstOrDefaultAsync(v => v.Id == videoId, ct);
        if (video == null || YouTubeHelper.IsYouTubeUrl(video.VideoUrl)) return;

        if (!_ffmpegAvailable.Value)
        {
            video.HlsStatus = "Direct";
            await db.SaveChangesAsync(ct);
            return;
        }

        string? tempInput = null;
        try
        {
            var webRoot = _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");
            string inputPath;

            if (video.VideoUrl.StartsWith("/uploads/", StringComparison.OrdinalIgnoreCase))
            {
                var rel = video.VideoUrl.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                inputPath = Path.Combine(webRoot, rel);
                if (!File.Exists(inputPath))
                {
                    await MarkFailedAsync(db, video, ct);
                    return;
                }
            }
            else
            {
                var opened = await storage.OpenReadAsync(video.VideoUrl, ct);
                if (opened == null)
                {
                    await MarkFailedAsync(db, video, ct);
                    return;
                }

                tempInput = Path.Combine(Path.GetTempPath(), $"vidpulse_hls_{videoId}_{Guid.NewGuid():N}.mp4");
                await using (opened.Value.Stream)
                await using (var fs = File.Create(tempInput))
                {
                    await opened.Value.Stream.CopyToAsync(fs, ct);
                }
                inputPath = tempInput;
            }

            var isPrivateVideo = string.Equals(video.Visibility, VideoVisibilities.WorkspaceOnly, StringComparison.OrdinalIgnoreCase);
            var hlsRoot = isPrivateVideo
                ? Path.Combine(_env.ContentRootPath, "private_hls")
                : Path.Combine(webRoot, "hls");
            var outDir = Path.Combine(hlsRoot, videoId.ToString());
            Directory.CreateDirectory(outDir);

            var ok360 = await RunFfmpegRenditionAsync(inputPath, outDir, "360p", 360, "800k", "856k", "1200k", "96k", ct);
            var ok720 = await RunFfmpegRenditionAsync(inputPath, outDir, "720p", 720, "2200k", "2354k", "3300k", "128k", ct);

            if (!ok360 && !ok720)
            {
                await MarkFailedAsync(db, video, ct);
                return;
            }

            var manifestLines = new List<string> { "#EXTM3U", "#EXT-X-VERSION:3" };
            if (ok360)
            {
                manifestLines.Add("#EXT-X-STREAM-INF:BANDWIDTH=896000,RESOLUTION=640x360");
                manifestLines.Add("360p.m3u8");
            }
            if (ok720)
            {
                manifestLines.Add("#EXT-X-STREAM-INF:BANDWIDTH=2328000,RESOLUTION=1280x720");
                manifestLines.Add("720p.m3u8");
            }

            await File.WriteAllLinesAsync(Path.Combine(outDir, "master.m3u8"), manifestLines, ct);

            video.HlsManifestUrl = $"/api/videos/{videoId}/hls/master.m3u8";
            video.HlsStatus = "Ready";
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "HLS transcode failed for video {VideoId}.", videoId);
            await MarkFailedAsync(db, video, ct);
        }
        finally
        {
            if (tempInput != null && File.Exists(tempInput))
            {
                try { File.Delete(tempInput); } catch { /* ignore */ }
            }
        }
    }

    private async Task<bool> RunFfmpegRenditionAsync(
        string inputPath,
        string outDir,
        string label,
        int height,
        string videoBitrate,
        string maxRate,
        string bufSize,
        string audioBitrate,
        CancellationToken ct)
    {
        var psi = new ProcessStartInfo("ffmpeg")
        {
            RedirectStandardOutput = false,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true
        };

        foreach (var arg in new[]
        {
            "-y",
            "-i", inputPath,
            "-vf", $"scale=-2:{height}",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-b:v", videoBitrate,
            "-maxrate", maxRate,
            "-bufsize", bufSize,
            "-c:a", "aac",
            "-b:a", audioBitrate,
            "-hls_time", "4",
            "-hls_playlist_type", "vod",
            "-hls_segment_filename", Path.Combine(outDir, $"{label}_%03d.ts"),
            Path.Combine(outDir, $"{label}.m3u8")
        })
        {
            psi.ArgumentList.Add(arg);
        }

        using var proc = Process.Start(psi);
        if (proc == null) return false;

        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromMinutes(3));

        var stderrTask = proc.StandardError.ReadToEndAsync(timeoutCts.Token);
        try
        {
            await proc.WaitForExitAsync(timeoutCts.Token);
        }
        catch (OperationCanceledException)
        {
            try
            {
                if (!proc.HasExited) proc.Kill(entireProcessTree: true);
            }
            catch { /* ignore */ }
            _logger.LogWarning("ffmpeg {Label} timed out or was canceled and terminated.", label);
            return false;
        }

        var stderr = await stderrTask;

        if (proc.ExitCode != 0)
        {
            _logger.LogWarning("ffmpeg {Label} failed (exit {Code}): {Err}", label, proc.ExitCode, stderr);
            return false;
        }

        return true;
    }

    private static async Task MarkFailedAsync(AppDbContext db, Video video, CancellationToken ct)
    {
        video.HlsStatus = "Failed";
        await db.SaveChangesAsync(ct);
    }
}
