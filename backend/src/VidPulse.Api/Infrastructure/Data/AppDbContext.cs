using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace VidPulse.Api.Infrastructure.Data;

public class AppDbContext : IdentityDbContext<AppUser, AppRole, int>
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<Channel> Channels => Set<Channel>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Video> Videos => Set<Video>();
    public DbSet<Comment> Comments => Set<Comment>();
    public DbSet<LikeDislike> LikesDislikes => Set<LikeDislike>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<WatchHistory> WatchHistories => Set<WatchHistory>();
    public DbSet<Playlist> Playlists => Set<Playlist>();
    public DbSet<PlaylistVideo> PlaylistVideos => Set<PlaylistVideo>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);

        builder.Entity<Subscription>(entity =>
        {
            entity.ToTable("Subscriptions");
            entity.HasKey(s => new { s.AppUserId, s.ChannalId });
            entity.HasOne(s => s.Channel)
                .WithMany(c => c.Subscriptions)
                .HasForeignKey(s => s.ChannalId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<Channel>(entity =>
        {
            entity.ToTable("Channals");
        });

        builder.Entity<Video>(entity =>
        {
            entity.ToTable("videos");
            entity.HasOne(v => v.Category)
                .WithMany()
                .HasForeignKey(v => v.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(v => v.Channel)
                .WithMany(c => c.Videos)
                .HasForeignKey(v => v.ChannelId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<Category>(entity =>
        {
            entity.ToTable("Categories");
        });

        builder.Entity<LikeDislike>(entity =>
        {
            entity.ToTable("LikesDislikes");
            entity.HasKey(l => new { l.AppUserId, l.VideoId });
        });

        builder.Entity<Comment>(entity =>
        {
            entity.ToTable("Comments");
        });

        builder.Entity<RefreshToken>(entity =>
        {
            entity.ToTable("RefreshTokens");
            entity.HasIndex(r => r.TokenHash).IsUnique();
            entity.HasIndex(r => r.UserId);
        });

        builder.Entity<Notification>(entity =>
        {
            entity.ToTable("Notifications");
            entity.HasIndex(n => new { n.RecipientUserId, n.IsRead, n.CreatedAtUtc });
        });

        builder.Entity<WatchHistory>(entity =>
        {
            entity.ToTable("WatchHistories");
            entity.HasKey(w => new { w.AppUserId, w.VideoId });
            entity.HasIndex(w => new { w.AppUserId, w.WatchedAtUtc });
            entity.HasOne(w => w.Video)
                .WithMany()
                .HasForeignKey(w => w.VideoId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<Playlist>(entity =>
        {
            entity.ToTable("Playlists");
            entity.HasIndex(p => new { p.AppUserId, p.IsWatchLater });
        });

        builder.Entity<PlaylistVideo>(entity =>
        {
            entity.ToTable("PlaylistVideos");
            entity.HasKey(pv => new { pv.PlaylistId, pv.VideoId });
            entity.HasOne(pv => pv.Playlist)
                .WithMany(p => p.Videos)
                .HasForeignKey(pv => pv.PlaylistId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(pv => pv.Video)
                .WithMany()
                .HasForeignKey(pv => pv.VideoId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }
}
