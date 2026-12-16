FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY src/VidPulse.Api/VidPulse.Api.csproj src/VidPulse.Api/
RUN dotnet restore src/VidPulse.Api/VidPulse.Api.csproj

COPY src/VidPulse.Api/ src/VidPulse.Api/
RUN dotnet publish src/VidPulse.Api/VidPulse.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
LABEL org.opencontainers.image.source="https://github.com/ahmed-Basal/VidePlus"
LABEL org.opencontainers.image.description="VidPulse .NET 10 Vertical Slice API"
WORKDIR /app

COPY --from=build /app/publish .
RUN mkdir -p /app/wwwroot/uploads /app/private_uploads/videos

ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "VidPulse.Api.dll"]
