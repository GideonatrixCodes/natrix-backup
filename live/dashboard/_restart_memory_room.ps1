$ErrorActionPreference='Stop'
Stop-Process -Id 13616 -Force
Start-Sleep -Milliseconds 900
$py='C:\Users\GideoNatrix\AppData\Local\Python\pythoncore-3.12-64\pythonw.exe'
$script='C:\Users\GideoNatrix\jarvis-network\server.py'
Start-Process -FilePath $py -ArgumentList $script -WorkingDirectory 'C:\Users\GideoNatrix\jarvis-network' -WindowStyle Hidden
Start-Sleep -Seconds 3
try {
  $d=Invoke-RestMethod -Uri 'http://127.0.0.1:8768/team-memory' -TimeoutSec 8
  Write-Output ('API_OK decisions='+$d.counts.decisions+' lessons='+$d.counts.lessons+' projects='+$d.counts.projects+' specialists='+$d.specialists.Count)
} catch {
  Write-Output ('API_ERROR '+$_.Exception.Message)
  Get-Content 'C:\Users\GideoNatrix\jarvis-network\server.log' -Tail 25
}
