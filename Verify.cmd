@echo off
setlocal
cd /d "%~dp0web"
if not exist node_modules\.bin\ng.cmd call npm install --no-audit --no-fund
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
cd ..\api
dotnet build
if errorlevel 1 goto failed
powershell.exe -NoProfile -Command "$env:TRAINING_DB_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'Local postgres password' -AsSecureString)).Password; $env:TRAINOVA_DEMO_PASSWORD='VerificationBase'; node ../QA/api.mjs;exit $LASTEXITCODE"
if errorlevel 1 goto failed
echo Tests passed
pause
exit /b 0
:failed
echo Verification incomplete
pause
exit /b 1
