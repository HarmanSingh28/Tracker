@echo off
rem Runs the Hindsight server in the foreground. This is what the
rem "Hindsight Memory Server" scheduled task launches at logon: the task
rem stays alive for as long as the server runs, so the server is always up
rem without anyone starting or stopping it by hand.
rem
rem Manual control still works: scripts\hindsight.ps1 up|down|restart|status|logs
setlocal
cd /d "%~dp0.."
set "PYTHONIOENCODING=utf-8"
set "PYTHONUTF8=1"

rem Rotate the stdout log so it cannot grow without bound. 32 MB is far more
rem than a few weeks of normal operation, and one rotation keeps the previous
rem run around for post-mortems without filling the disk.
if exist "hindsight-server.log" (
    for %%A in ("hindsight-server.log") do if %%~zA GTR 33554432 (
        if exist "hindsight-server.log.old" del /q "hindsight-server.log.old"
        move /y "hindsight-server.log" "hindsight-server.log.old" >nul
    )
)

"C:\Users\harma\AppData\Local\Programs\Python\Python311\Scripts\hindsight-api.exe" 1>>"hindsight-server.log" 2>>"hindsight-server.err.log"
