using System.Security.Claims;

namespace VidPulse.Api.Common;

public static class ClaimsExtensions
{
    public static int? GetUserId(this ClaimsPrincipal? user)
    {
        var raw = user?.FindFirstValue(ClaimTypes.NameIdentifier) ?? user?.FindFirstValue("sub");
        return int.TryParse(raw, out var id) ? id : null;
    }

    public static bool IsAdmin(this ClaimsPrincipal? user) =>
        user?.IsInRole(Roles.Admin) == true;
}
