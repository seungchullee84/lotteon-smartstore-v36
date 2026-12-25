(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const STORAGE_KEY = 'giordano_ss_seo_text_batch_v2';
  const SYNC_STORAGE_KEY = 'giordano_ss_seo_text_sync';

  const panel = document.createElement('details');
  panel.id = 'seoTextExtractorPanel';
  panel.className = 'seo-text-panel';
  panel.dataset.channelOnly = 'smartstore';

  panel.innerHTML = `
    <summary class="seo-text-summary">
      <span class="seo-text-title">📝 상세 상단 2줄 · 최하단 상세 SEO (키워드 넣기 · 업로드 반영)</span>
      <span id="seoTextBadge" class="seo-text-badge">업로드 자동 반영</span>
    </summary>
    <div class="seo-text-body">
      <p class="seo-text-hint">상세페이지 PNG <b>이미지 위 슬림 상단 2줄</b>(제목 보완·스타일 문장)과 <b>이미지 아래 최하단 상세 SEO</b>(핵심 포인트·공식 스펙·Q&amp;A)를 직접 수정하거나, <b>키워드 찾기에서 복사한 키워드</b>를 바로 넣어 품번별로 저장합니다. 저장한 문구는 신상품 자동 업로드·상세설명만 교체 시 우선 적용됩니다.</p>

      <div class="seo-text-section">
        <div class="seo-text-sec-head">
          <div class="seo-sec-title-wrap">
            <strong>현재 조회 품번</strong>
            <span id="seoTextCustomState" class="seo-custom-pill" hidden>직접 저장 반영 중</span>
          </div>
          <div class="seo-text-sec-actions">
            <button id="seoTextRefreshCurrent" type="button" class="secondary">↻ 불러오기</button>
            <button id="seoTextSaveCurrent" type="button">💾 업로드 문구 저장</button>
            <button id="seoTextResetCurrent" type="button" class="secondary">↺ 자동 문구로 초기화</button>
            <button id="seoTextCopyCurrent" type="button" class="secondary">📋 상단 2줄 복사</button>
            <button id="seoTextCopyCurrentBottom" type="button" class="secondary">📋 최하단 서식 복사</button>
            <button id="seoTextCopyCurrentKw" type="button" class="secondary">🏷️ 핵심 키워드 복사</button>
          </div>
        </div>

        <div class="seo-kw-paste-bar">
          <input id="seoKwPasteInput" type="text" class="seo-kw-paste-input" placeholder="키워드 찾기에서 복사한 키워드 붙여넣기 (비워 두면 클립보드에서 바로 가져옴)" spellcheck="false" />
          <div class="seo-kw-paste-actions">
            <button id="seoApplyKwTopBtn" type="button" class="secondary">⬆ 키워드 → 상단 2줄</button>
            <button id="seoApplyKwBottomBtn" type="button" class="secondary">⬇ 키워드 → 최하단 SEO</button>
            <a id="seoOpenKwFinderBtn" href="/keyword-finder.html?from=active" target="_blank" rel="noopener noreferrer" class="seo-link-btn">🔎 키워드 찾기 ↗</a>
          </div>
        </div>

        <div class="seo-field-head">
          <label for="seoTextCurrentBox">상단 2줄 (상세 이미지 위 · 슬림)</label>
          <span id="seoTopLineCount" class="seo-line-count">0줄 · 0자</span>
        </div>
        <textarea id="seoTextCurrentBox" rows="3" placeholder="위에서 품번을 조회하거나 [↻ 불러오기]를 누르면 상단 2줄 요약 텍스트가 표시됩니다."></textarea>

        <div class="seo-field-head">
          <label for="seoTextCurrentBottomBox">최하단 상세 SEO (상세 이미지 아래 · 핵심 포인트·스펙·Q&amp;A)</label>
          <span id="seoBottomLineCount" class="seo-line-count">0줄 · 0자</span>
        </div>
        <textarea id="seoTextCurrentBottomBox" rows="10" class="seo-bottom-textarea" placeholder="최하단 상세 SEO 텍스트 (상품 핵심 포인트 · 공식 스펙 및 관리 안내 · 자주 묻는 질문 Q&A)"></textarea>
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
  const customStateEl = panel.querySelector('#seoTextCustomState');
  const topLineCountEl = panel.querySelector('#seoTopLineCount');
  const bottomLineCountEl = panel.querySelector('#seoBottomLineCount');
  const currentBox = panel.querySelector('#seoTextCurrentBox');
  const currentBottomBox = panel.querySelector('#seoTextCurrentBottomBox');
  const currentKwEl = panel.querySelector('#seoTextCurrentKeywords');
  const currentMsg = panel.querySelector('#seoTextCurrentMsg');
  const refreshCurBtn = panel.querySelector('#seoTextRefreshCurrent');
  const saveCurBtn = panel.querySelector('#seoTextSaveCurrent');
  const resetCurBtn = panel.querySelector('#seoTextResetCurrent');
  const copyCurBtn = panel.querySelector('#seoTextCopyCurrent');
  const copyCurBottomBtn = panel.querySelector('#seoTextCopyCurrentBottom');
  const copyCurKwBtn = panel.querySelector('#seoTextCopyCurrentKw');
  const kwPasteInput = panel.querySelector('#seoKwPasteInput');
  const applyKwTopBtn = panel.querySelector('#seoApplyKwTopBtn');
  const applyKwBottomBtn = panel.querySelector('#seoApplyKwBottomBtn');

  const batchInput = panel.querySelector('#seoTextBatchInput');
  const batchRunBtn = panel.querySelector('#seoTextBatchRun');
  const batchResetBtn = panel.querySelector('#seoTextBatchReset');
  const batchMsg = panel.querySelector('#seoTextBatchMsg');
  const resultsEl = panel.querySelector('#seoTextBatchResults');

  let batchItems = [];
  let copiedStyles = new Set();
  let currentKeywords = [];
  let currentBottomRichHtml = '';
  let currentBannerUrl = 'https://shopping.naver.com/window/department/store/101731950';
  let lastLoadedStyle = '';
  let lastLoadedSourceUrl = '';
  let currentIsCustom = false;
  let dirtyCurrent = false;
  let saveTimer = null;

  const SEO_RICH_FACT_RE = /(100%\s*정품|롯데백화점\s*동탄점(?:\s+지하\s*1층\s*지오다노|\s+지오다노\s+공식\s+매장)?|오전\s*11시\s*30분|주\s*7일|당일(?:\s+매장에서)?\s+출고|왕복\s*6,000원|수령\s+후\s+7일\s+이내|여유\s*·\s*오버핏|정사이즈|슬림하게\s*나옴|(?:남매니저|남직원|여직원\s*\d+)\([^)]+\)\s*[A-Za-z0-9가-힣]+\s*착용)/g;

  function highlightClientRichFacts(escapedLine) {
    return String(escapedLine || '').replace(
      SEO_RICH_FACT_RE,
      m => `<strong style="color:#b91c1c;font-weight:700;">${m}</strong>`
    );
  }

  function buildClientSeoRichHtml(text) {
    const clean = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!clean) return '';
    const blocks = clean.split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
    const out = [];
    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const lines = blocks[bIdx].split('\n').map(l => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      if (lines.length === 1 && /^(?:■ |\[.+\]$)/.test(lines[0])) {
        const mt = bIdx === 0 ? '0' : '22px';
        out.push(
          `<p style="margin:${mt} 0 9px;font-size:16px;line-height:1.62;color:#9b1c24;font-weight:800;letter-spacing:-0.2px;">`
          + `<span style="color:#9b1c24;font-size:16px;"><strong>${escapeHtml(lines[0])}</strong></span>`
          + `</p>`
        );
        continue;
      }
      const rendered = lines.map((line, idx) => {
        const br = idx < lines.length - 1 ? '<br>' : '';
        if (/^Q\.\s*/.test(line)) {
          return `<span style="color:#111111;font-size:16px;"><strong>${escapeHtml(line)}</strong></span>${br}`;
        }
        if (/^A\.\s*/.test(line)) {
          const rest = escapeHtml(line.replace(/^A\.\s*/, ''));
          return `<span style="color:#9b1c24;font-size:16px;"><strong>A.</strong></span> <span style="color:#555555;font-size:16px;">${highlightClientRichFacts(rest)}</span>${br}`;
        }
        if (/^(?:•|-)\s*/.test(line)) {
          const colonMatch = line.match(/^((?:•|-)\s*[^:]{1,42}:)\s*(.+)$/);
          if (colonMatch) {
            return `<span style="color:#111111;font-size:16px;"><strong>${escapeHtml(colonMatch[1])}</strong></span> <span style="color:#555555;font-size:16px;">${highlightClientRichFacts(escapeHtml(colonMatch[2]))}</span>${br}`;
          }
          return `<span style="color:#111111;font-size:16px;"><strong>${escapeHtml(line)}</strong></span>${br}`;
        }
        if (idx === 0 && lines.length > 1 && /^(?:소재|색상|사이즈|제조 정보|세탁·관리)/.test(line)) {
          return `<span style="color:#111111;font-size:16px;"><strong>${escapeHtml(line)}</strong></span>${br}`;
        }
        return `<span style="color:#555555;font-size:16px;">${highlightClientRichFacts(escapeHtml(line))}</span>${br}`;
      }).join('');
      out.push(`<p style="margin:0 0 12px;font-size:16px;line-height:1.72;color:#555555;word-break:keep-all;">${rendered}</p>`);
    }
    return out.join('');
  }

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

  async function copyRichHtmlSafe(plainText, richHtml) {
    const cleanPlain = String(plainText || '').trim();
    const cleanHtml = String(richHtml || '').trim() || buildClientSeoRichHtml(cleanPlain);
    if (!cleanPlain) throw Error('복사할 내용이 없습니다.');
    if (navigator.clipboard?.write && typeof ClipboardItem === 'function' && cleanHtml) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([cleanHtml], { type: 'text/html' }),
            'text/plain': new Blob([cleanPlain], { type: 'text/plain' }),
          }),
        ]);
        return { rich: true };
      } catch {}
    }
    if (cleanHtml) {
      try {
        const host = document.createElement('div');
        host.setAttribute('contenteditable', 'true');
        host.style.position = 'fixed';
        host.style.left = '-9999px';
        host.style.top = '0';
        host.style.opacity = '0';
        host.style.pointerEvents = 'none';
        host.innerHTML = cleanHtml;
        document.body.appendChild(host);
        const range = document.createRange();
        range.selectNodeContents(host);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const ok = document.execCommand('copy');
        sel.removeAllRanges();
        host.remove();
        if (ok) return { rich: true };
      } catch {}
    }
    await copyTextSafe(cleanPlain);
    return { rich: false };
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
    if (okItems.length) {
      const done = okItems.filter(x => copiedStyles.has(x.style)).length;
      badgeEl.textContent = `복사 완료 ${done} / ${okItems.length}건`;
      return;
    }
    badgeEl.textContent = currentIsCustom ? '직접 수정 반영됨' : '업로드 자동 반영';
  }

  function updateLineCounter() {
    const topRaw = String(currentBox.value || '').replace(/\r\n?/g, '\n');
    const topLines = topRaw.split('\n').map(s => s.trim()).filter(Boolean);
    const topChars = topRaw.trim().length;
    topLineCountEl.textContent = `${topLines.length}줄 · ${topChars}자 (최대 4줄)`;
    topLineCountEl.dataset.over = topLines.length > 4 ? 'true' : 'false';

    if (bottomLineCountEl) {
      const botRaw = String(currentBottomBox.value || '').replace(/\r\n?/g, '\n');
      const botLines = botRaw.split('\n').map(s => s.trim()).filter(Boolean);
      const botChars = botRaw.trim().length;
      const totalChars = topChars + botChars;
      bottomLineCountEl.textContent = `${botLines.length}줄 · ${botChars}자 (상·하단 합계 ${totalChars}자)`;
      bottomLineCountEl.dataset.over = botChars > 2000 ? 'true' : 'false';
    }
  }

  // 상세이미지 미리보기(#detailPreview) 위·아래에 실제 업로드될 네이티브 SEO 텍스트 직접 편집 박스 표시 (PNG 미포함)
  const detailPreviewEl = document.getElementById('detailPreview');
  let topPreviewBox = null;
  let topPreviewText = null;
  let topPreviewStatus = null;
  let bottomPreviewBox = null;
  let bottomPreviewRich = null;
  let bottomPreviewText = null;
  let bottomPreviewEditToggle = null;
  let bottomPreviewEditing = false;
  let bottomPreviewStatus = null;
  let manualCopyBar = null;
  let manualCopyStatus = null;
  let manualOpenFolderBtn = null;

  function autoResizePreviewTextarea(el, minHeight, maxHeight) {
    if (!el) return;
    el.style.height = 'auto';
    const next = Math.max(minHeight, Math.min(maxHeight, el.scrollHeight + 4));
    el.style.height = `${next}px`;
  }

  function setPreviewSaveStatus(text, isError = false) {
    for (const el of [topPreviewStatus, bottomPreviewStatus]) {
      if (!el) continue;
      el.textContent = text;
      el.dataset.error = isError ? 'true' : 'false';
    }
  }

  function refreshDetailPreviewIframe() {
    const frame = detailPreviewEl?.querySelector('iframe');
    if (!frame || !frame.src) return;
    try {
      const u = new URL(frame.src, window.location.origin);
      u.searchParams.set('seoTs', String(Date.now()));
      frame.src = u.pathname + u.search;
    } catch {}
  }

  async function resetSeoTarget(target) {
    if (!lastLoadedStyle) {
      setPreviewSaveStatus('먼저 품번을 조회해 주세요', true);
      return;
    }
    clearTimeout(saveTimer);
    setPreviewSaveStatus('초기화 중…');
    try {
      const r = await fetch('/api/smartstore-seo-text', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          style: lastLoadedStyle,
          sourceUrl: lastLoadedSourceUrl,
          reset: true,
          target,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '초기화에 실패했습니다.');
      const label = target === 'top' ? '상단 2줄' : '최하단 상세';
      applyCurrentPayload(data, {
        customMsg: `↺ ${data.style} ${label} 문구를 기본 자동 생성으로 초기화했습니다.`,
      });
      setPreviewSaveStatus('↺ 기본값 복원됨');
      refreshDetailPreviewIframe();
    } catch (e) {
      setMsg(currentMsg, e.message || '초기화에 실패했습니다.', true);
      setPreviewSaveStatus('초기화 실패', true);
    }
  }

  if (detailPreviewEl && detailPreviewEl.parentNode) {
    topPreviewBox = document.createElement('div');
    topPreviewBox.id = 'detailSeoTopPreview';
    topPreviewBox.className = 'detail-seo-preview';
    topPreviewBox.dataset.channelOnly = 'smartstore';
    topPreviewBox.hidden = true;
    topPreviewBox.innerHTML = `
      <div class="detail-seo-preview-head">
        <span class="detail-seo-preview-badge">📝 최상단 SEO 문구 직접 수정 (미리보기·업로드 연동)</span>
        <div class="detail-seo-preview-actions">
          <span class="detail-seo-preview-note" data-seo-status>필요 시 펼쳐 수정</span>
          <button type="button" class="detail-seo-preview-btn is-subtle" data-seo-collapse="top">✏️ 수정 열기 ▾</button>
          <button type="button" class="detail-seo-preview-btn" data-seo-save hidden>저장</button>
          <button type="button" class="detail-seo-preview-btn is-subtle" data-seo-reset="top" hidden>초기화</button>
        </div>
      </div>
      <textarea class="detail-seo-preview-body" rows="2" hidden spellcheck="false" aria-label="최상단 네이버 SEO 상단 2줄 직접 수정" placeholder="클릭해서 최상단 SEO 텍스트를 바로 수정할 수 있습니다."></textarea>
    `;
    topPreviewText = topPreviewBox.querySelector('.detail-seo-preview-body');
    topPreviewStatus = topPreviewBox.querySelector('[data-seo-status]');
    const topCollapseBtn = topPreviewBox.querySelector('[data-seo-collapse="top"]');
    const topSaveBtn = topPreviewBox.querySelector('[data-seo-save]');
    const topResetBtn = topPreviewBox.querySelector('[data-seo-reset="top"]');
    topCollapseBtn?.addEventListener('click', () => {
      const opening = topPreviewText.hidden;
      topPreviewText.hidden = !opening;
      if (topSaveBtn) topSaveBtn.hidden = !opening;
      if (topResetBtn) topResetBtn.hidden = !opening;
      topCollapseBtn.textContent = opening ? '접기 ▴' : '✏️ 수정 열기 ▾';
      if (opening) {
        autoResizePreviewTextarea(topPreviewText, 56, 140);
        topPreviewText.focus();
      }
    });

    bottomPreviewBox = document.createElement('div');
    bottomPreviewBox.id = 'detailSeoBottomPreview';
    bottomPreviewBox.className = 'detail-seo-preview is-bottom';
    bottomPreviewBox.dataset.channelOnly = 'smartstore';
    bottomPreviewBox.hidden = true;
    bottomPreviewBox.innerHTML = `
      <div class="detail-seo-preview-head">
        <span class="detail-seo-preview-badge">📝 최하단 AEO Q&amp;A 직접 수정 (미리보기·업로드 연동)</span>
        <div class="detail-seo-preview-actions">
          <span class="detail-seo-preview-note" data-seo-status>필요 시 펼쳐 수정</span>
          <button type="button" class="detail-seo-preview-btn is-subtle" data-seo-collapse="bottom">✏️ 수정 열기 ▾</button>
          <button type="button" class="detail-seo-preview-btn is-subtle" data-seo-toggle-edit hidden>✏️ 직접 수정</button>
          <button type="button" class="detail-seo-preview-btn" data-seo-save hidden>저장</button>
          <button type="button" class="detail-seo-preview-btn is-subtle" data-seo-reset="bottom" hidden>초기화</button>
        </div>
      </div>
      <div class="detail-seo-rich-view" data-seo-rich-view hidden title="더블클릭하면 텍스트를 직접 수정할 수 있습니다."></div>
      <textarea class="detail-seo-preview-body" rows="12" spellcheck="false" hidden aria-label="최하단 네이버 상세 SEO 텍스트 직접 수정" placeholder="클릭해서 최하단 상세 SEO 텍스트를 바로 수정할 수 있습니다."></textarea>
    `;
    bottomPreviewRich = bottomPreviewBox.querySelector('[data-seo-rich-view]');
    bottomPreviewText = bottomPreviewBox.querySelector('.detail-seo-preview-body');
    bottomPreviewEditToggle = bottomPreviewBox.querySelector('[data-seo-toggle-edit]');
    bottomPreviewStatus = bottomPreviewBox.querySelector('[data-seo-status]');
    const bottomCollapseBtn = bottomPreviewBox.querySelector('[data-seo-collapse="bottom"]');
    const bottomSaveBtn = bottomPreviewBox.querySelector('[data-seo-save]');
    const bottomResetBtn = bottomPreviewBox.querySelector('[data-seo-reset="bottom"]');
    let bottomPanelExpanded = false;
    bottomCollapseBtn?.addEventListener('click', () => {
      bottomPanelExpanded = !bottomPanelExpanded;
      bottomCollapseBtn.textContent = bottomPanelExpanded ? '접기 ▴' : '✏️ 수정 열기 ▾';
      if (bottomPreviewEditToggle) bottomPreviewEditToggle.hidden = !bottomPanelExpanded;
      if (bottomSaveBtn) bottomSaveBtn.hidden = !bottomPanelExpanded;
      if (bottomResetBtn) bottomResetBtn.hidden = !bottomPanelExpanded;
      if (!bottomPanelExpanded) {
        if (bottomPreviewRich) bottomPreviewRich.hidden = true;
        if (bottomPreviewText) bottomPreviewText.hidden = true;
      } else {
        setBottomEditMode(true);
      }
    });

    function setBottomEditMode(editing) {
      bottomPreviewEditing = Boolean(editing);
      if (!bottomPanelExpanded) {
        if (bottomPreviewRich) bottomPreviewRich.hidden = true;
        if (bottomPreviewText) bottomPreviewText.hidden = true;
        return;
      }
      if (bottomPreviewRich) bottomPreviewRich.hidden = bottomPreviewEditing;
      if (bottomPreviewText) bottomPreviewText.hidden = !bottomPreviewEditing;
      if (bottomPreviewEditToggle) {
        bottomPreviewEditToggle.textContent = bottomPreviewEditing ? '👁 서식 미리보기' : '✏️ 직접 수정';
      }
      if (bottomPreviewEditing && bottomPreviewText) {
        autoResizePreviewTextarea(bottomPreviewText, 200, 420);
        bottomPreviewText.focus();
      } else if (bottomPreviewRich && bottomPreviewText) {
        bottomPreviewRich.innerHTML = buildClientSeoRichHtml(bottomPreviewText.value);
      }
    }

    bottomPreviewEditToggle?.addEventListener('click', () => {
      setBottomEditMode(!bottomPreviewEditing);
    });
    bottomPreviewRich?.addEventListener('dblclick', () => {
      setBottomEditMode(true);
    });

    topPreviewText.addEventListener('input', () => {
      autoResizePreviewTextarea(topPreviewText, 56, 140);
      currentBox.value = topPreviewText.value;
      setPreviewSaveStatus('수정 중… 잠시 후 자동 저장');
      scheduleAutoSave();
    });
    bottomPreviewText.addEventListener('input', () => {
      autoResizePreviewTextarea(bottomPreviewText, 200, 420);
      currentBottomBox.value = bottomPreviewText.value;
      currentBottomRichHtml = buildClientSeoRichHtml(bottomPreviewText.value);
      if (bottomPreviewRich) bottomPreviewRich.innerHTML = currentBottomRichHtml;
      setPreviewSaveStatus('수정 중… 잠시 후 자동 저장');
      scheduleAutoSave();
    });

    for (const btn of [topPreviewBox.querySelector('[data-seo-save]'), bottomPreviewBox.querySelector('[data-seo-save]')]) {
      btn?.addEventListener('click', () => { void saveCurrentSeoText({ silent: false }); });
    }
    topPreviewBox.querySelector('[data-seo-reset="top"]')?.addEventListener('click', () => { void resetSeoTarget('top'); });
    bottomPreviewBox.querySelector('[data-seo-reset="bottom"]')?.addEventListener('click', () => { void resetSeoTarget('bottom'); });

    detailPreviewEl.before(topPreviewBox);
    detailPreviewEl.after(bottomPreviewBox);

    manualCopyBar = document.createElement('div');
    manualCopyBar.id = 'detailManualCopyBar';
    manualCopyBar.className = 'detail-manual-copy-bar';
    manualCopyBar.dataset.channelOnly = 'smartstore';
    manualCopyBar.hidden = true;
    manualCopyBar.innerHTML = `
      <div class="detail-manual-copy-head">
        <strong>📋 수동 복붙 바로가기 (2단 통합 · 서식 포함)</strong>
        <span class="detail-manual-copy-status" data-manual-status>분할 PNG를 편집기에 드래그한 뒤 상단·하단 버튼 1번씩 눌러 Ctrl+V 하세요.</span>
      </div>
      <div class="detail-manual-copy-actions">
        <button type="button" class="secondary" data-manual-copy="top">① 상단 SEO 복사</button>
        <button type="button" class="secondary" data-manual-copy="bottom">② 하단 스펙·Q&amp;A 서식 복사</button>
        <button type="button" class="secondary" data-manual-copy="banner">🔗 배너 링크 복사</button>
        <button type="button" class="secondary" data-manual-open-folder>📂 저장 폴더 열기</button>
      </div>
    `;
    manualCopyStatus = manualCopyBar.querySelector('[data-manual-status]');
    manualOpenFolderBtn = manualCopyBar.querySelector('[data-manual-open-folder]');
    bottomPreviewBox.after(manualCopyBar);

    manualCopyBar.addEventListener('click', async e => {
      const openBtn = e.target.closest('[data-manual-open-folder]');
      if (openBtn) {
        try {
          const r = await fetch('/api/smartstore-open-package-folder', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ channel: 'smartstore' }),
          });
          const data = await r.json();
          if (!r.ok) throw Error(data.error || '저장 폴더를 열지 못했습니다.');
          if (manualCopyStatus) manualCopyStatus.textContent = `📂 폴더 열기 완료 · ${data.dir}`;
        } catch (err) {
          if (manualCopyStatus) manualCopyStatus.textContent = err.message;
        }
        return;
      }
      const btn = e.target.closest('[data-manual-copy]');
      if (!btn) return;
      const kind = btn.dataset.manualCopy;
      const bottomVal = (bottomPreviewText?.value || currentBottomBox.value || '').trim();
      const map = {
        top: { text: (topPreviewText?.value || currentBox.value || '').trim(), rich: false, label: '① 상단 SEO 텍스트 (편집기 맨 위에 Ctrl+V)' },
        bottom: { text: bottomVal, rich: true, html: buildClientSeoRichHtml(bottomVal) || currentBottomRichHtml, label: '② 하단 포인트·스펙·Q&A (버건디·블랙 강조 서식 포함 · 맨 아래 Ctrl+V)' },
        banner: { text: String(currentBannerUrl || '').trim(), rich: false, label: '🔗 스토어 배너 링크 (배너 이미지 클릭 → 링크에 Ctrl+V)' },
      };
      const picked = map[kind];
      if (!picked?.text) {
        if (manualCopyStatus) manualCopyStatus.textContent = '복사할 내용이 아직 없습니다. 품번을 먼저 조회해 주세요.';
        return;
      }
      try {
        if (picked.rich) {
          const res = await copyRichHtmlSafe(picked.text, picked.html);
          if (manualCopyStatus) {
            manualCopyStatus.textContent = res.rich
              ? `✓ 서식 복사 완료 · ${picked.label}`
              : `✓ 텍스트 복사 완료 · ${picked.label}`;
          }
        } else {
          await copyTextSafe(picked.text);
          if (manualCopyStatus) manualCopyStatus.textContent = `✓ 복사 완료 · ${picked.label}`;
        }
      } catch (err) {
        if (manualCopyStatus) manualCopyStatus.textContent = err.message || '복사에 실패했습니다.';
      }
    });
  }

  function updateDetailSeoPreview(topText, bottomText, bottomRichHtml = '') {
    const rawTop = String(topText || '');
    const rawBottom = String(bottomText || '');
    const hasTop = Boolean(rawTop.trim());
    const hasBottom = Boolean(rawBottom.trim());
    if (topPreviewBox && topPreviewText) {
      if (document.activeElement !== topPreviewText) topPreviewText.value = rawTop.trim();
      topPreviewBox.hidden = !hasTop && document.activeElement !== topPreviewText;
      if (!topPreviewBox.hidden) autoResizePreviewTextarea(topPreviewText, 56, 140);
    }
    if (bottomPreviewBox && bottomPreviewText) {
      if (document.activeElement !== bottomPreviewText) bottomPreviewText.value = rawBottom.trim();
      const resolvedRich = String(bottomRichHtml || '').trim() || buildClientSeoRichHtml(rawBottom.trim());
      currentBottomRichHtml = resolvedRich;
      if (bottomPreviewRich) bottomPreviewRich.innerHTML = resolvedRich;
      bottomPreviewBox.hidden = !hasBottom && document.activeElement !== bottomPreviewText;
      if (!bottomPreviewBox.hidden && bottomPreviewEditing) {
        autoResizePreviewTextarea(bottomPreviewText, 200, 420);
      }
    }
    if (manualCopyBar) {
      manualCopyBar.hidden = !(hasTop || hasBottom);
    }
  }

  currentBox.addEventListener('input', () => {
    updateDetailSeoPreview(currentBox.value, currentBottomBox.value);
  });
  currentBottomBox.addEventListener('input', () => {
    updateDetailSeoPreview(currentBox.value, currentBottomBox.value);
  });

  function applyCurrentPayload(data, { quiet = false, customMsg = '' } = {}) {
    currentBox.value = data.text || '';
    currentBottomBox.value = data.bottomText || '';
    currentBottomRichHtml = data.bottomRichHtml || buildClientSeoRichHtml(data.bottomText || '');
    if (data.bannerUrl) currentBannerUrl = data.bannerUrl;
    currentKeywords = Array.isArray(data.keywords) ? data.keywords : [];
    lastLoadedStyle = data.style || '';
    lastLoadedSourceUrl = data.sourceUrl || '';
    currentIsCustom = Boolean(data.isCustomTop || data.isCustomBottom);
    dirtyCurrent = false;
    customStateEl.hidden = !currentIsCustom;
    if (data.isCustomTop && data.isCustomBottom) customStateEl.textContent = '상단·하단 직접 저장됨';
    else if (data.isCustomTop) customStateEl.textContent = '상단 2줄 직접 저장됨';
    else if (data.isCustomBottom) customStateEl.textContent = '최하단 상세 직접 저장됨';
    updateLineCounter();
    updateBadge();
    updateDetailSeoPreview(currentBox.value, currentBottomBox.value, currentBottomRichHtml);

    if (currentKeywords.length) {
      currentKwEl.innerHTML = `<span class="seo-kw-label">추천 키워드 ${currentKeywords.length}개 (클릭 시 복사 · Shift+클릭 시 상단 2줄 추가):</span>${formatKeywordChips(currentKeywords)}`;
      currentKwEl.hidden = false;
    } else {
      currentKwEl.hidden = true;
    }

    if (customMsg) {
      setMsg(currentMsg, customMsg);
    } else if (!quiet) {
      const ex = data.existingTags?.length ? ` (기존 태그 ${data.existingTags.length}개 제외)` : '';
      const modeTag = currentIsCustom ? ' [저장 문구 적용 중]' : '';
      const totalChars = (currentBox.value.trim().length + currentBottomBox.value.trim().length);
      setMsg(currentMsg, `${data.style} 준비 완료 · 상·하단 총 ${totalChars}자 + 추천 키워드 ${currentKeywords.length}개${ex}${modeTag}`);
    }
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
                ${isDone ? '✓ 상단 복사됨' : '📋 상단 2줄 복사'}
              </button>
              ${item.bottomText ? `<button type="button" class="secondary seo-bottom-copy-btn" data-copy-bottom-idx="${idx}">📋 최하단 상세 복사</button>` : ''}
              ${kws.length ? `<button type="button" class="secondary seo-kw-copy-btn" data-copy-kw-idx="${idx}">🏷️ 키워드 ${kws.length}개</button>` : ''}
            </div>
          </div>
          <textarea class="seo-text-card-box" rows="2" data-edit-idx="${idx}">${escapeHtml(item.text)}</textarea>
          ${item.bottomText ? `<textarea class="seo-bottom-textarea" rows="6" data-edit-bottom-idx="${idx}">${escapeHtml(item.bottomText)}</textarea>` : ''}
          ${kws.length ? `<div class="seo-kw-row"><span class="seo-kw-label">핵심 키워드 ${kws.length}개:</span>${formatKeywordChips(kws)}</div>` : ''}
        </div>`;
    }).join('');
  }

  async function refreshCurrent(quiet = false) {
    try {
      const r = await fetch('/api/smartstore-seo-text');
      if (!r.ok) return;
      const data = await r.json();
      if (!data.style) {
        currentKeywords = [];
        currentKwEl.hidden = true;
        currentIsCustom = false;
        customStateEl.hidden = true;
        updateLineCounter();
        updateBadge();
        updateDetailSeoPreview('', '');
        if (!quiet) setMsg(currentMsg, '현재 조회된 상품이 없습니다. 위에서 품번을 먼저 조회해 주세요.');
        return;
      }
      applyCurrentPayload(data, { quiet });
    } catch {
      if (!quiet) setMsg(currentMsg, '현재 품번 텍스트를 불러오지 못했습니다.', true);
    }
  }

  async function readKeywordsFromInputOrClipboard() {
    const typed = kwPasteInput.value.trim();
    if (typed) return typed;
    if (navigator.clipboard?.readText) {
      try {
        const clip = (await navigator.clipboard.readText()).trim();
        if (clip) {
          kwPasteInput.value = clip;
          return clip;
        }
      } catch {}
    }
    throw Error('키워드를 입력칸에 붙여넣거나(Ctrl+V) 먼저 복사해 주세요.');
  }

  async function saveCurrentSeoText({ silent = false } = {}) {
    if (!lastLoadedStyle) {
      if (!silent) setMsg(currentMsg, '먼저 위에서 품번을 조회해 주세요.', true);
      return;
    }
    clearTimeout(saveTimer);
    saveCurBtn.disabled = true;
    try {
      const r = await fetch('/api/smartstore-seo-text', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          style: lastLoadedStyle,
          sourceUrl: lastLoadedSourceUrl,
          topText: currentBox.value,
          bottomText: currentBottomBox.value,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '문구 저장에 실패했습니다.');
      applyCurrentPayload(data, {
        customMsg: `✓ ${data.style} 상단 2줄·최하단 상세 저장 완료 (상세페이지 업로드 시 자동 반영됩니다)`,
      });
      setPreviewSaveStatus('✓ 저장 완료 (미리보기·업로드 반영)');
      refreshDetailPreviewIframe();
    } catch (e) {
      setMsg(currentMsg, e.message || '문구 저장 중 오류가 발생했습니다.', true);
      setPreviewSaveStatus('저장 실패', true);
    } finally {
      saveCurBtn.disabled = false;
    }
  }

  async function applyPastedKeywords(target, explicitKeywords = null) {
    if (!lastLoadedStyle) {
      await refreshCurrent(true);
      if (!lastLoadedStyle) {
        setMsg(currentMsg, '먼저 위에서 품번을 조회해 주세요.', true);
        return;
      }
    }
    clearTimeout(saveTimer);
    const btn = target === 'top' ? applyKwTopBtn : applyKwBottomBtn;
    btn.disabled = true;
    try {
      const rawKeywords = explicitKeywords !== null ? explicitKeywords : await readKeywordsFromInputOrClipboard();
      const r = await fetch('/api/smartstore-seo-text', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          style: lastLoadedStyle,
          sourceUrl: lastLoadedSourceUrl,
          appendKeywords: rawKeywords,
          target,
          mode: 'append',
          topText: currentBox.value,
          bottomText: currentBottomBox.value,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '키워드 반영에 실패했습니다.');
      if (explicitKeywords === null) kwPasteInput.value = '';
      const targetLabel = target === 'top' ? '상단 2줄' : '최하단 SEO';
      const addedInfo = data.added?.length
        ? `추가된 키워드(${data.added.length}개): ${data.added.join(', ')}`
        : '이미 포함된 키워드이거나 중복 어근만 있어 기존 문구를 유지했습니다.';
      applyCurrentPayload(data, {
        customMsg: `✓ ${data.style} ${targetLabel} 반영·저장 완료 · ${addedInfo}`,
      });
    } catch (e) {
      setMsg(currentMsg, e.message || '키워드 반영에 실패했습니다.', true);
    } finally {
      btn.disabled = false;
    }
  }

  async function resetCurrentSeoText() {
    if (!lastLoadedStyle) {
      setMsg(currentMsg, '초기화할 조회 품번이 없습니다.', true);
      return;
    }
    clearTimeout(saveTimer);
    resetCurBtn.disabled = true;
    try {
      const r = await fetch('/api/smartstore-seo-text', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          style: lastLoadedStyle,
          sourceUrl: lastLoadedSourceUrl,
          reset: true,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '초기화에 실패했습니다.');
      applyCurrentPayload(data, {
        customMsg: `↺ ${data.style} 기본 자동 생성 문구로 초기화했습니다.`,
      });
    } catch (e) {
      setMsg(currentMsg, e.message || '초기화에 실패했습니다.', true);
    } finally {
      resetCurBtn.disabled = false;
    }
  }

  function scheduleAutoSave() {
    dirtyCurrent = true;
    updateLineCounter();
    if (!lastLoadedStyle) return;
    setMsg(currentMsg, '수정 중… 잠시 후 자동 저장됩니다 (또는 [💾 업로드 문구 저장] 클릭)');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (dirtyCurrent) void saveCurrentSeoText({ silent: true });
    }, 1000);
  }

  currentBox.addEventListener('input', scheduleAutoSave);
  currentBottomBox.addEventListener('input', scheduleAutoSave);

  refreshCurBtn.onclick = () => { void refreshCurrent(false); };
  saveCurBtn.onclick = () => { void saveCurrentSeoText({ silent: false }); };
  resetCurBtn.onclick = () => { void resetCurrentSeoText(); };
  applyKwTopBtn.onclick = () => { void applyPastedKeywords('top'); };
  applyKwBottomBtn.onclick = () => { void applyPastedKeywords('bottom'); };
  kwPasteInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void applyPastedKeywords('top');
    }
  });

  copyCurBtn.onclick = async () => {
    try {
      await copyTextSafe(currentBox.value);
      setMsg(currentMsg, `✓ ${lastLoadedStyle || '현재 품번'} 상단 2줄 텍스트를 복사했습니다.`);
    } catch (e) {
      setMsg(currentMsg, e.message, true);
    }
  };

  copyCurBottomBtn.onclick = async () => {
    try {
      const res = await copyRichHtmlSafe(currentBottomBox.value, buildClientSeoRichHtml(currentBottomBox.value));
      setMsg(currentMsg, `✓ ${lastLoadedStyle || '현재 품번'} 최하단 상세 SEO를 ${res.rich ? '버건디·블랙 강조 서식 포함으로 ' : ''}복사했습니다.`);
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
    if (e.shiftKey) {
      await applyPastedKeywords('top', chip.dataset.singleKw);
      return;
    }
    try {
      await copyTextSafe(chip.dataset.singleKw);
      setMsg(currentMsg, `✓ 키워드 "${chip.dataset.singleKw}" 복사 완료 (Shift+클릭 시 상단 2줄에 바로 추가)`);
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
        const res = await copyRichHtmlSafe(content, buildClientSeoRichHtml(content));
        setMsg(batchMsg, `✓ ${item.style} 최하단 상세 SEO ${res.rich ? '서식 ' : ''}복사 완료 · 상세 맨 아래에 Ctrl+V로 붙여넣으세요.`);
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
    if (!style) {
      lastLoadedStyle = '';
      updateDetailSeoPreview('', '');
      return;
    }
    if (style !== lastLoadedStyle && !dirtyCurrent) {
      void refreshCurrent(true);
    }
  });

  document.addEventListener('smartstore-size-guide-updated', () => {
    if (!dirtyCurrent) void refreshCurrent(true);
  });

  window.addEventListener('storage', e => {
    if (e.key === SYNC_STORAGE_KEY && !dirtyCurrent) {
      void refreshCurrent(true);
    }
  });

  window.addEventListener('focus', () => {
    if (!dirtyCurrent && lastLoadedStyle) {
      void refreshCurrent(true);
    }
  });

  restoreState();
  renderBatch();
  void refreshCurrent(true);
})();
