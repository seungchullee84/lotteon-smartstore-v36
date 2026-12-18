(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const panel = document.createElement('details');
  panel.id = 'salesDiagnosticsPanel';
  panel.className = 'sales-diag-panel';
  panel.innerHTML = `
    <summary class="sales-diag-summary">
      <span class="sales-diag-title">📈 매장 SALES 4분면 SEO 진단 · 엑셀 학습</span>
      <span id="salesDiagBadge" class="sales-diag-badge">확인 중…</span>
    </summary>
    <div class="sales-diag-body" id="salesDiagDropZone">
      <div class="sales-diag-toolbar">
        <input type="file" id="salesDiagFileInput" accept=".xlsx,.xls,.csv,.tsv" hidden>
        <button type="button" id="salesDiagUploadBtn">📂 SALES / 검색어 엑셀 업로드</button>
        <button type="button" id="salesDiagClearBtn" class="secondary" hidden>진단 초기화</button>
        <span class="sales-diag-privacy">로컬 <code>data/</code> 전용 저장 · GitHub·드라이브 제외</span>
      </div>
      <p class="sales-diag-guide">스마트스토어 비즈어드바이저 <strong>[데이터 테이블(SALES)] .xlsx</strong>를 그대로 올리면 4분면 SEO 진단 + 14일 급락 감지 + 순판매 검증 키워드 학습을 한 번에 처리합니다. (검색어 통계 엑셀도 자동 인식)</p>
      <p id="salesDiagMsg" class="sales-diag-msg" role="status" aria-live="polite" hidden></p>
      <div id="salesDiagKpis" class="sales-diag-kpis" hidden></div>
      <div id="salesDiagWorkspace" hidden>
        <div class="sales-diag-controls">
          <div id="salesDiagTabs" class="sales-diag-tabs" role="tablist" aria-label="4분면 진단 분류"></div>
          <input type="search" id="salesDiagSearch" class="sales-diag-search" placeholder="상품명 · 품번 · 카테고리 필터" autocomplete="off">
        </div>
        <p id="salesDiagTabDesc" class="sales-diag-tab-desc"></p>
        <div id="salesDiagList" class="sales-diag-list"></div>
      </div>
      <div id="salesDiagKeywordsWrap" class="sales-diag-keywords-wrap" hidden>
        <div class="sales-diag-keywords-head">
          <strong>🏆 SEO 자동 가중치 반영 중인 매장 검증 키워드</strong>
          <span id="salesDiagKeywordsMeta" class="sales-diag-keywords-meta"></span>
        </div>
        <div id="salesDiagKeywordsChips" class="sales-diag-keywords-chips"></div>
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

  const badgeEl = panel.querySelector('#salesDiagBadge');
  const dropZone = panel.querySelector('#salesDiagDropZone');
  const fileInput = panel.querySelector('#salesDiagFileInput');
  const uploadBtn = panel.querySelector('#salesDiagUploadBtn');
  const clearBtn = panel.querySelector('#salesDiagClearBtn');
  const msgEl = panel.querySelector('#salesDiagMsg');
  const kpisEl = panel.querySelector('#salesDiagKpis');
  const workspaceEl = panel.querySelector('#salesDiagWorkspace');
  const tabsEl = panel.querySelector('#salesDiagTabs');
  const searchEl = panel.querySelector('#salesDiagSearch');
  const tabDescEl = panel.querySelector('#salesDiagTabDesc');
  const listEl = panel.querySelector('#salesDiagList');
  const kwWrapEl = panel.querySelector('#salesDiagKeywordsWrap');
  const kwMetaEl = panel.querySelector('#salesDiagKeywordsMeta');
  const kwChipsEl = panel.querySelector('#salesDiagKeywordsChips');

  const TAB_META = [
    {
      key: 'expand',
      label: '🔥 SEO 확장 1순위',
      desc: '전환율은 매장 평균 이상인데 유입이 적은 숨은 알짜 상품입니다. 상품명·태그·상세 하단 SEO를 확장하면 매출 상승 효과가 큽니다.',
    },
    {
      key: 'inspect',
      label: '🚨 상세·환불 점검',
      desc: '유입은 많지만 전환율이 평균 대비 낮거나 환불율이 25% 이상인 상품입니다. 대표컷·상품명 앞 22자·비시즌어·사이즈 안내를 점검하세요.',
    },
    {
      key: 'protect',
      label: '🏆 효자 보호',
      desc: '유입과 전환율이 모두 우수한 핵심 효자 상품입니다. 기존 상위 노출 중인 상품명의 핵심어를 함부로 바꾸지 않는 것이 안전합니다.',
    },
    {
      key: 'dropping',
      label: '📉 최근 14일 급락',
      desc: '직전 구간 대비 최근 14일 일평균 방문수가 40% 이상 하락한 상품입니다. 시즌 변화·품절 옵션·경쟁 가격을 점검하세요.',
    },
  ];

  let activeTab = 'expand';
  let currentDiagnostics = null;
  let currentLearning = null;

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function formatWonShort(won) {
    const n = Number(won) || 0;
    if (n >= 100000000) {
      const eok = Math.floor(n / 100000000);
      const man = Math.round((n % 100000000) / 10000);
      return man > 0 ? `${eok}억 ${man.toLocaleString()}만` : `${eok}억`;
    }
    if (n >= 10000) return `${Math.round(n / 10000).toLocaleString()}만`;
    return `${n.toLocaleString()}원`;
  }

  function setMessage(text, type = 'info') {
    msgEl.textContent = text || '';
    msgEl.dataset.type = type;
    msgEl.hidden = !text;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function openStyleInCollector(styleCode, { exact = false, hint = '' } = {}) {
    const styleInput = document.getElementById('style');
    const collectBtn = document.getElementById('collect');
    if (!styleInput) return;

    if (exact && /^\d{6}$/.test(styleCode)) {
      styleInput.value = styleCode;
      styleInput.dispatchEvent(new Event('input', { bubbles: true }));
      styleInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      styleInput.focus();
      if (collectBtn && !collectBtn.disabled) {
        setMessage(`품번 ${styleCode}을 입력하고 공식몰 수집을 시작합니다.`, 'good');
        collectBtn.click();
      } else {
        setMessage(`품번 ${styleCode}을 입력칸에 채웠습니다. [2. 공식몰 정보 수집]을 눌러 주세요.`, 'info');
      }
      return;
    }

    if (styleCode && /^\d{6}$/.test(styleCode)) {
      styleInput.value = styleCode;
      styleInput.dispatchEvent(new Event('input', { bubbles: true }));
      styleInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      styleInput.focus();
      styleInput.select();
      setMessage(`상품명 뒤 5자리(${hint})로 추정한 품번 ${styleCode}을 채웠습니다. 앞자리(0 또는 3)를 확인한 뒤 [2. 공식몰 정보 수집]을 눌러 주세요.`, 'info');
      return;
    }

    if (hint) {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(hint).catch(() => {});
      }
      styleInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      styleInput.focus();
      setMessage(`단축 품번(${hint})은 4자리여서 전체 6자리 품번 확인이 필요합니다. 코드(${hint})를 복사했습니다.`, 'info');
    }
  }

  function renderTabs() {
    if (!currentDiagnostics) return;
    const counts = currentDiagnostics.summary?.counts || {};
    tabsEl.replaceChildren();
    for (const tab of TAB_META) {
      const cnt = Number(counts[tab.key] || 0);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'sales-diag-tab' + (activeTab === tab.key ? ' is-active' : '');
      btn.setAttribute('aria-selected', activeTab === tab.key ? 'true' : 'false');
      btn.dataset.tab = tab.key;
      btn.innerHTML = `${escapeHtml(tab.label)} <span class="sales-diag-tab-count">${cnt}</span>`;
      btn.addEventListener('click', () => {
        activeTab = tab.key;
        renderTabs();
        renderList();
      });
      tabsEl.appendChild(btn);
    }
    const meta = TAB_META.find(t => t.key === activeTab);
    tabDescEl.textContent = meta ? meta.desc : '';
  }

  function renderList() {
    if (!currentDiagnostics) return;
    const rawItems = currentDiagnostics.buckets?.[activeTab] || [];
    const query = (searchEl.value || '').trim().toLowerCase();
    const items = query
      ? rawItems.filter(p => (
        (p.name || '').toLowerCase().includes(query)
        || (p.style || '').includes(query)
        || (p.inferredStyle || '').includes(query)
        || (p.styleHint || '').includes(query)
        || (p.category || '').toLowerCase().includes(query)
      ))
      : rawItems;

    listEl.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'sales-diag-empty';
      empty.textContent = query
        ? `'${searchEl.value.trim()}' 검색 조건에 맞는 상품이 없습니다.`
        : '이 분류에 해당하는 상품이 없습니다.';
      listEl.appendChild(empty);
      return;
    }

    for (const p of items) {
      const card = document.createElement('article');
      card.className = `sales-diag-item is-${activeTab}`;

      const styleBadge = p.styleExact
        ? (p.styleMatchSource === 'local-catalog'
          ? `<span class="sales-diag-pill is-style" title="이 PC의 수집·사진 기록에서 상품명 축약 코드(${escapeHtml(p.styleHint)})와 일치하는 6자리 품번을 자동 매칭했습니다">매칭 ${escapeHtml(p.style)}</span>`
          : `<span class="sales-diag-pill is-style">품번 ${escapeHtml(p.style)}</span>`)
        : (p.inferredStyle
          ? `<span class="sales-diag-pill is-style-guess" title="상품명 뒤 ${escapeHtml(String((p.styleHint || '').length))}자리(${escapeHtml(p.styleHint)}) 기반 추정${Array.isArray(p.candidateStyles) && p.candidateStyles.length > 1 ? ' · 후보: ' + escapeHtml(p.candidateStyles.join(', ')) : ''}">추정 ${escapeHtml(p.inferredStyle)}?</span>`
          : (p.styleHint ? `<span class="sales-diag-pill is-style-short">단축 ${escapeHtml(p.styleHint)}</span>` : ''));

      const dropBadge = p.isDropping
        ? `<span class="sales-diag-pill is-drop">📉 최근14일 -${p.dropPct}% (${p.prevVisitsPerDay}→${p.recentVisitsPerDay}/일)</span>`
        : '';

      const refundCls = p.refundRate >= 25 ? ' is-warn' : '';
      const cvrCls = p.cvr >= (currentDiagnostics.summary?.avgCvr || 0) ? ' is-good' : ' is-low';

      const hintsHtml = (p.hints || []).length
        ? `<ul class="sales-diag-hints">${p.hints.map(h => `<li>${escapeHtml(h)}</li>`).join('')}</ul>`
        : '';

      let actionBtnHtml = '';
      if (p.styleExact && p.style) {
        actionBtnHtml = `<button type="button" class="sales-diag-open-btn" data-action="exact" data-style="${escapeHtml(p.style)}">🔍 품번 수집</button>`;
      } else if (p.inferredStyle) {
        actionBtnHtml = `<button type="button" class="sales-diag-open-btn secondary" data-action="guess" data-style="${escapeHtml(p.inferredStyle)}" data-hint="${escapeHtml(p.styleHint)}">✏️ ${escapeHtml(p.inferredStyle)}? 채우기</button>`;
      } else if (p.styleHint) {
        actionBtnHtml = `<button type="button" class="sales-diag-open-btn secondary" data-action="copy" data-hint="${escapeHtml(p.styleHint)}">📋 ${escapeHtml(p.styleHint)} 복사</button>`;
      }

      card.innerHTML = `
        <div class="sales-diag-item-main">
          <div class="sales-diag-item-top">
            <strong class="sales-diag-item-name">${escapeHtml(p.name)}</strong>
            <div class="sales-diag-item-pills">
              ${styleBadge}
              ${p.category ? `<span class="sales-diag-pill">${escapeHtml(p.category)}</span>` : ''}
              ${dropBadge}
            </div>
          </div>
          <div class="sales-diag-metrics">
            <span>방문 <b>${Number(p.visits || 0).toLocaleString()}</b></span>
            <span>결제 <b>${Number(p.orders || 0).toLocaleString()}</b> (순 ${Number(p.netOrders || 0).toLocaleString()})</span>
            <span class="metric-cvr${cvrCls}">전환 <b>${p.cvr}%</b></span>
            <span class="metric-refund${refundCls}">환불 <b>${p.refundRate}%</b></span>
            <span>순매출 <b>${formatWonShort(p.netSales)}</b></span>
          </div>
          ${hintsHtml}
        </div>
        <div class="sales-diag-item-actions">${actionBtnHtml}</div>
      `;

      const openBtn = card.querySelector('.sales-diag-open-btn');
      if (openBtn) {
        openBtn.addEventListener('click', () => {
          const act = openBtn.dataset.action;
          openStyleInCollector(openBtn.dataset.style || '', {
            exact: act === 'exact',
            hint: openBtn.dataset.hint || '',
          });
        });
      }

      listEl.appendChild(card);
    }
  }

  function renderLearningKeywords(summary) {
    const list = summary?.topKeywords || [];
    const total = Number(summary?.totalKeywords || 0);
    if (!total || !list.length) {
      kwWrapEl.hidden = true;
      return;
    }
    kwWrapEl.hidden = false;
    kwMetaEl.textContent = `누적 ${total.toLocaleString()}개 (판매검증 ${Number(summary.convertedKeywords || 0).toLocaleString()}개) · 상품명·태그 최적화 시 자동 가중치 적용`;
    kwChipsEl.replaceChildren();
    for (const kw of list.slice(0, 16)) {
      const chip = document.createElement('span');
      chip.className = 'sales-diag-kw-chip';
      const stat = kw.orders > 0 ? `순결제 ${kw.orders}건` : `유입 ${kw.clicks}`;
      chip.textContent = `${kw.display || kw.keyword} · ${stat}`;
      kwChipsEl.appendChild(chip);
    }
  }

  function renderState(data) {
    currentDiagnostics = data?.diagnostics || null;
    currentLearning = data?.storeLearningSummary || null;

    const kwCount = Number(currentLearning?.totalKeywords || 0);

    if (!currentDiagnostics) {
      badgeEl.textContent = kwCount > 0 ? `학습 ${kwCount}키워드 · SALES 미업로드` : '엑셀 업로드 대기';
      kpisEl.hidden = true;
      workspaceEl.hidden = true;
      clearBtn.hidden = kwCount === 0;
      renderLearningKeywords(currentLearning);
      return;
    }

    const s = currentDiagnostics.summary || {};
    const c = s.counts || {};
    const period = currentDiagnostics.period || {};

    badgeEl.textContent = `${s.productCount || 0}상품 · 확장 ${c.expand || 0} · 점검 ${c.inspect || 0} · 급락 ${c.dropping || 0}${kwCount ? ` · 학습 ${kwCount}어` : ''}`;
    clearBtn.hidden = false;

    kpisEl.hidden = false;
    kpisEl.innerHTML = `
      <div class="sales-diag-kpi"><span>분석 기간</span><strong>${escapeHtml(period.label || '-')}</strong><small>${period.totalDays || 0}일 · ${Number(s.productCount || 0).toLocaleString()}개 상품</small></div>
      <div class="sales-diag-kpi"><span>총 방문수</span><strong>${Number(s.totalVisits || 0).toLocaleString()}회</strong><small>고유입 기준 ${Number(s.visitThreshold || 0).toLocaleString()}회↑</small></div>
      <div class="sales-diag-kpi"><span>순결제 · 순매출</span><strong>${formatWonShort(s.totalNetSales)}</strong><small>순 ${Number(s.netOrders || 0).toLocaleString()}건 (총 ${Number(s.totalOrders || 0).toLocaleString()}건)</small></div>
      <div class="sales-diag-kpi"><span>평균 전환 · 환불</span><strong>${s.avgCvr ?? 0}% / ${s.avgRefundRate ?? 0}%</strong><small>환불 ${Number(s.totalRefunds || 0).toLocaleString()}건</small></div>
      <div class="sales-diag-kpi"><span>SEO 자동 학습</span><strong>${kwCount.toLocaleString()}개 키워드</strong><small>순판매 검증 가중치 연동</small></div>
    `;

    // 현재 탭에 항목이 없으면 첫 비어있지 않은 탭으로 자동 전환
    if (!(currentDiagnostics.buckets?.[activeTab]?.length)) {
      const firstNonEmpty = TAB_META.find(t => (currentDiagnostics.buckets?.[t.key]?.length || 0) > 0);
      if (firstNonEmpty) activeTab = firstNonEmpty.key;
    }

    workspaceEl.hidden = false;
    renderTabs();
    renderList();
    renderLearningKeywords(currentLearning);
  }

  async function refreshState() {
    try {
      const res = await fetch('/api/store-sales-diagnostics');
      if (!res.ok) return;
      renderState(await res.json());
    } catch {
      badgeEl.textContent = '엑셀 업로드 대기';
    }
  }

  async function uploadExcelFile(file) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setMessage('파일 크기가 10MB를 초과합니다. 기간을 나누어 내려받아 주세요.', 'error');
      return;
    }
    uploadBtn.disabled = true;
    const origText = uploadBtn.textContent;
    uploadBtn.textContent = '엑셀 분석 중…';
    setMessage(`'${file.name}' 파일을 분석하고 4분면 진단 + 순판매 키워드를 학습하고 있습니다…`, 'info');
    try {
      const buf = await file.arrayBuffer();
      const contentBase64 = arrayBufferToBase64(buf);
      const activeChannel = document.body?.dataset?.channel === 'lotte' ? 'lotte' : 'smartstore';
      const res = await fetch('/api/store-sales-diagnostics/upload', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          channel: activeChannel,
          contentBase64,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || '엑셀 분석에 실패했습니다. 파일 형식을 확인해 주세요.', 'error');
        return;
      }
      renderState(data);
      if (data.kind === 'sales-diagnostics') {
        const s = data.diagnostics?.summary || {};
        const kwAdded = data.learning?.duplicate
          ? '기존 동일 파일 키워드 유지(중복 방지)'
          : `검증 키워드 ${data.learning?.addedKeywords || 0}개 신규 · ${data.learning?.updatedKeywords || 0}개 갱신`;
        setMessage(`진단 완료 · ${s.productCount || 0}개 상품 집계 (SEO 확장 1순위 ${s.counts?.expand || 0}건, 점검 ${s.counts?.inspect || 0}건, 효자 ${s.counts?.protect || 0}건, 급락 ${s.counts?.dropping || 0}건) · ${kwAdded}`, 'good');
        panel.open = true;
      } else {
        const dup = data.duplicate ? ' (이미 학습한 동일 파일)' : ` · 누적 ${data.storeLearningSummary?.totalKeywords || 0}개 키워드`;
        setMessage(`검색어 통계 엑셀 학습 완료${dup}`, 'good');
      }
    } catch {
      setMessage('업로드 중 통신 오류가 발생했습니다.', 'error');
    } finally {
      uploadBtn.disabled = false;
      uploadBtn.textContent = origText;
      fileInput.value = '';
    }
  }

  uploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    if (f) void uploadExcelFile(f);
  });

  // 드래그 앤 드롭 업로드 지원
  dropZone.addEventListener('dragover', e => {
    e.preventDefault();
    dropZone.classList.add('is-dragover');
  });
  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('is-dragover');
  });
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('is-dragover');
    const f = e.dataTransfer?.files?.[0];
    if (f) void uploadExcelFile(f);
  });

  clearBtn.addEventListener('click', async () => {
    if (!window.confirm('매장 SALES 진단 결과와 학습된 매장 키워드를 초기화할까요?')) return;
    clearBtn.disabled = true;
    try {
      const res = await fetch('/api/store-sales-diagnostics/clear', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ clearKeywords: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        renderState(data);
        setMessage('매장 SALES 진단 결과와 학습 키워드를 초기화했습니다.', 'info');
      }
    } catch {
      setMessage('초기화 중 오류가 발생했습니다.', 'error');
    } finally {
      clearBtn.disabled = false;
    }
  });

  searchEl.addEventListener('input', () => renderList());

  void refreshState();
})();
