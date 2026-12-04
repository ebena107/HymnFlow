@echo off
rem Double-click to start the HymnFlow phone remote / stage view server.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-remote.ps1" %*
pause
