(() => {
  const form=document.getElementById('form');
  if(!form)return;
  const nameInput=form.querySelector('input[name="name"]');
  const kwInput=form.querySelector('textarea[name="keywords"]');
  if(!nameInput||!kwInput)return;

  // 거대한 박스 없이 상품명 아래 초슬림 1줄 SEO 배지 + 검색광고 API 설정 버튼 + 문제 있을 때만 경고 표시
  const bar=document.createElement('div');
  bar.id='lotteSeoInline';
  bar.className='lotte-seo-inline';
  bar.setAttribute('data-channel-only','lotte');
  bar.innerHTML=`
    <div class="lotte-seo-inline-row">
      <span id="lotteSeoBadge" class="lotte-seo-badge">SEO 자동 적용</span>
      <span id="lotteSeoSummary" class="lotte-seo-inline-meta">품번 수집 시 롯데ON SEO 기준 자동 적용</span>
      <button type="button" id="reapplyLotteSeoBtn" class="lotte-seo-searchad-btn" style="margin-left:auto">🔄 최신 SEO 다시 적용</button>
      <button type="button" id="openSearchAdModal" class="lotte-seo-searchad-btn" style="margin-left:0">SEO API 설정</button>
    </div>
    <ul id="lotteSeoList" class="lotte-seo-list" hidden></ul>
  `;

  const nameLabel=nameInput.closest('label');
  if(nameLabel)nameLabel.after(bar);

  const badge=bar.querySelector('#lotteSeoBadge');
  const summary=bar.querySelector('#lotteSeoSummary');
  const list=bar.querySelector('#lotteSeoList');
  const reapplyBtn=bar.querySelector('#reapplyLotteSeoBtn');
  const searchAdBtn=bar.querySelector('#openSearchAdModal');

  // 네이버 검색광고 공식 API 설정 모달 (광고비 0원 · 블랙키위 원천 월간 검색량 연동)
  const overlay=document.createElement('div');
  overlay.id='searchAdModalOverlay';
  overlay.className='remote-overlay';
  overlay.hidden=true;
  overlay.innerHTML=`
    <div class="remote-sheet searchad-sheet" role="dialog" aria-modal="true" aria-labelledby="searchAdModalTitle">
      <div class="remote-sheet-header">
        <h3 id="searchAdModalTitle">롯데ON SEO 공식 API 설정 (검색량 + 쇼핑 카테고리 검증)</h3>
        <div class="remote-sheet-actions">
          <button type="button" id="closeSearchAdModal" class="remote-mini-btn">닫기</button>
        </div>
      </div>
      <div class="searchad-body">
        <section class="searchad-section">
          <h4 class="searchad-section-title">1. 네이버 검색광고 API (월간 검색량 · 연관 조합어)</h4>
          <p class="searchad-guide">
            블랙키위·아이템스카우트가 쓰는 <strong>네이버 검색광고 공식 API</strong>로 실제 월간 검색량과 연관 조합 키워드를 선별합니다.<br>
            <span class="searchad-guide-sub">무료 발급(광고비 0원): <a href="https://searchad.naver.com" target="_blank" rel="noopener noreferrer">searchad.naver.com</a> → 상단 <strong>도구</strong> → <strong>API 사용 관리</strong></span>
          </p>
          <div id="searchAdStatusBox" class="searchad-status-box">연결 상태 확인 중...</div>
          <label class="searchad-field">
            <span>Customer ID (숫자)</span>
            <input type="text" id="searchAdCustomerId" autocomplete="off" inputmode="numeric" placeholder="예: 1234567">
          </label>
          <label class="searchad-field">
            <span>액세스 라이선스 (API Key)</span>
            <input type="text" id="searchAdApiLicense" autocomplete="off" placeholder="0100000000...">
          </label>
          <label class="searchad-field">
            <span>비밀키 (Secret Key)</span>
            <input type="password" id="searchAdSecretKey" autocomplete="off" placeholder="AQAAAA...">
          </label>
          <p id="searchAdMessage" class="searchad-message" hidden></p>
          <div class="searchad-actions">
            <button type="button" id="saveSearchAdBtn" class="searchad-primary-btn">검색광고 연결 저장</button>
            <button type="button" id="clearSearchAdBtn" class="searchad-secondary-btn">삭제</button>
          </div>
        </section>

        <section class="searchad-section">
          <h4 class="searchad-section-title">2. NAVER API HUB 쇼핑 인사이트 (실제 쇼핑 클릭 검증 · 자동 누적 DB)</h4>
          <p class="searchad-guide">
            이미 등록기에 연결된 <strong>NAVER API HUB 키를 자동 공유</strong>해, 실제 네이버 쇼핑 의류 카테고리(여성·남성·패션잡화)에서 클릭이 발생하는 키워드만 우선 추천하고 로컬 DB에 자동 누적합니다.<br>
            <span class="searchad-guide-sub">별도 키 발급 불필요 · 기존 네이버 API 설정을 그대로 사용합니다.</span>
          </p>
          <div id="shoppingStatusBox" class="searchad-status-box">연결 상태 확인 중...</div>
          <p id="shoppingMessage" class="searchad-message" hidden></p>
          <div class="searchad-actions">
            <button type="button" id="verifyShoppingBtn" class="searchad-primary-btn">쇼핑 인사이트 연결 확인</button>
            <button type="button" id="cancelSearchAdBtn" class="searchad-secondary-btn">닫기</button>
          </div>
        </section>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const statusBox=overlay.querySelector('#searchAdStatusBox');
  const customerIdInput=overlay.querySelector('#searchAdCustomerId');
  const apiLicenseInput=overlay.querySelector('#searchAdApiLicense');
  const secretKeyInput=overlay.querySelector('#searchAdSecretKey');
  const messageEl=overlay.querySelector('#searchAdMessage');
  const saveBtn=overlay.querySelector('#saveSearchAdBtn');
  const clearBtn=overlay.querySelector('#clearSearchAdBtn');
  const closeBtn=overlay.querySelector('#closeSearchAdModal');
  const cancelBtn=overlay.querySelector('#cancelSearchAdBtn');

  const shoppingStatusBox=overlay.querySelector('#shoppingStatusBox');
  const shoppingMessageEl=overlay.querySelector('#shoppingMessage');
  const verifyShoppingBtn=overlay.querySelector('#verifyShoppingBtn');

  let apiFlags={searchAd:false,shopping:false,cachedCount:0};

  function updateApiButtonLabel(){
    if(apiFlags.searchAd&&apiFlags.shopping){
      searchAdBtn.textContent='검색광고+쇼핑인사이트 연결됨 ✓';
      searchAdBtn.dataset.connected='1';
    }else if(apiFlags.searchAd){
      searchAdBtn.textContent='검색광고 API 연결됨 ✓';
      searchAdBtn.dataset.connected='1';
    }else if(apiFlags.shopping){
      searchAdBtn.textContent='쇼핑인사이트 연결됨 ✓';
      searchAdBtn.dataset.connected='1';
    }else{
      searchAdBtn.textContent='SEO API 설정';
      searchAdBtn.dataset.connected='0';
    }
  }

  function showModalMessage(text,type='info'){
    messageEl.textContent=text||'';
    messageEl.dataset.type=type;
    messageEl.hidden=!text;
  }

  function showShoppingMessage(text,type='info'){
    shoppingMessageEl.textContent=text||'';
    shoppingMessageEl.dataset.type=type;
    shoppingMessageEl.hidden=!text;
  }

  async function refreshSearchAdStatus(){
    try{
      const [adRes,shopRes]=await Promise.all([
        fetch('/api/naver-searchad-status').catch(()=>null),
        fetch('/api/naver-shopping-status').catch(()=>null),
      ]);
      if(adRes?.ok){
        const data=await adRes.json();
        apiFlags.searchAd=!!data.configured;
        if(data.configured){
          statusBox.textContent=`현재 상태: 연결됨 (Customer ID: ${data.customerIdMasked||'설정됨'}) · 품번 수집 시 월간 검색량 자동 반영`;
          statusBox.dataset.connected='1';
          clearBtn.hidden=false;
        }else{
          statusBox.textContent='현재 상태: 미연결 · 미연결 시에도 PC 로컬 팩트 + ItemScout 검증 DB로 자동 동작합니다.';
          statusBox.dataset.connected='0';
          clearBtn.hidden=true;
        }
      }
      if(shopRes?.ok){
        const s=await shopRes.json();
        apiFlags.shopping=!!s.configured;
        apiFlags.cachedCount=Number(s.cachedCount)||0;
        const dbInfo=`기본 411건 + 쇼핑인사이트 누적 ${apiFlags.cachedCount}건`;
        if(s.configured){
          shoppingStatusBox.textContent=`현재 상태: 자동 연결됨 (${s.source||'NAVER API HUB'}) · 검증 DB: ${dbInfo}`;
          shoppingStatusBox.dataset.connected='1';
          verifyShoppingBtn.disabled=false;
        }else{
          shoppingStatusBox.textContent=`현재 상태: NAVER API HUB 키 미설정 · 검증 DB: ${dbInfo} (상단 네이버 API 설정 후 자동 활성화)`;
          shoppingStatusBox.dataset.connected='0';
          verifyShoppingBtn.disabled=true;
        }
      }
      updateApiButtonLabel();
    }catch{}
  }

  function openModal(){
    showModalMessage('');
    showShoppingMessage('');
    overlay.hidden=false;
    void refreshSearchAdStatus();
  }
  function closeModal(){
    overlay.hidden=true;
    apiLicenseInput.value='';
    secretKeyInput.value='';
  }

  searchAdBtn.addEventListener('click',openModal);
  reapplyBtn.addEventListener('click',async()=>{
    const styleEl=document.getElementById('style');
    const style=(styleEl?.value||'').replace(/\D/g,'').slice(0,6);
    reapplyBtn.disabled=true;
    const origText=reapplyBtn.textContent;
    reapplyBtn.textContent='적용 중…';
    try{
      // 브라우저 localStorage에 남아있던 옛날 수동 키워드·상품명 덮어쓰기 초기화
      if(style.length===6){
        try{
          const raw=localStorage.getItem('product-edits.v1.'+style);
          if(raw){
            const saved=JSON.parse(raw);
            delete saved.keywords;
            delete saved.name;
            if(Object.keys(saved).length)localStorage.setItem('product-edits.v1.'+style,JSON.stringify(saved));
            else localStorage.removeItem('product-edits.v1.'+style);
          }
        }catch{}
      }
      const res=await fetch('/api/lotte-seo-optimize',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({style:style.length===6?style:undefined,apply:true}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        summary.textContent=data.error||'먼저 품번을 수집해 주세요.';
        return;
      }
      if(data.title)nameInput.value=data.title;
      if(data.keywords)kwInput.value=data.keywords;
      document.dispatchEvent(new CustomEvent('lotte-seo-reapplied',{
        detail:{style:style.length===6?style:'',title:data.title,keywords:data.keywords},
      }));
      renderAudit(data.audit);
      const kwStatus=document.getElementById('keywordStatus');
      if(kwStatus)kwStatus.textContent=`최신 SEO 적용 완료 · ${data.keywords.length}/40자`;
    }catch{
      summary.textContent='최신 SEO 적용 중 통신 오류가 발생했습니다.';
    }finally{
      reapplyBtn.disabled=false;
      reapplyBtn.textContent=origText;
    }
  });
  closeBtn.addEventListener('click',closeModal);
  cancelBtn.addEventListener('click',closeModal);
  overlay.addEventListener('click',e=>{
    if(e.target===overlay)closeModal();
  });

  saveBtn.addEventListener('click',async()=>{
    const customerId=customerIdInput.value.trim();
    const apiLicense=apiLicenseInput.value.trim();
    const secretKey=secretKeyInput.value.trim();
    if(!customerId||!apiLicense||!secretKey){
      showModalMessage('Customer ID, 액세스 라이선스, 비밀키 3가지를 모두 입력해 주세요.','error');
      return;
    }
    saveBtn.disabled=true;
    showModalMessage('네이버 검색광고 API 연결을 확인하고 있습니다...','info');
    try{
      const res=await fetch('/api/naver-searchad-settings',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({customerId,apiLicense,secretKey}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showModalMessage(data.error||'연결 확인에 실패했습니다.','error');
        return;
      }
      apiLicenseInput.value='';
      secretKeyInput.value='';
      await refreshSearchAdStatus();
      showModalMessage(data.message||'연결을 확인하고 저장했습니다. 다음 품번 수집부터 월간 검색량이 자동 반영됩니다.','good');
    }catch{
      showModalMessage('서버 통신에 실패했습니다. 잠시 후 다시 시도해 주세요.','error');
    }finally{
      saveBtn.disabled=false;
    }
  });

  clearBtn.addEventListener('click',async()=>{
    clearBtn.disabled=true;
    try{
      const res=await fetch('/api/naver-searchad-settings',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({clear:true}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showModalMessage(data.error||'삭제하지 못했습니다.','error');
        return;
      }
      customerIdInput.value='';
      apiLicenseInput.value='';
      secretKeyInput.value='';
      await refreshSearchAdStatus();
      showModalMessage(data.message||'저장 정보를 삭제했습니다.','info');
    }catch{
      showModalMessage('삭제 요청 중 오류가 발생했습니다.','error');
    }finally{
      clearBtn.disabled=false;
    }
  });

  verifyShoppingBtn.addEventListener('click',async()=>{
    verifyShoppingBtn.disabled=true;
    showShoppingMessage('기존 NAVER API HUB 키로 쇼핑 인사이트 연동 상태를 확인하고 있습니다...','info');
    try{
      const res=await fetch('/api/naver-shopping-verify',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showShoppingMessage(data.error||'쇼핑 인사이트 연결 확인에 실패했습니다.','error');
        return;
      }
      await refreshSearchAdStatus();
      showShoppingMessage(data.message||'기존 NAVER API HUB 키로 쇼핑 인사이트 연동이 확인되었습니다.','good');
    }catch{
      showShoppingMessage('서버 통신에 실패했습니다. 잠시 후 다시 시도해 주세요.','error');
    }finally{
      verifyShoppingBtn.disabled=false;
    }
  });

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
  void refreshSearchAdStatus();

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
