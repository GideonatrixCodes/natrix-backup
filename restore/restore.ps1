<#
.SYNOPSIS
  Restore the Natrix OS backup onto this machine.

.DESCRIPTION
  Copies the backed-up Hermes profile, per-bot profiles, Obsidian brain text trees and
  Jarvis dashboard into place, then rebuilds the directory junctions Hermes expects.

  Secrets (.env, auth.json) are NOT restored by design — see SECRETS.md.

.PARAMETER Repo
  Path to the cloned natrix-backup repo. Defaults to the parent of this script's folder.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\restore\restore.ps1

.NOTES
  Run in an ordinary PowerShell window. No admin rights required. Safe to re-run:
  it overwrites restored files but never deletes anything that is not in the backup.
#>
[CmdletBinding()]
param(
    [string]$Repo  = (Split-Path -Parent $PSScriptRoot),
    [string]$Hermes = "$env:LOCALAPPDATA\hermes",
    [string]$Vault  = "D:\mysecondbrain_gideonatrix\mysecondbrain",
    [string]$Dash   = "$env:USERPROFILE\jarvis-network"
)

$ErrorActionPreference = 'Stop'
$live = Join-Path $Repo 'live'

if (-not (Test-Path (Join-Path $live 'hermes'))) {
    throw "No backup found at '$live'. Clone it first:`n  git clone https://github.com/GideonatrixCodes/natrix-backup.git $Repo"
}

function Copy-Tree {
    param([string]$Src, [string]$Dst)
    if (-not (Test-Path $Src)) { Write-Host "  skip (not in backup): $Src"; return 0 }
    New-Item -ItemType Directory -Force -Path $Dst | Out-Null
    # /E all subdirs, no /MIR so extra live files are left alone, exit codes 0-7 are success
    robocopy $Src $Dst /E /COPY:DAT /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
    $rc = $LASTEXITCODE
    if ($rc -ge 8) { Write-Warning "robocopy failed for $Src (code $rc)"; return 1 }
    return 0
}

function Set-Junction {
    param([string]$Link, [string]$Target)
    if (-not (Test-Path $Target)) { Write-Host "  skip junction (target missing): $Link"; return }
    $existing = Get-Item $Link -ErrorAction SilentlyContinue
    if ($existing) {
        if ($existing.LinkType -eq 'Junction' -and [string]$existing.Target -eq $Target) {
            Write-Host "  ok: $Link"
            return
        }
        if ($existing.LinkType -eq 'Junction') { $existing.Delete() }
        else { Rename-Item $Link "$Link.pre-restore" -ErrorAction SilentlyContinue }
    }
    New-Item -ItemType Junction -Path $Link -Target $Target | Out-Null
    Write-Host "  junction: $Link -> $Target"
}

Write-Host "Restoring from: $Repo"
Write-Host "Hermes profile : $Hermes"
Write-Host "Obsidian brain : $Vault"
Write-Host "Dashboard      : $Dash"
Write-Host ''

$fail = 0
$fail += Copy-Tree (Join-Path $live 'hermes')    $Hermes
$fail += Copy-Tree (Join-Path $live 'profiles')  (Join-Path $Hermes 'profiles')
$fail += Copy-Tree (Join-Path $live 'vault')     $Vault
$fail += Copy-Tree (Join-Path $live 'dashboard') $Dash

Write-Host ''
Write-Host 'Rebuilding junctions...'
Set-Junction (Join-Path $Hermes 'skills')         (Join-Path $Vault 'skills')
Set-Junction (Join-Path $Hermes 'desktop-plugins') (Join-Path $Vault 'desktop-plugins')
Set-Junction (Join-Path $Vault 'plugins')         (Join-Path $Hermes 'plugins')

Write-Host ''
if ($fail -gt 0) {
    Write-Warning "Restore finished with $fail warning(s). See the robocopy output above."
} else {
    Write-Host 'Restore complete.' -ForegroundColor Green
}

Write-Host @'

Next steps:
  1. Re-enter your keys  ->  see SECRETS.md  (->  %LOCALAPPDATA%\hermes\.env)
  2. Sign back in        ->  hermes auth login ; hermes model
  3. Start auto-sync     ->  restore\start_sync.vbs   (or: python tools\natrix_backup_sync.py)
  4. Verify              ->  hermes doctor ; hermes config get model.default
'@
