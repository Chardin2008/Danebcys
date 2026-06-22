# Synchronise les .env des services vers Secrets-Danebcys/ (copies locales, gitignored).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$destRoot = Join-Path $root "Secrets-Danebcys"

$serviceDirs = @(
  "Assistance-service",
  "Auth-service",
  "Communication-service",
  "Orders-service",
  "pepper-primary",
  "Products-service",
  "Users-service"
)

foreach ($name in $serviceDirs) {
  $src = Join-Path (Join-Path $root $name) ".env"
  $destDir = Join-Path $destRoot $name
  New-Item -ItemType Directory -Force -Path $destDir | Out-Null
  if (Test-Path -LiteralPath $src) {
    Copy-Item -LiteralPath $src -Destination (Join-Path $destDir ".env") -Force
    Write-Host "OK $name"
  } else {
    Write-Host "SKIP (pas de .env) $name"
  }
}

# Racine monorepo
$repoDir = Join-Path $destRoot "repo"
New-Item -ItemType Directory -Force -Path $repoDir | Out-Null
foreach ($f in @(".env", ".env.docker")) {
  $src = Join-Path $root $f
  if (Test-Path -LiteralPath $src) {
    Copy-Item -LiteralPath $src -Destination (Join-Path $repoDir $f) -Force
    Write-Host "OK repo $f"
  }
}

# Frontend Angular
$fe = Join-Path $root "frontend"
$feEnv = Join-Path $fe ".env"
if (Test-Path -LiteralPath $feEnv) {
  $feDest = Join-Path $destRoot "frontend"
  New-Item -ItemType Directory -Force -Path $feDest | Out-Null
  Copy-Item -LiteralPath $feEnv -Destination (Join-Path $feDest ".env") -Force
  Write-Host "OK frontend"
}

Write-Host "Terminé : $destRoot"
