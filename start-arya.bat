@echo off
rem ---------------------------------------------------------------
rem  Arya - HM Design Consultant : one-click launcher for Windows
rem  Needs no admin rights and no installed Node.js. It uses the
rem  portable Node.js in the "node" folder next to this file.
rem ---------------------------------------------------------------
setlocal
cd /d "%~dp0"
title Arya - HM Design Consultant

if exist "%~dp0node\node.exe" (
  set "PATH=%~dp0node;%PATH%"
) else (
  where node >nul 2>nul || (
    echo [ERROR] node\node.exe not found. Re-extract the Arya zip so the "node" folder sits next to this file.
    pause & exit /b 1
  )
)

rem --- First run: create .env and ask for an API key ---------------
if not exist ".env" copy ".env.example" ".env" >nul
findstr /r /b /c:"ANTHROPIC_API_KEY=sk-" /c:"GEMINI_API_KEY=." ".env" >nul && goto havekey
echo.
echo  First-time setup: Arya needs an AI key. Either:
echo    - FREE Google Gemini key (starts with AIza) from https://aistudio.google.com/apikey
echo    - or Anthropic Claude key (starts with sk-ant-) from https://console.anthropic.com
echo.
set "KEY="
set /p "KEY=Paste your key here and press Enter: "
if not defined KEY (echo No key entered. & pause & exit /b 1)
set "KEYVAR=GEMINI_API_KEY"
if /i "%KEY:~0,7%"=="sk-ant-" set "KEYVAR=ANTHROPIC_API_KEY"
> ".env.tmp" echo %KEYVAR%=%KEY%
findstr /v /b /c:"%KEYVAR%=" ".env" >> ".env.tmp"
move /y ".env.tmp" ".env" >nul
echo Key saved in .env as %KEYVAR%
:havekey

rem --- Install libraries if this copy has none --------------------
if not exist "node_modules\@anthropic-ai\sdk" (
  echo Installing libraries ^(one time^)...
  call npm install --omit=dev || (echo [ERROR] npm install failed - see above. & pause & exit /b 1)
)

rem --- Corporate network: reuse the Windows proxy and certificates --
set NODE_USE_ENV_PROXY=1
set NODE_NO_WARNINGS=1
if not defined HTTPS_PROXY (
  for /f "tokens=3" %%E in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyEnable 2^>nul ^| find "ProxyEnable"') do (
    if "%%E"=="0x1" for /f "tokens=3" %%P in ('reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyServer 2^>nul ^| find "ProxyServer"') do set "WINPROXY=%%P"
  )
)
if defined WINPROXY (
  echo %WINPROXY% | find "=" >nul && (
    echo Note: per-protocol proxy detected; set HTTPS_PROXY yourself in this file if requests fail.
  ) || (
    set "HTTPS_PROXY=http://%WINPROXY%"
    set "HTTP_PROXY=http://%WINPROXY%"
    echo Using Windows proxy %WINPROXY%
  )
)

rem --- Start server and open the browser --------------------------
set "ARYA_PORT=3000"
for /f "tokens=2 delims==" %%P in ('findstr /r /b /c:"PORT=[0-9]" ".env"') do set "ARYA_PORT=%%P"
echo.
echo  Starting Arya on http://localhost:%ARYA_PORT%  (keep this window open; close it to stop Arya)
echo.
start "" cmd /c "timeout /t 4 >nul & start http://localhost:%ARYA_PORT%"
node --use-system-ca server\index.js
echo.
echo Arya stopped.
pause
