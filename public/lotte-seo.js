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
      <button type="button" id="openSearchAdModal" class="lotte-seo-searchad-btn">SEO API 설정</button>
    </div>
    <ul id="lotteSeoList" class="lotte-seo-list" hidden></ul>
  `;

  const nameLabel=nameInput.closest('label');
  if(nameLabel)nameLabel.after(bar);

  const badge=bar.querySelector('#lotteSeoBadge');
  const summary=bar.querySelector('#lotteSeoSummary');
  const list=bar.querySelector('#lotteSeoList');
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
          <h4 class="searchad-section-title">2. 네이버 쇼핑 검색 API (카테고리 실시간 검증 · 자동 누적 DB)</h4>
          <p class="searchad-guide">
            후보 키워드로 실제 네이버 쇼핑 상위 20개 상품의 카테고리를 확인해 <strong>성별·품목 일치(70% 이상)</strong> 키워드만 우선 추천하고, 결과를 로컬 DB에 자동 누적합니다.<br>
            <span class="searchad-guide-sub">무료 발급(일 25,000회): <a href="https://developers.naver.com/apps/#/register" target="_blank" rel="noopener noreferrer">developers.naver.com</a> → 애플리케이션 등록 → 사용 API <strong>검색</strong> 체크</span>
          </p>
          <div id="shoppingStatusBox" class="searchad-status-box">연결 상태 확인 중...</div>
          <label class="searchad-field">
            <span>Client ID</span>
            <input type="text" id="shoppingClientId" autocomplete="off" placeholder="예: AbCdEfGhIjKlMnOpQrSt">
          </label>
          <label class="searchad-field">
            <span>Client Secret</span>
            <input type="password" id="shoppingClientSecret" autocomplete="off" placeholder="Client Secret 입력">
          </label>
          <p id="shoppingMessage" class="searchad-message" hidden></p>
          <div class="searchad-actions">
            <button type="button" id="saveShoppingBtn" class="searchad-primary-btn">쇼핑 검색 연결 저장</button>
            <button type="button" id="clearShoppingBtn" class="searchad-secondary-btn">삭제</button>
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
  const shoppingClientIdInput=overlay.querySelector('#shoppingClientId');
  const shoppingClientSecretInput=overlay.querySelector('#shoppingClientSecret');
  const shoppingMessageEl=overlay.querySelector('#shoppingMessage');
  const saveShoppingBtn=overlay.querySelector('#saveShoppingBtn');
  const clearShoppingBtn=overlay.querySelector('#clearShoppingBtn');

  let apiFlags={searchAd:false,shopping:false,cachedCount:0};

  function updateApiButtonLabel(){
    if(apiFlags.searchAd&&apiFlags.shopping){
      searchAdBtn.textContent=`검색광고+쇼핑 API 연결됨 ✓`;
      searchAdBtn.dataset.connected='1';
    }else if(apiFlags.searchAd){
      searchAdBtn.textContent='검색광고 API 연결됨 ✓';
      searchAdBtn.dataset.connected='1';
    }else if(apiFlags.shopping){
      searchAdBtn.textContent='쇼핑 검증 API 연결됨 ✓';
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
        const dbInfo=`기본 411건 + 실시간 누적 ${apiFlags.cachedCount}건`;
        if(s.configured){
          shoppingStatusBox.textContent=`현재 상태: 연결됨 (Client ID: ${s.clientIdMasked||'설정됨'}) · 검증 DB: ${dbInfo}`;
          shoppingStatusBox.dataset.connected='1';
          clearShoppingBtn.hidden=false;
        }else{
          shoppingStatusBox.textContent=`현재 상태: 미연결 · 검증 DB: ${dbInfo} (키 없이도 누적 캐시+기본 411건 사용)`;
          shoppingStatusBox.dataset.connected='0';
          clearShoppingBtn.hidden=true;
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
    shoppingClientSecretInput.value='';
  }

  searchAdBtn.addEventListener('click',openModal);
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

  saveShoppingBtn.addEventListener('click',async()=>{
    const clientId=shoppingClientIdInput.value.trim();
    const clientSecret=shoppingClientSecretInput.value.trim();
    if(!clientId||!clientSecret){
      showShoppingMessage('네이버 개발자센터 Client ID와 Client Secret을 모두 입력해 주세요.','error');
      return;
    }
    saveShoppingBtn.disabled=true;
    showShoppingMessage('네이버 쇼핑 검색 API 연결을 확인하고 있습니다...','info');
    try{
      const res=await fetch('/api/naver-shopping-settings',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({clientId,clientSecret}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showShoppingMessage(data.error||'연결 확인에 실패했습니다.','error');
        return;
      }
      shoppingClientSecretInput.value='';
      await refreshSearchAdStatus();
      showShoppingMessage(data.message||'연결을 확인하고 저장했습니다. 다음 품번 수집부터 실시간 카테고리 검증 및 자동 누적이 동작합니다.','good');
    }catch{
      showShoppingMessage('서버 통신에 실패했습니다. 잠시 후 다시 시도해 주세요.','error');
    }finally{
      saveShoppingBtn.disabled=false;
    }
  });

  clearShoppingBtn.addEventListener('click',async()=>{
    clearShoppingBtn.disabled=true;
    try{
      const res=await fetch('/api/naver-shopping-settings',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({clear:true}),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showShoppingMessage(data.error||'삭제하지 못했습니다.','error');
        return;
      }
      shoppingClientIdInput.value='';
      shoppingClientSecretInput.value='';
      await refreshSearchAdStatus();
      showShoppingMessage(data.message||'저장 정보를 삭제했습니다.','info');
    }catch{
      showShoppingMessage('삭제 요청 중 오류가 발생했습니다.','error');
    }finally{
      clearShoppingBtn.disabled=false;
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
