@echo off
setlocal
cd /d "%~dp0" || exit /b 1
if not exist "app\node.exe" (
  echo Please extract the entire ZIP before running SproutEd.
  pause
  exit /b 1
)
"app\node.exe" "app\scripts\windows\launch.mjs"
if errorlevel 1 pause
