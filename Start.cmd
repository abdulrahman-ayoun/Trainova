@echo off
setlocal
cd /d "%~dp0" || exit /b 1
echo Trainova - local development
echo This creates a separate TrainovaPortfolioV4 database.
echo Leave the API and Angular windows open while using the site.
powershell.exe -NoProfile -Command "if ((Get-NetTCPConnection -State Listen -LocalPort 5082,4282 -ErrorAction SilentlyContinue)) { Write-Host 'Stop the old API or Angular server on ports 5082 / 4282 first.'; exit 1 }; exit 0"
if errorlevel 1 goto failed
cd web
if not exist node_modules\.bin\ng.cmd call npm install --no-fund --no-audit
if errorlevel 1 goto failed
cd ..\api
dotnet build
if errorlevel 1 goto failed
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $env:TRAINING_DB_PASSWORD=[System.Net.NetworkCredential]::new('',(Read-Host 'Local postgres password' -AsSecureString)).Password; $api=Start-Process -FilePath 'dotnet.exe' -ArgumentList 'run --no-build --launch-profile TrainingCenter.Api' -WorkingDirectory (Get-Location).Path -PassThru; for($i=0;$i -lt 90;$i++){if($api.HasExited){exit 1}; if(Get-NetTCPConnection -State Listen -LocalPort 5082 -ErrorAction SilentlyContinue){exit 0}; Start-Sleep -Seconds 1};exit 1"
if errorlevel 1 goto failed
if exist "%LOCALAPPDATA%\Trainova\Demo-Accounts-V4.txt" start "" notepad.exe "%LOCALAPPDATA%\Trainova\Demo-Accounts-V4.txt"
cd ..\web
start "Trainova UI" cmd /k npm start -- --port 4282 --open
echo Open http://localhost:4282
pause
exit /b 0
:failed
echo Unable to start. Check the API window and the first error above.
pause
exit /b 1
