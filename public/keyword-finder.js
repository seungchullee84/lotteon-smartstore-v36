(() => {
  const RECENT_KEY = 'giordano_keyword_finder_recent_v1';
  const FAV_KEY = 'giordano_keyword_finder_favs_v1';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);

  const PRESET_GROUPS = {
    top: [
      { label: '크루넥 vs 라운드니트', q: '크루넥니트, 라운드니트' },
      { label: '하프집업 vs 반집업', q: '하프집업니트, 반집업니트' },
      { label: '목넥 vs 모크넥 vs 반목', q: '목넥니트, 모크넥니트, 반목니트' },
      { label: '케이블 vs 꽈배기니트', q: '케이블니트, 꽈배기니트' },
      { label: '쭈리 vs 기모맨투맨', q: '프렌치테리, 쭈리맨투맨, 기모맨투맨' },
    ],
    outer: [
      { label: '경량패딩 vs 경량조끼', q: '경량패딩, 경량조끼, 패딩조끼' },
      { label: '숏패딩 vs 푸퍼패딩', q: '숏패딩, 푸퍼패딩, 덕다운패딩' },
      { label: '발마칸 vs 맥코트 vs 울코트', q: '발마칸코트, 맥코트, 울코트' },
      { label: '레더 vs 가죽 vs 스웨이드', q: '레더자켓, 가죽자켓, 스웨이드자켓' },
      { label: '후리스 vs 플리스집업', q: '후리스집업, 플리스집업' },
    ],
    bottom: [
      { label: '코튼바지 vs 면바지 vs 치노', q: '코튼바지, 면바지, 치노팬츠' },
      { label: '와이드 vs 일자 vs 밴딩슬랙스', q: '와이드슬랙스, 일자슬랙스, 밴딩슬랙스' },
      { label: '일자 vs 스트레이트청바지', q: '레귤러핏청바지, 일자청바지, 스트레이트청바지' },
      { label: '배럴 vs 와이드 vs 조거팬츠', q: '배럴팬츠, 와이드팬츠, 조거팬츠' },
      { label: '스웻팬츠 vs 트레이닝바지', q: '스웻팬츠, 트레이닝바지' },
    ],
    ss: [
      { label: '린넨 vs 옥스포드 vs 반팔셔츠', q: '린넨셔츠, 옥스포드셔츠, 반팔셔츠' },
      { label: '카라티 vs 폴로티 vs 피케티', q: '카라티, 폴로티, 피케티' },
      { label: '냉감 vs 쿨링 vs 린넨바지', q: '냉감바지, 쿨링바지, 린넨바지' },
      { label: '버뮤다 vs 5부 vs 면반바지', q: '버뮤다팬츠, 5부반바지, 면반바지' },
      { label: '코튼 vs 면 vs 무지반팔티', q: '코튼티셔츠, 면티셔츠, 무지반팔티' },
    ],
  };

  const state = {
    lastResult: null,
    activeItem: null,
    activeDetail: null,
    activeProduct: null,
    activePresetGroup: 'top',
    builderWords: [],
    chartMode: 'search', // 'search' (월별 추정 검색량) | 'shop' (쇼핑 클릭 추이)
    selectedKeywords: new Set(),
    insightConfigured: false,
    apparelCategories: [],
    insightCache: new Map(),
    insightRequestSeq: 0,
    toastTimer: null,
  };

  function formatCompactVolume(n) {
    const v = Math.round(Number(n) || 0);
    if (v >= 10000) return `${(v / 10000).toFixed(v >= 100000 ? 0 : 1)}만`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}천`;
    return String(v);
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label || `복사 완료: ${text}`);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(label || `복사 완료: ${text}`);
    }
  }

  function loadRecent() {
    try {
      const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      return [];
    }
  }

  function saveRecent(query) {
    const clean = String(query || '').trim();
    if (!clean) return;
    const prev = loadRecent().filter((q) => q !== clean);
    const next = [clean, ...prev].slice(0, 12);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch {}
    renderRecent();
  }

  function renderRecent() {
    const list = loadRecent();
    const wrap = $('recentWrap');
    const container = $('recentList');
    container.textContent = '';
    if (!list.length) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    for (const q of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'is-chip';
      btn.textContent = q;
      btn.addEventListener('click', () => {
        $('keywordInput').value = q;
        updateClearBtn();
        runLookup(q);
      });
      container.appendChild(btn);
    }
  }

  // 즐겨찾기 비교 조합 로드/저장/렌더링
  function loadFavorites() {
    try {
      const parsed = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
    } catch {
      return [];
    }
  }

  function saveFavorites(list) {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(list.slice(0, 20))); } catch {}
    $('favCountBadge').textContent = String(list.length);
  }

  function addFavoriteQuery(rawQuery) {
    const clean = String(rawQuery || '').trim();
    if (!clean) {
      showToast('저장할 비교 키워드를 먼저 입력해 주세요.');
      return;
    }
    const list = loadFavorites();
    if (list.includes(clean)) {
      showToast('이미 즐겨찾기에 저장된 조합입니다.');
      return;
    }
    const next = [clean, ...list].slice(0, 20);
    saveFavorites(next);
    state.activePresetGroup = 'fav';
    renderPresetChips();
    showToast(`즐겨찾기 저장 완료: ${clean}`);
  }

  function renderPresetChips() {
    const favs = loadFavorites();
    $('favCountBadge').textContent = String(favs.length);
    for (const tab of document.querySelectorAll('.is-ptab')) {
      tab.classList.toggle('is-ptab-active', tab.dataset.group === state.activePresetGroup);
    }
    const wrap = $('presetChipList');
    wrap.textContent = '';

    if (state.activePresetGroup === 'fav') {
      if (!favs.length) {
        const empty = document.createElement('span');
        empty.style.fontSize = '12px';
        empty.style.color = '#64748b';
        empty.textContent = '저장된 비교 조합이 없습니다. 키워드 입력 후 우측 [★ 저장]을 눌러 추가하세요.';
        wrap.appendChild(empty);
        return;
      }
      for (const q of favs) {
        const chip = document.createElement('span');
        chip.className = 'is-chip is-fav-chip';
        const txt = document.createElement('span');
        txt.textContent = q;
        txt.addEventListener('click', () => {
          $('keywordInput').value = q;
          updateClearBtn();
          runLookup(q);
        });
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'is-fav-del';
        del.textContent = '×';
        del.title = '즐겨찾기 삭제';
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          saveFavorites(loadFavorites().filter((x) => x !== q));
          renderPresetChips();
        });
        chip.append(txt, del);
        wrap.appendChild(chip);
      }
      return;
    }

    const items = PRESET_GROUPS[state.activePresetGroup] || [];
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'is-chip';
      btn.textContent = item.label;
      btn.title = item.q;
      btn.addEventListener('click', () => {
        $('keywordInput').value = item.q;
        updateClearBtn();
        runLookup(item.q);
      });
      wrap.appendChild(btn);
    }
  }

  // 하단 상품명 조합 바
  function addBuilderWord(word) {
    const clean = String(word || '').trim();
    if (!clean) return;
    if (state.builderWords.includes(clean)) {
      showToast(`이미 조합장에 담겨 있습니다: ${clean}`);
      return;
    }
    if (state.builderWords.length >= 8) {
      showToast('조합장에는 최대 8개까지 담을 수 있습니다.');
      return;
    }
    state.builderWords.push(clean);
    renderBuilderDock();
    showToast(`상품명 조합장에 담음: ${clean}`);
  }

  function buildComposedTitle() {
    const parts = [];
    if ($('builderBrandChk').checked) parts.push('지오다노');
    const sex = $('builderSexSel').value;
    if (sex) parts.push(sex);
    for (const w of state.builderWords) {
      if (!parts.includes(w)) parts.push(w);
    }
    const style = state.activeProduct?.style || '';
    if (style && $('builderStyleChk').checked) parts.push(style);
    return parts.join(' ').trim();
  }

  function renderBuilderDock() {
    const dock = $('builderDock');
    const hasWords = state.builderWords.length > 0;
    dock.hidden = !hasWords;
    document.body.classList.toggle('has-builder-dock', hasWords);
    if (!hasWords) return;

    const chips = $('builderChips');
    chips.textContent = '';
    for (const w of state.builderWords) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'is-bchip';
      btn.textContent = `${w} ×`;
      btn.title = '클릭하면 제거';
      btn.addEventListener('click', () => {
        state.builderWords = state.builderWords.filter((x) => x !== w);
        renderBuilderDock();
      });
      chips.appendChild(btn);
    }

    const preview = buildComposedTitle();
    const len = [...preview].length;
    $('builderPreview').textContent = preview;
    const pill = $('builderLenPill');
    if (len >= 27 && len <= 39) {
      pill.className = 'is-pill is-pill-low';
      pill.textContent = `${len}자 · 적정(27~39자)`;
    } else if (len > 39) {
      pill.className = 'is-pill is-pill-crowded';
      pill.textContent = `${len}자 · 39자 초과`;
    } else {
      pill.className = 'is-pill is-pill-main';
      pill.textContent = `${len}자`;
    }
  }

  async function refreshActiveProduct({ autoLookup = false } = {}) {
    try {
      const res = await fetch('/api/keyword-finder/active-product');
      const data = await res.json();
      if (!data.hasProduct) {
        $('activeProductBar').hidden = true;
        return;
      }
      state.activeProduct = data;
      $('activeProductName').textContent = data.label || data.style || '작업 중 상품';
      $('activeProductBar').hidden = false;
      if (data.style) {
        $('builderStyleTxt').textContent = data.style;
        $('builderStyleWrap').hidden = false;
      }
      if (data.gender === '남성') $('builderSexSel').value = '남자';
      else if (data.gender === '여성') $('builderSexSel').value = '여자';

      if (autoLookup && data.keywords?.length) {
        $('categorySelect').value = data.category || '50000000';
        const q = data.keywords.join(', ');
        $('keywordInput').value = q;
        updateClearBtn();
        runLookup(q);
      }
    } catch {}
  }

  function updateClearBtn() {
    $('clearInputBtn').hidden = !$('keywordInput').value.trim();
  }

  function setStatus(msg, type = '') {
    const el = $('statusMessage');
    el.textContent = msg || '';
    el.className = 'is-status-inline' + (type ? ` ${type}` : '');
  }

  function spacePillClass(spaceLevel) {
    if (spaceLevel === 'open') return 'is-pill is-pill-low';
    if (spaceLevel === 'mid') return 'is-pill is-pill-mid';
    return 'is-pill is-pill-high';
  }

  function tierPillClass(tier) {
    if (tier === 'golden') return 'is-pill is-pill-golden';
    if (tier === 'crowded') return 'is-pill is-pill-crowded';
    return 'is-pill is-pill-main';
  }

  function genderPillInfo(g) {
    if (!g || g.source === 'none') return null;
    if (g.source === 'api') {
      const cls = g.dominant === 'female' ? 'is-pill is-pill-female'
        : g.dominant === 'male' ? 'is-pill is-pill-male' : 'is-pill is-pill-unisex';
      return { text: g.shortLabel, cls, title: `실측: 여성 ${g.femalePct}% / 남성 ${g.malePct}%` };
    }
    const cls = g.dominant === 'female' ? 'is-pill is-pill-soft-female' : 'is-pill is-pill-soft-male';
    return { text: g.shortLabel, cls, title: '키워드 표기 기준' };
  }

  async function refreshStatus() {
    try {
      const res = await fetch('/api/keyword-finder/status');
      const data = await res.json();
      const adBadge = $('searchAdBadge');
      if (data.searchAdConfigured) {
        adBadge.className = 'is-badge is-badge-ok';
        adBadge.textContent = `검색광고 연결됨 (${data.searchAdCustomerIdMasked || 'OK'})`;
      } else {
        adBadge.className = 'is-badge is-badge-warn';
        adBadge.textContent = '검색광고 미설정';
      }
      state.insightConfigured = !!data.shoppingInsightConfigured;
      state.apparelCategories = Array.isArray(data.apparelCategories) ? data.apparelCategories : [];
      const qSel = $('catQuickSelect');
      qSel.textContent = '';
      const defOpt = document.createElement('option');
      defOpt.value = '';
      defOpt.textContent = '— 카테고리 선택 —';
      qSel.appendChild(defOpt);
      for (const cat of state.apparelCategories) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        qSel.appendChild(opt);
      }
      const inBadge = $('insightBadge');
      if (state.insightConfigured) {
        inBadge.className = 'is-badge is-badge-ok';
        inBadge.textContent = '쇼핑인사이트 연결됨';
      } else {
        inBadge.className = 'is-badge is-badge-warn';
        inBadge.textContent = '쇼핑인사이트 미설정';
      }
    } catch {
      $('searchAdBadge').textContent = 'API 상태 확인 실패';
    }
  }

  // 1) 다중 키워드 비교 탭 바
  function renderCompareBar(data) {
    const section = $('compareSection');
    const grid = $('compareGrid');
    grid.textContent = '';
    const items = data.exact || [];
    if (items.length < 2) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    const t = new Date(data.queriedAt);
    const timeStr = Number.isNaN(t.getTime()) ? '' : t.toLocaleTimeString('ko-KR');
    $('queriedMeta').textContent = `분야: ${data.category?.label || '패션의류 전체'} · ${timeStr}`;

    for (const item of items) {
      const card = document.createElement('article');
      const isActive = state.activeItem && state.activeItem.keyword === item.keyword;
      card.className = 'is-cmp-card' + (isActive ? ' is-active' : '');
      card.addEventListener('click', () => selectActiveKeyword(item));

      const top = document.createElement('div');
      top.className = 'is-cmp-top';
      const kw = document.createElement('span');
      kw.className = 'is-cmp-kw';
      kw.textContent = item.keyword;
      top.appendChild(kw);
      if (item.isTopVolume) {
        const win = document.createElement('span');
        win.className = 'is-win-pill';
        win.textContent = '검색수 1위';
        top.appendChild(win);
      }

      const vol = document.createElement('div');
      vol.className = 'is-cmp-vol';
      vol.textContent = item.total.toLocaleString();
      const unit = document.createElement('small');
      unit.textContent = '회/월';
      vol.appendChild(unit);

      const tags = document.createElement('div');
      tags.className = 'is-cmp-tags';
      const gp = genderPillInfo(item.gender);
      if (gp) {
        const p = document.createElement('span');
        p.className = gp.cls;
        p.textContent = gp.text;
        tags.appendChild(p);
      }
      if (item.shopTrend?.hasClicks) {
        const pct = item.shopTrend.changePct ?? 0;
        const p = document.createElement('span');
        p.className = 'is-pill ' + (pct >= 8 ? 'is-pill-low' : pct <= -15 ? 'is-pill-crowded' : 'is-pill-main');
        p.textContent = pct >= 8 ? `▲ +${pct}%` : pct <= -15 ? `▼ ${pct}%` : `2주 ${pct >= 0 ? '+' : ''}${pct}%`;
        tags.appendChild(p);
      }
      if (item.mainCategory?.mismatchWarning) {
        const w = document.createElement('span');
        w.className = 'is-pill is-pill-golden';
        w.textContent = '⚠ 불일치';
        tags.appendChild(w);
      }

      const foot = document.createElement('div');
      foot.className = 'is-cmp-foot';
      foot.appendChild(tags);
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'is-mini-btn';
      addBtn.textContent = '+담기';
      addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        addBuilderWord(item.keyword);
      });
      foot.appendChild(addBtn);

      card.append(top, vol, foot);
      grid.appendChild(card);
    }
  }

  // 2) 개요 대시보드 상단 KPI 렌더링
  function renderOverviewKpis(item, detail = null) {
    $('overviewSection').hidden = false;
    $('ovKeywordTitle').textContent = item.keyword;

    // 대표 카테고리 (깔끔한 3단계 배지: 검증 / 재확인 / 추정, 출처·날짜는 호버 툴팁으로)
    const catWrap = $('ovCategoryWrap');
    catWrap.textContent = '';
    const mc = item.mainCategory;
    if (mc && mc.primary) {
      const lbl = document.createElement('span');
      lbl.textContent = mc.percent !== null ? `${mc.primary} ${mc.percent}%` : mc.primary;
      if (mc.tooltip) lbl.title = mc.tooltip;
      catWrap.appendChild(lbl);
      if (mc.badge) {
        const pill = document.createElement('span');
        pill.className = 'is-pill ' + (mc.stale ? 'is-pill-stale' : mc.source === 'inferred' ? 'is-pill-est' : 'is-pill-db');
        pill.textContent = mc.badge;
        if (mc.tooltip) pill.title = mc.tooltip;
        catWrap.appendChild(pill);
      }
      if (mc.secondary) {
        const sub = document.createElement('span');
        sub.style.color = '#64748b';
        sub.style.fontWeight = '600';
        sub.textContent = `· 2순위 ${mc.secondary}`;
        catWrap.appendChild(sub);
      }
    }

    // 1클릭 네이버 쇼핑 바로가기 링크 갱신
    $('naverShopLink').href = `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(item.keyword)}`;

    const warnBanner = $('ovMismatchBanner');
    if (mc?.mismatchWarning) {
      warnBanner.textContent = `⚠ ${mc.mismatchWarning}`;
      warnBanner.hidden = false;
    } else {
      warnBanner.hidden = true;
    }

    // KPI 1: 월간 검색수
    const pcPct = item.total > 0 ? Math.round((item.pc / item.total) * 100) : 0;
    const moPct = item.total > 0 ? 100 - pcPct : 0;
    $('kpiVolume').textContent = `${item.total.toLocaleString()}회`;
    $('kpiVolumeSub').textContent = `PC ${item.pc.toLocaleString()} (${pcPct}%) · 모바일 ${item.mobile.toLocaleString()} (${moPct}%)`;

    // KPI 2: 자연노출 여유도 (상단 광고가 적을수록 무광고 진입 유리)
    const depth = item.plAvgDepth;
    const spaceLbl = item.spaceLabel || '-';
    $('kpiComp').textContent = `${spaceLbl}${depth !== null ? ` · 상단광고 ${depth}/15` : ''}`;
    const freePct = depth !== null ? Math.max(6, Math.round(((15 - Math.min(15, depth)) / 15) * 100)) : 40;
    const fill = $('kpiDepthFill');
    fill.style.width = `${freePct}%`;
    fill.style.background = item.spaceLevel === 'open' ? '#10b981' : item.spaceLevel === 'mid' ? '#f59e0b' : '#94a3b8';
    $('kpiCompSub').textContent = item.spaceLevel === 'open'
      ? '상단 광고 적음 — 무광고 자연노출 빈집 유리'
      : item.spaceLevel === 'mid'
        ? '자연노출 경쟁 보통'
        : '상단 광고 많음 — 세부 조합어 결합 권장';

    // KPI 3: 무광고 노출 점수 (100점 만점 + 세부 내역 ? 툴팁)
    $('kpiOpp').textContent = `${item.opportunityScore}점 / 100`;
    $('kpiOppSub').textContent = `${item.tierLabel} · 클릭의도 ${item.aveCtr ? `${item.aveCtr}%` : '-'}`;
    if ($('kpiOppHelp')) {
      $('kpiOppHelp').title = item.scoreBreakdown || '검색수요(45) + 빈집여유(35) + 클릭의도(10) + 2주추세(10)';
    }

    // KPI 4: 2주 추세 · 성수기
    const tr = item.shopTrend;
    if (tr?.hasClicks) {
      const pct = tr.changePct ?? 0;
      const sign = pct > 0 ? '+' : '';
      $('kpiTrend').textContent = `${pct >= 8 ? '▲' : pct <= -15 ? '▼' : '•'} ${sign}${pct}%`;
      $('kpiTrend').style.color = pct >= 8 ? '#047857' : pct <= -15 ? '#be123c' : '#0f172a';
    } else {
      $('kpiTrend').textContent = '추세 분석 중';
      $('kpiTrend').style.color = '#64748b';
    }
    const peakSearch = detail?.searchPeakMonth;
    const peakShop = detail?.peakMonth;
    if (peakSearch && peakSearch.estVolume > 0) {
      $('kpiTrendSub').textContent = `성수기 피크: ${peakSearch.period} (약 ${peakSearch.estVolume.toLocaleString()}회)`;
    } else if (peakShop) {
      $('kpiTrendSub').textContent = `성수기 피크: ${peakShop.period} (지수 ${peakShop.ratio})`;
    } else {
      $('kpiTrendSub').textContent = '최근 12개월 성수기 확인 중…';
    }
  }

  // 3) 순수 SVG 12개월 꺾은선·영역 차트 (월별 추정 검색량 / 쇼핑 클릭 추이 겸용)
  function renderMonthlyAreaChart(container, series, peakMonth, mode = 'search') {
    container.textContent = '';
    const isVol = mode === 'search' && series && series.some((s) => Number.isFinite(s.estVolume) && s.estVolume > 0);
    if (!series || !series.length) {
      const empty = document.createElement('div');
      empty.className = 'is-loading-box';
      empty.textContent = '해당 키워드의 최근 12개월 추이 데이터가 부족합니다.';
      container.appendChild(empty);
      return;
    }

    const W = 580;
    const H = 228;
    const padL = isVol ? 46 : 34;
    const padR = 22;
    const padT = 28;
    const padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const rawVals = series.map((s) => (isVol ? (s.estVolume || 0) : (s.ratio || 0)));
    const maxVal = isVol ? Math.max(...rawVals, 10) * 1.1 : Math.max(...rawVals, 100);

    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '최근 12개월 추이 차트' });
    const defs = svgEl('defs');
    const grad = svgEl('linearGradient', { id: 'isAreaGrad', x1: '0', y1: '0', x2: '0', y2: '1' });
    const strokeColor = isVol ? '#2563eb' : '#10b981';
    grad.append(
      svgEl('stop', { offset: '0%', 'stop-color': strokeColor, 'stop-opacity': '0.26' }),
      svgEl('stop', { offset: '100%', 'stop-color': strokeColor, 'stop-opacity': '0.01' })
    );
    defs.appendChild(grad);
    svg.appendChild(defs);

    const ticks = isVol ? [0, Math.round(maxVal * 0.5), Math.round(maxVal)] : [0, 50, 100];
    for (const tick of ticks) {
      const y = padT + plotH - (tick / maxVal) * plotH;
      svg.appendChild(svgEl('line', {
        x1: padL, y1: y, x2: W - padR, y2: y,
        stroke: '#e2e8f0', 'stroke-width': 1, 'stroke-dasharray': tick === 0 ? '' : '3 3',
      }));
      const lbl = svgEl('text', {
        x: padL - 7, y: y + 4, 'text-anchor': 'end',
        fill: '#94a3b8', 'font-size': 10.5, 'font-weight': 700,
      });
      lbl.textContent = isVol ? formatCompactVolume(tick) : String(tick);
      svg.appendChild(lbl);
    }

    const stepX = series.length > 1 ? plotW / (series.length - 1) : 0;
    const pts = series.map((s, i) => {
      const val = isVol ? (s.estVolume || 0) : (s.ratio || 0);
      return {
        ...s,
        val,
        x: padL + (series.length > 1 ? i * stepX : plotW / 2),
        y: padT + plotH - (val / maxVal) * plotH,
      };
    });

    const baseY = padT + plotH;
    const areaD = [
      `M ${pts[0].x} ${baseY}`,
      ...pts.map((p) => `L ${p.x} ${p.y}`),
      `L ${pts[pts.length - 1].x} ${baseY} Z`,
    ].join(' ');
    svg.appendChild(svgEl('path', { d: areaD, fill: 'url(#isAreaGrad)' }));

    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    svg.appendChild(svgEl('path', {
      d: lineD, fill: 'none', stroke: strokeColor, 'stroke-width': 2.6,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }));

    for (const p of pts) {
      const isPeak = peakMonth && p.period === peakMonth.period;
      const circle = svgEl('circle', {
        cx: p.x, cy: p.y, r: isPeak ? 5.5 : 3.6,
        fill: isPeak ? strokeColor : '#ffffff',
        stroke: strokeColor, 'stroke-width': isPeak ? 2.5 : 2,
      });
      const title = svgEl('title');
      title.textContent = isVol
        ? `${p.period}: 약 ${p.val.toLocaleString()}회 (상대지수 ${p.ratio})`
        : `${p.period}: 쇼핑 클릭 상대지수 ${p.ratio}`;
      circle.appendChild(title);
      svg.appendChild(circle);

      if (isPeak) {
        const badgeTxt = svgEl('text', {
          x: p.x, y: Math.max(14, p.y - 10), 'text-anchor': 'middle',
          fill: isVol ? '#1d4ed8' : '#047857', 'font-size': 11, 'font-weight': 800,
        });
        badgeTxt.textContent = isVol ? `피크 ${formatCompactVolume(p.val)}` : `피크 ${Math.round(p.ratio)}`;
        svg.appendChild(badgeTxt);
      }

      const xLbl = svgEl('text', {
        x: p.x, y: H - 8, 'text-anchor': 'middle',
        fill: isPeak ? (isVol ? '#1d4ed8' : '#047857') : '#64748b', 'font-size': 11, 'font-weight': isPeak ? 800 : 600,
      });
      xLbl.textContent = p.label;
      svg.appendChild(xLbl);
    }

    container.appendChild(svg);
  }

  function renderActiveChartMode() {
    const detail = state.activeDetail;
    const isSearch = state.chartMode === 'search';
    $('tabChartSearch').className = 'is-seg-btn' + (isSearch ? ' is-seg-active' : '');
    $('tabChartSearch').setAttribute('aria-selected', String(isSearch));
    $('tabChartShop').className = 'is-seg-btn' + (!isSearch ? ' is-seg-active' : '');
    $('tabChartShop').setAttribute('aria-selected', String(!isSearch));
    if (!detail) return;

    const hasSearchVol = Array.isArray(detail.searchVolumeSeries) && detail.searchVolumeSeries.some((s) => s.estVolume > 0);
    if (isSearch && hasSearchVol) {
      $('monthlyChartTitle').textContent = '최근 12개월 월별 추정 검색량';
      const anchor = detail.searchAnchorPeriod ? `${detail.searchAnchorPeriod} 기준` : '최근 30일 기준';
      $('trendPeriodSub').textContent = `실측 월검색량(${detail.currentMonthlySearch.toLocaleString()}회 · ${anchor}) × 통합검색 트렌드 역산 추정치`;
      if (detail.searchPeakMonth) {
        $('peakMonthBadge').textContent = `피크 ${detail.searchPeakMonth.period} · 약 ${detail.searchPeakMonth.estVolume.toLocaleString()}회`;
        $('peakMonthBadge').hidden = false;
      } else {
        $('peakMonthBadge').hidden = true;
      }
      renderMonthlyAreaChart($('monthlyChartWrap'), detail.searchVolumeSeries, detail.searchPeakMonth, 'search');
    } else {
      $('monthlyChartTitle').textContent = '최근 12개월 네이버 쇼핑 클릭 추이';
      $('trendPeriodSub').textContent = `${detail.category?.label || ''} · 피크 월 = 100 기준 상대지수 (완성월)`;
      if (detail.peakMonth) {
        $('peakMonthBadge').textContent = `성수기 피크 ${detail.peakMonth.period}`;
        $('peakMonthBadge').hidden = false;
      } else {
        $('peakMonthBadge').hidden = true;
      }
      renderMonthlyAreaChart($('monthlyChartWrap'), detail.monthlySeries, detail.peakMonth, 'shop');
    }
  }

  // 4) 순수 SVG 도넛 차트
  function renderDonutChart(wrap, legendEl, segments, centerMain, centerSub) {
    wrap.textContent = '';
    legendEl.textContent = '';

    const R = 38;
    const C = 2 * Math.PI * R;
    const svg = svgEl('svg', { viewBox: '0 0 100 100' });
    svg.appendChild(svgEl('circle', {
      cx: 50, cy: 50, r: R, fill: 'none', stroke: '#e2e8f0', 'stroke-width': 13,
    }));

    let offset = 0;
    for (const seg of segments) {
      const len = (Math.max(0, Math.min(100, seg.pct)) / 100) * C;
      if (len > 0) {
        const arc = svgEl('circle', {
          cx: 50, cy: 50, r: R, fill: 'none',
          stroke: seg.color, 'stroke-width': 13,
          'stroke-dasharray': `${len} ${C - len}`,
          'stroke-dashoffset': -offset,
          transform: 'rotate(-90 50 50)',
        });
        svg.appendChild(arc);
        offset += len;
      }
      const item = document.createElement('span');
      item.className = 'is-leg-item';
      const dot = document.createElement('span');
      dot.className = 'is-leg-dot';
      dot.style.background = seg.color;
      const txt = document.createElement('span');
      txt.textContent = `${seg.label} ${Math.round(seg.pct)}%`;
      item.append(dot, txt);
      legendEl.appendChild(item);
    }

    const center = document.createElement('div');
    center.className = 'is-donut-center';
    const strong = document.createElement('strong');
    strong.textContent = centerMain;
    const sub = document.createElement('span');
    sub.textContent = centerSub;
    center.append(strong, sub);

    wrap.append(svg, center);
  }

  // 5) 연령대 세로 컬럼 차트
  function renderAgeColumns(ages, topAge) {
    const box = $('ageBarChart');
    box.textContent = '';
    const badge = $('topAgeBadge');
    if (topAge) {
      badge.textContent = `주 타깃 ${topAge.label} (${topAge.pct}%)`;
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
    const maxPct = Math.max(...(ages || []).map((a) => a.pct), 1);
    for (const a of (ages || [])) {
      const col = document.createElement('div');
      col.className = 'is-age-col' + (topAge && a.code === topAge.code ? ' is-top' : '');
      const pct = document.createElement('span');
      pct.className = 'is-age-pct';
      pct.textContent = `${Math.round(a.pct)}%`;
      const bg = document.createElement('div');
      bg.className = 'is-age-bar-bg';
      const fill = document.createElement('div');
      fill.className = 'is-age-bar-fill';
      fill.style.height = `${Math.max(4, Math.round((a.pct / maxPct) * 100))}%`;
      bg.appendChild(fill);
      const lbl = document.createElement('span');
      lbl.className = 'is-age-lbl';
      lbl.textContent = a.label;
      col.append(pct, bg, lbl);
      box.appendChild(col);
    }
  }

  // 6) 선택 키워드의 쇼핑인사이트 상세 자동 로드 + 렌더링
  async function loadInsightForActive(item) {
    const seq = ++state.insightRequestSeq;
    const cat = $('categorySelect').value;
    const cacheKey = `${cat}|${item.keyword}`;

    const applyDetail = (detail) => {
      state.activeDetail = detail;
      renderOverviewKpis(item, detail);
      renderActiveChartMode();

      // 성별 도넛
      if (detail.gender?.hasData) {
        const f = detail.gender.femalePct;
        const m = detail.gender.malePct;
        const domLbl = f >= 65 ? '여성 중심' : m >= 65 ? '남성 중심' : '남녀공용';
        const domPct = f >= m ? `${Math.round(f)}%` : `${Math.round(m)}%`;
        renderDonutChart(
          $('genderDonutWrap'),
          $('genderLegend'),
          [{ label: '여', pct: f, color: '#f43f5e' }, { label: '남', pct: m, color: '#2563eb' }],
          domPct,
          domLbl
        );
      } else {
        renderDonutChart($('genderDonutWrap'), $('genderLegend'), [], '-', '데이터 부족');
      }

      // 기기 도넛
      if (detail.device?.hasData) {
        const mo = detail.device.mobilePct;
        const pc = detail.device.pcPct;
        renderDonutChart(
          $('deviceDonutWrap'),
          $('deviceLegend'),
          [{ label: '모바일', pct: mo, color: '#10b981' }, { label: 'PC', pct: pc, color: '#475569' }],
          `${Math.round(mo >= pc ? mo : pc)}%`,
          mo >= pc ? '모바일 중심' : 'PC 중심'
        );
      } else {
        renderDonutChart($('deviceDonutWrap'), $('deviceLegend'), [], '-', '데이터 부족');
      }

      renderAgeColumns(detail.ages, detail.topAge);
    };

    if (state.insightCache.has(cacheKey)) {
      applyDetail(state.insightCache.get(cacheKey));
      return;
    }

    $('peakMonthBadge').hidden = true;
    $('monthlyChartWrap').innerHTML = '<div class="is-loading-box">12개월 쇼핑 클릭 추이 불러오는 중…</div>';
    if (!state.insightConfigured) {
      $('monthlyChartWrap').innerHTML = '<div class="is-loading-box">NAVER API HUB 쇼핑인사이트 키가 설정되어 있지 않습니다.</div>';
      return;
    }

    try {
      const res = await fetch('/api/keyword-finder/insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: item.keyword, category: cat, monthlySearch: item.total || 0 }),
      });
      const detail = await res.json();
      if (!res.ok) throw Error(detail.error || '쇼핑인사이트 조회 실패');
      state.insightCache.set(cacheKey, detail);
      if (seq !== state.insightRequestSeq) return;
      applyDetail(detail);
    } catch (err) {
      if (seq !== state.insightRequestSeq) return;
      $('monthlyChartWrap').innerHTML = '';
      const box = document.createElement('div');
      box.className = 'is-loading-box';
      box.textContent = err.message || '쇼핑인사이트 데이터를 불러오지 못했습니다.';
      $('monthlyChartWrap').appendChild(box);
    }
  }

  function selectActiveKeyword(item, { scroll = false } = {}) {
    state.activeItem = item;
    if (state.lastResult) renderCompareBar(state.lastResult);
    renderOverviewKpis(item, null);
    renderRelatedTable();
    loadInsightForActive(item);
    if (scroll) {
      $('overviewSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // 7) 연관 키워드 테이블
  function getFilteredRelated() {
    const list = state.lastResult?.related || [];
    const text = $('filterText').value.trim().toLowerCase();
    const genderFilter = $('filterGender').value;
    const minVol = Number($('filterMinVol').value) || 0;
    const tier = $('filterTier').value;
    const sortBy = $('sortBy').value;

    const filtered = list.filter((item) => {
      if (text && !item.keyword.toLowerCase().includes(text)) return false;
      if (genderFilter !== 'all' && item.gender?.dominant !== genderFilter) return false;
      if (item.total < minVol) return false;
      if (tier === 'golden' && item.tier !== 'golden') return false;
      if (tier === 'lowComp' && !['open', 'mid'].includes(item.spaceLevel)) return false;
      if (tier === 'main' && item.tier !== 'main') return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'opportunity') return b.opportunityScore - a.opportunityScore || b.total - a.total;
      if (sortBy === 'lowDepth') return (a.plAvgDepth ?? 99) - (b.plAvgDepth ?? 99) || b.total - a.total;
      if (sortBy === 'ctr') return (b.aveCtr || 0) - (a.aveCtr || 0) || b.total - a.total;
      return b.total - a.total || b.opportunityScore - a.opportunityScore;
    });

    return filtered;
  }

  function updateBulkButtons() {
    const count = state.selectedKeywords.size;
    $('copySelectedSpaceBtn').disabled = count === 0;
    $('copySelectedCommaBtn').disabled = count === 0;
    $('copySelectedSpaceBtn').textContent = count ? `선택 ${count}개 복사 (띄어쓰기)` : '선택 복사 (띄어쓰기)';
    $('copySelectedCommaBtn').textContent = count ? `선택 ${count}개 복사 (쉼표)` : '선택 복사 (쉼표)';
  }

  function renderRelatedTable() {
    const section = $('relatedSection');
    if (!state.lastResult) {
      section.hidden = true;
      return;
    }
    section.hidden = false;

    const rows = getFilteredRelated();
    $('relatedCountBadge').textContent = `${rows.length} / ${state.lastResult.related.length}`;
    const tbody = $('relatedBody');
    tbody.textContent = '';

    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 12;
      td.className = 'center';
      td.style.padding = '28px';
      td.style.color = '#64748b';
      td.textContent = '조건에 맞는 연관 키워드가 없습니다.';
      tr.appendChild(td);
      tbody.appendChild(tr);
      $('selectAllRows').checked = false;
      updateBulkButtons();
      return;
    }

    const renderCategoryCell = (td, item) => {
      td.textContent = '';
      const mc = item.mainCategory;
      if (!mc || mc.source === 'none') {
        const sp = document.createElement('span');
        sp.className = 'is-cat-muted';
        sp.textContent = '-';
        td.appendChild(sp);
        return;
      }
      const sp = document.createElement('span');
      sp.className = 'is-cat-cell';
      sp.textContent = mc.percent !== null ? `${mc.primary} ${mc.percent}%` : mc.primary;
      sp.title = mc.mismatchWarning || mc.tooltip || mc.badge || '';
      if (mc.source === 'itemscout' || mc.source === 'user') {
        const tag = document.createElement('span');
        tag.className = 'is-pill ' + (mc.mismatchWarning ? 'is-pill-golden' : mc.stale ? 'is-pill-stale' : 'is-pill-db');
        tag.style.marginLeft = '5px';
        tag.textContent = mc.mismatchWarning ? '⚠ 불일치' : mc.badge;
        if (mc.tooltip) tag.title = mc.tooltip;
        td.append(sp, tag);
      } else {
        td.appendChild(sp);
      }
    };

    const loadSingleGender = async (item, td, catTd) => {
      td.textContent = '…';
      try {
        const res = await fetch('/api/keyword-finder/gender', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keyword: item.keyword, category: $('categorySelect').value }),
        });
        const data = await res.json();
        if (res.ok && data.gender) {
          item.gender = data.gender;
          if (data.mainCategory) item.mainCategory = data.mainCategory;
          renderGenderCell(td, item, catTd);
          if (catTd) renderCategoryCell(catTd, item);
          return;
        }
      } catch {}
      renderGenderCell(td, item, catTd);
    };

    const renderGenderCell = (td, item, catTd) => {
      td.textContent = '';
      const gp = genderPillInfo(item.gender);
      if (gp) {
        const pill = document.createElement('span');
        pill.className = gp.cls;
        pill.textContent = gp.text;
        pill.title = gp.title;
        if (item.gender.source === 'keyword') {
          pill.style.cursor = 'pointer';
          pill.addEventListener('click', () => loadSingleGender(item, td, catTd));
        }
        td.appendChild(pill);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'is-mini-btn';
      btn.textContent = '확인';
      btn.addEventListener('click', () => loadSingleGender(item, td, catTd));
      td.appendChild(btn);
    };

    for (const item of rows) {
      const tr = document.createElement('tr');
      if (state.activeItem && state.activeItem.keyword === item.keyword) {
        tr.className = 'is-row-active';
      }

      const tdCheck = document.createElement('td');
      tdCheck.className = 'col-check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = state.selectedKeywords.has(item.keyword);
      cb.addEventListener('change', () => {
        if (cb.checked) state.selectedKeywords.add(item.keyword);
        else state.selectedKeywords.delete(item.keyword);
        updateBulkButtons();
      });
      tdCheck.appendChild(cb);

      const tdKw = document.createElement('td');
      const kwBtn = document.createElement('button');
      kwBtn.type = 'button';
      kwBtn.className = 'is-kw-btn';
      kwBtn.textContent = item.keyword;
      kwBtn.title = '클릭 시 키워드 복사';
      kwBtn.addEventListener('click', () => copyText(item.keyword));
      tdKw.appendChild(kwBtn);

      const tdCat = document.createElement('td');
      tdCat.className = 'hide-sm';
      renderCategoryCell(tdCat, item);

      const tdGender = document.createElement('td');
      tdGender.className = 'center';
      renderGenderCell(tdGender, item, tdCat);

      const tdTotal = document.createElement('td');
      tdTotal.className = 'num is-vol-strong';
      tdTotal.textContent = item.total.toLocaleString();

      const tdPc = document.createElement('td');
      tdPc.className = 'num hide-sm';
      tdPc.textContent = item.pc.toLocaleString();

      const tdMo = document.createElement('td');
      tdMo.className = 'num hide-sm';
      tdMo.textContent = item.mobile.toLocaleString();

      const tdComp = document.createElement('td');
      tdComp.className = 'center';
      const compPill = document.createElement('span');
      compPill.className = spacePillClass(item.spaceLevel);
      compPill.textContent = item.spaceLabel || '-';
      tdComp.appendChild(compPill);

      const tdDepth = document.createElement('td');
      tdDepth.className = 'num hide-sm';
      tdDepth.textContent = item.plAvgDepth === null ? '-' : `${item.plAvgDepth}/15`;

      const tdCtr = document.createElement('td');
      tdCtr.className = 'num hide-md';
      tdCtr.textContent = item.aveCtr ? `${item.aveCtr}%` : '-';

      const tdTier = document.createElement('td');
      tdTier.className = 'center';
      const tierPill = document.createElement('span');
      tierPill.className = tierPillClass(item.tier);
      tierPill.textContent = `${item.opportunityScore}점 · ${item.tierLabel}`;
      if (item.scoreBreakdown) tierPill.title = item.scoreBreakdown;
      tdTier.appendChild(tierPill);

      const tdTools = document.createElement('td');
      tdTools.className = 'center';
      const pair = document.createElement('div');
      pair.className = 'is-action-pair';
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'is-mini-btn is-mini-btn-primary';
      viewBtn.textContent = '분석';
      viewBtn.addEventListener('click', () => selectActiveKeyword(item, { scroll: true }));

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'is-mini-btn';
      addBtn.textContent = '+담기';
      addBtn.addEventListener('click', () => addBuilderWord(item.keyword));

      const cmpBtn = document.createElement('button');
      cmpBtn.type = 'button';
      cmpBtn.className = 'is-mini-btn';
      cmpBtn.textContent = '+비교';
      cmpBtn.addEventListener('click', () => {
        const cur = $('keywordInput').value.split(/[,\n/]+/).map((s) => s.trim()).filter(Boolean);
        if (cur.includes(item.keyword)) {
          showToast(`이미 입력란에 포함됨: ${item.keyword}`);
          return;
        }
        if (cur.length >= 5) {
          showToast('동시 비교는 최대 5개까지 가능합니다.');
          return;
        }
        const next = [...cur, item.keyword].join(', ');
        $('keywordInput').value = next;
        updateClearBtn();
        runLookup(next);
      });
      pair.append(viewBtn, addBtn, cmpBtn);
      tdTools.appendChild(pair);

      tr.append(tdCheck, tdKw, tdGender, tdCat, tdTotal, tdPc, tdMo, tdComp, tdDepth, tdCtr, tdTier, tdTools);
      tbody.appendChild(tr);
    }

    $('selectAllRows').checked = rows.length > 0 && rows.every((r) => state.selectedKeywords.has(r.keyword));
    updateBulkButtons();
  }

  async function runLookup(rawQuery) {
    const query = String(rawQuery ?? $('keywordInput').value).trim();
    if (!query) {
      setStatus('분석할 키워드를 입력해 주세요.', 'error');
      return;
    }
    const btn = $('lookupSubmitBtn');
    btn.disabled = true;
    btn.textContent = '분석 중…';
    setStatus('검색광고 조회수 + 쇼핑인사이트 분석 중…');

    try {
      const res = await fetch('/api/keyword-finder/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keywords: query,
          category: $('categorySelect').value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '키워드 분석에 실패했습니다.');
      state.lastResult = data;
      state.selectedKeywords.clear();
      saveRecent(data.inputs.join(', '));

      // 기본 활성 키워드: 검색수 1위(또는 첫 번째 입력 키워드) -> 개요 대시보드 + 12개월/도넛 자동 로드!
      const defaultActive = data.exact.find((x) => x.isTopVolume) || data.exact[0] || null;
      if (defaultActive) {
        selectActiveKeyword(defaultActive);
      }
      setStatus(`분석 완료 · 입력 ${data.exact.length}개 · 연관 ${data.related.length}개`, 'ok');
    } catch (e) {
      setStatus(e.message || '조회 중 오류가 발생했습니다.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '키워드 분석';
    }
  }

  function exportCsv() {
    if (!state.lastResult) return;
    const rows = [...(state.lastResult.exact || []), ...getFilteredRelated()];
    const header = ['구분', '키워드', '성별판정', '여성(%)', '남성(%)', '대표카테고리', '카테고리점유율(%)', '카테고리상태', '월간검색수(최근30일)', 'PC', '모바일', '자연노출여유', '상단광고수(15)', '클릭의도(%)', '무광고점수(100)', '등급', '쇼핑2주추세'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.map(esc).join(','),
      ...rows.map((r) => [
        r.isExact ? '입력키워드' : '연관키워드',
        r.keyword,
        r.gender?.label || '',
        r.gender?.femalePct ?? '',
        r.gender?.malePct ?? '',
        r.mainCategory?.primary || '',
        r.mainCategory?.percent ?? '',
        r.mainCategory?.badge || '',
        r.total,
        r.pc,
        r.mobile,
        r.spaceLabel || '',
        r.plAvgDepth ?? '',
        r.aveCtr ?? '',
        r.opportunityScore,
        r.tierLabel,
        r.shopTrend?.hasClicks ? `${r.shopTrend.changePct > 0 ? '+' : ''}${r.shopTrend.changePct}% (${r.shopTrend.trendLabel})` : '',
      ].map(esc).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `키워드스카우트_${(state.lastResult.inputs[0] || '결과').replace(/[^\w가-힣-]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`CSV 저장 완료 (${rows.length}건)`);
  }

  // 이벤트 바인딩
  $('lookupForm').addEventListener('submit', (e) => {
    e.preventDefault();
    runLookup();
  });
  $('categorySelect').addEventListener('change', () => {
    if ($('keywordInput').value.trim()) runLookup();
  });
  $('keywordInput').addEventListener('input', updateClearBtn);
  $('clearInputBtn').addEventListener('click', () => {
    $('keywordInput').value = '';
    updateClearBtn();
    $('keywordInput').focus();
  });
  $('ovCopyBtn').addEventListener('click', () => {
    if (state.activeItem) copyText(state.activeItem.keyword);
  });
  $('ovAddBuilderBtn').addEventListener('click', () => {
    if (state.activeItem) addBuilderWord(state.activeItem.keyword);
  });
  $('saveFavBtn').addEventListener('click', () => addFavoriteQuery($('keywordInput').value));
  $('loadActiveProductBtn').addEventListener('click', () => {
    if (!state.activeProduct?.keywords?.length) return;
    $('categorySelect').value = state.activeProduct.category || '50000000';
    const q = state.activeProduct.keywords.join(', ');
    $('keywordInput').value = q;
    updateClearBtn();
    runLookup(q);
  });
  for (const tab of document.querySelectorAll('.is-ptab')) {
    tab.addEventListener('click', () => {
      state.activePresetGroup = tab.dataset.group || 'top';
      renderPresetChips();
    });
  }
  for (const id of ['builderBrandChk', 'builderSexSel', 'builderStyleChk']) {
    $(id).addEventListener('change', renderBuilderDock);
  }
  $('builderCopyBtn').addEventListener('click', () => {
    const t = buildComposedTitle();
    if (t) copyText(t, `상품명 복사 완료 (${[...t].length}자)`);
  });
  $('builderClearBtn').addEventListener('click', () => {
    state.builderWords = [];
    renderBuilderDock();
  });
  $('tabChartSearch').addEventListener('click', () => {
    state.chartMode = 'search';
    renderActiveChartMode();
  });
  $('tabChartShop').addEventListener('click', () => {
    state.chartMode = 'shop';
    renderActiveChartMode();
  });

  $('itemscoutLinkBtn').addEventListener('click', async () => {
    if (!state.activeItem) return;
    await copyText(state.activeItem.keyword, `아이템스카우트 열림 — "${state.activeItem.keyword}" 복사됨 (Ctrl+V)`);
    window.open('https://itemscout.io/keyword', '_blank', 'noopener,noreferrer');
  });

  const openCatModal = () => {
    if (!state.activeItem) return;
    const mc = state.activeItem.mainCategory || {};
    $('catEditKeywordLabel').textContent = `"${state.activeItem.keyword}"`;
    $('catQuickSelect').value = state.apparelCategories.includes(mc.primary) ? mc.primary : '';
    $('catPrimaryInput').value = mc.source !== 'none' ? (mc.primary || '') : '';
    $('catPercentInput').value = mc.percent !== null && mc.percent !== undefined ? String(mc.percent) : '';
    $('catSecondaryInput').value = mc.secondary || '';
    $('catEditStatus').textContent = '';
    $('catEditModal').hidden = false;
    $('catPrimaryInput').focus();
  };
  const closeCatModal = () => { $('catEditModal').hidden = true; };

  $('editCategoryBtn').addEventListener('click', openCatModal);
  $('closeCatEditModal').addEventListener('click', closeCatModal);
  $('catEditModal').addEventListener('click', (e) => { if (e.target === $('catEditModal')) closeCatModal(); });
  $('catQuickSelect').addEventListener('change', () => {
    if ($('catQuickSelect').value) $('catPrimaryInput').value = $('catQuickSelect').value;
  });

  const applySavedCategory = (kw, mainCategory) => {
    const syncList = (arr) => {
      for (const it of (arr || [])) {
        if (it.keyword === kw) it.mainCategory = mainCategory;
      }
    };
    syncList(state.lastResult?.exact);
    syncList(state.lastResult?.related);
    if (state.activeItem && state.activeItem.keyword === kw) {
      state.activeItem.mainCategory = mainCategory;
      renderOverviewKpis(state.activeItem, state.insightCache.get(`${$('categorySelect').value}|${kw}`) || null);
    }
    if (state.lastResult) renderCompareBar(state.lastResult);
    renderRelatedTable();
  };

  $('catEditForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.activeItem) return;
    const btn = $('saveCatOverrideBtn');
    btn.disabled = true;
    $('catEditStatus').textContent = '';
    try {
      const res = await fetch('/api/keyword-finder/category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: state.activeItem.keyword,
          primary: $('catPrimaryInput').value.trim(),
          percent: $('catPercentInput').value.trim(),
          secondary: $('catSecondaryInput').value.trim(),
          gender: state.activeItem.gender,
          category: $('categorySelect').value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '저장에 실패했습니다.');
      applySavedCategory(state.activeItem.keyword, data.mainCategory);
      closeCatModal();
      showToast(`"${state.activeItem.keyword}" 대표 카테고리 저장 완료 (90일간 검증)`);
    } catch (err) {
      $('catEditStatus').textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  $('clearCatOverrideBtn').addEventListener('click', async () => {
    if (!state.activeItem) return;
    try {
      const res = await fetch('/api/keyword-finder/category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: state.activeItem.keyword,
          clear: true,
          gender: state.activeItem.gender,
          category: $('categorySelect').value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '초기화에 실패했습니다.');
      applySavedCategory(state.activeItem.keyword, data.mainCategory);
      closeCatModal();
      showToast('직접 저장 기록을 초기화했습니다.');
    } catch (err) {
      $('catEditStatus').textContent = err.message;
    }
  });

  $('clearRecentBtn').addEventListener('click', () => {
    try { localStorage.removeItem(RECENT_KEY); } catch {}
    renderRecent();
  });

  for (const id of ['filterText', 'filterGender', 'filterMinVol', 'filterTier', 'sortBy']) {
    $(id).addEventListener('input', renderRelatedTable);
    $(id).addEventListener('change', renderRelatedTable);
  }

  $('selectAllRows').addEventListener('change', (e) => {
    const rows = getFilteredRelated();
    for (const r of rows) {
      if (e.target.checked) state.selectedKeywords.add(r.keyword);
      else state.selectedKeywords.delete(r.keyword);
    }
    renderRelatedTable();
  });

  $('copySelectedSpaceBtn').addEventListener('click', () => {
    const text = [...state.selectedKeywords].join(' ');
    if (text) copyText(text, `선택 ${state.selectedKeywords.size}개 복사 완료 (띄어쓰기)`);
  });
  $('copySelectedCommaBtn').addEventListener('click', () => {
    const text = [...state.selectedKeywords].join(', ');
    if (text) copyText(text, `선택 ${state.selectedKeywords.size}개 복사 완료 (쉼표)`);
  });
  $('exportCsvBtn').addEventListener('click', exportCsv);

  // 초기 실행 및 URL ?q= / ?from=active 지원
  refreshStatus();
  renderPresetChips();
  renderRecent();
  const params = new URLSearchParams(window.location.search);
  const initialQ = params.get('q');
  const fromActive = params.get('from') === 'active';
  if (initialQ && initialQ.trim()) {
    $('keywordInput').value = initialQ.trim();
    updateClearBtn();
    runLookup(initialQ.trim());
    refreshActiveProduct({ autoLookup: false });
  } else {
    refreshActiveProduct({ autoLookup: fromActive });
    if (!fromActive) $('keywordInput').focus();
  }
})();
