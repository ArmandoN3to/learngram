' Abre o Learngram sem mostrar janela de terminal.
Set fso = CreateObject("Scripting.FileSystemObject")
here = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = "C:\Program Files\nodejs\node.exe"
If Not fso.FileExists(nodeExe) Then nodeExe = "node"
Set sh = CreateObject("WScript.Shell")
sh.Run """" & nodeExe & """ """ & here & "\abrir.mjs""", 0, False
