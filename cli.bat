@echo off
rem Prompt maker commands: cli.bat setup^|start^|stop^|doctor^|update^|version
node "%~dp0cli.js" %*
if "%~1"=="" pause
