(() => {
  const RECENT_KEY = 'giordano_keyword_finder_recent_v1';
  const $ = (id) => document.getElementById(id);

  const state = {
    lastResult: null,
    selectedKeywords: new Set(),
    insightConfigured: false,
    toastTimer: null,
  };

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
      btn.className = 'kf-chip';
      btn.textContent = q;
      btn.addEventListener('click', () => {
        $('keywordInput').value = q;
        updateClearBtn();
        runLookup(q);
      });
      container.appendChild(btn);
    }
  }

  function updateClearBtn() {
    $('clearInputBtn').hidden = !$('keywordInput').value.trim();
  }

  function setStatus(msg, type = '') {
    const el = $('statusMessage');
    el.textContent = msg || '';
    el.className = 'kf-status' + (type ? ` ${type}` : '');
  }

  function compPillClass(compIdx) {
    if (compIdx === '낮음') return 'kf-pill kf-pill-low';
    if (compIdx === '중간') return 'kf-pill kf-pill-mid';
    return 'kf-pill kf-pill-high';
  }

  function tierPillClass(tier) {
    if (tier === 'golden') return 'kf-pill kf-pill-golden';
    if (tier === 'crowded') return 'kf-pill kf-pill-crowded';
    return 'kf-pill kf-pill-main';
  }

  function formatTrendBadge(trend) {
    if (!trend || !trend.hasClicks) {
      return { text: '쇼핑 클릭 적음', cls: 'kf-trend-pill kf-trend-flat' };
    }
    const pct = trend.changePct ?? 0;
    const sign = pct > 0 ? '+' : '';
    if (pct >= 8) {
      return { text: `▲ ${sign}${pct}% ${trend.trendLabel}`, cls: 'kf-trend-pill kf-trend-up' };
    }
    if (pct <= -15) {
      return { text: `▼ ${pct}% 하락`, cls: 'kf-trend-pill kf-trend-down' };
    }
    return { text: `2주 ${sign}${pct}% 유지`, cls: 'kf-trend-pill kf-trend-flat' };
  }

  async function refreshStatus() {
    try {
      const res = await fetch('/api/keyword-finder/status');
      const data = await res.json();
      const adBadge = $('searchAdBadge');
      if (data.searchAdConfigured) {
        adBadge.className = 'kf-badge kf-badge-ok';
        adBadge.textContent = `검색광고 API 연결됨 (${data.searchAdCustomerIdMasked || 'OK'})`;
      } else {
        adBadge.className = 'kf-badge kf-badge-warn';
        adBadge.textContent = '검색광고 API 미설정';
      }
      state.insightConfigured = !!data.shoppingInsightConfigured;
      const inBadge = $('insightBadge');
      if (state.insightConfigured) {
        inBadge.className = 'kf-badge kf-badge-ok';
        inBadge.textContent = '쇼핑인사이트 연결됨';
      } else {
        inBadge.className = 'kf-badge kf-badge-warn';
        inBadge.textContent = '쇼핑인사이트 미설정';
      }
    } catch {
      $('searchAdBadge').textContent = 'API 상태 확인 실패';
    }
  }

  function renderExactCards(data) {
    const section = $('exactSection');
    const grid = $('exactGrid');
    grid.textContent = '';
    const items = data.exact || [];
    if (!items.length) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    const t = new Date(data.queriedAt);
    const timeStr = Number.isNaN(t.getTime()) ? '' : t.toLocaleTimeString('ko-KR');
    const catLabel = data.category?.label || '패션의류 전체';
    $('queriedMeta').textContent = `최근 30일 네이버 PC+모바일 실측 · 분야: ${catLabel} · ${timeStr}`;

    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'kf-exact-card' + (item.isTopVolume ? ' is-winner' : '');
      card.title = '클릭하면 키워드가 복사됩니다';
      card.addEventListener('click', () => copyText(item.keyword));

      const top = document.createElement('div');
      top.className = 'kf-exact-top';
      const kw = document.createElement('span');
      kw.className = 'kf-exact-kw';
      kw.textContent = item.keyword;
      top.appendChild(kw);
      if (item.isTopVolume) {
        const pill = document.createElement('span');
        pill.className = 'kf-winner-pill';
        pill.textContent = '조회수 1위';
        top.appendChild(pill);
      }

      const totalEl = document.createElement('div');
      totalEl.className = 'kf-exact-total';
      totalEl.textContent = item.total.toLocaleString();
      const unit = document.createElement('small');
      unit.textContent = '회 / 월';
      totalEl.appendChild(unit);

      const pcPct = item.total > 0 ? Math.round((item.pc / item.total) * 100) : 0;
      const moPct = item.total > 0 ? 100 - pcPct : 0;
      const devLine = document.createElement('div');
      devLine.className = 'kf-exact-device-line';
      devLine.textContent = `PC ${item.pc.toLocaleString()} (${pcPct}%) · 모바일 ${item.mobile.toLocaleString()} (${moPct}%)`;

      // 직관적인 성별 판정 + 여/남 비율 바
      const g = item.gender || { dominant: 'unknown', label: '성별 미확인', femalePct: null, malePct: null };
      const gBox = document.createElement('div');
      gBox.className = 'kf-gender-box' + (
        g.dominant === 'female' ? ' is-female'
          : g.dominant === 'male' ? ' is-male'
            : g.dominant === 'unisex' ? ' is-unisex' : ''
      );
      const gHead = document.createElement('div');
      gHead.className = 'kf-gender-head';
      const gTitle = document.createElement('span');
      gTitle.className = g.dominant === 'female' ? 'kf-gender-title-f'
        : g.dominant === 'male' ? 'kf-gender-title-m' : 'kf-gender-title-u';
      gTitle.textContent = g.dominant === 'female' ? `클릭 성별 · ${g.label}`
        : g.dominant === 'male' ? `클릭 성별 · ${g.label}`
          : g.dominant === 'unisex' ? `클릭 성별 · ${g.label}` : '클릭 성별 데이터 부족';
      gHead.appendChild(gTitle);

      if (g.femalePct !== null && g.malePct !== null) {
        const gPcts = document.createElement('span');
        gPcts.className = 'kf-gender-pcts';
        gPcts.textContent = `여 ${g.femalePct}% · 남 ${g.malePct}%`;
        gHead.appendChild(gPcts);
        gBox.appendChild(gHead);
        const gBar = document.createElement('div');
        gBar.className = 'kf-gender-bar';
        const fBar = document.createElement('div');
        fBar.className = 'kf-gender-bar-f';
        fBar.style.width = `${g.femalePct}%`;
        const mBar = document.createElement('div');
        mBar.className = 'kf-gender-bar-m';
        mBar.style.width = `${g.malePct}%`;
        gBar.append(fBar, mBar);
        gBox.appendChild(gBar);
      } else {
        gBox.appendChild(gHead);
      }

      // 대표 카테고리 표시 (1순위: ItemScout 실측 분할%/대표, 2순위: 실측 성별+품목 결합)
      const mc = item.mainCategory || { primary: '복합 (품목 미지정)', percent: null, secondary: '', source: 'none', badge: '', mismatchWarning: '' };
      const catRow = document.createElement('div');
      catRow.className = 'kf-cat-card-row';
      const catLabel = document.createElement('div');
      catLabel.className = 'kf-cat-card-label';
      catLabel.textContent = mc.queriedOn ? `대표 카테고리 (${mc.queriedOn.slice(2, 7)})` : '대표 카테고리';
      catRow.appendChild(catLabel);
      const catTop = document.createElement('div');
      catTop.className = 'kf-cat-card-top';
      const catPath = document.createElement('span');
      catPath.className = 'kf-cat-card-path';
      catPath.textContent = mc.percent !== null ? `${mc.primary} ${mc.percent}%` : mc.primary;
      catTop.appendChild(catPath);
      if (mc.badge) {
        const srcPill = document.createElement('span');
        srcPill.className = 'kf-cat-src ' + (mc.source === 'itemscout' ? 'kf-cat-src-db' : 'kf-cat-src-est');
        srcPill.textContent = mc.badge;
        catTop.appendChild(srcPill);
      }
      catRow.appendChild(catTop);
      if (mc.secondary) {
        const catSub = document.createElement('div');
        catSub.className = 'kf-cat-card-sub';
        catSub.textContent = `2순위: ${mc.secondary}`;
        catRow.appendChild(catSub);
      }
      if (mc.mismatchWarning) {
        const warnEl = document.createElement('div');
        warnEl.className = 'kf-cat-warn';
        warnEl.textContent = `⚠ ${mc.mismatchWarning}`;
        catRow.appendChild(warnEl);
      }

      const metrics = document.createElement('div');
      metrics.className = 'kf-exact-metrics';
      const addMetric = (label, val) => {
        const row = document.createElement('div');
        row.className = 'kf-metric';
        const s = document.createElement('span');
        s.textContent = label;
        const st = document.createElement('strong');
        st.textContent = val;
        row.append(s, st);
        metrics.appendChild(row);
      };
      addMetric('광고경쟁', item.compIdx || '-');
      addMetric('광고밀도', item.plAvgDepth === null ? '-' : `${item.plAvgDepth} / 15`);
      addMetric('클릭률', item.aveCtr ? `${item.aveCtr}%` : '-');
      addMetric('기회지수', `${item.opportunityScore}점 (${item.tierLabel})`);

      const foot = document.createElement('div');
      foot.className = 'kf-exact-card-foot';
      const tb = formatTrendBadge(item.shopTrend);
      const trendEl = document.createElement('span');
      trendEl.className = tb.cls;
      trendEl.textContent = tb.text;

      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'kf-insight-btn';
      detailBtn.textContent = '12개월·타깃 분석';
      detailBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        runInsightDetail(item.keyword);
      });
      foot.append(trendEl, detailBtn);

      card.append(top, totalEl, devLine, gBox, catRow, metrics, foot);
      grid.appendChild(card);
    }
  }

  async function runInsightDetail(keyword) {
    if (!state.insightConfigured) {
      showToast('NAVER API HUB 쇼핑인사이트 키 설정이 필요합니다.');
      return;
    }
    const section = $('insightSection');
    section.hidden = false;
    $('insightKeywordPill').textContent = keyword;
    $('insightSub').textContent = `"${keyword}" 최근 12개월 성수기·성별·연령·기기 쇼핑 클릭 데이터를 불러오는 중…`;
    $('insightSummary').textContent = '';
    $('insightMonthlyChart').textContent = '';
    $('insightGenderDevice').textContent = '';
    $('insightAgeChart').textContent = '';
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const res = await fetch('/api/keyword-finder/insight', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword,
          category: $('categorySelect').value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '쇼핑인사이트 상세 조회에 실패했습니다.');
      renderInsightDetail(data);
    } catch (err) {
      $('insightSub').textContent = err.message;
      showToast(err.message);
    }
  }

  function renderInsightDetail(data) {
    $('insightKeywordPill').textContent = `${data.keyword} · ${data.category?.label || ''}`;
    $('insightSub').textContent = `분석 기간 ${data.period?.startDate || ''} ~ ${data.period?.endDate || ''} (NAVER API HUB 실측)`;

    const sum = $('insightSummary');
    sum.textContent = '';
    const addStat = (label, val) => {
      const box = document.createElement('div');
      box.className = 'kf-stat-box';
      const sp = document.createElement('span');
      sp.textContent = label;
      const st = document.createElement('strong');
      st.textContent = val;
      box.append(sp, st);
      sum.appendChild(box);
    };
    addStat('성수기 피크 월', data.peakMonth ? `${data.peakMonth.period} (지수 ${data.peakMonth.ratio})` : '클릭 데이터 없음');
    addStat('핵심 성별 타깃', data.gender?.topLabel || '-');
    addStat('핵심 연령 타깃', data.topAge ? `${data.topAge.label} (${data.topAge.pct}%)` : '-');
    addStat('쇼핑 접속 기기', data.device?.topLabel || '-');

    // 12개월 세로 막대 차트
    const chart = $('insightMonthlyChart');
    chart.textContent = '';
    const series = data.monthlySeries || [];
    if (!series.length) {
      chart.textContent = '해당 분야의 최근 12개월 쇼핑 클릭 데이터가 없습니다.';
    } else {
      const maxVal = Math.max(...series.map((s) => s.ratio), 1);
      for (const pt of series) {
        const col = document.createElement('div');
        col.className = 'kf-month-col' + (data.peakMonth && pt.period === data.peakMonth.period ? ' is-peak' : '');
        const valEl = document.createElement('span');
        valEl.className = 'kf-month-val';
        valEl.textContent = String(Math.round(pt.ratio));
        const wrap = document.createElement('div');
        wrap.className = 'kf-month-bar-wrap';
        const bar = document.createElement('div');
        bar.className = 'kf-month-bar';
        bar.style.height = `${Math.max(4, Math.round((pt.ratio / maxVal) * 100))}%`;
        bar.title = `${pt.period}: ${pt.ratio}`;
        wrap.appendChild(bar);
        const lbl = document.createElement('span');
        lbl.className = 'kf-month-lbl';
        lbl.textContent = pt.label;
        col.append(valEl, wrap, lbl);
        chart.appendChild(col);
      }
    }

    // 성별 + 기기 바
    const gd = $('insightGenderDevice');
    gd.textContent = '';
    const addSplit = (titleLeft, pctLeft, clsLeft, titleRight, pctRight, clsRight) => {
      const block = document.createElement('div');
      block.className = 'kf-gd-block';
      const head = document.createElement('div');
      head.className = 'kf-gd-head';
      const l = document.createElement('span');
      l.textContent = `${titleLeft} ${pctLeft}%`;
      const r = document.createElement('span');
      r.textContent = `${titleRight} ${pctRight}%`;
      head.append(l, r);
      const bar = document.createElement('div');
      bar.className = 'kf-gd-bar';
      const b1 = document.createElement('div');
      b1.className = clsLeft;
      b1.style.width = `${pctLeft}%`;
      const b2 = document.createElement('div');
      b2.className = clsRight;
      b2.style.width = `${pctRight}%`;
      bar.append(b1, b2);
      block.append(head, bar);
      gd.appendChild(block);
    };
    if (data.gender?.hasData) {
      addSplit('여성', data.gender.femalePct, 'kf-gd-f', '남성', data.gender.malePct, 'kf-gd-m');
    } else {
      const empty = document.createElement('p');
      empty.className = 'kf-sub';
      empty.textContent = '성별 클릭 데이터가 부족합니다.';
      gd.appendChild(empty);
    }
    if (data.device?.hasData) {
      addSplit('모바일', data.device.mobilePct, 'kf-gd-mo', 'PC', data.device.pcPct, 'kf-gd-pc');
    }

    // 연령대 가로 막대
    const ageBox = $('insightAgeChart');
    ageBox.textContent = '';
    const ages = data.ages || [];
    const maxAge = Math.max(...ages.map((a) => a.pct), 1);
    for (const a of ages) {
      const row = document.createElement('div');
      row.className = 'kf-age-row' + (data.topAge && a.code === data.topAge.code ? ' is-top' : '');
      const lbl = document.createElement('span');
      lbl.textContent = a.label;
      const bar = document.createElement('div');
      bar.className = 'kf-age-bar';
      const fill = document.createElement('div');
      fill.className = 'kf-age-fill';
      fill.style.width = `${Math.round((a.pct / maxAge) * 100)}%`;
      bar.appendChild(fill);
      const pct = document.createElement('span');
      pct.className = 'kf-age-pct';
      pct.textContent = `${a.pct}%`;
      row.append(lbl, bar, pct);
      ageBox.appendChild(row);
    }
  }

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
      if (tier === 'lowComp' && !['낮음', '중간'].includes(item.compIdx)) return false;
      if (tier === 'main' && item.tier !== 'main') return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === 'opportunity') return b.opportunityScore - a.opportunityScore || b.total - a.total;
      if (sortBy === 'lowDepth') {
        const da = a.plAvgDepth ?? 99;
        const db = b.plAvgDepth ?? 99;
        return da - db || b.total - a.total;
      }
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
      td.style.color = '#76685e';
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
        sp.className = 'kf-cat-cell-muted';
        sp.textContent = '-';
        td.appendChild(sp);
        return;
      }
      const sp = document.createElement('span');
      sp.className = 'kf-cat-cell';
      sp.textContent = mc.percent !== null ? `${mc.primary} ${mc.percent}%` : mc.primary;
      if (mc.source === 'itemscout') {
        sp.title = mc.mismatchWarning || `ItemScout ${mc.badge}${mc.secondary ? ` (2순위: ${mc.secondary})` : ''}`;
        const tag = document.createElement('span');
        tag.className = 'kf-cat-src ' + (mc.mismatchWarning ? 'kf-pill-golden' : 'kf-cat-src-db');
        tag.style.marginLeft = '5px';
        tag.textContent = mc.mismatchWarning ? '⚠ 불일치' : (mc.percent !== null ? '실측' : '대표');
        td.append(sp, tag);
      } else {
        sp.title = mc.badge || '추정';
        td.appendChild(sp);
      }
    };

    const renderGenderCell = (td, item, catTd) => {
      td.textContent = '';
      const g = item.gender || { dominant: 'unknown', source: 'none' };
      if (g.source === 'api') {
        const pill = document.createElement('span');
        pill.className = g.dominant === 'female' ? 'kf-gpill kf-gpill-female'
          : g.dominant === 'male' ? 'kf-gpill kf-gpill-male' : 'kf-gpill kf-gpill-unisex';
        pill.textContent = g.shortLabel;
        pill.title = `실측: 여성 ${g.femalePct}% / 남성 ${g.malePct}%`;
        td.appendChild(pill);
        return;
      }
      if (g.source === 'keyword') {
        const pill = document.createElement('span');
        pill.className = g.dominant === 'female' ? 'kf-gpill kf-gpill-soft-female' : 'kf-gpill kf-gpill-soft-male';
        pill.textContent = g.shortLabel;
        pill.title = '키워드 표기 기준 (클릭 시 실측 조회)';
        pill.style.cursor = 'pointer';
        pill.addEventListener('click', () => loadSingleGender(item, td, catTd));
        td.appendChild(pill);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'kf-mini-btn';
      btn.textContent = '확인';
      btn.title = 'NAVER API HUB 실측 성별 비중 조회';
      btn.addEventListener('click', () => loadSingleGender(item, td, catTd));
      td.appendChild(btn);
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

    for (const item of rows) {
      const tr = document.createElement('tr');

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
      kwBtn.className = 'kf-kw-btn';
      kwBtn.textContent = item.keyword;
      kwBtn.title = '클릭하면 키워드 복사';
      kwBtn.addEventListener('click', () => copyText(item.keyword));
      tdKw.appendChild(kwBtn);

      const tdCat = document.createElement('td');
      tdCat.className = 'hide-sm';
      renderCategoryCell(tdCat, item);

      const tdGender = document.createElement('td');
      tdGender.className = 'center';
      renderGenderCell(tdGender, item, tdCat);

      const tdTotal = document.createElement('td');
      tdTotal.className = 'num kf-vol-strong';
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
      compPill.className = compPillClass(item.compIdx);
      compPill.textContent = item.compIdx || '-';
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
      tierPill.textContent = `${item.tierLabel} ${item.opportunityScore}`;
      tdTier.appendChild(tierPill);

      const tdTools = document.createElement('td');
      tdTools.className = 'center';
      const pair = document.createElement('div');
      pair.className = 'kf-action-pair';
      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'kf-mini-btn';
      addBtn.textContent = '+ 비교';
      addBtn.addEventListener('click', () => {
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
      const insightBtn = document.createElement('button');
      insightBtn.type = 'button';
      insightBtn.className = 'kf-mini-btn';
      insightBtn.textContent = '인사이트';
      insightBtn.addEventListener('click', () => runInsightDetail(item.keyword));
      pair.append(addBtn, insightBtn);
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
      setStatus('조회할 키워드를 입력해 주세요.', 'error');
      return;
    }
    const btn = $('lookupSubmitBtn');
    btn.disabled = true;
    btn.textContent = '조회 중…';
    setStatus('검색광고 조회수 + 쇼핑인사이트 클릭 추세를 함께 불러오는 중…');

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
      if (!res.ok) throw Error(data.error || '키워드 조회에 실패했습니다.');
      state.lastResult = data;
      state.selectedKeywords.clear();
      saveRecent(data.inputs.join(', '));
      renderExactCards(data);
      renderRelatedTable();
      const trendNote = data.usedShoppingInsight ? ' · 쇼핑인사이트 2주 추세 반영' : '';
      setStatus(`조회 완료 — 입력 ${data.exact.length}개 · 연관 키워드 ${data.related.length}개${trendNote}`, 'ok');
    } catch (e) {
      setStatus(e.message || '조회 중 오류가 발생했습니다.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '조회하기';
    }
  }

  function exportCsv() {
    if (!state.lastResult) return;
    const rows = [...(state.lastResult.exact || []), ...getFilteredRelated()];
    const header = ['구분', '키워드', '성별판정', '여성(%)', '남성(%)', '주카테고리', '카테고리점유율(%)', '카테고리출처', '월간총조회수(최근30일)', 'PC', '모바일', '광고경쟁', '광고밀도(15)', '평균클릭률(%)', '기회지수', '등급', '쇼핑2주추세'];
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
        r.compIdx,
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
    a.download = `키워드조회_${(state.lastResult.inputs[0] || '결과').replace(/[^\w가-힣-]/g, '_')}.csv`;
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

  for (const chip of document.querySelectorAll('.kf-sample-chip')) {
    chip.addEventListener('click', () => {
      const q = chip.dataset.q || '';
      $('keywordInput').value = q;
      updateClearBtn();
      runLookup(q);
    });
  }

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
  $('closeInsightBtn').addEventListener('click', () => { $('insightSection').hidden = true; });

  // 초기 실행 및 URL ?q= 지원
  refreshStatus();
  renderRecent();
  const initialQ = new URLSearchParams(window.location.search).get('q');
  if (initialQ && initialQ.trim()) {
    $('keywordInput').value = initialQ.trim();
    updateClearBtn();
    runLookup(initialQ.trim());
  } else {
    $('keywordInput').focus();
  }
})();
