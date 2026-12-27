@echo off
setlocal
cd /d "%~dp0"
if exist "dist\FrameGuard\FrameGuard.exe" (
    start "" "%~dp0dist\FrameGuard\FrameGuard.exe" %*
    exit /b
)
if exist "vendor\electron\electron.exe" (
    start "" "%~dp0vendor\electron\electron.exe" "%~dp0." %*
    exit /b
)
if exist "node_modules\electron\dist\electron.exe" (
    start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0." %*
    exit /b
)
echo FrameGuard runtime missing. See README.md
pause
