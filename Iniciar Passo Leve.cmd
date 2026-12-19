@echo off
setlocal
cd /d "%~dp0"
set "APP_URL=http://127.0.0.1:4173/"
curl.exe --silent --max-time 2 --noproxy "*" "%APP_URL%" | findstr /i /c:"Passo Leve" >nul
if not errorlevel 1 (
    start "" "%APP_URL%"
    exit /b 0
)
if not exist "node_modules\.bin\vite.cmd" (
    call npm.cmd ci
    if errorlevel 1 goto falha
)
if not exist "dist\index.html" (
    call npm.cmd run build
    if errorlevel 1 goto falha
)
echo Passo Leve em %APP_URL%
echo Mantenha esta janela aberta durante o uso.
call npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort --open
if not errorlevel 1 exit /b 0
:falha
echo Nao foi possivel iniciar. Confira o Node.js, o npm e a porta 4173.
pause
exit /b 1
