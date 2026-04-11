@echo off
title GateKeep - AI Financial Analyzer
cd /d "%~dp0"

echo.
echo   ========================================
echo      GateKeep - AI Financial Analyzer
echo      Powered by Cerebras AI + React
echo   ========================================
echo.

echo   Freeing port 8000...
taskkill /F /IM python.exe /FI "WINDOWTITLE eq *main.py*" >nul 2>&1

echo   Installing Python dependencies...
pip install fastapi uvicorn pdfplumber requests python-multipart -q 2>nul
if errorlevel 1 (
    echo   ERROR: pip install failed. Make sure Python is installed.
    pause
    exit /b 1
)

echo   Installing frontend dependencies...
cd frontend
call npm install --silent 2>nul
cd ..

echo.
echo   Starting backend at http://localhost:8000
echo   Starting frontend at http://localhost:5173
echo   Press Ctrl+C to stop.
echo.

start "GateKeep Backend" cmd /c "cd server && python main.py"
timeout /t 2 >nul
start "" http://localhost:5173
cd frontend
call npm run dev
