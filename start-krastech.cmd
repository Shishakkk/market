@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title KrasTech server

rem Если сервер уже работает, просто открываем сайт.
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4000/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 (
  echo Сайт уже запущен: http://localhost:4000
  start "" "http://localhost:4000"
  exit /b 0
)

rem Ищем Node.js: сначала в PATH, затем в типовых местах и в рантайме DSH.
set "NODE_EXE="
where node >nul 2>nul
if not errorlevel 1 set "NODE_EXE=node"
if not defined NODE_EXE if exist "C:\Program Files\nodejs\node.exe" set "NODE_EXE=C:\Program Files\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE if exist "%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" set "NODE_EXE=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"

if not defined NODE_EXE (
  echo Не найден Node.js. Установите Node.js 20+ или запустите проект из терминала DSH.
  pause
  exit /b 1
)

echo Запускаем сервер Красноярск Техника...
start "KrasTech server" cmd /k ""%NODE_EXE%" server\src\index.js"

rem Ждём, пока API ответит на /api/health (до 20 секунд).
powershell -NoProfile -Command "for ($i = 0; $i -lt 40; $i++) { try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4000/api/health' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 (
  echo Сервер не ответил за 20 секунд. Проверьте чёрное окно "KrasTech server".
  pause
  exit /b 1
)

echo Готово!
echo Витрина: http://localhost:4000
echo Админка: http://localhost:4000/admin/
start "" "http://localhost:4000"
exit /b 0
