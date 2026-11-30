@echo off
cd /d "%~dp0"
echo ==========================================
echo   cloud-interview  frontend  (static)
echo   address : http://127.0.0.1:5173
echo ==========================================
echo.
runtime\python\python.exe frontend_server.py 5173 frontend
echo.
echo [frontend stopped] press any key to close
pause >nul
