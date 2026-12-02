@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 (
  if exist "C:\Users\Windows\.trae-cn\binaries\node\versions\24.20.0\node.exe" (
    set "NODE_EXE=C:\Users\Windows\.trae-cn\binaries\node\versions\24.20.0\node.exe"
  )
)

"%NODE_EXE%" server.mjs
if errorlevel 1 (
  echo.
  echo 启动失败：未找到 Node.js，请先安装 https://nodejs.org
  pause
)
