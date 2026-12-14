(() => {
  const collectionCard=document.getElementById('collectionCard');
  if(!collectionCard)return;

  const panel=document.createElement('section');
  panel.id='prequeuePanel';
  panel.className='prequeue-panel';
  panel.setAttribute('aria-label','신상품 자동 사전 준비 대기열');
  panel.innerHTML=`
    <div class="prequeue-bar">
      <div class="prequeue-bar-left">
        <span class="prequeue-badge" id="prequeueBadge">⚡ 신상품 자동 준비</span>
        <span class="prequeue-summary" id="prequeueSummary">25분 신상품 감시 연동 중 · 새 신상품 발견 시 자동 수집·SEO 완료</span>
      </div>
      <div class="prequeue-bar-actions">
        <button type="button" id="prequeueAutoToggle" class="prequeue-pill-btn active" aria-pressed="true">자동 ON</button>
        <button type="button" id="prequeueExpandBtn" class="prequeue-pill-btn" aria-expanded="false">대기열 0건 ▾</button>
      </div>
    </div>
    <div id="prequeueDrawer" class="prequeue-drawer" hidden>
      <div class="prequeue-enqueue-row">
        <input type="text" id="prequeueStyleInput" maxlength="6" inputmode="numeric" placeholder="백그라운드 사전 준비할 6자리 품번 (선택)" aria-label="사전 준비할 6자리 품번">
        <button type="button" id="prequeueEnqueueBtn" class="prequeue-add-btn">백그라운드 예약</button>
        <span id="prequeueFeedback" class="prequeue-feedback" hidden></span>
      </div>
      <div id="prequeueList" class="prequeue-list"></div>
    </div>
  `;

  collectionCard.before(panel);

  const badgeEl=panel.querySelector('#prequeueBadge');
  const summaryEl=panel.querySelector('#prequeueSummary');
  const toggleBtn=panel.querySelector('#prequeueAutoToggle');
  const expandBtn=panel.querySelector('#prequeueExpandBtn');
  const drawer=panel.querySelector('#prequeueDrawer');
  const styleInput=panel.querySelector('#prequeueStyleInput');
  const enqueueBtn=panel.querySelector('#prequeueEnqueueBtn');
  const feedbackEl=panel.querySelector('#prequeueFeedback');
  const listEl=panel.querySelector('#prequeueList');

  let lastState=null;
  let expanded=false;

  function showFeedback(text,isError=false){
    feedbackEl.textContent=text||'';
    feedbackEl.dataset.error=isError?'1':'0';
    feedbackEl.hidden=!text;
  }

  function statusMeta(st){
    return ({
      ready:{label:'✅ 준비 완료',cls:'st-ready'},
      running:{label:'⏳ 수집·SEO 중',cls:'st-running'},
      queued:{label:'🕒 대기 중',cls:'st-queued'},
      loaded:{label:'✔ 불러옴',cls:'st-loaded'},
      failed:{label:'⚠ 확인 필요',cls:'st-failed'},
    })[st]||{label:st||'-',cls:'st-queued'};
  }

  function render(data){
    if(!data)return;
    lastState=data;
    const enabled=data.enabled!==false;
    const readyCount=Number(data.readyCount)||0;
    const queued=Number(data.queued)||0;
    const items=Array.isArray(data.items)?data.items:[];

    toggleBtn.textContent=enabled?'자동 ON':'자동 OFF';
    toggleBtn.classList.toggle('active',enabled);
    toggleBtn.setAttribute('aria-pressed',enabled?'true':'false');

    badgeEl.dataset.ready=readyCount>0?'1':'0';
    badgeEl.textContent=readyCount>0?`⚡ 사전 준비 ${readyCount}건 완료`:'⚡ 신상품 자동 준비';
    summaryEl.textContent=data.message||'25분 신상품 감시 연동 중';

    const countText=readyCount>0?`준비완료 ${readyCount}건`:`대기열 ${items.length}건`;
    expandBtn.textContent=`${countText} ${expanded?'▴':'▾'}`;
    expandBtn.classList.toggle('has-ready',readyCount>0);

    listEl.innerHTML='';
    if(!items.length){
      const empty=document.createElement('p');
      empty.className='prequeue-empty';
      empty.textContent='아직 사전 준비된 신상품이 없습니다. 25분 신상품 감시에서 새 성인 신상품이 발견되거나, 위에 품번을 예약하면 PC 여유 시 자동으로 수집·SEO까지 미리 완성해 둡니다.';
      listEl.appendChild(empty);
      return;
    }

    for(const item of items){
      const meta=statusMeta(item.status);
      const card=document.createElement('div');
      card.className=`prequeue-item ${meta.cls}`;
      const priceText=item.consumerPrice?` · ${Number(item.consumerPrice).toLocaleString()}원`:'';
      const titleLine=item.lotteTitle||item.rawName||`품번 ${item.style}`;
      const scoreBadge=item.lotteScore?`<span class="pq-score">SEO ${item.lotteScore}점</span>`:'';
      const kwHtml=item.lotteKeywords?`<div class="pq-meta">키워드: ${item.lotteKeywords}</div>`:'';
      const ssHtml=item.smartstoreTitle?`<div class="pq-meta">스마트스토어 1안: ${item.smartstoreTitle}</div>`:'';
      const errHtml=item.lastError&&item.status==='failed'?`<div class="pq-err">오류: ${item.lastError}</div>`:'';

      const canLoad=item.status==='ready'||item.status==='loaded';
      card.innerHTML=`
        <div class="pq-main">
          <div class="pq-top">
            <span class="pq-status ${meta.cls}">${meta.label}</span>
            <strong class="pq-style">${item.style}</strong>
            <span class="pq-gender">${item.gender||''}${priceText}</span>
            ${scoreBadge}
          </div>
          <div class="pq-title">${titleLine}</div>
          ${kwHtml}
          ${ssHtml}
          ${errHtml}
        </div>
        <div class="pq-actions">
          ${canLoad?`<button type="button" class="pq-load-btn" data-style="${item.style}">바로 검토·등록</button>`:''}
          <button type="button" class="pq-dismiss-btn" data-style="${item.style}">제외</button>
        </div>
      `;
      listEl.appendChild(card);
    }

    for(const btn of listEl.querySelectorAll('.pq-load-btn')){
      btn.addEventListener('click',()=>void loadPrequeuedStyle(btn.dataset.style,btn));
    }
    for(const btn of listEl.querySelectorAll('.pq-dismiss-btn')){
      btn.addEventListener('click',()=>void dismissPrequeuedStyle(btn.dataset.style,btn));
    }
  }

  async function refresh(){
    try{
      const res=await fetch('/api/prequeue/status');
      if(res.ok)render(await res.json());
    }catch{}
  }

  async function loadPrequeuedStyle(style,btn){
    if(!style)return;
    btn.disabled=true;
    const orig=btn.textContent;
    btn.textContent='불러오는 중…';
    showFeedback('');
    try{
      const res=await fetch('/api/prequeue/load',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({style}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showFeedback(data.error||'사전 준비 데이터를 불러오지 못했습니다.',true);
        return;
      }
      const styleField=document.getElementById('style');
      if(styleField)styleField.value=style;
      if(data.state)render(data.state);
      showFeedback(`품번 ${style} 사전 준비 완료본을 즉시 불러왔습니다. 아래 검토란에서 확인 후 입력 시작을 눌러 주세요.`);
      // app.js 폴링이 즉시 새 revision을 반영하므로 잠깐 뒤 검토 섹션으로 이동
      setTimeout(()=>{
        const review=document.getElementById('review');
        if(review&&!review.hidden)review.scrollIntoView({behavior:'smooth',block:'start'});
      },550);
    }catch{
      showFeedback('불러오기 중 통신 오류가 발생했습니다.',true);
    }finally{
      btn.disabled=false;
      btn.textContent=orig;
    }
  }

  async function dismissPrequeuedStyle(style,btn){
    if(!style)return;
    btn.disabled=true;
    try{
      const res=await fetch('/api/prequeue/dismiss',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({style}),
      });
      const data=await res.json().catch(()=>({}));
      if(res.ok&&data.state)render(data.state);
    }finally{
      btn.disabled=false;
    }
  }

  toggleBtn.addEventListener('click',async()=>{
    const next=!(lastState?.enabled!==false);
    toggleBtn.disabled=true;
    try{
      const res=await fetch('/api/prequeue/toggle',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({enabled:next}),
      });
      if(res.ok)render(await res.json());
    }finally{
      toggleBtn.disabled=false;
    }
  });

  expandBtn.addEventListener('click',()=>{
    expanded=!expanded;
    drawer.hidden=!expanded;
    expandBtn.setAttribute('aria-expanded',expanded?'true':'false');
    if(lastState)render(lastState);
    if(expanded)void refresh();
  });

  async function enqueueFromInput(){
    const style=(styleInput.value||'').replace(/\D/g,'').slice(0,6);
    if(style.length!==6){
      showFeedback('6자리 숫자 품번을 입력해 주세요.',true);
      return;
    }
    enqueueBtn.disabled=true;
    showFeedback('');
    try{
      const res=await fetch('/api/prequeue/enqueue',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({style}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showFeedback(data.error||'예약에 실패했습니다.',true);
        return;
      }
      styleInput.value='';
      if(data.state)render(data.state);
      showFeedback(data.added?`품번 ${style} 백그라운드 사전 준비를 예약했습니다.`:`품번 ${style}은(는) 이미 대기열에 있습니다.`);
    }catch{
      showFeedback('예약 요청 중 통신 오류가 발생했습니다.',true);
    }finally{
      enqueueBtn.disabled=false;
    }
  }

  enqueueBtn.addEventListener('click',()=>void enqueueFromInput());
  styleInput.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();void enqueueFromInput();}
  });

  void refresh();
  setInterval(()=>{
    if(!document.hidden)void refresh();
  },10000);
})();
