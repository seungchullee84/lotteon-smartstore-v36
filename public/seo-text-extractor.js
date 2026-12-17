(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const STORAGE_KEY = 'giordano_ss_seo_text_batch_v1';

  const panel = document.createElement('details');
  panel.id = 'seoTextExtractorPanel';
  panel.className = 'seo-text-panel';
  panel.dataset.channelOnly = 'smartstore';

  panel.innerHTML = `
    <summary class="seo-text-summary">
      <span class="seo-text-title">📝 상단 SEO 텍스트만 추출·복사</span>
      <span id="seoTextBadge" class="seo-text-badge">기존 상품 빠른 복붙용</span>
    </summary>
    <div class="seo-text-body">
      <p class="seo-text-hint">이미 등록된 상품의 상세 상단에 붙여넣을 3~4줄 SEO 요약 텍스트만 추출합니다. 작업이 끝나면 <b>목록 리셋</b>을 누르세요. (신상품 업로드 시에는 상단 텍스트가 이미지·영상과 함께 자동 업로드됩니다.)</p>

      <div class="seo-text-section">
        <div class="seo-text-sec-head">
          <strong>현재 조회 품번</strong>
          <div class="seo-text-sec-actions">
            <button id="seoTextRefreshCurrent" type="button" class="secondary">↻ 불러오기</button>
            <button id="seoTextCopyCurrent" type="button">📋 현재 품번 복사</button>
          </div>
        </div>
        <textarea id="seoTextCurrentBox" rows="4" placeholder="위에서 품번을 조회하거나 [↻ 불러오기]를 누르면 3~4줄 요약 텍스트가 표시됩니다."></textarea>
        <p id="seoTextCurrentMsg" class="seo-text-msg" role="status" aria-live="polite"></p>
      </div>

      <div class="seo-text-section">
        <div class="seo-text-sec-head">
          <strong>여러 품번 일괄 추출 (최대 30개)</strong>
          <div class="seo-text-sec-actions">
            <button id="seoTextBatchReset" type="button" class="secondary">↺ 목록 리셋</button>
          </div>
        </div>
        <div class="seo-text-input-row">
          <textarea id="seoTextBatchInput" rows="2" placeholder="품번 여러 개 붙여넣기 (공백·쉼표·줄바꿈 구분) 예: 375908 026982 416972" spellcheck="false"></textarea>
          <button id="seoTextBatchRun" type="button">📝 텍스트 일괄 추출</button>
        </div>
        <p id="seoTextBatchMsg" class="seo-text-msg" role="status" aria-live="polite"></p>
        <div id="seoTextBatchResults" class="seo-text-results"></div>
      </div>
    </div>
  `;

  const prequeuePanel = document.getElementById('prequeueBatchPanel');
  const statusNode = document.getElementById('collectionStatus');
  if (prequeuePanel && prequeuePanel.parentNode === collectionCard) {
    prequeuePanel.after(panel);
  } else if (statusNode && statusNode.parentNode === collectionCard) {
    statusNode.after(panel);
  } else {
    collectionCard.appendChild(panel);
  }

  const badgeEl = panel.querySelector('#seoTextBadge');
  const currentBox = panel.querySelector('#seoTextCurrentBox');
  const currentMsg = panel.querySelector('#seoTextCurrentMsg');
  const refreshCurBtn = panel.querySelector('#seoTextRefreshCurrent');
  const copyCurBtn = panel.querySelector('#seoTextCopyCurrent');

  const batchInput = panel.querySelector('#seoTextBatchInput');
  const batchRunBtn = panel.querySelector('#seoTextBatchRun');
  const batchResetBtn = panel.querySelector('#seoTextBatchReset');
  const batchMsg = panel.querySelector('#seoTextBatchMsg');
  const resultsEl = panel.querySelector('#seoTextBatchResults');

  let batchItems = [];
  let copiedStyles = new Set();
  let lastLoadedStyle = '';

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function setMsg(el, text, isError = false) {
    el.textContent = text || '';
    el.dataset.error = isError ? 'true' : 'false';
  }

  async function copyTextSafe(text) {
    const clean = String(text || '').trim();
    if (!clean) throw Error('복사할 텍스트가 없습니다.');
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(clean);
        return;
      } catch {}
    }
    const ta = document.createElement('textarea');
    ta.value = clean;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw Error('클립보드 복사에 실패했습니다. 텍스트를 직접 선택해 Ctrl+C 해 주세요.');
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        items: batchItems,
        copied: [...copiedStyles],
      }));
    } catch {}
  }

  function restoreState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (Array.isArray(saved?.items)) batchItems = saved.items;
      if (Array.isArray(saved?.copied)) copiedStyles = new Set(saved.copied);
    } catch {}
  }

  function updateBadge() {
    const okItems = batchItems.filter(x => x.ok);
    if (!okItems.length) {
      badgeEl.textContent = '기존 상품 빠른 복붙용';
      return;
    }
    const done = okItems.filter(x => copiedStyles.has(x.style)).length;
    badgeEl.textContent = `복사 완료 ${done} / ${okItems.length}건`;
  }

  function sourceLabel(src) {
    if (src === 'current') return '현재 화면';
    if (src === 'cache') return '캐시 즉시';
    if (src === 'collected') return '공식몰 수집';
    return '';
  }

  function renderBatch() {
    updateBadge();
    if (!batchItems.length) {
      resultsEl.innerHTML = '';
      return;
    }
    resultsEl.innerHTML = batchItems.map((item, idx) => {
      if (!item.ok) {
        return `
          <div class="seo-text-card is-error">
            <div class="seo-text-card-head">
              <strong>${escapeHtml(item.style)}</strong>
              <span class="seo-text-error">${escapeHtml(item.error || '추출 실패')}</span>
            </div>
          </div>`;
      }
      const isDone = copiedStyles.has(item.style);
      return `
        <div class="seo-text-card ${isDone ? 'is-copied' : ''}" data-idx="${idx}">
          <div class="seo-text-card-head">
            <div>
              <strong>${escapeHtml(item.style)}</strong>
              <span class="seo-text-meta">${escapeHtml(sourceLabel(item.source))}</span>
            </div>
            <button type="button" class="seo-text-copy-btn ${isDone ? 'secondary' : ''}" data-copy-idx="${idx}">
              ${isDone ? '✓ 복사 완료 (다시 복사)' : '📋 복사'}
            </button>
          </div>
          <textarea class="seo-text-card-box" rows="4" data-edit-idx="${idx}">${escapeHtml(item.text)}</textarea>
        </div>`;
    }).join('');
  }

  async function refreshCurrent(quiet = false) {
    try {
      const r = await fetch('/api/smartstore-seo-text');
      if (!r.ok) return;
      const data = await r.json();
      if (!data.style || !data.text) {
        if (!quiet) setMsg(currentMsg, '현재 조회된 상품이 없습니다. 위에서 품번을 먼저 조회해 주세요.');
        return;
      }
      currentBox.value = data.text;
      lastLoadedStyle = data.style;
      if (!quiet) setMsg(currentMsg, `${data.style} 상단 SEO 텍스트 준비 완료 (${data.text.split('\n').length}줄)`);
    } catch {
      if (!quiet) setMsg(currentMsg, '현재 품번 텍스트를 불러오지 못했습니다.', true);
    }
  }

  refreshCurBtn.onclick = () => { void refreshCurrent(false); };

  copyCurBtn.onclick = async () => {
    try {
      await copyTextSafe(currentBox.value);
      setMsg(currentMsg, `✓ ${lastLoadedStyle || '현재 품번'} 텍스트를 복사했습니다. 스마트스토어 상세 최상단에 Ctrl+V로 붙여넣으세요.`);
    } catch (e) {
      setMsg(currentMsg, e.message, true);
    }
  };

  batchRunBtn.onclick = async () => {
    const text = batchInput.value.trim();
    if (!text) {
      setMsg(batchMsg, '품번 6자리를 하나 이상 입력해 주세요.', true);
      batchInput.focus();
      return;
    }
    batchRunBtn.disabled = true;
    setMsg(batchMsg, '품번별 공식 정보 확인 및 SEO 요약 텍스트 추출 중… (새 품번은 건당 몇 초 걸릴 수 있습니다)');
    try {
      const r = await fetch('/api/smartstore-seo-text/batch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '일괄 추출에 실패했습니다.');
      batchItems = Array.isArray(data.results) ? data.results : [];
      const okCount = batchItems.filter(x => x.ok).length;
      const failCount = batchItems.length - okCount;
      const notes = [`총 ${okCount}건 추출 완료`];
      if (failCount) notes.push(`실패 ${failCount}건`);
      if (data.invalid?.length) notes.push(`형식 제외 ${data.invalid.length}건`);
      if (data.truncatedCount > 0) notes.push(`최대 30건 제한으로 ${data.truncatedCount}건 보류`);
      setMsg(batchMsg, notes.join(' · '));
      persistState();
      renderBatch();
    } catch (e) {
      setMsg(batchMsg, e.message || '추출 중 오류가 발생했습니다.', true);
    } finally {
      batchRunBtn.disabled = false;
    }
  };

  batchResetBtn.onclick = () => {
    batchItems = [];
    copiedStyles.clear();
    batchInput.value = '';
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    renderBatch();
    setMsg(batchMsg, '목록을 리셋했습니다. 이제 신상품 업로드 시 상단 SEO 텍스트가 이미지·영상과 함께 자동 업로드됩니다.');
  };

  resultsEl.addEventListener('input', e => {
    const ta = e.target.closest('[data-edit-idx]');
    if (!ta) return;
    const idx = Number(ta.dataset.editIdx);
    if (batchItems[idx]) {
      batchItems[idx].text = ta.value;
      persistState();
    }
  });

  resultsEl.addEventListener('click', async e => {
    const btn = e.target.closest('[data-copy-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.copyIdx);
    const item = batchItems[idx];
    if (!item?.ok) return;
    const ta = resultsEl.querySelector(`[data-edit-idx="${idx}"]`);
    const content = ta ? ta.value : item.text;
    try {
      await copyTextSafe(content);
      copiedStyles.add(item.style);
      persistState();
      renderBatch();
      setMsg(batchMsg, `✓ ${item.style} 복사 완료 · 스마트스토어 상세 상단에 Ctrl+V로 붙여넣으세요.`);
    } catch (err) {
      setMsg(batchMsg, err.message, true);
    }
  });

  panel.addEventListener('toggle', () => {
    if (panel.open) void refreshCurrent(true);
  });

  document.addEventListener('register-state', e => {
    const style = e.detail?.productStyle || '';
    if (panel.open && style && style !== lastLoadedStyle) {
      void refreshCurrent(true);
    }
  });

  restoreState();
  renderBatch();
})();
