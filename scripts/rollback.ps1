# Automatic Rollback Script (Windows / PowerShell)
# Restores latest verified backup snapshot if database or release check fails.
param(
  [string]$HealthUrl = "http://127.0.0.1:4173/api/v1/health",
  [string]$BackupDir = "backups",
  [string]$TargetDb = "data\esportsiq.db"
)

$ErrorActionPreference = "Stop"

function Test-ApiHealth {
  try {
    $resp = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 3
    return ($resp.status -eq "ok")
  } catch {
    return $false
  }
}

if (Test-ApiHealth) {
  Write-Host "[Rollback] Service at $HealthUrl is healthy. No rollback needed."
  exit 0
}

Write-Host "[Rollback] Health check FAILED. Searching for latest verified backup..."
$latest = Get-ChildItem -Path $BackupDir -Filter "esportsiq-backup-*.zip" -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1

if (-not $latest) {
  Write-Error "[Rollback] No backup snapshot found in $BackupDir."
  exit 1
}

$shaFile = "$($latest.FullName).sha256"
if (Test-Path $shaFile) {
  $expected = (Get-Content $shaFile).Split(" ")[0].Trim()
  $actual = (Get-FileHash -Path $latest.FullName -Algorithm SHA256).Hash
  if ($expected -ne $actual) {
    Write-Error "[Rollback] Checksum mismatch for $($latest.Name)! Aborting restore."
    exit 1
  }
  Write-Host "[Rollback] SHA-256 verified for $($latest.Name)"
}

New-Item -ItemType Directory -Force -Path (Split-Path $TargetDb) | Out-Null
$tempRestore = Join-Path $BackupDir "restore-tmp"
if (Test-Path $tempRestore) { Remove-Item $tempRestore -Recurse -Force }
Expand-Archive -Path $latest.FullName -DestinationPath $tempRestore -Force
$restoredDb = Get-ChildItem -Path $tempRestore -Filter "*.db" | Select-Object -First 1
if ($restoredDb) {
  Copy-Item $restoredDb.FullName $TargetDb -Force
  Write-Host "[Rollback] Restored DB snapshot to $TargetDb"
}
Remove-Item $tempRestore -Recurse -Force
Write-Host "[Rollback] Complete."
