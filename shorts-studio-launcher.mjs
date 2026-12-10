import { access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Launches or reuses the local Giordano Shorts Studio server (supporter tool).
export function createShortsStudioLauncher({
  registrarRoot,
  appDir,
  port = 4180,
  fetchImpl = fetch,
  spawnImpl = spawn,
  startupTimeoutMs = 15000,
  requestTimeoutMs = 1200,
  pollMs = 250,
} = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('숏츠등록기 포트 설정을 확인해 주세요.');
  }
  const resolvedDir = appDir || (registrarRoot ? path.resolve(registrarRoot, '..', 'giordano-shorts-studio') : '');
  const origin = `http://127.0.0.1:${port}`;
  let pending;

  async function probe() {
    try {
      const response = await fetchImpl(`${origin}/api/state`, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return false;
      }
      const state = await response.json();
      return Boolean(state && typeof state === 'object' && Object.hasOwn(state, 'assets') && Object.hasOwn(state, 'render'));
    } catch {
      return false;
    }
  }

  async function launch() {
    if (await probe()) {
      return { url: `${origin}/`, port, reused: true };
    }
    if (!resolvedDir) {
      throw new Error('이 컴퓨터에 숏츠등록기 폴더가 설정되어 있지 않습니다.');
    }
    try {
      await access(path.join(resolvedDir, 'server.mjs'));
    } catch {
      throw new Error('이 컴퓨터에 숏츠등록기가 설치되어 있지 않습니다. giordano-shorts-studio 폴더를 확인해 주세요.');
    }

    let failed = false;
    try {
      const child = spawnImpl(process.execPath, ['server.mjs'], {
        cwd: resolvedDir,
        windowsHide: true,
        detached: true,
        stdio: 'ignore',
        env: {
          ...process.env,
          NO_AUTO_OPEN: '1',
          PORT: String(port),
        },
      });
      child.once('error', () => { failed = true; });
      child.unref();
    } catch {
      failed = true;
    }

    const deadline = Date.now() + startupTimeoutMs;
    do {
      if (failed) throw new Error('숏츠등록기를 실행하지 못했습니다. 설치 폴더와 Node.js 실행 파일을 확인해 주세요.');
      if (await probe()) return { url: `${origin}/`, port, reused: false };
      if (Date.now() >= deadline) break;
      await delay(Math.min(pollMs, Math.max(0, deadline - Date.now())));
    } while (Date.now() <= deadline);

    throw new Error('숏츠등록기 시작이 지연되고 있습니다. 잠시 후 버튼을 다시 눌러 주세요.');
  }

  return {
    open() {
      if (!pending) {
        pending = launch().finally(() => { pending = null; });
      }
      return pending;
    },
  };
}
