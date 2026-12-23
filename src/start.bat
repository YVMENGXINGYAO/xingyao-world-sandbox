@echo off
echo 启动世界沙盘推演器...
echo.
echo 请在浏览器中访问: http://localhost:8000
echo.
cd /d "%~dp0"
python -m http.server 8000
pause