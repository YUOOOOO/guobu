@echo off
cd /d "%~dp0"
start "Guobu API" node backend\server.js
start "Guobu Admin" node frontend\serve.js
start "Guobu Mobile" node mobile\serve.js
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:3620"
