@echo off
setlocal enabledelayedexpansion
set "ROOT=%~dp0"

if /I "%~1%~2"=="allstart" goto :start_all
if /I "%~1%~2"=="allstop" goto :stop_all

echo Usage:
echo   decuise all start   - Start Cloudflare Tunnel (youpi-pg) and YouPI-PG Gateway
echo   decuise all stop    - Stop Cloudflare Tunnel and YouPI-PG Gateway
exit /b 1

:start_all
echo [decuIse] Starting Cloudflare Tunnel (youpi-pg)...
tasklist /FI "IMAGENAME eq cloudflared.exe" 2>NUL | find /I "cloudflared.exe" >NUL
if errorlevel 1 (
  start "decuIse Cloudflare Tunnel" /MIN "%ROOT%YouPI-PG-main\cloudflared.exe" tunnel --no-autoupdate run youpi-pg
) else (
  echo [decuIse] Cloudflare Tunnel is already running.
)

echo [decuIse] Starting YouPI-PG Payment Gateway...
start "decuIse YouPI-PG Gateway" /D "%ROOT%YouPI-PG-main" cmd /k "npm run dev"

echo [decuIse] Tunnel (https://pay-api.decuise.in) and YouPI-PG (http://localhost:6001) launched.
echo [decuIse] Run "decuise all stop" to stop both services.
exit /b 0

:stop_all
echo [decuIse] Stopping Cloudflare Tunnel and YouPI-PG Gateway...
taskkill /IM cloudflared.exe /F >NUL 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8090 :6100 :7000 :6001 :6002 :6003" ^| findstr "LISTENING"') do (
  taskkill /PID %%p /F >NUL 2>&1
)
echo [decuIse] All tunnel and gateway services stopped.
exit /b 0
