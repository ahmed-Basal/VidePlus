using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VidPulse.Api.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class Phase8SaasBillingGovernance : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AllowedEmbedDomains",
                table: "Workspaces",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BillingStatus",
                table: "Workspaces",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "BrandLogoUrl",
                table: "Workspaces",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BrandPrimaryColor",
                table: "Workspaces",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsSuspended",
                table: "Workspaces",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<int>(
                name: "MaxSeats",
                table: "Workspaces",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "StripeCustomerId",
                table: "Workspaces",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "StripeSubscriptionId",
                table: "Workspaces",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SuspendedAtUtc",
                table: "Workspaces",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "SuspendedReason",
                table: "Workspaces",
                type: "nvarchar(300)",
                maxLength: 300,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "PublishAtUtc",
                table: "videos",
                type: "datetime2",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CourseCertificates",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    CertificateCode = table.Column<string>(type: "nvarchar(40)", maxLength: 40, nullable: false),
                    WorkspaceId = table.Column<int>(type: "int", nullable: false),
                    CourseId = table.Column<int>(type: "int", nullable: false),
                    AppUserId = table.Column<int>(type: "int", nullable: false),
                    LearnerName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    CourseName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    WorkspaceName = table.Column<string>(type: "nvarchar(120)", maxLength: 120, nullable: false),
                    IssuedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CourseCertificates", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CourseCertificates_AspNetUsers_AppUserId",
                        column: x => x.AppUserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CourseCertificates_Playlists_CourseId",
                        column: x => x.CourseId,
                        principalTable: "Playlists",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CourseCertificates_Workspaces_WorkspaceId",
                        column: x => x.WorkspaceId,
                        principalTable: "Workspaces",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ProcessedWebhookEvents",
                columns: table => new
                {
                    EventId = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                    Provider = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    EventType = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    WorkspaceId = table.Column<int>(type: "int", nullable: true),
                    ProcessedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProcessedWebhookEvents", x => x.EventId);
                });

            migrationBuilder.CreateTable(
                name: "WorkspaceAuditLogs",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    WorkspaceId = table.Column<int>(type: "int", nullable: false),
                    ActorUserId = table.Column<int>(type: "int", nullable: true),
                    ActorEmail = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    Action = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    TargetType = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    TargetId = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Details = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: false),
                    IpAddress = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_WorkspaceAuditLogs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_WorkspaceAuditLogs_Workspaces_WorkspaceId",
                        column: x => x.WorkspaceId,
                        principalTable: "Workspaces",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CourseCertificates_AppUserId",
                table: "CourseCertificates",
                column: "AppUserId");

            migrationBuilder.CreateIndex(
                name: "IX_CourseCertificates_CertificateCode",
                table: "CourseCertificates",
                column: "CertificateCode",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CourseCertificates_CourseId_AppUserId",
                table: "CourseCertificates",
                columns: new[] { "CourseId", "AppUserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CourseCertificates_WorkspaceId",
                table: "CourseCertificates",
                column: "WorkspaceId");

            migrationBuilder.CreateIndex(
                name: "IX_ProcessedWebhookEvents_ProcessedAtUtc",
                table: "ProcessedWebhookEvents",
                column: "ProcessedAtUtc");

            migrationBuilder.CreateIndex(
                name: "IX_WorkspaceAuditLogs_WorkspaceId_CreatedAtUtc",
                table: "WorkspaceAuditLogs",
                columns: new[] { "WorkspaceId", "CreatedAtUtc" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CourseCertificates");

            migrationBuilder.DropTable(
                name: "ProcessedWebhookEvents");

            migrationBuilder.DropTable(
                name: "WorkspaceAuditLogs");

            migrationBuilder.DropColumn(
                name: "AllowedEmbedDomains",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "BillingStatus",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "BrandLogoUrl",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "BrandPrimaryColor",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "IsSuspended",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "MaxSeats",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "StripeCustomerId",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "StripeSubscriptionId",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "SuspendedAtUtc",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "SuspendedReason",
                table: "Workspaces");

            migrationBuilder.DropColumn(
                name: "PublishAtUtc",
                table: "videos");
        }
    }
}
