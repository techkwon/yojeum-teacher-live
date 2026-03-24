$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$configPath = Join-Path $root "firebase.web.json"

Write-Host "== Step 1. Ensure firebase.web.json =="
& (Join-Path $PSScriptRoot "firebase-init-web.ps1")

Write-Host ""
Write-Host "== Step 2. Firebase login =="
& (Join-Path $PSScriptRoot "firebase-cli.ps1") login
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Write-Host ""
Write-Host "== Step 3. Select Firebase project =="
& (Join-Path $PSScriptRoot "firebase-cli.ps1") use --add
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}

Write-Host ""
Write-Host "== Step 4. Fill your web config =="
Write-Host "Open $configPath and paste the Firebase web app config from the console."
Write-Host "Then run: npm run firebase:check"
