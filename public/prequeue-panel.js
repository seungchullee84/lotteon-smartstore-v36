(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const panel = document.createElement('details');
  panel.id = 'prequeueBatchPanel';
  panel.className = 'prequeue-batch-panel';
  panel.setAttribute('data-channel-only', 'lotte');

  panel.innerHTML = `
    <summary class="prequeue-batch-summary">
      <span class="prequeue-batch-title">⚡ 다중 품번 미리 준비</span>
      <span id="prequeueBatchBadge" class="prequeue-batch-badge">확인 중…</span>
    </summary>
    <div class="prequeue-batch-body">
      <p class="prequeue-batch-hint">품번 여러 개를 미리 넣어두면 작업이 없을 때 백그라운드로 수집·SEO를 준비해 Google Drive 보관함에 저장합니다. (등록·입력은 수동)</p>
      <div class="prequeue-batch-input-row">
        <textarea id="prequeueBatchInput" rows="2" placeholder="품번 여러 개 입력 (공백·쉼표·줄바꿈 구분 · 최대 20개) 예: 375908 026982 416972" spellcheck="false"></textarea>
        <div class="prequeue-batch-actions">
          <button id="prequeueBatchSubmit" type="button">미리 준비 예약</button>
          <button id="prequeueBatchToggle" type="button" class="secondary">일시정지</button>
        </div>
      </div>
      <p id="prequeueBatchMsg" class="prequeue-batch-msg" role="status" aria-live="polite"></p>
      <div id="prequeueBatchLists" class="prequeue-batch-lists"></div>
    </div>
  `;

  const statusNode = document.getElementById('collectionStatus');
  if (statusNode && statusNode.parentNode === collectionCard) {
    statusNode.after(panel);
  } else {
    collectionCard.appendChild(panel);
  }

  const badgeEl = panel.querySelector('#prequeueBatchBadge');
  const inputEl = panel.querySelector('#prequeueBatchInput');
  const submitBtn = panel.querySelector('#prequeueBatchSubmit');
  const toggleBtn = panel.querySelector('#prequeueBatchToggle');
  const msgEl = panel.querySelector('#prequeueBatchMsg');
  const listsEl = panel.querySelector('#prequeueBatchLists');

  let currentState = null;
  let pollTimer = null;
  let loadingStyle = '';

  function setMessage(text, isError = false) {
    msgEl.textContent = text || '';
    msgEl.dataset.error = isError ? 'true' : 'false';
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function renderState(st) {
    if (!st) return;
    currentState = st;
    const ready = Number(st.readyCount || 0);
    const queued = Number(st.queued || 0);
    const failed = Number(st.failedCount || 0);
    const parts = [`보관함 ${ready}건`];
    if (st.runningStyle) parts.push(`준비 중 ${st.runningStyle}`);
    else if (queued > 0) parts.push(`대기 ${queued}건`);
    if (failed > 0) parts.push(`실패 ${failed}건`);
    if (st.enabled === false) parts.push('일시정지');
    badgeEl.textContent = parts.join(' · ');

    toggleBtn.textContent = st.enabled === false ? '▶ 자동 준비 재개' : '⏸ 일시정지';
    toggleBtn.title = st.enabled === false
      ? '일시정지된 백그라운드 사전 준비를 다시 시작합니다.'
      : '백그라운드 사전 준비를 잠시 멈춥니다.';

    const items = Array.isArray(st.items) ? st.items : [];
    const readyItems = items.filter(x => x.status === 'ready');
    const pendingItems = items.filter(x => x.status === 'running' || x.status === 'queued');
    const failedItems = items.filter(x => x.status === 'failed');

    if (!readyItems.length && !pendingItems.length && !failedItems.length) {
      listsEl.innerHTML = '<p class="prequeue-empty">보관함·대기 중인 품번이 없습니다. 위 칸에 품번을 입력해 미리 준비할 수 있습니다.</p>';
      return;
    }

    const sections = [];
    if (readyItems.length) {
      sections.push(`
        <div class="prequeue-group">
          <div class="prequeue-group-label">✅ 준비 완료 · 클릭하면 1초 만에 불러오기 (${readyItems.length}건)</div>
          <div class="prequeue-chips">
            ${readyItems.map(item => {
              const label = item.lotteTitle || item.rawName || '준비 완료';
              const warmPhotos = Number(item.smartstoreWarm?.photoCount || 0);
              const photoTag = warmPhotos > 0 ? ` 📷${warmPhotos}` : '';
              const busy = loadingStyle === item.style;
              return `
                <div class="prequeue-chip is-ready">
                  <button type="button" class="prequeue-chip-load" data-style="${escapeHtml(item.style)}" ${busy ? 'disabled' : ''} title="${escapeHtml(label)}${warmPhotos > 0 ? ` · 매장사진 ${warmPhotos}장 사전 분석 완료` : ''}">
                    <strong>${escapeHtml(item.style)}${photoTag}</strong>
                    <span>${escapeHtml(label.slice(0, 22))}${label.length > 22 ? '…' : ''}</span>
                  </button>
                  <button type="button" class="prequeue-chip-dismiss" data-dismiss="${escapeHtml(item.style)}" title="보관함에서 제거" aria-label="${escapeHtml(item.style)} 제거">×</button>
                </div>`;
            }).join('')}
          </div>
        </div>
      `);
    }

    if (pendingItems.length) {
      sections.push(`
        <div class="prequeue-group">
          <div class="prequeue-group-label">⏳ 백그라운드 준비 대기·진행 중 (${pendingItems.length}건)</div>
          <div class="prequeue-chips">
            ${pendingItems.map(item => `
              <div class="prequeue-chip ${item.status === 'running' ? 'is-running' : 'is-queued'}">
                <span class="prequeue-chip-info">
                  <strong>${escapeHtml(item.style)}</strong>
                  <span>${item.status === 'running' ? '수집·SEO 준비 중…' : '대기 중'}</span>
                </span>
                <button type="button" class="prequeue-chip-dismiss" data-dismiss="${escapeHtml(item.style)}" title="대기열에서 제거" aria-label="${escapeHtml(item.style)} 제거">×</button>
              </div>`).join('')}
          </div>
        </div>
      `);
    }

    if (failedItems.length) {
      sections.push(`
        <div class="prequeue-group">
          <div class="prequeue-group-label">⚠️ 준비 실패 (${failedItems.length}건)</div>
          <div class="prequeue-chips">
            ${failedItems.map(item => `
              <div class="prequeue-chip is-failed" title="${escapeHtml(item.lastError || '수집 실패')}">
                <span class="prequeue-chip-info">
                  <strong>${escapeHtml(item.style)}</strong>
                  <span>${escapeHtml((item.lastError || '실패').slice(0, 20))}</span>
                </span>
                <button type="button" class="prequeue-chip-retry" data-retry="${escapeHtml(item.style)}" title="다시 예약">↻</button>
                <button type="button" class="prequeue-chip-dismiss" data-dismiss="${escapeHtml(item.style)}" title="목록에서 제거" aria-label="${escapeHtml(item.style)} 제거">×</button>
              </div>`).join('')}
          </div>
        </div>
      `);
    }

    listsEl.innerHTML = sections.join('');
  }

  function isLotteActive() {
    return (document.body?.dataset?.channel || 'lotte') === 'lotte';
  }

  async function refresh() {
    if (document.hidden || !isLotteActive()) return;
    try {
      const r = await fetch('/api/prequeue/status');
      if (!r.ok) return;
      renderState(await r.json());
    } catch {}
  }

  function schedulePoll() {
    clearTimeout(pollTimer);
    const delay = panel.open ? 4000 : 12000;
    pollTimer = setTimeout(async () => {
      await refresh();
      schedulePoll();
    }, delay);
  }

  submitBtn.onclick = async () => {
    const text = inputEl.value.trim();
    if (!text) {
      setMessage('품번 6자리를 하나 이상 입력해 주세요. (예: 375908 026982)', true);
      inputEl.focus();
      return;
    }
    submitBtn.disabled = true;
    setMessage('미리 준비 대기열에 예약 중…');
    try {
      const r = await fetch('/api/prequeue/enqueue-batch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '예약에 실패했습니다.');
      inputEl.value = '';
      const notes = [`${data.added.length}건 예약 완료`];
      if (data.skipped?.length) notes.push(`이미 준비/대기 ${data.skipped.length}건`);
      if (data.invalid?.length) notes.push(`형식 제외 ${data.invalid.length}건`);
      if (data.truncatedCount > 0) notes.push(`최대 20건 제한으로 ${data.truncatedCount}건 보류`);
      setMessage(notes.join(' · '));
      if (data.state) renderState(data.state);
      else await refresh();
    } catch (e) {
      setMessage(e.message || '예약 중 오류가 발생했습니다.', true);
    } finally {
      submitBtn.disabled = false;
    }
  };

  toggleBtn.onclick = async () => {
    toggleBtn.disabled = true;
    try {
      const nextEnabled = currentState?.enabled === false;
      const r = await fetch('/api/prequeue/toggle', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (!r.ok) throw Error('상태를 변경하지 못했습니다.');
      renderState(await r.json());
      setMessage(nextEnabled ? '백그라운드 미리 준비를 재개했습니다.' : '백그라운드 미리 준비를 일시정지했습니다.');
    } catch (e) {
      setMessage(e.message, true);
    } finally {
      toggleBtn.disabled = false;
    }
  };

  listsEl.addEventListener('click', async e => {
    const loadBtn = e.target.closest('[data-style]');
    if (loadBtn) {
      const style = loadBtn.dataset.style;
      if (!style || loadingStyle) return;
      loadingStyle = style;
      renderState(currentState);
      setMessage(`${style} 보관본 불러오는 중…`);
      try {
        const channel = document.body.dataset.channel || 'lotte';
        const r = await fetch('/api/prequeue/load', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ style, channel }),
        });
        const data = await r.json();
        if (!r.ok) throw Error(data.error || '불러오기에 실패했습니다.');
        const styleInput = document.getElementById('style');
        if (styleInput) styleInput.value = style;
        setMessage(`✓ ${style} (${data.name || ''}) 불러오기 완료 · 아래 검토 화면에 반영됩니다.`);
        if (data.state) renderState(data.state);
        const reviewEl = document.getElementById('review');
        if (reviewEl) setTimeout(() => reviewEl.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
      } catch (err) {
        setMessage(err.message || '불러오기 중 오류가 발생했습니다.', true);
      } finally {
        loadingStyle = '';
        renderState(currentState);
      }
      return;
    }

    const retryBtn = e.target.closest('[data-retry]');
    if (retryBtn) {
      const style = retryBtn.dataset.retry;
      if (!style) return;
      retryBtn.disabled = true;
      try {
        const r = await fetch('/api/prequeue/enqueue', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ style }),
        });
        const data = await r.json();
        if (data.state) renderState(data.state);
        setMessage(`${style} 다시 예약했습니다.`);
      } catch {}
      return;
    }

    const dismissBtn = e.target.closest('[data-dismiss]');
    if (dismissBtn) {
      const style = dismissBtn.dataset.dismiss;
      if (!style) return;
      dismissBtn.disabled = true;
      try {
        const r = await fetch('/api/prequeue/dismiss', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ style }),
        });
        const data = await r.json();
        if (data.state) renderState(data.state);
        setMessage(`${style} 항목을 정리했습니다.`);
      } catch {}
    }
  });

  panel.addEventListener('toggle', () => {
    if (panel.open) void refresh();
    schedulePoll();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isLotteActive()) void refresh();
  });

  if (document.body) {
    new MutationObserver(() => {
      if (isLotteActive()) void refresh();
    }).observe(document.body, { attributes: true, attributeFilter: ['data-channel'] });
  }

  void refresh().then(schedulePoll);
})();
