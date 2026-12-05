@echo off
setlocal
set "ELECTRON_RUN_AS_NODE="
set "APP=%~dp0release\win-unpacked\GameCollection.exe"

if not exist "%APP%" (
  echo GameCollection.exe not found:
  echo   %APP%
  pause
  exit /b 1
)

start "" "%APP%" %*
