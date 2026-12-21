@echo off
rem Double-click to start. Checks what is needed (asks before installing anything), then opens the browser.
rem Closing this window stops the program. Messages are shown in Korean by setup.ps1.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" -Start
if errorlevel 1 pause
