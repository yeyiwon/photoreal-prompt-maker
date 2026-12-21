@echo off
rem Double-click to start. Checks what is needed (asks before installing anything), then opens the browser.
rem Closing this window stops the program. Messages are shown in Korean by setup.ps1.
cd /d "%~dp0"
powershell -NoProfile -File "%~dp0setup.ps1" -Start
if not errorlevel 1 exit /b 0
echo Setup failed. Keep system policies enabled.
echo With Node.js 22 or later, you can start without setup.
node -e "process.exit(Number(process.versions.node.split('.')[0]) < 22 ? 1 : 0)"
if errorlevel 1 (
  echo Install Node.js LTS from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
choice /M "Start using the installed Node.js runtime"
if errorlevel 2 exit /b 1
node smart/server.js --open
if errorlevel 1 pause
