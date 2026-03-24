$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root "firebase.web.json"
$example = Join-Path $root "firebase.web.example.json"

if (Test-Path $target) {
  Write-Host "firebase.web.json already exists."
  exit 0
}

Copy-Item $example $target -Force
Write-Host "firebase.web.json created from example."
Write-Host "Fill in your Firebase web app config from the Firebase console."
