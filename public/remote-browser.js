(() => {
  // 1) 모바일 전용 상단 「⚙️ 배포·연결 상태」 접기/펼치기 토글 (PC에서는 표시 안 함)
  const header=document.querySelector('header');
  if(header&&!document.getElementById('mobileMetaToggle')){
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.id='mobileMetaToggle';
    toggle.className='mobile-meta-toggle secondary';
    toggle.setAttribute('aria-expanded','false');
    toggle.textContent='⚙️ 배포·연결 상태 펼치기';
    header.appendChild(toggle);
    toggle.onclick=()=>{
      const open=document.body.classList.toggle('mobile-meta-open');
      toggle.setAttribute('aria-expanded',String(open));
      toggle.textContent=open?'⚙️ 배포·연결 상태 접기':'⚙️ 배포·연결 상태 펼치기';
    };
  }

  // 1-B) 모바일 전용 초간결 신상품 알림 바 (신상품 입고 시에만 강하게 눈에 띄게)
  const updatesBox=document.getElementById('websiteUpdates');
  const summaryEl=document.getElementById('websiteUpdateSummary');
  if(updatesBox&&summaryEl&&!document.getElementById('mobileNewAlertBar')){
    const bar=document.createElement('button');
    bar.type='button';
    bar.id='mobileNewAlertBar';
    bar.className='mobile-new-alert-bar';
    bar.innerHTML='<span class="mna-badge">🔔 신상 감시</span><span class="mna-text">확인 중…</span><span class="mna-arrow">▾</span>';
    updatesBox.prepend(bar);

    const syncMobileAlert=()=>{
      const newBtn=document.getElementById('websiteNewToggle');
      const rawText=summaryEl.textContent||'';
      const newMatch=(newBtn?.textContent||rawText).match(/신상품\s*(\d+)\s*건/);
      const count=newMatch?Number(newMatch[1]):0;
      const timeMatch=rawText.match(/마지막\s*확인\s*([0-9.\s:]+)/);
      const checkedTime=timeMatch?timeMatch[1].trim().split(/\s+/).at(-1):'';
      const listEl=document.getElementById('websiteUpdateList');
      const expanded=!!(listEl&&!listEl.hidden);

      bar.classList.toggle('has-new',count>0);
      updatesBox.classList.toggle('mobile-has-new',count>0);
      const badge=bar.querySelector('.mna-badge');
      const text=bar.querySelector('.mna-text');
      const arrow=bar.querySelector('.mna-arrow');

      if(count>0){
        badge.textContent=`🆕 신상품 ${count}건`;
        text.textContent=expanded?'목록 접기':`오늘 신규 입고 확인${checkedTime?' · '+checkedTime:''}`;
      }else{
        badge.textContent='🔔 신상 0건';
        text.textContent=`25분 자동 감시 중${checkedTime?' · '+checkedTime:''}`;
      }
      arrow.textContent=expanded?'▴':'▾';
    };

    bar.onclick=()=>{
      const newBtn=document.getElementById('websiteNewToggle');
      if(newBtn)newBtn.click();
      setTimeout(syncMobileAlert,40);
    };

    const obs=new MutationObserver(syncMobileAlert);
    obs.observe(summaryEl,{childList:true,characterData:true,subtree:true});
    const listEl=document.getElementById('websiteUpdateList');
    if(listEl)obs.observe(listEl,{attributes:true,attributeFilter:['hidden'],childList:true});
    syncMobileAlert();
  }

  // 2) 공통 하단 도구 모음 (PC: 우측 하단 플로팅 / 모바일: 하단 고정 3칸 앱 탭바)
  let dock=document.getElementById('remoteDock');
  if(!dock){
    dock=document.createElement('div');
    dock.id='remoteDock';
    dock.className='remote-dock';
    document.body.appendChild(dock);
  }

  const homeBtn=document.createElement('button');
  homeBtn.type='button';
  homeBtn.id='mobileTabRegisterBtn';
  homeBtn.className='remote-dock-btn mobile-only-tab active';
  homeBtn.innerHTML='<span class="dock-ico">📦</span><span class="dock-txt">상품등록</span>';
  homeBtn.onclick=()=>{
    const rb=document.getElementById('remoteBrowserOverlay');
    const ac=document.getElementById('assistantChatOverlay');
    if(rb)rb.hidden=true;
    if(ac)ac.hidden=true;
    window.scrollTo({top:0,behavior:'smooth'});
  };
  dock.appendChild(homeBtn);

  const openBtn=document.createElement('button');
  openBtn.type='button';
  openBtn.id='openRemoteBrowserBtn';
  openBtn.className='remote-dock-btn';
  openBtn.innerHTML='<span class="dock-ico">🖥️</span><span class="dock-txt">PC화면·로그인</span>';
  dock.appendChild(openBtn);

  // 3) PC 브라우저 원격 조작 모달 생성
  const overlay=document.createElement('div');
  overlay.id='remoteBrowserOverlay';
  overlay.className='remote-overlay';
  overlay.hidden=true;
  overlay.innerHTML=`
    <div class="remote-sheet" role="dialog" aria-label="PC 전용 크롬 원격 화면 및 조작">
      <div class="remote-sheet-header">
        <h3>🖥️ PC 전용 크롬 원격 화면 (터치 클릭·로그인)</h3>
        <div class="remote-sheet-actions">
          <button type="button" class="remote-mini-btn" id="rbAutoToggle">자동갱신: 켜짐</button>
          <button type="button" class="remote-mini-btn" id="rbCloseBtn">닫기 ✕</button>
        </div>
      </div>
      <div class="rb-toolbar">
        <select id="rbTabSelect" aria-label="열린 브라우저 탭 선택"></select>
        <button type="button" class="secondary" id="rbRefreshBtn">↻ 화면 갱신</button>
        <button type="button" class="secondary" id="rbBackBtn">← 뒤로</button>
        <button type="button" class="secondary" id="rbReloadPageBtn">페이지 새로고침</button>
        <button type="button" class="secondary" id="rbOpenLotteBtn">롯데ON 열기</button>
        <button type="button" class="secondary" id="rbOpenSmartBtn">스마트스토어 열기</button>
      </div>
      <div class="rb-stage" id="rbStage">
        <div class="rb-empty" id="rbEmpty">전용 크롬 연결 상태를 확인하는 중입니다…</div>
        <div class="rb-screen-wrap" id="rbScreenWrap" hidden>
          <img id="rbScreenImg" alt="PC 전용 크롬 실시간 화면" draggable="false">
        </div>
      </div>
      <div class="rb-controls">
        <div class="rb-input-row">
          <input id="rbTextInput" type="text" placeholder="PC 화면의 입력칸을 먼저 터치한 뒤 여기에 입력해 전송하세요" autocomplete="off">
          <button type="button" class="secondary" id="rbMaskToggle" title="비밀번호 입력 시 화면에서 가리기">👁️ 표시</button>
          <button type="button" id="rbSendTextBtn">입력 전송</button>
          <button type="button" class="secondary" id="rbSendEnterBtn">전송+Enter</button>
        </div>
        <div class="rb-keys-row">
          <button type="button" class="secondary" data-rb-key="Enter">Enter</button>
          <button type="button" class="secondary" data-rb-key="Backspace">⌫ 지우기</button>
          <button type="button" class="secondary" data-rb-key="Tab">Tab</button>
          <button type="button" class="secondary" data-rb-key="Escape">ESC</button>
          <button type="button" class="secondary" id="rbScrollUpBtn">▲ 위로 스크롤</button>
          <button type="button" class="secondary" id="rbScrollDownBtn">▼ 아래로 스크롤</button>
          <button type="button" class="secondary" id="rbDblClickToggle">클릭 모드: 단일</button>
        </div>
        <p class="rb-status-line" id="rbStatusLine">화면의 버튼·입력칸을 직접 터치하면 PC 전용 크롬에 그대로 클릭됩니다.</p>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const tabSelect=overlay.querySelector('#rbTabSelect');
  const screenWrap=overlay.querySelector('#rbScreenWrap');
  const screenImg=overlay.querySelector('#rbScreenImg');
  const emptyBox=overlay.querySelector('#rbEmpty');
  const statusLine=overlay.querySelector('#rbStatusLine');
  const textInput=overlay.querySelector('#rbTextInput');
  const maskToggle=overlay.querySelector('#rbMaskToggle');
  const autoToggle=overlay.querySelector('#rbAutoToggle');
  const dblToggle=overlay.querySelector('#rbDblClickToggle');

  let selectedTab=null;
  let autoRefresh=true;
  let dblMode=false;
  let timer=null;
  let inFlight=false;
  let currentObjectUrl=null;

  function activeChannel(){
    return document.body?.dataset?.channel==='smartstore'?'smartstore':'lotte';
  }

  function setStatus(msg){
    statusLine.textContent=msg;
  }

  async function refreshStatus(){
    const res=await fetch('/api/remote-browser/status?channel='+encodeURIComponent(activeChannel()));
    if(!res.ok)throw Error('원격 브라우저 상태를 불러오지 못했습니다.');
    const data=await res.json();
    tabSelect.innerHTML='';
    if(!data.connected||!data.tabs.length){
      screenWrap.hidden=true;
      emptyBox.hidden=false;
      emptyBox.textContent=data.message||'전용 크롬이 아직 열려 있지 않습니다. 위의 "롯데ON 열기" 또는 "스마트스토어 열기"를 눌러 주세요.';
      setStatus(data.message||'전용 크롬 미연결');
      return false;
    }
    if(selectedTab===null||selectedTab>=data.tabs.length){
      selectedTab=data.activeIndex>=0?data.activeIndex:0;
    }
    for(const tab of data.tabs){
      const opt=document.createElement('option');
      opt.value=String(tab.index);
      const badge=tab.channel==='lotte'?'[롯데] ':tab.channel==='smartstore'?'[스마트] ':'';
      opt.textContent=`${badge}${tab.title.slice(0,55)}`;
      if(tab.index===selectedTab)opt.selected=true;
      tabSelect.appendChild(opt);
    }
    return true;
  }

  async function refreshFrame(alsoStatus=false){
    if(overlay.hidden||inFlight)return;
    inFlight=true;
    try{
      if(alsoStatus){
        const ok=await refreshStatus();
        if(!ok)return;
      }
      const query=new URLSearchParams({channel:activeChannel(),q:'68',t:String(Date.now())});
      if(selectedTab!==null)query.set('tab',String(selectedTab));
      const res=await fetch('/api/remote-browser/screenshot?'+query.toString());
      if(!res.ok){
        const err=await res.json().catch(()=>({error:'화면을 불러오지 못했습니다.'}));
        screenWrap.hidden=true;
        emptyBox.hidden=false;
        emptyBox.textContent=err.error||'전용 크롬이 열려 있지 않습니다. 위 버튼으로 열어 주세요.';
        return;
      }
      const blob=await res.blob();
      const nextUrl=URL.createObjectURL(blob);
      screenImg.src=nextUrl;
      if(currentObjectUrl)URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl=nextUrl;
      emptyBox.hidden=true;
      screenWrap.hidden=false;
      const tabUrl=decodeURIComponent(res.headers.get('X-Tab-Url')||'');
      if(tabUrl)setStatus('연결됨 · '+tabUrl.slice(0,90));
    }catch(e){
      setStatus('화면 갱신 대기: '+e.message);
    }finally{
      inFlight=false;
    }
  }

  function startLoop(){
    stopLoop();
    if(!autoRefresh||overlay.hidden)return;
    timer=setInterval(()=>{void refreshFrame(false);},1300);
  }
  function stopLoop(){
    if(timer){clearInterval(timer);timer=null;}
  }

  async function sendAction(payload){
    try{
      const res=await fetch('/api/remote-browser/action',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({tabIndex:selectedTab,preferredChannel:activeChannel(),...payload}),
      });
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'조작에 실패했습니다.');
      setTimeout(()=>{void refreshFrame(payload.action==='selectTab');},250);
    }catch(e){
      setStatus('오류: '+e.message);
    }
  }

  function showTapRipple(clientX,clientY){
    const rect=screenWrap.getBoundingClientRect();
    const dot=document.createElement('span');
    dot.className='rb-tap-dot';
    dot.style.left=(clientX-rect.left)+'px';
    dot.style.top=(clientY-rect.top)+'px';
    screenWrap.appendChild(dot);
    setTimeout(()=>dot.remove(),600);
  }

  screenImg.onclick=e=>{
    const rect=screenImg.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const xRatio=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
    const yRatio=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));
    showTapRipple(e.clientX,e.clientY);
    setStatus(dblMode?'더블클릭 전송 중…':'클릭 전송 중…');
    void sendAction({action:dblMode?'dblclick':'click',xRatio,yRatio});
  };

  tabSelect.onchange=()=>{
    selectedTab=Number(tabSelect.value);
    void sendAction({action:'selectTab',tabIndex:selectedTab});
  };

  overlay.querySelector('#rbRefreshBtn').onclick=()=>{void refreshFrame(true);};
  overlay.querySelector('#rbBackBtn').onclick=()=>{void sendAction({action:'back'});};
  overlay.querySelector('#rbReloadPageBtn').onclick=()=>{void sendAction({action:'reload'});};

  async function openRemoteChannel(channel){
    setStatus((channel==='smartstore'?'스마트스토어':'롯데ON')+' 전용 크롬을 여는 중…');
    try{
      const res=await fetch('/api/remote-browser/open',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({channel}),
      });
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'전용 크롬 열기에 실패했습니다.');
      selectedTab=data.status?.activeIndex??0;
      await refreshFrame(true);
    }catch(e){
      setStatus('열기 오류: '+e.message);
    }
  }
  overlay.querySelector('#rbOpenLotteBtn').onclick=()=>{void openRemoteChannel('lotte');};
  overlay.querySelector('#rbOpenSmartBtn').onclick=()=>{void openRemoteChannel('smartstore');};

  maskToggle.onclick=()=>{
    const isPw=textInput.type==='password';
    textInput.type=isPw?'text':'password';
    maskToggle.textContent=isPw?'👁️ 표시':'🔒 숨김';
  };

  function submitText(enter){
    const val=textInput.value;
    if(!val&&!enter)return;
    textInput.value='';
    setStatus('PC 브라우저에 텍스트 입력 중…');
    void sendAction({action:'type',text:val,enter});
  }
  overlay.querySelector('#rbSendTextBtn').onclick=()=>submitText(false);
  overlay.querySelector('#rbSendEnterBtn').onclick=()=>submitText(true);
  textInput.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();submitText(true);}
  });

  overlay.querySelectorAll('[data-rb-key]').forEach(btn=>{
    btn.onclick=()=>{void sendAction({action:'key',key:btn.dataset.rbKey});};
  });
  overlay.querySelector('#rbScrollUpBtn').onclick=()=>{void sendAction({action:'scroll',deltaY:-420});};
  overlay.querySelector('#rbScrollDownBtn').onclick=()=>{void sendAction({action:'scroll',deltaY:420});};

  dblToggle.onclick=()=>{
    dblMode=!dblMode;
    dblToggle.textContent=dblMode?'클릭 모드: 더블클릭':'클릭 모드: 단일';
  };

  autoToggle.onclick=()=>{
    autoRefresh=!autoRefresh;
    autoToggle.textContent=autoRefresh?'자동갱신: 켜짐':'자동갱신: 꺼짐';
    if(autoRefresh)startLoop();else stopLoop();
  };

  function closeModal(){
    overlay.hidden=true;
    stopLoop();
  }
  overlay.querySelector('#rbCloseBtn').onclick=closeModal;
  overlay.addEventListener('click',e=>{if(e.target===overlay)closeModal();});

  openBtn.onclick=async()=>{
    overlay.hidden=false;
    await refreshFrame(true);
    startLoop();
  };
})();
