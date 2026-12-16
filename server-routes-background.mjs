// 배경 늘리기·합성 워크플로 라우터
import path from 'node:path';
import { mkdir, unlink } from 'node:fs/promises';
import { backgroundPrompt } from './background-prompt.mjs';
import { generateLocalStudioBackground, isStudioBackgroundSource } from './background-local-extend.mjs';

export function createBackgroundRoutes({
  root,
  dataRoot,
  state,
  json,
  log,
  backgroundWorkflow,
  backgroundRunner,
  backgroundPendingApply,
  assistantQueue,
  backgroundApiKeyState,
}) {
  const bgRequestOwners = new Map();
  const bgClientSig = req => `${String(req.headers.host || '').toLowerCase()}|${String(req.headers['user-agent'] || '')}`;

  function handleGet(req, res, url) {
    if (req.method === 'GET' && url.pathname === '/api/background-preview') {
      const bytes = backgroundWorkflow.preview({
        jobId: url.searchParams.get('jobId'),
        attempt: Number(url.searchParams.get('attempt')),
      });
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
      res.end(bytes);
      return true;
    }
    return false;
  }

  async function handleWorkflowPost(req, res, url, b) {
    if (url.pathname === '/api/background-cancel') {
      const owner = bgRequestOwners.get(b.requestId);
      if (owner && owner !== bgClientSig(req)) {
        json(res, 200, { ok: true, cancelled: false, ignored: 'other-device' });
        return true;
      }
      const result = backgroundWorkflow.cancel(b);
      if (result.cancelled) {
        await backgroundRunner.cancel();
        await assistantQueue.cancelBackgroundJob(b.jobId).catch(() => {});
      }
      json(res, 200, result);
      return true;
    }
    if (url.pathname === '/api/background-inspect') {
      json(res, 200, backgroundWorkflow.inspect(b));
      return true;
    }
    if (url.pathname === '/api/background-retry') {
      json(res, 200, backgroundWorkflow.retry(b));
      return true;
    }
    if (url.pathname === '/api/background-apply-preview') {
      const result = backgroundWorkflow.manualApply(b);
      if (result.waiting) backgroundPendingApply.schedule(b);
      log(result.message);
      json(res, 200, result);
      return true;
    }
    if (url.pathname === '/api/background-fail') {
      backgroundWorkflow.inspect(b);
      const reason = typeof b.reason === 'string'
        ? b.reason.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)
        : '';
      if (!reason) throw Error('합성을 마치지 못한 구체적인 이유가 필요합니다.');
      const message = '합성 확인 필요: ' + reason + ' 원본과 현재 대표이미지는 유지했습니다.';
      backgroundWorkflow.fail({ jobId: b.jobId, message });
      log(message);
      json(res, 200, { ok: true, message });
      return true;
    }
    if (url.pathname === '/api/background-prepare') {
      if (b.requestId) {
        if (bgRequestOwners.size > 100) bgRequestOwners.delete(bgRequestOwners.keys().next().value);
        bgRequestOwners.set(b.requestId, bgClientSig(req));
      }
      const result = await backgroundWorkflow.prepare(b);
      json(res, 200, result.cached ? result : { ...result, prompt: backgroundPrompt(result, { root, nodePath: process.execPath }) });
      return true;
    }
    if (url.pathname === '/api/background-result') {
      json(res, 200, await backgroundWorkflow.stage(b));
      return true;
    }
    if (url.pathname === '/api/background-dispatch') {
      const current = backgroundWorkflow.dispatch(b);
      const prompt = backgroundPrompt(current, { root, nodePath: process.execPath });
      const listener = await assistantQueue.getListenerStatus();

      // 1) Antigravity 리스너 연결 시 → 무조건 100% Antigravity AI 아웃페인팅·육안 검수 우선 (블러 늘리기 절대 금지)
      if (listener.connected) {
        try {
          await assistantQueue.enqueueBackgroundJob({
            jobId: b.jobId,
            style: current.style,
            key: current.key,
            sourcePath: current.sourcePath,
            prompt,
          });
          backgroundWorkflow.inspect(b);
          log(`Antigravity AI 배경 늘리기·합성 시작 · 품번 ${current.style} (${current.key})`);
          json(res, 200, {
            ok: true,
            started: true,
            engine: 'antigravity',
            message: 'Antigravity AI가 배경·의상 연결부를 자연스럽게 확장·검수하고 있습니다. 완료되면 대표이미지에 자동 적용합니다.',
          });
          return true;
        } catch (error) {
          backgroundWorkflow.fail({ jobId: b.jobId, message: error.message });
          throw error;
        }
      }

      // 2) 리스너 미연결(PC 단독) 시 → 진짜 균일한 단색 스튜디오 배경만 로컬 확장 허용, 복잡 배경·옷 걸림은 블러 오용 차단
      const edgeCheck = await isStudioBackgroundSource(current.sourcePath).catch(() => ({ isStudio: false, meanStep: 99 }));
      if (!edgeCheck.isStudio) {
        const reason = '배경이 복잡하거나 옷·사물이 가장자리에 걸쳐 있어 단순 블러 확장을 중단했습니다. Antigravity에서 상품등록기 리스너를 켠 뒤 다시 합성 진행을 눌러 주세요.';
        backgroundWorkflow.fail({ jobId: b.jobId, message: reason });
        log('배경 합성 대기: ' + reason);
        json(res, 200, { ok: false, started: false, engine: 'blocked-complex', message: reason });
        return true;
      }

      backgroundWorkflow.inspect(b);
      log(`로컬 단색 스튜디오 배경 늘리기·합성 시작 · 품번 ${current.style} (${current.key})`);
      const targetJobId = b.jobId;
      const sourcePath = current.sourcePath;
      setTimeout(async () => {
        const bgTempDir = path.join(dataRoot, 'background-jobs');
        const bgTempFile = path.join(bgTempDir, `local-bg-${targetJobId}.png`);
        try {
          await mkdir(bgTempDir, { recursive: true });
          await generateLocalStudioBackground(sourcePath, bgTempFile);
          const staged = await backgroundWorkflow.stage({ jobId: targetJobId, generatedPath: bgTempFile });
          const applied = backgroundWorkflow.complete({ jobId: targetJobId, reviewed: true, attempt: staged.attempt });
          if (applied.waiting) backgroundPendingApply.schedule({ jobId: targetJobId, reviewed: true, attempt: staged.attempt });
          log(applied.message || '1500×1500 원본 보존 배경 합성을 완료해 대표이미지에 적용했습니다.');
        } catch (error) {
          try {
            backgroundWorkflow.fail({ jobId: targetJobId, message: '배경 합성 처리 중 확인 필요: ' + error.message });
          } catch {}
          log('배경 합성 오류: ' + error.message);
        } finally {
          await unlink(bgTempFile).catch(() => {});
        }
      }, 80).unref();
      json(res, 200, {
        ok: true,
        started: true,
        engine: 'local-studio',
        message: 'PC 로컬 엔진으로 1500×1500 스튜디오 배경 늘리기·원본 보존 합성을 진행합니다.',
      });
      return true;
    }
    if (url.pathname === '/api/background-complete') {
      const result = backgroundWorkflow.complete(b);
      if (result.waiting) backgroundPendingApply.schedule(b);
      log(result.message);
      json(res, 200, result);
      return true;
    }
    return false;
  }

  function handleChannelPost(_req, res, url, b) {
    if (url.pathname === '/api/background-selection') {
      json(res, 200, backgroundWorkflow.select(b));
      return true;
    }
    if (url.pathname === '/api/background-settings') {
      if (state.busy) throw Error('작업이 끝난 뒤 합성 설정을 변경해 주세요.');
      if (typeof b.apiKey !== 'string' || !/^sk-[A-Za-z0-9_-]{16,}$/.test(b.apiKey.trim())) {
        throw Error('올바른 OpenAI API 키를 입력해 주세요.');
      }
      backgroundApiKeyState.value = b.apiKey.trim();
      json(res, 200, { ok: true, configured: true });
      return true;
    }
    if (url.pathname === '/api/background-request') {
      json(res, 409, { error: '배경 늘리기 버튼에서 현재 원본을 확인한 뒤 요청해 주세요. 검수된 결과만 안전하게 적용합니다.' });
      return true;
    }
    return false;
  }

  return { handleGet, handleWorkflowPost, handleChannelPost };
}
