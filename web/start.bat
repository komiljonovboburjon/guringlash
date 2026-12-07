@echo off
cd /d "%~dp0"
if not exist .env (copy .env.example .env & notepad .env)
start "" http://localhost:3000
node --env-file=.env server.mjs
pause
