@echo off
cd /d "%~dp0"
echo Starting backend (8787) and frontend (5173) ...
start "cloud-interview backend 8787" cmd /c "runtime\python\python.exe backend\server.py"
timeout /t 4 /nobreak >nul
start "cloud-interview frontend 5173" cmd /c "runtime\python\python.exe frontend_server.py 5173 frontend"
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:5173/login.html
echo Opened http://127.0.0.1:5173/login.html
timeout /t 2 >nul
