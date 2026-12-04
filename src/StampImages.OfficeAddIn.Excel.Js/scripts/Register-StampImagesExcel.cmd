@echo off
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0Register-StampImagesExcel.ps1"
set "scriptExitCode=%ERRORLEVEL%"
pause
exit /b %scriptExitCode%
