@echo off
cd /d "%~dp0"
echo ==========================================
echo   cloud-interview  backend  (API)
echo   default : http://127.0.0.1:8787
echo   port    : start-backend.bat --port 8790
echo   expose  : start-backend.bat --host 0.0.0.0
echo ==========================================
echo.
runtime\python\python.exe backend\server.py %*
echo.
echo [backend stopped] press any key to close
pause >nul
