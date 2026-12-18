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
    {
      key: 'done',
      label: '✅ 수정완료',
      desc: '수정 완료 처리해 목록에서 정리한 상품입니다. 다음 엑셀을 올리면 수정 전/후 전환율·환불율 변화가 자동으로 비교됩니다.',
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
    const summary = currentDiagnostics.summary || {};
    const pendingCounts = summary.pendingCounts || summary.counts || {};
    tabsEl.replaceChildren();
    for (const tab of TAB_META) {
      const cnt = tab.key === 'done'
        ? Number(summary.doneCount || 0)
        : Number(pendingCounts[tab.key] ?? summary.counts?.[tab.key] ?? 0);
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

  async function toggleRevisionDone(productItem, { done = true, updatedTitle = '' } = {}) {
    try {
      const res = await fetch('/api/store-sales-diagnostics/done', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          done,
          key: productItem.revisionDoneKey || '',
          channelProductId: productItem.channelProductId || '',
          style: productItem.style || '',
          name: productItem.name || '',
          category: productItem.category || '',
          updatedTitle: updatedTitle || productItem.revisionUpdatedTitle || '',
          periodLabel: currentDiagnostics?.period?.label || '',
          metrics: {
            visits: productItem.visits,
            orders: productItem.orders,
            netOrders: productItem.netOrders,
            cvr: productItem.cvr,
            refundRate: productItem.refundRate,
            netSales: productItem.netSales,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(data.error || '완료 상태 저장에 실패했습니다.', 'error');
        return false;
      }
      renderState(data);
      const label = productItem.style || productItem.name?.slice(0, 20) || '상품';
      setMessage(
        done
          ? `'${label}' 수정 완료 처리 — 목록에서 숨기고 [✅ 수정완료] 탭으로 옮겼습니다.`
          : `'${label}' 미완료로 되돌렸습니다.`,
        done ? 'good' : 'info',
      );
      return true;
    } catch {
      setMessage('완료 상태 저장 중 통신 오류가 발생했습니다.', 'error');
      return false;
    }
  }

  function renderList() {
    if (!currentDiagnostics) return;
    const bucketItems = currentDiagnostics.buckets?.[activeTab] || [];
    const rawItems = activeTab === 'done'
      ? bucketItems
      : bucketItems.filter(p => !p.revisionDone);
    const query = (searchEl.value || '').trim().toLowerCase();
    const items = query
      ? rawItems.filter(p => (
        (p.name || '').toLowerCase().includes(query)
        || (p.revisionUpdatedTitle || '').toLowerCase().includes(query)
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
      if (query) {
        empty.textContent = `'${searchEl.value.trim()}' 검색 조건에 맞는 상품이 없습니다.`;
      } else if (activeTab === 'done') {
        empty.textContent = '아직 수정 완료 처리한 상품이 없습니다. 수정이 끝난 카드에서 [✅ 수정 완료]를 눌러 정리하세요.';
      } else if (bucketItems.length > 0) {
        empty.textContent = '이 분류의 모든 상품을 수정 완료했습니다. 완료 내역은 [✅ 수정완료] 탭에서 확인할 수 있습니다.';
      } else {
        empty.textContent = '이 분류에 해당하는 상품이 없습니다.';
      }
      listEl.appendChild(empty);
      return;
    }

    for (const p of items) {
      const card = document.createElement('article');
      card.className = `sales-diag-item is-${activeTab}`;

      const styleBadge = p.styleExact
        ? (p.styleMatchSource === 'user-alias'
          ? `<span class="sales-diag-pill is-style" title="직접 연결 저장한 6자리 원번호입니다">연결 ${escapeHtml(p.style)}</span>`
          : (p.styleMatchSource === 'local-catalog' || p.styleMatchSource === 'excel-catalog'
            ? `<span class="sales-diag-pill is-style" title="${p.styleMatchSource === 'excel-catalog' ? '같은 SALES 엑셀 내 동일 성별·카테고리의 6자리 원번호와 자동 매칭되었습니다' : '이 PC의 수집·사진 기록에서 축약 코드(' + escapeHtml(p.styleHint) + ')와 일치하는 6자리 품번을 자동 매칭했습니다'}">매칭 ${escapeHtml(p.style)}</span>`
            : `<span class="sales-diag-pill is-style">품번 ${escapeHtml(p.style)}</span>`))
        : (p.inferredStyle
          ? `<span class="sales-diag-pill is-style-guess" title="상품명 뒤 ${escapeHtml(String((p.styleHint || '').length))}자리(${escapeHtml(p.styleHint)}) 기반 추정${Array.isArray(p.candidateStyles) && p.candidateStyles.length > 1 ? ' · 후보: ' + escapeHtml(p.candidateStyles.join(', ')) : ''}">추정 ${escapeHtml(p.inferredStyle)}?</span>`
          : (p.styleHint ? `<span class="sales-diag-pill is-style-short">단축 ${escapeHtml(p.styleHint)}</span>` : ''));

      const dropBadge = p.isDropping
        ? `<span class="sales-diag-pill is-drop">📉 최근14일 -${p.dropPct}% (${p.prevVisitsPerDay}→${p.recentVisitsPerDay}/일)</span>`
        : '';

      const doneDateBadge = p.revisionDone && p.revisionDoneAt
        ? `<span class="sales-diag-pill is-done">✅ 완료 ${escapeHtml(String(p.revisionDoneAt).slice(0, 10))}</span>`
        : '';

      const refundCls = p.refundRate >= 25 ? ' is-warn' : '';
      const cvrCls = p.cvr >= (currentDiagnostics.summary?.avgCvr || 0) ? ' is-good' : ' is-low';

      const hintsHtml = (p.hints || []).length
        ? `<ul class="sales-diag-hints">${p.hints.map(h => `<li>${escapeHtml(h)}</li>`).join('')}</ul>`
        : '';

      let doneMetaHtml = '';
      if (activeTab === 'done') {
        const parts = [];
        if (p.revisionUpdatedTitle) {
          parts.push(`<div class="sales-diag-done-title">적용 상품명: <strong>${escapeHtml(p.revisionUpdatedTitle)}</strong></div>`);
        }
        if (p.revisionCompare) {
          const cmp = p.revisionCompare;
          const cvrSign = cmp.cvrDelta >= 0 ? '+' : '';
          const refSign = cmp.refundDelta >= 0 ? '+' : '';
          const cvrTone = cmp.cvrDelta >= 0 ? 'is-up' : 'is-down';
          const refTone = cmp.refundDelta <= 0 ? 'is-up' : 'is-down';
          parts.push(`
            <div class="sales-diag-compare-bar">
              <span>수정 전(${escapeHtml(cmp.beforePeriod)}) → 현재(${escapeHtml(cmp.afterPeriod)}):</span>
              <span class="cmp-chip ${cvrTone}">전환 ${cmp.beforeCvr}% → ${cmp.afterCvr}% (${cvrSign}${cmp.cvrDelta}%p)</span>
              <span class="cmp-chip ${refTone}">환불 ${cmp.beforeRefundRate}% → ${cmp.afterRefundRate}% (${refSign}${cmp.refundDelta}%p)</span>
            </div>
          `);
        } else if (p.resolvedOutOfAlerts) {
          parts.push('<div class="sales-diag-compare-bar"><span class="cmp-chip is-up">🎉 새 엑셀에서 점검/급락 대상에서 해소되었습니다</span></div>');
        } else {
          parts.push('<div class="sales-diag-done-note">다음 새 엑셀을 업로드하면 수정 전/후 전환율·환불율 변화가 자동 비교됩니다.</div>');
        }
        doneMetaHtml = parts.join('');
      }

      let actionBtnHtml = '';
      if (activeTab === 'done') {
        actionBtnHtml = `
          ${p.styleExact && p.style ? `<button type="button" class="sales-diag-rev-btn" data-style="${escapeHtml(p.style)}">🛠️ 수정본 다시보기</button>` : ''}
          <button type="button" class="sales-diag-done-btn secondary" data-done="false">↩️ 미완료로 되돌리기</button>
        `;
      } else if (p.styleExact && p.style) {
        actionBtnHtml = `
          <button type="button" class="sales-diag-rev-btn" data-style="${escapeHtml(p.style)}">🛠️ 수정본 생성</button>
          <button type="button" class="sales-diag-done-btn secondary" data-done="true">✅ 수정 완료</button>
          <button type="button" class="sales-diag-open-btn secondary" data-action="exact" data-style="${escapeHtml(p.style)}">🔍 품번 수집</button>
        `;
      } else if (p.inferredStyle) {
        actionBtnHtml = `
          <button type="button" class="sales-diag-alias-btn secondary">🔗 원번호 연결</button>
          <button type="button" class="sales-diag-done-btn secondary" data-done="true">✅ 수정 완료</button>
          <button type="button" class="sales-diag-open-btn secondary" data-action="guess" data-style="${escapeHtml(p.inferredStyle)}" data-hint="${escapeHtml(p.styleHint)}">✏️ ${escapeHtml(p.inferredStyle)}? 채우기</button>
        `;
      } else if (p.styleHint) {
        actionBtnHtml = `
          <button type="button" class="sales-diag-alias-btn secondary">🔗 원번호 연결</button>
          <button type="button" class="sales-diag-done-btn secondary" data-done="true">✅ 수정 완료</button>
          <button type="button" class="sales-diag-open-btn secondary" data-action="copy" data-hint="${escapeHtml(p.styleHint)}">📋 ${escapeHtml(p.styleHint)} 복사</button>
        `;
      } else {
        actionBtnHtml = `
          <button type="button" class="sales-diag-alias-btn secondary">🔗 원번호 연결</button>
          <button type="button" class="sales-diag-done-btn secondary" data-done="true">✅ 수정 완료</button>
        `;
      }

      card.innerHTML = `
        <div class="sales-diag-item-main">
          <div class="sales-diag-item-top">
            <strong class="sales-diag-item-name">${escapeHtml(p.name)}</strong>
            <div class="sales-diag-item-pills">
              ${doneDateBadge}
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
          ${doneMetaHtml}
          ${hintsHtml}
        </div>
        <div class="sales-diag-item-actions">${actionBtnHtml}</div>
      `;

      const revBtn = card.querySelector('.sales-diag-rev-btn');
      if (revBtn) {
        revBtn.addEventListener('click', () => {
          void openRevisionModal(p);
        });
      }

      const doneBtn = card.querySelector('.sales-diag-done-btn');
      if (doneBtn) {
        doneBtn.addEventListener('click', () => {
          const markAsDone = doneBtn.dataset.done !== 'false';
          void toggleRevisionDone(p, { done: markAsDone });
        });
      }

      const aliasBtn = card.querySelector('.sales-diag-alias-btn');
      if (aliasBtn) {
        aliasBtn.addEventListener('click', async () => {
          const seed = p.inferredStyle || '';
          const input = window.prompt(
            `[${p.name}]\n\n연결할 6자리 원품번을 입력해 주세요. (한 번 저장하면 다음 엑셀에서도 계속 자동 매칭됩니다)\n예: 134600`,
            seed,
          );
          if (input === null) return;
          const clean = String(input).replace(/\D/g, '').slice(0, 6);
          if (clean.length !== 6) {
            setMessage('6자리 숫자 원품번을 입력해 주세요. (예: 134600)', 'error');
            return;
          }
          try {
            const res = await fetch('/api/store-sales-diagnostics/alias', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                channelProductId: p.channelProductId || '',
                styleHint: p.styleHint || '',
                name: p.name || '',
                category: p.category || '',
                style: clean,
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              setMessage(data.error || '원번호 연결 저장에 실패했습니다.', 'error');
              return;
            }
            renderState(data);
            setMessage(`원번호 ${clean} 연결을 저장했습니다. 이제 [🛠️ 수정본 생성]을 바로 사용하실 수 있습니다.`, 'good');
          } catch {
            setMessage('원번호 연결 저장 중 통신 오류가 발생했습니다.', 'error');
          }
        });
      }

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

  // ── 수정본 패키지 비교·복사 모달 ──────────────────────────────────────────
  const revOverlay = document.createElement('div');
  revOverlay.id = 'salesRevisionOverlay';
  revOverlay.className = 'remote-overlay sales-rev-overlay';
  revOverlay.hidden = true;
  revOverlay.innerHTML = `
    <div class="remote-sheet sales-rev-sheet" role="dialog" aria-modal="true" aria-labelledby="salesRevModalTitle">
      <div class="remote-sheet-header sales-rev-header">
        <h3 id="salesRevModalTitle">🛠️ SEO 수정본 패키지</h3>
        <div class="remote-sheet-actions">
          <button type="button" id="salesRevCloseBtn" class="remote-mini-btn">닫기</button>
        </div>
      </div>
      <div id="salesRevBody" class="sales-rev-body"></div>
      <div class="sales-rev-footer">
        <span id="salesRevCopyStatus" class="sales-rev-copy-status" role="status" aria-live="polite"></span>
        <div class="sales-rev-footer-actions">
          <button type="button" id="salesRevMarkDoneBtn" class="secondary" hidden>✅ 수정 완료 처리</button>
          <button type="button" id="salesRevCopyAllBtn" class="secondary" hidden>📦 전체 수정본 한 번에 복사</button>
          <button type="button" id="salesRevOpenCollectorBtn" hidden>🔍 등록기(스마트스토어)에서 열기</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(revOverlay);

  const revTitleEl = revOverlay.querySelector('#salesRevModalTitle');
  const revCloseBtn = revOverlay.querySelector('#salesRevCloseBtn');
  const revBodyEl = revOverlay.querySelector('#salesRevBody');
  const revCopyStatusEl = revOverlay.querySelector('#salesRevCopyStatus');
  const revMarkDoneBtn = revOverlay.querySelector('#salesRevMarkDoneBtn');
  const revCopyAllBtn = revOverlay.querySelector('#salesRevCopyAllBtn');
  const revOpenCollectorBtn = revOverlay.querySelector('#salesRevOpenCollectorBtn');

  let activeRevisionPkg = null;
  let activeRevisionSourceItem = null;

  function closeRevisionModal() {
    revOverlay.hidden = true;
    activeRevisionPkg = null;
    activeRevisionSourceItem = null;
  }

  revCloseBtn.addEventListener('click', closeRevisionModal);
  revOverlay.addEventListener('click', e => {
    if (e.target === revOverlay) closeRevisionModal();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !revOverlay.hidden) closeRevisionModal();
  });

  async function copyTextWithFeedback(text, label) {
    const clean = String(text || '').trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      revCopyStatusEl.textContent = `✓ ${label} 복사 완료`;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = clean;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      revCopyStatusEl.textContent = `✓ ${label} 복사 완료`;
    }
  }

  function render22SplitHtml(text) {
    const chars = [...String(text || '').trim()];
    const head = chars.slice(0, 22).join('');
    const tail = chars.slice(22).join('');
    if (!chars.length) return '<span class="sales-rev-muted">(비어 있음)</span>';
    return tail
      ? `<span class="sales-rev-head22">${escapeHtml(head)}</span><span class="sales-rev-cut22" title="모바일 22자 경계"></span><span class="sales-rev-tail22">${escapeHtml(tail)}</span>`
      : `<span class="sales-rev-head22">${escapeHtml(head)}</span>`;
  }

  function renderRevisionPackage(pkg) {
    activeRevisionPkg = pkg;
    const quadrantLabels = {
      expand: '🔥 SEO 확장 1순위',
      inspect: '🚨 상세·환불 점검',
      protect: '🏆 효자 보호',
      normal: '일반 점검',
    };
    const qLabel = quadrantLabels[pkg.quadrant] || '점검';
    const srcLabel = pkg.dataSource === 'collected' ? '공식몰 신규 수집' : '로컬 캐시 즉시 생성';
    const m = pkg.metrics || {};

    revTitleEl.textContent = `🛠️ SEO 수정본 패키지 · 품번 ${pkg.style}`;
    revCopyStatusEl.textContent = '';
    revMarkDoneBtn.hidden = false;
    revMarkDoneBtn.textContent = activeRevisionSourceItem?.revisionDone ? '↩️ 미완료로 되돌리기' : '✅ 수정 완료 처리';
    revCopyAllBtn.hidden = false;
    revOpenCollectorBtn.hidden = false;

    const beforeIssuesHtml = (pkg.before?.issues || []).length
      ? `<div class="sales-rev-issue-chips">${pkg.before.issues.map(i => `<span class="sales-rev-issue-chip">⚠️ ${escapeHtml(i)}</span>`).join('')}</div>`
      : '<span class="sales-rev-ok-chip">✓ 기본 형식 양호</span>';

    const proposals = pkg.titleRecommendation?.proposals || [];
    const firstTitle = proposals[0]?.title || pkg.titleRecommendation?.primaryTitle || '';

    const proposalBtnsHtml = proposals.map((pr, idx) => `
      <button type="button" class="sales-rev-plan-btn${idx === 0 ? ' is-active' : ''}" data-idx="${idx}">
        <span class="plan-head"><strong>${escapeHtml(pr.label)}</strong><em>${pr.length}자</em></span>
        <span class="plan-title">${render22SplitHtml(pr.title)}</span>
        ${pr.reason ? `<span class="plan-reason">${escapeHtml(pr.reason)}</span>` : ''}
      </button>
    `).join('');

    const tags = pkg.tagsRecommendation?.tags || [];
    const tagsHtml = tags.length
      ? tags.map(t => `<span class="sales-rev-tag-chip">#${escapeHtml(t.name)}</span>`).join('')
      : '<span class="sales-rev-muted">추천 태그를 생성하지 못했습니다.</span>';

    const checklistHtml = (pkg.checklist || []).map((item, idx) => `
      <label class="sales-rev-check-item">
        <input type="checkbox" data-check="${idx}">
        <span>${escapeHtml(item)}</span>
      </label>
    `).join('');

    revBodyEl.innerHTML = `
      <div class="sales-rev-meta-bar">
        <span class="sales-diag-pill">${escapeHtml(qLabel)}</span>
        <span class="sales-diag-pill">${escapeHtml(srcLabel)}</span>
        <span>방문 <b>${Number(m.visits || 0).toLocaleString()}</b></span>
        <span>순결제 <b>${Number(m.netOrders || 0).toLocaleString()}건</b></span>
        <span>전환 <b>${m.cvr ?? 0}%</b></span>
        <span>환불 <b>${m.refundRate ?? 0}%</b></span>
        <span>순매출 <b>${formatWonShort(m.netSales)}</b></span>
      </div>
      ${pkg.protectTitleWarning ? `<div class="sales-rev-protect-warn">⚠️ ${escapeHtml(pkg.protectTitleWarning)}</div>` : ''}

      <section class="sales-rev-section">
        <div class="sales-rev-sec-head">
          <h4>1. 상품명 Before → After 비교 <small>(빨간 ｜ 표시가 모바일 첫 노출 22자 경계)</small></h4>
          <button type="button" id="salesRevCopyTitleBtn" class="secondary sales-rev-copy-btn">📋 상품명 복사</button>
        </div>
        <div class="sales-rev-before-box">
          <div class="sales-rev-box-label">현재 판매 중인 상품명 (Before · ${pkg.before?.length || 0}자)</div>
          <div class="sales-rev-title-preview">${render22SplitHtml(pkg.before?.text || '')}</div>
          ${beforeIssuesHtml}
        </div>
        <div class="sales-rev-after-box">
          <div class="sales-rev-box-label">추천 수정안 선택 (After · ${escapeHtml(pkg.titleRecommendation?.source || '스마트스토어 SEO')})</div>
          <div class="sales-rev-plans">${proposalBtnsHtml || '<span class="sales-rev-muted">추천안 없음</span>'}</div>
          <div class="sales-rev-edit-row">
            <input type="text" id="salesRevTitleInput" value="${escapeHtml(firstTitle)}" maxlength="50" aria-label="최종 복사할 상품명">
            <span id="salesRevTitleLen" class="sales-rev-len">${[...firstTitle].length}자</span>
          </div>
          <div id="salesRevLive22" class="sales-rev-live22">${render22SplitHtml(firstTitle)}</div>
        </div>
      </section>

      <section class="sales-rev-section">
        <div class="sales-rev-sec-head">
          <h4>2. 추천 황금 태그 ${tags.length}개</h4>
          <button type="button" id="salesRevCopyTagsBtn" class="secondary sales-rev-copy-btn">📋 태그 ${tags.length}개 복사</button>
        </div>
        <div class="sales-rev-tag-list">${tagsHtml}</div>
      </section>

      <section class="sales-rev-section">
        <div class="sales-rev-sec-head">
          <h4>3. 상세 네이티브 SEO (배치 ② · 공백 제외 ${pkg.seoTextRecommendation?.totalChars || 0}자)</h4>
          <div class="sales-rev-btn-pair">
            <button type="button" id="salesRevCopyTopBtn" class="secondary sales-rev-copy-btn">📋 상단 2줄 복사</button>
            <button type="button" id="salesRevCopyBottomBtn" class="secondary sales-rev-copy-btn">📋 최하단 복사</button>
          </div>
        </div>
        <div class="sales-rev-seo-grid">
          <div class="sales-rev-seo-col">
            <label for="salesRevTopTa">최상단 슬림 2줄</label>
            <textarea id="salesRevTopTa" rows="3" readonly>${escapeHtml(pkg.seoTextRecommendation?.topText || '')}</textarea>
          </div>
          <div class="sales-rev-seo-col">
            <label for="salesRevBottomTa">최하단 상세 SEO (핵심 포인트 · 공식 스펙 · Q&amp;A)</label>
            <textarea id="salesRevBottomTa" rows="8" readonly>${escapeHtml(pkg.seoTextRecommendation?.bottomText || '')}</textarea>
          </div>
        </div>
      </section>

      <section class="sales-rev-section">
        <div class="sales-rev-sec-head">
          <h4>4. 이 상품 맞춤 점검 체크리스트</h4>
        </div>
        <div class="sales-rev-checklist">${checklistHtml}</div>
      </section>
    `;

    const titleInput = revBodyEl.querySelector('#salesRevTitleInput');
    const titleLenEl = revBodyEl.querySelector('#salesRevTitleLen');
    const live22El = revBodyEl.querySelector('#salesRevLive22');
    const planBtns = [...revBodyEl.querySelectorAll('.sales-rev-plan-btn')];

    const syncTitleInput = () => {
      const val = titleInput.value || '';
      titleLenEl.textContent = `${[...val].length}자`;
      live22El.innerHTML = render22SplitHtml(val);
    };
    titleInput.addEventListener('input', syncTitleInput);

    for (const btn of planBtns) {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const picked = proposals[idx];
        if (!picked) return;
        for (const b of planBtns) b.classList.toggle('is-active', b === btn);
        titleInput.value = picked.title;
        syncTitleInput();
      });
    }

    revBodyEl.querySelector('#salesRevCopyTitleBtn')?.addEventListener('click', () => {
      void copyTextWithFeedback(titleInput.value, '수정 상품명');
    });
    revBodyEl.querySelector('#salesRevCopyTagsBtn')?.addEventListener('click', () => {
      void copyTextWithFeedback(pkg.tagsRecommendation?.copyText || '', `태그 ${tags.length}개`);
    });
    revBodyEl.querySelector('#salesRevCopyTopBtn')?.addEventListener('click', () => {
      void copyTextWithFeedback(pkg.seoTextRecommendation?.topText || '', '상단 2줄 SEO');
    });
    revBodyEl.querySelector('#salesRevCopyBottomBtn')?.addEventListener('click', () => {
      void copyTextWithFeedback(pkg.seoTextRecommendation?.bottomText || '', '최하단 상세 SEO');
    });
  }

  revMarkDoneBtn.addEventListener('click', async () => {
    if (!activeRevisionSourceItem) return;
    const isAlreadyDone = Boolean(activeRevisionSourceItem.revisionDone);
    const titleVal = revBodyEl.querySelector('#salesRevTitleInput')?.value || activeRevisionPkg?.titleRecommendation?.primaryTitle || '';
    const ok = await toggleRevisionDone(activeRevisionSourceItem, {
      done: !isAlreadyDone,
      updatedTitle: titleVal,
    });
    if (ok) closeRevisionModal();
  });

  revCopyAllBtn.addEventListener('click', () => {
    if (!activeRevisionPkg) return;
    const titleVal = revBodyEl.querySelector('#salesRevTitleInput')?.value || activeRevisionPkg.titleRecommendation?.primaryTitle || '';
    const bundle = [
      `[품번 ${activeRevisionPkg.style} SEO 수정본]`,
      '',
      `1. 수정 상품명 (${[...titleVal].length}자)`,
      titleVal,
      '',
      `2. 추천 태그 (${activeRevisionPkg.tagsRecommendation?.tags?.length || 0}개)`,
      activeRevisionPkg.tagsRecommendation?.copyText || '',
      '',
      '3. 상세 최상단 2줄 SEO',
      activeRevisionPkg.seoTextRecommendation?.topText || '',
      '',
      '4. 상세 최하단 SEO (포인트·스펙·Q&A)',
      activeRevisionPkg.seoTextRecommendation?.bottomText || '',
    ].join('\n');
    void copyTextWithFeedback(bundle, '전체 수정본 패키지');
  });

  revOpenCollectorBtn.addEventListener('click', () => {
    if (!activeRevisionPkg?.style) return;
    const styleCode = activeRevisionPkg.style;
    closeRevisionModal();
    const ssBtn = document.getElementById('channelSmartstore');
    if (ssBtn && document.body?.dataset?.channel !== 'smartstore') {
      ssBtn.click();
    }
    setTimeout(() => {
      openStyleInCollector(styleCode, { exact: true });
    }, 120);
  });

  async function openRevisionModal(productItem) {
    const style = productItem?.style || '';
    if (!/^\d{6}$/.test(style)) return;
    activeRevisionSourceItem = productItem;
    revOverlay.hidden = false;
    revTitleEl.textContent = `🛠️ SEO 수정본 생성 중 · 품번 ${style}`;
    revCopyStatusEl.textContent = '';
    revMarkDoneBtn.hidden = true;
    revCopyAllBtn.hidden = true;
    revOpenCollectorBtn.hidden = true;
    revBodyEl.innerHTML = `
      <div class="sales-rev-loading">
        <strong>품번 ${escapeHtml(style)} 수정본을 생성하고 있습니다…</strong>
        <p>공식몰 상품 스펙 · 네이버 검색량 · 매장 학습 키워드를 조합해 상품명(Before/After), 태그 10개, 상·하단 상세 SEO를 만들고 있습니다.</p>
      </div>
    `;
    try {
      const res = await fetch('/api/store-sales-diagnostics/revision', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          style,
          currentName: productItem.name || '',
          quadrant: productItem.quadrant || 'normal',
          hints: productItem.hints || [],
          metrics: {
            visits: productItem.visits,
            orders: productItem.orders,
            netOrders: productItem.netOrders,
            cvr: productItem.cvr,
            refundRate: productItem.refundRate,
            netSales: productItem.netSales,
            isDropping: productItem.isDropping,
            dropPct: productItem.dropPct,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        revBodyEl.innerHTML = `<div class="sales-rev-error">⛔ ${escapeHtml(data.error || '수정본을 생성하지 못했습니다.')}</div>`;
        return;
      }
      renderRevisionPackage(data);
    } catch {
      revBodyEl.innerHTML = '<div class="sales-rev-error">⛔ 수정본 생성 중 통신 오류가 발생했습니다.</div>';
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
    const c = s.pendingCounts || s.counts || {};
    const doneCnt = Number(s.doneCount || 0);
    const period = currentDiagnostics.period || {};

    badgeEl.textContent = `${s.productCount || 0}상품 · 확장 ${c.expand || 0} · 점검 ${c.inspect || 0} · 급락 ${c.dropping || 0}${doneCnt ? ` · 완료 ${doneCnt}` : ''}${kwCount ? ` · 학습 ${kwCount}어` : ''}`;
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
