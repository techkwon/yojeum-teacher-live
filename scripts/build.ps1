$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $root "dist"
$assets = Join-Path $dist "assets"
$stamp = Get-Date -Format "yyyyMMddHHmmss"
$cssFile = "app-$stamp.css"
$jsFile = "app-$stamp.js"

if (Test-Path $dist) {
  Remove-Item -Recurse -Force $dist
}
New-Item -ItemType Directory -Force $assets | Out-Null

npx @tailwindcss/cli -i src/styles/globals.css -o "dist/assets/$cssFile" --cwd .
npx esbuild src/main.jsx --bundle --format=esm --outfile="dist/assets/$jsFile" --alias:@=./src

Copy-Item public/favicon.svg dist/favicon.svg -Force
Copy-Item data/content.json dist/content.json -Force
Copy-Item "표1_요즘 교사를 위한 에듀테크 수업 활용 가이드.jpg" dist/book-cover.jpg -Force

if (Test-Path firebase.web.json) {
  Copy-Item firebase.web.json dist/firebase-config.json -Force
} else {
  Copy-Item firebase.web.example.json dist/firebase-config.json -Force
}

$html = @"
<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>요즘 교사를 위한 에듀테크 라이브</title>
    <meta
      name="description"
      content="출간 라이브를 위한 에듀테크 월드컵과 에듀테크 MBTI 체험 페이지"
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=IBM+Plex+Sans+KR:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="/assets/$cssFile" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/$jsFile"></script>
  </body>
</html>
"@

Set-Content -Path (Join-Path $dist "index.html") -Value $html -Encoding UTF8
