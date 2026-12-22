(() => {
  'use strict';

  const FIT_LABELS = { slim: '슬림하게 나옴', regular: '정사이즈', loose: '여유 · 오버핏' };
  let currentStyle = '';
  let currentSourceUrl = '';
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
          <span id="sizeGuideBadge" class="size-guide-badge">대기 중</span>
          <label class="size-guide-toggle" title="상세페이지에 사이즈 추천 가이드 표시 여부">
            <input type="checkbox" id="sizeGuideEnabledToggle">
            <span>표시</span>
          </label>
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
        <div class="size-guide-row">
          <span class="size-guide-label">사이즈별 추천 표 <small>(보유 사이즈 기준 · 직접 수정 가능)</small></span>
          <div id="sizeGuideRows" class="size-guide-rows"></div>
        </div>
        <div class="size-guide-row">
          <label class="size-guide-label" for="sizeGuideTipInput">동탄 매장 매니저 한마디</label>
          <div id="sizeGuideTipChips" class="size-guide-tip-chips"></div>
          <textarea id="sizeGuideTipInput" rows="2" maxlength="220" placeholder="매장 응대 팁을 입력하거나 위 문구를 눌러 주세요."></textarea>
        </div>
        <div class="size-guide-actions">
          <button type="button" id="sizeGuideSaveBtn">저장 · 미리보기 반영</button>
          <button type="button" id="sizeGuideResetBtn" class="secondary">기본값 초기화</button>
          <span id="sizeGuideStatus" class="note" role="status" aria-live="polite"></span>
        </div>
      </div>
    `;
    anchor.insertAdjacentElement('afterend', details);

    // 토글 클릭 시 <details> 열림/닫힘 방지하고 즉시 저장
    const toggleWrap = details.querySelector('.size-guide-toggle');
    toggleWrap.addEventListener('click', (e) => e.stopPropagation());
    details.querySelector('#sizeGuideEnabledToggle').addEventListener('change', () => {
      saveGuide({ enabledOnly: true });
    });

    details.querySelectorAll('.size-guide-fit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!currentGuide) return;
        currentGuide.fitFeel = btn.dataset.fit;
        syncFitButtons();
      });
    });

    details.querySelector('#sizeGuideSaveBtn').addEventListener('click', () => saveGuide({}));
    details.querySelector('#sizeGuideResetBtn').addEventListener('click', () => saveGuide({ reset: true }));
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

  function renderPanel() {
    const panel = mountPanel();
    if (!panel) return;
    const badge = panel.querySelector('#sizeGuideBadge');
    const toggle = panel.querySelector('#sizeGuideEnabledToggle');
    const rowsWrap = panel.querySelector('#sizeGuideRows');
    const chipsWrap = panel.querySelector('#sizeGuideTipChips');
    const tipInput = panel.querySelector('#sizeGuideTipInput');

    if (!currentGuide) {
      badge.textContent = '상품 수집 대기';
      badge.className = 'size-guide-badge';
      toggle.checked = false;
      toggle.disabled = true;
      rowsWrap.innerHTML = '<p class="note">상품을 수집하면 보유 사이즈에 맞춰 자동 생성됩니다.</p>';
      tipInput.value = '';
      return;
    }

    toggle.disabled = !currentGuide.rows?.length;
    toggle.checked = currentGuide.enabled === true;
    const fitText = FIT_LABELS[currentGuide.fitFeel] || '정사이즈';
    if (!currentGuide.eligible && !currentGuide.enabled) {
      badge.textContent = '자동 숨김 (잡화·단일)';
      badge.className = 'size-guide-badge is-off';
    } else if (currentGuide.enabled) {
      badge.textContent = `ON · ${fitText} · ${currentGuide.rows.length}개`;
      badge.className = 'size-guide-badge is-on';
    } else {
      badge.textContent = 'OFF · 숨김';
      badge.className = 'size-guide-badge is-off';
    }

    syncFitButtons();

    if (!currentGuide.rows?.length) {
      rowsWrap.innerHTML = '<p class="note">사이즈 옵션이 2개 이상인 의류 상품에서 자동으로 생성됩니다.</p>';
    } else {
      const usualLabel = currentGuide.usualHeader || '평소 호수';
      rowsWrap.innerHTML = `
        <div class="size-guide-table-head">
          <span>사이즈</span><span>${esc(usualLabel)}</span><span>추천 체형 참고</span>
        </div>
        ${currentGuide.rows.map((r, i) => `
          <div class="size-guide-table-row" data-row-idx="${i}">
            <input type="text" class="sg-in-size" value="${esc(r.size)}" maxlength="24" readonly aria-label="사이즈">
            <input type="text" class="sg-in-usual" value="${esc(r.usual)}" maxlength="40" aria-label="${esc(usualLabel)}">
            <input type="text" class="sg-in-body" value="${esc(r.body)}" maxlength="60" aria-label="추천 체형 참고">
          </div>
        `).join('')}
      `;
    }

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
    })).filter((r) => r.size);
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
    statusEl.textContent = reset ? '초기화 중...' : '저장 중...';
    try {
      const body = reset
        ? { style: currentStyle, sourceUrl: currentSourceUrl, reset: true }
        : {
            style: currentStyle,
            sourceUrl: currentSourceUrl,
            enabled: toggle.checked === true,
            fitFeel: currentGuide.fitFeel || 'regular',
            rows: enabledOnly ? currentGuide.rows : collectRows(),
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
    const styleInput = document.getElementById('style');
    const styleVal = (styleInput?.value || '').trim();
    if (!force && styleVal && styleVal === currentStyle && currentGuide) return;
    loading = true;
    try {
      const res = await fetch('/api/smartstore-size-guide');
      if (!res.ok) return;
      const data = await res.json();
      currentPresets = Array.isArray(data.presets) ? data.presets : currentPresets;
      if (!data.hasProduct) {
        currentStyle = '';
        currentSourceUrl = '';
        currentGuide = null;
      } else {
        currentStyle = data.style || '';
        currentSourceUrl = data.sourceUrl || '';
        currentGuide = data.guide || null;
      }
      renderPanel();
    } catch {
    } finally {
      loading = false;
    }
  }

  function init() {
    mountPanel();
    loadGuide(true);

    // 상세 미리보기 갱신 또는 품번 변경 시 자동 동기화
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
