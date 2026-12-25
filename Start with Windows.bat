@echo off
title BuyThis
rem Turns starting with Windows on, or off again if it was on.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server\startup.ps1"
pause
