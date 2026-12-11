@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
echo 正在启动 D.I.O x 408 数据结构交叉学习工坊 (http://127.0.0.1:8788)...
start "" http://127.0.0.1:8788
python app.py --port 8788
pause
