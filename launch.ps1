if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'runtime-browsers')) { $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PSScriptRoot 'runtime-browsers' }
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

# 이미 58080 포트에서 실행 중이면 중복 실행 대신 바로 브라우저만 열고 도스창 자동 종료
$existing = Get-NetTCPConnection -LocalPort 58080 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($existing) {
  Start-Process 'http://127.0.0.1:58080/'
  exit 0
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCommand) { throw 'Node.js LTS를 설치해 주세요: https://nodejs.org/' }
$runtimeNode = $nodeCommand.Source
$env:PATH = (Split-Path $runtimeNode) + ';' + $env:PATH

$expectedPlaywright = (Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json).dependencies.playwright
$installedPlaywright = if (Test-Path -LiteralPath 'node_modules\playwright\package.json') {
  (Get-Content -LiteralPath 'node_modules\playwright\package.json' -Raw | ConvertFrom-Json).version
}
if ($installedPlaywright -ne $expectedPlaywright) {
  $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $npmCommand) { throw 'npm이 포함된 Node.js LTS를 설치해 주세요.' }
  & $npmCommand.Source install --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw '패키지 설치에 실패했습니다.' }
}

$hasChrome = (Test-Path 'C:\Program Files\Google\Chrome\Application\chrome.exe') -or (Test-Path 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe')
if (-not $hasChrome) {
  & $runtimeNode 'node_modules\playwright\cli.js' install chromium
  if ($LASTEXITCODE -ne 0) { throw '전용 브라우저 설치에 실패했습니다.' }
}

# 도스창이 남아 있지 않도록 서버를 백그라운드로 실행하고 포트 준비 확인 후 창 자동 닫힘
Start-Process -FilePath $runtimeNode -ArgumentList 'server.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 200
  if (Get-NetTCPConnection -LocalPort 58080 -State Listen -ErrorAction SilentlyContinue) {
    exit 0
  }
}
exit 0
