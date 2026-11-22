# Capture one named window 1:1 via user32 PrintWindow.
# Use for an RDP/mstsc session: a full-virtual-screen grab of a windowed session is
# low-resolution and OCRs badly; the window handle gives a clean image.
param(
  [string]$ProcessName = 'mstsc',
  [string]$Out = 'C:\Users\GideoNatrix\AppData\Local\hermes\cache\scratch\window.png'
)
Add-Type -AssemblyName System.Drawing
$sig = @'
using System;using System.Runtime.InteropServices;using System.Drawing;
public class W {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  public struct RECT { public int Left,Top,Right,Bottom; }
}
'@
Add-Type -TypeDefinition $sig -ReferencedAssemblies System.Drawing
$p = Get-Process -Name $ProcessName -ErrorAction SilentlyContinue |
  Where-Object { $_.MainWindowTitle -ne '' } | Select-Object -First 1
if (-not $p) { Write-Error "no visible window for process $ProcessName"; exit 1 }
$h = $p.MainWindowHandle
$r = New-Object W+RECT
[void][W]::GetWindowRect($h, [ref]$r)
$w = $r.Right - $r.Left; $hh = $r.Bottom - $r.Top
$bmp = New-Object System.Drawing.Bitmap($w, $hh)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
[void][W]::PrintWindow($h, $hdc, 2)   # 2 = PW_RENDERFULLCONTENT
$g.ReleaseHdc($hdc); $g.Dispose()
$bmp.Save($Out)
Write-Output ("saved {0} ({1}x{2})" -f $Out, $w, $hh)
