namespace youtube.Modules.Videos.Services
{
    public class AzureBlobSettings
    {
        public string ServiceUri { get; set; }
        public string ConnectionString { get; set; }
        public string ThumbnailsContainer { get; set; } = "vidpulse-thumbnails";
        public string VideosContainer { get; set; } = "vidpulse-videos";
    }
}
