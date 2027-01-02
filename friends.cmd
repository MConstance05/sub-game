@echo off
rem A test version with the new submarine for invited friends. Close this window to end it for everybody.
cd /d "%~dp0"
if not exist node_modules call npm ci
node tools\boat\friends.mjs
pause
