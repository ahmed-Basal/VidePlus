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
    public DbSet<CommentLike> CommentLikes => Set<CommentLike>();
    public DbSet<LikeDislike> LikesDislikes => Set<LikeDislike>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<WatchHistory> WatchHistories => Set<WatchHistory>();
    public DbSet<Playlist> Playlists => Set<Playlist>();
    public DbSet<PlaylistVideo> PlaylistVideos => Set<PlaylistVideo>();
    public DbSet<Workspace> Workspaces => Set<Workspace>();
    public DbSet<WorkspaceMember> WorkspaceMembers => Set<WorkspaceMember>();
    public DbSet<WorkspaceInvite> WorkspaceInvites => Set<WorkspaceInvite>();
    public DbSet<ProcessedWebhookEvent> ProcessedWebhookEvents => Set<ProcessedWebhookEvent>();
    public DbSet<WorkspaceAuditLog> WorkspaceAuditLogs => Set<WorkspaceAuditLog>();
    public DbSet<CourseCertificate> CourseCertificates => Set<CourseCertificate>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        var isPostgres = Database.IsNpgsql();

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
            entity.HasIndex(c => c.AppUserId).IsUnique();
            entity.HasIndex(c => c.Handle)
                .IsUnique()
                .HasDatabaseName("UX_Channals_Handle")
                .HasFilter(isPostgres ? "\"Handle\" IS NOT NULL" : "[Handle] IS NOT NULL");
        });

        builder.Entity<Video>(entity =>
        {
            entity.ToTable("videos");
            entity.HasIndex(v => v.CreatedAt);
            entity.HasIndex(v => v.Views);
            entity.HasIndex(v => new { v.Visibility, v.WorkspaceId });
            entity.HasOne(v => v.Category)
                .WithMany()
                .HasForeignKey(v => v.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(v => v.Channel)
                .WithMany(c => c.Videos)
                .HasForeignKey(v => v.ChannelId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(v => v.Workspace)
                .WithMany(w => w.Videos)
                .HasForeignKey(v => v.WorkspaceId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<Category>(entity =>
        {
            entity.ToTable("Categories");
            entity.HasIndex(c => c.Name).IsUnique();
        });

        builder.Entity<LikeDislike>(entity =>
        {
            entity.ToTable("LikesDislikes");
            entity.HasKey(l => new { l.AppUserId, l.VideoId });
            entity.HasIndex(l => l.VideoId);
            entity.HasIndex(l => new { l.AppUserId, l.like, l.CreatedAtUtc });
        });

        builder.Entity<Comment>(entity =>
        {
            entity.ToTable("Comments");
            entity.HasIndex(c => c.VideoId);
            entity.HasIndex(c => new { c.VideoId, c.ParentCommentId, c.IsPinned, c.PostAt });
            entity.HasOne(c => c.Video)
                .WithMany()
                .HasForeignKey(c => c.VideoId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(c => c.ParentComment)
                .WithMany(c => c.Replies)
                .HasForeignKey(c => c.ParentCommentId)
                .OnDelete(DeleteBehavior.NoAction);
        });

        builder.Entity<CommentLike>(entity =>
        {
            entity.ToTable("CommentLikes");
            entity.HasKey(cl => new { cl.AppUserId, cl.CommentId });
            entity.HasIndex(cl => cl.CommentId);
            entity.HasOne(cl => cl.Comment)
                .WithMany(c => c.Likes)
                .HasForeignKey(cl => cl.CommentId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<RefreshToken>(entity =>
        {
            entity.ToTable("RefreshTokens");
            entity.HasIndex(r => r.TokenHash).IsUnique();
            entity.HasIndex(r => r.UserId);
            entity.HasIndex(r => r.ExpiresAtUtc);
            entity.HasIndex(r => r.FamilyId);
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
            entity.HasIndex(p => new { p.WorkspaceId, p.IsCourse });
            entity.HasIndex(p => p.AppUserId)
                .IsUnique()
                .HasDatabaseName("UX_Playlists_AppUserId_WatchLater")
                .HasFilter(isPostgres ? "\"IsWatchLater\" = TRUE" : "[IsWatchLater] = 1");
            entity.HasOne(p => p.Workspace)
                .WithMany(w => w.Courses)
                .HasForeignKey(p => p.WorkspaceId)
                .OnDelete(DeleteBehavior.Restrict);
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

        builder.Entity<Workspace>(entity =>
        {
            entity.ToTable("Workspaces");
            entity.HasIndex(w => w.Slug).IsUnique();
            entity.HasIndex(w => w.OwnerUserId);
            entity.HasOne(w => w.Owner)
                .WithMany()
                .HasForeignKey(w => w.OwnerUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<WorkspaceMember>(entity =>
        {
            entity.ToTable("WorkspaceMembers");
            entity.HasKey(m => new { m.WorkspaceId, m.AppUserId });
            entity.HasIndex(m => m.AppUserId);
            entity.HasOne(m => m.Workspace)
                .WithMany(w => w.Members)
                .HasForeignKey(m => m.WorkspaceId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(m => m.User)
                .WithMany()
                .HasForeignKey(m => m.AppUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<WorkspaceInvite>(entity =>
        {
            entity.ToTable("WorkspaceInvites");
            entity.HasIndex(i => i.TokenHash).IsUnique();
            entity.HasIndex(i => new { i.WorkspaceId, i.ExpiresAtUtc });
            entity.HasOne(i => i.Workspace)
                .WithMany(w => w.Invites)
                .HasForeignKey(i => i.WorkspaceId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(i => i.CreatedBy)
                .WithMany()
                .HasForeignKey(i => i.CreatedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        builder.Entity<ProcessedWebhookEvent>(entity =>
        {
            entity.ToTable("ProcessedWebhookEvents");
            entity.HasKey(e => e.EventId);
            entity.HasIndex(e => e.ProcessedAtUtc);
        });

        builder.Entity<WorkspaceAuditLog>(entity =>
        {
            entity.ToTable("WorkspaceAuditLogs");
            entity.HasIndex(l => new { l.WorkspaceId, l.CreatedAtUtc });
            entity.HasOne(l => l.Workspace)
                .WithMany()
                .HasForeignKey(l => l.WorkspaceId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        builder.Entity<CourseCertificate>(entity =>
        {
            entity.ToTable("CourseCertificates");
            entity.HasIndex(c => c.CertificateCode).IsUnique();
            entity.HasIndex(c => new { c.CourseId, c.AppUserId }).IsUnique();
            entity.HasOne(c => c.Workspace)
                .WithMany()
                .HasForeignKey(c => c.WorkspaceId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(c => c.Course)
                .WithMany()
                .HasForeignKey(c => c.CourseId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(c => c.User)
                .WithMany()
                .HasForeignKey(c => c.AppUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });
    }
}
