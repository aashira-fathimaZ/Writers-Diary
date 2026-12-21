# Database Backup and Restore Procedure

Last rehearsed and verified: **2026-12-21**

## 1. Create a Backup

Run from the project root in PowerShell while the `db` container is running:

```powershell
$dbUser = (docker compose exec -T db printenv POSTGRES_USER).Trim()
$dbName = (docker compose exec -T db printenv POSTGRES_DB).Trim()$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path$env:LOCALAPPDATA "WritersDiary\Backups"
$backupFile = Join-Path $backupDir "writers_diary_$stamp.dump"
$containerFile = "/tmp/writers_diary_$stamp.dump"

New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

docker compose exec -T db pg_dump -U $dbUser -d $dbName -Fc -f$containerFile
docker compose cp "db:$containerFile" "$backupFile"
docker compose exec -T db rm -f $containerFile