(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const $ = (id) => document.getElementById(id);

  const state = {
    lastResult: null,
    activeItem: null,
    activeDetail: null,
    activeProduct: null,
    styleCompareData: null,
    activeStyleSetIndex: 0,
    styleSetsExpanded: false,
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

  // 품번 기반 유사 단어 vs 비교 세트 렌더링 & 즉시 실행
  function renderStyleCompareSets(data, activeIdx = 0) {
    const box = $('styleCompareBox');
    const list = $('styleSetList');
    list.textContent = '';
    if (!data || !Array.isArray(data.sets) || !data.sets.length) {
      box.hidden = true;
      return;
    }
    const isNewProduct = !state.styleCompareData || state.styleCompareData.style !== data.style || state.styleCompareData.label !== data.label;
    if (isNewProduct) state.styleSetsExpanded = false;
    state.styleCompareData = data;
    state.activeStyleSetIndex = activeIdx;

    const badge = $('styleBadgeCount');
    if (badge) badge.textContent = `품번 맞춤 vs 비교 · ${data.sets.length}세트`;
    $('styleProductTitle').textContent = data.label || data.style || '';
    box.hidden = false;

    const isMobile = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    if (activeIdx >= 4) state.styleSetsExpanded = true;
    const collapseOnMobile = isMobile && data.sets.length > 4 && !state.styleSetsExpanded;
    const visibleCount = collapseOnMobile ? 4 : data.sets.length;

    data.sets.slice(0, visibleCount).forEach((set, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'is-style-chip' + (idx === activeIdx ? ' is-active' : '');
      const em = document.createElement('em');
      em.textContent = set.topic;
      const txt = document.createElement('span');
      txt.textContent = set.label;
      btn.append(em, txt);
      btn.title = set.query;
      btn.addEventListener('click', () => {
        state.activeStyleSetIndex = idx;
        renderStyleCompareSets(data, idx);
        $('keywordInput').value = set.query;
        updateClearBtn();
        runLookup(set.query, { keepStyleBox: true });
      });
      list.appendChild(btn);
    });

    if (isMobile && data.sets.length > 4) {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'is-style-more-btn';
      toggleBtn.textContent = state.styleSetsExpanded
        ? '접기'
        : `+ ${data.sets.length - 4}개 비교 더보기`;
      toggleBtn.addEventListener('click', () => {
        state.styleSetsExpanded = !state.styleSetsExpanded;
        renderStyleCompareSets(data, state.activeStyleSetIndex);
      });
      list.appendChild(toggleBtn);
    }
  }

  async function runStyleCompare(styleCode) {
    const clean = String(styleCode || '').trim();
    const btn = $('lookupSubmitBtn');
    btn.disabled = true;
    btn.textContent = '품번 조회 중…';
    setStatus(`품번 ${clean} 상품 정보 조회 및 유사 단어 vs 비교 세트 생성 중…`);
    try {
      const res = await fetch('/api/keyword-finder/style', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ style: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || `품번 ${clean} 정보를 찾지 못했습니다.`);
      if (!data.sets?.length) throw Error(`품번 ${clean}에서 비교할 의류 키워드를 만들지 못했습니다.`);
      $('categorySelect').value = data.category || '50000000';
      renderStyleCompareSets(data, 0);
      const firstQuery = data.sets[0].query;
      $('keywordInput').value = firstQuery;
      updateClearBtn();
      await runLookup(firstQuery, { keepStyleBox: true });
    } catch (e) {
      setStatus(e.message || '품번 조회 중 오류가 발생했습니다.', 'error');
      btn.disabled = false;
      btn.textContent = '분석';
    }
  }

  async function refreshActiveProduct({ autoLookup = false } = {}) {
    try {
      const res = await fetch('/api/keyword-finder/active-product');
      const data = await res.json();
      if (!data.hasProduct || !data.sets?.length) {
        $('activeProductBar').hidden = true;
        return;
      }
      state.activeProduct = data;
      $('activeProductName').textContent = data.label || data.style || '작업 중 상품';
      $('activeProductBar').hidden = false;

      if (autoLookup) {
        $('categorySelect').value = data.category || '50000000';
        renderStyleCompareSets(data, 0);
        const firstQuery = data.sets[0].query;
        $('keywordInput').value = firstQuery;
        updateClearBtn();
        runLookup(firstQuery, { keepStyleBox: true });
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

  function difficultyInfo(spaceLevel) {
    if (spaceLevel === 'open') return { label: '수월함', cls: 'is-pill is-pill-low', fillPct: 86, fillColor: '#10b981', desc: '경쟁이 덜해 상품명·태그만으로 자연 노출되기 수월합니다' };
    if (spaceLevel === 'mid') return { label: '보통', cls: 'is-pill is-pill-mid', fillPct: 54, fillColor: '#f59e0b', desc: '적당한 경쟁 구간 — 상품명 앞부분 배치와 상세 보강 권장' };
    return { label: '치열함', cls: 'is-pill is-pill-high', fillPct: 24, fillColor: '#94a3b8', desc: '경쟁이 많은 구간 — 성별·소재·핏 조합이나 태그 활용 권장' };
  }

  function evaluateSellerVerdict(item) {
    const total = Number(item?.total) || 0;
    const space = item?.spaceLevel || 'tight';
    const pct = item?.shopTrend?.hasClicks ? Number(item.shopTrend.changePct ?? 0) : null;
    const isGolden = item?.tier === 'golden';

    if (total < 100) {
      return {
        code: 'bad',
        pill: '교체 권장',
        pillCls: 'is-pill is-pill-crowded',
        headline: '월 조회수가 너무 적습니다',
        role: '다른 유사어 교체',
        reason: `월 ${total.toLocaleString()}회 수준으로 유입이 거의 없습니다. 아래 비슷한 유사군 중 조회수가 높은 단어로 교체하세요.`,
      };
    }
    if (total < 500 && pct !== null && pct <= -20) {
      return {
        code: 'bad',
        pill: '교체 권장',
        pillCls: 'is-pill is-pill-crowded',
        headline: '조회수가 적고 최근 하락 중입니다',
        role: '비시즌·대체어 검토',
        reason: `월 ${total.toLocaleString()}회 · 최근 2주 ${pct}% 하락세입니다. 지금 수요가 높은 유사 키워드 사용을 권장합니다.`,
      };
    }
    if (total >= 300 && total <= 8000 && (space === 'open' || isGolden)) {
      return {
        code: 'niche',
        pill: '틈새 선점 추천',
        pillCls: 'is-pill is-pill-male',
        headline: '상위 노출 노리기 좋은 알짜 키워드입니다',
        role: '상품명 앞부분 · 태그',
        reason: `월 ${total.toLocaleString()}회 수요가 있고 진입 난이도가 수월해, 순수 상품명·태그만으로 노출되기 유리합니다.`,
      };
    }
    if ((total >= 1000 && space !== 'tight') || (total >= 2000 && pct !== null && pct >= 8)) {
      return {
        code: 'good',
        pill: '상품명 핵심 추천',
        pillCls: 'is-pill is-pill-low',
        headline: '상품명에 바로 쓰기 좋은 키워드입니다',
        role: '상품명 앞 22자 핵심',
        reason: `월 ${total.toLocaleString()}회로 조회수가 탄탄${pct !== null && pct >= 8 ? `하고 최근 2주 +${pct}% 상승세` : '하며 진입도 무난합니'}다. 상품명 핵심어로 추천합니다.`,
      };
    }
    if (total >= 5000 && space === 'tight') {
      return {
        code: 'combo',
        pill: '대형 · 조합/태그용',
        pillCls: 'is-pill is-pill-golden',
        headline: '조회수는 크지만 단독 경쟁이 치열합니다',
        role: '조합어 · 태그 10개',
        reason: `월 ${total.toLocaleString()}회 대형 키워드입니다. 단독보다 성별·소재·핏을 붙인 조합어나 연관 태그에 쓰면 효과적입니다.`,
      };
    }
    return {
      code: 'sub',
      pill: '보조 · 태그 활용',
      pillCls: 'is-pill is-pill-main',
      headline: '서브 키워드 · 태그 보강용으로 알맞습니다',
      role: '태그 · 상세 SEO',
      reason: `월 ${total.toLocaleString()}회 규모입니다. 상품명 뒤쪽 보조 수식어나 태그·상세 SEO 보강용으로 활용하세요.`,
    };
  }

  function extractCoreBigrams(text) {
    const clean = String(text || '').replace(/\s+/g, '').replace(/(남성|남자|여성|여자|지오다노|겨울|가을|봄|여름|추천|브랜드)/g, '');
    const set = new Set();
    for (let i = 0; i <= clean.length - 2; i++) {
      set.add(clean.slice(i, i + 2));
    }
    return set;
  }

  function findSimilarKeywords(activeItem, relatedList = [], exactList = []) {
    if (!activeItem) return [];
    const activeKey = String(activeItem.keyword || '').replace(/\s+/g, '').toLowerCase();
    const activeCat = activeItem.mainCategory?.primary || '';
    const activeGender = activeItem.gender?.dominant || 'unknown';
    const activeBigrams = extractCoreBigrams(activeItem.keyword);

    const pool = [...(exactList || []), ...(relatedList || [])];
    const seen = new Set([activeKey]);
    const scored = [];

    for (const item of pool) {
      const k = String(item?.keyword || '').replace(/\s+/g, '').toLowerCase();
      if (!k || seen.has(k)) continue;
      seen.add(k);
      if ((item.total || 0) < 100) continue;

      let sim = 0;
      const cat = item.mainCategory?.primary || '';
      if (activeCat && cat && cat === activeCat) sim += 42;
      else if (activeCat && cat && activeCat.split('>').pop()?.trim() === cat.split('>').pop()?.trim()) sim += 26;

      const g = item.gender?.dominant || 'unknown';
      if (activeGender !== 'unknown' && g === activeGender) sim += 18;
      else if (g === 'unisex') sim += 8;

      const bigrams = extractCoreBigrams(item.keyword);
      let overlap = 0;
      for (const b of bigrams) {
        if (activeBigrams.has(b)) overlap++;
      }
      sim += Math.min(36, overlap * 12);

      // 같은 카테고리·어근이 하나도 안 겹치면 순수 연관 리스트 상위만 약하게 허용
      if (sim < 18 && !item.isExact) continue;

      const verdict = evaluateSellerVerdict(item);
      const verdictBonus = verdict.code === 'niche' ? 14 : verdict.code === 'good' ? 12 : verdict.code === 'combo' ? 6 : 0;
      const volBonus = item.total > (activeItem.total || 0) ? 10 : 0;
      scored.push({
        item,
        verdict,
        simScore: sim + verdictBonus + volBonus,
      });
    }

    scored.sort((a, b) => b.simScore - a.simScore || b.item.total - a.item.total);
    return scored.slice(0, 6);
  }

  function formatVolumeRatioBadge(targetTotal, baseTotal) {
    const base = Number(baseTotal) || 0;
    const target = Number(targetTotal) || 0;
    if (base <= 0) return target >= 1000 ? { text: '조회수 높음', cls: 'is-pill is-pill-low' } : null;
    const ratio = target / base;
    if (ratio >= 1.5) {
      const display = ratio >= 10 ? `${Math.round(ratio)}배 ↑` : `${ratio.toFixed(1)}배 ↑`;
      return { text: `조회수 ${display}`, cls: 'is-pill is-pill-low' };
    }
    if (ratio <= 0.65) {
      return { text: `조회수 ${Math.round(ratio * 100)}%`, cls: 'is-pill is-pill-main' };
    }
    return { text: '조회수 비슷', cls: 'is-pill is-pill-mid' };
  }

  function renderSellerVerdict(item, similarList = []) {
    const box = $('sellerVerdictBanner');
    if (!box || !item) return;
    const v = evaluateSellerVerdict(item);
    box.hidden = false;
    box.dataset.verdict = v.code;
    $('verdictPill').textContent = v.pill;
    $('verdictPill').className = `is-verdict-pill is-verdict-pill-${v.code}`;
    $('verdictHeadline').textContent = v.headline;
    $('verdictRole').textContent = `추천 용도: ${v.role}`;
    $('verdictReason').textContent = v.reason;

    const betterRow = $('verdictBetterRow');
    betterRow.textContent = '';
    const betterCandidates = (similarList || [])
      .filter((s) => (s.item.total >= Math.max(500, (item.total || 0) * 1.4)) || (v.code === 'bad' && ['good', 'niche', 'combo'].includes(s.verdict.code)))
      .slice(0, 2);

    if (betterCandidates.length) {
      const lbl = document.createElement('span');
      lbl.className = 'is-verdict-better-lbl';
      lbl.textContent = '💡 더 유리한 유사어:';
      betterRow.appendChild(lbl);
      for (const s of betterCandidates) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'is-verdict-alt-btn';
        const ratio = (item.total || 0) > 0 && s.item.total >= item.total * 1.4
          ? ` (${(s.item.total / item.total) >= 10 ? Math.round(s.item.total / item.total) : (s.item.total / item.total).toFixed(1)}배 ↑)`
          : ` (월 ${s.item.total.toLocaleString()}회)`;
        btn.textContent = `${s.item.keyword}${ratio}`;
        btn.addEventListener('click', () => selectActiveKeyword(s.item, { scroll: false }));
        betterRow.appendChild(btn);
      }
      betterRow.hidden = false;
    } else {
      betterRow.hidden = true;
    }
  }

  function renderSimilarSection(activeItem, similarList = []) {
    const sec = $('similarSection');
    const grid = $('similarGrid');
    if (!sec || !grid) return;
    grid.textContent = '';
    if (!activeItem || !similarList.length) {
      sec.hidden = true;
      return;
    }
    sec.hidden = false;
    $('similarSubLabel').textContent = `("${activeItem.keyword}" 월 ${(activeItem.total || 0).toLocaleString()}회 기준 자동 비교)`;
    $('similarCountMeta').textContent = `${similarList.length}개 비교군`;

    for (const { item, verdict } of similarList) {
      const card = document.createElement('article');
      card.className = 'is-sim-card';

      const head = document.createElement('div');
      head.className = 'is-sim-head';
      const kwBtn = document.createElement('button');
      kwBtn.type = 'button';
      kwBtn.className = 'is-sim-kw';
      kwBtn.textContent = item.keyword;
      kwBtn.title = '클릭하여 상세 분석 보기';
      kwBtn.addEventListener('click', () => selectActiveKeyword(item, { scroll: true }));
      head.appendChild(kwBtn);

      const ratioBadge = formatVolumeRatioBadge(item.total, activeItem.total);
      if (ratioBadge) {
        const rb = document.createElement('span');
        rb.className = ratioBadge.cls;
        rb.textContent = ratioBadge.text;
        head.appendChild(rb);
      }

      const vol = document.createElement('div');
      vol.className = 'is-sim-vol';
      vol.textContent = item.total.toLocaleString();
      const unit = document.createElement('small');
      unit.textContent = '회/월';
      vol.appendChild(unit);

      const meta = document.createElement('div');
      meta.className = 'is-sim-tags';
      const vp = document.createElement('span');
      vp.className = verdict.pillCls;
      vp.textContent = verdict.pill;
      meta.appendChild(vp);

      const diff = difficultyInfo(item.spaceLevel);
      const dp = document.createElement('span');
      dp.className = diff.cls;
      dp.textContent = `진입 ${diff.label}`;
      meta.appendChild(dp);

      const actions = document.createElement('div');
      actions.className = 'is-sim-actions';
      const bAnalyze = document.createElement('button');
      bAnalyze.type = 'button';
      bAnalyze.className = 'is-mini-btn is-mini-btn-primary';
      bAnalyze.textContent = '이 키워드 보기';
      bAnalyze.addEventListener('click', () => selectActiveKeyword(item, { scroll: true }));

      const bCopy = document.createElement('button');
      bCopy.type = 'button';
      bCopy.className = 'is-mini-btn';
      bCopy.textContent = '복사';
      bCopy.addEventListener('click', () => copyText(item.keyword));

      const bTop = document.createElement('button');
      bTop.type = 'button';
      bTop.className = 'is-mini-btn';
      bTop.textContent = '⬆ 상단2줄';
      bTop.addEventListener('click', () => void sendKeywordsToSmartstoreSeo([item.keyword], 'top'));

      const bNaver = document.createElement('a');
      bNaver.href = `https://search.shopping.naver.com/search/all?query=${encodeURIComponent(item.keyword)}`;
      bNaver.target = '_blank';
      bNaver.rel = 'noopener noreferrer';
      bNaver.className = 'is-naver-mini-btn';
      bNaver.title = `'${item.keyword}' 네이버 쇼핑 바로 열기`;
      const nMark = document.createElement('span');
      nMark.className = 'is-naver-mini-mark';
      nMark.textContent = 'N';
      const nLbl = document.createElement('span');
      nLbl.textContent = '쇼핑 ↗';
      bNaver.append(nMark, nLbl);

      actions.append(bAnalyze, bNaver, bCopy, bTop);
      card.append(head, vol, meta, actions);
      grid.appendChild(card);
    }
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
        adBadge.textContent = '월 조회수 연동됨';
      } else {
        adBadge.className = 'is-badge is-badge-warn';
        adBadge.textContent = '월 조회수 미설정';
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
        inBadge.textContent = '쇼핑 추세 연동됨';
      } else {
        inBadge.className = 'is-badge is-badge-warn';
        inBadge.textContent = '쇼핑 추세 미설정';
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
      const v = evaluateSellerVerdict(item);
      const vp = document.createElement('span');
      vp.className = v.pillCls;
      vp.textContent = v.pill;
      tags.appendChild(vp);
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

      card.append(top, vol, tags);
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

    // 순수 판매 판정 배너 + 유사군 비교 카드
    const similarList = findSimilarKeywords(item, state.lastResult?.related || [], state.lastResult?.exact || []);
    renderSellerVerdict(item, similarList);
    renderSimilarSection(item, similarList);

    // KPI 1: 월간 조회수
    const pcPct = item.total > 0 ? Math.round((item.pc / item.total) * 100) : 0;
    const moPct = item.total > 0 ? 100 - pcPct : 0;
    $('kpiVolume').textContent = `${item.total.toLocaleString()}회`;
    $('kpiVolumeSub').textContent = `PC ${item.pc.toLocaleString()} (${pcPct}%) · 모바일 ${item.mobile.toLocaleString()} (${moPct}%)`;

    // KPI 2: 판매 적합도 (순수 자연검색 기준)
    const verdict = evaluateSellerVerdict(item);
    $('kpiOpp').textContent = `${item.opportunityScore}점 · ${verdict.pill}`;
    $('kpiOppSub').textContent = `추천 용도: ${verdict.role}`;
    if ($('kpiOppHelp')) {
      $('kpiOppHelp').title = '월간 조회수·진입 난이도·최근 2주 추세를 종합한 순수 자연검색 판매 점수(100점 만점)';
    }

    // KPI 3: 진입 난이도 (광고 용어 제거)
    const diff = difficultyInfo(item.spaceLevel);
    $('kpiComp').textContent = diff.label;
    const fill = $('kpiDepthFill');
    fill.style.width = `${diff.fillPct}%`;
    fill.style.background = diff.fillColor;
    $('kpiCompSub').textContent = diff.desc;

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

    // 마우스 호버·모바일 터치 시 지연 없이 0ms 즉시 표시되는 가이드라인 + 강조 점 + HTML 툴팁
    const hoverLine = svgEl('line', {
      x1: 0, y1: padT, x2: 0, y2: baseY,
      stroke: strokeColor, 'stroke-width': 1.3, 'stroke-dasharray': '3 3',
      opacity: '0', 'pointer-events': 'none',
    });
    const hoverHalo = svgEl('circle', {
      cx: 0, cy: 0, r: 9,
      fill: strokeColor, 'fill-opacity': '0.16',
      opacity: '0', 'pointer-events': 'none',
    });
    const hoverDot = svgEl('circle', {
      cx: 0, cy: 0, r: 5.5,
      fill: strokeColor, stroke: '#ffffff', 'stroke-width': 2.4,
      opacity: '0', 'pointer-events': 'none',
    });
    const hitArea = svgEl('rect', {
      x: 0, y: 0, width: W, height: H,
      fill: '#ffffff', 'fill-opacity': '0.001',
      'pointer-events': 'all',
      style: 'cursor: crosshair;',
    });
    svg.append(hoverLine, hoverHalo, hoverDot, hitArea);

    const tooltip = document.createElement('div');
    tooltip.className = 'is-chart-tooltip';
    tooltip.hidden = true;

    const showPoint = (clientX) => {
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const relX = ((clientX - rect.left) / rect.width) * W;
      let nearest = pts[0];
      let minDist = Infinity;
      for (const p of pts) {
        const d = Math.abs(p.x - relX);
        if (d < minDist) {
          minDist = d;
          nearest = p;
        }
      }
      hoverLine.setAttribute('x1', String(nearest.x));
      hoverLine.setAttribute('x2', String(nearest.x));
      hoverLine.setAttribute('opacity', '0.75');
      hoverHalo.setAttribute('cx', String(nearest.x));
      hoverHalo.setAttribute('cy', String(nearest.y));
      hoverHalo.setAttribute('opacity', '1');
      hoverDot.setAttribute('cx', String(nearest.x));
      hoverDot.setAttribute('cy', String(nearest.y));
      hoverDot.setAttribute('opacity', '1');

      const isPeak = peakMonth && nearest.period === peakMonth.period;
      tooltip.textContent = '';
      const head = document.createElement('div');
      head.className = 'is-ct-period';
      head.textContent = nearest.period + (isPeak ? ' · ★ 성수기 피크' : '');
      const valLine = document.createElement('div');
      valLine.className = 'is-ct-val';
      valLine.textContent = isVol
        ? `약 ${nearest.val.toLocaleString()}회`
        : `쇼핑 클릭 지수 ${Math.round(nearest.ratio)}`;
      const subLine = document.createElement('div');
      subLine.className = 'is-ct-sub';
      subLine.textContent = isVol ? `상대 추이 지수 ${Math.round(nearest.ratio)}` : '피크 월 = 100 기준';
      tooltip.append(head, valLine, subLine);
      tooltip.hidden = false;

      const wrapRect = container.getBoundingClientRect();
      const pxX = (nearest.x / W) * rect.width + (rect.left - wrapRect.left);
      const pxY = (nearest.y / H) * rect.height + (rect.top - wrapRect.top);
      const tipW = tooltip.offsetWidth || 136;
      const clampedX = Math.max(tipW / 2 + 6, Math.min(wrapRect.width - tipW / 2 - 6, pxX));
      tooltip.style.left = `${clampedX}px`;
      tooltip.style.top = `${Math.max(8, pxY - 12)}px`;
    };

    const hidePoint = () => {
      hoverLine.setAttribute('opacity', '0');
      hoverHalo.setAttribute('opacity', '0');
      hoverDot.setAttribute('opacity', '0');
      tooltip.hidden = true;
    };

    hitArea.addEventListener('pointermove', (e) => showPoint(e.clientX));
    hitArea.addEventListener('pointerdown', (e) => showPoint(e.clientX));
    hitArea.addEventListener('pointerleave', hidePoint);

    container.append(svg, tooltip);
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
      const box = document.createElement('div');
      box.className = 'is-loading-box';
      box.textContent = err.message || '쇼핑인사이트 데이터를 불러오지 못했습니다.';
      $('monthlyChartWrap').replaceChildren(box);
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
      if (tier === 'golden') {
        const vc = evaluateSellerVerdict(item).code;
        if (vc !== 'good' && vc !== 'niche') return false;
      }
      if (tier === 'lowComp' && !['open', 'mid'].includes(item.spaceLevel)) return false;
      if (tier === 'main' && evaluateSellerVerdict(item).code !== 'combo') return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'opportunity') return b.opportunityScore - a.opportunityScore || b.total - a.total;
      if (sortBy === 'lowDepth') return (a.plAvgDepth ?? 99) - (b.plAvgDepth ?? 99) || b.total - a.total;
      return b.total - a.total || b.opportunityScore - a.opportunityScore;
    });

    return filtered;
  }

  const SEO_SYNC_STORAGE_KEY = 'giordano_ss_seo_text_sync';

  async function sendKeywordsToSmartstoreSeo(keywords, target) {
    const list = (Array.isArray(keywords) ? keywords : [keywords])
      .map((k) => String(k || '').trim())
      .filter(Boolean);
    if (!list.length) return;
    await copyText(list.join(', '), `복사 완료 (${list.length}개) · 상세 문구 반영 중…`);

    let style = state.activeProduct?.style || '';
    if (!style) {
      try {
        const activeRes = await fetch('/api/keyword-finder/active-product');
        const activeData = await activeRes.json();
        if (activeData?.hasProduct && activeData.style) {
          state.activeProduct = activeData;
          style = activeData.style;
        }
      } catch {}
    }
    if (!style) {
      showToast('키워드를 복사했습니다. 상품등록기에서 품번을 먼저 조회하면 바로 반영됩니다.');
      return;
    }

    try {
      const res = await fetch('/api/smartstore-seo-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          style,
          appendKeywords: list,
          target,
          mode: 'append',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '상세 문구 반영에 실패했습니다.');
      try {
        localStorage.setItem(SEO_SYNC_STORAGE_KEY, JSON.stringify({ style, target, at: Date.now() }));
      } catch {}
      const where = target === 'top' ? '상단 2줄' : '최하단 SEO';
      const addedCount = Array.isArray(data.added) ? data.added.length : 0;
      showToast(
        addedCount
          ? `품번 ${style} 상세 ${where}에 ${addedCount}개 반영·저장 완료`
          : `품번 ${style} 상세 ${where}에 이미 포함된 키워드입니다 (복사 완료)`,
      );
    } catch (err) {
      showToast(err.message || '상세 문구 반영 실패 (클립보드 복사는 완료)');
    }
  }

  function updateBulkButtons() {
    const count = state.selectedKeywords.size;
    $('sendSelectedSeoTopBtn').disabled = count === 0;
    $('sendSelectedSeoBottomBtn').disabled = count === 0;
    $('copySelectedSpaceBtn').disabled = count === 0;
    $('copySelectedCommaBtn').disabled = count === 0;
    $('sendSelectedSeoTopBtn').textContent = count ? `⬆ 선택 ${count}개 → 상단 2줄` : '⬆ 선택 → 상단 2줄';
    $('sendSelectedSeoBottomBtn').textContent = count ? `⬇ 선택 ${count}개 → 최하단 SEO` : '⬇ 선택 → 최하단 SEO';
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
      td.colSpan = 10;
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
      const diff = difficultyInfo(item.spaceLevel);
      const compPill = document.createElement('span');
      compPill.className = diff.cls;
      compPill.textContent = diff.label;
      compPill.title = diff.desc;
      tdComp.appendChild(compPill);

      const tdTier = document.createElement('td');
      tdTier.className = 'center';
      const verdict = evaluateSellerVerdict(item);
      const tierPill = document.createElement('span');
      tierPill.className = verdict.pillCls;
      tierPill.textContent = `${verdict.pill} · ${verdict.role}`;
      tierPill.title = verdict.reason;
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
      pair.append(viewBtn, cmpBtn);
      tdTools.appendChild(pair);

      tr.append(tdCheck, tdKw, tdGender, tdCat, tdTotal, tdPc, tdMo, tdComp, tdTier, tdTools);
      tbody.appendChild(tr);
    }

    $('selectAllRows').checked = rows.length > 0 && rows.every((r) => state.selectedKeywords.has(r.keyword));
    updateBulkButtons();
  }

  async function runLookup(rawQuery, { keepStyleBox = false } = {}) {
    const query = String(rawQuery ?? $('keywordInput').value).trim();
    if (!query) {
      setStatus('분석할 6자리 품번 또는 키워드를 입력해 주세요.', 'error');
      return;
    }
    // 6자리 지오다노 품번 입력 시 -> 상품 자동 조회 + 유사 단어 vs 비교 세트 자동 생성!
    if (/^\d{6}$/.test(query)) {
      await runStyleCompare(query);
      return;
    }
    if (!keepStyleBox) {
      $('styleCompareBox').hidden = true;
    }
    const btn = $('lookupSubmitBtn');
    btn.disabled = true;
    btn.textContent = '분석 중…';
    setStatus('월 조회수 · 판매 적합도 · 유사군 분석 중…');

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

      const defaultActive = data.exact.find((x) => x.isTopVolume) || data.exact[0] || null;
      if (defaultActive) {
        selectActiveKeyword(defaultActive);
      }
      setStatus(`분석 완료 · 입력 ${data.exact.length}개 · 연관 ${data.related.length}개`, 'ok');
    } catch (e) {
      setStatus(e.message || '조회 중 오류가 발생했습니다.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '분석';
    }
  }

  function exportCsv() {
    if (!state.lastResult) return;
    const rows = [...(state.lastResult.exact || []), ...getFilteredRelated()];
    const header = ['구분', '키워드', '성별판정', '여성(%)', '남성(%)', '대표카테고리', '카테고리점유율(%)', '카테고리상태', '월간조회수(최근30일)', 'PC', '모바일', '진입난이도', '판매판정', '추천용도', '판매점수(100)', '최근2주추세'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.map(esc).join(','),
      ...rows.map((r) => {
        const v = evaluateSellerVerdict(r);
        const d = difficultyInfo(r.spaceLevel);
        return [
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
          d.label,
          v.pill,
          v.role,
          r.opportunityScore,
          r.shopTrend?.hasClicks ? `${r.shopTrend.changePct > 0 ? '+' : ''}${r.shopTrend.changePct}% (${r.shopTrend.trendLabel})` : '',
        ].map(esc).join(',');
      }),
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
  $('ovSendSeoTopBtn').addEventListener('click', () => {
    if (state.activeItem) void sendKeywordsToSmartstoreSeo([state.activeItem.keyword], 'top');
  });
  $('ovSendSeoBottomBtn').addEventListener('click', () => {
    if (state.activeItem) void sendKeywordsToSmartstoreSeo([state.activeItem.keyword], 'bottom');
  });
  $('closeStyleCompareBtn').addEventListener('click', () => {
    $('styleCompareBox').hidden = true;
  });
  $('loadActiveProductBtn').addEventListener('click', () => {
    if (!state.activeProduct?.sets?.length) return;
    $('categorySelect').value = state.activeProduct.category || '50000000';
    renderStyleCompareSets(state.activeProduct, 0);
    const firstQuery = state.activeProduct.sets[0].query;
    $('keywordInput').value = firstQuery;
    updateClearBtn();
    runLookup(firstQuery, { keepStyleBox: true });
  });
  for (const chip of document.querySelectorAll('.is-sample-chip')) {
    chip.addEventListener('click', () => {
      const q = chip.dataset.q || '';
      $('keywordInput').value = q;
      updateClearBtn();
      runLookup(q);
    });
  }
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

  const KNOWN_CAT_ROOTS = /^(?:패션의류|패션잡화|여성의류|남성의류|여성언더웨어\/잠옷|남성언더웨어\/잠옷|언더웨어\/잠옷|스포츠\/레저|출산\/육아|화장품\/미용|디지털\/가전|가구\/인테리어|생활\/건강|식품|여가\/생활편의|도서|면세점)(?=\s*>)/;

  function normalizePasteCatPath(raw) {
    let s = String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/^\s*(?:\d+\s*(?:위|순위|\.)\s*|대표\s*카테고리\s*[:：]?\s*|카테고리\s*[:：]?\s*|[•·▪■▶\-]+)\s*/i, '')
      .replace(/\s*[>›»→]\s*/g, ' > ')
      .replace(/\s+/g, ' ')
      .trim();
    s = s.replace(/\s*[\(\[\|:]?\s*\d+(?:\.\d+)?\s*%.*$/, '').trim();
    s = s.replace(/\s*[\(\[]\s*[\d,]+\s*개?\s*[\)\]]\s*$/, '').trim();
    s = s.replace(/\s*>\s*$/, '').trim();
    const parts = s.split(/\s*>\s*/).map((p) => p.trim()).filter(Boolean);
    if (parts.length < 2 || parts.length > 5) return '';
    const joined = parts.join(' > ');
    if (!KNOWN_CAT_ROOTS.test(joined) || joined.length > 90) return '';
    return joined.replace(/^패션의류\s*>\s*/, '');
  }

  function parseCategoryPasteLocal(rawText) {
    const text = String(rawText || '').replace(/\r\n?/g, '\n');
    if (!text.trim()) return { ok: false, primary: '', percent: null, secondary: '' };
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const found = new Map();
    const addEntry = (pathStr, pct) => {
      const clean = normalizePasteCatPath(pathStr);
      if (!clean) return;
      const num = Number(pct);
      const validPct = Number.isFinite(num) && num > 0 && num <= 100 ? Math.round(num) : null;
      const prev = found.get(clean);
      if (!prev || (validPct !== null && (prev.percent === null || validPct > prev.percent))) {
        found.set(clean, { path: clean, percent: validPct });
      }
    };
    const inlineRe = /((?:패션의류|패션잡화|여성의류|남성의류|여성언더웨어\/잠옷|남성언더웨어\/잠옷|언더웨어\/잠옷|스포츠\/레저|출산\/육아|화장품\/미용|디지털\/가전|가구\/인테리어|생활\/건강|식품|여가\/생활편의)(?:\s*[>›»→]\s*[가-힣A-Za-z0-9\/&·\s]{1,24}){1,4})\s*[\(\[\s:\-|]*(\d{1,3}(?:\.\d+)?)\s*%/g;
    const pathOnlyRe = /((?:패션의류|패션잡화|여성의류|남성의류|여성언더웨어\/잠옷|남성언더웨어\/잠옷|언더웨어\/잠옷|스포츠\/레저|출산\/육아|화장품\/미용|디지털\/가전|가구\/인테리어|생활\/건강|식품|여가\/생활편의)(?:\s*[>›»→]\s*[가-힣A-Za-z0-9\/&·\s]{1,24}){1,4})/;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let matchedInline = false;
      for (const m of line.matchAll(inlineRe)) {
        matchedInline = true;
        addEntry(m[1], m[2]);
      }
      if (matchedInline) continue;
      const pm = line.match(pathOnlyRe);
      if (pm) {
        let pct = null;
        for (let off = 1; off <= 2 && i + off < lines.length; off++) {
          const nxt = lines[i + off];
          const pctM = nxt.match(/^[\(\[\s]*(\d{1,3}(?:\.\d+)?)\s*%[\)\]\s]*$/);
          if (pctM) { pct = pctM[1]; break; }
          if (pathOnlyRe.test(nxt)) break;
        }
        if (pct !== null) addEntry(pm[1], pct);
      }
    }
    if (!found.size) {
      const rawPaths = [];
      const pathGlobalRe = new RegExp(pathOnlyRe.source, 'g');
      for (const line of lines) {
        for (const m of line.matchAll(pathGlobalRe)) {
          const clean = normalizePasteCatPath(m[1]);
          if (clean) rawPaths.push(clean);
        }
      }
      if (rawPaths.length >= 3) {
        const counts = new Map();
        for (const p of rawPaths) counts.set(p, (counts.get(p) || 0) + 1);
        const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
        const top = sorted[0];
        const sec = sorted[1];
        return {
          ok: true,
          primary: top[0],
          percent: Math.max(1, Math.round((top[1] / rawPaths.length) * 100)),
          secondary: sec ? `${sec[0]} ${Math.max(1, Math.round((sec[1] / rawPaths.length) * 100))}%` : '',
        };
      }
      if (rawPaths.length >= 1) {
        const uniq = [...new Set(rawPaths)];
        return { ok: true, primary: uniq[0], percent: null, secondary: uniq[1] || '' };
      }
      return { ok: false, primary: '', percent: null, secondary: '' };
    }
    const items = [...found.values()].sort((a, b) => (b.percent ?? -1) - (a.percent ?? -1));
    const top = items[0];
    const sec = items[1] || null;
    return {
      ok: true,
      primary: top.path,
      percent: top.percent,
      secondary: sec ? `${sec.path}${sec.percent !== null ? ` ${sec.percent}%` : ''}` : '',
    };
  }

  const openCatModal = (initialStatus = '') => {
    if (!state.activeItem) return;
    const mc = state.activeItem.mainCategory || {};
    $('catEditKeywordLabel').textContent = `"${state.activeItem.keyword}"`;
    $('catQuickSelect').value = state.apparelCategories.includes(mc.primary) ? mc.primary : '';
    $('catPrimaryInput').value = mc.source !== 'none' ? (mc.primary || '') : '';
    $('catPercentInput').value = mc.percent !== null && mc.percent !== undefined ? String(mc.percent) : '';
    $('catSecondaryInput').value = mc.secondary || '';
    if ($('catPasteInput')) $('catPasteInput').value = '';
    if ($('catPasteHint')) {
      $('catPasteHint').textContent = '';
      $('catPasteHint').className = 'is-paste-hint';
    }
    $('catEditStatus').textContent = initialStatus || '';
    $('catEditModal').hidden = false;
    ($('catPasteInput') || $('catPrimaryInput')).focus();
  };
  const closeCatModal = () => { $('catEditModal').hidden = true; };

  const applyPastePreview = (raw) => {
    const hint = $('catPasteHint');
    if (!hint) return;
    if (!String(raw || '').trim()) {
      hint.textContent = '';
      hint.className = 'is-paste-hint';
      return;
    }
    const parsed = parseCategoryPasteLocal(raw);
    if (!parsed.ok) {
      hint.textContent = '카테고리 경로(예: 여성의류 > 니트/스웨터 74%)를 찾지 못했습니다. 아래 칸에 직접 입력해 주세요.';
      hint.className = 'is-paste-hint is-paste-err';
      return;
    }
    $('catPrimaryInput').value = parsed.primary;
    $('catPercentInput').value = parsed.percent !== null && parsed.percent !== undefined ? String(parsed.percent) : '';
    $('catSecondaryInput').value = parsed.secondary || '';
    $('catQuickSelect').value = state.apparelCategories.includes(parsed.primary) ? parsed.primary : '';
    const pctText = parsed.percent !== null ? ` (${parsed.percent}%)` : '';
    const secText = parsed.secondary ? ` · 2순위 ${parsed.secondary}` : '';
    hint.textContent = `✓ 자동 인식 완료: ${parsed.primary}${pctText}${secText} — [검증 저장]을 누르면 바로 반영됩니다.`;
    hint.className = 'is-paste-hint is-paste-ok';
  };

  if ($('catPasteInput')) {
    $('catPasteInput').addEventListener('input', (e) => applyPastePreview(e.target.value));
    $('catPasteInput').addEventListener('paste', (e) => {
      setTimeout(() => applyPastePreview(e.target.value), 10);
    });
  }

  const runLiveCategoryCheck = async ({ fromModal = false } = {}) => {
    if (!state.activeItem) return;
    const kw = state.activeItem.keyword;
    const mainBtn = $('liveCheckCategoryBtn');
    const modalBtn = $('modalLiveCheckBtn');
    const prevMainText = mainBtn ? mainBtn.textContent : '';
    const prevModalText = modalBtn ? modalBtn.textContent : '';
    if (mainBtn) { mainBtn.disabled = true; mainBtn.textContent = '실측 확인 중…'; }
    if (modalBtn) { modalBtn.disabled = true; modalBtn.textContent = '전용 크롬 읽는 중…'; }
    if (fromModal && $('catEditStatus')) $('catEditStatus').textContent = '전용 크롬의 itemscout.io에서 카테고리 비율(%)을 읽어오는 중…';
    setStatus(`"${kw}" itemscout.io 실측 카테고리 확인 중…`);
    try {
      const res = await fetch('/api/keyword-finder/category/live-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: kw,
          gender: state.activeItem.gender,
          category: $('categorySelect').value,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const msg = data.error || '전용 크롬에서 카테고리를 읽지 못했습니다.';
        setStatus(msg, 'error');
        showToast(msg);
        if (fromModal) {
          $('catEditStatus').textContent = msg;
        } else {
          openCatModal(msg);
        }
        return;
      }
      applySavedCategory(kw, data.mainCategory);
      if (fromModal) closeCatModal();
      const p = data.parsed || {};
      const pctLabel = p.percent !== null && p.percent !== undefined ? ` ${p.percent}%` : '';
      const msg = `"${kw}" 실측 반영: ${p.primary}${pctLabel}${data.note ? ` (${data.note})` : ''}`;
      setStatus(msg);
      showToast(msg);
    } catch (err) {
      const msg = err.message || '실측 확인 중 오류가 발생했습니다.';
      setStatus(msg, 'error');
      showToast(msg);
      if (fromModal && $('catEditStatus')) $('catEditStatus').textContent = msg;
    } finally {
      if (mainBtn) { mainBtn.disabled = false; mainBtn.textContent = prevMainText || '🔎 실측 확인'; }
      if (modalBtn) { modalBtn.disabled = false; modalBtn.textContent = prevModalText || '🔎 전용 크롬 자동 읽기'; }
    }
  };

  if ($('liveCheckCategoryBtn')) {
    $('liveCheckCategoryBtn').addEventListener('click', () => void runLiveCategoryCheck({ fromModal: false }));
  }
  if ($('modalLiveCheckBtn')) {
    $('modalLiveCheckBtn').addEventListener('click', () => void runLiveCategoryCheck({ fromModal: true }));
  }

  $('editCategoryBtn').addEventListener('click', () => openCatModal(''));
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

  $('sendSelectedSeoTopBtn').addEventListener('click', () => {
    const list = [...state.selectedKeywords];
    if (list.length) void sendKeywordsToSmartstoreSeo(list, 'top');
  });
  $('sendSelectedSeoBottomBtn').addEventListener('click', () => {
    const list = [...state.selectedKeywords];
    if (list.length) void sendKeywordsToSmartstoreSeo(list, 'bottom');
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
