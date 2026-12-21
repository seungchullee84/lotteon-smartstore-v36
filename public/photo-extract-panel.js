// 1단계 전용 독립 도구: 기존 상세페이지(열린 크롬 탭 또는 이미지 파일)에서
// 사진을 낱장으로 자동 분리 → 눈으로 체크 → 품번 사진 폴더에 영구 저장
(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const panel = document.createElement('details');
  panel.id = 'photoExtractPanel';
  panel.className = 'photo-extract-panel';
  panel.dataset.channelOnly = 'smartstore';

  panel.innerHTML = `
    <summary class="pe-summary">
      <span class="pe-title">📷 1단계 · 기존 상세페이지에서 사진 뽑아오기</span>
      <span id="peBadge" class="pe-badge">열린 탭 · 파일 드롭 지원</span>
    </summary>
    <div class="pe-body">
      <p class="pe-intro">
        폴더에 없는 기존 상세 사진을 먼저 <strong>PC 품번 사진 폴더</strong>로 빼내는 독립 도구입니다.
        사진만 저장해 두면 2단계(새 템플릿 제작·교체)는 기존 등록기 흐름으로 바로 이어집니다.
      </p>

      <div class="pe-sources">
        <section class="pe-box" aria-label="전용 크롬 열린 탭에서 추출">
          <div class="pe-box-head">
            <strong>방법 A · 전용 크롬 열린 탭에서 바로 추출</strong>
            <button type="button" id="peRefreshTabs" class="secondary pe-mini-btn">🔄 열린 탭 새로고침</button>
          </div>
          <p class="pe-help">전용 크롬에서 우리 스토어 상품 페이지·수정창·편집기 중 사진이 보이는 탭을 열어두고 선택하세요.</p>
          <div class="pe-tab-row">
            <select id="peTabSelect" aria-label="추출할 전용 크롬 탭 선택">
              <option value="">열린 탭 확인 중…</option>
            </select>
            <button type="button" id="peExtractTabBtn" class="pe-primary-btn">📷 열린 탭에서 사진 추출</button>
          </div>
          <p id="peTabHint" class="pe-hint"></p>
        </section>

        <section class="pe-box" aria-label="이미지 파일 직접 올리기">
          <div class="pe-box-head">
            <strong>방법 B · 상세 이미지 파일 드래그 &amp; 드롭</strong>
            <span class="pe-subtag">긴 통이미지 자동 컷 분리</span>
          </div>
          <div id="peDropZone" class="pe-dropzone" tabindex="0" role="button" aria-label="상세 이미지 파일 선택 또는 끌어다 놓기">
            <input id="peFileInput" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden>
            <span class="pe-drop-main">여기에 기존 상세 통이미지(PNG/JPG)나 여러 장의 사진을 끌어다 놓으세요</span>
            <span class="pe-drop-sub">또는 클릭해서 파일 선택 · 최대 20장 · 크롬 미연결 시에도 동작</span>
          </div>
        </section>
      </div>

      <p id="peStatus" class="pe-status" role="status" aria-live="polite" hidden></p>

      <section id="peResultArea" class="pe-result" hidden aria-label="추출된 사진 선택 및 저장">
        <div class="pe-result-bar">
          <div class="pe-result-summary">
            <strong id="peResultTitle">추출 결과</strong>
            <span id="peResultMeta" class="pe-result-meta"></span>
          </div>
          <div class="pe-select-actions">
            <button type="button" id="pePickRecommended" class="secondary pe-mini-btn">추천만 선택</button>
            <button type="button" id="pePickAll" class="secondary pe-mini-btn">전체 선택</button>
            <button type="button" id="pePickNone" class="secondary pe-mini-btn">전체 해제</button>
          </div>
        </div>

        <div id="peGrid" class="pe-grid"></div>

        <div class="pe-save-bar">
          <div class="pe-style-field">
            <label for="peStyleInput">저장할 품번 6자리</label>
            <input id="peStyleInput" type="text" inputmode="numeric" maxlength="6" placeholder="예: 375908" autocomplete="off" spellcheck="false">
            <span id="peFolderHint" class="pe-folder-hint"></span>
          </div>
          <div class="pe-save-actions">
            <button type="button" id="peSaveBtn" class="pe-save-btn">💾 선택한 사진 품번 폴더에 저장</button>
            <button type="button" id="peCollectNextBtn" class="secondary" hidden>▶ 이 품번으로 공식몰 수집·템플릿 준비</button>
          </div>
        </div>
        <p id="peSaveResult" class="pe-save-result" role="status" aria-live="polite" hidden></p>
      </section>
    </div>
  `;

  const statusNode = document.getElementById('collectionStatus');
  if (statusNode && statusNode.parentNode === collectionCard) {
    statusNode.after(panel);
  } else {
    collectionCard.appendChild(panel);
  }

  // 확대 보기용 라이트박스 모달
  const lightbox = document.createElement('dialog');
  lightbox.id = 'peLightbox';
  lightbox.className = 'pe-lightbox';
  lightbox.innerHTML = `
    <div class="pe-lightbox-head">
      <span id="peLightboxCaption"></span>
      <button type="button" id="peLightboxClose" class="secondary pe-mini-btn">닫기</button>
    </div>
    <div class="pe-lightbox-body">
      <img id="peLightboxImg" alt="추출 사진 크게 보기">
    </div>
  `;
  document.body.appendChild(lightbox);

  const badgeEl = panel.querySelector('#peBadge');
  const refreshTabsBtn = panel.querySelector('#peRefreshTabs');
  const tabSelectEl = panel.querySelector('#peTabSelect');
  const extractTabBtn = panel.querySelector('#peExtractTabBtn');
  const tabHintEl = panel.querySelector('#peTabHint');
  const dropZoneEl = panel.querySelector('#peDropZone');
  const fileInputEl = panel.querySelector('#peFileInput');
  const statusEl = panel.querySelector('#peStatus');
  const resultAreaEl = panel.querySelector('#peResultArea');
  const resultTitleEl = panel.querySelector('#peResultTitle');
  const resultMetaEl = panel.querySelector('#peResultMeta');
  const pickRecommendedBtn = panel.querySelector('#pePickRecommended');
  const pickAllBtn = panel.querySelector('#pePickAll');
  const pickNoneBtn = panel.querySelector('#pePickNone');
  const gridEl = panel.querySelector('#peGrid');
  const styleInputEl = panel.querySelector('#peStyleInput');
  const folderHintEl = panel.querySelector('#peFolderHint');
  const saveBtn = panel.querySelector('#peSaveBtn');
  const collectNextBtn = panel.querySelector('#peCollectNextBtn');
  const saveResultEl = panel.querySelector('#peSaveResult');

  const lightboxImg = lightbox.querySelector('#peLightboxImg');
  const lightboxCaption = lightbox.querySelector('#peLightboxCaption');
  const lightboxClose = lightbox.querySelector('#peLightboxClose');

  let currentTabs = [];
  let currentPhotoRoot = '';
  let currentSession = null; // { sessionId, items, ... }
  const selectedIds = new Set();
  let busy = false;

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function mainStyleValue() {
    const mainInput = document.getElementById('style');
    const m = String(mainInput?.value || '').match(/(?<!\d)(\d{6})(?!\d)/);
    return m ? m[1] : '';
  }

  function setStatus(text, tone = 'info') {
    statusEl.hidden = !text;
    statusEl.textContent = text || '';
    statusEl.dataset.tone = tone;
  }

  function setBusy(flag, label) {
    busy = flag;
    extractTabBtn.disabled = flag;
    refreshTabsBtn.disabled = flag;
    saveBtn.disabled = flag || selectedIds.size === 0;
    if (flag && label) setStatus(label, 'working');
  }

  function updateFolderHint() {
    const style = styleInputEl.value.replace(/\D/g, '').slice(0, 6);
    if (currentPhotoRoot) {
      folderHintEl.textContent = style.length === 6
        ? `저장 경로: ${currentPhotoRoot}\\${style}`
        : `저장 기준 폴더: ${currentPhotoRoot}`;
    } else {
      folderHintEl.textContent = '';
    }
  }

  function updateSaveButton() {
    const count = selectedIds.size;
    const style = styleInputEl.value.replace(/\D/g, '').slice(0, 6);
    saveBtn.disabled = busy || count === 0;
    saveBtn.textContent = style.length === 6
      ? `💾 선택한 ${count}장을 ${style} 폴더에 저장`
      : `💾 선택한 ${count}장을 품번 폴더에 저장`;
    badgeEl.textContent = currentSession
      ? `추출 ${currentSession.totalCount}장 · 선택 ${count}장`
      : '열린 탭 · 파일 드롭 지원';
  }

  async function refreshTabs() {
    tabHintEl.textContent = '전용 크롬에 열린 탭을 확인하고 있습니다…';
    try {
      const r = await fetch('/api/smartstore-photo-extract/tabs');
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '탭 목록 조회 실패');
      currentPhotoRoot = data.photoRoot || '';
      currentTabs = Array.isArray(data.tabs) ? data.tabs : [];
      updateFolderHint();

      if (!data.chromeOpen) {
        tabSelectEl.innerHTML = '<option value="">전용 크롬이 열려 있지 않습니다</option>';
        tabHintEl.textContent = data.message || '전용 크롬을 열고 추출할 상품 페이지를 띄운 뒤 새로고침하세요. (아래 파일 드롭은 바로 가능)';
        return;
      }
      if (!currentTabs.length) {
        tabSelectEl.innerHTML = '<option value="">추출 가능한 상품 페이지 탭이 없습니다</option>';
        tabHintEl.textContent = '전용 크롬에서 네이버 스토어 상품 페이지나 수정/편집 화면을 열어 두고 [열린 탭 새로고침]을 누르세요.';
        return;
      }
      tabSelectEl.innerHTML = currentTabs.map((t, i) => {
        const label = `[${t.kindLabel}] ${t.title.slice(0, 52)}${t.title.length > 52 ? '…' : ''}`;
        return `<option value="${i}">${escapeHtml(label)}</option>`;
      }).join('');
      const first = currentTabs[0];
      tabHintEl.textContent = `감지된 탭 ${currentTabs.length}개 · 현재 선택: ${first.url.slice(0, 72)}${first.url.length > 72 ? '…' : ''}`;
      if (!styleInputEl.value.trim()) {
        styleInputEl.value = first.detectedStyle || mainStyleValue();
        updateFolderHint();
        updateSaveButton();
      }
    } catch (err) {
      tabHintEl.textContent = err.message;
    }
  }

  function renderSession(manifest) {
    currentSession = manifest;
    selectedIds.clear();
    for (const item of manifest.items || []) {
      if (item.recommended) selectedIds.add(item.id);
    }
    // 추천 사진이 0장이면 전체 선택으로 편의 제공
    if (selectedIds.size === 0 && (manifest.items || []).length > 0) {
      for (const item of manifest.items) selectedIds.add(item.id);
    }

    resultAreaEl.hidden = false;
    saveResultEl.hidden = true;
    collectNextBtn.hidden = true;

    resultTitleEl.textContent = `추출된 사진 ${manifest.totalCount}장`;
    const otherCount = manifest.totalCount - manifest.recommendedCount;
    resultMetaEl.textContent = `추천 사진 ${manifest.recommendedCount}장 자동 선택` +
      (otherCount > 0 ? ` · 배너/안내 추정 ${otherCount}장 기본 해제 (클릭하면 포함 가능)` : '');

    if (!styleInputEl.value.trim()) {
      styleInputEl.value = manifest.detectedStyle || mainStyleValue();
    } else if (manifest.detectedStyle && /^\d{6}$/.test(manifest.detectedStyle) && !mainStyleValue()) {
      styleInputEl.value = manifest.detectedStyle;
    }
    updateFolderHint();
    renderGrid();
    updateSaveButton();
  }

  function renderGrid() {
    if (!currentSession) return;
    const { sessionId, items } = currentSession;
    gridEl.innerHTML = items.map((item, idx) => {
      const checked = selectedIds.has(item.id);
      const imgUrl = `/api/smartstore-photo-extract/image?session=${encodeURIComponent(sessionId)}&item=${encodeURIComponent(item.id)}`;
      const tagClass = item.recommended ? 'pe-tag-good' : 'pe-tag-muted';
      const tagText = item.recommended ? '사진 추천' : (item.reason || '배너·안내 추정');
      return `
        <article class="pe-card${checked ? ' is-selected' : ''}${item.recommended ? '' : ' is-muted'}" data-id="${escapeHtml(item.id)}">
          <div class="pe-card-media">
            <img src="${imgUrl}" alt="추출 사진 ${idx + 1}" loading="lazy">
            <span class="pe-check-mark" aria-hidden="true">${checked ? '✓' : ''}</span>
            <button type="button" class="pe-zoom-btn" data-zoom="${imgUrl}" data-caption="#${idx + 1} · ${item.width}×${item.height} · ${escapeHtml(tagText)}" title="크게 보기">🔍</button>
          </div>
          <div class="pe-card-foot">
            <span class="pe-tag ${tagClass}">${escapeHtml(tagText)}</span>
            <span class="pe-dim">${item.width}×${item.height}${item.fromLongImage ? ' · 분리' : ''}</span>
          </div>
        </article>
      `;
    }).join('');
  }

  function syncCardSelectionUi() {
    for (const card of gridEl.querySelectorAll('.pe-card')) {
      const id = card.dataset.id;
      const checked = selectedIds.has(id);
      card.classList.toggle('is-selected', checked);
      const mark = card.querySelector('.pe-check-mark');
      if (mark) mark.textContent = checked ? '✓' : '';
    }
    updateSaveButton();
  }

  async function extractFromSelectedTab() {
    if (busy) return;
    const idx = Number(tabSelectEl.value);
    const chosen = Number.isInteger(idx) && currentTabs[idx] ? currentTabs[idx] : null;
    setBusy(true, '열린 크롬 탭의 모든 프레임에서 상세 이미지를 읽고 낱장으로 분리하고 있습니다…');
    try {
      const r = await fetch('/api/smartstore-photo-extract/from-tab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'smartstore',
          tabIndex: chosen ? chosen.index : undefined,
          tabUrl: chosen ? chosen.url : undefined,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '열린 탭 사진 추출에 실패했습니다.');
      renderSession(data);
      setStatus(`추출 완료 · 총 ${data.totalCount}장 중 추천 ${data.recommendedCount}장이 자동 체크되었습니다. 눈으로 확인 후 [저장]을 누르세요.`, 'ok');
    } catch (err) {
      setStatus(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(Error(`${file.name} 파일을 읽지 못했습니다.`));
      reader.readAsDataURL(file);
    });
  }

  async function extractFromFiles(fileList) {
    if (busy) return;
    const list = [...(fileList || [])].filter(f => /^image\/(jpeg|png|webp)$/i.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name));
    if (!list.length) {
      setStatus('JPG, PNG, WebP 이미지 파일을 선택하거나 끌어다 놓아 주세요.', 'error');
      return;
    }
    const capped = list.slice(0, 20);
    setBusy(true, `이미지 ${capped.length}개를 불러와 긴 통이미지 자동 컷 분리를 진행 중입니다…`);
    try {
      const payloadFiles = [];
      for (const f of capped) {
        payloadFiles.push({ name: f.name, dataUrl: await fileToDataUrl(f) });
      }
      const r = await fetch('/api/smartstore-photo-extract/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'smartstore',
          style: styleInputEl.value.replace(/\D/g, '').slice(0, 6) || mainStyleValue(),
          files: payloadFiles,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '이미지 파일 추출에 실패했습니다.');
      renderSession(data);
      setStatus(`파일 분석 완료 · 총 ${data.totalCount}장 중 추천 ${data.recommendedCount}장이 자동 체크되었습니다.`, 'ok');
    } catch (err) {
      setStatus(err.message, 'error');
    } finally {
      setBusy(false);
      fileInputEl.value = '';
    }
  }

  async function saveSelectedPhotos() {
    if (busy || !currentSession) return;
    const style = styleInputEl.value.replace(/\D/g, '').slice(0, 6);
    if (style.length !== 6) {
      setStatus('저장할 품번 6자리를 먼저 입력해 주세요. (예: 375908)', 'error');
      styleInputEl.focus();
      return;
    }
    const itemIds = [...selectedIds];
    if (!itemIds.length) {
      setStatus('저장할 사진을 1장 이상 선택해 주세요.', 'error');
      return;
    }
    setBusy(true, `선택한 ${itemIds.length}장을 품번 ${style} 폴더에 저장 중입니다…`);
    try {
      const r = await fetch('/api/smartstore-photo-extract/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'smartstore',
          sessionId: currentSession.sessionId,
          itemIds,
          style,
        }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error || '품번 폴더 저장에 실패했습니다.');
      setStatus('', 'info');
      saveResultEl.hidden = false;
      saveResultEl.dataset.tone = 'ok';
      saveResultEl.textContent =
        `저장 완료 · 품번 ${data.style} 폴더에 새 사진 ${data.savedCount}장을 저장했습니다.` +
        (data.skippedDuplicateCount ? ` (이미 있는 동일 사진 ${data.skippedDuplicateCount}장은 건너뜀)` : '') +
        ` · 위치: ${data.targetFolder}`;
      collectNextBtn.hidden = false;
      collectNextBtn.dataset.style = data.style;
      collectNextBtn.textContent = `▶ ${data.style} 공식몰 수집·새 템플릿 준비로 이어가기`;
    } catch (err) {
      setStatus(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // 이벤트 연결
  panel.addEventListener('toggle', () => {
    if (panel.open) {
      if (!styleInputEl.value.trim()) styleInputEl.value = mainStyleValue();
      refreshTabs();
    }
  });

  refreshTabsBtn.addEventListener('click', refreshTabs);
  tabSelectEl.addEventListener('change', () => {
    const idx = Number(tabSelectEl.value);
    const t = currentTabs[idx];
    if (t) {
      tabHintEl.textContent = `선택한 탭: ${t.url.slice(0, 82)}${t.url.length > 82 ? '…' : ''}`;
      if (t.detectedStyle && !styleInputEl.value.trim()) {
        styleInputEl.value = t.detectedStyle;
        updateFolderHint();
        updateSaveButton();
      }
    }
  });
  extractTabBtn.addEventListener('click', extractFromSelectedTab);

  dropZoneEl.addEventListener('click', () => fileInputEl.click());
  dropZoneEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputEl.click(); }
  });
  fileInputEl.addEventListener('change', () => extractFromFiles(fileInputEl.files));
  dropZoneEl.addEventListener('dragover', e => {
    e.preventDefault();
    dropZoneEl.classList.add('is-dragover');
  });
  dropZoneEl.addEventListener('dragleave', () => dropZoneEl.classList.remove('is-dragover'));
  dropZoneEl.addEventListener('drop', e => {
    e.preventDefault();
    dropZoneEl.classList.remove('is-dragover');
    if (e.dataTransfer?.files?.length) extractFromFiles(e.dataTransfer.files);
  });

  gridEl.addEventListener('click', e => {
    const zoomBtn = e.target.closest('.pe-zoom-btn');
    if (zoomBtn) {
      e.stopPropagation();
      lightboxImg.src = zoomBtn.dataset.zoom || '';
      lightboxCaption.textContent = zoomBtn.dataset.caption || '';
      lightbox.showModal();
      return;
    }
    const card = e.target.closest('.pe-card');
    if (!card) return;
    const id = card.dataset.id;
    if (!id) return;
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
    syncCardSelectionUi();
  });

  pickRecommendedBtn.addEventListener('click', () => {
    if (!currentSession) return;
    selectedIds.clear();
    for (const item of currentSession.items) if (item.recommended) selectedIds.add(item.id);
    syncCardSelectionUi();
  });
  pickAllBtn.addEventListener('click', () => {
    if (!currentSession) return;
    selectedIds.clear();
    for (const item of currentSession.items) selectedIds.add(item.id);
    syncCardSelectionUi();
  });
  pickNoneBtn.addEventListener('click', () => {
    selectedIds.clear();
    syncCardSelectionUi();
  });

  styleInputEl.addEventListener('input', () => {
    styleInputEl.value = styleInputEl.value.replace(/\D/g, '').slice(0, 6);
    updateFolderHint();
    updateSaveButton();
  });

  // 메인 품번 입력칸이 바뀌면 비어 있을 때 자동 동기화
  const mainStyleInput = document.getElementById('style');
  if (mainStyleInput) {
    mainStyleInput.addEventListener('change', () => {
      const v = mainStyleValue();
      if (v && !currentSession) {
        styleInputEl.value = v;
        updateFolderHint();
        updateSaveButton();
      }
    });
  }

  saveBtn.addEventListener('click', saveSelectedPhotos);

  collectNextBtn.addEventListener('click', () => {
    const style = collectNextBtn.dataset.style || styleInputEl.value.replace(/\D/g, '').slice(0, 6);
    const mainInput = document.getElementById('style');
    const collectBtn = document.getElementById('collect');
    if (mainInput && style.length === 6) {
      mainInput.value = style;
      mainInput.dispatchEvent(new Event('input', { bubbles: true }));
      panel.open = false;
      if (collectBtn && !collectBtn.disabled) collectBtn.click();
    }
  });

  lightboxClose.addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('click', e => {
    if (e.target === lightbox) lightbox.close();
  });
})();
