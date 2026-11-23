@echo off
title Aria front desk - demo
cd /d "%~dp0"
if not exist node_modules (
  echo Installing packages the first time. This takes a minute or two...
  call npm ci --no-audit --no-fund
)
if not exist .next\BUILD_ID (
  echo Preparing the demo the first time...
  call npm run build
)
echo.
echo  Aria demo studio: http://localhost:5440/studio
echo  Keep this window open during the meeting. Close it to stop.
echo  Works without internet (only voice listening needs it).
echo.
start "" http://localhost:5440/studio
call npm run start
