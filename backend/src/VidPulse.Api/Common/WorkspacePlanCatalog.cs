namespace VidPulse.Api.Common;

public sealed record WorkspacePlanSpec(
    string Tier,
    int PriceMonthlyUsd,
    long StorageQuotaBytes,
    int MaxSeats,
    bool AllowEmailDomainRestriction,
    bool AllowCsvExport,
    bool AllowCustomBranding,
    bool AllowEmbedDomains);

public static class WorkspacePlanCatalog
{
    public const string Free = "Free";
    public const string Team = "Team";
    public const string Academy = "Academy";

    public static readonly IReadOnlyList<WorkspacePlanSpec> All =
    [
        new(
            Free,
            PriceMonthlyUsd: 0,
            StorageQuotaBytes: 524_288_000L, // 500 MB
            MaxSeats: 5,
            AllowEmailDomainRestriction: false,
            AllowCsvExport: false,
            AllowCustomBranding: false,
            AllowEmbedDomains: false),
        new(
            Team,
            PriceMonthlyUsd: 29,
            StorageQuotaBytes: 2L * 1024 * 1024 * 1024, // 2 GB
            MaxSeats: 50,
            AllowEmailDomainRestriction: true,
            AllowCsvExport: true,
            AllowCustomBranding: true,
            AllowEmbedDomains: true),
        new(
            Academy,
            PriceMonthlyUsd: 99,
            StorageQuotaBytes: 10L * 1024 * 1024 * 1024, // 10 GB
            MaxSeats: 500,
            AllowEmailDomainRestriction: true,
            AllowCsvExport: true,
            AllowCustomBranding: true,
            AllowEmbedDomains: true)
    ];

    public static WorkspacePlanSpec Get(string? tier) =>
        All.FirstOrDefault(p => string.Equals(p.Tier, tier?.Trim(), StringComparison.OrdinalIgnoreCase))
        ?? All[0];

    public static bool IsValidTier(string? tier) =>
        All.Any(p => string.Equals(p.Tier, tier?.Trim(), StringComparison.OrdinalIgnoreCase));
}
