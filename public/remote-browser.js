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

  function isLocalPcClient(){
    const host=String(window.location?.hostname||'').toLowerCase();
    const isLoopback=host==='127.0.0.1'||host==='localhost'||host==='::1';
    return isLoopback&&window.innerWidth>768;
  }

  const openBtn=document.createElement('button');
  openBtn.type='button';
  openBtn.id='openRemoteBrowserBtn';
  openBtn.className='remote-dock-btn';
  const syncOpenBtnLabel=()=>{
    const txt=isLocalPcClient()?'전용 크롬 열기':'PC화면·로그인';
    openBtn.innerHTML='<span class="dock-ico">🖥️</span><span class="dock-txt">'+txt+'</span>';
    openBtn.title=isLocalPcClient()?'PC의 진짜 전용 크롬 창을 바로 엽니다 (Shift+클릭: 원격 화면 보기)':'PC 전용 크롬 원격 화면 열기';
  };
  syncOpenBtnLabel();
  window.addEventListener('resize',syncOpenBtnLabel);
  dock.appendChild(openBtn);

  // 3) 초슬림·최대화 PC 브라우저 원격 조작 풀스크린 모달
  const overlay=document.createElement('div');
  overlay.id='remoteBrowserOverlay';
  overlay.className='remote-overlay rb-overlay';
  overlay.hidden=true;
  overlay.innerHTML=`
    <div class="remote-sheet rb-sheet" role="dialog" aria-label="PC 화면">
      <div class="rb-topbar">
        <select id="rbTabSelect" aria-label="탭"></select>
        <button type="button" class="rb-top-btn" id="rbOpenLotteBtn">롯데</button>
        <button type="button" class="rb-top-btn" id="rbOpenSmartBtn">스스</button>
        <button type="button" class="rb-top-btn" id="rbAutoLoginBtn" title="저장된 비밀번호로 자동 로그인">🔑</button>
        <button type="button" class="rb-top-btn" id="rbCompactBtn" title="1280 고가독성 보기 (닫으면 자동 최대화 복구)">📐</button>
        <button type="button" class="rb-top-btn" id="rbRefreshBtn" title="화면 갱신">↻</button>
        <button type="button" class="rb-top-btn" id="rbZoomBtn" title="화면 확대">맞춤</button>
        <button type="button" class="rb-top-btn" id="rbToolsToggle" title="키보드·특수키">⌨️</button>
        <button type="button" class="rb-top-btn rb-close-btn" id="rbCloseBtn" title="닫기">✕</button>
      </div>
      <div class="rb-stage" id="rbStage" data-zoom="fit">
        <div class="rb-empty" id="rbEmpty">
          <p id="rbEmptyMsg">연결 확인 중…</p>
          <div class="rb-empty-actions">
            <button type="button" id="rbEmptyLotteBtn">롯데ON 열기</button>
            <button type="button" id="rbEmptySmartBtn">스마트스토어 열기</button>
          </div>
        </div>
        <div class="rb-screen-wrap" id="rbScreenWrap" hidden>
          <img id="rbScreenImg" alt="PC 화면" draggable="false">
        </div>
        <div class="rb-cred-pop" id="rbCredPop" hidden>
          <form id="rbCredForm" class="rb-cred-card" autocomplete="on">
            <div class="rb-cred-head">
              <strong id="rbCredTitle">자동 로그인 비밀번호 저장</strong>
              <button type="button" id="rbCredCloseBtn">✕</button>
            </div>
            <div class="rb-cred-tabs">
              <button type="button" id="rbCredChLotte" class="active">롯데ON</button>
              <button type="button" id="rbCredChSmart">스마트스토어</button>
            </div>
            <p class="rb-cred-hint" id="rbCredHint">Windows 암호화 저장 (이 PC 전용 · GitHub 제외)</p>
            <select id="rbCredLoginType" hidden>
              <option value="naver">네이버 아이디</option>
              <option value="seller">이메일·판매자 아이디</option>
            </select>
            <input id="rbCredUser" name="username" type="text" autocomplete="username" placeholder="아이디">
            <input id="rbCredPass" name="password" type="password" autocomplete="current-password" placeholder="비밀번호">
            <p class="rb-cred-msg" id="rbCredMsg" hidden></p>
            <div class="rb-cred-actions">
              <button type="submit" id="rbCredSaveBtn" class="rb-primary-act">암호화 저장·로그인</button>
              <button type="button" id="rbCredDeleteBtn" class="rb-mini-act">삭제</button>
            </div>
          </form>
        </div>
        <div class="rb-toast" id="rbToast" hidden></div>
      </div>
      <div class="rb-editbar" id="rbEditBar" hidden>
        <form id="rbEditForm" class="rb-input-row" autocomplete="on">
          <input id="rbTextInput" name="text" type="text" placeholder="입력…" autocomplete="off">
          <button type="button" class="rb-mini-act" id="rbMaskToggle" title="비밀번호 가리기">👁️</button>
          <button type="button" class="rb-primary-act" id="rbSendTextBtn">적용</button>
          <button type="submit" class="rb-mini-act" id="rbSendEnterBtn">↵</button>
          <button type="button" class="rb-mini-act" id="rbHideEditBtn" title="입력창 닫기">✕</button>
        </form>
        <div class="rb-keys-row" id="rbKeysRow" hidden>
          <button type="button" id="rbBackBtn">←</button>
          <button type="button" id="rbReloadPageBtn">새로고침</button>
          <button type="button" data-rb-key="Enter">Enter</button>
          <button type="button" data-rb-key="Backspace">⌫</button>
          <button type="button" data-rb-key="Tab">Tab</button>
          <button type="button" data-rb-key="Escape">ESC</button>
          <button type="button" id="rbScrollUpBtn">▲</button>
          <button type="button" id="rbScrollDownBtn">▼</button>
          <button type="button" id="rbAutoToggle">자동ON</button>
          <button type="button" id="rbCredManageBtn">🔑 계정</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const stage=overlay.querySelector('#rbStage');
  const tabSelect=overlay.querySelector('#rbTabSelect');
  const screenWrap=overlay.querySelector('#rbScreenWrap');
  const screenImg=overlay.querySelector('#rbScreenImg');
  const emptyBox=overlay.querySelector('#rbEmpty');
  const emptyMsg=overlay.querySelector('#rbEmptyMsg');
  const toastEl=overlay.querySelector('#rbToast');
  const editBar=overlay.querySelector('#rbEditBar');
  const editForm=overlay.querySelector('#rbEditForm');
  const keysRow=overlay.querySelector('#rbKeysRow');
  const textInput=overlay.querySelector('#rbTextInput');
  const maskToggle=overlay.querySelector('#rbMaskToggle');
  const autoToggle=overlay.querySelector('#rbAutoToggle');
  const zoomBtn=overlay.querySelector('#rbZoomBtn');
  const toolsToggle=overlay.querySelector('#rbToolsToggle');
  const autoLoginBtn=overlay.querySelector('#rbAutoLoginBtn');
  const compactBtn=overlay.querySelector('#rbCompactBtn');
  let compactMode=false;
  const credPop=overlay.querySelector('#rbCredPop');
  const credForm=overlay.querySelector('#rbCredForm');
  const credChLotte=overlay.querySelector('#rbCredChLotte');
  const credChSmart=overlay.querySelector('#rbCredChSmart');
  const credHint=overlay.querySelector('#rbCredHint');
  const credLoginType=overlay.querySelector('#rbCredLoginType');
  const credUser=overlay.querySelector('#rbCredUser');
  const credPass=overlay.querySelector('#rbCredPass');
  const credMsg=overlay.querySelector('#rbCredMsg');
  const credDeleteBtn=overlay.querySelector('#rbCredDeleteBtn');
  let credChannel='lotte';

  let selectedTab=null;
  let autoRefresh=true;
  let timer=null;
  let inFlight=false;
  let currentObjectUrl=null;
  let toastTimer=null;
  let toolsPinned=false;
  let replaceMode=false;
  let zoomIndex=0;
  const zoomSteps=[
    {id:'fit',label:'맞춤',mode:'fit'},
    {id:'1.5',label:'1.6x',mode:'zoom',minWidth:820,mult:1.65},
    {id:'2',label:'2.5x',mode:'zoom',minWidth:1240,mult:2.5},
  ];

  // 클릭/드래그/더블클릭 자연 판별
  let downPos=null;
  let lastClick={t:0,x:0,y:0};
  let wheelTimer=null;
  let wheelAcc=0;

  function activeChannel(){
    return document.body?.dataset?.channel==='smartstore'?'smartstore':'lotte';
  }

  function showToast(msg){
    if(!msg)return;
    toastEl.textContent=msg;
    toastEl.hidden=false;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>{toastEl.hidden=true;},1600);
  }

  function applyZoom(){
    const step=zoomSteps[zoomIndex];
    stage.dataset.zoom=step.id;
    zoomBtn.textContent=step.label;
    zoomBtn.classList.toggle('active',step.id!=='fit');
    const natW=screenImg.naturalWidth||0;
    const natH=screenImg.naturalHeight||0;
    const availW=Math.max(200,stage.clientWidth||window.innerWidth);
    const availH=Math.max(200,stage.clientHeight||window.innerHeight-50);
    if(!natW||!natH){
      screenImg.style.width='';
      screenImg.style.height='';
      return;
    }
    if(step.mode==='fit'){
      // 레터박스 오차 0px: 실제 이미지 비율 그대로 가용 영역 최대 확대
      const scale=Math.min(availW/natW,availH/natH);
      screenImg.style.width=Math.max(100,Math.floor(natW*scale))+'px';
      screenImg.style.height=Math.max(100,Math.floor(natH*scale))+'px';
    }else{
      const targetW=Math.round(Math.max(step.minWidth,availW*step.mult));
      screenImg.style.width=targetW+'px';
      screenImg.style.height=Math.round(targetW*(natH/natW))+'px';
    }
  }
  screenImg.addEventListener('load',applyZoom);
  window.addEventListener('resize',()=>{if(!overlay.hidden)applyZoom();});

  function openEditBar({focus=true,isPassword=false,isUsername=false,value='',placeholder='',replace=false,showKeys=false}={}){
    editBar.hidden=false;
    keysRow.hidden=!(showKeys||toolsPinned);
    toolsToggle.classList.toggle('active',!keysRow.hidden);
    replaceMode=!!replace;
    textInput.type=isPassword?'password':'text';
    textInput.name=isPassword?'password':(isUsername?'username':'text');
    textInput.autocomplete=isPassword?'current-password':(isUsername?'username':'off');
    maskToggle.textContent=isPassword?'🔒':'👁️';
    textInput.placeholder=placeholder||(isPassword?'비밀번호 입력 (자동완성 지원)':(isUsername?'아이디 입력':(replace?'내용 수정…':'입력…')));
    if(value!==undefined&&value!==null){
      textInput.value=value;
    }
    if(focus){
      setTimeout(()=>{
        textInput.focus();
        if(!isPassword&&textInput.value){
          try{textInput.setSelectionRange(textInput.value.length,textInput.value.length);}catch{}
        }
      },40);
    }
  }

  function closeEditBar(){
    toolsPinned=false;
    editBar.hidden=true;
    keysRow.hidden=true;
    toolsToggle.classList.remove('active');
  }

  async function refreshStatus(){
    const res=await fetch('/api/remote-browser/status?channel='+encodeURIComponent(activeChannel()));
    if(!res.ok)throw Error('연결 실패');
    const data=await res.json();
    tabSelect.replaceChildren();
    if(!data.connected||!data.tabs.length){
      screenWrap.hidden=true;
      emptyBox.hidden=false;
      emptyMsg.textContent='전용 크롬 미실행';
      return false;
    }
    if(selectedTab===null||selectedTab>=data.tabs.length){
      selectedTab=data.activeIndex>=0?data.activeIndex:0;
    }
    for(const tab of data.tabs){
      const opt=document.createElement('option');
      opt.value=String(tab.index);
      const badge=tab.channel==='lotte'?'[롯데] ':tab.channel==='smartstore'?'[스스] ':'';
      opt.textContent=`${badge}${tab.title.slice(0,40)}`;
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
      const query=new URLSearchParams({channel:activeChannel(),q:'86',t:String(Date.now())});
      if(selectedTab!==null)query.set('tab',String(selectedTab));
      const res=await fetch('/api/remote-browser/screenshot?'+query.toString());
      if(!res.ok){
        screenWrap.hidden=true;
        emptyBox.hidden=false;
        emptyMsg.textContent='전용 크롬 미실행';
        return;
      }
      const blob=await res.blob();
      const nextUrl=URL.createObjectURL(blob);
      screenImg.src=nextUrl;
      if(currentObjectUrl)URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl=nextUrl;
      emptyBox.hidden=true;
      screenWrap.hidden=false;
      applyZoom();
    }catch{
      // 일시 네트워크 지연 시 조용히 다음 주기에 재시도
    }finally{
      inFlight=false;
    }
  }

  function startLoop(){
    stopLoop();
    if(!autoRefresh||overlay.hidden)return;
    timer=setInterval(()=>{void refreshFrame(false);},1100);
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
      if(!res.ok)throw Error(data.error||'조작 실패');
      setTimeout(()=>{void refreshFrame(payload.action==='selectTab');},220);
      return data;
    }catch(e){
      showToast(e.message||'오류');
      return null;
    }
  }

  function showTapRipple(clientX,clientY){
    const rect=screenWrap.getBoundingClientRect();
    const dot=document.createElement('span');
    dot.className='rb-tap-dot';
    dot.style.left=(clientX-rect.left)+'px';
    dot.style.top=(clientY-rect.top)+'px';
    screenWrap.appendChild(dot);
    setTimeout(()=>dot.remove(),520);
  }

  // 드래그(모바일 확대 스크롤)와 실제 클릭 정확히 구분 + 320ms 내 재클릭 시 자연스러운 더블클릭
  screenImg.addEventListener('pointerdown',e=>{
    downPos={x:e.clientX,y:e.clientY};
  });

  screenImg.addEventListener('pointerup',async e=>{
    if(!downPos)return;
    const dx=Math.abs(e.clientX-downPos.x);
    const dy=Math.abs(e.clientY-downPos.y);
    downPos=null;
    if(dx>10||dy>10)return; // 스크롤 이동은 클릭으로 오인하지 않음

    const rect=screenImg.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const xRatio=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
    const yRatio=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));

    const now=Date.now();
    const isDbl=(now-lastClick.t<320)&&Math.hypot(e.clientX-lastClick.x,e.clientY-lastClick.y)<22;
    lastClick=isDbl?{t:0,x:0,y:0}:{t:now,x:e.clientX,y:e.clientY};

    showTapRipple(e.clientX,e.clientY);
    const result=await sendAction({action:isDbl?'dblclick':'click',xRatio,yRatio});
    if(!result)return;

    const fi=result.focusedInput;
    if(fi&&fi.isInput){
      openEditBar({
        focus:true,
        isPassword:!!fi.isPassword,
        isUsername:!!fi.isUsername,
        value:fi.isPassword?'':(fi.value||''),
        placeholder:fi.placeholder||'',
        replace:!fi.isPassword,
        showKeys:toolsPinned,
      });
    }else if(!toolsPinned){
      editBar.hidden=true;
    }
  });

  // PC 마우스 휠로 원격 페이지 바로 스크롤 (1x 맞춤 모드일 때)
  stage.addEventListener('wheel',e=>{
    if(overlay.hidden||zoomSteps[zoomIndex].id!=='fit'||screenWrap.hidden)return;
    e.preventDefault();
    wheelAcc+=e.deltaY;
    if(!wheelTimer){
      wheelTimer=setTimeout(()=>{
        const delta=Math.max(-1200,Math.min(1200,Math.round(wheelAcc)));
        wheelAcc=0;
        wheelTimer=null;
        if(delta)void sendAction({action:'scroll',deltaY:delta});
      },90);
    }
  },{passive:false});

  // PC에서 모달이 열려 있을 때 바로 키보드 타이핑·Enter·Backspace·ESC 지원
  document.addEventListener('keydown',e=>{
    if(overlay.hidden)return;
    if(!credPop.hidden){
      if(e.key==='Escape'){e.preventDefault();credPop.hidden=true;}
      return;
    }
    if(document.activeElement===textInput)return;
    if(e.key==='Escape'){
      e.preventDefault();
      closeModal();
      return;
    }
    if(['Enter','Backspace','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      void sendAction({action:'key',key:e.key});
      return;
    }
    if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      openEditBar({focus:true,value:'',replace:false,showKeys:toolsPinned});
    }
  });

  tabSelect.onchange=()=>{
    selectedTab=Number(tabSelect.value);
    void sendAction({action:'selectTab',tabIndex:selectedTab});
  };

  overlay.querySelector('#rbRefreshBtn').onclick=()=>{void refreshFrame(true);};
  overlay.querySelector('#rbBackBtn').onclick=()=>{void sendAction({action:'back'});};
  overlay.querySelector('#rbReloadPageBtn').onclick=()=>{void sendAction({action:'reload'});};

  async function openRemoteChannel(channel){
    showToast((channel==='smartstore'?'스마트스토어':'롯데ON')+' 여는 중…');
    try{
      const res=await fetch('/api/remote-browser/open',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({channel}),
      });
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'열기 실패');
      selectedTab=data.status?.activeIndex??0;
      await refreshFrame(true);
    }catch(e){
      showToast(e.message||'열기 실패');
    }
  }
  overlay.querySelector('#rbOpenLotteBtn').onclick=()=>{void openRemoteChannel('lotte');};
  overlay.querySelector('#rbOpenSmartBtn').onclick=()=>{void openRemoteChannel('smartstore');};
  overlay.querySelector('#rbEmptyLotteBtn').onclick=()=>{void openRemoteChannel('lotte');};
  overlay.querySelector('#rbEmptySmartBtn').onclick=()=>{void openRemoteChannel('smartstore');};

  zoomBtn.onclick=()=>{
    zoomIndex=(zoomIndex+1)%zoomSteps.length;
    applyZoom();
  };

  toolsToggle.onclick=()=>{
    if(!editBar.hidden&&!keysRow.hidden){
      closeEditBar();
    }else{
      toolsPinned=true;
      openEditBar({focus:false,value:textInput.value,replace:replaceMode,showKeys:true});
    }
  };

  overlay.querySelector('#rbHideEditBtn').onclick=closeEditBar;

  maskToggle.onclick=()=>{
    const isPw=textInput.type==='password';
    textInput.type=isPw?'text':'password';
    maskToggle.textContent=isPw?'👁️':'🔒';
  };

  async function submitText(enter){
    const val=textInput.value;
    const clearFirst=replaceMode;
    if(!val&&!enter&&!clearFirst)return;
    const ok=await sendAction({action:'type',text:val,clearFirst,enter});
    if(ok){
      textInput.value='';
      replaceMode=false;
      if(!toolsPinned)editBar.hidden=true;
    }
  }
  // 저장된 Windows 암호화 계정으로 원클릭 자동 로그인 + 계정 저장 팝업
  async function loadCredStatus(ch){
    credChannel=ch==='smartstore'?'smartstore':'lotte';
    credChLotte.classList.toggle('active',credChannel==='lotte');
    credChSmart.classList.toggle('active',credChannel==='smartstore');
    credLoginType.hidden=credChannel!=='smartstore';
    credMsg.hidden=true;
    credUser.value='';
    credPass.value='';
    try{
      const res=await fetch('/api/browser-login-status?channel='+encodeURIComponent(credChannel));
      const st=await res.json();
      credDeleteBtn.hidden=!st.configured;
      if(st.loginType)credLoginType.value=st.loginType;
      credHint.textContent=st.configured
        ?`저장됨 (${st.accountHint||'계정'}) · Windows 암호화 보관 중 (변경 시 아래 재입력)`
        :'미저장 · Windows 암호화 저장 (이 PC 전용 · 휴대폰 자동완성 지원)';
    }catch{
      credHint.textContent='Windows 암호화 저장 (이 PC 전용 · GitHub 제외)';
    }
  }

  function openCredPop(ch){
    credPop.hidden=false;
    void loadCredStatus(ch||activeChannel());
  }

  async function runAutoLogin(){
    autoLoginBtn.disabled=true;
    showToast('자동 로그인 확인 중…');
    try{
      const res=await fetch('/api/remote-browser/auto-login',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({tabIndex:selectedTab,preferredChannel:activeChannel()}),
      });
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'자동 로그인 실패');
      if(data.needsConfig){
        showToast(data.message);
        openCredPop(data.channel||activeChannel());
        return;
      }
      showToast(data.message||'자동 로그인 요청 완료');
      setTimeout(()=>{void refreshFrame(true);},700);
    }catch(e){
      showToast(e.message||'자동 로그인 오류');
    }finally{
      autoLoginBtn.disabled=false;
    }
  }

  autoLoginBtn.onclick=()=>{void runAutoLogin();};
  overlay.querySelector('#rbCredManageBtn').onclick=()=>openCredPop(activeChannel());
  overlay.querySelector('#rbCredCloseBtn').onclick=()=>{credPop.hidden=true;};
  credChLotte.onclick=()=>{void loadCredStatus('lotte');};
  credChSmart.onclick=()=>{void loadCredStatus('smartstore');};

  credForm.addEventListener('submit',async e=>{
    e.preventDefault();
    const username=credUser.value.trim();
    const password=credPass.value;
    if(!username||!password){
      credMsg.textContent='아이디와 비밀번호를 모두 입력해 주세요.';
      credMsg.hidden=false;
      return;
    }
    credMsg.hidden=true;
    try{
      const payload={
        channel:credChannel,
        action:'save',
        enabled:true,
        username,
        password,
        ...(credChannel==='smartstore'?{loginType:credLoginType.value}:{}),
      };
      const res=await fetch('/api/browser-login-settings',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify(payload),
      });
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'저장 실패');
      credPass.value='';
      credPop.hidden=true;
      showToast('암호화 저장 완료 · 자동 로그인 시도 중…');
      await runAutoLogin();
    }catch(err){
      credMsg.textContent=err.message||'저장하지 못했습니다.';
      credMsg.hidden=false;
    }
  });

  credDeleteBtn.onclick=async()=>{
    try{
      const res=await fetch('/api/browser-login-settings',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({channel:credChannel,action:'delete'}),
      });
      if(!res.ok)throw Error('삭제 실패');
      showToast('저장된 비밀번호를 삭제했습니다.');
      await loadCredStatus(credChannel);
    }catch(err){
      credMsg.textContent=err.message||'삭제 실패';
      credMsg.hidden=false;
    }
  };

  overlay.querySelector('#rbSendTextBtn').onclick=()=>{void submitText(false);};
  editForm.addEventListener('submit',e=>{
    e.preventDefault();
    void submitText(true);
  });
  textInput.addEventListener('keydown',e=>{
    if(e.key==='Escape'){closeEditBar();}
  });

  overlay.querySelectorAll('[data-rb-key]').forEach(btn=>{
    btn.onclick=()=>{void sendAction({action:'key',key:btn.dataset.rbKey});};
  });
  overlay.querySelector('#rbScrollUpBtn').onclick=()=>{void sendAction({action:'scroll',deltaY:-460});};
  overlay.querySelector('#rbScrollDownBtn').onclick=()=>{void sendAction({action:'scroll',deltaY:460});};

  autoToggle.onclick=()=>{
    autoRefresh=!autoRefresh;
    autoToggle.textContent=autoRefresh?'자동ON':'자동OFF';
    if(autoRefresh)startLoop();else stopLoop();
  };

  async function setCompactMode(enable,{silent=false}={}){
    compactBtn.disabled=true;
    try{
      const res=await fetch('/api/remote-browser/viewport',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({
          mode:enable?'compact':'restore',
          tabIndex:selectedTab,
          preferredChannel:activeChannel(),
        }),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok)throw Error(data.error||'화면 크기 변경 실패');
      compactMode=!!data.compact;
      compactBtn.classList.toggle('active',compactMode);
      if(!silent&&data.message)showToast(data.message);
      if(data.ok&&!overlay.hidden){
        setTimeout(()=>{void refreshFrame(false);},280);
      }
    }catch(err){
      if(!silent)showToast(err.message||'화면 크기 변경 실패');
    }finally{
      compactBtn.disabled=false;
    }
  }

  compactBtn.onclick=()=>{void setCompactMode(!compactMode);};

  function closeModal(){
    overlay.hidden=true;
    stopLoop();
    if(compactMode){
      void setCompactMode(false,{silent:true});
    }
  }
  window.addEventListener('pagehide',()=>{
    if(compactMode){
      navigator.sendBeacon?.('/api/remote-browser/viewport',new Blob([JSON.stringify({mode:'restore'})],{type:'application/json'}));
    }
  });
  overlay.querySelector('#rbCloseBtn').onclick=closeModal;
  overlay.addEventListener('click',e=>{if(e.target===overlay)closeModal();});

  openBtn.onclick=async e=>{
    if(isLocalPcClient()&&!e.shiftKey){
      const labelEl=openBtn.querySelector('.dock-txt');
      openBtn.disabled=true;
      if(labelEl)labelEl.textContent='크롬 여는 중…';
      try{
        const res=await fetch('/api/remote-browser/open',{
          method:'POST',
          headers:{'content-type':'application/json'},
          body:JSON.stringify({channel:activeChannel(),bringToFront:true}),
        });
        const data=await res.json().catch(()=>({}));
        if(!res.ok)throw Error(data.error||'전용 크롬을 열지 못했습니다.');
        if(labelEl)labelEl.textContent='✓ 전용 크롬 열림';
        setTimeout(()=>{syncOpenBtnLabel();},1200);
      }catch(err){
        alert(err.message||'전용 크롬을 열지 못했습니다.');
        syncOpenBtnLabel();
      }finally{
        openBtn.disabled=false;
      }
      return;
    }
    overlay.hidden=false;
    applyZoom();
    await refreshFrame(true);
    startLoop();
  };
})();
