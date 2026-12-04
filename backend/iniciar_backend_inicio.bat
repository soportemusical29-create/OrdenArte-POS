@echo off
rem OrdenArte - backend en red (arranca con Windows, minimizado)
cd /d "C:\Users\pc\Documents\Default Project\softrestaurant-pos\backend"
start "" /min cmd /c "call .venv\Scripts\activate.bat && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"
