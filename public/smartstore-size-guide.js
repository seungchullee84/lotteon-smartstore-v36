(() => {
  'use strict';

  const FIT_LABELS = { slim: '슬림하게 나옴', regular: '정사이즈', loose: '여유 · 오버핏' };
  let currentStyle = '';
  let currentSourceUrl = '';
  let defaultMannequinNote = '';
  let currentGuide = null;
  let currentPresets = [];
  let loading = false;

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function mountPanel() {
    if (document.getElementById('sizeGuidePanel')) return document.getElementById('sizeGuidePanel');
    const anchor = document.getElementById('templateHeadlineEditor');
    if (!anchor || !anchor.parentNode) return null;

    const details = document.createElement('details');
    details.id = 'sizeGuidePanel';
    details.className = 'size-guide-panel';
    details.setAttribute('data-channel-only', 'smartstore');
    details.innerHTML = `
      <summary class="size-guide-summary">
        <span class="size-guide-title">📏 동탄 매장 체형별 사이즈 가이드</span>
        <span class="size-guide-meta">
          <span id="sizeGuideBadge" class="size-guide-badge">불러오는 중</span>
          <label class="size-guide-toggle" title="상세페이지에 사이즈 추천 가이드 표시 여부">
            <input type="checkbox" id="sizeGuideEnabledToggle">
            <span>표시</span>
          </label>
          <span class="size-guide-edit-pill" aria-hidden="true">✏️ 수정 ▾</span>
        </span>
      </summary>
      <div class="size-guide-body">
        <div class="size-guide-row">
          <span class="size-guide-label">착용 핏 체감</span>
          <div id="sizeGuideFitGroup" class="size-guide-fit-group" role="group" aria-label="착용 핏 체감 선택">
            <button type="button" class="secondary size-guide-fit-btn" data-fit="slim">슬림하게 나옴</button>
            <button type="button" class="secondary size-guide-fit-btn" data-fit="regular">정사이즈</button>
            <button type="button" class="secondary size-guide-fit-btn" data-fit="loose">여유 · 오버핏</button>
          </div>
        </div>
        <div class="size-guide-two-col">
          <div class="size-guide-row">
            <label class="size-guide-label" for="sizeGuideMannequinInput">매장 마네킹 착용 기준 <small>(비우면 숨김)</small></label>
            <input type="text" id="sizeGuideMannequinInput" maxlength="80" placeholder="예: 남성 상의 · L 사이즈 착용">
          </div>
          <div class="size-guide-row">
            <label class="size-guide-label" for="sizeGuideUsualHeaderInput">중간 열 제목</label>
            <input type="text" id="sizeGuideUsualHeaderInput" maxlength="24" placeholder="평소 호수 또는 평소 허리">
          </div>
        </div>
        <div class="size-guide-row">
          <div class="size-guide-row-head">
            <span class="size-guide-label">사이즈별 추천 표 <small>(모든 칸 직접 수정 · 행 추가/삭제 가능)</small></span>
            <button type="button" id="sizeGuideAddRowBtn" class="secondary size-guide-mini-btn">+ 행 추가</button>
          </div>
          <div id="sizeGuideRows" class="size-guide-rows"></div>
        </div>
        <div class="size-guide-row">
          <label class="size-guide-label" for="sizeGuideTipInput">동탄 매장 매니저 한마디 <small>(비우면 숨김)</small></label>
          <div id="sizeGuideTipChips" class="size-guide-tip-chips"></div>
          <textarea id="sizeGuideTipInput" rows="2" maxlength="220" placeholder="매장 응대 팁을 직접 입력하거나 위 추천 문구를 눌러 주세요."></textarea>
        </div>
        <div class="size-guide-actions">
          <button type="button" id="sizeGuideSaveBtn">💾 저장 · 미리보기 반영</button>
          <button type="button" id="sizeGuideResetBtn" class="secondary">기본값 초기화</button>
          <span id="sizeGuideStatus" class="note" role="status" aria-live="polite"></span>
        </div>
      </div>
    `;
    anchor.insertAdjacentElement('afterend', details);

    const toggleWrap = details.querySelector('.size-guide-toggle');
    toggleWrap.addEventListener('click', (e) => e.stopPropagation());
    details.querySelector('#sizeGuideEnabledToggle').addEventListener('change', () => {
      saveGuide({ enabledOnly: true });
    });

    details.querySelectorAll('.size-guide-fit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!currentGuide) return;
        const nextFit = btn.dataset.fit;
        currentGuide.fitFeel = nextFit;
        syncFitButtons();
        const presetId = nextFit === 'slim'
          ? 'slim-fit'
          : nextFit === 'loose'
            ? 'loose-fit'
            : currentGuide.kind === 'bottom'
              ? 'pants-thigh'
              : currentGuide.kind === 'outer'
                ? 'regular-outer'
                : 'regular-top';
        const matched = currentPresets.find((p) => p.id === presetId);
        const tipInput = details.querySelector('#sizeGuideTipInput');
        if (matched && tipInput) {
          tipInput.value = matched.text;
          currentGuide.managerTip = matched.text;
        }
      });
    });

    details.querySelector('#sizeGuideAddRowBtn').addEventListener('click', () => {
      if (!currentGuide) return;
      currentGuide.rows = [...collectRows(), { size: '', usual: '', body: '' }];
      renderRows();
      const last = details.querySelector('#sizeGuideRows .size-guide-table-row:last-child .sg-in-size');
      if (last) last.focus();
    });

    details.querySelector('#sizeGuideSaveBtn').addEventListener('click', () => saveGuide({}));
    details.querySelector('#sizeGuideResetBtn').addEventListener('click', () => saveGuide({ reset: true }));
    details.addEventListener('toggle', () => {
      const pill = details.querySelector('.size-guide-edit-pill');
      if (pill) pill.textContent = details.open ? '✏️ 닫기 ▴' : '✏️ 수정 ▾';
      if (details.open) loadGuide(false);
    });
    return details;
  }

  function syncFitButtons() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel || !currentGuide) return;
    panel.querySelectorAll('.size-guide-fit-btn').forEach((btn) => {
      const active = btn.dataset.fit === currentGuide.fitFeel;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function renderRows() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return;
    const rowsWrap = panel.querySelector('#sizeGuideRows');
    if (!currentGuide || !currentGuide.rows?.length) {
      rowsWrap.innerHTML = '<p class="note">행이 없습니다. 우측 <b>+ 행 추가</b>로 직접 입력하거나 의류 상품을 수집해 주세요.</p>';
      return;
    }
    const usualLabel = panel.querySelector('#sizeGuideUsualHeaderInput')?.value?.trim() || currentGuide.usualHeader || '평소 호수';
    rowsWrap.innerHTML = `
      <div class="size-guide-table-head">
        <span>사이즈</span><span>${esc(usualLabel)}</span><span>추천 체형 참고</span><span></span>
      </div>
      ${currentGuide.rows.map((r, i) => `
        <div class="size-guide-table-row" data-row-idx="${i}">
          <input type="text" class="sg-in-size" value="${esc(r.size)}" maxlength="24" placeholder="L" aria-label="사이즈">
          <input type="text" class="sg-in-usual" value="${esc(r.usual)}" maxlength="40" placeholder="100~105" aria-label="${esc(usualLabel)}">
          <input type="text" class="sg-in-body" value="${esc(r.body)}" maxlength="60" placeholder="175~183cm · 74~84kg" aria-label="추천 체형 참고">
          <button type="button" class="secondary sg-del-row" title="이 행 삭제" aria-label="행 삭제">×</button>
        </div>
      `).join('')}
    `;
    rowsWrap.querySelectorAll('.sg-del-row').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.closest('.size-guide-table-row')?.dataset.rowIdx);
        const rows = collectRows();
        if (Number.isInteger(idx) && idx >= 0 && idx < rows.length) {
          rows.splice(idx, 1);
          currentGuide.rows = rows;
          renderRows();
        }
      });
    });
  }

  function renderPanel() {
    const panel = mountPanel();
    if (!panel) return;
    const badge = panel.querySelector('#sizeGuideBadge');
    const toggle = panel.querySelector('#sizeGuideEnabledToggle');
    const chipsWrap = panel.querySelector('#sizeGuideTipChips');
    const tipInput = panel.querySelector('#sizeGuideTipInput');
    const mannequinInput = panel.querySelector('#sizeGuideMannequinInput');
    const usualHeaderInput = panel.querySelector('#sizeGuideUsualHeaderInput');

    if (!currentGuide) {
      badge.textContent = '상품 수집 대기';
      badge.className = 'size-guide-badge';
      toggle.checked = false;
      toggle.disabled = true;
      mannequinInput.value = '';
      usualHeaderInput.value = '';
      tipInput.value = '';
      renderRows();
      return;
    }

    toggle.disabled = false;
    toggle.checked = currentGuide.enabled === true;
    const fitText = FIT_LABELS[currentGuide.fitFeel] || '정사이즈';
    if (!currentGuide.eligible && !currentGuide.enabled) {
      badge.textContent = '자동 숨김 (잡화·단일)';
      badge.className = 'size-guide-badge is-off';
    } else if (currentGuide.enabled) {
      badge.textContent = `ON · ${fitText} · ${currentGuide.rows.length}개${currentGuide.customized ? ' (수정됨)' : ''}`;
      badge.className = 'size-guide-badge is-on';
    } else {
      badge.textContent = 'OFF · 숨김';
      badge.className = 'size-guide-badge is-off';
    }

    syncFitButtons();
    mannequinInput.value = typeof currentGuide.mannequinNote === 'string' ? currentGuide.mannequinNote : (defaultMannequinNote || '');
    usualHeaderInput.value = currentGuide.usualHeader || '평소 호수';
    renderRows();

    chipsWrap.innerHTML = currentPresets.map((p) =>
      `<button type="button" class="secondary size-guide-chip" data-preset-id="${esc(p.id)}">${esc(p.label)}</button>`
    ).join('');
    chipsWrap.querySelectorAll('.size-guide-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = currentPresets.find((p) => p.id === btn.dataset.presetId);
        if (found) tipInput.value = found.text;
      });
    });

    tipInput.value = currentGuide.managerTip || '';
  }

  function collectRows() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return currentGuide?.rows || [];
    return Array.from(panel.querySelectorAll('.size-guide-table-row')).map((el) => ({
      size: el.querySelector('.sg-in-size')?.value?.trim() || '',
      usual: el.querySelector('.sg-in-usual')?.value?.trim() || '',
      body: el.querySelector('.sg-in-body')?.value?.trim() || '',
    }));
  }

  function reloadDetailPreviewIframe() {
    const iframe = document.querySelector('#detailPreview iframe');
    if (!iframe || !iframe.src) return;
    try {
      const u = new URL(iframe.src, location.origin);
      u.searchParams.set('_sg', String(Date.now()));
      iframe.src = u.pathname + u.search;
    } catch {}
  }

  async function saveGuide({ reset = false, enabledOnly = false } = {}) {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel || !currentStyle || !currentGuide) return;
    const statusEl = panel.querySelector('#sizeGuideStatus');
    const toggle = panel.querySelector('#sizeGuideEnabledToggle');
    const tipInput = panel.querySelector('#sizeGuideTipInput');
    const mannequinInput = panel.querySelector('#sizeGuideMannequinInput');
    const usualHeaderInput = panel.querySelector('#sizeGuideUsualHeaderInput');
    statusEl.textContent = reset ? '초기화 중...' : '저장 중...';
    try {
      const cleanedRows = (enabledOnly ? currentGuide.rows : collectRows()).filter((r) => r.size);
      const body = reset
        ? { style: currentStyle, sourceUrl: currentSourceUrl, reset: true }
        : {
            style: currentStyle,
            sourceUrl: currentSourceUrl,
            enabled: toggle.checked === true,
            fitFeel: currentGuide.fitFeel || 'regular',
            usualHeader: enabledOnly ? currentGuide.usualHeader : (usualHeaderInput.value || '').trim(),
            mannequinNote: enabledOnly ? currentGuide.mannequinNote : (mannequinInput.value || '').trim(),
            rows: cleanedRows,
            managerTip: enabledOnly ? currentGuide.managerTip : (tipInput.value || '').trim(),
          };
      const res = await fetch('/api/smartstore-size-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '저장하지 못했습니다.');
      currentGuide = data.guide;
      renderPanel();
      reloadDetailPreviewIframe();
      statusEl.textContent = reset ? '기본값으로 초기화했습니다.' : (currentGuide.enabled ? '저장 완료 · 미리보기 반영됨' : '숨김 저장 · 미리보기 반영됨');
    } catch (err) {
      statusEl.textContent = err.message || '저장 오류';
    }
  }

  async function loadGuide(force = false) {
    if (loading) return;
    loading = true;
    try {
      const res = await fetch('/api/smartstore-size-guide');
      if (!res.ok) return;
      const data = await res.json();
      currentPresets = Array.isArray(data.presets) ? data.presets : currentPresets;
      if (!data.hasProduct) {
        currentStyle = '';
        currentSourceUrl = '';
        defaultMannequinNote = '';
        currentGuide = null;
        renderPanel();
      } else if (force || data.style !== currentStyle || data.sourceUrl !== currentSourceUrl || !currentGuide) {
        currentStyle = data.style || '';
        currentSourceUrl = data.sourceUrl || '';
        defaultMannequinNote = data.defaultMannequinNote || '';
        currentGuide = data.guide || null;
        renderPanel();
      }
    } catch {
    } finally {
      loading = false;
    }
  }

  function init() {
    mountPanel();
    loadGuide(true);

    // app.js의 register-state 이벤트로 품번 변경·수집 완료를 실시간 감지
    document.addEventListener('register-state', (e) => {
      const nextStyle = e.detail?.productStyle || '';
      if (nextStyle && nextStyle !== currentStyle) loadGuide(true);
      else if (!nextStyle && currentStyle) loadGuide(true);
    });

    const previewEl = document.getElementById('detailPreview');
    if (previewEl) {
      new MutationObserver(() => { loadGuide(false); }).observe(previewEl, { childList: true });
    }
    const styleEl = document.getElementById('style');
    if (styleEl) {
      styleEl.addEventListener('change', () => setTimeout(() => loadGuide(true), 400));
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) loadGuide(false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
