using System.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using VidPulse.Api.Common;

namespace VidPulse.Api.Infrastructure.Data;

public static class DatabaseInitializer
{
    public static async Task InitializeAsync(
        AppDbContext db,
        UserManager<AppUser> userManager,
        RoleManager<AppRole> roleManager,
        bool seedDemoAccounts = true)
    {
        await EnsureSchemaAsync(db);

        foreach (var roleName in Roles.All)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                await roleManager.CreateAsync(new AppRole { Name = roleName });
            }
        }

        if (seedDemoAccounts)
        {
            await EnsureSeedUserAsync(userManager, "admin", "admin", "adminexample@gmail.com", "password123", Roles.All);
            await EnsureSeedUserAsync(userManager, "johan", "johan", "johan@gmail.com", "johan123", [Roles.User]);
            await EnsureSeedUserAsync(userManager, "mary", "mary", "mary@gmail.com", "Mary@123", [Roles.Moderator]);
        }

        foreach (var catName in new[] { "Music", "Sports", "Gaming", "News", "Movies", "Tech" })
        {
            if (!await db.Categories.AnyAsync(c => c.Name == catName))
            {
                db.Categories.Add(new Category { Name = catName });
            }
        }
        await db.SaveChangesAsync();

        var existingHandles = new HashSet<string>(
            await db.Channels.AsNoTracking()
                .Where(c => c.Handle != null)
                .Select(c => c.Handle!)
                .ToListAsync(),
            StringComparer.OrdinalIgnoreCase);

        static string ReserveUniqueHandle(string baseSource, HashSet<string> used)
        {
            var baseSlug = InputValidation.SlugifyHandle(baseSource);
            var candidate = baseSlug;
            var suffix = 2;
            while (!used.Add(candidate))
            {
                candidate = $"{baseSlug}-{suffix++}";
            }
            return candidate;
        }

        var allUsers = await userManager.Users.ToListAsync();
        foreach (var u in allUsers)
        {
            var existingChannel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == u.Id);
            if (existingChannel == null)
            {
                var channelName = u.Email switch
                {
                    "adminexample@gmail.com" => "VidPulse Official",
                    _ when u.UserName == "johan" => "Johan Gaming",
                    _ when u.UserName == "mary" => "Mary Tech Hub",
                    _ => u.Name
                };
                db.Channels.Add(new Channel
                {
                    Name = channelName,
                    Handle = ReserveUniqueHandle(channelName, existingHandles),
                    About = $"Welcome to {channelName}! Discover trending videos, engineering tutorials, and lifestyle.",
                    AppUserId = u.Id,
                    CreatedAt = DateTime.UtcNow
                });
            }
            else if (string.IsNullOrWhiteSpace(existingChannel.Handle))
            {
                existingChannel.Handle = ReserveUniqueHandle(existingChannel.Name, existingHandles);
            }
        }
        await db.SaveChangesAsync();

        var channels = await db.Channels.OrderBy(c => c.Id).ToListAsync();
        var categories = await db.Categories.ToListAsync();
        if (channels.Count == 0 || categories.Count == 0)
        {
            return;
        }
        var defaultCat = categories.First();

        var seedVideos = new[]
        {
            new {
                Title = "Last To Take Hand Off Jet, Keeps It! - MrBeast",
                Description = "I gave away a private jet to whoever held their hand on it the longest! Extreme challenge with MrBeast and the crew.",
                VideoUrl = "https://www.youtube.com/watch?v=kX3nB4PpJko",
                ThumbnailUrl = "https://img.youtube.com/vi/kX3nB4PpJko/hqdefault.jpg",
                CategoryName = "Gaming",
                Views = 18450000
            },
            new {
                Title = "Full Stack Web Development for Beginners (Full Course)",
                Description = "Learn full stack web development from scratch with HTML, CSS, JavaScript, React, Node.js, and databases in this comprehensive crash course.",
                VideoUrl = "https://www.youtube.com/watch?v=nu_pCVPKzTk",
                ThumbnailUrl = "https://img.youtube.com/vi/nu_pCVPKzTk/hqdefault.jpg",
                CategoryName = "Tech",
                Views = 4520000
            },
            new {
                Title = "COSTA RICA IN 4K 60fps HDR (ULTRA HD Wildlife)",
                Description = "Experience Costa Rica like never before in stunning 4K 60fps Ultra HD. Majestic wildlife, lush rainforests, and vibrant tropical beaches.",
                VideoUrl = "https://www.youtube.com/watch?v=LXb3EKWsInQ",
                ThumbnailUrl = "https://img.youtube.com/vi/LXb3EKWsInQ/hqdefault.jpg",
                CategoryName = "Movies",
                Views = 24900000
            },
            new {
                Title = "React Tutorial for Beginners - Learn React in 1 Hour",
                Description = "Master modern React fundamentals step by step. Components, props, state, hooks, and clean architecture.",
                VideoUrl = "https://www.youtube.com/watch?v=SqcY0GlETPk",
                ThumbnailUrl = "https://img.youtube.com/vi/SqcY0GlETPk/hqdefault.jpg",
                CategoryName = "Tech",
                Views = 3280000
            },
            new {
                Title = "Queen – Bohemian Rhapsody (Official Video Remastered)",
                Description = "The official, fully remastered 4K music video for Bohemian Rhapsody by Queen.",
                VideoUrl = "https://www.youtube.com/watch?v=fJ9rUzIMcZQ",
                ThumbnailUrl = "https://img.youtube.com/vi/fJ9rUzIMcZQ/hqdefault.jpg",
                CategoryName = "Music",
                Views = 1680000000
            },
            new {
                Title = "Luis Fonsi - Despacito ft. Daddy Yankee",
                Description = "Official music video for Despacito by Luis Fonsi featuring Daddy Yankee.",
                VideoUrl = "https://www.youtube.com/watch?v=kJQP7kiw5Fk",
                ThumbnailUrl = "https://img.youtube.com/vi/kJQP7kiw5Fk/hqdefault.jpg",
                CategoryName = "Music",
                Views = 28000000
            },
            new {
                Title = "Rick Astley - Never Gonna Give You Up (4K Remaster)",
                Description = "The iconic official video for Never Gonna Give You Up by Rick Astley, restored in 4K.",
                VideoUrl = "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                ThumbnailUrl = "https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
                CategoryName = "Music",
                Views = 1520000000
            },
            new {
                Title = "Big Buck Bunny 60fps 4K - Blender Open Movie",
                Description = "High-frame-rate 4K open-source animated short film from the Blender Institute.",
                VideoUrl = "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
                ThumbnailUrl = "https://img.youtube.com/vi/aqz-KE-bpKQ/hqdefault.jpg",
                CategoryName = "Movies",
                Views = 68400000
            },
            new {
                Title = "Solidity, Blockchain, and Smart Contract Course",
                Description = "Learn smart contract development, DeFi fundamentals, Solidity, and Web3 security in this complete developer bootcamp.",
                VideoUrl = "https://www.youtube.com/watch?v=M576WGiDBdQ",
                ThumbnailUrl = "https://img.youtube.com/vi/M576WGiDBdQ/hqdefault.jpg",
                CategoryName = "Tech",
                Views = 1890000
            },
            new {
                Title = "Fireplace Ambience – Cozy Fire for Focus & Study",
                Description = "Relaxing burning wood fireplace with soothing crackling fire sounds. Perfect for deep focus and coding sessions.",
                VideoUrl = "https://www.youtube.com/watch?v=L_LUpnjgPso",
                ThumbnailUrl = "https://img.youtube.com/vi/L_LUpnjgPso/hqdefault.jpg",
                CategoryName = "Music",
                Views = 45100000
            }
        };

        var existingVideos = await db.Videos.OrderBy(v => v.Id).ToListAsync();
        if (existingVideos.Count == 0)
        {
            for (var i = 0; i < seedVideos.Length; i++)
            {
                var data = seedVideos[i];
                var assignedChannel = channels[i % channels.Count];
                var assignedCategory = categories.FirstOrDefault(c => c.Name == data.CategoryName) ?? defaultCat;
                db.Videos.Add(new Video
                {
                    Title = data.Title,
                    Description = data.Description,
                    VideoUrl = data.VideoUrl,
                    ThumbnailUrl = data.ThumbnailUrl,
                    ChannelId = assignedChannel.Id,
                    CategoryId = assignedCategory.Id,
                    Views = data.Views,
                    CreatedAt = DateTime.UtcNow.AddDays(-(i + 1))
                });
            }
            await db.SaveChangesAsync();
        }
        else
        {
            // Repair broken Video #8 thumbnail from earlier seed if present
            var brokenLofi = existingVideos.FirstOrDefault(v => v.VideoUrl.Contains("jfKfPfyJRdk", StringComparison.OrdinalIgnoreCase));
            if (brokenLofi != null)
            {
                brokenLofi.Title = seedVideos[7].Title;
                brokenLofi.Description = seedVideos[7].Description;
                brokenLofi.VideoUrl = seedVideos[7].VideoUrl;
                brokenLofi.ThumbnailUrl = seedVideos[7].ThumbnailUrl;
                await db.SaveChangesAsync();
            }
        }

        // Seed a demo Private Workspace ("VidPulse Academy") when demo accounts are enabled
        if (seedDemoAccounts && !await db.Workspaces.AnyAsync(w => w.Slug == "vidpulse-academy"))
        {
            var adminUser = await userManager.FindByEmailAsync("adminexample@gmail.com");
            var johanUser = await userManager.FindByEmailAsync("johan@gmail.com");
            if (adminUser != null)
            {
                var adminChannel = await db.Channels.FirstOrDefaultAsync(c => c.AppUserId == adminUser.Id) ?? channels.First();
                var techCat = categories.FirstOrDefault(c => c.Name == "Tech") ?? defaultCat;

                var workspace = new Workspace
                {
                    OwnerUserId = adminUser.Id,
                    Name = "VidPulse Academy",
                    Slug = "vidpulse-academy",
                    Description = "Private B2B engineering & cloud architecture training workspace.",
                    PlanTier = "Team",
                    BillingStatus = "Active",
                    MaxSeats = 50,
                    StorageQuotaBytes = 2L * 1024 * 1024 * 1024, // 2 GB
                    UsedStorageBytes = 0,
                    BrandPrimaryColor = "#0ea5e9",
                    CreatedAtUtc = DateTime.UtcNow
                };
                db.Workspaces.Add(workspace);
                await db.SaveChangesAsync();

                db.WorkspaceMembers.Add(new WorkspaceMember
                {
                    WorkspaceId = workspace.Id,
                    AppUserId = adminUser.Id,
                    Role = "Owner",
                    JoinedAtUtc = DateTime.UtcNow
                });
                if (johanUser != null && johanUser.Id != adminUser.Id)
                {
                    db.WorkspaceMembers.Add(new WorkspaceMember
                    {
                        WorkspaceId = workspace.Id,
                        AppUserId = johanUser.Id,
                        Role = "Learner",
                        JoinedAtUtc = DateTime.UtcNow
                    });
                }

                var privateLesson = new Video
                {
                    Title = "Internal Architecture: Zero-Cost Azure & Vertical Slices",
                    Description = "Private workspace training module covering Managed Identity, Azure SQL Serverless, and signed streaming.",
                    VideoUrl = "https://www.youtube.com/watch?v=nu_pCVPKzTk",
                    ThumbnailUrl = "https://img.youtube.com/vi/nu_pCVPKzTk/hqdefault.jpg",
                    CategoryId = techCat.Id,
                    ChannelId = adminChannel.Id,
                    Visibility = "WorkspaceOnly",
                    WorkspaceId = workspace.Id,
                    HlsStatus = "None",
                    Views = 0,
                    CreatedAt = DateTime.UtcNow
                };
                db.Videos.Add(privateLesson);
                await db.SaveChangesAsync();

                var course = new Playlist
                {
                    AppUserId = adminUser.Id,
                    WorkspaceId = workspace.Id,
                    Name = "Cloud & Backend Architecture Track",
                    Description = "Onboarding track for backend engineers.",
                    IsCourse = true,
                    IsWatchLater = false,
                    CreatedAtUtc = DateTime.UtcNow
                };
                db.Playlists.Add(course);
                await db.SaveChangesAsync();

                db.PlaylistVideos.Add(new PlaylistVideo
                {
                    PlaylistId = course.Id,
                    VideoId = privateLesson.Id,
                    SortOrder = 1,
                    AddedAtUtc = DateTime.UtcNow
                });
                await db.SaveChangesAsync();
            }
        }
    }

    private static async Task EnsureSeedUserAsync(
        UserManager<AppUser> userManager,
        string userName,
        string name,
        string email,
        string password,
        IEnumerable<string> roles)
    {
        var user = await userManager.FindByEmailAsync(email) ?? await userManager.FindByNameAsync(userName);
        if (user == null)
        {
            user = new AppUser
            {
                Name = name,
                Email = email,
                UserName = userName,
                EmailConfirmed = true,
                CreateAt = DateTime.UtcNow
            };
            var res = await userManager.CreateAsync(user, password);
            if (!res.Succeeded) return;
        }

        foreach (var role in roles)
        {
            if (!await userManager.IsInRoleAsync(user, role))
            {
                await userManager.AddToRoleAsync(user, role);
            }
        }
    }

    private static async Task EnsureSchemaAsync(AppDbContext db)
    {
        if (!db.Database.IsSqlServer())
        {
            await db.Database.EnsureCreatedAsync();
            return;
        }

        var creator = db.GetService<IRelationalDatabaseCreator>();
        if (!await creator.ExistsAsync())
        {
            await db.Database.MigrateAsync();
            return;
        }

        var conn = db.Database.GetDbConnection();
        var shouldClose = conn.State != ConnectionState.Open;
        if (shouldClose) await conn.OpenAsync();

        try
        {
            if (!await TableExistsAsync(conn, "AspNetUsers"))
            {
                if (shouldClose) await conn.CloseAsync();
                await db.Database.MigrateAsync();
                return;
            }

            // Ensure new VSA tables & Phase 1 hardening columns/FKs/indexes exist on pre-existing Azure SQL DB
            if (!await TableExistsAsync(conn, "RefreshTokens"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[RefreshTokens] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [UserId] INT NOT NULL,
                        [TokenHash] NVARCHAR(128) NOT NULL,
                        [ExpiresAtUtc] DATETIME2 NOT NULL,
                        [CreatedAtUtc] DATETIME2 NOT NULL,
                        [RevokedAtUtc] DATETIME2 NULL,
                        [ReplacedByTokenHash] NVARCHAR(128) NULL,
                        [FamilyId] NVARCHAR(64) NOT NULL DEFAULT N''
                    );
                    CREATE UNIQUE INDEX [IX_RefreshTokens_TokenHash] ON [dbo].[RefreshTokens]([TokenHash]);
                    CREATE INDEX [IX_RefreshTokens_UserId] ON [dbo].[RefreshTokens]([UserId]);
                """);
            }
            else if (!await ColumnExistsAsync(conn, "RefreshTokens", "FamilyId"))
            {
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[RefreshTokens] ADD [FamilyId] NVARCHAR(64) NOT NULL DEFAULT N'';");
            }

            if (!await TableExistsAsync(conn, "Notifications"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[Notifications] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [RecipientUserId] INT NOT NULL,
                        [ActorUserId] INT NOT NULL,
                        [ActorName] NVARCHAR(120) NOT NULL,
                        [Type] NVARCHAR(40) NOT NULL,
                        [Message] NVARCHAR(300) NOT NULL,
                        [TargetUrl] NVARCHAR(300) NULL,
                        [IsRead] BIT NOT NULL DEFAULT 0,
                        [CreatedAtUtc] DATETIME2 NOT NULL
                    );
                    CREATE INDEX [IX_Notifications_Recipient] ON [dbo].[Notifications]([RecipientUserId], [IsRead], [CreatedAtUtc]);
                """);
            }

            if (!await ColumnExistsAsync(conn, "videos", "HlsManifestUrl"))
            {
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[videos] ADD [HlsManifestUrl] NVARCHAR(300) NULL;");
            }

            if (!await ColumnExistsAsync(conn, "videos", "HlsStatus"))
            {
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[videos] ADD [HlsStatus] NVARCHAR(30) NOT NULL DEFAULT N'None';");
            }

            if (!await TableExistsAsync(conn, "WatchHistories"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[WatchHistories] (
                        [AppUserId] INT NOT NULL,
                        [VideoId] INT NOT NULL,
                        [ProgressSeconds] FLOAT NOT NULL DEFAULT 0,
                        [DurationSeconds] FLOAT NOT NULL DEFAULT 0,
                        [WatchedAtUtc] DATETIME2 NOT NULL,
                        CONSTRAINT [PK_WatchHistories] PRIMARY KEY ([AppUserId], [VideoId]),
                        CONSTRAINT [FK_WatchHistories_AspNetUsers_AppUserId] FOREIGN KEY ([AppUserId]) REFERENCES [dbo].[AspNetUsers]([Id]) ON DELETE CASCADE,
                        CONSTRAINT [FK_WatchHistories_videos_VideoId] FOREIGN KEY ([VideoId]) REFERENCES [dbo].[videos]([Id]) ON DELETE NO ACTION
                    );
                    CREATE INDEX [IX_WatchHistories_User_WatchedAt] ON [dbo].[WatchHistories]([AppUserId], [WatchedAtUtc]);
                """);
            }

            if (!await TableExistsAsync(conn, "Playlists"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[Playlists] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [AppUserId] INT NOT NULL,
                        [Name] NVARCHAR(100) NOT NULL,
                        [IsWatchLater] BIT NOT NULL DEFAULT 0,
                        [CreatedAtUtc] DATETIME2 NOT NULL
                    );
                    CREATE INDEX [IX_Playlists_User_WatchLater] ON [dbo].[Playlists]([AppUserId], [IsWatchLater]);
                """);
            }

            if (!await TableExistsAsync(conn, "PlaylistVideos"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[PlaylistVideos] (
                        [PlaylistId] INT NOT NULL,
                        [VideoId] INT NOT NULL,
                        [AddedAtUtc] DATETIME2 NOT NULL,
                        CONSTRAINT [PK_PlaylistVideos] PRIMARY KEY ([PlaylistId], [VideoId]),
                        CONSTRAINT [FK_PlaylistVideos_Playlists_PlaylistId] FOREIGN KEY ([PlaylistId]) REFERENCES [dbo].[Playlists]([Id]) ON DELETE CASCADE,
                        CONSTRAINT [FK_PlaylistVideos_videos_VideoId] FOREIGN KEY ([VideoId]) REFERENCES [dbo].[videos]([Id]) ON DELETE NO ACTION
                    );
                """);
            }

            // Phase 2 columns on existing Azure SQL tables (idempotent)
            if (!await ColumnExistsAsync(conn, "Channals", "Handle"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Channals] ADD [Handle] NVARCHAR(40) NULL;");
            if (!await ColumnExistsAsync(conn, "Channals", "AvatarUrl"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Channals] ADD [AvatarUrl] NVARCHAR(500) NULL;");
            if (!await ColumnExistsAsync(conn, "Channals", "BannerUrl"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Channals] ADD [BannerUrl] NVARCHAR(500) NULL;");
            if (!await ColumnExistsAsync(conn, "AspNetUsers", "AvatarUrl"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[AspNetUsers] ADD [AvatarUrl] NVARCHAR(500) NULL;");
            if (!await ColumnExistsAsync(conn, "AspNetUsers", "Bio"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[AspNetUsers] ADD [Bio] NVARCHAR(300) NULL;");
            if (!await ColumnExistsAsync(conn, "RefreshTokens", "DeviceInfo"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[RefreshTokens] ADD [DeviceInfo] NVARCHAR(200) NULL;");
            if (!await ColumnExistsAsync(conn, "RefreshTokens", "IpAddress"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[RefreshTokens] ADD [IpAddress] NVARCHAR(64) NULL;");

            // Phase 3 columns & CommentLikes table (idempotent)
            if (!await ColumnExistsAsync(conn, "AspNetUsers", "WatchHistoryPaused"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[AspNetUsers] ADD [WatchHistoryPaused] BIT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "videos", "DurationSeconds"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[videos] ADD [DurationSeconds] INT NULL;");
            if (!await ColumnExistsAsync(conn, "Comments", "ParentCommentId"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Comments] ADD [ParentCommentId] INT NULL;");
            if (!await ColumnExistsAsync(conn, "Comments", "UpdatedAtUtc"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Comments] ADD [UpdatedAtUtc] DATETIME2 NULL;");
            if (!await ColumnExistsAsync(conn, "Comments", "IsPinned"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Comments] ADD [IsPinned] BIT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "Comments", "IsCreatorHearted"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Comments] ADD [IsCreatorHearted] BIT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "LikesDislikes", "CreatedAtUtc"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[LikesDislikes] ADD [CreatedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME();");

            if (!await TableExistsAsync(conn, "CommentLikes"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[CommentLikes] (
                        [AppUserId] INT NOT NULL,
                        [CommentId] INT NOT NULL,
                        [CreatedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT [PK_CommentLikes] PRIMARY KEY ([AppUserId], [CommentId]),
                        CONSTRAINT [FK_CommentLikes_Comments_CommentId] FOREIGN KEY ([CommentId]) REFERENCES [dbo].[Comments]([Id]) ON DELETE CASCADE
                    );
                    CREATE INDEX [IX_CommentLikes_CommentId] ON [dbo].[CommentLikes]([CommentId]);
                """);
            }

            // Phase 7: Private Workspaces & Learning SaaS tables & columns (idempotent)
            if (!await TableExistsAsync(conn, "Workspaces"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[Workspaces] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [OwnerUserId] INT NOT NULL,
                        [Name] NVARCHAR(100) NOT NULL,
                        [Slug] NVARCHAR(60) NOT NULL,
                        [Description] NVARCHAR(1000) NULL,
                        [AllowedEmailDomain] NVARCHAR(120) NULL,
                        [PlanTier] NVARCHAR(30) NOT NULL DEFAULT N'Free',
                        [StorageQuotaBytes] BIGINT NOT NULL DEFAULT 524288000,
                        [UsedStorageBytes] BIGINT NOT NULL DEFAULT 0,
                        [CreatedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT [FK_Workspaces_AspNetUsers_OwnerUserId] FOREIGN KEY ([OwnerUserId]) REFERENCES [dbo].[AspNetUsers]([Id]) ON DELETE NO ACTION
                    );
                    CREATE UNIQUE INDEX [IX_Workspaces_Slug] ON [dbo].[Workspaces]([Slug]);
                    CREATE INDEX [IX_Workspaces_OwnerUserId] ON [dbo].[Workspaces]([OwnerUserId]);
                """);
            }

            if (!await TableExistsAsync(conn, "WorkspaceMembers"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[WorkspaceMembers] (
                        [WorkspaceId] INT NOT NULL,
                        [AppUserId] INT NOT NULL,
                        [Role] NVARCHAR(20) NOT NULL DEFAULT N'Learner',
                        [JoinedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
                        [ExpiresAtUtc] DATETIME2 NULL,
                        CONSTRAINT [PK_WorkspaceMembers] PRIMARY KEY ([WorkspaceId], [AppUserId]),
                        CONSTRAINT [FK_WorkspaceMembers_Workspaces_WorkspaceId] FOREIGN KEY ([WorkspaceId]) REFERENCES [dbo].[Workspaces]([Id]) ON DELETE CASCADE,
                        CONSTRAINT [FK_WorkspaceMembers_AspNetUsers_AppUserId] FOREIGN KEY ([AppUserId]) REFERENCES [dbo].[AspNetUsers]([Id]) ON DELETE NO ACTION
                    );
                    CREATE INDEX [IX_WorkspaceMembers_AppUserId] ON [dbo].[WorkspaceMembers]([AppUserId]);
                """);
            }

            if (!await TableExistsAsync(conn, "WorkspaceInvites"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[WorkspaceInvites] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [WorkspaceId] INT NOT NULL,
                        [CreatedByUserId] INT NOT NULL,
                        [TokenHash] NVARCHAR(128) NOT NULL,
                        [InvitedEmail] NVARCHAR(200) NULL,
                        [Role] NVARCHAR(20) NOT NULL DEFAULT N'Learner',
                        [MaxUses] INT NOT NULL DEFAULT 1,
                        [UsedCount] INT NOT NULL DEFAULT 0,
                        [ExpiresAtUtc] DATETIME2 NOT NULL,
                        [CreatedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
                        [RevokedAtUtc] DATETIME2 NULL,
                        CONSTRAINT [FK_WorkspaceInvites_Workspaces_WorkspaceId] FOREIGN KEY ([WorkspaceId]) REFERENCES [dbo].[Workspaces]([Id]) ON DELETE CASCADE,
                        CONSTRAINT [FK_WorkspaceInvites_AspNetUsers_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [dbo].[AspNetUsers]([Id]) ON DELETE NO ACTION
                    );
                    CREATE UNIQUE INDEX [IX_WorkspaceInvites_TokenHash] ON [dbo].[WorkspaceInvites]([TokenHash]);
                    CREATE INDEX [IX_WorkspaceInvites_WorkspaceId_ExpiresAtUtc] ON [dbo].[WorkspaceInvites]([WorkspaceId], [ExpiresAtUtc]);
                """);
            }

            if (!await ColumnExistsAsync(conn, "videos", "Visibility"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[videos] ADD [Visibility] NVARCHAR(20) NOT NULL DEFAULT N'Public';");
            if (!await ColumnExistsAsync(conn, "videos", "WorkspaceId"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[videos] ADD [WorkspaceId] INT NULL;");
            if (!await ColumnExistsAsync(conn, "videos", "FileSizeBytes"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[videos] ADD [FileSizeBytes] BIGINT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "Playlists", "WorkspaceId"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Playlists] ADD [WorkspaceId] INT NULL;");
            if (!await ColumnExistsAsync(conn, "Playlists", "IsCourse"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Playlists] ADD [IsCourse] BIT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "Playlists", "Description"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Playlists] ADD [Description] NVARCHAR(500) NULL;");
            if (!await ColumnExistsAsync(conn, "PlaylistVideos", "SortOrder"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[PlaylistVideos] ADD [SortOrder] INT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "WatchHistories", "MaxWatchedSeconds"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[WatchHistories] ADD [MaxWatchedSeconds] FLOAT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "WatchHistories", "TotalWatchedSeconds"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[WatchHistories] ADD [TotalWatchedSeconds] FLOAT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "WatchHistories", "IsCompleted"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[WatchHistories] ADD [IsCompleted] BIT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "WatchHistories", "CompletedAtUtc"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[WatchHistories] ADD [CompletedAtUtc] DATETIME2 NULL;");

            // Phase 8: Commercial SaaS Billing, Seats, Audit Logs, Certificates, Branding & Scheduling (idempotent)
            if (!await ColumnExistsAsync(conn, "Workspaces", "BillingStatus"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [BillingStatus] NVARCHAR(30) NOT NULL DEFAULT N'Active';");
            if (!await ColumnExistsAsync(conn, "Workspaces", "MaxSeats"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [MaxSeats] INT NOT NULL DEFAULT 5;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "IsSuspended"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [IsSuspended] BIT NOT NULL DEFAULT 0;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "SuspendedReason"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [SuspendedReason] NVARCHAR(300) NULL;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "SuspendedAtUtc"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [SuspendedAtUtc] DATETIME2 NULL;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "BrandLogoUrl"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [BrandLogoUrl] NVARCHAR(500) NULL;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "BrandPrimaryColor"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [BrandPrimaryColor] NVARCHAR(20) NULL;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "AllowedEmbedDomains"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [AllowedEmbedDomains] NVARCHAR(500) NULL;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "StripeCustomerId"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [StripeCustomerId] NVARCHAR(100) NULL;");
            if (!await ColumnExistsAsync(conn, "Workspaces", "StripeSubscriptionId"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[Workspaces] ADD [StripeSubscriptionId] NVARCHAR(100) NULL;");
            if (!await ColumnExistsAsync(conn, "videos", "PublishAtUtc"))
                await db.Database.ExecuteSqlRawAsync("ALTER TABLE [dbo].[videos] ADD [PublishAtUtc] DATETIME2 NULL;");

            if (!await TableExistsAsync(conn, "ProcessedWebhookEvents"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[ProcessedWebhookEvents] (
                        [EventId] NVARCHAR(128) NOT NULL PRIMARY KEY,
                        [Provider] NVARCHAR(30) NOT NULL DEFAULT N'Sandbox',
                        [EventType] NVARCHAR(80) NOT NULL,
                        [WorkspaceId] INT NULL,
                        [ProcessedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
                    );
                    CREATE INDEX [IX_ProcessedWebhookEvents_ProcessedAtUtc] ON [dbo].[ProcessedWebhookEvents]([ProcessedAtUtc]);
                """);
            }

            if (!await TableExistsAsync(conn, "WorkspaceAuditLogs"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[WorkspaceAuditLogs] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [WorkspaceId] INT NOT NULL,
                        [ActorUserId] INT NULL,
                        [ActorEmail] NVARCHAR(200) NOT NULL,
                        [Action] NVARCHAR(80) NOT NULL,
                        [TargetType] NVARCHAR(50) NOT NULL,
                        [TargetId] NVARCHAR(80) NOT NULL DEFAULT N'',
                        [Details] NVARCHAR(500) NOT NULL DEFAULT N'',
                        [IpAddress] NVARCHAR(64) NOT NULL DEFAULT N'',
                        [CreatedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT [FK_WorkspaceAuditLogs_Workspaces_WorkspaceId] FOREIGN KEY ([WorkspaceId]) REFERENCES [dbo].[Workspaces]([Id]) ON DELETE CASCADE
                    );
                    CREATE INDEX [IX_WorkspaceAuditLogs_WorkspaceId_CreatedAtUtc] ON [dbo].[WorkspaceAuditLogs]([WorkspaceId], [CreatedAtUtc]);
                """);
            }

            if (!await TableExistsAsync(conn, "CourseCertificates"))
            {
                await db.Database.ExecuteSqlRawAsync("""
                    CREATE TABLE [dbo].[CourseCertificates] (
                        [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
                        [CertificateCode] NVARCHAR(40) NOT NULL,
                        [WorkspaceId] INT NOT NULL,
                        [CourseId] INT NOT NULL,
                        [AppUserId] INT NOT NULL,
                        [LearnerName] NVARCHAR(120) NOT NULL,
                        [CourseName] NVARCHAR(120) NOT NULL,
                        [WorkspaceName] NVARCHAR(120) NOT NULL,
                        [IssuedAtUtc] DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
                        CONSTRAINT [FK_CourseCertificates_Workspaces_WorkspaceId] FOREIGN KEY ([WorkspaceId]) REFERENCES [dbo].[Workspaces]([Id]) ON DELETE NO ACTION,
                        CONSTRAINT [FK_CourseCertificates_Playlists_CourseId] FOREIGN KEY ([CourseId]) REFERENCES [dbo].[Playlists]([Id]) ON DELETE NO ACTION,
                        CONSTRAINT [FK_CourseCertificates_AspNetUsers_AppUserId] FOREIGN KEY ([AppUserId]) REFERENCES [dbo].[AspNetUsers]([Id]) ON DELETE NO ACTION
                    );
                    CREATE UNIQUE INDEX [IX_CourseCertificates_CertificateCode] ON [dbo].[CourseCertificates]([CertificateCode]);
                    CREATE UNIQUE INDEX [IX_CourseCertificates_CourseId_AppUserId] ON [dbo].[CourseCertificates]([CourseId], [AppUserId]);
                """);
            }

            // Idempotent orphan cleanup + Phase 1, 2 & 3 FKs & performance indexes on existing SQL DBs
            await db.Database.ExecuteSqlRawAsync("""
                DELETE FROM [dbo].[Comments] WHERE NOT EXISTS (SELECT 1 FROM [dbo].[videos] v WHERE v.[Id] = [dbo].[Comments].[VideoId]);
                UPDATE [dbo].[Comments] SET [ParentCommentId] = NULL WHERE [ParentCommentId] IS NOT NULL AND NOT EXISTS (SELECT 1 FROM [dbo].[Comments] p WHERE p.[Id] = [dbo].[Comments].[ParentCommentId]);
                DELETE FROM [dbo].[WatchHistories] WHERE NOT EXISTS (SELECT 1 FROM [dbo].[videos] v WHERE v.[Id] = [dbo].[WatchHistories].[VideoId])
                    OR NOT EXISTS (SELECT 1 FROM [dbo].[AspNetUsers] u WHERE u.[Id] = [dbo].[WatchHistories].[AppUserId]);
                DELETE FROM [dbo].[PlaylistVideos] WHERE NOT EXISTS (SELECT 1 FROM [dbo].[videos] v WHERE v.[Id] = [dbo].[PlaylistVideos].[VideoId]);

                IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Comments_videos_VideoId')
                    ALTER TABLE [dbo].[Comments] ADD CONSTRAINT [FK_Comments_videos_VideoId] FOREIGN KEY ([VideoId]) REFERENCES [dbo].[videos]([Id]) ON DELETE NO ACTION;
                IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Comments_Comments_ParentCommentId')
                    ALTER TABLE [dbo].[Comments] ADD CONSTRAINT [FK_Comments_Comments_ParentCommentId] FOREIGN KEY ([ParentCommentId]) REFERENCES [dbo].[Comments]([Id]) ON DELETE NO ACTION;
                IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_WatchHistories_videos_VideoId')
                    ALTER TABLE [dbo].[WatchHistories] ADD CONSTRAINT [FK_WatchHistories_videos_VideoId] FOREIGN KEY ([VideoId]) REFERENCES [dbo].[videos]([Id]) ON DELETE NO ACTION;
                IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_PlaylistVideos_videos_VideoId')
                    ALTER TABLE [dbo].[PlaylistVideos] ADD CONSTRAINT [FK_PlaylistVideos_videos_VideoId] FOREIGN KEY ([VideoId]) REFERENCES [dbo].[videos]([Id]) ON DELETE NO ACTION;

                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Comments_VideoId' AND object_id = OBJECT_ID(N'dbo.Comments'))
                    CREATE INDEX [IX_Comments_VideoId] ON [dbo].[Comments]([VideoId]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Comments_VideoId_ParentCommentId_IsPinned_PostAt' AND object_id = OBJECT_ID(N'dbo.Comments'))
                    CREATE INDEX [IX_Comments_VideoId_ParentCommentId_IsPinned_PostAt] ON [dbo].[Comments]([VideoId], [ParentCommentId], [IsPinned], [PostAt]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LikesDislikes_VideoId' AND object_id = OBJECT_ID(N'dbo.LikesDislikes'))
                    CREATE INDEX [IX_LikesDislikes_VideoId] ON [dbo].[LikesDislikes]([VideoId]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_LikesDislikes_AppUserId_like_CreatedAtUtc' AND object_id = OBJECT_ID(N'dbo.LikesDislikes'))
                    CREATE INDEX [IX_LikesDislikes_AppUserId_like_CreatedAtUtc] ON [dbo].[LikesDislikes]([AppUserId], [like], [CreatedAtUtc]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_videos_CreatedAt' AND object_id = OBJECT_ID(N'dbo.videos'))
                    CREATE INDEX [IX_videos_CreatedAt] ON [dbo].[videos]([CreatedAt]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_videos_Views' AND object_id = OBJECT_ID(N'dbo.videos'))
                    CREATE INDEX [IX_videos_Views] ON [dbo].[videos]([Views]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RefreshTokens_ExpiresAtUtc' AND object_id = OBJECT_ID(N'dbo.RefreshTokens'))
                    CREATE INDEX [IX_RefreshTokens_ExpiresAtUtc] ON [dbo].[RefreshTokens]([ExpiresAtUtc]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_RefreshTokens_FamilyId' AND object_id = OBJECT_ID(N'dbo.RefreshTokens'))
                    CREATE INDEX [IX_RefreshTokens_FamilyId] ON [dbo].[RefreshTokens]([FamilyId]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Playlists_AppUserId_WatchLater' AND object_id = OBJECT_ID(N'dbo.Playlists'))
                    CREATE UNIQUE INDEX [UX_Playlists_AppUserId_WatchLater] ON [dbo].[Playlists]([AppUserId]) WHERE [IsWatchLater] = 1;
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Channals_Handle' AND object_id = OBJECT_ID(N'dbo.Channals'))
                    CREATE UNIQUE INDEX [UX_Channals_Handle] ON [dbo].[Channals]([Handle]) WHERE [Handle] IS NOT NULL;
                IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_videos_Workspaces_WorkspaceId')
                    ALTER TABLE [dbo].[videos] ADD CONSTRAINT [FK_videos_Workspaces_WorkspaceId] FOREIGN KEY ([WorkspaceId]) REFERENCES [dbo].[Workspaces]([Id]) ON DELETE NO ACTION;
                IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Playlists_Workspaces_WorkspaceId')
                    ALTER TABLE [dbo].[Playlists] ADD CONSTRAINT [FK_Playlists_Workspaces_WorkspaceId] FOREIGN KEY ([WorkspaceId]) REFERENCES [dbo].[Workspaces]([Id]) ON DELETE NO ACTION;
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_videos_Visibility_WorkspaceId' AND object_id = OBJECT_ID(N'dbo.videos'))
                    CREATE INDEX [IX_videos_Visibility_WorkspaceId] ON [dbo].[videos]([Visibility], [WorkspaceId]);
                IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Playlists_WorkspaceId_IsCourse' AND object_id = OBJECT_ID(N'dbo.Playlists'))
                    CREATE INDEX [IX_Playlists_WorkspaceId_IsCourse] ON [dbo].[Playlists]([WorkspaceId], [IsCourse]);
            """);
        }
        finally
        {
            if (shouldClose && conn.State == ConnectionState.Open) await conn.CloseAsync();
        }
    }

    private static async Task<bool> TableExistsAsync(System.Data.Common.DbConnection conn, string tableName)
    {
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT CASE WHEN OBJECT_ID(N'dbo.' + @t, N'U') IS NOT NULL THEN 1 ELSE 0 END";
        var p = cmd.CreateParameter();
        p.ParameterName = "@t";
        p.Value = tableName;
        cmd.Parameters.Add(p);
        return Convert.ToInt32(await cmd.ExecuteScalarAsync()) == 1;
    }

    private static async Task<bool> ColumnExistsAsync(System.Data.Common.DbConnection conn, string tableName, string columnName)
    {
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT CASE WHEN COL_LENGTH(N'dbo.' + @t, @c) IS NOT NULL THEN 1 ELSE 0 END";
        var pt = cmd.CreateParameter();
        pt.ParameterName = "@t";
        pt.Value = tableName;
        cmd.Parameters.Add(pt);
        var pc = cmd.CreateParameter();
        pc.ParameterName = "@c";
        pc.Value = columnName;
        cmd.Parameters.Add(pc);
        return Convert.ToInt32(await cmd.ExecuteScalarAsync()) == 1;
    }
}
