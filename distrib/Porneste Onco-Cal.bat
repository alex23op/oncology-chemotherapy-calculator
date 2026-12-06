@echo off
rem Onco-Cal - pornire intr-un profil de browser separat, folosit DOAR pentru aplicatie.
rem Pastrati acest fisier in acelasi folder cu oncologie.html.
rem Alte fisiere HTML deschise in browserul obisnuit nu pot citi datele din acest profil.
setlocal
set "APPFILE=%~dp0oncologie.html"
set "PROFIL=%LOCALAPPDATA%\OncoCal\ProfilBrowser"
if not exist "%APPFILE%" (
  echo Nu gasesc oncologie.html langa acest fisier.
  pause
  exit /b 1
)
set "B=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" set "B=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" (
  echo Nu gasesc Google Chrome sau Microsoft Edge.
  pause
  exit /b 1
)
set "URL=file:///%APPFILE:\=/%"
start "" "%B%" --user-data-dir="%PROFIL%" --no-first-run --no-default-browser-check --app="%URL%"
endlocal
