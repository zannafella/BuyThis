@echo off
title BuyThis
cd /d "%~dp0"
rem Already running, maybe without a window? Then just open it.
curl -sf -m 2 -o nul http://localhost:8080/phone.json && (start http://localhost:8080 & exit /b)
where node >nul 2>nul || (echo BuyThis needs Node.js: https://nodejs.org & pause & exit /b 1)
rem The download comes with dist already built. From source, build it once.
if not exist dist\index.html (call npm install && call npm run build)
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:8080"
node server\server.mjs --port 8080
pause
