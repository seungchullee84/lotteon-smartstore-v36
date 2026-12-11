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

  // PC(>768px)에서는 플로팅 독 대신 상단 헤더 툴바(숏츠등록기 왼쪽)로 자연스럽게 통합, 모바일(<=768px)은 하단 탭바 유지
  function syncDockPlacement(){
    const headerBar=document.querySelector('header > .bar');
    const anchorBtn=document.getElementById('openShortsStudio')||document.getElementById('openPriceChanger')||document.getElementById('refreshPage');
    const remoteBtn=document.getElementById('openRemoteBrowserBtn');
    const isDesktop=window.innerWidth>768;
    if(isDesktop&&headerBar&&anchorBtn){
      if(remoteBtn){
        remoteBtn.classList.add('header-dock-item');
        if(remoteBtn.parentElement!==headerBar)anchorBtn.before(remoteBtn);
      }
      chatBtn.classList.add('header-dock-item','header-ai-item');
      if(chatBtn.parentElement!==headerBar)anchorBtn.before(chatBtn);
      dock.hidden=true;
    }else{
      dock.hidden=false;
      if(remoteBtn){
        remoteBtn.classList.remove('header-dock-item');
        if(remoteBtn.parentElement!==dock)dock.appendChild(remoteBtn);
      }
      chatBtn.classList.remove('header-dock-item','header-ai-item');
      if(chatBtn.parentElement!==dock)dock.appendChild(chatBtn);
    }
  }
  syncDockPlacement();
  window.addEventListener('resize',syncDockPlacement);

  const overlay=document.createElement('div');
  overlay.id='assistantChatOverlay';
  overlay.className='remote-overlay ac-overlay';
  overlay.hidden=true;
  overlay.innerHTML=`
    <div class="remote-sheet chat-sheet ac-sheet" role="dialog" aria-label="상품등록기 AI 수정 요청 채팅">
      <div class="ac-header">
        <div class="ac-header-left">
          <div class="ac-avatar" aria-hidden="true">AI</div>
          <div class="ac-title-wrap">
            <h3 class="ac-title">AI 수정 어시스턴트</h3>
            <div class="ac-subline">
              <span class="remote-status-dot" id="acHeaderDot"></span>
              <span id="acListenerText">연결 확인 중…</span>
              <span id="acSyncPauseBadge" class="ac-pause-pill" hidden>⏸ 자동배포 일시정지</span>
            </div>
          </div>
        </div>
        <div class="ac-header-actions">
          <button type="button" class="ac-icon-btn" id="acRestartBtn" title="서버 재시작" aria-label="서버 재시작">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
          </button>
          <button type="button" class="ac-icon-btn" id="acClearBtn" title="대화 비우기" aria-label="대화 비우기">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
          <button type="button" class="ac-icon-btn ac-close-btn" id="acCloseBtn" title="닫기" aria-label="닫기">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>

      <div class="ac-messages" id="acMessages"></div>

      <div class="ac-live-logs" id="acLiveLogs" hidden>
        <span class="ac-pulse-dot" aria-hidden="true"></span>
        <div class="ac-live-text" id="acLiveText"></div>
      </div>

      <div class="ac-composer">
        <div class="ac-composer-options">
          <label class="ac-ctx-chip active" id="acCtxChip">
            <input type="checkbox" id="acAttachContext" checked>
            <span class="ac-ctx-ico">📎</span>
            <span id="acCtxLabel">현재 상태 자동 첨부</span>
          </label>
          <span id="acSendStatus" class="ac-send-status"></span>
        </div>
        <div class="ac-input-shell">
          <textarea id="acInput" rows="1" placeholder="수정할 내용이나 궁금한 점을 입력하세요…"></textarea>
          <button type="button" id="acSendBtn" class="ac-send-btn" title="요청 보내기" aria-label="요청 보내기" disabled>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>
          </button>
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
  const liveText=overlay.querySelector('#acLiveText');
  const input=overlay.querySelector('#acInput');
  const sendBtn=overlay.querySelector('#acSendBtn');
  const sendStatus=overlay.querySelector('#acSendStatus');
  const attachContext=overlay.querySelector('#acAttachContext');
  const ctxChip=overlay.querySelector('#acCtxChip');
  const ctxLabel=overlay.querySelector('#acCtxLabel');

  let lastSignature='';
  let pollTimer=null;
  let sending=false;

  function currentContext(){
    if(!attachContext.checked)return {};
    const channel=document.body?.dataset?.channel==='smartstore'?'smartstore':'lotte';
    const style=document.getElementById('style')?.value?.trim()||null;
    return {channel,style};
  }

  function updateContextChip(){
    const on=!!attachContext.checked;
    ctxChip.classList.toggle('active',on);
    if(!on){
      ctxLabel.textContent='상태 첨부 꺼짐';
      return;
    }
    const ch=document.body?.dataset?.channel==='smartstore'?'스마트스토어':'롯데ON';
    const style=document.getElementById('style')?.value?.trim();
    ctxLabel.textContent=style?`${ch} · ${style} 첨부`:`${ch} 상태 첨부`;
  }

  function updateSendButtonState(){
    const hasText=input.value.trim().length>0;
    sendBtn.disabled=sending||!hasText;
    sendBtn.classList.toggle('ready',!sending&&hasText);
  }

  function autoResizeInput(){
    input.style.height='auto';
    const next=Math.min(Math.max(input.scrollHeight,24),116);
    input.style.height=next+'px';
    updateSendButtonState();
  }

  function formatTime(iso){
    try{return new Date(iso).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});}catch{return '';}
  }

  function escapeHtml(str){
    return String(str||'')
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }

  function formatInlineMarkdown(raw){
    const escaped=escapeHtml(raw);
    const codeTokens=[];
    let text=escaped.replace(/`([^`\n]+)`/g,(_m,code)=>{
      const idx=codeTokens.length;
      codeTokens.push(`<code class="ac-md-code">${code}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });
    text=text.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>');
    text=text.replace(/\u0000CODE(\d+)\u0000/g,(_m,idx)=>codeTokens[Number(idx)]||'');
    return text;
  }

  function renderMarkdownHtml(text){
    const lines=String(text||'').replace(/\r\n/g,'\n').split('\n');
    const out=[];
    let listType=null;

    const closeList=()=>{
      if(listType){
        out.push(listType==='ol'?'</ol>':'</ul>');
        listType=null;
      }
    };

    for(const line of lines){
      const trimmed=line.trim();
      if(!trimmed){
        closeList();
        out.push('<div class="ac-md-gap"></div>');
        continue;
      }
      const hMatch=trimmed.match(/^#{1,3}\s+(.+)$/);
      if(hMatch){
        closeList();
        out.push(`<div class="ac-md-h">${formatInlineMarkdown(hMatch[1])}</div>`);
        continue;
      }
      const qMatch=trimmed.match(/^>\s*(.+)$/);
      if(qMatch){
        closeList();
        out.push(`<div class="ac-md-quote">${formatInlineMarkdown(qMatch[1])}</div>`);
        continue;
      }
      const ulMatch=trimmed.match(/^[-•*]\s+(.+)$/);
      if(ulMatch){
        if(listType!=='ul'){
          closeList();
          out.push('<ul class="ac-md-ul">');
          listType='ul';
        }
        out.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
        continue;
      }
      const olMatch=trimmed.match(/^(\d+)[.)]\s+(.+)$/);
      if(olMatch){
        if(listType!=='ol'){
          closeList();
          out.push('<ol class="ac-md-ol">');
          listType='ol';
        }
        out.push(`<li>${formatInlineMarkdown(olMatch[2])}</li>`);
        continue;
      }
      closeList();
      out.push(`<p class="ac-md-p">${formatInlineMarkdown(line)}</p>`);
    }
    closeList();
    return out.join('');
  }

  async function triggerRestart(){
    if(!confirm('상품등록기 서버를 재시작할까요? (약 2초 후 자동으로 화면이 다시 연결됩니다)'))return;
    sendStatus.textContent='서버 재시작 중…';
    try{
      const res=await fetch('/api/server-restart',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'재시작에 실패했습니다.');
      sendStatus.textContent='재시작 중… 잠시 후 자동 새로고침됩니다.';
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

  function buildWelcomeCard(){
    const wrap=document.createElement('div');
    wrap.className='ac-welcome';
    wrap.innerHTML=`
      <div class="ac-welcome-badge">AI 수정 어시스턴트</div>
      <h4>무엇을 개선해 드릴까요?</h4>
      <p>요청을 보내시면 먼저 <strong>수정 계획</strong>을 안내드리고,<br>승인해 주시면 코드 수정·테스트·반영까지 안전하게 진행합니다.</p>
      <div class="ac-quick-prompts">
        <button type="button" class="ac-quick-chip" data-prompt="방금 발생한 오류 원인 찾아서 해결 계획 알려줘">🛠 방금 오류 확인</button>
        <button type="button" class="ac-quick-chip" data-prompt="모바일 화면에서 불편한 부분 개선하고 싶어">📱 모바일 UI 개선</button>
        <button type="button" class="ac-quick-chip" data-prompt="리스너 연결 상태 확인">⚡ 연결 확인</button>
      </div>
    `;
    wrap.querySelectorAll('.ac-quick-chip').forEach(btn=>{
      btn.onclick=()=>{
        input.value=btn.dataset.prompt||'';
        autoResizeInput();
        input.focus();
      };
    });
    return wrap;
  }

  function renderMessages(state){
    const sig=JSON.stringify({m:state.messages,a:state.activeJob?.logs||null,s:state.activeJob?.status||null});
    if(sig===lastSignature)return;
    const atBottom=messagesBox.scrollHeight-messagesBox.scrollTop-messagesBox.clientHeight<80;
    lastSignature=sig;
    messagesBox.innerHTML='';

    if(!state.messages.length){
      messagesBox.appendChild(buildWelcomeCard());
    }

    for(const msg of state.messages){
      const role=msg.role||'assistant';
      if(role==='system'){
        const sys=document.createElement('div');
        sys.className='ac-msg system';
        sys.textContent=msg.text||'';
        messagesBox.appendChild(sys);
        continue;
      }

      const row=document.createElement('div');
      row.className='ac-row '+role+(msg.kind==='plan'?' is-plan':'');

      const col=document.createElement('div');
      col.className='ac-col';

      if(role==='assistant'){
        const head=document.createElement('div');
        head.className='ac-sender-row';
        const name=document.createElement('span');
        name.className='ac-sender-name';
        name.textContent='Antigravity';
        head.appendChild(name);
        if(msg.kind==='plan'){
          const badge=document.createElement('span');
          badge.className='ac-kind-badge plan';
          badge.textContent='📋 수정 계획';
          head.appendChild(badge);
        }else if(msg.kind==='error'){
          const badge=document.createElement('span');
          badge.className='ac-kind-badge error';
          badge.textContent='⚠️ 오류';
          head.appendChild(badge);
        }
        col.appendChild(head);
      }

      const bubbleLine=document.createElement('div');
      bubbleLine.className='ac-bubble-line';

      const bubble=document.createElement('div');
      bubble.className='ac-msg '+role+(msg.kind==='plan'?' plan-card':'');

      const body=document.createElement('div');
      body.className='ac-msg-body';
      body.innerHTML=renderMarkdownHtml(msg.text||'');
      bubble.appendChild(body);

      if(role==='assistant'&&msg.kind==='plan'&&msg.jobId){
        const actions=document.createElement('div');
        actions.className='ac-plan-actions';
        if(msg.planStatus==='approved'){
          const doneTag=document.createElement('span');
          doneTag.className='ac-plan-pill approved';
          doneTag.textContent='✅ 승인됨 · 수정 진행 요청 완료';
          actions.appendChild(doneTag);
        }else if(msg.planStatus==='cancelled'){
          const cancelTag=document.createElement('span');
          cancelTag.className='ac-plan-pill cancelled';
          cancelTag.textContent='취소된 계획';
          actions.appendChild(cancelTag);
        }else{
          const approveBtn=document.createElement('button');
          approveBtn.type='button';
          approveBtn.className='ac-approve-btn';
          approveBtn.textContent='✅ 이 계획대로 수정 진행';
          approveBtn.onclick=async()=>{
            approveBtn.disabled=true;
            approveBtn.textContent='승인 전송 중…';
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
              approveBtn.textContent='✅ 이 계획대로 수정 진행';
            }
          };

          const cancelBtn=document.createElement('button');
          cancelBtn.type='button';
          cancelBtn.className='ac-cancel-btn';
          cancelBtn.textContent='취소';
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
        bubble.appendChild(actions);
      }

      if(role==='assistant'&&msg.restartNeeded){
        const actions=document.createElement('div');
        actions.className='ac-plan-actions';
        const rBtn=document.createElement('button');
        rBtn.type='button';
        rBtn.className='ac-restart-btn';
        rBtn.textContent='🔄 지금 서버 재시작 & 적용';
        rBtn.onclick=triggerRestart;
        actions.appendChild(rBtn);
        bubble.appendChild(actions);
      }

      const timeEl=document.createElement('span');
      timeEl.className='ac-time';
      const ctxTag=role==='user'&&msg.context?.style?`${msg.context.style} · `:'';
      timeEl.textContent=`${ctxTag}${formatTime(msg.createdAt)}`;

      if(role==='user'){
        bubbleLine.append(timeEl,bubble);
      }else{
        bubbleLine.append(bubble,timeEl);
      }

      col.appendChild(bubbleLine);
      row.appendChild(col);
      messagesBox.appendChild(row);
    }

    if(state.activeJob&&state.activeJob.logs?.length){
      liveLogsBox.hidden=false;
      liveText.textContent=state.activeJob.logs.slice(-3).join('\n');
    }else{
      liveLogsBox.hidden=true;
    }

    if(atBottom)messagesBox.scrollTop=messagesBox.scrollHeight;
  }

  async function refresh(){
    try{
      updateContextChip();
      const res=await fetch('/api/assistant/state',{cache:'no-store'});
      if(!res.ok)return;
      const state=await res.json();
      const online=!!state.listener?.connected;
      dockDot.classList.toggle('online',online);
      headerDot.classList.toggle('online',online);
      listenerText.textContent=online?'0.04초 리스너 연결됨':'리스너 대기 중';
      syncPauseBadge.hidden=!state.listener?.syncPaused;
      if(!overlay.hidden)renderMessages(state);
    }catch{}
  }

  async function sendRequest(){
    const text=input.value.trim();
    if(!text||sending)return;
    sending=true;
    updateSendButtonState();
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
      autoResizeInput();
      sendStatus.textContent='접수 완료 · 답변 대기 중';
      setTimeout(()=>{
        if(sendStatus.textContent==='접수 완료 · 답변 대기 중')sendStatus.textContent='';
      },3500);
      await refresh();
      messagesBox.scrollTop=messagesBox.scrollHeight;
    }catch(e){
      sendStatus.textContent='오류: '+e.message;
    }finally{
      sending=false;
      updateSendButtonState();
    }
  }

  sendBtn.onclick=sendRequest;
  input.addEventListener('input',autoResizeInput);
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();void sendRequest();}
  });
  attachContext.addEventListener('change',updateContextChip);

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
    updateContextChip();
    autoResizeInput();
    await refresh();
    messagesBox.scrollTop=messagesBox.scrollHeight;
  };

  if(window.visualViewport){
    window.visualViewport.addEventListener('resize',()=>{
      if(!overlay.hidden){
        setTimeout(()=>{messagesBox.scrollTop=messagesBox.scrollHeight;},80);
      }
    });
  }

  updateContextChip();
  autoResizeInput();
  void refresh();
  pollTimer=setInterval(()=>{void refresh();},2200);
  window.addEventListener('beforeunload',()=>{if(pollTimer)clearInterval(pollTimer);});
})();
