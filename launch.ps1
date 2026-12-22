if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'runtime-browsers')) { $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PSScriptRoot 'runtime-browsers' }
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot

function Invoke-GitQuick {
  param(
    [Parameter(Mandatory = $true)][string]$GitExe,
    [Parameter(Mandatory = $true)][string[]]$Arguments,
    [int]$TimeoutMs = 4000
  )
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $GitExe
  $psi.WorkingDirectory = $PSScriptRoot
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $psi.StandardErrorEncoding = [Text.Encoding]::UTF8
  $psi.EnvironmentVariables['GIT_TERMINAL_PROMPT'] = '0'
  $psi.EnvironmentVariables['GCM_INTERACTIVE'] = 'never'
  $psi.Arguments = (($Arguments | ForEach-Object {
    if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ }
  }) -join ' ')
  $proc = New-Object System.Diagnostics.Process
  $proc.StartInfo = $psi
  try {
    [void]$proc.Start()
    $outTask = $proc.StandardOutput.ReadToEndAsync()
    $errTask = $proc.StandardError.ReadToEndAsync()
    if (-not $proc.WaitForExit($TimeoutMs)) {
      try { $proc.Kill() } catch {}
      return @{ Ok = $false; ExitCode = -1; Output = ''; Error = 'timeout' }
    }
    $outText = $outTask.GetAwaiter().GetResult()
    $errText = $errTask.GetAwaiter().GetResult()
    return @{ Ok = ($proc.ExitCode -eq 0); ExitCode = $proc.ExitCode; Output = $outText; Error = $errText }
  } catch {
    return @{ Ok = $false; ExitCode = -1; Output = ''; Error = $_.Exception.Message }
  } finally {
    $proc.Dispose()
  }
}

function Try-AutoUpdateFromGithub {
  try {
    if (-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot '.git'))) { return $false }
    if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'data\sync-pause.lock')) { return $false }
    $gitCmd = Get-Command git.exe -ErrorAction SilentlyContinue
    if (-not $gitCmd) { return $false }
    $gitExe = $gitCmd.Source

    $remoteRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('remote', 'get-url', 'origin') -TimeoutMs 2500
    if (-not $remoteRes.Ok -or $remoteRes.Output.Trim() -ne 'https://github.com/seungchullee84/lotteon-smartstore-v36.git') { return $false }

    $branchRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('branch', '--show-current') -TimeoutMs 2500
    if (-not $branchRes.Ok -or $branchRes.Output.Trim() -ne 'main') { return $false }

    # 로컬 추적 파일에 미커밋 수정이 있으면 절대 덮어쓰지 않고 건너뜀
    $statusRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('status', '--porcelain', '--untracked-files=no') -TimeoutMs 3000
    if (-not $statusRes.Ok -or -not [string]::IsNullOrWhiteSpace($statusRes.Output)) { return $false }

    # 오프라인·지연 환경에서도 4초 내 타임아웃 후 PC 단독 실행 유지
    $fetchRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('fetch', 'origin', 'main') -TimeoutMs 4000
    if (-not $fetchRes.Ok) { return $false }

    $localRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('rev-parse', 'HEAD') -TimeoutMs 2000
    $originRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('rev-parse', 'origin/main') -TimeoutMs 2000
    if (-not $localRes.Ok -or -not $originRes.Ok) { return $false }
    if ($localRes.Output.Trim() -eq $originRes.Output.Trim()) { return $false }

    # 순수 fast-forward 가능할 때만 안전하게 최신화
    $ancRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('merge-base', '--is-ancestor', 'HEAD', 'origin/main') -TimeoutMs 2500
    if (-not $ancRes.Ok) { return $false }

    $pullRes = Invoke-GitQuick -GitExe $gitExe -Arguments @('pull', '--ff-only', 'origin', 'main') -TimeoutMs 15000
    return $pullRes.Ok
  } catch {
    return $false
  }
}

function Ensure-RuntimeDependencies {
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
  return $runtimeNode
}

# 실행 전 원격 최신 버전 자동 확인·반영 (충돌·오프라인 시 안전하게 건너뜀)
$autoUpdated = Try-AutoUpdateFromGithub

# 이미 58080 포트에서 실행 중이면 중복 실행 대신 바로 브라우저 열기
# (단, 방금 최신 코드를 받았고 작업 중이 아닐 때만 서버를 안전하게 재시작해 새 버전을 즉시 반영)
$existing = Get-NetTCPConnection -LocalPort 58080 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($existing) {
  if ($autoUpdated) {
    $isBusy = $false
    try {
      $st = Invoke-RestMethod -Uri 'http://127.0.0.1:58080/api/state' -TimeoutSec 2 -ErrorAction Stop
      if ($st -and $st.busy -eq $true) { $isBusy = $true }
    } catch {}
    if (-not $isBusy) {
      try { [void](Ensure-RuntimeDependencies) } catch {}
      $restarted = $false
      try {
        [void](Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:58080/api/server-restart' -Headers @{ Origin = 'http://127.0.0.1:58080' } -ContentType 'application/json' -Body '{}' -TimeoutSec 3 -ErrorAction Stop)
        $restarted = $true
      } catch {}
      if ($restarted) {
        Start-Sleep -Milliseconds 900
        for ($i = 0; $i -lt 30; $i++) {
          Start-Sleep -Milliseconds 200
          try {
            $ready = Invoke-RestMethod -Uri 'http://127.0.0.1:58080/api/state' -TimeoutSec 1 -ErrorAction Stop
            if ($ready) { break }
          } catch {}
        }
      }
    }
  }
  Start-Process 'http://127.0.0.1:58080/'
  exit 0
}

$runtimeNode = Ensure-RuntimeDependencies

# 도스창이 남아 있지 않도록 서버를 백그라운드로 실행하고 포트 준비 확인 후 창 자동 닫힘
Start-Process -FilePath $runtimeNode -ArgumentList 'server.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 200
  if (Get-NetTCPConnection -LocalPort 58080 -State Listen -ErrorAction SilentlyContinue) {
    exit 0
  }
}
exit 0
