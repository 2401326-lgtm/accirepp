@echo off
REM XAMPP helper to run SQL script that creates accirepp_db
SETLOCAL
set SQL_FILE=%~dp0..\db\create_accirepp_db.sql

set MYSQL_EXE=
if exist "C:\xampp\mysql\bin\mysql.exe" set MYSQL_EXE=C:\xampp\mysql\bin\mysql.exe
if exist "%ProgramFiles%\xampp\mysql\bin\mysql.exe" set MYSQL_EXE=%ProgramFiles%\xampp\mysql\bin\mysql.exe
if exist "%ProgramFiles(x86)%\xampp\mysql\bin\mysql.exe" set MYSQL_EXE=%ProgramFiles(x86)%\xampp\mysql\bin\mysql.exe

if "%MYSQL_EXE%"=="" (
  echo Could not find mysql.exe in common XAMPP locations.
  set /p MYSQL_EXE=Enter full path to mysql.exe (or press Enter to cancel):
  if "%MYSQL_EXE%"=="" (
    echo Aborting. You can run the SQL using phpMyAdmin or the mysql client.
    goto :eof
  )
)

echo Using %MYSQL_EXE%
set /p MYSQL_PW=Enter MySQL root password (leave blank for none):

if "%MYSQL_PW%"=="" (
  "%MYSQL_EXE%" -u root < "%SQL_FILE%"
) else (
  "%MYSQL_EXE%" -u root -p%MYSQL_PW% < "%SQL_FILE%"
)

if %ERRORLEVEL%==0 (
  echo Database initialized successfully.
) else (
  echo Error initializing database. Check credentials and that the MySQL server is running.
)

ENDLOCAL
