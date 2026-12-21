(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const panel = document.createElement('details');
  panel.id = 'smartstoreBatchDetailPanel';
  panel.className = 'batch-detail-panel';
  panel.dataset.channelOnly = 'smartstore';

  panel.innerHTML = `
    <summary class="batch-detail-summary">
      <span class="batch-detail-title">⚡ 템플릿 대량 교체 · 사전 일괄 렌더 &amp; 자동감지</span>
      <span id="batchDetailBadge" class="batch-detail-badge">확인 중…</span>
    </summary>
    <div class="batch-detail-body">
      <section class="batch-detail-live" aria-label="열린 수정 화면 자동감지 즉시 교체">
        <div class="batch-detail-live-head">
          <strong>2단계 · 열린 수정 화면 품번 자동감지 &amp; 즉시 교체</strong>
          <span class="batch-detail-tpl-switch" role="group" aria-label="적용할 새 템플릿">
            <button type="button" class="batch-tpl-btn" data-tpl="1" aria-pressed="false">템플릿 1</button>
            <button type="button" class="batch-tpl-btn" data-tpl="2" aria-pressed="true">템플릿 2</button>
          </span>
        </div>
        <p id="batchDetailDetectBox" class="batch-detail-detect-box" role="status" aria-live="polite">
          전용 크롬에서 바꿀 상품의 <strong>조회/수정 화면</strong>을 연 뒤 아래 초록 버튼을 누르세요. 로컬에 사진이 없어도 <strong>열린 수정 화면의 기존 사진을 자동 추출 → 새 템플릿으로 갈아끼워 다시 이식</strong>합니다.
        </p>
        <div id="batchDetailCandidates" class="batch-detail-candidates" hidden></div>
        <div class="batch-detail-override-row">
          <label for="batchDetailOverrideInput">직접 품번 지정 <small>(품번 꼬인 상품용 · 비워 두면 자동감지 · 판매자코드 미변경)</small></label>
          <div class="batch-detail-override-inputs">
            <input id="batchDetailOverrideInput" type="text" inputmode="numeric" maxlength="6" placeholder="예: 026980" autocomplete="off" spellcheck="false">
            <button type="button" id="batchDetailOverrideClear" class="secondary">비우기</button>
          </div>
        </div>
        <div class="batch-detail-live-actions">
          <button type="button" id="batchDetailReplaceBtn" class="batch-replace-primary">⚡ 열린 수정 화면 자동감지 → 기존사진 보존·새 템플릿 즉시 이식</button>
          <button type="button" id="batchDetailDetectBtn" class="secondary">🔍 열린 화면 품번·사진 확인</button>
        </div>
        <p class="batch-detail-safety">안전 원칙: 상세 교체 후 상품 저장·최종 등록은 자동으로 누르지 않습니다. 교체 결과를 눈으로 확인한 뒤 판매자센터에서 직접 저장해 주세요.</p>
      </section>

      <section class="batch-detail-prep" aria-label="사전 일괄 렌더 준비">
        <div class="batch-detail-prep-head">
          <strong>1단계 · 새 템플릿 사전 일괄 렌더 (대기 시간 0초화)</strong>
          <span id="batchDetailProgressText" class="batch-detail-progress-text">0 / 0</span>
        </div>
        <div class="batch-detail-progress-bar" aria-hidden="true">
          <div id="batchDetailProgressFill" class="batch-detail-progress-fill" style="width:0%"></div>
        </div>
        <p class="batch-detail-hint">교체할 6자리 품번을 한 번에 넣어두면 PC가 백그라운드에서 새 템플릿 PNG·분할 이미지·상하단 SEO 텍스트를 미리 모두 만들어 둡니다. (최대 100개)</p>
        <label class="batch-detail-recover-opt">
          <input type="checkbox" id="batchDetailRecoverCheck" checked>
          <span>로컬 폴더에 사진이 없으면 스마트스토어 기존 상세에서 자동 회수 후 새 템플릿 렌더 (품번 폴더 자동 보존)</span>
        </label>
        <div class="batch-detail-input-row">
          <textarea id="batchDetailInput" rows="2" placeholder="품번 여러 개 입력 (공백·쉼표·줄바꿈 구분 · 최대 100개) 예: 375908 026982 416972" spellcheck="false"></textarea>
          <div class="batch-detail-actions">
            <button type="button" id="batchDetailEnqueueBtn">🚀 사전 일괄 렌더 시작</button>
            <button type="button" id="batchDetailSalesBtn" class="secondary" title="매장 SALES 4분면 진단에서 6자리 확정 품번을 우선순위 순으로 가져옵니다.">📈 SALES 진단 품번 가져오기</button>
            <button type="button" id="batchDetailToggleBtn" class="secondary">⏸ 일시정지</button>
            <button type="button" id="batchDetailRetryAllBtn" class="secondary" hidden>↻ 실패 전체 재시도</button>
            <button type="button" id="batchDetailClearDoneBtn" class="secondary" hidden>교체완료 정리</button>
            <button type="button" id="batchDetailClearAllBtn" class="secondary" hidden>전체 비우기</button>
          </div>
        </div>
        <p id="batchDetailMsg" class="batch-detail-msg" role="status" aria-live="polite"></p>
        <div id="batchDetailLists" class="batch-detail-lists"></div>
      </section>
    </div>
  `;

  const salesPanel = document.getElementById('salesDiagnosticsPanel');
  const prequeuePanel = document.getElementById('prequeueBatchPanel');
  const statusNode = document.getElementById('collectionStatus');
  if (salesPanel && salesPanel.parentNode === collectionCard) {
    salesPanel.after(panel);
  } else if (prequeuePanel && prequeuePanel.parentNode === collectionCard) {
    prequeuePanel.after(panel);
  } else if (statusNode && statusNode.parentNode === collectionCard) {
    statusNode.after(panel);
  } else {
    collectionCard.appendChild(panel);
  }

  const badgeEl = panel.querySelector('#batchDetailBadge');
  const detectBoxEl = panel.querySelector('#batchDetailDetectBox');
  const candidatesEl = panel.querySelector('#batchDetailCandidates');
  const overrideInputEl = panel.querySelector('#batchDetailOverrideInput');
  const overrideClearBtn = panel.querySelector('#batchDetailOverrideClear');
  const replaceBtn = panel.querySelector('#batchDetailReplaceBtn');
  const detectBtn = panel.querySelector('#batchDetailDetectBtn');
  const tplBtns = [...panel.querySelectorAll('.batch-tpl-btn')];
  const progressTextEl = panel.querySelector('#batchDetailProgressText');
  const progressFillEl = panel.querySelector('#batchDetailProgressFill');
  const inputEl = panel.querySelector('#batchDetailInput');
  const recoverCheckEl = panel.querySelector('#batchDetailRecoverCheck');
  const enqueueBtn = panel.querySelector('#batchDetailEnqueueBtn');
  const salesBtn = panel.querySelector('#batchDetailSalesBtn');
  const toggleBtn = panel.querySelector('#batchDetailToggleBtn');
  const retryAllBtn = panel.querySelector('#batchDetailRetryAllBtn');
  const clearDoneBtn = panel.querySelector('#batchDetailClearDoneBtn');
  const clearAllBtn = panel.querySelector('#batchDetailClearAllBtn');
  const msgEl = panel.querySelector('#batchDetailMsg');
  const listsEl = panel.querySelector('#batchDetailLists');

  let currentState = null;
  let pollTimer = null;

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function setMessage(text, isError = false) {
    msgEl.textContent = text || '';
    msgEl.dataset.error = isError ? 'true' : 'false';
  }

  function setDetectBox(html, tone = 'info') {
    detectBoxEl.innerHTML = html;
    detectBoxEl.dataset.tone = tone;
  }

  async function postJson(url, payload = {}) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channel: 'smartstore', ...payload }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(data.error || '요청 처리에 실패했습니다.');
    return data;
  }

  function renderState(st) {
    if (!st) return;
    currentState = st;
    const tpl = st.template === 1 ? 1 : 2;
    if (recoverCheckEl) recoverCheckEl.checked = st.recoverFromSmartstore !== false;
    for (const btn of tplBtns) {
      const active = Number(btn.dataset.tpl) === tpl;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.classList.toggle('is-active', active);
    }

    const parts = [`템플릿 ${tpl}`];
    if (st.runningStyle) parts.push(`렌더 중 ${st.runningStyle}`);
    if (st.readyCount > 0) parts.push(`준비 ${st.readyCount}건`);
    if (st.replacedCount > 0) parts.push(`교체 ${st.replacedCount}건`);
    if (st.queuedCount > 0) parts.push(`대기 ${st.queuedCount}건`);
    if (st.failedCount > 0) parts.push(`확인 ${st.failedCount}건`);
    if (st.enabled === false && (st.queuedCount > 0 || st.runningStyle)) parts.push('일시정지');
    badgeEl.textContent = parts.join(' · ');

    const doneCount = Number(st.readyCount || 0) + Number(st.replacedCount || 0);
    const totalCount = Number(st.totalCount || 0);
    progressTextEl.textContent = totalCount
      ? `준비·교체 ${doneCount} / ${totalCount} (${st.progressPercent || 0}%)`
      : '대기 품번 없음';
    progressFillEl.style.width = `${st.progressPercent || 0}%`;

    toggleBtn.textContent = st.enabled === false ? '▶ 일괄 렌더 재개' : '⏸ 일시정지';
    retryAllBtn.hidden = !(st.failedCount > 0);
    clearDoneBtn.hidden = !(st.replacedCount > 0);
    clearAllBtn.hidden = !(totalCount > 0);

    const items = Array.isArray(st.items) ? st.items : [];
    if (!items.length) {
      listsEl.innerHTML = '<p class="batch-detail-empty">아직 예약된 품번이 없습니다. 품번을 입력해 사전 일괄 렌더를 돌리거나, 바로 위 초록 버튼으로 열린 수정 화면을 즉석 교체할 수 있습니다.</p>';
      return;
    }

    const readyItems = items.filter(x => x.status === 'ready');
    const pendingItems = items.filter(x => x.status === 'rendering' || x.status === 'queued');
    const replacedItems = items.filter(x => x.status === 'replaced');
    const failedItems = items.filter(x => x.status === 'failed');

    const sections = [];
    if (readyItems.length) {
      sections.push(`
        <div class="batch-detail-group">
          <div class="batch-detail-group-label">✅ 사전 렌더 완료 · 즉시 교체 대기 (${readyItems.length}건)</div>
          <div class="batch-detail-chips">
            ${readyItems.map(item => `
              <div class="batch-detail-chip is-ready" title="${escapeHtml(item.title || item.style)} · 템플릿 ${item.template} · ${item.partsCount}장${item.recoveredPhotoCount > 0 ? ` · 기존사진 ${item.recoveredPhotoCount}장 회수` : ''} · ${item.durationSec}초">
                <span class="batch-chip-main">
                  <strong>${escapeHtml(item.style)}</strong>
                  <span>T${item.template} · ${item.partsCount}장${item.recoveredPhotoCount > 0 ? ` · 📷회수${item.recoveredPhotoCount}` : ''}${item.title ? ' · ' + escapeHtml(item.title.slice(0, 14)) + (item.title.length > 14 ? '…' : '') : ''}</span>
                </span>
                <button type="button" class="batch-chip-btn" data-remove="${escapeHtml(item.style)}" title="목록에서 제거" aria-label="${escapeHtml(item.style)} 제거">×</button>
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }

    if (pendingItems.length) {
      sections.push(`
        <div class="batch-detail-group">
          <div class="batch-detail-group-label">⏳ 사전 렌더 진행·대기 중 (${pendingItems.length}건)</div>
          <div class="batch-detail-chips">
            ${pendingItems.map(item => `
              <div class="batch-detail-chip ${item.status === 'rendering' ? 'is-running' : 'is-queued'}">
                <span class="batch-chip-main">
                  <strong>${escapeHtml(item.style)}</strong>
                  <span>${item.status === 'rendering' ? `T${item.template} 렌더 중…` : `T${item.template} 대기`}</span>
                </span>
                <button type="button" class="batch-chip-btn" data-remove="${escapeHtml(item.style)}" title="대기열에서 제거" aria-label="${escapeHtml(item.style)} 제거">×</button>
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }

    if (replacedItems.length) {
      sections.push(`
        <div class="batch-detail-group">
          <div class="batch-detail-group-label">🎉 상세설명 교체 완료 (${replacedItems.length}건)</div>
          <div class="batch-detail-chips">
            ${replacedItems.map(item => `
              <div class="batch-detail-chip is-replaced" title="${escapeHtml(item.title || item.style)} · 교체 ${item.durationSec}초${item.recoveredPhotoCount > 0 ? ` · 기존사진 ${item.recoveredPhotoCount}장 회수 보존` : ''}">
                <span class="batch-chip-main">
                  <strong>${escapeHtml(item.style)}</strong>
                  <span>T${item.template} 교체완료${item.recoveredPhotoCount > 0 ? ` · 📷회수${item.recoveredPhotoCount}` : ''}${item.durationSec ? ` (${item.durationSec}초)` : ''}</span>
                </span>
                <button type="button" class="batch-chip-btn" data-retry="${escapeHtml(item.style)}" title="새 템플릿으로 다시 렌더">↻</button>
                <button type="button" class="batch-chip-btn" data-remove="${escapeHtml(item.style)}" title="목록에서 제거">×</button>
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }

    if (failedItems.length) {
      sections.push(`
        <div class="batch-detail-group">
          <div class="batch-detail-group-label">⚠️ 확인 필요 (${failedItems.length}건)</div>
          <div class="batch-detail-chips">
            ${failedItems.map(item => `
              <div class="batch-detail-chip is-failed" title="${escapeHtml(item.error || '사전 렌더 실패')}">
                <span class="batch-chip-main">
                  <strong>${escapeHtml(item.style)}</strong>
                  <span>${escapeHtml((item.error || '오류').slice(0, 26))}${(item.error || '').length > 26 ? '…' : ''}</span>
                </span>
                <button type="button" class="batch-chip-btn" data-retry="${escapeHtml(item.style)}" title="다시 시도">↻</button>
                <button type="button" class="batch-chip-btn" data-remove="${escapeHtml(item.style)}" title="제거">×</button>
              </div>
            `).join('')}
          </div>
        </div>
      `);
    }

    listsEl.innerHTML = sections.join('');
  }

  async function refresh() {
    if (document.hidden) return;
    if (document.body.dataset.channel !== 'smartstore' && !panel.open) return;
    try {
      const r = await fetch('/api/smartstore-batch-detail/status');
      if (!r.ok) return;
      renderState(await r.json());
    } catch {}
  }

  function schedulePoll() {
    clearTimeout(pollTimer);
    const activeWork = Boolean(currentState?.runningStyle || (currentState?.enabled !== false && currentState?.queuedCount > 0));
    const delay = panel.open ? (activeWork ? 3000 : 8000) : (activeWork ? 6000 : 20000);
    pollTimer = setTimeout(async () => {
      await refresh();
      schedulePoll();
    }, delay);
  }

  for (const btn of tplBtns) {
    btn.onclick = async () => {
      const tpl = Number(btn.dataset.tpl);
      try {
        const st = await postJson('/api/smartstore-batch-detail/template', { template: tpl });
        renderState(st);
        setMessage(`적용할 새 템플릿을 [템플릿 ${tpl}]으로 선택했습니다.`);
      } catch (e) {
        setMessage(e.message, true);
      }
    };
  }

  function renderCandidates(list = [], activeStyle = '') {
    if (!candidatesEl) return;
    if (!Array.isArray(list) || !list.length) {
      candidatesEl.hidden = true;
      candidatesEl.innerHTML = '';
      return;
    }
    candidatesEl.hidden = false;
    candidatesEl.innerHTML = `
      <span class="batch-cand-label">추천 품번 (1클릭 지정):</span>
      ${list.map(c => `
        <button type="button" class="batch-cand-chip ${c.style === activeStyle ? 'is-selected' : ''}" data-pick-style="${escapeHtml(c.style)}" title="${escapeHtml(c.reason)}">
          <strong>${escapeHtml(c.style)}</strong> <span>${escapeHtml(c.reason)}</span>
        </button>
      `).join('')}
    `;
  }

  async function runDetect(overrideVal = '') {
    detectBtn.disabled = true;
    const cleanOverride = String(overrideVal ?? overrideInputEl?.value ?? '').replace(/\D/g, '').slice(0, 6);
    setDetectBox('전용 크롬의 열린 스마트스토어 조회/수정 화면을 확인하는 중…', 'info');
    try {
      const qs = cleanOverride.length === 6 ? `?overrideStyle=${encodeURIComponent(cleanOverride)}` : '';
      const r = await fetch('/api/smartstore-batch-detail/detect' + qs);
      const data = await r.json();
      if (!data.ok) {
        renderCandidates([]);
        setDetectBox(escapeHtml(data.message || '열린 수정 화면을 찾지 못했습니다.'), 'warn');
        return;
      }
      renderCandidates(data.candidates || [], data.effectiveStyle || '');
      const sellerLabel = data.sellerCode ? escapeHtml(data.sellerCode) : '없음';
      const prodLabel = escapeHtml(data.productName || '(상품명 미확인)');
      if (!data.effectiveStyle) {
        setDetectBox(
          `<strong>열린 상품:</strong> ${prodLabel}<br>판매자코드: <code>${sellerLabel}</code> — 6자리 품번이 없어 위 <strong>추천 품번</strong>을 클릭하거나 <strong>직접 품번 지정</strong> 칸에 6자리를 입력해 주세요.`,
          'warn'
        );
        return;
      }
      const modeTag = data.overrideStyle
        ? `<span class="batch-detect-tag is-override">직접 지정: ${escapeHtml(data.overrideStyle)} (판매자코드 미변경)</span>`
        : '';
      const badge = data.preparedReady
        ? `<span class="batch-detect-tag is-ready">✅ 템플릿 ${data.template} 사전 렌더 완료 (${data.preparedPartsCount}장 · 대기 0초)</span>`
        : data.willRecoverFromEdit
          ? `<span class="batch-detect-tag is-recover">🔄 로컬 사진 없음 · 열린 수정 화면에서 기존 사진 자동 추출 → 새 템플릿 이식</span>`
          : `<span class="batch-detect-tag is-instant">📷 로컬 사진 ${data.localPhotoCount || 0}장 확인 · 즉시 렌더 후 이식</span>`;
      setDetectBox(
        `<strong>적용 품번: ${escapeHtml(data.effectiveStyle)}</strong> ${modeTag}<br>${prodLabel} <small>(판매자코드: ${sellerLabel})</small> ${badge}`,
        data.preparedReady ? 'good' : 'info'
      );
    } catch (e) {
      renderCandidates([]);
      setDetectBox(escapeHtml(e.message || '화면 감지에 실패했습니다.'), 'warn');
    } finally {
      detectBtn.disabled = false;
    }
  }

  detectBtn.onclick = () => { void runDetect(); };

  if (candidatesEl) {
    candidatesEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-pick-style]');
      if (!btn || !overrideInputEl) return;
      const picked = btn.dataset.pickStyle || '';
      overrideInputEl.value = picked;
      void runDetect(picked);
    });
  }

  if (overrideClearBtn && overrideInputEl) {
    overrideClearBtn.onclick = () => {
      overrideInputEl.value = '';
      overrideInputEl.focus();
      setMessage('직접 품번 지정을 비웠습니다. 다음 실행부터 판매자 상품코드 자동감지를 사용합니다.');
    };
  }

  let replaceWatchTimer = null;
  function stopReplaceWatch() {
    if (replaceWatchTimer) { clearInterval(replaceWatchTimer); replaceWatchTimer = null; }
  }

  function startReplaceWatch(tpl) {
    stopReplaceWatch();
    let ticks = 0;
    replaceWatchTimer = setInterval(async () => {
      ticks++;
      try {
        const r = await fetch('/api/state?channel=smartstore');
        if (!r.ok) return;
        const st = await r.json();
        const lastLog = Array.isArray(st.logs) && st.logs.length ? st.logs[st.logs.length - 1]?.message || '' : '';
        if (st.busy) {
          setDetectBox(
            `<strong>🚀 템플릿 ${tpl} 자동감지 상세 이식 진행 중…</strong>${lastLog ? `<br><span>${escapeHtml(lastLog)}</span>` : ''}`,
            'info'
          );
          return;
        }
        stopReplaceWatch();
        replaceBtn.disabled = false;
        if (st.phase === 'error' || st.error) {
          setDetectBox(`<strong>⚠️ 중단됨:</strong> ${escapeHtml(st.error || lastLog || '작업을 진행하지 못했습니다.')}`, 'warn');
        } else if (st.phase === 'stopped') {
          setDetectBox('작업을 중단했습니다.', 'warn');
        } else {
          // 다음 상품 실수 덮어쓰기 방지를 위해 이식 완료 시 수동 지정 품번 칸 자동 초기화
          if (overrideInputEl && overrideInputEl.value) {
            overrideInputEl.value = '';
          }
          renderCandidates([]);
          setDetectBox(
            `<strong>✅ 템플릿 ${tpl} 상세 이식 완료!</strong> 판매자센터에서 눈으로 확인한 뒤 <strong>[저장하기]</strong>를 직접 눌러 주세요.${lastLog ? `<br><span>${escapeHtml(lastLog)}</span>` : ''}`,
            'good'
          );
        }
        void refresh();
      } catch {
        if (ticks > 300) {
          stopReplaceWatch();
          replaceBtn.disabled = false;
        }
      }
    }, 450);
  }

  replaceBtn.onclick = async () => {
    const rawOverride = (overrideInputEl?.value || '').trim();
    const overrideStyle = rawOverride.replace(/\D/g, '');
    if (rawOverride && overrideStyle.length !== 6) {
      setDetectBox('<strong>⚠️ 입력 확인:</strong> 직접 품번 지정 칸에는 숫자 6자리 품번을 입력하거나, 자동감지를 쓰려면 비워 주세요.', 'warn');
      overrideInputEl?.focus();
      return;
    }
    replaceBtn.disabled = true;
    const tpl = currentState?.template === 1 ? 1 : 2;
    setDetectBox(
      overrideStyle
        ? `직접 지정한 품번 <strong>${escapeHtml(overrideStyle)}</strong>으로 <strong>템플릿 ${tpl}</strong> 상세 이식을 시작합니다… (판매자코드 미변경)`
        : `열린 수정 화면의 품번을 자동 감지해 <strong>템플릿 ${tpl}</strong>로 상세설명만 교체를 시작합니다…`,
      'info'
    );
    setMessage('');
    try {
      await postJson('/api/smartstore-batch-detail/replace-active', {
        template: tpl,
        ...(overrideStyle ? { overrideStyle } : {}),
      });
      startReplaceWatch(tpl);
    } catch (e) {
      stopReplaceWatch();
      replaceBtn.disabled = false;
      setDetectBox(`<strong>⚠️ 실행 불가:</strong> ${escapeHtml(e.message || '자동감지 교체를 시작하지 못했습니다.')}`, 'warn');
    }
  };

  enqueueBtn.onclick = async () => {
    const text = inputEl.value.trim();
    if (!text) {
      setMessage('사전 렌더할 6자리 품번을 한 개 이상 입력해 주세요. (예: 375908 026982)', true);
      inputEl.focus();
      return;
    }
    enqueueBtn.disabled = true;
    const tpl = currentState?.template === 1 ? 1 : 2;
    const recoverFromSmartstore = recoverCheckEl ? recoverCheckEl.checked : true;
    setMessage(`템플릿 ${tpl} 사전 일괄 렌더 대기열에 등록 중…`);
    try {
      const data = await postJson('/api/smartstore-batch-detail/enqueue', { text, template: tpl, recoverFromSmartstore });
      inputEl.value = '';
      const notes = [];
      if (data.added?.length) notes.push(`신규 ${data.added.length}건 예약`);
      if (data.requeued?.length) notes.push(`재렌더 ${data.requeued.length}건 예약`);
      if (data.skipped?.length) notes.push(`이미 준비됨 ${data.skipped.length}건`);
      if (data.invalid?.length) notes.push(`형식 제외 ${data.invalid.length}건`);
      if (data.truncatedCount > 0) notes.push(`최대 100건 제한으로 ${data.truncatedCount}건 보류`);
      setMessage(notes.join(' · ') || '예약을 확인했습니다.');
      if (data.state) renderState(data.state);
      schedulePoll();
    } catch (e) {
      setMessage(e.message || '예약에 실패했습니다.', true);
    } finally {
      enqueueBtn.disabled = false;
    }
  };

  salesBtn.onclick = async () => {
    salesBtn.disabled = true;
    setMessage('매장 SALES 진단에서 6자리 확정 품번을 불러오는 중…');
    try {
      const r = await fetch('/api/smartstore-batch-detail/sales-styles');
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '진단 품번을 불러오지 못했습니다.');
      if (!data.styles?.length) {
        setMessage('매장 SALES 진단에 6자리 확정 품번이 없습니다. 먼저 위 [매장 SALES 4분면 SEO 진단]에 엑셀을 올려 주세요.', true);
        return;
      }
      const codes = data.styles.map(x => x.style);
      inputEl.value = codes.join(' ');
      const b = data.breakdown || {};
      setMessage(`SALES 진단 6자리 확정 품번 ${codes.length}건을 우선순위 순으로 채웠습니다 (점검 ${b.inspect || 0} · 확장 ${b.expand || 0} · 급락 ${b.dropping || 0} · 효자 ${b.protect || 0}). [사전 일괄 렌더 시작]을 눌러 주세요.`);
      inputEl.focus();
    } catch (e) {
      setMessage(e.message || '진단 품번 불러오기 실패', true);
    } finally {
      salesBtn.disabled = false;
    }
  };

  if (recoverCheckEl) {
    recoverCheckEl.onchange = async () => {
      try {
        const st = await postJson('/api/smartstore-batch-detail/options', { recoverFromSmartstore: recoverCheckEl.checked });
        renderState(st);
        setMessage(recoverCheckEl.checked
          ? '사전 일괄 렌더 시 로컬 사진이 없으면 기존 스마트스토어 상세에서 자동 회수합니다.'
          : '사전 일괄 렌더 시 로컬 폴더에 사진이 있는 품번만 처리합니다.');
      } catch (e) {
        setMessage(e.message, true);
      }
    };
  }

  toggleBtn.onclick = async () => {
    toggleBtn.disabled = true;
    try {
      const nextEnabled = currentState?.enabled === false;
      const st = await postJson('/api/smartstore-batch-detail/toggle', { enabled: nextEnabled });
      renderState(st);
      setMessage(nextEnabled ? '백그라운드 사전 일괄 렌더를 재개했습니다.' : '백그라운드 사전 일괄 렌더를 일시정지했습니다.');
    } catch (e) {
      setMessage(e.message, true);
    } finally {
      toggleBtn.disabled = false;
    }
  };

  retryAllBtn.onclick = async () => {
    retryAllBtn.disabled = true;
    try {
      const data = await postJson('/api/smartstore-batch-detail/retry', {});
      renderState(data.state);
      setMessage(`실패 항목 ${data.retriedCount || 0}건을 다시 예약했습니다.`);
    } catch (e) {
      setMessage(e.message, true);
    } finally {
      retryAllBtn.disabled = false;
    }
  };

  clearDoneBtn.onclick = async () => {
    try {
      renderState(await postJson('/api/smartstore-batch-detail/clear', { mode: 'replaced' }));
      setMessage('교체 완료된 항목을 목록에서 정리했습니다.');
    } catch (e) {
      setMessage(e.message, true);
    }
  };

  clearAllBtn.onclick = async () => {
    if (!confirm('사전 일괄 렌더 목록을 모두 비울까요? (이미 만든 로컬 캐시 파일은 삭제되지 않습니다.)')) return;
    try {
      renderState(await postJson('/api/smartstore-batch-detail/clear', { mode: 'all' }));
      setMessage('목록을 모두 비웠습니다.');
    } catch (e) {
      setMessage(e.message, true);
    }
  };

  listsEl.addEventListener('click', async e => {
    const retryBtn = e.target.closest('[data-retry]');
    if (retryBtn) {
      const style = retryBtn.dataset.retry;
      try {
        const data = await postJson('/api/smartstore-batch-detail/retry', { style });
        renderState(data.state);
        setMessage(`${style} 사전 렌더를 다시 예약했습니다.`);
      } catch (err) {
        setMessage(err.message, true);
      }
      return;
    }
    const removeBtn = e.target.closest('[data-remove]');
    if (removeBtn) {
      const style = removeBtn.dataset.remove;
      try {
        renderState(await postJson('/api/smartstore-batch-detail/remove', { style }));
      } catch (err) {
        setMessage(err.message, true);
      }
    }
  });

  panel.addEventListener('toggle', () => {
    if (panel.open) void refresh();
    schedulePoll();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      void refresh();
      schedulePoll();
    }
  });

  void refresh().then(schedulePoll);
})();
