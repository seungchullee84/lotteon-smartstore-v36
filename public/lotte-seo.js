(() => {
  const form=document.getElementById('form');
  if(!form)return;
  const nameInput=form.querySelector('input[name="name"]');
  const kwInput=form.querySelector('textarea[name="keywords"]');
  if(!nameInput||!kwInput)return;

  const panel=document.createElement('section');
  panel.id='lotteSeoPanel';
  panel.className='lotte-seo-panel';
  panel.setAttribute('data-channel-only','lotte');
  panel.innerHTML=`
    <div class="lotte-seo-head">
      <strong>✨ 롯데ON SEO 상품명·키워드 가이드</strong>
      <span id="lotteSeoBadge" class="lotte-seo-badge">점검 대기</span>
    </div>
    <div class="lotte-seo-actions">
      <button type="button" id="lotteSeoOptimizeBtn">✨ SEO 상품명·키워드 자동 재정립</button>
      <button type="button" id="lotteSeoUndoBtn" class="secondary" hidden>↩ 직전 값으로 되돌리기</button>
    </div>
    <div id="lotteSeoSummary" class="lotte-seo-summary">상품명(한글+품번 · 브랜드 제외)과 40자 검색키워드(지오다노+비중복 확장)를 롯데ON 공식 가이드 기준으로 점검합니다.</div>
    <ul id="lotteSeoList" class="lotte-seo-list" hidden></ul>
  `;

  const nameLabel=nameInput.closest('label');
  if(nameLabel)nameLabel.after(panel);

  const badge=panel.querySelector('#lotteSeoBadge');
  const optBtn=panel.querySelector('#lotteSeoOptimizeBtn');
  const undoBtn=panel.querySelector('#lotteSeoUndoBtn');
  const summary=panel.querySelector('#lotteSeoSummary');
  const list=panel.querySelector('#lotteSeoList');

  let prevValues=null;
  let auditTimer=null;

  function renderAudit(audit,extraNote=''){
    if(!audit)return;
    badge.textContent=audit.ok?`SEO ${audit.score}점 · 통과`:`SEO ${audit.score}점 · 확인 필요`;
    badge.dataset.status=audit.ok?(audit.score>=85?'good':'warn'):'error';
    const meta=`상품명 ${audit.titleLength}자 · 키워드 ${audit.keywordLength}/40자 · 비중복 확장 ${audit.expandedKeywordCount}개`;
    summary.textContent=extraNote?`${meta} | ${extraNote}`:meta;

    list.innerHTML='';
    const rows=[
      ...audit.issues.map(t=>({type:'error',text:'⛔ '+t})),
      ...audit.warnings.map(t=>({type:'warn',text:'⚠️ '+t})),
      ...audit.goods.map(t=>({type:'good',text:'✅ '+t})),
    ];
    list.hidden=!rows.length;
    for(const row of rows){
      const li=document.createElement('li');
      li.className='lotte-seo-item '+row.type;
      li.textContent=row.text;
      list.appendChild(li);
    }
  }

  async function runAudit(){
    if(document.body?.dataset?.channel==='smartstore')return;
    const name=nameInput.value.trim();
    const keywords=kwInput.value.trim();
    if(!name&&!keywords){
      badge.textContent='점검 대기';
      badge.dataset.status='';
      list.hidden=true;
      return;
    }
    try{
      const res=await fetch('/api/lotte-seo-audit',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({name,keywords}),
      });
      if(!res.ok)return;
      renderAudit(await res.json());
    }catch{}
  }

  function scheduleAudit(){
    clearTimeout(auditTimer);
    auditTimer=setTimeout(()=>{void runAudit();},280);
  }

  nameInput.addEventListener('input',scheduleAudit);
  kwInput.addEventListener('input',scheduleAudit);

  optBtn.onclick=async()=>{
    optBtn.disabled=true;
    summary.textContent='롯데ON SEO 공식 가이드 기준으로 상품명·검색키워드를 재정립하는 중…';
    try{
      const style=document.getElementById('style')?.value?.trim()||undefined;
      const res=await fetch('/api/lotte-seo-optimize',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({style,name:nameInput.value.trim()}),
      });
      const data=await res.json();
      if(!res.ok)throw Error(data.error||'SEO 재정립에 실패했습니다.');
      prevValues={name:nameInput.value,keywords:kwInput.value};
      nameInput.value=data.title;
      kwInput.value=data.keywords;
      nameInput.dispatchEvent(new Event('input',{bubbles:true}));
      kwInput.dispatchEvent(new Event('input',{bubbles:true}));
      undoBtn.hidden=false;
      const apiNote=data.usedNaverApi?'네이버 검색량 반영':'규칙 기반 최적화';
      const detailNotes=data.notes?.length?` (${data.notes.join(', ')})`:'';
      renderAudit(data.audit,`${apiNote}${detailNotes}`);
    }catch(e){
      summary.textContent='오류: '+e.message;
    }finally{
      optBtn.disabled=false;
    }
  };

  undoBtn.onclick=()=>{
    if(!prevValues)return;
    nameInput.value=prevValues.name;
    kwInput.value=prevValues.keywords;
    nameInput.dispatchEvent(new Event('input',{bubbles:true}));
    kwInput.dispatchEvent(new Event('input',{bubbles:true}));
    undoBtn.hidden=true;
    prevValues=null;
    void runAudit();
  };

  // 수집 완료 등으로 값이 프로그래밍적으로 바뀔 때도 주기적으로 감지
  let lastSeen='';
  setInterval(()=>{
    if(document.body?.dataset?.channel==='smartstore')return;
    const sig=nameInput.value+'\n'+kwInput.value;
    if(sig!==lastSeen){
      lastSeen=sig;
      scheduleAudit();
    }
  },1500);
})();
