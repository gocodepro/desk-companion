@echo off
cd /d "%~dp0"
title Companion - Laptop Wi-Fi hotspot
python server.py --mode hotspot
if errorlevel 1 pause
