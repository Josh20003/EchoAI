@echo off
setlocal
cd /d "%~dp0"
title EchoAI
if not exist "node_modules\vite\bin\vite.js" (
  echo Install the project dependencies first with npm ci --legacy-peer-deps
  pause
  exit /b 1
)

set "BROWSER=none"
set "api=http://127.0.0.1:3001/health"
set "chat=http://127.0.0.1:3000/chat"
echo Starting EchoAI. Keep the minimized EchoAI windows open while using the website.
call :check "%api%"
if errorlevel 1 start "EchoAI API" /min node.exe server.js
call :check "%chat%"
if errorlevel 1 start "EchoAI Website" /min node.exe node_modules\vite\bin\vite.js --host 127.0.0.1 --port 3000 --strictPort

for /L %%i in (1,1,10) do (
  call :check "%api%" && call :check "%chat%" && goto ready
  timeout /t 1 /nobreak >nul
)
echo EchoAI could not start. Check the EchoAI windows for errors on ports 3000 and 3001.
pause
exit /b 1

:ready
echo EchoAI is ready at %chat%
if /i not "%~1"=="--no-open" start "" "%chat%"
exit /b 0

:check
curl.exe --noproxy "*" --fail --silent --max-time 2 --output NUL "%~1"
exit /b %errorlevel%
