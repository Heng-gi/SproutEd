@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist .env (
  powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference = 'Stop'; 'POSTGRES_PASSWORD=' + [guid]::NewGuid().ToString('N') | Out-File -FilePath .env -NoClobber -Encoding ascii"
  if errorlevel 1 goto failed
  echo [SproutEd] Created .env with a random database password. Keep this file.
)
docker compose up -d --build --wait
if errorlevel 1 goto failed
for /f "delims=" %%a in ('docker compose port app 4175') do echo [SproutEd] Open http://%%a/
pause
exit /b 0

:failed
echo [SproutEd] Startup failed. Check Docker and POSTGRES_PASSWORD in .env.
pause
exit /b 1
