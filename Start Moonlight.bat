@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "process.exit(Number(process.versions.node.split(String.fromCharCode(46))[0]) >= 26 ? 0 : 1)"
if errorlevel 1 goto oldnode
if exist .setup-again goto setup
if exist node_modules goto run
:setup
echo Setting Moonlight up. This happens once and needs the internet.
call npm ci --ignore-scripts
if errorlevel 1 goto nosetup
if exist .setup-again del .setup-again
:run
echo Keep this window open while you use Moonlight. To stop Moonlight, close it.
set MOONLIGHT_OPEN=1
node start.mjs %*
if errorlevel 76 goto end
if errorlevel 75 goto again
goto end
:again
set MOONLIGHT_OPEN=
if exist .setup-again goto setup
goto run
:nonode
echo Moonlight needs Node 26 or later. Install it from https://nodejs.org and open this file again.
goto end
:oldnode
echo Moonlight needs Node 26 or later. Install the newest from https://nodejs.org and open this file again.
goto end
:nosetup
echo The set-up did not finish. Check your internet connection and open this file again.
:end
echo.
pause
