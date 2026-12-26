@echo off
setlocal
cd /d "%~dp0"
title Promptcraft
if exist "Promptcraft.exe" (
  start "" "%~dp0Promptcraft.exe"
  exit /b
)
if exist "runtime\node.exe" (
  "runtime\node.exe" server.cjs --open
) else (
  node server.cjs --open
)
if errorlevel 1 pause
