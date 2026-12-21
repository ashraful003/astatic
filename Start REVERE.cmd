@echo off
title REVERE Clinic
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js was not found. Install it from https://nodejs.org and try again. & pause & exit /b 1)
node scripts\clinic.mjs %*
if errorlevel 1 pause
