@echo off
rem Abre o Learngram. Na primeira vez instala o que falta e gera o app;
rem depois a configuracao inicial cria o atalho "Learngram" na area de trabalho.
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (
  echo O Learngram precisa do Node.js 20.19 ou mais novo: https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando o Learngram pela primeira vez, pode levar alguns minutos...
  call npm install --no-fund --no-audit || (pause & exit /b 1)
)
echo Abrindo o Learngram...
node launcher\abrir.mjs
