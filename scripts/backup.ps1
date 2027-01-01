# Automated Hot Backup Script (Windows / PowerShell)
# Uses Node's safe SQLite backup API (handles WAL mode consistently), writes SHA-256 checksum,
# and prunes snapshots older than RetentionDays.
param(
  [string]$SourceDb = "data\esportsiq.db",
  [string]$BackupDir = "backups",
  [int]$RetentionDays = 7
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$zipName = "esportsiq-backup-$stamp.zip"
$zipPath = Join-Path $BackupDir $zipName
$tempDb = Join-Path $BackupDir "esportsiq-$stamp.db"

if (Test-Path $SourceDb) {
  $srcAbs = (Resolve-Path $SourceDb).Path
  $dstAbs = Join-Path (Resolve-Path $BackupDir).Path "esportsiq-$stamp.db"
  node -e "const { DatabaseSync, backup } = require('node:sqlite'); const src = new DatabaseSync(process.argv[1]); backup(src, process.argv[2]).then(() => { src.close(); }).catch(e => { console.error(e); process.exit(1); });" $srcAbs $dstAbs
  if ($LASTEXITCODE -ne 0) {
    throw "SQLite hot backup failed"
  }
  Compress-Archive -Path $tempDb -DestinationPath $zipPath -Force
  Remove-Item $tempDb -Force
  $hash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash
  Set-Content -Path "$zipPath.sha256" -Value "$hash  $zipName"
  $sizeBytes = (Get-Item $zipPath).Length
  Write-Host "[Backup] Created $zipPath ($sizeBytes bytes, SHA256: $hash)"
} else {
  Write-Host "[Backup] Source DB not found at $SourceDb; skipping."
}

$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "esportsiq-backup-*" |
  Where-Object { $_.LastWriteTime -lt $cutoff } |
  ForEach-Object {
    Remove-Item $_.FullName -Force
    Write-Host "[Backup] Pruned expired backup: $($_.Name)"
  }
