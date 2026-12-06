# Starts VidPulse Backend (.NET 10 API on :5000) and Frontend (Next.js 15 on :3000)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$frontendDir = Join-Path $root "frontend"
$envLocal = Join-Path $frontendDir ".env.local"
$envExample = Join-Path $frontendDir ".env.example"

if (-not (Test-Path $envLocal) -and (Test-Path $envExample)) {
    Copy-Item $envExample $envLocal
    Write-Host "Created frontend/.env.local from .env.example" -ForegroundColor Cyan
}

Write-Host "Starting VidPulse Backend API on http://localhost:5000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "`$env:DOTNET_ROLL_FORWARD='Major'; dotnet run --project '$root\backend\src\VidPulse.Api\VidPulse.Api.csproj'"
)

Write-Host "Starting VidPulse Frontend (Next.js 15) on http://localhost:3000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList @(
    "-NoExit",
    "-Command",
    "Set-Location '$frontendDir'; if (-not (Test-Path 'node_modules')) { npm install }; npm run dev"
)

Write-Host "`nVidPulse is starting:" -ForegroundColor White
Write-Host "  Frontend -> http://localhost:3000" -ForegroundColor Cyan
Write-Host "  Backend  -> http://localhost:5000/health" -ForegroundColor Cyan
