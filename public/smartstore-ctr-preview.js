(() => {
  const CORE_KIND_RE = /맨투맨|스웨트셔츠|스웻셔츠|후드티|후드집업|후드|후디|가디건|카디건|니트|스웨터|티셔츠|반팔티|긴팔티|카라티|폴로티|셔츠|남방|블라우스|패딩|점퍼|블루종|바람막이|윈드브레이커|자켓|재킷|코트|조끼|베스트|후리스|플리스|바지|팬츠|슬랙스|청바지|데님|반바지|쇼츠|조거|카고|레깅스|내의|발열내의|히트텍|원피스|스커트|치마|벨트|허리띠|머플러|목도리|양말|모자|드로즈|트렁크|런닝|나시|탱크탑|아우터|트레이닝/;
  const GENDER_RE = /남자|남성|여자|여성|남녀공용|공용|커플|유니섹스/;
  const FORBIDDEN_CTR_RE = /최저가|특가|할인|세일|쿠폰|무료\s*배송|당일\s*발송|사은품|증정|1\+1|초특가|인기\s*폭발|주문\s*폭주|정품|백화점\s*정품/i;

  function splitByCodePoints(text, limit = 22) {
    const chars = [...String(text || '').trim()];
    return {
      head: chars.slice(0, limit).join(''),
      tail: chars.slice(limit).join(''),
      length: chars.length,
    };
  }

  function findDuplicateTokens(title) {
    const tokens = String(title || '')
      .normalize('NFKC')
      .replace(/[[\](){},./|·+]/g, ' ')
      .split(/\s+/)
      .map(t => t.trim().toLowerCase())
      .filter(t => t.length >= 2 && !/^\d+$/.test(t));
    const seen = new Set();
    const dups = [];
    for (const t of tokens) {
      if (seen.has(t) && !dups.includes(t)) dups.push(t);
      seen.add(t);
    }
    return dups;
  }

  function detectOffSeasonWord(title, month) {
    const t = String(title || '');
    const m = Number(month) || (new Date().getMonth() + 1);
    if ([11, 12, 1, 2].includes(m)) {
      const hit = t.match(/여름|썸머|반팔|냉감|린넨|나시|민소매/);
      if (hit) return `겨울철 비시즌어('${hit[0]}') 포함`;
      if (/(?:^|\s)가을(?:\s|$)/.test(t) && !/겨울|기모|패딩|후리스|발열/.test(t)) {
        return `겨울철 단독 '가을' 표기 — 시즌어 점검`;
      }
    } else if ([6, 7, 8].includes(m)) {
      const hit = t.match(/겨울|한겨울|기모|패딩|후리스|플리스|발열|오리털|구스다운/);
      if (hit) return `여름철 비시즌어('${hit[0]}') 포함`;
    }
    return '';
  }

  function auditSmartstoreCtr({ title = '', gender = '', price = 0, hasImage = false, month = new Date().getMonth() + 1 } = {}) {
    const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
    const { head, tail, length } = splitByCodePoints(cleanTitle, 22);

    // 1) 앞 22자 핵심 구매어(성별 + 품목어) 포함 여부
    const hasGenderInHead = GENDER_RE.test(head);
    const hasKindInHead = CORE_KIND_RE.test(head);
    const missingHead = [];
    if (!hasGenderInHead) missingHead.push(gender ? `성별(${gender})` : '성별');
    if (!hasKindInHead) missingHead.push('핵심 품목어');
    const checkFront22 = !cleanTitle
      ? { ok: false, level: 'warn', label: '앞 22자 핵심어', detail: '상품명을 입력하면 앞 22자 노출 구간을 검사합니다.' }
      : (missingHead.length === 0
        ? { ok: true, level: 'good', label: '앞 22자 핵심어', detail: '성별 + 핵심 품목어가 모바일 첫 노출(22자) 안에 배치됨' }
        : { ok: false, level: 'warn', label: '앞 22자 핵심어', detail: `앞 22자 내 ${missingHead.join('·')} 누락 — 모바일 목록에서 잘릴 수 있음` });

    // 2) 상품명 적정 길이 (27~39자 권장)
    let checkLength;
    if (!cleanTitle) {
      checkLength = { ok: false, level: 'warn', label: '상품명 길이', detail: '27~39자 권장' };
    } else if (length < 22) {
      checkLength = { ok: false, level: 'warn', label: '상품명 길이', detail: `${length}자 (다소 짧음 · 27~39자 권장, 보조 검색어 보강 가능)` };
    } else if (length > 39) {
      checkLength = { ok: false, level: 'error', label: '상품명 길이', detail: `${length}자 (39자 초과 · 27~39자 이내로 압축 권장)` };
    } else if (length < 27) {
      checkLength = { ok: true, level: 'good', label: '상품명 길이', detail: `${length}자 (간결함 · 필요 시 보조어 1개 추가 가능)` };
    } else {
      checkLength = { ok: true, level: 'good', label: '상품명 길이', detail: `${length}자 (스마트스토어 최적 27~39자 범위)` };
    }

    // 3) 금지어 · 중복 단어 · 비시즌어 점검
    const forbiddenMatch = cleanTitle.match(FORBIDDEN_CTR_RE);
    const duplicates = findDuplicateTokens(cleanTitle);
    const offSeason = detectOffSeasonWord(cleanTitle, month);
    const cleanIssues = [];
    if (forbiddenMatch) cleanIssues.push(`금지·홍보어('${forbiddenMatch[0]}')`);
    if (duplicates.length) cleanIssues.push(`중복 단어(${duplicates.join(', ')})`);
    if (offSeason) cleanIssues.push(offSeason);
    const checkClean = !cleanTitle
      ? { ok: true, level: 'good', label: '중복·금지·시즌', detail: '입력 대기 중' }
      : (cleanIssues.length === 0
        ? { ok: true, level: 'good', label: '중복·금지·시즌', detail: '금지어·중복어·비시즌어 없음' }
        : { ok: false, level: forbiddenMatch ? 'error' : 'warn', label: '중복·금지·시즌', detail: cleanIssues.join(' · ') });

    // 4) 대표이미지 3:4 썸네일 준비 여부
    const checkImage = hasImage
      ? { ok: true, level: 'good', label: '대표 썸네일 (3:4)', detail: '3:4 비율 크롭 확인 — 인물 머리·옷 밑단 잘림 여부 체크' }
      : { ok: false, level: 'warn', label: '대표 썸네일 (3:4)', detail: '대표이미지가 아직 준비되지 않았습니다.' };

    const checks = [checkFront22, checkLength, checkClean, checkImage];
    const passCount = checks.filter(c => c.ok).length;
    const hasError = checks.some(c => c.level === 'error');
    const status = hasError ? 'error' : (passCount === checks.length ? 'good' : 'warn');

    return {
      title: cleanTitle,
      head,
      tail,
      length,
      price: Math.max(0, Number(price) || 0),
      checks,
      passCount,
      totalCount: checks.length,
      status,
    };
  }

  // 단위 테스트용 순수 함수 노출
  globalThis.__smartstoreCtrAudit = auditSmartstoreCtr;

  if (typeof document === 'undefined') return;

  const titlePanel = document.getElementById('smartstoreTitlePanel');
  const nameInput = document.getElementById('smartstoreName');
  if (!titlePanel || !nameInput) return;

  const wrapper = document.createElement('details');
  wrapper.id = 'smartstoreCtrPreview';
  wrapper.className = 'ss-ctr-panel';
  wrapper.open = false;
  wrapper.innerHTML = `
    <summary class="ss-ctr-summary">
      <span class="ss-ctr-title">📱 네이버 모바일 검색카드 1초 미리보기 (CTR 검수)</span>
      <span id="ssCtrSummaryBadge" class="ss-ctr-badge" data-status="warn">확인 중…</span>
    </summary>
    <div class="ss-ctr-body">
      <div class="ss-ctr-preview-col">
        <div class="ss-ctr-mode-bar" role="group" aria-label="미리보기 보기 방식">
          <button type="button" class="ss-ctr-mode-btn is-active" data-mode="list">모바일 검색형</button>
          <button type="button" class="ss-ctr-mode-btn" data-mode="grid">2열 쇼핑홈형</button>
        </div>
        <div id="ssCtrCard" class="ss-ctr-card is-list" aria-label="네이버 모바일 쇼핑 검색카드 미리보기">
          <div class="ss-ctr-thumb-wrap">
            <img id="ssCtrThumb" class="ss-ctr-thumb" alt="모바일 검색카드 대표 썸네일" hidden>
            <div id="ssCtrThumbPlaceholder" class="ss-ctr-thumb-empty">대표사진<br>3:4 대기</div>
            <span class="ss-ctr-ratio-tag">3:4</span>
          </div>
          <div class="ss-ctr-info">
            <div id="ssCtrCardTitle" class="ss-ctr-card-title"></div>
            <div id="ssCtrCardPrice" class="ss-ctr-card-price"></div>
            <div class="ss-ctr-card-store">롯데백화점 동탄점 · 지오다노</div>
          </div>
        </div>
        <p class="ss-ctr-caption"><span class="ss-ctr-cut-legend">｜</span> 표시가 모바일 첫 노출 <strong>22자 경계선</strong>입니다.</p>
      </div>
      <div class="ss-ctr-audit-col">
        <ul id="ssCtrChecklist" class="ss-ctr-checklist"></ul>
      </div>
    </div>
  `;

  const proposalsEl = document.getElementById('smartstoreTitleProposals');
  if (proposalsEl && proposalsEl.parentNode === titlePanel) {
    proposalsEl.after(wrapper);
  } else {
    titlePanel.appendChild(wrapper);
  }

  const badgeEl = wrapper.querySelector('#ssCtrSummaryBadge');
  const cardEl = wrapper.querySelector('#ssCtrCard');
  const thumbEl = wrapper.querySelector('#ssCtrThumb');
  const thumbPlaceholderEl = wrapper.querySelector('#ssCtrThumbPlaceholder');
  const cardTitleEl = wrapper.querySelector('#ssCtrCardTitle');
  const cardPriceEl = wrapper.querySelector('#ssCtrCardPrice');
  const checklistEl = wrapper.querySelector('#ssCtrChecklist');
  const modeBtns = [...wrapper.querySelectorAll('.ss-ctr-mode-btn')];

  const mainImgEl = document.getElementById('main');
  const formEl = document.getElementById('form');
  const smartstorePriceEl = document.getElementById('smartstorePrice');

  let viewMode = 'list';
  let lastSignature = '';

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function currentPriceValue() {
    const formPrice = formEl?.elements?.consumerPrice?.value;
    const raw = formPrice || smartstorePriceEl?.value || '';
    const num = Number(String(raw).replace(/[^\d]/g, ''));
    return Number.isFinite(num) ? num : 0;
  }

  function currentGenderValue() {
    return formEl?.elements?.gender?.value || '';
  }

  function currentMainImageSrc() {
    if (!mainImgEl) return '';
    const src = mainImgEl.getAttribute('src') || '';
    if (!src || src === '#' || mainImgEl.hidden) return '';
    if (mainImgEl.complete && mainImgEl.naturalWidth === 0) return '';
    return src;
  }

  function renderPreview(force = false) {
    if (document.body?.dataset?.channel !== 'smartstore') return;
    const title = nameInput.value || '';
    const gender = currentGenderValue();
    const price = currentPriceValue();
    const imgSrc = currentMainImageSrc();
    const sig = `${viewMode}\n${title}\n${gender}\n${price}\n${imgSrc}`;
    if (!force && sig === lastSignature) return;
    lastSignature = sig;

    const result = auditSmartstoreCtr({
      title,
      gender,
      price,
      hasImage: Boolean(imgSrc),
    });

    badgeEl.dataset.status = result.status;
    badgeEl.textContent = result.status === 'good'
      ? `CTR 양호 ${result.passCount}/${result.totalCount}`
      : `점검 필요 ${result.passCount}/${result.totalCount}`;

    cardEl.classList.toggle('is-list', viewMode === 'list');
    cardEl.classList.toggle('is-grid', viewMode === 'grid');

    if (imgSrc) {
      if (thumbEl.getAttribute('src') !== imgSrc) thumbEl.src = imgSrc;
      thumbEl.hidden = false;
      thumbPlaceholderEl.hidden = true;
    } else {
      thumbEl.hidden = true;
      thumbPlaceholderEl.hidden = false;
    }

    if (!result.title) {
      cardTitleEl.innerHTML = '<span class="ss-ctr-title-empty">스마트스토어 상품명을 입력하면 모바일 노출 미리보기가 표시됩니다.</span>';
    } else if (result.tail) {
      cardTitleEl.innerHTML = `<span class="ss-ctr-title-head">${escapeHtml(result.head)}</span><span class="ss-ctr-cut-bar" title="모바일 핵심 노출 22자 경계"></span><span class="ss-ctr-title-tail">${escapeHtml(result.tail)}</span>`;
    } else {
      cardTitleEl.innerHTML = `<span class="ss-ctr-title-head">${escapeHtml(result.head)}</span>`;
    }

    cardPriceEl.innerHTML = result.price > 0
      ? `<strong>${result.price.toLocaleString()}</strong><span>원</span>`
      : '<span class="ss-ctr-price-empty">가격 미입력</span>';

    checklistEl.replaceChildren();
    for (const item of result.checks) {
      const li = document.createElement('li');
      li.className = `ss-ctr-check is-${item.level}`;
      const icon = item.level === 'good' ? '✓' : (item.level === 'error' ? '⛔' : '⚠️');
      li.innerHTML = `<span class="ss-ctr-check-icon" aria-hidden="true">${icon}</span><div class="ss-ctr-check-text"><strong>${escapeHtml(item.label)}</strong><span>${escapeHtml(item.detail)}</span></div>`;
      checklistEl.appendChild(li);
    }
  }

  for (const btn of modeBtns) {
    btn.addEventListener('click', () => {
      viewMode = btn.dataset.mode === 'grid' ? 'grid' : 'list';
      for (const b of modeBtns) b.classList.toggle('is-active', b === btn);
      renderPreview(true);
    });
  }

  nameInput.addEventListener('input', () => renderPreview());
  formEl?.elements?.consumerPrice?.addEventListener('input', () => renderPreview());
  formEl?.elements?.gender?.addEventListener('change', () => renderPreview());
  if (mainImgEl) {
    mainImgEl.addEventListener('load', () => renderPreview(true));
    mainImgEl.addEventListener('error', () => renderPreview(true));
    const mo = new MutationObserver(() => renderPreview(true));
    mo.observe(mainImgEl, { attributes: true, attributeFilter: ['src', 'hidden'] });
  }
  const bodyMo = new MutationObserver(() => renderPreview(true));
  bodyMo.observe(document.body, { attributes: true, attributeFilter: ['data-channel'] });

  // 자동 최적화 버튼·제안 클릭 등으로 JS가 .value를 직접 변경하는 경우까지 반영 (탭 숨김·롯데ON 채널에서는 유휴 실행 생략)
  setInterval(() => {
    if (document.hidden || document.body?.dataset?.channel !== 'smartstore') return;
    renderPreview();
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && document.body?.dataset?.channel === 'smartstore') renderPreview();
  });
  renderPreview(true);
})();
