param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]] $FirebaseArgs
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$firebaseCmd = Join-Path $root "node_modules\.bin\firebase.cmd"

if (-not (Test-Path $firebaseCmd)) {
  throw "firebase-tools가 설치되어 있지 않습니다. npm install 을 먼저 실행하세요."
}

& $firebaseCmd @FirebaseArgs
exit $LASTEXITCODE
