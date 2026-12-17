(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const STORAGE_KEY = 'giordano_ss_seo_text_batch_v2';

  const panel = document.createElement('details');
  panel.id = 'seoTextExtractorPanel';
  panel.className = 'seo-text-panel';
  panel.dataset.channelOnly = 'smartstore';

  panel.innerHTML = `
    <summary class="seo-text-summary">
      <span class="seo-text-title">📝 상단 SEO 텍스트 · 핵심 키워드 3~4개 추출</span>
      <span id="seoTextBadge" class="seo-text-badge">기존 상품 빠른 복붙용</span>
    </summary>
    <div class="seo-text-body">
      <p class="seo-text-hint">상세 최상단 3~4줄 요약 텍스트, 최하단 1줄 문장, 그리고 <b>중복 없이 엄선한 핵심 키워드 3~4개</b>를 분리 추출합니다. 작업이 끝나면 <b>목록 리셋</b>을 누르세요. (신상품 업로드 시에는 상단·하단 텍스트가 이미지·영상과 함께 자동 업로드됩니다.)</p>

      <div class="seo-text-section">
        <div class="seo-text-sec-head">
          <strong>현재 조회 품번</strong>
          <div class="seo-text-sec-actions">
            <button id="seoTextRefreshCurrent" type="button" class="secondary">↻ 불러오기</button>
            <button id="seoTextCopyCurrent" type="button">📋 상단 4줄 복사</button>
            <button id="seoTextCopyCurrentBottom" type="button" class="secondary">📋 하단 1줄 복사</button>
            <button id="seoTextCopyCurrentKw" type="button" class="secondary">🏷️ 핵심 키워드 복사</button>
          </div>
        </div>
        <textarea id="seoTextCurrentBox" rows="4" placeholder="위에서 품번을 조회하거나 [↻ 불러오기]를 누르면 상단 3~4줄 요약 텍스트가 표시됩니다."></textarea>
        <input id="seoTextCurrentBottomBox" type="text" class="seo-bottom-input" placeholder="최하단 1줄 추가 키워드 자연 문장" />
        <div id="seoTextCurrentKeywords" class="seo-kw-row" hidden></div>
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
          <button id="seoTextBatchRun" type="button">📝 텍스트·키워드 일괄 추출</button>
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
  const currentBottomBox = panel.querySelector('#seoTextCurrentBottomBox');
  const currentKwEl = panel.querySelector('#seoTextCurrentKeywords');
  const currentMsg = panel.querySelector('#seoTextCurrentMsg');
  const refreshCurBtn = panel.querySelector('#seoTextRefreshCurrent');
  const copyCurBtn = panel.querySelector('#seoTextCopyCurrent');
  const copyCurBottomBtn = panel.querySelector('#seoTextCopyCurrentBottom');
  const copyCurKwBtn = panel.querySelector('#seoTextCopyCurrentKw');

  const batchInput = panel.querySelector('#seoTextBatchInput');
  const batchRunBtn = panel.querySelector('#seoTextBatchRun');
  const batchResetBtn = panel.querySelector('#seoTextBatchReset');
  const batchMsg = panel.querySelector('#seoTextBatchMsg');
  const resultsEl = panel.querySelector('#seoTextBatchResults');

  let batchItems = [];
  let copiedStyles = new Set();
  let currentKeywords = [];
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
    if (!clean) throw Error('복사할 내용이 없습니다.');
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

  function formatKeywordChips(keywords) {
    if (!Array.isArray(keywords) || !keywords.length) return '';
    return keywords.map(k => {
      const name = typeof k === 'string' ? k : k.name;
      const searchLabel = k?.monthlySearch ? ` (${Number(k.monthlySearch).toLocaleString()})` : '';
      const freshCls = k?.fresh === false ? ' is-overlap' : '';
      return `<button type="button" class="seo-kw-chip${freshCls}" data-single-kw="${escapeHtml(name)}" title="클릭하면 '${escapeHtml(name)}' 1개 복사${escapeHtml(searchLabel)}">#${escapeHtml(name)}</button>`;
    }).join('');
  }

  function keywordsToCsv(keywords) {
    return (Array.isArray(keywords) ? keywords : [])
      .map(k => (typeof k === 'string' ? k : k?.name || '').trim())
      .filter(Boolean)
      .join(', ');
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
      const kws = Array.isArray(item.keywords) ? item.keywords : [];
      const existingNote = item.existingTags?.length ? ` · 기존 태그 ${item.existingTags.length}개 제외` : '';
      return `
        <div class="seo-text-card ${isDone ? 'is-copied' : ''}" data-idx="${idx}">
          <div class="seo-text-card-head">
            <div>
              <strong>${escapeHtml(item.style)}</strong>
              <span class="seo-text-meta">${escapeHtml(sourceLabel(item.source))}${escapeHtml(existingNote)}</span>
            </div>
            <div class="seo-text-sec-actions">
              <button type="button" class="seo-text-copy-btn ${isDone ? 'secondary' : ''}" data-copy-idx="${idx}">
                ${isDone ? '✓ 상단 복사됨' : '📋 상단 4줄 복사'}
              </button>
              ${item.bottomText ? `<button type="button" class="secondary seo-bottom-copy-btn" data-copy-bottom-idx="${idx}">📋 하단 1줄 복사</button>` : ''}
              ${kws.length ? `<button type="button" class="secondary seo-kw-copy-btn" data-copy-kw-idx="${idx}">🏷️ 키워드 ${kws.length}개</button>` : ''}
            </div>
          </div>
          <textarea class="seo-text-card-box" rows="4" data-edit-idx="${idx}">${escapeHtml(item.text)}</textarea>
          ${item.bottomText ? `<input type="text" class="seo-bottom-input" data-edit-bottom-idx="${idx}" value="${escapeHtml(item.bottomText)}" />` : ''}
          ${kws.length ? `<div class="seo-kw-row"><span class="seo-kw-label">핵심 키워드 ${kws.length}개:</span>${formatKeywordChips(kws)}</div>` : ''}
        </div>`;
    }).join('');
  }

  async function refreshCurrent(quiet = false) {
    try {
      const r = await fetch('/api/smartstore-seo-text');
      if (!r.ok) return;
      const data = await r.json();
      if (!data.style || !data.text) {
        currentKeywords = [];
        currentKwEl.hidden = true;
        if (!quiet) setMsg(currentMsg, '현재 조회된 상품이 없습니다. 위에서 품번을 먼저 조회해 주세요.');
        return;
      }
      currentBox.value = data.text;
      currentBottomBox.value = data.bottomText || '';
      currentKeywords = Array.isArray(data.keywords) ? data.keywords : [];
      lastLoadedStyle = data.style;
      if (currentKeywords.length) {
        currentKwEl.innerHTML = `<span class="seo-kw-label">핵심 키워드 ${currentKeywords.length}개:</span>${formatKeywordChips(currentKeywords)}`;
        currentKwEl.hidden = false;
      } else {
        currentKwEl.hidden = true;
      }
      if (!quiet) {
        const ex = data.existingTags?.length ? ` (기존 태그 ${data.existingTags.length}개 제외)` : '';
        setMsg(currentMsg, `${data.style} 준비 완료 · 상세 ${data.text.split('\n').length}줄 + 차별화 키워드 ${currentKeywords.length}개${ex}`);
      }
    } catch {
      if (!quiet) setMsg(currentMsg, '현재 품번 텍스트를 불러오지 못했습니다.', true);
    }
  }

  refreshCurBtn.onclick = () => { void refreshCurrent(false); };

  copyCurBtn.onclick = async () => {
    try {
      await copyTextSafe(currentBox.value);
      setMsg(currentMsg, `✓ ${lastLoadedStyle || '현재 품번'} 상단 4줄 텍스트를 복사했습니다.`);
    } catch (e) {
      setMsg(currentMsg, e.message, true);
    }
  };

  copyCurBottomBtn.onclick = async () => {
    try {
      await copyTextSafe(currentBottomBox.value);
      setMsg(currentMsg, `✓ ${lastLoadedStyle || '현재 품번'} 최하단 1줄 문장을 복사했습니다.`);
    } catch (e) {
      setMsg(currentMsg, e.message, true);
    }
  };

  copyCurKwBtn.onclick = async () => {
    try {
      await copyTextSafe(keywordsToCsv(currentKeywords));
      setMsg(currentMsg, `✓ ${lastLoadedStyle || '현재 품번'} 차별화 키워드 ${currentKeywords.length}개를 쉼표 구분으로 복사했습니다. (스마트스토어 태그 칸에 붙여넣기)`);
    } catch (e) {
      setMsg(currentMsg, e.message, true);
    }
  };

  currentKwEl.addEventListener('click', async e => {
    const chip = e.target.closest('[data-single-kw]');
    if (!chip) return;
    try {
      await copyTextSafe(chip.dataset.singleKw);
      setMsg(currentMsg, `✓ 키워드 "${chip.dataset.singleKw}" 복사 완료`);
    } catch (err) {
      setMsg(currentMsg, err.message, true);
    }
  });

  batchRunBtn.onclick = async () => {
    const text = batchInput.value.trim();
    if (!text) {
      setMsg(batchMsg, '품번 6자리를 하나 이상 입력해 주세요.', true);
      batchInput.focus();
      return;
    }
    batchRunBtn.disabled = true;
    setMsg(batchMsg, '품번별 공식 정보·핵심 키워드 3~4개 추출 중…');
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
    if (ta) {
      const idx = Number(ta.dataset.editIdx);
      if (batchItems[idx]) {
        batchItems[idx].text = ta.value;
        persistState();
      }
      return;
    }
    const bi = e.target.closest('[data-edit-bottom-idx]');
    if (bi) {
      const idx = Number(bi.dataset.editBottomIdx);
      if (batchItems[idx]) {
        batchItems[idx].bottomText = bi.value;
        persistState();
      }
    }
  });

  resultsEl.addEventListener('click', async e => {
    const bottomBtn = e.target.closest('[data-copy-bottom-idx]');
    if (bottomBtn) {
      const idx = Number(bottomBtn.dataset.copyBottomIdx);
      const item = batchItems[idx];
      if (!item?.ok) return;
      const bi = resultsEl.querySelector(`[data-edit-bottom-idx="${idx}"]`);
      const content = bi ? bi.value : item.bottomText;
      try {
        await copyTextSafe(content);
        setMsg(batchMsg, `✓ ${item.style} 최하단 1줄 문장 복사 완료 · 상세 맨 아래에 Ctrl+V로 붙여넣으세요.`);
      } catch (err) {
        setMsg(batchMsg, err.message, true);
      }
      return;
    }
    const singleChip = e.target.closest('[data-single-kw]');
    if (singleChip) {
      try {
        await copyTextSafe(singleChip.dataset.singleKw);
        setMsg(batchMsg, `✓ 키워드 "${singleChip.dataset.singleKw}" 1개 복사 완료`);
      } catch (err) {
        setMsg(batchMsg, err.message, true);
      }
      return;
    }

    const kwBtn = e.target.closest('[data-copy-kw-idx]');
    if (kwBtn) {
      const idx = Number(kwBtn.dataset.copyKwIdx);
      const item = batchItems[idx];
      if (!item?.ok) return;
      try {
        await copyTextSafe(keywordsToCsv(item.keywords));
        setMsg(batchMsg, `✓ ${item.style} 차별화 키워드 ${item.keywords.length}개 복사 완료 · 스마트스토어 태그 칸에 붙여넣으세요.`);
      } catch (err) {
        setMsg(batchMsg, err.message, true);
      }
      return;
    }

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
      setMsg(batchMsg, `✓ ${item.style} 상세 상단 텍스트 복사 완료 · 스마트스토어 상세 최상단에 Ctrl+V로 붙여넣으세요.`);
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
