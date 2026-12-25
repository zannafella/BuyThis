@echo off
title BuyThis
cd /d "%~dp0"
where node >nul 2>nul || (echo BuyThis needs Node.js: https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
if not exist dist\index.html call npm run build
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:8080"
node server\server.mjs --port 8080
pause
