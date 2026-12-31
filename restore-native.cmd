@echo off
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
node launch.mjs --remove
popd
pause
