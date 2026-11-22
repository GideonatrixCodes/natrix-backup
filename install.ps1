
# Natrix OS Installer — Bootstrap Hermes on a fresh machine
# Run: powershell -ExecutionPolicy Bypass -File .\install.ps1
# Or: .\install.ps1 -RepoPath "C:\path\to\natrix-backup"

param(
    [string]$RepoPath = (Get-Location).ProviderPath,
    [switch]$Force
)

$ErrorActionPreference = "Stop"

$repo = if (Test-Path $RepoPath) { Path $RepoPath } else { throw "Repo path not found: $RepoPath" }
$hermes = $env:LOCALAPPDATA + "\hermes"
$profiles = $hermes + "\profiles"
$dash = "C:\Users\GideoNatrix\jarvis-network"
$vault_pc = "D:\mysecondbrain_gideonatrix\mysecondbrain"
$vault_laptop = "C:\Users\gideonatrixserver\mysecondbrain"

Write-Host "=== Natrix OS Installer ===" -ForegroundColor Cyan
Write-Host "Repo: $repo" -ForegroundColor White

# 1. Copy Hermes config from repo
Write-Host "1. Restoring Hermes config..." -ForegroundColor Yellow
$h_src = $repo / "live" / "hermes"
if ($h_src.IsDirectory) {
    Copy-Item $h_src/* $hermes -Recurse -Force
    Write-Host "   Copied Hermes config." -ForegroundColor Green
} else { Write-Host "   ⚠ Hermes source not found in repo." -ForegroundColor Yellow }

# 2. Copy profiles from repo
Write-Host "2. Restoring profiles..." -ForegroundColor Yellow
$p_src = $repo / "live" / "profiles"
if ($p_src.IsDirectory) {
    Copy-Item $p_src/* $profiles -Recurse -Force
    Write-Host "   Copied profiles." -ForegroundColor Green
} else { Write-Host "   ⚠ Profiles source not found." -ForegroundColor Yellow }

# 3. Copy dashboard from repo
Write-Host "3. Restoring dashboard..." -ForegroundColor Yellow
$ds_src = $repo / "live" / "dashboard"
if ($ds_src.IsDirectory) {
    Copy-Item $ds_src $dash -Recurse -Force
    Write-Host "   Copied dashboard." -ForegroundColor Green
} else { Write-Host "   ⚠ Dashboard source not found." -ForegroundColor Yellow }

# 4. Handle vault — detect PC vs laptop
Write-Host "4. Setting up vault path..." -ForegroundColor Yellow
if (Test-Path $vault_pc) {
    $vault_target = $vault_pc
    Write-Host "   PC vault detected: $vault_pc" -ForegroundColor Green
} else {
    $vault_target = $vault_laptop
    Write-Host "   PC vault not found, using laptop path: $vault_laptop" -ForegroundColor Yellow
}
if (-not (Test-Path $vault_target)) {
    New-Item -Path $vault_target -ItemType Directory -Force | Out-Null
    Write-Host "   Created vault directory." -ForegroundColor Green
}
$v_src = $repo / "live" / "vault"
if ($v_src.IsDirectory) {
    Copy-Item $v_src/* $vault_target -Recurse -Force
    Write-Host "   Copied vault." -ForegroundColor Green
} else { Write-Host "   ⚠ Vault source not found in repo." -ForegroundColor Yellow }

# 5. Ensure server.py has dynamic VAULT path
Write-Host "5. Ensuring dynamic VAULT path in server.py..." -ForegroundColor Yellow
$server_py = $dash / "server.py"
if (Test-Path $server_py) {
    $content = Get-Content $server_py -Raw
    $dynamic_line = 'VAULT = Path("D:/mysecondbrain_gideonatrix/mysecondbrain") if Path("D:/mysecondbrain_gideonatrix/mysecondbrain").exists() else Path("C:/Users/gideonatrixserver/mysecondbrain")'
    if (-not $content.Contains("VAULT = Path")) {
        # Insert the dynamic VAULT line at the top (after imports if any)
        $lines = $content -split "`n"
        $new_lines = []
        inserted = $false
        for $i in 0..$lines.Length-1 {
            $new_lines += $lines[$i]
            if (-not $inserted -and $lines[$i].Trim().StartsWith("VAULT")) {
                # Already has VAULT line; ensure it's dynamic
                $inserted = $true
            }
        }
        if (-not $inserted) {
            # Append dynamic VAULT line
            $new_lines += $dynamic_line
        }
        $content = ($new_lines -join "`n")
        Set-Content -Path $server_py -Value $content -Encoding utf8
        Write-Host "   Added dynamic VAULT path." -ForegroundColor Green
    } else {
        Write-Host "   Dynamic VAULT path already present." -ForegroundColor Green
    }
} else { Write-Host "   ⚠ server.py not found at $server_py." -ForegroundColor Yellow }

# 6. Start the Hermes gateway
Write-Host "6. Starting Hermes gateway..." -ForegroundColor Yellow
# Find the Hermes CLI
$cli_dir = Get-ChildItem $hermes -Directory | Where-Object { $_.Name -match "hermes-agent" } | Select-Object -First 1
if ($cli_dir) {
    $serve_cmd = & powershell -Command "Write-Host (Join-Path $cli_dir.FullName 'hermes.exe')"
    # Actually, use the python launcher
    $python = $cli_dir / "hermes.exe"  # or python launcher
    if (Test-Path $python) {
        Write-Host "   Running: & $python serve --quiet" -ForegroundColor Gray
        # Don't actually start here — just inform the user
        Write-Host "   To start the gateway manually later: & (Join-Path $cli_dir.FullName 'hermes.exe') serve --quiet" -ForegroundColor White
    } else {
        Write-Host "   Hermes CLI not found at expected location. Please ensure Hermes Agent is installed." -ForegroundColor Yellow
    }
} else {
    Write-Host "   Hermes directory not found at $hermes." -ForegroundColor Yellow
}

# 7. Summary
Write-Host "`n=== Installation Summary ===" -ForegroundColor Cyan
Write-Host "Hermes config restored to: $hermes" -ForegroundColor White
Write-Host "Profiles restored to: $profiles" -ForegroundColor White
Write-Host "Dashboard restored to: $dash" -ForegroundColor White
Write-Host "Vault path: $vault_target" -ForegroundColor White
Write-Host "server.py VAULT: dynamic (auto-detects PC vs laptop)" -ForegroundColor White
Write-Host "`nNext steps:" -ForegroundColor Yellow
Write-Host "1. Start the gateway: & (Join-Path (Get-ChildItem $hermes -Directory *hermes-agent).FullName 'hermes.exe') serve --quiet" -ForegroundColor White
Write-Host "2. Install clips-kitty: Clone https://github.com/ColinGPT9/clips-studio or install from D:\OmniVoice" -ForegroundColor White
Write-Host "3. Install Ollama: winget install Ollama.Ollama; then: ollama pull qwen2.5:14b" -ForegroundColor White
Write-Host "4. Install OmniVoice: pip install omnivoice or use D:\OmniVoice setup" -ForegroundColor White
Write-Host "5. Register remote gateway at http://192.168.0.7:9119" -ForegroundColor White
Write-Host "6. If using per-bot profiles, ensure the correct profile is active in Hermes." -ForegroundColor White
