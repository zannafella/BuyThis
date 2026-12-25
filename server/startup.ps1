# Adds BuyThis to the Startup folder, running without a window. Run it again to undo that.
$ErrorActionPreference = 'Stop'
$server = Join-Path $PSScriptRoot 'server.mjs'
$link = Join-Path ([Environment]::GetFolderPath('Startup')) 'BuyThis.lnk'

if (Test-Path $link) {
    Remove-Item $link
    # Only the copy without a window, and only from this folder.
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine.Contains($server) -and $_.CommandLine.Contains('--hidden') } |
        ForEach-Object { Stop-Process -Id $_.ProcessId }
    "`n  OFF: BuyThis no longer starts with Windows, and the copy without a window is stopped.`n"
    return
}

$node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $node) { "`n  BuyThis needs Node.js: https://nodejs.org`n"; return }
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
# conhost --headless: starting Node directly would show a window for a moment.
$s.TargetPath = "$env:SystemRoot\System32\conhost.exe"
$s.Arguments = "--headless `"$($node.Source)`" `"$server`" --background --port 8080"
$s.WorkingDirectory = Split-Path $PSScriptRoot
$s.Description = 'BuyThis server'
$s.Save()
Invoke-Item $link
"`n  ON: BuyThis starts with Windows, without a window. It is at http://localhost:8080 now.`n  Run this again to turn it off.`n"
