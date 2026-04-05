<#
PowerShell helper to copy the local `php-api` folder into XAMPP's `htdocs`.
It tries common XAMPP locations and prompts if none are found.

Usage (PowerShell):
  .\scripts\deploy_phpapi_to_xampp.ps1
#>

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$sourceDir = Resolve-Path (Join-Path $scriptDir '..\\php-api') -ErrorAction SilentlyContinue
if (-not $sourceDir) { Write-Error "Source php-api not found in project. Expected at ./php-api"; exit 1 }
$source = $sourceDir.Path


# Try common locations first
$candidates = @(
  'C:\xampp\htdocs',
  (Join-Path $env:ProgramFiles 'xampp\htdocs'),
  (Join-Path ${env:ProgramFiles(x86)} 'xampp\htdocs'),
  (Join-Path $env:USERPROFILE 'xampp\htdocs')
)

$dest = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $dest) {
  Write-Host "Could not find XAMPP htdocs in common locations. Searching drive roots for 'xampp'..."
  $found = @()
  # look for xampp folder at root of drives C:..Z:\xampp
  foreach ($d in 'C'..'Z') {
    $root = "${d}:\\"
    if (Test-Path $root) {
      $candidate = Join-Path $root 'xampp'
      if (Test-Path $candidate) { $found += $candidate }
    }
  }

  if ($found.Count -gt 0) {
    Write-Host "Found potential XAMPP installations:" -ForegroundColor Yellow
    $i = 0
    foreach ($p in $found) { $i++; Write-Host "[$i] $p" }
    $sel = Read-Host "Select installation number to use (or press Enter to cancel)"
    if ($sel -and [int]$sel -gt 0 -and [int]$sel -le $found.Count) {
      $dest = Join-Path $found[[int]($sel)-1] 'htdocs'
      if (-not (Test-Path $dest)) { Write-Error "Selected XAMPP htdocs not found: $dest"; exit 1 }
    } else {
      $inputPath = Read-Host "Enter full path to your XAMPP htdocs (or press Enter to abort)"
      if (-not $inputPath) { Write-Host "Aborted."; exit 1 }
      if (-not (Test-Path $inputPath)) { Write-Error "Path does not exist."; exit 1 }
      $dest = $inputPath
    }
  } else {
    $inputPath = Read-Host "XAMPP not found. Enter full path to your XAMPP htdocs (or press Enter to abort)"
    if (-not $inputPath) { Write-Host "Aborted."; exit 1 }
    if (-not (Test-Path $inputPath)) { Write-Error "Path does not exist."; exit 1 }
    $dest = $inputPath
  }
}

$target = Join-Path $dest 'accirepp_api'

try {
  if (Test-Path $target) {
    Write-Host "Removing existing target: $target"
    Remove-Item -Recurse -Force -Path $target
  }
  Write-Host "Copying php-api from $source to $target..."
  Copy-Item -Recurse -Force -Path $source -Destination $target
  Write-Host "Deployed php-api to: $target"
  Write-Host "You can access the API at: http://localhost/accirepp_api/index.php"
} catch {
  Write-Error "Deployment failed: $_"
  exit 1
}
