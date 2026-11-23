$c=Get-NetTCPConnection -LocalPort 8768 -State Listen -ErrorAction SilentlyContinue
$c | Select-Object LocalAddress,LocalPort,OwningProcess | Format-Table -AutoSize
foreach($x in $c){Get-CimInstance Win32_Process -Filter ("ProcessId="+$x.OwningProcess) | Select-Object ProcessId,ExecutablePath,CommandLine | Format-List}
