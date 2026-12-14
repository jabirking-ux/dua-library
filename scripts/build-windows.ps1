$ErrorActionPreference = "Stop"

Write-Host "=== Dua Library Windows Auto-Build ===" -ForegroundColor Cyan

# Ensure D: drive caches and temp directories exist
New-Item -ItemType Directory -Force -Path "D:\.cargo", "D:\.npm-cache", "D:\temp" | Out-Null
$env:CARGO_HOME = "D:\.cargo"
$env:npm_config_cache = "D:\.npm-cache"
$env:TEMP = "D:\temp"
$env:TMP = "D:\temp"

Write-Host "[1/4] Installing dependencies..." -ForegroundColor Yellow
npm install

Write-Host "[2/4] Running TypeScript typecheck..." -ForegroundColor Yellow
npx tsc --noEmit

Write-Host "[3/4] Running Jest tests..." -ForegroundColor Yellow
npm test

Write-Host "[4/4] Building native Windows .exe via Tauri..." -ForegroundColor Yellow
npm run tauri:build

Write-Host "=== Build complete! Output in src-tauri\target\release\ ===" -ForegroundColor Green
