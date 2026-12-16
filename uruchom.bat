@echo off
rem Uruchamia symulator: model w Pythonie + mapa w przegladarce.
setlocal
title Symulator Miejskiej Wyspy Ciepla
cd /d "%~dp0"
set "TEST=import sys; sys.exit(sys.version_info < (3, 9))"

rem Zwykly Python. Probne polecenie odrzuca pusty skrot do Microsoft Store.
py -3 -c "%TEST%" >nul 2>nul
if not errorlevel 1 (
    py -3 -m uhi %*
    goto koniec
)
python -c "%TEST%" >nul 2>nul
if not errorlevel 1 (
    python -m uhi %*
    goto koniec
)

rem Bez instalacji: Python z programu QGIS.
set "QGISPY="
for /d %%Q in ("%ProgramFiles%\QGIS*") do for /d %%P in ("%%~Q\apps\Python3*") do (
    "%%~P\python.exe" -c "%TEST%" >nul 2>nul
    if not errorlevel 1 set "QGISPY=%%~P\python.exe"
)
if defined QGISPY (
    "%QGISPY%" -m uhi %*
    goto koniec
)

echo Nie znaleziono Pythona 3.9 lub nowszego.
echo Zainstaluj go ze strony https://www.python.org/downloads/
echo i przy instalacji zaznacz "Add python.exe to PATH".
pause
exit /b 1

:koniec
if errorlevel 1 pause
