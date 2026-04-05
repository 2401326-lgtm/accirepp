<#
Setup script for XAMPP: runs DB init then deploys php-api to XAMPP htdocs.

Usage (PowerShell):
  .\scripts\setup_xampp.ps1

This script will:
 - Run `scripts\init_db_xampp.ps1` to create `accirepp_db` (prompts for mysql path/password if needed)
 - Run `scripts\deploy_phpapi_to_xampp.ps1` to copy `php-api` into XAMPP `htdocs` as `accirepp_api`
#>

try {
  $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
  Push-Location $scriptDir | Out-Null

  Write-Host "Step 1: Initialize database (may prompt for MySQL path/password)..." -ForegroundColor Cyan
  $initScript = Join-Path $scriptDir 'init_db_xampp.ps1'
  if (-Not (Test-Path $initScript)) { Write-Error "DB init script not found: $initScript"; exit 1 }
  & $initScript

  Write-Host "Step 2: Deploy php-api to XAMPP htdocs..." -ForegroundColor Cyan
  $deployScript = Join-Path $scriptDir 'deploy_phpapi_to_xampp.ps1'
  if (-Not (Test-Path $deployScript)) { Write-Error "Deploy script not found: $deployScript"; exit 1 }
  & $deployScript

  Write-Host "Setup complete. If Apache/MySQL aren't running, start them in the XAMPP Control Panel." -ForegroundColor Green
} catch {
  Write-Error "Setup failed: $_"
  exit 1
} finally {
  Pop-Location | Out-Null
}
