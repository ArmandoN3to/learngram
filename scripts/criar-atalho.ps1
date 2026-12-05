# Cria o atalho "Learngram" na área de trabalho (Windows).
# O atalho liga um servidor local escondido (só este computador acessa) e abre o
# Learngram numa janela própria do Edge ou do Chrome, como se fosse um programa.
$root = Split-Path -Parent $PSScriptRoot
$launcher = Join-Path $root 'launcher'
$desk = [Environment]::GetFolderPath('Desktop')

$sh = New-Object -ComObject WScript.Shell
$lnk = $sh.CreateShortcut((Join-Path $desk 'Learngram.lnk'))
$lnk.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'
$lnk.Arguments = '"' + (Join-Path $launcher 'Learngram.vbs') + '"'
$lnk.WorkingDirectory = $launcher
$lnk.IconLocation = (Join-Path $launcher 'learngram.ico') + ',0'
$lnk.Description = 'Learngram - seus cursos do Telegram'
$lnk.Save()
"Atalho criado em $desk\Learngram.lnk"
