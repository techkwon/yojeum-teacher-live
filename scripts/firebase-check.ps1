$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$firebaseCmd = Join-Path $root "node_modules\.bin\firebase.cmd"
$configPath = Join-Path $root "firebase.web.json"
$examplePath = Join-Path $root "firebase.web.example.json"
$rcPath = Join-Path $root ".firebaserc"

Write-Host "== Firebase CLI =="
& $firebaseCmd --version

Write-Host ""
Write-Host "== Login Status =="
& $firebaseCmd login:list

Write-Host ""
Write-Host "== Project Alias =="
if (Test-Path $rcPath) {
  Get-Content $rcPath
} else {
  Write-Host ".firebaserc not found"
}

Write-Host ""
Write-Host "== Web Config =="
if (Test-Path $configPath) {
  Get-Content $configPath
} else {
  Write-Host "firebase.web.json not found"
  if (Test-Path $examplePath) {
    Write-Host "Run: npm run firebase:init:web"
  }
}
