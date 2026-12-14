(() => {
  const RECENT_KEY = 'giordano_keyword_finder_recent_v1';
  const $ = (id) => document.getElementById(id);

  const state = {
    lastResult: null,
    selectedKeywords: new Set(),
    shopApiConfigured: false,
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

  async function refreshStatus() {
    try {
      const res = await fetch('/api/keyword-finder/status');
      const data = await res.json();
      const badge = $('searchAdBadge');
      if (data.searchAdConfigured) {
        badge.className = 'kf-badge kf-badge-ok';
        badge.textContent = `검색광고 API 연결됨 (${data.searchAdCustomerIdMasked || 'OK'})`;
      } else {
        badge.className = 'kf-badge kf-badge-warn';
        badge.textContent = '검색광고 API 미설정 — 상품등록기에서 설정 필요';
      }
      state.shopApiConfigured = !!data.shopOpenApiConfigured;
      $('shopApiBadgeText').textContent = state.shopApiConfigured
        ? `쇼핑 상품수 연동됨 (${data.shopOpenApiClientIdMasked})`
        : '쇼핑 상품수 설정 (선택)';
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
    $('queriedMeta').textContent = `최근 30일 네이버 PC+모바일 실측 · ${timeStr}${data.usedShopOpenApi ? ' · 쇼핑 상품수 포함' : ''}`;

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
      const bar = document.createElement('div');
      bar.className = 'kf-split-bar';
      const pcBar = document.createElement('div');
      pcBar.className = 'kf-split-pc';
      pcBar.style.width = `${pcPct}%`;
      const moBar = document.createElement('div');
      moBar.className = 'kf-split-mo';
      moBar.style.width = `${moPct}%`;
      bar.append(pcBar, moBar);

      const legend = document.createElement('div');
      legend.className = 'kf-split-legend';
      const pcSpan = document.createElement('span');
      pcSpan.textContent = `PC ${item.pc.toLocaleString()} (${pcPct}%)`;
      const moSpan = document.createElement('span');
      moSpan.textContent = `모바일 ${item.mobile.toLocaleString()} (${moPct}%)`;
      legend.append(pcSpan, moSpan);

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
      if (item.productCount !== null) {
        addMetric('쇼핑 상품수', `${item.productCount.toLocaleString()}개`);
        addMetric('경쟁강도', item.competitionRatio !== null ? String(item.competitionRatio) : '-');
      }

      const foot = document.createElement('div');
      foot.className = 'kf-exact-card-foot';
      const topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.className = 'kf-top40-btn';
      topBtn.textContent = '1페이지 상위 40개 분석';
      topBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        runTop40Analysis(item.keyword, item.total);
      });
      foot.appendChild(topBtn);

      card.append(top, totalEl, bar, legend, metrics, foot);
      grid.appendChild(card);
    }
  }

  async function runTop40Analysis(keyword, monthlySearch = 0) {
    if (!state.shopApiConfigured) {
      showToast('상위 40개 분석을 위해 무료 네이버 쇼핑 OpenAPI 키를 먼저 입력해 주세요.');
      openModal();
      return;
    }
    const section = $('top40Section');
    section.hidden = false;
    $('top40KeywordPill').textContent = keyword;
    $('top40Sub').textContent = `"${keyword}" 네이버 쇼핑 랭킹순 1~40위 상품을 분석하고 있습니다…`;
    $('top40Summary').textContent = '';
    $('top40Categories').textContent = '';
    $('top40Keywords').textContent = '';
    $('top40ItemsBody').textContent = '';
    section.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const res = await fetch('/api/keyword-finder/top40', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword, monthlySearch }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '상위 40개 분석에 실패했습니다.');
      renderTop40Result(data);
    } catch (err) {
      $('top40Sub').textContent = err.message;
      showToast(err.message);
    }
  }

  function renderTop40Result(data) {
    $('top40KeywordPill').textContent = data.keyword;
    $('top40Sub').textContent = `실측 상위 ${data.sampleCount}개 분석 완료 · 1순위 카테고리 일치 여부와 상위 셀러 핵심어를 확인하세요.`;

    const sum = $('top40Summary');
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
    addStat('네이버 쇼핑 등록 상품수', `${(data.totalProducts || 0).toLocaleString()}개`);
    addStat(
      '실측 경쟁강도 (상품수÷조회수)',
      data.competitionRatio !== null ? `${data.competitionRatio} (${data.competitionGrade})` : '월조회수 기준 없음'
    );
    addStat(
      '1순위 노출 카테고리',
      data.primaryCategory ? `${data.primaryCategory.path} (${data.primaryCategory.ratioPct}%)` : '-'
    );
    addStat(
      '상위 40개 가격대 (중앙값/평균)',
      data.priceStats ? `${data.priceStats.median.toLocaleString()}원 / ${data.priceStats.avg.toLocaleString()}원` : '-'
    );

    const catBox = $('top40Categories');
    catBox.textContent = '';
    for (const c of (data.categories || [])) {
      const row = document.createElement('div');
      row.className = 'kf-cat-row';
      const head = document.createElement('div');
      head.className = 'kf-cat-row-head';
      const p = document.createElement('span');
      p.textContent = c.path;
      const r = document.createElement('span');
      r.textContent = `${c.count}개 (${c.ratioPct}%)`;
      head.append(p, r);
      const bar = document.createElement('div');
      bar.className = 'kf-cat-bar';
      const fill = document.createElement('div');
      fill.className = 'kf-cat-bar-fill';
      fill.style.width = `${c.ratioPct}%`;
      bar.appendChild(fill);
      row.append(head, bar);
      catBox.appendChild(row);
    }

    const kwBox = $('top40Keywords');
    kwBox.textContent = '';
    for (const k of (data.topKeywords || [])) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'kf-chip';
      chip.textContent = `${k.word} (${k.count}건 · ${k.ratioPct}%)`;
      chip.addEventListener('click', () => copyText(k.word));
      kwBox.appendChild(chip);
    }

    const tbody = $('top40ItemsBody');
    tbody.textContent = '';
    for (const it of (data.topItems || [])) {
      const tr = document.createElement('tr');
      const tdRank = document.createElement('td');
      tdRank.className = 'center kf-vol-strong';
      tdRank.textContent = String(it.rank);

      const tdTitle = document.createElement('td');
      if (it.link) {
        const a = document.createElement('a');
        a.className = 'kf-item-link';
        a.href = it.link;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = it.title;
        tdTitle.appendChild(a);
      } else {
        tdTitle.textContent = it.title;
      }

      const tdPrice = document.createElement('td');
      tdPrice.className = 'num';
      tdPrice.textContent = it.lprice ? `${it.lprice.toLocaleString()}원` : '-';

      const tdMall = document.createElement('td');
      tdMall.className = 'hide-sm';
      tdMall.textContent = it.mallName || it.brand || '-';

      const tdCat = document.createElement('td');
      tdCat.className = 'hide-md';
      tdCat.textContent = it.category || '-';

      tr.append(tdRank, tdTitle, tdPrice, tdMall, tdCat);
      tbody.appendChild(tr);
    }
  }

  function getFilteredRelated() {
    const list = state.lastResult?.related || [];
    const text = $('filterText').value.trim().toLowerCase();
    const minVol = Number($('filterMinVol').value) || 0;
    const tier = $('filterTier').value;
    const sortBy = $('sortBy').value;

    const filtered = list.filter((item) => {
      if (text && !item.keyword.toLowerCase().includes(text)) return false;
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
      if (sortBy === 'compRatio') {
        const ra = a.competitionRatio ?? 1e9;
        const rb = b.competitionRatio ?? 1e9;
        return ra - rb || b.total - a.total;
      }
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
    const showShop = !!state.lastResult.usedShopOpenApi;
    for (const col of document.querySelectorAll('.shop-col')) {
      col.hidden = !showShop;
    }

    const rows = getFilteredRelated();
    $('relatedCountBadge').textContent = `${rows.length} / ${state.lastResult.related.length}`;
    const tbody = $('relatedBody');
    tbody.textContent = '';

    if (!rows.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = showShop ? 12 : 10;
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

      const tdShop = document.createElement('td');
      tdShop.className = 'num shop-col';
      tdShop.hidden = !showShop;
      tdShop.textContent = item.productCount !== null ? item.productCount.toLocaleString() : '-';

      const tdRatio = document.createElement('td');
      tdRatio.className = 'num shop-col';
      tdRatio.hidden = !showShop;
      tdRatio.textContent = item.competitionRatio !== null ? String(item.competitionRatio) : '-';

      const tdTier = document.createElement('td');
      tdTier.className = 'center';
      const tierPill = document.createElement('span');
      tierPill.className = tierPillClass(item.tier);
      tierPill.textContent = `${item.tierLabel} ${item.opportunityScore}`;
      tdTier.appendChild(tierPill);

      const tdAdd = document.createElement('td');
      tdAdd.className = 'center';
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
      const top40Mini = document.createElement('button');
      top40Mini.type = 'button';
      top40Mini.className = 'kf-mini-btn';
      top40Mini.textContent = '상위40';
      top40Mini.addEventListener('click', () => runTop40Analysis(item.keyword, item.total));
      pair.append(addBtn, top40Mini);
      tdAdd.appendChild(pair);

      tr.append(tdCheck, tdKw, tdTotal, tdPc, tdMo, tdComp, tdDepth, tdCtr, tdShop, tdRatio, tdTier, tdAdd);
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
    setStatus('네이버 검색광고 공식 API에서 실시간 월간 조회수를 불러오는 중…');

    try {
      const res = await fetch('/api/keyword-finder/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywords: query }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '키워드 조회에 실패했습니다.');
      state.lastResult = data;
      state.selectedKeywords.clear();
      saveRecent(data.inputs.join(', '));
      renderExactCards(data);
      renderRelatedTable();
      const extra = data.shopCountError ? ` (쇼핑 상품수 알림: ${data.shopCountError})` : '';
      setStatus(`조회 완료 — 입력 ${data.exact.length}개 · 연관 키워드 ${data.related.length}개${extra}`, 'ok');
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
    const header = ['구분', '키워드', '월간총조회수', 'PC', '모바일', '광고경쟁', '광고밀도(15)', '평균클릭률(%)', '기회지수', '등급', '쇼핑상품수', '경쟁강도'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.map(esc).join(','),
      ...rows.map((r) => [
        r.isExact ? '입력키워드' : '연관키워드',
        r.keyword,
        r.total,
        r.pc,
        r.mobile,
        r.compIdx,
        r.plAvgDepth ?? '',
        r.aveCtr ?? '',
        r.opportunityScore,
        r.tierLabel,
        r.productCount ?? '',
        r.competitionRatio ?? '',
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

  for (const id of ['filterText', 'filterMinVol', 'filterTier', 'sortBy']) {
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
  $('closeTop40Btn').addEventListener('click', () => { $('top40Section').hidden = true; });

  // 쇼핑 OpenAPI 모달
  const openModal = () => {
    $('shopApiStatus').textContent = '';
    $('shopApiStatus').className = 'kf-status';
    $('shopApiModal').hidden = false;
    $('shopClientId').focus();
  };
  const closeModal = () => { $('shopApiModal').hidden = true; };

  $('openShopApiModal').addEventListener('click', openModal);
  $('closeShopApiModal').addEventListener('click', closeModal);
  $('shopApiModal').addEventListener('click', (e) => {
    if (e.target === $('shopApiModal')) closeModal();
  });

  $('shopApiForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('saveShopApiBtn');
    const st = $('shopApiStatus');
    btn.disabled = true;
    st.className = 'kf-status';
    st.textContent = '연결 확인 중…';
    try {
      const res = await fetch('/api/naver-shop-openapi-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: $('shopClientId').value.trim(),
          clientSecret: $('shopClientSecret').value.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || '저장에 실패했습니다.');
      st.className = 'kf-status ok';
      st.textContent = data.message;
      $('shopClientSecret').value = '';
      await refreshStatus();
      showToast('쇼핑 상품수 OpenAPI 연결 완료');
      setTimeout(closeModal, 700);
    } catch (err) {
      st.className = 'kf-status error';
      st.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  $('clearShopApiBtn').addEventListener('click', async () => {
    const res = await fetch('/api/naver-shop-openapi-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clear: true }),
    });
    const data = await res.json();
    $('shopApiStatus').className = 'kf-status ok';
    $('shopApiStatus').textContent = data.message || '삭제했습니다.';
    $('shopClientId').value = '';
    $('shopClientSecret').value = '';
    await refreshStatus();
  });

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
