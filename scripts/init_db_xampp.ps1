# PowerShell helper to run SQL script using XAMPP's mysql.exe
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$sql = Join-Path $scriptDir '..\db\create_accirepp_db.sql'

$common = @(
  'C:\xampp\mysql\bin\mysql.exe',
  Join-Path $env:ProgramFiles 'xampp\mysql\bin\mysql.exe',
  Join-Path ${env:ProgramFiles(x86)} 'xampp\mysql\bin\mysql.exe'
)

$mysql = $common | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $mysql) {
  $mysql = Read-Host "mysql.exe not found in common locations; enter full path to mysql.exe (or press Enter to abort)"
  if (-not (Test-Path $mysql)) { Write-Error "mysql.exe not found. Use phpMyAdmin or install XAMPP."; exit 1 }
}

$pw = Read-Host -AsSecureString "Enter MySQL root password (leave blank if none)"
$pwPlain = ''
if ($pw.Length -gt 0) {
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($pw)
  $pwPlain = [Runtime.InteropServices.Marshal]::PtrToStringAuto($ptr)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) | Out-Null
}

if ($pwPlain -eq '') {
  & $mysql -u root < $sql
} else {
  & $mysql -u root -p$pwPlain < $sql
}

if ($LASTEXITCODE -eq 0) { Write-Host "Database initialized successfully." } else { Write-Error "Failed to initialize database." }
