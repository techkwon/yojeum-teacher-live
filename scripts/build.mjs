import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const assetDir = path.join(distDir, "assets");
const publicDir = path.join(rootDir, "public");

fs.rmSync(distDir, { force: true, recursive: true });
fs.mkdirSync(assetDir, { recursive: true });

execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  [
    "@tailwindcss/cli",
    "-i",
    path.join("src", "styles", "globals.css"),
    "-o",
    path.join("dist", "assets", "app.css"),
    "--cwd",
    "."
  ],
  {
    cwd: rootDir,
    stdio: "inherit"
  }
);

execFileSync(
  process.platform === "win32" ? "npx.cmd" : "npx",
  [
    "esbuild",
    path.join("src", "main.jsx"),
    "--bundle",
    "--format=esm",
    "--outfile=" + path.join("dist", "assets", "app.js"),
    "--alias:@=./src"
  ],
  {
    cwd: rootDir,
    stdio: "inherit"
  }
);

fs.copyFileSync(path.join(publicDir, "favicon.svg"), path.join(distDir, "favicon.svg"));

fs.writeFileSync(
  path.join(distDir, "index.html"),
  `<!doctype html>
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
    <link rel="stylesheet" href="/assets/app.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/app.js"></script>
  </body>
</html>`,
  "utf8"
);
