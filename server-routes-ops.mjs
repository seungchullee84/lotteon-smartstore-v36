// 운영·동기화·정리·원격 브라우저·AI 수정 채팅 라우터
export function createOpsRoutes({
  state,
  json,
  body,
  myboxDeploy,
  githubSync,
  sharedStateSync,
  dataCleanup,
  remoteBrowser,
  bot,
  smartBot,
  browserLogins,
  assistantQueue,
  scheduleServerRestart,
}) {
  async function handle(req, res, url) {
    if (req.method === 'GET' && (url.pathname === '/api/gdrive-deploy' || url.pathname === '/api/mybox-deploy')) {
      json(res, 200, { ...myboxDeploy.state, portable: process.env.REGISTER_PORTABLE === '1' });
      return true;
    }
    if (req.method === 'POST' && (url.pathname === '/api/gdrive-deploy' || url.pathname === '/api/mybox-deploy')) {
      if (process.env.REGISTER_PORTABLE === '1') throw Error('자동배포 설정은 코드 수정 PC에서 변경해 주세요.');
      const b = await body(req);
      if (b.action === 'runNow') {
        const wasEnabled = myboxDeploy.state.enabled;
        if (!wasEnabled) await myboxDeploy.configure(true, b.driveDir);
        const result = await myboxDeploy.runNow(b.sha);
        if (!wasEnabled) await myboxDeploy.configure(false);
        json(res, 200, result);
        return true;
      }
      await myboxDeploy.configure(b.enabled, b.driveDir);
      if (b.enabled) myboxDeploy.schedule(githubSync.state?.sha, { force: true });
      json(res, 200, myboxDeploy.state);
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/github-update') {
      const portable = process.env.REGISTER_PORTABLE === '1';
      if (!portable && url.searchParams.get('check') === '1' && typeof githubSync.checkNow === 'function') {
        const checked = await githubSync.checkNow();
        json(res, 200, { ...checked, portable });
        return true;
      }
      json(res, 200, { ...(githubSync.state || {}), portable });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/github-update') {
      if (process.env.REGISTER_PORTABLE === '1') {
        json(res, 400, { error: '포터블 실행판에서는 Google Drive 업데이트 적용.cmd를 사용해 주세요.' });
        return true;
      }
      if (state.busy) {
        json(res, 409, { error: '작업 중에는 업데이트할 수 없습니다. 작업 완료 후 눌러 주세요.' });
        return true;
      }
      if (typeof githubSync.pullLatest !== 'function') {
        json(res, 400, { error: '자동 업데이트 기능을 사용할 수 없는 실행 환경입니다.' });
        return true;
      }
      const result = await githubSync.pullLatest();
      const restarting = !!(result.updated && typeof scheduleServerRestart === 'function');
      if (restarting) scheduleServerRestart(res);
      json(res, 200, { ok: true, ...result, restarting });
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/shared-state-sync') {
      json(res, 200, sharedStateSync.state);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/shared-state-sync') {
      json(res, 200, await sharedStateSync.runNow());
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/data-cleanup') {
      json(res, 200, dataCleanup.state);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/data-cleanup') {
      json(res, 200, await dataCleanup.runNow({ force: true }));
      return true;
    }

    // 원격 브라우저 제어
    if (req.method === 'GET' && url.pathname === '/api/remote-browser/status') {
      json(res, 200, await remoteBrowser.getStatus({ preferredChannel: url.searchParams.get('channel') || undefined }));
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/remote-browser/screenshot') {
      const tabParam = url.searchParams.get('tab');
      const tabIndex = tabParam !== null && tabParam !== '' ? Number(tabParam) : undefined;
      const quality = Number(url.searchParams.get('q') || 68);
      const shot = await remoteBrowser.capture({
        tabIndex: Number.isInteger(tabIndex) ? tabIndex : undefined,
        preferredChannel: url.searchParams.get('channel') || undefined,
        quality,
      });
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'no-store',
        'X-Viewport-Width': String(shot.width),
        'X-Viewport-Height': String(shot.height),
        'X-Tab-Index': String(shot.tabIndex),
        'X-Tab-Url': encodeURIComponent(shot.url || ''),
      });
      res.end(shot.buffer);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/remote-browser/open') {
      const b = await body(req);
      const ch = b.channel === 'smartstore' ? 'smartstore' : 'lotte';
      if (state.busy) {
        const focused = await remoteBrowser.focusWindow({ preferredChannel: ch }).catch(() => false);
        if (focused) {
          json(res, 200, { ok: true, channel: ch, focused: true, status: await remoteBrowser.getStatus({ preferredChannel: ch }) });
          return true;
        }
        json(res, 409, { error: '현재 다른 작업이 진행 중입니다.' });
        return true;
      }
      let openResult = null;
      if (ch === 'smartstore') {
        openResult = await smartBot.open();
      } else {
        openResult = await bot.open();
      }
      if (b.bringToFront && !openResult?.splitOpened) {
        await remoteBrowser.focusWindow({ preferredChannel: ch }).catch(() => {});
      }
      const status = b.bringToFront ? { connected: true, activeIndex: 0, tabs: [] } : await remoteBrowser.getStatus({ preferredChannel: ch });
      // PC 창 열기 후에는 CDP 제어 연결을 즉시 해제해 전용 크롬이 일반 크롬처럼 자유롭게 동작하도록 유지
      await Promise.all([
        bot.releaseConnection?.(),
        smartBot.releaseConnection?.(),
        b.bringToFront ? remoteBrowser.close?.() : Promise.resolve(),
      ]).catch(() => {});
      json(res, 200, { ok: true, channel: ch, focused: !!b.bringToFront, status });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/remote-browser/action') {
      const b = await body(req);
      json(res, 200, await remoteBrowser.performAction(b));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/remote-browser/auto-login') {
      const b = await body(req);
      json(res, 200, await remoteBrowser.autoLogin({
        tabIndex: Number.isInteger(b.tabIndex) ? b.tabIndex : null,
        preferredChannel: b.preferredChannel || undefined,
        stores: browserLogins,
      }));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/remote-browser/viewport') {
      const b = await body(req);
      if (state.busy && b.mode === 'compact') {
        json(res, 200, { ok: false, busy: true, compact: false, message: '자동입력 진행 중에는 PC 창 크기를 변경하지 않습니다.' });
        return true;
      }
      json(res, 200, await remoteBrowser.setViewportPreset({
        mode: b.mode === 'restore' ? 'restore' : 'compact',
        tabIndex: Number.isInteger(b.tabIndex) ? b.tabIndex : null,
        preferredChannel: b.preferredChannel || undefined,
      }));
      return true;
    }

    // AI 수정 요청 채팅
    if (req.method === 'GET' && url.pathname === '/api/assistant/state') {
      json(res, 200, await assistantQueue.getState());
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/assistant/request') {
      const b = await body(req);
      const ctx = {
        channel: b.context?.channel || null,
        style: b.context?.style || state.product?.style || null,
        phase: state.phase,
        error: state.error || null,
        recentLogs: state.logs.slice(-10),
      };
      json(res, 201, await assistantQueue.enqueueRequest({ text: b.text, context: ctx, phase: 'plan' }));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/assistant/approve') {
      const b = await body(req);
      json(res, 201, await assistantQueue.approvePlan(b.planJobId, b.note || ''));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/assistant/cancel') {
      const b = await body(req);
      json(res, 200, await assistantQueue.cancelPlan(b.planJobId));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/assistant/clear') {
      json(res, 200, await assistantQueue.clearChat());
      return true;
    }

    return false;
  }

  return { handle };
}
