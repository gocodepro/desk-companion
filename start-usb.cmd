@echo off
cd /d "%~dp0"
title Companion - Android USB
python server.py --mode usb
if errorlevel 1 pause
