@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0publish-code.ps1"
echo.
echo Done. Press any key to exit...
pause >nul
