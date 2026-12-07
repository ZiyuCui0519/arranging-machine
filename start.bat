@echo off
REM Double-click to start The Arranging Machine.
cd /d "%~dp0"
echo Starting The Arranging Machine...
echo Keep this window open while you use the website. Close it to stop.
start "" cmd /c "timeout /t 2 >nul & start http://localhost:8000"
python server.py
pause
