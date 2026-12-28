(() => {
  'use strict';

  const FIT_LABELS = { slim: '슬림하게 나옴', regular: '정사이즈', loose: '여유 · 오버핏' };
  const SEASON_LABELS = { spring_fall: '봄·가을', summer: '여름', winter: '겨울' };
  const GENDER_LABELS = { men: '남성', women: '여성', unisex: '공용' };
  let currentStyle = '';
  let currentSourceUrl = '';
  let currentProductSizes = [];
  let defaultMannequinNote = '';
  let currentGuide = null;
  let currentPresets = [];
  let currentStaffProfiles = [];
  let currentStaffNotePresets = [];
  let currentStaffFitNotesByFit = {};
  let currentStaffFitNotesByKind = {};
  let currentStaffSeasonNotesByKind = {};
  let showAllStaff = false;
  let noteShuffleOffset = 0;
  const SEASON_LOCK_KEY = 'smartstore_size_guide_season_lock';
  function readLockedSeason() {
    try {
      const v = localStorage.getItem(SEASON_LOCK_KEY) || '';
      return ['spring_fall', 'summer', 'winter'].includes(v) ? v : '';
    } catch { return ''; }
  }
  function writeLockedSeason(val) {
    try {
      if (['spring_fall', 'summer', 'winter'].includes(val)) localStorage.setItem(SEASON_LOCK_KEY, val);
      else localStorage.removeItem(SEASON_LOCK_KEY);
    } catch {}
  }
  let loading = false;
  let lastLoadedAt = 0;
  let autoSaveTimer = null;
  let saveInFlight = false;
  let saveQueued = false;
  let editGeneration = 0;
  let noteRefreshRaf = 0;
  let pendingNoteRefresh = null;

  function flushPendingNoteRefresh() {
    if (noteRefreshRaf) {
      cancelAnimationFrame(noteRefreshRaf);
      noteRefreshRaf = 0;
    }
    if (pendingNoteRefresh) {
      const fn = pendingNoteRefresh;
      pendingNoteRefresh = null;
      fn();
    }
  }

  function scheduleNoteRefresh(fn) {
    pendingNoteRefresh = fn;
    if (noteRefreshRaf) cancelAnimationFrame(noteRefreshRaf);
    noteRefreshRaf = requestAnimationFrame(() => {
      noteRefreshRaf = 0;
      const run = pendingNoteRefresh;
      pendingNoteRefresh = null;
      if (run) run();
    });
  }

  function cancelAutoSave() {
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    if (noteRefreshRaf) {
      cancelAnimationFrame(noteRefreshRaf);
      noteRefreshRaf = 0;
    }
    pendingNoteRefresh = null;
    saveQueued = false;
  }

  function scheduleAutoSave(delayMs = 250) {
    if (!currentStyle || !currentGuide) return;
    editGeneration += 1;
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      autoSaveTimer = null;
      saveGuide({ silent: true });
    }, delayMs);
  }

  function staffAvatarFile(staff, idx) {
    const label = String(staff?.label || '');
    const id = String(staff?.id || '');
    const isWomen = staff?.gender === 'women' || /^여|우먼|여성/.test(label) || /female|woman/.test(id);
    if (isWomen) {
      if (/2/.test(label) || /2/.test(id)) return 'staff-female-2.jpg';
      if (/1/.test(label) || /1/.test(id)) return 'staff-female-1.jpg';
      return idx % 2 === 1 ? 'staff-female-2.jpg' : 'staff-female-1.jpg';
    }
    if (/매니저|점장|manager/i.test(label) || /manager/i.test(id)) return 'staff-male-manager.jpg';
    return 'staff-male-staff.jpg';
  }

  const BOTTOM_STYLE_LABELS = { straight: '스트레이트', wide: '와이드', slim: '슬림·테이퍼드' };

  function currentBucketKey(kind, bottomStyle) {
    const gKind = kind || currentGuide?.kind || 'top';
    if (gKind === 'bottom') {
      const bs = bottomStyle || currentGuide?.bottomStyle || 'straight';
      const normalized = ['straight', 'wide', 'slim'].includes(bs) ? bs : 'straight';
      return `bottom_${normalized}`;
    }
    return gKind === 'outer' ? 'outer' : 'top';
  }

  function currentKindTag() {
    if (currentGuide?.kind === 'bottom') {
      return `바지 · ${BOTTOM_STYLE_LABELS[currentGuide.bottomStyle] || '스트레이트'}`;
    }
    if (currentGuide?.kind === 'outer') return '아우터';
    return '상의';
  }

  function notesForFit(fitKey, kind, bottomStyle, season) {
    const k = ['slim', 'regular', 'loose'].includes(fitKey) ? fitKey : 'regular';
    const bKey = currentBucketKey(kind, bottomStyle);
    const sKey = ['spring_fall', 'summer', 'winter'].includes(season || currentGuide?.season) ? (season || currentGuide?.season) : 'spring_fall';
    const seasonalBucket = currentStaffSeasonNotesByKind?.[sKey]?.[bKey] || currentStaffSeasonNotesByKind?.[sKey]?.[kind || currentGuide?.kind || 'top'];
    const seasonalList = Array.isArray(seasonalBucket?.[k]) ? seasonalBucket[k] : [];
    const bucket = currentStaffFitNotesByKind?.[bKey] || currentStaffFitNotesByKind?.[kind || currentGuide?.kind || 'top'] || currentStaffFitNotesByKind?.top;
    const baseList = Array.isArray(bucket?.[k]) && bucket[k].length
      ? bucket[k]
      : (Array.isArray(currentStaffFitNotesByFit?.[k]) && currentStaffFitNotesByFit[k].length ? currentStaffFitNotesByFit[k] : currentStaffNotePresets);
    return [...seasonalList, ...baseList];
  }

  function isKnownPresetNote(text) {
    const clean = String(text || '').trim();
    if (!clean) return true;
    const all = [...currentStaffNotePresets];
    for (const grp of [currentStaffFitNotesByFit, ...Object.values(currentStaffFitNotesByKind || {})]) {
      if (!grp || typeof grp !== 'object') continue;
      for (const arr of Object.values(grp)) {
        if (Array.isArray(arr)) all.push(...arr);
      }
    }
    for (const seasonMap of Object.values(currentStaffSeasonNotesByKind || {})) {
      if (!seasonMap || typeof seasonMap !== 'object') continue;
      for (const grp of Object.values(seasonMap)) {
        if (!grp || typeof grp !== 'object') continue;
        for (const arr of Object.values(grp)) {
          if (Array.isArray(arr)) all.push(...arr);
        }
      }
    }
    return all.some((p) => p?.text === clean);
  }

  function matchUsualSize(usual, sizes) {
    const list = (Array.isArray(sizes) ? sizes : []).map((s) => String(s || '').trim()).filter(Boolean);
    if (!list.length) return '';
    const u = String(usual || '').toUpperCase();
    if (!u) return '';
    // 1) 직접 포함된 사이즈 우선 (긴 토큰부터: 2XL, XL, 26 등)
    const sorted = [...list].sort((a, b) => b.length - a.length);
    for (const sz of sorted) {
      const up = sz.toUpperCase();
      if (new RegExp(`(?:^|[^A-Z0-9])${up.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^A-Z0-9])`).test(u)) {
        return sz;
      }
    }
    // 2) 숫자 호수(90~110) ↔ 영문 사이즈(S~2XL) 대응
    const numToLetter = { '85': 'XS', '90': 'S', '95': 'M', '100': 'L', '105': 'XL', '110': '2XL', '44': 'XS', '55': 'S', '66': 'M', '77': 'L', '88': 'XL' };
    const nums = u.match(/\d{2,3}/g) || [];
    for (const n of [...nums].reverse()) {
      const mapped = numToLetter[n];
      if (mapped) {
        const hit = list.find((s) => s.toUpperCase() === mapped);
        if (hit) return hit;
      }
    }
    // 3) 인치/숫자 근사 매칭 (예: 평소 25~26 → 보유 26)
    const numSizes = list.map((s) => ({ raw: s, n: Number(String(s).replace(/[^0-9]/g, '')) })).filter((x) => Number.isFinite(x.n) && x.n > 0);
    if (numSizes.length && nums.length) {
      const target = Number(nums[nums.length - 1]);
      if (Number.isFinite(target)) {
        let best = null, diff = Infinity;
        for (const cand of numSizes) {
          const d = Math.abs(cand.n - target);
          if (d < diff) { diff = d; best = cand.raw; }
        }
        if (best && diff <= 2) return best;
      }
    }
    return '';
  }

  function styleNoteSeed(style) {
    const s = String(style || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997;
    return h;
  }

  function autoMapStaffNotesForFit(fitKey, { forceAll = false, advance = false } = {}) {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return;
    const notes = notesForFit(fitKey);
    if (!notes.length) return;
    if (advance) noteShuffleOffset = (noteShuffleOffset + 1) % notes.length;
    const baseOffset = (styleNoteSeed(currentStyle) + noteShuffleOffset) % notes.length;
    const sizes = currentProductSizes.length ? currentProductSizes : (currentGuide?.rows || []).map((r) => r.size).filter(Boolean);
    const cards = Array.from(panel.querySelectorAll('.staff-review-card'));
    cards.forEach((card, idx) => {
      const noteInput = card.querySelector('.sr-note');
      const sizeInput = card.querySelector('.sr-worn-size');
      const cb = card.querySelector('.sr-enabled');
      if (noteInput && (forceAll || isKnownPresetNote(noteInput.value))) {
        noteInput.value = notes[(baseOffset + idx * 2) % notes.length].text;
        card.querySelectorAll('.sr-note-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.note === noteInput.value));
      }
      if (cb?.checked && sizeInput && !sizeInput.value.trim()) {
        const guessed = matchUsualSize(card.dataset.srUsual, sizes);
        if (guessed) {
          sizeInput.value = guessed;
          card.querySelectorAll('.sr-size-pill').forEach((b) => b.classList.toggle('is-active', b.dataset.size === guessed));
        }
      }
    });
    if (currentGuide) currentGuide.staffReviews = collectStaffReviews();
  }

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function mountPanel() {
    if (document.getElementById('sizeGuidePanel')) return document.getElementById('sizeGuidePanel');
    const anchor = document.getElementById('templateHeadlineEditor');
    if (!anchor || !anchor.parentNode) return null;

    const details = document.createElement('details');
    details.id = 'sizeGuidePanel';
    details.className = 'size-guide-panel';
    details.open = true;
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
          <span class="size-guide-edit-pill" aria-hidden="true">접기 ▴</span>
        </span>
      </summary>
      <div class="size-guide-body">
        <div class="size-guide-row">
          <span class="size-guide-label">착용 핏 체감 <small>(누르면 계절·핏 맞춤 구어체 멘트로 자동 매핑)</small></span>
          <div id="sizeGuideFitGroup" class="size-guide-fit-group" role="group" aria-label="착용 핏 체감 선택">
            <button type="button" class="secondary size-guide-fit-btn" data-fit="slim">슬림하게 나옴</button>
            <button type="button" class="secondary size-guide-fit-btn" data-fit="regular">정사이즈</button>
            <button type="button" class="secondary size-guide-fit-btn" data-fit="loose">여유 · 오버핏</button>
          </div>
        </div>
        <div class="size-guide-row">
          <div class="size-guide-row-head">
            <span class="size-guide-label">상품 계절감 <small>(선택 시 이 상품에 고정 저장 · 멘트 변경해도 유지)</small></span>
            <label class="size-guide-inline-check" title="켜두면 다음 상품을 불러와도 선택한 계절을 계속 유지합니다">
              <input type="checkbox" id="sizeGuideSeasonLock">
              <span>📌 다음 상품도 고정</span>
            </label>
          </div>
          <div id="sizeGuideSeasonGroup" class="size-guide-fit-group" role="group" aria-label="상품 계절감 선택">
            <button type="button" class="secondary size-guide-season-btn" data-season="spring_fall">🌸 봄·가을</button>
            <button type="button" class="secondary size-guide-season-btn" data-season="summer">☀️ 여름</button>
            <button type="button" class="secondary size-guide-season-btn" data-season="winter">❄️ 겨울</button>
          </div>
        </div>
        <div id="sizeGuideBottomStyleRow" class="size-guide-row" hidden>
          <span class="size-guide-label">바지 핏 스타일 <small>(스트레이트·와이드·슬림/테이퍼드 자동 판별 · 클릭 시 전용 멘트 전환)</small></span>
          <div id="sizeGuideBottomStyleGroup" class="size-guide-fit-group" role="group" aria-label="바지 핏 스타일 선택">
            <button type="button" class="secondary size-guide-bottom-style-btn" data-bottom-style="straight">스트레이트</button>
            <button type="button" class="secondary size-guide-bottom-style-btn" data-bottom-style="wide">와이드</button>
            <button type="button" class="secondary size-guide-bottom-style-btn" data-bottom-style="slim">슬림 · 테이퍼드</button>
          </div>
        </div>
        <details id="sizeGuideTableDetails" class="staff-profiles-editor">
          <summary class="staff-profiles-summary">📊 마네킹 착용 기준 · 사이즈별 추천 표 직접 수정 (자동 적용됨 · 필요할 때만 펼치기)</summary>
          <div class="staff-profiles-body">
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
          </div>
        </details>

        <div class="size-guide-staff-box">
          <div class="size-guide-row-head">
            <span class="size-guide-label">👥 동탄점 매장 스태프 착용 참고 <small>(착용 사이즈 선택 직원만 표시 · 핏별 8종 구어체 자동 매핑)</small></span>
            <div style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <button type="button" id="sizeGuideAutoMapNotesBtn" class="secondary size-guide-mini-btn" title="누를 때마다 현재 핏에 맞는 자연스러운 다른 직원 멘트 조합으로 바꿉니다">🪄 다른 멘트로 바꾸기</button>
              <label class="size-guide-inline-check">
                <input type="checkbox" id="sizeGuideShowAllStaff">
                <span>전체 직원 보기</span>
              </label>
            </div>
          </div>
          <details id="staffProfilesEditor" class="staff-profiles-editor">
            <summary class="staff-profiles-summary">⚙️ 남매니저 · 남직원 · 여직원 1 · 여직원 2 기본 키·몸무게 설정 (1회 저장 → 전 상품 공용)</summary>
            <div class="staff-profiles-body">
              <div id="staffProfilesList" class="staff-profiles-list"></div>
              <div class="staff-profiles-actions">
                <button type="button" id="addStaffProfileBtn" class="secondary size-guide-mini-btn">+ 직원 추가</button>
                <button type="button" id="saveStaffProfilesBtn" class="size-guide-mini-btn">기본 프로필 저장</button>
                <span id="staffProfilesStatus" class="note" role="status" aria-live="polite"></span>
              </div>
            </div>
          </details>
          <div id="sizeGuideStaffReviews" class="size-guide-staff-reviews"></div>
        </div>

        <details id="sizeGuideTipDetails" class="staff-profiles-editor">
          <summary class="staff-profiles-summary">➕ 매장 참고 한마디 추가 (선택 입력 · 기본 숨김)</summary>
          <div class="staff-profiles-body">
            <div id="sizeGuideTipChips" class="size-guide-tip-chips"></div>
            <textarea id="sizeGuideTipInput" rows="2" maxlength="220" placeholder="필요할 때만 짧게 입력해 주세요. 비워 두면 상세페이지에 표시되지 않습니다."></textarea>
          </div>
        </details>
        <div class="size-guide-actions">
          <button type="button" id="sizeGuideSaveBtn">💾 저장 · 미리보기 반영</button>
          <button type="button" id="sizeGuideResetBtn" class="secondary">기본값 초기화</button>
          <span id="sizeGuideStatus" class="note" role="status" aria-live="polite">선택·수정 시 자동 반영됩니다.</span>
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
        if (currentGuide.fitFeel === nextFit) return;
        currentGuide.fitFeel = nextFit;
        syncFitButtons();
        const status = details.querySelector('#sizeGuideStatus');
        if (status) status.textContent = `[${currentKindTag()} · ${FIT_LABELS[nextFit] || nextFit}] 맞춤 멘트 자동 매핑 · 반영 중...`;
        scheduleNoteRefresh(() => {
          if (!currentGuide) return;
          if (!refreshStaffNoteChips()) renderStaffReviews();
          autoMapStaffNotesForFit(nextFit, { forceAll: false });
        });
        scheduleAutoSave(250);
      });
    });

    details.querySelectorAll('.size-guide-season-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!currentGuide) return;
        const nextSeason = btn.dataset.season;
        const lockedChecked = Boolean(details.querySelector('#sizeGuideSeasonLock')?.checked);
        if (lockedChecked) writeLockedSeason(nextSeason);
        if (currentGuide.season === nextSeason) return;
        currentGuide.season = nextSeason;
        noteShuffleOffset = 0;
        syncFitButtons();
        const status = details.querySelector('#sizeGuideStatus');
        if (status) status.textContent = `[${SEASON_LABELS[nextSeason] || '봄·가을'} · ${currentKindTag()}] 계절 고정 저장 중...`;
        scheduleNoteRefresh(() => {
          if (!currentGuide) return;
          if (!refreshStaffNoteChips()) renderStaffReviews();
          autoMapStaffNotesForFit(currentGuide.fitFeel || 'regular', { forceAll: true });
        });
        scheduleAutoSave(250);
      });
    });

    details.querySelector('#sizeGuideSeasonLock')?.addEventListener('change', (e) => {
      if (e.target.checked) {
        const s = currentGuide?.season || 'spring_fall';
        writeLockedSeason(s);
        const status = details.querySelector('#sizeGuideStatus');
        if (status) status.textContent = `📌 다음 상품도 [${SEASON_LABELS[s] || '봄·가을'}] 계절로 고정됩니다.`;
      } else {
        writeLockedSeason('');
        const status = details.querySelector('#sizeGuideStatus');
        if (status) status.textContent = '계절 전체 고정을 해제했습니다 (상품별 자동 판별).';
      }
    });

    details.querySelectorAll('.size-guide-bottom-style-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!currentGuide) return;
        const nextStyle = btn.dataset.bottomStyle;
        if (currentGuide.bottomStyle === nextStyle) return;
        currentGuide.bottomStyle = nextStyle;
        syncFitButtons();
        const status = details.querySelector('#sizeGuideStatus');
        if (status) status.textContent = `[${currentKindTag()} · ${FIT_LABELS[currentGuide.fitFeel] || '정사이즈'}] 맞춤 멘트 자동 매핑 · 반영 중...`;
        scheduleNoteRefresh(() => {
          if (!currentGuide) return;
          if (!refreshStaffNoteChips()) renderStaffReviews();
          autoMapStaffNotesForFit(currentGuide.fitFeel || 'regular', { forceAll: false });
        });
        scheduleAutoSave(250);
      });
    });

    details.querySelector('#sizeGuideAutoMapNotesBtn')?.addEventListener('click', () => {
      if (!currentGuide) return;
      autoMapStaffNotesForFit(currentGuide.fitFeel || 'regular', { forceAll: true, advance: true });
      const status = details.querySelector('#sizeGuideStatus');
      if (status) status.textContent = `✓ [${currentKindTag()} · ${FIT_LABELS[currentGuide.fitFeel] || '정사이즈'}] 새 멘트 조합으로 변경 · 반영 중...`;
      scheduleAutoSave(250);
    });

    details.querySelector('#sizeGuideAddRowBtn').addEventListener('click', () => {
      if (!currentGuide) return;
      currentGuide.rows = [...collectRows(), { size: '', usual: '', body: '' }];
      renderRows();
      const last = details.querySelector('#sizeGuideRows .size-guide-table-row:last-child .sg-in-size');
      if (last) last.focus();
    });

    details.querySelector('#sizeGuideShowAllStaff').addEventListener('change', (e) => {
      if (currentGuide) currentGuide.staffReviews = collectStaffReviews();
      showAllStaff = e.target.checked === true;
      renderStaffReviews();
    });

    details.querySelector('#addStaffProfileBtn').addEventListener('click', () => {
      currentStaffProfiles = [...collectStaffProfiles(), {
        id: 'staff-' + Date.now().toString(36),
        label: '',
        gender: 'women',
        height: '',
        weight: '',
        usualTop: '',
        usualBottom: '',
      }];
      renderStaffProfilesEditor();
    });

    details.querySelector('#saveStaffProfilesBtn').addEventListener('click', saveStaffProfilesNow);
    details.querySelector('#sizeGuideSaveBtn').addEventListener('click', () => { cancelAutoSave(); saveGuide({}); });
    details.querySelector('#sizeGuideResetBtn').addEventListener('click', () => { cancelAutoSave(); saveGuide({ reset: true }); });
    ['#sizeGuideMannequinInput', '#sizeGuideUsualHeaderInput', '#sizeGuideTipInput'].forEach((sel) => {
      details.querySelector(sel)?.addEventListener('input', () => scheduleAutoSave(700));
    });
    details.addEventListener('toggle', () => {
      const pill = details.querySelector('.size-guide-edit-pill');
      if (pill) pill.textContent = details.open ? '접기 ▴' : '펼치기 ▾';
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
    const curSeason = currentGuide.season || 'spring_fall';
    panel.querySelectorAll('.size-guide-season-btn').forEach((btn) => {
      const active = btn.dataset.season === curSeason;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    const lockChk = panel.querySelector('#sizeGuideSeasonLock');
    if (lockChk) lockChk.checked = Boolean(readLockedSeason());
    const bottomRow = panel.querySelector('#sizeGuideBottomStyleRow');
    if (bottomRow) {
      const isBottom = currentGuide.kind === 'bottom';
      bottomRow.hidden = !isBottom;
      if (isBottom) {
        const curStyle = currentGuide.bottomStyle || 'straight';
        bottomRow.querySelectorAll('.size-guide-bottom-style-btn').forEach((btn) => {
          const active = btn.dataset.bottomStyle === curStyle;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      }
    }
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
          scheduleAutoSave(300);
        }
      });
    });
    rowsWrap.querySelectorAll('.sg-in-size, .sg-in-usual, .sg-in-body').forEach((inp) => {
      inp.addEventListener('input', () => scheduleAutoSave(700));
    });
  }

  function renderStaffProfilesEditor() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return;
    const wrap = panel.querySelector('#staffProfilesList');
    wrap.innerHTML = `
      <div class="staff-profile-head">
        <span>호칭</span><span>성별</span><span>키(cm)</span><span>몸무게(kg)</span><span>평소 상의</span><span>평소 하의</span><span></span>
      </div>
      ${currentStaffProfiles.map((p, i) => `
        <div class="staff-profile-row" data-profile-idx="${i}" data-profile-id="${esc(p.id)}">
          <input type="text" class="sp-label" value="${esc(p.label)}" maxlength="24" placeholder="남매니저">
          <select class="sp-gender" aria-label="성별">
            <option value="men"${p.gender === 'men' ? ' selected' : ''}>남성</option>
            <option value="women"${p.gender === 'women' ? ' selected' : ''}>여성</option>
            <option value="unisex"${p.gender === 'unisex' ? ' selected' : ''}>공용</option>
          </select>
          <input type="text" class="sp-height" value="${esc(p.height)}" maxlength="12" placeholder="178">
          <input type="text" class="sp-weight" value="${esc(p.weight)}" maxlength="12" placeholder="76">
          <input type="text" class="sp-top" value="${esc(p.usualTop)}" maxlength="24" placeholder="100~105">
          <input type="text" class="sp-bottom" value="${esc(p.usualBottom)}" maxlength="24" placeholder="32인치">
          <button type="button" class="secondary sp-del" title="삭제" aria-label="직원 삭제">×</button>
        </div>
      `).join('')}
    `;
    wrap.querySelectorAll('.sp-del').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.closest('.staff-profile-row')?.dataset.profileIdx);
        const list = collectStaffProfiles();
        if (list.length <= 1) return;
        list.splice(idx, 1);
        currentStaffProfiles = list;
        renderStaffProfilesEditor();
      });
    });
  }

  function collectStaffProfiles() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return currentStaffProfiles;
    return Array.from(panel.querySelectorAll('.staff-profile-row')).map((row, idx) => ({
      id: row.dataset.profileId || `staff-${idx + 1}`,
      label: row.querySelector('.sp-label')?.value?.trim() || '',
      gender: row.querySelector('.sp-gender')?.value || 'unisex',
      height: row.querySelector('.sp-height')?.value?.trim() || '',
      weight: row.querySelector('.sp-weight')?.value?.trim() || '',
      usualTop: row.querySelector('.sp-top')?.value?.trim() || '',
      usualBottom: row.querySelector('.sp-bottom')?.value?.trim() || '',
    }));
  }

  async function saveStaffProfilesNow() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return;
    const status = panel.querySelector('#staffProfilesStatus');
    const profiles = collectStaffProfiles().filter((p) => p.label);
    if (!profiles.length) {
      status.textContent = '최소 1명 이상의 이름을 입력해 주세요.';
      return;
    }
    status.textContent = '프로필 저장 중...';
    try {
      const res = await fetch('/api/store-staff-profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profiles }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '저장하지 못했습니다.');
      currentStaffProfiles = data.staffProfiles || profiles;
      renderStaffProfilesEditor();
      renderStaffReviews();
      status.textContent = '기본 프로필 저장 완료 (전 상품 공용)';
    } catch (err) {
      status.textContent = err.message || '저장 오류';
    }
  }

  function mergedStaffItems() {
    const savedList = Array.isArray(currentGuide?.staffReviews) ? currentGuide.staffReviews : [];
    const byId = new Map(savedList.map((s) => [s.id || s.label, s]));
    const isBottom = currentGuide?.kind === 'bottom';
    const prodGender = currentGuide?.gender || 'unisex';
    const result = [];

    for (const p of currentStaffProfiles) {
      const saved = byId.get(p.id) || byId.get(p.label);
      const genderMatch = showAllStaff || prodGender === 'unisex' || p.gender === 'unisex' || p.gender === prodGender;
      if (!genderMatch) continue;
      const defaultUsual = isBottom ? (p.usualBottom || p.usualTop) : (p.usualTop || p.usualBottom);
      result.push({
        id: p.id,
        label: p.label,
        gender: p.gender,
        height: p.height || saved?.height || '',
        weight: p.weight || saved?.weight || '',
        usual: defaultUsual || saved?.usual || '',
        wornSize: saved?.wornSize || '',
        note: saved?.note || '',
        enabled: saved?.enabled === true,
      });
    }
    return result;
  }

  function renderStaffReviews() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return;
    const wrap = panel.querySelector('#sizeGuideStaffReviews');
    if (!currentGuide) {
      wrap.innerHTML = '<p class="note">상품을 수집하면 성별에 맞는 매장 스태프가 표시됩니다.</p>';
      return;
    }
    const items = mergedStaffItems();
    if (!items.length) {
      wrap.innerHTML = '<p class="note">표시할 스태프가 없습니다. 위 <b>전체 직원 보기</b>를 누르거나 기본 프로필을 추가해 주세요.</p>';
      return;
    }
    const sizes = currentProductSizes.length ? currentProductSizes : (currentGuide.rows || []).map((r) => r.size).filter(Boolean);
    wrap.innerHTML = items.map((s, i) => {
      const specParts = [];
      if (s.height) specParts.push(`${s.height}cm`);
      if (s.weight) specParts.push(`${s.weight}kg`);
      if (s.usual) specParts.push(`평소 ${s.usual}`);
      const specText = specParts.length ? specParts.join(' · ') : '키·몸무게 미입력 (위 ⚙️ 설정에서 1회 입력)';
      const sizeBtns = sizes.slice(0, 8).map((sz) =>
        `<button type="button" class="secondary sr-size-pill${s.wornSize === sz ? ' is-active' : ''}" data-size="${esc(sz)}">${esc(sz)}</button>`
      ).join('');
      const activeFitNotes = notesForFit(currentGuide.fitFeel || 'regular');
      const noteChips = activeFitNotes.map((p) =>
        `<button type="button" class="secondary sr-note-chip${s.note === p.text ? ' is-active' : ''}" data-note="${esc(p.text)}" title="${esc(p.text)}">${esc(p.label)}</button>`
      ).join('');
      return `
        <div class="staff-review-card${s.enabled ? ' is-checked' : ''}" data-sr-idx="${i}" data-sr-id="${esc(s.id)}" data-sr-label="${esc(s.label)}" data-sr-gender="${esc(s.gender)}" data-sr-height="${esc(s.height)}" data-sr-weight="${esc(s.weight)}" data-sr-usual="${esc(s.usual)}">
          <div class="staff-review-head">
            <label class="staff-review-check">
              <input type="checkbox" class="sr-enabled"${s.enabled ? ' checked' : ''}>
              <img src="/smartstore-template/${esc(staffAvatarFile(s, i))}?v=3" alt="" aria-hidden="true" style="width:28px;height:28px;border-radius:50%;object-fit:cover;object-position:center 18%;border:1px solid #d4c7b4;flex-shrink:0;">
              <strong>${esc(s.label)}</strong>
              <span class="sr-gender-tag">${esc(GENDER_LABELS[s.gender] || '공용')}</span>
            </label>
            <span class="staff-review-specs">${esc(specText)}</span>
          </div>
          <div class="staff-review-controls">
            <div class="sr-size-row">
              <span class="sr-sub-label">착용 사이즈</span>
              <div class="sr-size-pills">${sizeBtns}</div>
              <input type="text" class="sr-worn-size" value="${esc(s.wornSize)}" maxlength="24" placeholder="직접 입력(예: L)">
            </div>
            <div class="sr-note-row">
              <div class="sr-note-chips">${noteChips}</div>
              <input type="text" class="sr-note" value="${esc(s.note)}" maxlength="120" placeholder="착용 소감 한 줄 (예: 품이 적당히 여유롭게 맞아요.)">
            </div>
          </div>
        </div>
      `;
    }).join('');

    wrap.querySelectorAll('.staff-review-card').forEach((card) => {
      const cb = card.querySelector('.sr-enabled');
      const sizeInput = card.querySelector('.sr-worn-size');
      const noteInput = card.querySelector('.sr-note');
      const syncCardState = () => card.classList.toggle('is-checked', cb.checked);
      cb.addEventListener('change', () => {
        if (cb.checked) {
          if (!sizeInput.value.trim()) {
            const guessed = matchUsualSize(card.dataset.srUsual, sizes);
            if (guessed) {
              sizeInput.value = guessed;
              card.querySelectorAll('.sr-size-pill').forEach((b) => b.classList.toggle('is-active', b.dataset.size === guessed));
            }
          }
          if (!noteInput.value.trim()) {
            const fitNotes = notesForFit(currentGuide?.fitFeel || 'regular');
            const idx = Number(card.dataset.srIdx) || 0;
            if (fitNotes.length) {
              const seed = (styleNoteSeed(currentStyle) + noteShuffleOffset) % fitNotes.length;
              noteInput.value = fitNotes[(seed + idx * 2) % fitNotes.length].text;
              card.querySelectorAll('.sr-note-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.note === noteInput.value));
            }
          }
        }
        syncCardState();
        scheduleAutoSave(250);
      });

      card.querySelectorAll('.sr-size-pill').forEach((pill) => {
        pill.addEventListener('click', () => {
          sizeInput.value = pill.dataset.size;
          card.querySelectorAll('.sr-size-pill').forEach((b) => b.classList.toggle('is-active', b === pill));
          cb.checked = true;
          if (!noteInput.value.trim()) {
            const fitNotes = notesForFit(currentGuide?.fitFeel || 'regular');
            const idx = Number(card.dataset.srIdx) || 0;
            if (fitNotes.length) {
              const seed = (styleNoteSeed(currentStyle) + noteShuffleOffset) % fitNotes.length;
              noteInput.value = fitNotes[(seed + idx * 2) % fitNotes.length].text;
              card.querySelectorAll('.sr-note-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.note === noteInput.value));
            }
          }
          syncCardState();
          scheduleAutoSave(250);
        });
      });
      sizeInput.addEventListener('input', () => {
        const val = sizeInput.value.trim();
        card.querySelectorAll('.sr-size-pill').forEach((b) => b.classList.toggle('is-active', b.dataset.size === val));
        if (val && !cb.checked) {
          cb.checked = true;
          syncCardState();
        }
        scheduleAutoSave(700);
      });
      noteInput.addEventListener('input', () => {
        const val = noteInput.value.trim();
        card.querySelectorAll('.sr-note-chip').forEach((b) => b.classList.toggle('is-active', b.dataset.note === val));
        scheduleAutoSave(700);
      });
      card.querySelectorAll('.sr-note-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          noteInput.value = chip.dataset.note;
          card.querySelectorAll('.sr-note-chip').forEach((b) => b.classList.toggle('is-active', b === chip));
          if (sizeInput.value.trim()) {
            cb.checked = true;
            syncCardState();
          }
          scheduleAutoSave(250);
        });
      });
    });
  }

  function refreshStaffNoteChips() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel || !currentGuide) return false;
    const cards = Array.from(panel.querySelectorAll('.staff-review-card'));
    if (!cards.length) return false;
    const activeFitNotes = notesForFit(currentGuide.fitFeel || 'regular');
    cards.forEach((card) => {
      const chipsWrap = card.querySelector('.sr-note-chips');
      const noteInput = card.querySelector('.sr-note');
      const sizeInput = card.querySelector('.sr-worn-size');
      const cb = card.querySelector('.sr-enabled');
      if (!chipsWrap || !noteInput) return;
      const curNote = noteInput.value || '';
      chipsWrap.innerHTML = activeFitNotes.map((p) =>
        `<button type="button" class="secondary sr-note-chip${curNote === p.text ? ' is-active' : ''}" data-note="${esc(p.text)}" title="${esc(p.text)}">${esc(p.label)}</button>`
      ).join('');
      chipsWrap.querySelectorAll('.sr-note-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          noteInput.value = chip.dataset.note;
          chipsWrap.querySelectorAll('.sr-note-chip').forEach((b) => b.classList.toggle('is-active', b === chip));
          if (sizeInput?.value.trim() && cb) {
            cb.checked = true;
            card.classList.toggle('is-checked', true);
          }
          scheduleAutoSave(250);
        });
      });
    });
    return true;
  }

  function collectStaffReviews() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel) return currentGuide?.staffReviews || [];
    const visibleCards = Array.from(panel.querySelectorAll('.staff-review-card'));
    const visibleIds = new Set();
    const collected = visibleCards.map((card) => {
      const id = card.dataset.srId || '';
      visibleIds.add(id);
      return {
        id,
        label: card.dataset.srLabel || '',
        gender: card.dataset.srGender || 'unisex',
        height: card.dataset.srHeight || '',
        weight: card.dataset.srWeight || '',
        usual: card.dataset.srUsual || '',
        wornSize: card.querySelector('.sr-worn-size')?.value?.trim() || '',
        note: card.querySelector('.sr-note')?.value?.trim() || '',
        enabled: card.querySelector('.sr-enabled')?.checked === true,
      };
    });
    // 상품 성별이 공용일 때만 숨겨진 항목 보존 (남성/여성 전용 상품은 해당 성별만 유지)
    const prodGender = currentGuide?.gender || 'unisex';
    const preserved = prodGender === 'unisex'
      ? (currentGuide?.staffReviews || []).filter((s) => s.id && !visibleIds.has(s.id) && s.enabled && s.wornSize)
      : [];
    return [...collected, ...preserved];
  }

  function updateBadge() {
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel || !currentGuide) return;
    const badge = panel.querySelector('#sizeGuideBadge');
    if (!badge) return;
    const fitText = FIT_LABELS[currentGuide.fitFeel] || '정사이즈';
    const activeStaffCount = (currentGuide.staffReviews || []).filter((s) => s.enabled && (s.wornSize || s.note)).length;
    if (!currentGuide.eligible && !currentGuide.enabled) {
      badge.textContent = '자동 숨김 (잡화·단일)';
      badge.className = 'size-guide-badge is-off';
    } else if (currentGuide.enabled) {
      badge.textContent = `ON · ${fitText} · ${(currentGuide.rows || []).length}개${activeStaffCount ? ` · 스태프 ${activeStaffCount}명` : ''}${currentGuide.customized ? ' (수정됨)' : ''}`;
      badge.className = 'size-guide-badge is-on';
    } else {
      badge.textContent = 'OFF · 숨김';
      badge.className = 'size-guide-badge is-off';
    }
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

    renderStaffProfilesEditor();

    if (!currentGuide) {
      badge.textContent = '상품 수집 대기';
      badge.className = 'size-guide-badge';
      toggle.checked = false;
      toggle.disabled = true;
      mannequinInput.value = '';
      usualHeaderInput.value = '';
      tipInput.value = '';
      renderRows();
      renderStaffReviews();
      return;
    }

    toggle.disabled = false;
    toggle.checked = currentGuide.enabled === true;
    updateBadge();

    syncFitButtons();
    mannequinInput.value = typeof currentGuide.mannequinNote === 'string' ? currentGuide.mannequinNote : (defaultMannequinNote || '');
    usualHeaderInput.value = currentGuide.usualHeader || '평소 호수';
    renderRows();
    renderStaffReviews();

    chipsWrap.innerHTML = currentPresets.map((p) =>
      `<button type="button" class="secondary size-guide-chip" data-preset-id="${esc(p.id)}">${esc(p.label)}</button>`
    ).join('');
    chipsWrap.querySelectorAll('.size-guide-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = currentPresets.find((p) => p.id === btn.dataset.presetId);
        if (found) {
          tipInput.value = found.text;
          scheduleAutoSave(250);
        }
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

  async function saveGuide({ reset = false, enabledOnly = false, silent = false } = {}) {
    flushPendingNoteRefresh();
    const panel = document.getElementById('sizeGuidePanel');
    if (!panel || !currentStyle || !currentGuide) return;
    if (saveInFlight) {
      if (silent) {
        saveQueued = true;
        return;
      }
      cancelAutoSave();
    }
    const targetStyle = currentStyle;
    const targetSourceUrl = currentSourceUrl;
    const reqGen = editGeneration;
    const statusEl = panel.querySelector('#sizeGuideStatus');
    const toggle = panel.querySelector('#sizeGuideEnabledToggle');
    const tipInput = panel.querySelector('#sizeGuideTipInput');
    const mannequinInput = panel.querySelector('#sizeGuideMannequinInput');
    const usualHeaderInput = panel.querySelector('#sizeGuideUsualHeaderInput');
    statusEl.textContent = reset ? '초기화 중...' : (silent ? '자동 반영 중...' : '저장 중...');
    saveInFlight = true;
    try {
      const cleanedRows = (enabledOnly ? currentGuide.rows : collectRows()).filter((r) => r.size);
      const staffReviews = enabledOnly ? (currentGuide.staffReviews || []) : collectStaffReviews();
      const body = reset
        ? { style: targetStyle, sourceUrl: targetSourceUrl, reset: true }
        : {
            style: targetStyle,
            sourceUrl: targetSourceUrl,
            enabled: toggle.checked === true,
            fitFeel: currentGuide.fitFeel || 'regular',
            season: currentGuide.season || 'spring_fall',
            ...(currentGuide.kind === 'bottom' ? { bottomStyle: currentGuide.bottomStyle || 'straight' } : {}),
            usualHeader: enabledOnly ? currentGuide.usualHeader : (usualHeaderInput.value || '').trim(),
            mannequinNote: enabledOnly ? currentGuide.mannequinNote : (mannequinInput.value || '').trim(),
            rows: cleanedRows,
            staffReviews,
            managerTip: enabledOnly ? currentGuide.managerTip : (tipInput.value || '').trim(),
            ...(silent ? { silent: true } : {}),
          };
      const res = await fetch('/api/smartstore-size-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '저장하지 못했습니다.');
      if (targetStyle !== currentStyle || targetSourceUrl !== currentSourceUrl) return;
      if (silent && reqGen !== editGeneration) {
        saveQueued = true;
        return;
      }
      currentGuide = data.guide;
      if (silent) {
        updateBadge();
        syncFitButtons();
      } else {
        renderPanel();
      }
      reloadDetailPreviewIframe();
      document.dispatchEvent(new CustomEvent('smartstore-size-guide-updated', { detail: { style: currentStyle } }));
      statusEl.textContent = reset
        ? '기본값으로 초기화했습니다.'
        : (silent
            ? (currentGuide.enabled ? '✓ 자동 반영 완료 · 미리보기·SEO 갱신됨' : '✓ 숨김 자동 반영됨')
            : (currentGuide.enabled ? '저장 완료 · 미리보기·SEO 반영됨' : '숨김 저장 · 미리보기·SEO 반영됨'));
    } catch (err) {
      statusEl.textContent = err.message || '저장 오류';
    } finally {
      saveInFlight = false;
      if (saveQueued && currentStyle === targetStyle && currentSourceUrl === targetSourceUrl) {
        saveQueued = false;
        saveGuide({ silent: true });
      }
    }
  }

  async function loadGuide(force = false) {
    if (loading) return;
    if (!force && currentGuide && Date.now() - lastLoadedAt < 1500) return;
    loading = true;
    try {
      const res = await fetch('/api/smartstore-size-guide');
      if (!res.ok) return;
      lastLoadedAt = Date.now();
      const data = await res.json();
      currentPresets = Array.isArray(data.presets) ? data.presets : currentPresets;
      currentStaffProfiles = Array.isArray(data.staffProfiles) ? data.staffProfiles : currentStaffProfiles;
      currentStaffNotePresets = Array.isArray(data.staffNotePresets) ? data.staffNotePresets : currentStaffNotePresets;
      if (data.staffFitNotesByFit && typeof data.staffFitNotesByFit === 'object') {
        currentStaffFitNotesByFit = data.staffFitNotesByFit;
      }
      if (data.staffFitNotesByKind && typeof data.staffFitNotesByKind === 'object') {
        currentStaffFitNotesByKind = data.staffFitNotesByKind;
      }
      if (data.staffSeasonNotesByKind && typeof data.staffSeasonNotesByKind === 'object') {
        currentStaffSeasonNotesByKind = data.staffSeasonNotesByKind;
      }
      if (!data.hasProduct) {
        cancelAutoSave();
        currentStyle = '';
        currentSourceUrl = '';
        currentProductSizes = [];
        defaultMannequinNote = '';
        currentGuide = null;
        renderPanel();
      } else if (force || data.style !== currentStyle || data.sourceUrl !== currentSourceUrl || !currentGuide) {
        cancelAutoSave();
        if (data.style !== currentStyle) {
          showAllStaff = false;
          const allChk = document.getElementById('sizeGuideShowAllStaff');
          if (allChk) allChk.checked = false;
        }
        currentStyle = data.style || '';
        currentSourceUrl = data.sourceUrl || '';
        currentProductSizes = Array.isArray(data.productSizes) ? data.productSizes : [];
        defaultMannequinNote = data.defaultMannequinNote || '';
        currentGuide = data.guide || null;
        const locked = readLockedSeason();
        if (currentGuide && locked && !currentGuide.customized && currentGuide.season !== locked) {
          currentGuide.season = locked;
        }
        renderPanel();
        if (currentGuide && locked && !currentGuide.customized) {
          autoMapStaffNotesForFit(currentGuide.fitFeel || 'regular', { forceAll: false });
        }
      }
    } catch {
    } finally {
      loading = false;
    }
  }

  function init() {
    mountPanel();
    loadGuide(true);

    document.addEventListener('register-state', (e) => {
      if (document.body?.dataset?.channel !== 'smartstore') return;
      const nextStyle = e.detail?.productStyle || '';
      if (nextStyle && nextStyle !== currentStyle) loadGuide(true);
      else if (!nextStyle && currentStyle) loadGuide(true);
    });

    const previewEl = document.getElementById('detailPreview');
    if (previewEl) {
      new MutationObserver(() => {
        if (document.body?.dataset?.channel === 'smartstore') loadGuide(false);
      }).observe(previewEl, { childList: true });
    }
    const styleEl = document.getElementById('style');
    if (styleEl) {
      styleEl.addEventListener('change', () => {
        if (document.body?.dataset?.channel === 'smartstore') setTimeout(() => loadGuide(true), 400);
      });
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && document.body?.dataset?.channel === 'smartstore') loadGuide(false);
    });
    if (document.body) {
      new MutationObserver(() => {
        if (document.body.dataset.channel === 'smartstore') loadGuide(false);
      }).observe(document.body, { attributes: true, attributeFilter: ['data-channel'] });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
