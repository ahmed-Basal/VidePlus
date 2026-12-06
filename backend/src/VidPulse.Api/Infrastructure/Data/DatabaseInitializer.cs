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
        RoleManager<AppRole> roleManager)
    {
        await EnsureSchemaAsync(db);

        foreach (var roleName in Roles.All)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                await roleManager.CreateAsync(new AppRole { Name = roleName });
            }
        }

        await EnsureSeedUserAsync(userManager, "admin", "admin", "adminexample@gmail.com", "password123", Roles.All);
        await EnsureSeedUserAsync(userManager, "johan", "johan", "johan@gmail.com", "johan123", [Roles.User]);
        await EnsureSeedUserAsync(userManager, "mary", "mary", "mary@gmail.com", "Mary@123", [Roles.Moderator]);

        foreach (var catName in new[] { "Music", "Sports", "Gaming", "News", "Movies", "Tech" })
        {
            if (!await db.Categories.AnyAsync(c => c.Name == catName))
            {
                db.Categories.Add(new Category { Name = catName });
            }
        }
        await db.SaveChangesAsync();

        var allUsers = await userManager.Users.ToListAsync();
        foreach (var u in allUsers)
        {
            if (!await db.Channels.AnyAsync(c => c.AppUserId == u.Id))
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
                    About = $"Welcome to {channelName}! Discover trending videos, engineering tutorials, and lifestyle.",
                    AppUserId = u.Id,
                    CreatedAt = DateTime.UtcNow
                });
            }
        }
        await db.SaveChangesAsync();

        var channels = await db.Channels.OrderBy(c => c.Id).ToListAsync();
        var categories = await db.Categories.ToListAsync();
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
        if (!db.Database.IsRelational())
        {
            await db.Database.EnsureCreatedAsync();
            return;
        }

        var creator = db.GetService<IRelationalDatabaseCreator>();
        if (!await creator.ExistsAsync())
        {
            await creator.CreateAsync();
        }

        var conn = db.Database.GetDbConnection();
        var shouldClose = conn.State != ConnectionState.Open;
        if (shouldClose) await conn.OpenAsync();

        try
        {
            if (!await TableExistsAsync(conn, "AspNetUsers"))
            {
                await creator.CreateTablesAsync();
                return;
            }

            // Ensure new VSA tables exist on pre-existing Azure SQL DB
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
                        [ReplacedByTokenHash] NVARCHAR(128) NULL
                    );
                    CREATE UNIQUE INDEX [IX_RefreshTokens_TokenHash] ON [dbo].[RefreshTokens]([TokenHash]);
                    CREATE INDEX [IX_RefreshTokens_UserId] ON [dbo].[RefreshTokens]([UserId]);
                """);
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
                        CONSTRAINT [PK_WatchHistories] PRIMARY KEY ([AppUserId], [VideoId])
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
                        CONSTRAINT [FK_PlaylistVideos_Playlists_PlaylistId] FOREIGN KEY ([PlaylistId]) REFERENCES [dbo].[Playlists]([Id]) ON DELETE CASCADE
                    );
                """);
            }
        }
        finally
        {
            if (shouldClose) await conn.CloseAsync();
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
