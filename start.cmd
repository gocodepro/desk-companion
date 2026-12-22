@echo off
cd /d "%~dp0"
title Companion - Wi-Fi
echo 1. Shared Wi-Fi through your router
echo 2. Direct Wi-Fi through Windows Mobile hotspot
choice /c 12 /n /m "Choose 1 or 2: "
if errorlevel 3 exit /b 1
if errorlevel 2 (
  call start-hotspot.cmd
  exit /b
)
python server.py --mode wifi
if errorlevel 1 pause
