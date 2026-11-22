' Launch the Natrix OS GitHub backup watchdog hidden (pythonw), single instance (lock port 8772).
' Install: copy this file into
'   %APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\
Option Explicit
Dim ws, candidates, i, fso, script
Set ws = CreateObject("Wscript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

script = "C:\Users\GideoNatrix\natrix-backup\tools\natrix_backup_sync.py"
If Not fso.FileExists(script) Then WScript.Quit

candidates = Array( _
  "C:\Users\GideoNatrix\AppData\Local\hermes\tools\python-3.14.9+20261021-win32-x64\pythonw.exe", _
  "D:\OmniVoice\.venv\Scripts\pythonw.exe" _
)

For i = 0 To UBound(candidates)
  If fso.FileExists(candidates(i)) Then
    ws.Run """" & candidates(i) & """ """ & script & """", 0, False
    WScript.Quit
  End If
Next
