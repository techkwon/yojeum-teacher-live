param(
  [ValidateSet("hosting", "firestore", "all")]
  [string] $Target = "all"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$firebaseCmd = Join-Path $root "node_modules\.bin\firebase.cmd"
$configPath = Join-Path $root "firebase.web.json"

function Invoke-Firebase([string[]] $FirebaseArgs) {
  & $firebaseCmd @FirebaseArgs
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}

if ($Target -eq "hosting" -or $Target -eq "all") {
  if (-not (Test-Path $configPath)) {
    throw "firebase.web.json 이 없습니다. npm run firebase:init:web 후 설정값을 입력하세요."
  }
}

if ($Target -eq "hosting" -or $Target -eq "all") {
  Write-Host "== Build =="
  npm run build
  if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
  }
}

if ($Target -eq "firestore" -or $Target -eq "all") {
  Write-Host ""
  Write-Host "== Deploy Firestore =="
  Invoke-Firebase -FirebaseArgs @("deploy", "--only", "firestore")
}

if ($Target -eq "hosting" -or $Target -eq "all") {
  Write-Host ""
  Write-Host "== Deploy Hosting =="
  Invoke-Firebase -FirebaseArgs @("deploy", "--only", "hosting")
}
