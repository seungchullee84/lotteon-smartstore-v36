(() => {
  const form=document.getElementById('form');
  if(!form)return;
  const nameInput=form.querySelector('input[name="name"]');
  const kwInput=form.querySelector('textarea[name="keywords"]');
  if(!nameInput||!kwInput)return;

  // 거대한 박스 없이 상품명 아래 초슬림 1줄 SEO 배지 + 문제 있을 때만 경고 표시
  const bar=document.createElement('div');
  bar.id='lotteSeoInline';
  bar.className='lotte-seo-inline';
  bar.setAttribute('data-channel-only','lotte');
  bar.innerHTML=`
    <div class="lotte-seo-inline-row">
      <span id="lotteSeoBadge" class="lotte-seo-badge">SEO 자동 적용</span>
      <span id="lotteSeoSummary" class="lotte-seo-inline-meta">품번 수집 시 롯데ON SEO 기준 자동 적용</span>
    </div>
    <ul id="lotteSeoList" class="lotte-seo-list" hidden></ul>
  `;

  const nameLabel=nameInput.closest('label');
  if(nameLabel)nameLabel.after(bar);

  const badge=bar.querySelector('#lotteSeoBadge');
  const summary=bar.querySelector('#lotteSeoSummary');
  const list=bar.querySelector('#lotteSeoList');

  let auditTimer=null;

  function renderAudit(audit){
    if(!audit)return;
    badge.textContent=audit.ok?`SEO ${audit.score}점`:`SEO ${audit.score}점 · 확인`;
    badge.dataset.status=audit.ok?(audit.score>=85?'good':'warn'):'error';
    summary.textContent=`상품명 ${audit.titleLength}자 · 키워드 ${audit.keywordLength}/40자 · 비중복 확장 ${audit.expandedKeywordCount}개`;

    // 평소(통과)에는 초록 체크리스트를 숨기고, 오류·경고가 생겼을 때만 경고 표시!
    const alerts=[
      ...audit.issues.map(t=>({type:'error',text:'⛔ '+t})),
      ...audit.warnings.map(t=>({type:'warn',text:'⚠️ '+t})),
    ];
    list.innerHTML='';
    list.hidden=!alerts.length;
    for(const row of alerts){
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
      badge.textContent='SEO 자동 적용';
      badge.dataset.status='';
      summary.textContent='품번 수집 시 롯데ON SEO 기준 자동 적용';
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
    auditTimer=setTimeout(()=>{void runAudit();},260);
  }

  nameInput.addEventListener('input',scheduleAudit);
  kwInput.addEventListener('input',scheduleAudit);

  let lastSeen='';
  setInterval(()=>{
    if(document.body?.dataset?.channel==='smartstore')return;
    const sig=nameInput.value+'\n'+kwInput.value;
    if(sig!==lastSeen){
      lastSeen=sig;
      scheduleAudit();
    }
  },1200);
})();
