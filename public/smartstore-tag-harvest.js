(() => {
  const collectionCard = document.getElementById('collectionCard');
  if (!collectionCard) return;

  const panel = document.createElement('details');
  panel.id = 'tagHarvestPanel';
  panel.className = 'tag-harvest-panel';
  panel.setAttribute('data-channel-only', 'smartstore');
  panel.innerHTML = `
    <summary class="tag-harvest-summary">
      <span class="tag-harvest-title">📚 4계절 네이버 공식 태그 사전 확장 학습</span>
      <span id="tagHarvestBadge" class="tag-harvest-badge">확인 중…</span>
    </summary>
    <div class="tag-harvest-body">
      <p class="tag-harvest-guide">
        기존 5,785개 사전에 더해 <strong>봄·여름·가을·겨울 + 잡화(벨트·머플러·양말 등)</strong> 네이버 공식 태그 ID·명칭을 전용 크롬(스마트스토어 상품 등록/수정 화면)에서 읽기 전용으로 자동 수집·누적합니다. <em>(상품 클릭·저장 0회)</em>
      </p>
      <div class="tag-harvest-seasons" role="group" aria-label="수집할 시즌 선택">
        <label class="tag-harvest-chip"><input type="checkbox" name="harvestSeason" value="spring" checked> 🌱 봄·간절기</label>
        <label class="tag-harvest-chip"><input type="checkbox" name="harvestSeason" value="summer" checked> ☀️ 여름(냉감·린넨·반팔)</label>
        <label class="tag-harvest-chip"><input type="checkbox" name="harvestSeason" value="fall" checked> 🍂 가을(코듀로이·가죽·니트)</label>
        <label class="tag-harvest-chip"><input type="checkbox" name="harvestSeason" value="winter" checked> ❄️ 겨울(경량·기모·발열)</label>
        <label class="tag-harvest-chip"><input type="checkbox" name="harvestSeason" value="acc" checked> 🧣 잡화(벨트·머플러·양말)</label>
      </div>
      <div class="tag-harvest-row">
        <input type="text" id="tagHarvestExtraSeeds" class="tag-harvest-input" placeholder="직접 추가할 씨앗어 (위 계절 체크를 다 풀면 입력한 단어만 빠르게 수집 · 예: 후드, 배럴핏)" autocomplete="off">
        <button type="button" id="tagHarvestStartBtn">▶ 네이버 공식 태그 수집 시작</button>
      </div>
      <p id="tagHarvestMsg" class="tag-harvest-msg" role="status" aria-live="polite" hidden></p>
    </div>
  `;

  const salesPanel = document.getElementById('salesDiagnosticsPanel');
  const prequeuePanel = document.getElementById('prequeueBatchPanel');
  const anchor = salesPanel || prequeuePanel || document.getElementById('collectionStatus');
  if (anchor && anchor.parentNode === collectionCard) {
    anchor.after(panel);
  } else {
    collectionCard.appendChild(panel);
  }

  const badgeEl = panel.querySelector('#tagHarvestBadge');
  const extraInput = panel.querySelector('#tagHarvestExtraSeeds');
  const startBtn = panel.querySelector('#tagHarvestStartBtn');
  const msgEl = panel.querySelector('#tagHarvestMsg');
  const seasonChecks = [...panel.querySelectorAll('input[name="harvestSeason"]')];

  let pollTimer = null;

  function setMsg(text, type = 'info') {
    msgEl.textContent = text || '';
    msgEl.dataset.type = type;
    msgEl.hidden = !text;
  }

  function renderStatus(d) {
    if (!d) return;
    const baseTotal = Number(d.baseTotal || 0);
    const learned = Number(d.learnedCount || 0);
    const running = Boolean(d.running);
    badgeEl.textContent = running
      ? (d.progress?.total ? `수집 중 ${d.progress.current}/${d.progress.total}` : '수집 중…')
      : `기본 ${baseTotal.toLocaleString()} + 확장 학습 ${learned.toLocaleString()}개`;
    startBtn.disabled = running;
    startBtn.textContent = running ? '수집 진행 중…' : '▶ 네이버 공식 태그 수집 시작';

    if (d.progress?.message) {
      const t = d.progress.status === 'error' ? 'error' : (d.progress.status === 'done' ? 'good' : 'info');
      setMsg(d.progress.message, t);
    }

    if (running) {
      if (!pollTimer) {
        pollTimer = setInterval(() => { void refreshStatus(); }, 1500);
      }
    } else if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function refreshStatus() {
    try {
      const res = await fetch('/api/smartstore-tags/harvest-status');
      if (!res.ok) return;
      renderStatus(await res.json());
    } catch {
      badgeEl.textContent = '사전 준비됨';
    }
  }

  startBtn.addEventListener('click', async () => {
    const picked = seasonChecks.filter(c => c.checked).map(c => c.value);
    const extra = (extraInput.value || '').trim();
    if (!picked.length && !extra) {
      setMsg('최소 1개 시즌을 선택하거나 추가 씨앗어를 입력해 주세요.', 'error');
      return;
    }
    const seasons = picked.length === seasonChecks.length ? ['all'] : picked;
    startBtn.disabled = true;
    setMsg('전용 크롬의 스마트스토어 상품 등록/수정 화면에 연결해 공식 태그 수집을 시작합니다…', 'info');
    try {
      const res = await fetch('/api/smartstore-tags/harvest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ channel: 'smartstore', seasons, extraSeeds: extra }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(data.error || '태그 사전 수집을 시작하지 못했습니다.', 'error');
        startBtn.disabled = false;
        return;
      }
      if (!pollTimer) {
        pollTimer = setInterval(() => { void refreshStatus(); }, 1500);
      }
      void refreshStatus();
    } catch {
      setMsg('서버 통신 오류가 발생했습니다.', 'error');
      startBtn.disabled = false;
    }
  });

  void refreshStatus();
})();
