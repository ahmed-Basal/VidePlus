using Microsoft.AspNetCore.Mvc;
using VidPulse.Api.Common;
using Xunit;

namespace VidPulse.Tests;

public class ArchitectureTests
{
    [Fact]
    public void ApiAssembly_ShouldContainZeroMvcControllers()
    {
        var apiAssembly = typeof(IEndpoint).Assembly;

        var controllerTypes = apiAssembly.GetTypes()
            .Where(t => !t.IsAbstract && typeof(ControllerBase).IsAssignableFrom(t))
            .ToList();

        Assert.Empty(controllerTypes);
    }

    [Fact]
    public void AllFeatureEndpointClasses_ShouldImplementIEndpoint()
    {
        var apiAssembly = typeof(IEndpoint).Assembly;

        var endpointNamedTypes = apiAssembly.GetTypes()
            .Where(t => t.IsClass && !t.IsAbstract && t.Name.EndsWith("Endpoints", StringComparison.Ordinal))
            .ToList();

        Assert.NotEmpty(endpointNamedTypes);
        foreach (var type in endpointNamedTypes)
        {
            Assert.True(typeof(IEndpoint).IsAssignableFrom(type), $"{type.Name} must implement IEndpoint");
        }
    }
}
