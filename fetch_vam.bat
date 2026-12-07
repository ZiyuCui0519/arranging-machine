@echo off
REM Double-click to download vases from the V^&A collections (needs internet, a few minutes).
cd /d "%~dp0"
echo Downloading vases from the V^&A collections...
python scripts\fetch_vam.py 200
echo.
echo Finished. You can close this window.
pause
