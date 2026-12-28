@echo off
rem Opens the model viewer for development in your browser. Close this window to stop it.
cd /d "%~dp0"
if not exist node_modules call npm ci
call npm run inspect
