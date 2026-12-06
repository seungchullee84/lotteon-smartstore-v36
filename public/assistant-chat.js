(() => {
  let dock=document.getElementById('remoteDock');
  if(!dock){
    dock=document.createElement('div');
    dock.id='remoteDock';
    dock.className='remote-dock';
    document.body.appendChild(dock);
  }

  const chatBtn=document.createElement('button');
  chatBtn.type='button';
  chatBtn.id='openAssistantChatBtn';
  chatBtn.className='remote-dock-btn ai-btn';
  chatBtn.innerHTML='<span class="remote-status-dot" id="acDockDot"></span><span class="dock-ico">🤖</span><span class="dock-txt">AI 수정요청</span>';
  dock.appendChild(chatBtn);

  const overlay=document.createElement('div');
  overlay.id='assistantChatOverlay';
  overlay.className='remote-overlay';
  overlay.hidden=true;
  overlay.innerHTML=`
    <div class="remote-sheet chat-sheet" role="dialog" aria-label="상품등록기 AI 수정 요청 채팅">
      <div class="remote-sheet-header">
        <h3><span class="remote-status-dot" id="acHeaderDot"></span>🤖 AI 수정 요청 (A안: 계획 확인 후 수정)</h3>
        <div class="remote-sheet-actions">
          <button type="button" class="remote-mini-btn" id="acRestartBtn" title="백엔드 코드 수정 후 서버를 재시작합니다">🔄 서버 재시작</button>
          <button type="button" class="remote-mini-btn" id="acClearBtn">비우기</button>
          <button type="button" class="remote-mini-btn" id="acCloseBtn">닫기 ✕</button>
        </div>
      </div>
      <div class="ac-status-bar">
        <span id="acListenerText">리스너 연결 확인 중…</span>
        <span id="acSyncPauseBadge" hidden style="color:#b45309;font-weight:700;">⏸ 수정 중 자동배포 일시정지</span>
      </div>
      <div class="ac-messages" id="acMessages"></div>
      <div class="ac-live-logs" id="acLiveLogs" hidden></div>
      <div class="ac-composer">
        <div class="ac-composer-options">
          <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
            <input type="checkbox" id="acAttachContext" checked>
            현재 채널·품번·최근 오류 자동 첨부
          </label>
          <span id="acSendStatus"></span>
        </div>
        <div class="ac-composer-row">
          <textarea id="acInput" placeholder="예: 모바일에서 상품명 입력칸 글씨 좀 키워줘 / 방금 난 오류 원인 찾아서 고쳐줘"></textarea>
          <button type="button" id="acSendBtn">요청 보내기</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const dockDot=document.getElementById('acDockDot');
  const headerDot=overlay.querySelector('#acHeaderDot');
  const listenerText=overlay.querySelector('#acListenerText');
  const syncPauseBadge=overlay.querySelector('#acSyncPauseBadge');
  const messagesBox=overlay.querySelector('#acMessages');
  const liveLogsBox=overlay.querySelector('#acLiveLogs');
  const input=overlay.querySelector('#acInput');
  const sendBtn=overlay.querySelector('#acSendBtn');
  const sendStatus=overlay.querySelector('#acSendStatus');
  const attachContext=overlay.querySelector('#acAttachContext');

  let lastSignature='';
  let pollTimer=null;

  function currentContext(){
    if(!attachContext.checked)return {};
    const channel=document.body?.dataset?.channel==='smartstore'?'smartstore':'lotte';
    const style=document.getElementById('style')?.value?.trim()||null;
    return {channel,style};
  }

  function formatTime(iso){
    try{return new Date(iso).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});}catch{return '';}
  }

  async function triggerRestart(){
    if(!confirm('상품등록기 서버를 재시작할까요? (약 2초 후 자동으로 화면이 다시 연결됩니다)'))return;
    sendStatus.textContent='서버 재시작 중…';
    try{
      const res=await fetch('/api/server-restart',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'재시작에 실패했습니다.');
      sendStatus.textContent='재시작 완료 대기 중… 잠시 후 자동 새로고침됩니다.';
      setTimeout(()=>{
        const waitReconnect=setInterval(async()=>{
          try{
            const ping=await fetch('/api/network-info',{cache:'no-store'});
            if(ping.ok){clearInterval(waitReconnect);location.reload();}
          }catch{}
        },800);
      },1000);
    }catch(e){
      sendStatus.textContent='오류: '+e.message;
    }
  }

  function renderMessages(state){
    const sig=JSON.stringify({m:state.messages,a:state.activeJob?.logs||null,s:state.activeJob?.status||null});
    if(sig===lastSignature)return;
    const atBottom=messagesBox.scrollHeight-messagesBox.scrollTop-messagesBox.clientHeight<60;
    lastSignature=sig;
    messagesBox.innerHTML='';

    if(!state.messages.length){
      const empty=document.createElement('div');
      empty.className='ac-msg assistant';
      empty.textContent='안녕하세요! 상품등록기 수정 요청을 보내 주시면:\n1) 먼저 원인과 수정 계획을 여기로 보내드리고\n2) [이 계획대로 수정 진행] 버튼을 누르시면 PC의 Antigravity가 수정·테스트 후 GitHub & Google Drive까지 안전하게 반영합니다.';
      messagesBox.appendChild(empty);
    }

    for(const msg of state.messages){
      const el=document.createElement('div');
      el.className='ac-msg '+(msg.role||'assistant');

      const meta=document.createElement('div');
      meta.className='ac-msg-meta';
      const roleLabel=msg.role==='user'?'나':msg.role==='system'?'시스템':'Antigravity';
      const ctxTag=msg.context?.style?` · 품번 ${msg.context.style}`:'';
      meta.textContent=`${roleLabel} · ${formatTime(msg.createdAt)}${ctxTag}`;
      el.appendChild(meta);

      const body=document.createElement('div');
      body.textContent=msg.text||'';
      el.appendChild(body);

      if(msg.role==='assistant'&&msg.kind==='plan'&&msg.jobId){
        const actions=document.createElement('div');
        actions.className='ac-plan-actions';
        if(msg.planStatus==='approved'){
          const doneTag=document.createElement('span');
          doneTag.style.cssText='font-size:12px;font-weight:700;color:#15803d;';
          doneTag.textContent='✅ 승인됨 · 수정 진행 요청 완료';
          actions.appendChild(doneTag);
        }else if(msg.planStatus==='cancelled'){
          const cancelTag=document.createElement('span');
          cancelTag.style.cssText='font-size:12px;color:#64748b;';
          cancelTag.textContent='❌ 취소된 계획';
          actions.appendChild(cancelTag);
        }else{
          const approveBtn=document.createElement('button');
          approveBtn.type='button';
          approveBtn.className='ac-approve-btn';
          approveBtn.textContent='✅ 이 계획대로 수정 진행';
          approveBtn.onclick=async()=>{
            approveBtn.disabled=true;
            try{
              const res=await fetch('/api/assistant/approve',{
                method:'POST',
                headers:{'content-type':'application/json'},
                body:JSON.stringify({planJobId:msg.jobId}),
              });
              const data=await res.json();
              if(!res.ok)throw Error(data.error||'승인 전송 실패');
              await refresh();
            }catch(e){
              sendStatus.textContent='승인 오류: '+e.message;
              approveBtn.disabled=false;
            }
          };

          const cancelBtn=document.createElement('button');
          cancelBtn.type='button';
          cancelBtn.className='ac-cancel-btn';
          cancelBtn.textContent='❌ 취소';
          cancelBtn.onclick=async()=>{
            cancelBtn.disabled=true;
            await fetch('/api/assistant/cancel',{
              method:'POST',
              headers:{'content-type':'application/json'},
              body:JSON.stringify({planJobId:msg.jobId}),
            });
            await refresh();
          };
          actions.append(approveBtn,cancelBtn);
        }
        el.appendChild(actions);
      }

      if(msg.role==='assistant'&&msg.restartNeeded){
        const actions=document.createElement('div');
        actions.className='ac-plan-actions';
        const rBtn=document.createElement('button');
        rBtn.type='button';
        rBtn.className='ac-restart-btn';
        rBtn.textContent='🔄 지금 서버 재시작 & 적용';
        rBtn.onclick=triggerRestart;
        actions.appendChild(rBtn);
        el.appendChild(actions);
      }

      messagesBox.appendChild(el);
    }

    if(state.activeJob&&state.activeJob.logs?.length){
      liveLogsBox.hidden=false;
      liveLogsBox.textContent=state.activeJob.logs.join('\n');
    }else{
      liveLogsBox.hidden=true;
    }

    if(atBottom)messagesBox.scrollTop=messagesBox.scrollHeight;
  }

  async function refresh(){
    try{
      const res=await fetch('/api/assistant/state',{cache:'no-store'});
      if(!res.ok)return;
      const state=await res.json();
      const online=!!state.listener?.connected;
      dockDot.classList.toggle('online',online);
      headerDot.classList.toggle('online',online);
      listenerText.textContent=state.listener?.message||'리스너 상태 확인 중';
      syncPauseBadge.hidden=!state.listener?.syncPaused;
      if(!overlay.hidden)renderMessages(state);
    }catch{}
  }

  async function sendRequest(){
    const text=input.value.trim();
    if(!text)return;
    sendBtn.disabled=true;
    sendStatus.textContent='전송 중…';
    try{
      const res=await fetch('/api/assistant/request',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({text,context:currentContext()}),
      });
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'요청 전송 실패');
      input.value='';
      sendStatus.textContent='접수 완료 · 계획 답변을 기다리는 중…';
      await refresh();
    }catch(e){
      sendStatus.textContent='오류: '+e.message;
    }finally{
      sendBtn.disabled=false;
    }
  }

  sendBtn.onclick=sendRequest;
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();void sendRequest();}
  });

  overlay.querySelector('#acRestartBtn').onclick=triggerRestart;
  overlay.querySelector('#acClearBtn').onclick=async()=>{
    if(!confirm('채팅 기록을 비울까요?'))return;
    await fetch('/api/assistant/clear',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    lastSignature='';
    await refresh();
  };
  overlay.querySelector('#acCloseBtn').onclick=()=>{overlay.hidden=true;};
  overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.hidden=true;});

  chatBtn.onclick=async()=>{
    overlay.hidden=false;
    lastSignature='';
    await refresh();
    messagesBox.scrollTop=messagesBox.scrollHeight;
  };

  void refresh();
  pollTimer=setInterval(()=>{void refresh();},2200);
  window.addEventListener('beforeunload',()=>{if(pollTimer)clearInterval(pollTimer);});
})();
