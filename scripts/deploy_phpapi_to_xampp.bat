@echo off
REM Batch helper to copy php-api into XAMPP htdocs
SETLOCAL
set SCRIPT_DIR=%~dp0
set SOURCE=%SCRIPT_DIR%..\php-api

set DEST=
if exist "C:\xampp\htdocs" set DEST=C:\xampp\htdocs
if "%DEST%"=="" if exist "%ProgramFiles%\xampp\htdocs" set DEST=%ProgramFiles%\xampp\htdocs
if "%DEST%"=="" if exist "%ProgramFiles(x86)%\xampp\htdocs" set DEST=%ProgramFiles(x86)%\xampp\htdocs


if "%DEST%"=="" (
  echo Could not find XAMPP htdocs in common locations. Searching drives C:..Z: for \xampp...
  for %%D in (C D E F G H I J K L M N O P Q R S T U V W X Y Z) do (
    if exist "%%D:\xampp\htdocs" (
      set DEST=%%D:\xampp\htdocs
      goto :foundDest
    )
    if exist "%%D:\xampp" (
      REM prefer htdocs under the found xampp
      if exist "%%D:\xampp\htdocs" (
        set DEST=%%D:\xampp\htdocs
        goto :foundDest
      ) else (
        set DEST=%%D:\xampp
        goto :foundDest
      )
    )
  )
  echo No XAMPP installation found on drive roots.
  set /p DEST=Enter full path to your XAMPP htdocs (or press Enter to abort):
  if "%DEST%"=="" (
    echo Aborting.
    goto :eof
  )
  if not exist "%DEST%" (
    echo Path does not exist: %DEST%
    goto :eof
  )
)
:foundDest

set TARGET=%DEST%\accirepp_api

echo Copying "%SOURCE%" to "%TARGET%"...
if exist "%TARGET%" (
  echo Removing existing target...
  rmdir /s /q "%TARGET%"
)

xcopy "%SOURCE%" "%TARGET%" /E /I /Y > nul
if %ERRORLEVEL%==0 (
  echo Deployed php-api to: %TARGET%
  echo You can access the API at: http://localhost/accirepp_api/index.php
) else (
  echo Deployment failed. Check paths and permissions.
)

ENDLOCAL
