import { execFile } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

async function fileExists(filePath) {
  if (!filePath) return false;
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

const DRIVE_ROOT_NAMES = ['내 드라이브', 'My Drive'];

async function detectGoogleDriveRoots(overrideRoots) {
  if (Array.isArray(overrideRoots)) return overrideRoots.filter(Boolean);
  if (process.platform !== 'win32') return [];

  const fastHits = [];
  for (const name of DRIVE_ROOT_NAMES) {
    const dir = `G:\\${name}`;
    if (await fileExists(dir)) fastHits.push(dir);
  }
  if (fastHits.length) return fastHits;

  const checks = [];
  for (let code = 68; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    if (letter === 'G') continue;
    for (const name of DRIVE_ROOT_NAMES) {
      const dir = `${letter}:\\${name}`;
      checks.push(fileExists(dir).then(ok => (ok ? dir : null)));
    }
  }
  return (await Promise.all(checks)).filter(Boolean);
}

export async function findEnteAuthExecutable(appRoot, { driveRoots, ignoreSystemPaths = false } = {}) {
  if (process.platform !== 'win32') return null;

  const gdriveRoots = await detectGoogleDriveRoots(driveRoots);
  const gdriveAppCandidates = [];
  const hintCandidates = [];
  for (const root of gdriveRoots) {
    gdriveAppCandidates.push(path.join(root, 'Ente_Auth', 'app', 'auth.exe'));
    const hintPath = path.join(root, 'Ente_Auth', 'launcher', 'portable-auth-path.txt');
    try {
      const raw = (await readFile(hintPath, 'utf8')).trim();
      if (raw) hintCandidates.push(raw);
    } catch {}
  }

  const parentDir = appRoot ? path.dirname(appRoot) : '';
  const grandParentDir = parentDir ? path.dirname(parentDir) : '';

  const candidates = [
    ignoreSystemPaths ? '' : process.env.ENTE_AUTH_EXE,
    ignoreSystemPaths ? '' : 'C:\\Program Files\\Ente Auth\\auth.exe',
    ...gdriveAppCandidates,
    ignoreSystemPaths ? '' : (process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Ente Auth', 'auth.exe') : ''),
    parentDir ? path.join(parentDir, 'Ente_Auth', 'app', 'auth.exe') : '',
    grandParentDir ? path.join(grandParentDir, 'Ente_Auth', 'app', 'auth.exe') : '',
    ...hintCandidates,
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (await fileExists(candidate)) return candidate;
  }
  return null;
}

/**
 * 롯데 전용 크롬(왼쪽 ~75%)과 Ente Auth OTP(오른쪽 ~25%, 360~430px)를
 * 주 모니터 작업 영역에 겹치지 않게 나란히 배치합니다.
 */
export async function openEnteAuthSplitLayout({ appRoot, log } = {}) {
  if (process.platform !== 'win32') return { opened: false, reason: 'non-windows' };

  const enteExe = await findEnteAuthExecutable(appRoot);
  if (!enteExe) return { opened: false, reason: 'not-found' };

  const escapedEnteExe = enteExe.replace(/'/g, "''");
  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$enteExe = '${escapedEnteExe}'

Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class LotteOtpSplit {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowTextLength(IntPtr hWnd);
  public static IntPtr FindVisibleWindowByPid(int targetPid) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((hWnd, lParam) => {
      if (!IsWindowVisible(hWnd)) return true;
      uint pid = 0;
      GetWindowThreadProcessId(hWnd, out pid);
      if ((int)pid == targetPid && GetWindowTextLength(hWnd) > 0) {
        found = hWnd;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@

$wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$enteWidth = [Math]::Min(430, [Math]::Max(360, [int]($wa.Width * 0.25)))
$chromeWidth = $wa.Width - $enteWidth

function Find-DedicatedChromeHwnd {
  $main = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
    Where-Object { $_.CommandLine -like '*browser-profile-chrome-v2*' -and $_.CommandLine -notlike '*--type=*' } |
    Select-Object -First 1
  if (-not $main) { return [IntPtr]::Zero }
  $gp = Get-Process -Id $main.ProcessId -ErrorAction SilentlyContinue
  if ($gp -and $gp.MainWindowHandle -ne 0) { return [IntPtr]$gp.MainWindowHandle }
  return [LotteOtpSplit]::FindVisibleWindowByPid([int]$main.ProcessId)
}

function Find-EnteHwnd {
  $procs = Get-Process -Name 'auth' -ErrorAction SilentlyContinue
  foreach ($p in $procs) {
    if ($p.MainWindowHandle -ne 0) { return [IntPtr]$p.MainWindowHandle }
    $h = [LotteOtpSplit]::FindVisibleWindowByPid([int]$p.Id)
    if ($h -ne [IntPtr]::Zero) { return $h }
  }
  return [IntPtr]::Zero
}

# 1) 전용 크롬 창을 화면 왼쪽(75%, 겹침 없음)에 배치
$chromeHwnd = [IntPtr]::Zero
for ($i = 0; $i -lt 12; $i++) {
  $chromeHwnd = Find-DedicatedChromeHwnd
  if ($chromeHwnd -ne [IntPtr]::Zero) { break }
  Start-Sleep -Milliseconds 150
}
$chromePositioned = $false
if ($chromeHwnd -ne [IntPtr]::Zero) {
  $null = [LotteOtpSplit]::ShowWindow($chromeHwnd, 9) # SW_RESTORE
  Start-Sleep -Milliseconds 100
  $chromePositioned = [LotteOtpSplit]::SetWindowPos($chromeHwnd, [IntPtr](-1), $wa.Left, $wa.Top, $chromeWidth, $wa.Height, 0x0040)
  $null = [LotteOtpSplit]::SetWindowPos($chromeHwnd, [IntPtr](-2), $wa.Left, $wa.Top, $chromeWidth, $wa.Height, 0x0040)
}

# 2) Ente Auth 실행 또는 복원 후 화면 오른쪽(25%, 겹침 없음)에 배치
$enteHwnd = Find-EnteHwnd
if ($enteHwnd -eq [IntPtr]::Zero) {
  Start-Process -FilePath $enteExe -WorkingDirectory (Split-Path $enteExe)
  for ($i = 0; $i -lt 32; $i++) {
    Start-Sleep -Milliseconds 250
    $enteHwnd = Find-EnteHwnd
    if ($enteHwnd -ne [IntPtr]::Zero) { break }
  }
}
$entePositioned = $false
if ($enteHwnd -ne [IntPtr]::Zero) {
  $null = [LotteOtpSplit]::ShowWindow($enteHwnd, 9) # SW_RESTORE
  Start-Sleep -Milliseconds 100
  $entePositioned = [LotteOtpSplit]::SetWindowPos($enteHwnd, [IntPtr](-1), $wa.Left + $chromeWidth, $wa.Top, $enteWidth, $wa.Height, 0x0040)
  $null = [LotteOtpSplit]::SetWindowPos($enteHwnd, [IntPtr](-2), $wa.Left + $chromeWidth, $wa.Top, $enteWidth, $wa.Height, 0x0040)
  $null = [LotteOtpSplit]::SetForegroundWindow($enteHwnd)
}

# 3) 왼쪽 전용 크롬 포커스 (오른쪽 OTP 창은 겹치지 않게 그대로 유지)
if ($chromeHwnd -ne [IntPtr]::Zero) {
  Start-Sleep -Milliseconds 80
  $null = [LotteOtpSplit]::SetForegroundWindow($chromeHwnd)
}

Write-Output ("SPLIT_RESULT=" + $chromePositioned + "," + $entePositioned + "," + $chromeWidth + "," + $enteWidth)
`;

  return await new Promise(resolve => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      { windowsHide: true, timeout: 15000 },
      (err, stdout) => {
        if (err) {
          resolve({ opened: false, reason: 'exec-error', error: err.message });
          return;
        }
        const m = String(stdout || '').match(/SPLIT_RESULT=(True|False),(True|False),(\d+),(\d+)/i);
        const chromePositioned = m ? m[1].toLowerCase() === 'true' : false;
        const entePositioned = m ? m[2].toLowerCase() === 'true' : false;
        const opened = entePositioned;
        if (opened && typeof log === 'function') {
          log('전용 크롬(왼쪽)과 Ente Auth OTP 창(오른쪽)을 겹치지 않게 나란히 띄웠습니다.');
        }
        resolve({
          opened,
          chromePositioned,
          entePositioned,
          chromeWidth: m ? Number(m[3]) : null,
          enteWidth: m ? Number(m[4]) : null,
          enteExe,
        });
      }
    );
  });
}
