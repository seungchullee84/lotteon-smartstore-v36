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
      <button type="button" id="toggleLotteBenchBtn" class="lotte-seo-searchad-btn" aria-expanded="false" style="margin-left:auto">📊 실측 분석 ▾</button>
      <button type="button" id="reapplyLotteSeoBtn" class="lotte-seo-searchad-btn" style="margin-left:0">🔄 최신 SEO 다시 적용</button>
      <button type="button" id="openSearchAdModal" class="lotte-seo-searchad-btn" style="margin-left:0">SEO API 설정</button>
    </div>
    <ul id="lotteSeoList" class="lotte-seo-list" hidden></ul>
    <div id="lotteSeoBenchPanel" class="lotte-seo-bench" hidden>
      <div class="lotte-seo-bench-head">
        <strong>실측 검색량 · 광고밀도 · 원클릭 수식어 추천</strong>
        <div class="lotte-seo-bench-head-right">
          <span id="lotteSeoBenchNote" class="lotte-seo-bench-note"></span>
          <button type="button" id="openStoreLearnFromBench" class="lotte-seo-mini-link">📈 매장 엑셀 학습</button>
        </div>
      </div>
      <div id="lotteSeoModSection" class="lotte-seo-mod-section" hidden>
        <div class="lotte-seo-mod-label">팩트 확인 수식어 (클릭 시 상품명에 추가/제거 · 40자 이내)</div>
        <div id="lotteSeoModChips" class="lotte-seo-mod-chips"></div>
        <div id="lotteSeoModFeedback" class="lotte-seo-mod-feedback" hidden></div>
      </div>
      <div id="lotteSeoBenchTableWrap" class="lotte-seo-bench-table-wrap"></div>
    </div>
  `;

  const nameLabel=nameInput.closest('label');
  if(nameLabel)nameLabel.after(bar);

  const badge=bar.querySelector('#lotteSeoBadge');
  const summary=bar.querySelector('#lotteSeoSummary');
  const list=bar.querySelector('#lotteSeoList');
  const benchToggleBtn=bar.querySelector('#toggleLotteBenchBtn');
  const benchPanel=bar.querySelector('#lotteSeoBenchPanel');
  const benchNote=bar.querySelector('#lotteSeoBenchNote');
  const modSection=bar.querySelector('#lotteSeoModSection');
  const modChips=bar.querySelector('#lotteSeoModChips');
  const modFeedback=bar.querySelector('#lotteSeoModFeedback');
  const benchTableWrap=bar.querySelector('#lotteSeoBenchTableWrap');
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
          </div>
        </section>

        <section class="searchad-section" id="storeLearningSection">
          <h4 class="searchad-section-title">3. 우리 매장 실제 유입·판매 엑셀 학습 (5단계 SEO)</h4>
          <p class="searchad-guide">
            스마트스토어(마케팅분석)·롯데ON 통계에서 내려받은 <strong>유입 검색어/클릭/결제 엑셀(.xlsx · .xls · .csv)</strong>을 올리면, 실제로 우리 매장에서 클릭·결제가 일어난 소비자 검색어만 누적 학습해 다음 상품명·키워드에 최우선 가중치를 반영합니다.<br>
            <span class="searchad-guide-sub">이 PC 로컬(app/data)에만 안전 저장되며 외부·GitHub로 업로드되지 않습니다. (홍보어·품번·중복 파일 자동 제외)</span>
          </p>
          <div id="storeLearnStatusBox" class="searchad-status-box">학습 현황 확인 중...</div>
          <div class="store-learn-controls">
            <select id="storeLearnChannel" aria-label="엑셀 출처 채널">
              <option value="all">채널 자동 / 전체</option>
              <option value="smartstore">스마트스토어 통계</option>
              <option value="lotte">롯데ON 통계</option>
            </select>
            <input type="file" id="storeLearnFileInput" accept=".xlsx,.xls,.csv,.tsv" hidden>
          </div>
          <div id="storeLearnDropzone" class="store-learn-dropzone" tabindex="0" role="button" aria-label="엑셀 파일 드래그 또는 클릭해 업로드">
            <strong>📊 여기에 유입·판매 엑셀(.xlsx / .csv / .xls)을 끌어다 놓거나 클릭해 선택하세요</strong>
            <span>필수 컬럼: 검색어(키워드) + 유입수/클릭수/결제수 (최대 10MB)</span>
          </div>
          <p id="storeLearnMessage" class="searchad-message" hidden></p>
          <div id="storeLearnTopBox" class="store-learn-top-box" hidden>
            <div class="store-learn-top-title">학습된 우리 매장 상위 전환·유입 키워드</div>
            <div id="storeLearnTopChips" class="store-learn-top-chips"></div>
          </div>
          <div class="searchad-actions">
            <button type="button" id="storeLearnPickBtn" class="searchad-primary-btn">엑셀 파일 선택·학습</button>
            <button type="button" id="storeLearnClearBtn" class="searchad-secondary-btn">학습 초기화</button>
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

  const storeLearnSection=overlay.querySelector('#storeLearningSection');
  const storeLearnStatusBox=overlay.querySelector('#storeLearnStatusBox');
  const storeLearnChannel=overlay.querySelector('#storeLearnChannel');
  const storeLearnFileInput=overlay.querySelector('#storeLearnFileInput');
  const storeLearnDropzone=overlay.querySelector('#storeLearnDropzone');
  const storeLearnMessage=overlay.querySelector('#storeLearnMessage');
  const storeLearnTopBox=overlay.querySelector('#storeLearnTopBox');
  const storeLearnTopChips=overlay.querySelector('#storeLearnTopChips');
  const storeLearnPickBtn=overlay.querySelector('#storeLearnPickBtn');
  const storeLearnClearBtn=overlay.querySelector('#storeLearnClearBtn');
  const openStoreLearnFromBench=bar.querySelector('#openStoreLearnFromBench');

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

  function showStoreLearnMessage(text,type='info'){
    storeLearnMessage.textContent=text||'';
    storeLearnMessage.dataset.type=type;
    storeLearnMessage.hidden=!text;
  }

  function renderStoreLearnSummary(s){
    if(!s)return;
    const total=Number(s.totalKeywords)||0;
    const conv=Number(s.convertedKeywords)||0;
    const imp=Number(s.importCount)||0;
    if(total>0){
      storeLearnStatusBox.textContent=`누적 학습됨: 총 ${total}개 키워드 (🏆 판매검증 ${conv}개 · 엑셀 ${imp}회 반영)`;
      storeLearnStatusBox.dataset.connected='1';
      storeLearnClearBtn.hidden=false;
    }else{
      storeLearnStatusBox.textContent='아직 업로드된 매장 통계 엑셀이 없습니다. 스마트스토어·롯데ON 유입/결제 엑셀을 올려 학습을 시작하세요.';
      storeLearnStatusBox.dataset.connected='0';
      storeLearnClearBtn.hidden=true;
    }
    const tops=Array.isArray(s.topKeywords)?s.topKeywords.slice(0,12):[];
    storeLearnTopChips.innerHTML='';
    if(tops.length){
      storeLearnTopBox.hidden=false;
      for(const item of tops){
        const chip=document.createElement('span');
        chip.className='store-learn-chip '+(item.tier==='converted'?'converted':'clicked');
        const stat=item.orders>0?`결제 ${item.orders} · 클릭 ${item.clicks}`:`클릭 ${item.clicks}`;
        chip.textContent=`${item.tier==='converted'?'🏆 ':''}${item.display||item.keyword} (${stat})`;
        storeLearnTopChips.appendChild(chip);
      }
    }else{
      storeLearnTopBox.hidden=true;
    }
  }

  async function refreshStoreLearnStatus(){
    try{
      const res=await fetch('/api/store-learning/status').catch(()=>null);
      if(res?.ok)renderStoreLearnSummary(await res.json());
    }catch{}
  }

  function readFileAsBase64(file){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>{
        const dataUrl=String(reader.result||'');
        const idx=dataUrl.indexOf(',');
        resolve(idx>=0?dataUrl.slice(idx+1):dataUrl);
      };
      reader.onerror=()=>reject(new Error('파일을 읽지 못했습니다.'));
      reader.readAsDataURL(file);
    });
  }

  async function uploadStoreExcelFile(file){
    if(!file)return;
    if(file.size>10*1024*1024){
      showStoreLearnMessage('파일 크기가 10MB를 초과합니다. 기간을 나누어 올려 주세요.','error');
      return;
    }
    storeLearnPickBtn.disabled=true;
    storeLearnDropzone.classList.add('loading');
    showStoreLearnMessage(`'${file.name}' 분석 및 학습 중…`,'info');
    try{
      const contentBase64=await readFileAsBase64(file);
      const res=await fetch('/api/store-learning/upload',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({
          filename:file.name,
          channel:storeLearnChannel.value||'all',
          contentBase64,
        }),
      });
      const data=await res.json().catch(()=>({}));
      if(!res.ok){
        showStoreLearnMessage(data.error||'엑셀 학습에 실패했습니다.','error');
        return;
      }
      if(data.summary)renderStoreLearnSummary(data.summary);
      if(data.duplicate){
        showStoreLearnMessage(data.message||'이미 학습한 동일한 엑셀 파일입니다.','info');
      }else{
        showStoreLearnMessage(
          `학습 완료 (${data.format}) · 신규 ${data.addedKeywords}개 · 누적 갱신 ${data.updatedKeywords}개 (클릭 ${Number(data.importedClicks||0).toLocaleString()} · 결제 ${Number(data.importedOrders||0).toLocaleString()}건 반영)`,
          'good'
        );
      }
    }catch(err){
      showStoreLearnMessage(err?.message||'엑셀 업로드 중 통신 오류가 발생했습니다.','error');
    }finally{
      storeLearnPickBtn.disabled=false;
      storeLearnDropzone.classList.remove('loading');
      storeLearnFileInput.value='';
    }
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

  function openModal(focusStoreLearning=false){
    showModalMessage('');
    showShoppingMessage('');
    showStoreLearnMessage('');
    overlay.hidden=false;
    void refreshSearchAdStatus();
    void refreshStoreLearnStatus();
    if(focusStoreLearning&&storeLearnSection){
      setTimeout(()=>storeLearnSection.scrollIntoView({behavior:'smooth',block:'start'}),60);
    }
  }
  function closeModal(){
    overlay.hidden=true;
    apiLicenseInput.value='';
    secretKeyInput.value='';
  }

  searchAdBtn.addEventListener('click',()=>openModal(false));
  if(openStoreLearnFromBench)openStoreLearnFromBench.addEventListener('click',()=>openModal(true));

  storeLearnPickBtn.addEventListener('click',()=>storeLearnFileInput.click());
  storeLearnDropzone.addEventListener('click',()=>storeLearnFileInput.click());
  storeLearnDropzone.addEventListener('keydown',e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();storeLearnFileInput.click();}
  });
  storeLearnFileInput.addEventListener('change',e=>{
    const file=e.target.files?.[0];
    if(file)void uploadStoreExcelFile(file);
  });
  storeLearnDropzone.addEventListener('dragover',e=>{
    e.preventDefault();
    storeLearnDropzone.classList.add('dragover');
  });
  storeLearnDropzone.addEventListener('dragleave',()=>{
    storeLearnDropzone.classList.remove('dragover');
  });
  storeLearnDropzone.addEventListener('drop',e=>{
    e.preventDefault();
    storeLearnDropzone.classList.remove('dragover');
    const file=e.dataTransfer?.files?.[0];
    if(file)void uploadStoreExcelFile(file);
  });
  storeLearnClearBtn.addEventListener('click',async()=>{
    if(!window.confirm('학습된 우리 매장 유입·판매 키워드 기록을 초기화할까요?'))return;
    storeLearnClearBtn.disabled=true;
    try{
      const res=await fetch('/api/store-learning/clear',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
      const data=await res.json().catch(()=>({}));
      if(res.ok&&data.summary){
        renderStoreLearnSummary(data.summary);
        showStoreLearnMessage('매장 학습 기록을 초기화했습니다.','info');
      }
    }finally{
      storeLearnClearBtn.disabled=false;
    }
  });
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
      renderBenchmarkInsights({
        style:style.length===6?style:'',
        titleInsights:data.titleInsights,
        searchAdTop:data.searchAdTop,
        notes:data.notes,
      });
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

  let currentInsights=null;
  let benchLoading=false;

  function showModFeedback(msg){
    modFeedback.textContent=msg||'';
    modFeedback.hidden=!msg;
  }

  function toggleModifierInTitle(modifier){
    const cur=nameInput.value.trim();
    if(!cur)return;
    const words=cur.split(/\s+/).filter(Boolean);
    const modNorm=modifier.replace(/\s+/g,'').toLowerCase();
    const existingIdx=words.findIndex(w=>w.replace(/\s+/g,'').toLowerCase()===modNorm);
    let nextWords;
    if(existingIdx>=0){
      nextWords=words.filter((_,i)=>i!==existingIdx);
      showModFeedback(`'${modifier}' 수식어를 상품명에서 제외했습니다.`);
    }else{
      const last=words[words.length-1]||'';
      const hasStyleTail=/^\d{6}$/.test(last);
      const insertPos=hasStyleTail?words.length-1:words.length;
      nextWords=[...words.slice(0,insertPos),modifier,...words.slice(insertPos)];
      const candidate=nextWords.join(' ');
      if(candidate.length>40){
        showModFeedback(`40자를 초과(${candidate.length}자)하여 '${modifier}'를 추가할 수 없습니다. 뒤쪽 보조 단어를 먼저 줄여 주세요.`);
        return;
      }
      showModFeedback(`'${modifier}' 수식어를 상품명에 추가했습니다 (${candidate.length}자).`);
    }
    nameInput.value=nextWords.join(' ');
    nameInput.dispatchEvent(new Event('input',{bubbles:true}));
    refreshModifierChipStates();
  }

  function refreshModifierChipStates(){
    const normTitle=nameInput.value.replace(/\s+/g,'').toLowerCase();
    for(const chip of modChips.querySelectorAll('.lotte-seo-mod-chip')){
      const mod=chip.dataset.modifier||'';
      const active=!!mod&&normTitle.includes(mod.replace(/\s+/g,'').toLowerCase());
      chip.classList.toggle('active',active);
      chip.setAttribute('aria-pressed',active?'true':'false');
    }
  }

  function renderBenchmarkInsights(insights){
    currentInsights=insights||null;
    showModFeedback('');
    const ti=insights?.titleInsights;
    const rows=ti?.benchmarkKeywords||insights?.searchAdTop||[];
    const mods=ti?.suggestedModifiers||[];
    const noteParts=[];
    if(ti?.reordered&&ti.promoted?.length)noteParts.push(`실측 어순: ${ti.promoted.join('·')} 앞단 배치`);
    if(rows.length)noteParts.push(`상위 ${rows.length}개 실측 검증`);
    benchNote.textContent=noteParts.join(' · ')||'검색광고 + 쇼핑인사이트 실측 데이터';

    modChips.innerHTML='';
    if(mods.length){
      modSection.hidden=false;
      for(const m of mods){
        const btn=document.createElement('button');
        btn.type='button';
        btn.className='lotte-seo-mod-chip tier-'+(m.tier||'main');
        btn.dataset.modifier=m.modifier;
        const vol=m.total?`월 ${Number(m.total).toLocaleString()}`:'';
        const depth=Number.isFinite(m.plAvgDepth)?`광고 ${m.plAvgDepth}/15`:'';
        const meta=[m.tierLabel,vol,depth].filter(Boolean).join(' · ');
        btn.innerHTML=`<span class="mod-word">${m.modifier}</span><span class="mod-meta">${meta}</span>`;
        btn.addEventListener('click',()=>toggleModifierInTitle(m.modifier));
        modChips.appendChild(btn);
      }
      refreshModifierChipStates();
    }else{
      modSection.hidden=true;
    }

    benchTableWrap.innerHTML='';
    if(!rows.length){
      const empty=document.createElement('p');
      empty.className='lotte-seo-bench-empty';
      empty.textContent='아직 실측 검색광고 데이터가 없습니다. 품번을 수집하거나 [🔄 최신 SEO 다시 적용]을 눌러 조회해 주세요.';
      benchTableWrap.appendChild(empty);
      return;
    }

    const table=document.createElement('table');
    table.className='lotte-seo-bench-table';
    table.innerHTML=`
      <thead>
        <tr>
          <th>키워드</th>
          <th>월간검색량</th>
          <th>광고밀도</th>
          <th>CTR</th>
          <th>기회등급</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;
    const tbody=table.querySelector('tbody');
    for(const r of rows){
      const tr=document.createElement('tr');
      const depthText=Number.isFinite(r.plAvgDepth)?`${r.plAvgDepth}/15`:(r.compIdx||'-');
      const ctrText=r.aveCtr?`${r.aveCtr}%`:'-';
      const tier=r.tier||'main';
      const tierLabel=r.tierLabel||'메인 유입';
      const oppText=Number.isFinite(r.opportunityScore)?`${tierLabel} ${r.opportunityScore}점`:tierLabel;
      const risingTag=r.shoppingRising?` 🔥x${r.shoppingMomentum||''}`:'';
      const storeTag=r.storeOrders>0?` 🏆결제${r.storeOrders}`:(r.storeClicks>=5?` 👆유입${r.storeClicks}`:'');
      tr.innerHTML=`
        <td class="kw-cell">${r.keyword||''}${storeTag}${risingTag}</td>
        <td class="num-cell">${Number(r.total||0).toLocaleString()}</td>
        <td class="num-cell">${depthText}</td>
        <td class="num-cell">${ctrText}</td>
        <td><span class="seo-tier-pill tier-${tier}">${oppText}</span></td>
      `;
      tbody.appendChild(tr);
    }
    benchTableWrap.appendChild(table);
  }

  async function ensureBenchmarkInsights(){
    if(benchLoading)return;
    const styleEl=document.getElementById('style');
    const style=(styleEl?.value||'').replace(/\D/g,'').slice(0,6);
    if(currentInsights&&currentInsights.style===style&&(currentInsights.searchAdTop?.length||currentInsights.titleInsights?.benchmarkKeywords?.length)){
      refreshModifierChipStates();
      return;
    }
    benchLoading=true;
    benchTableWrap.innerHTML='<p class="lotte-seo-bench-empty">실측 검색량 · 광고밀도 데이터를 불러오는 중…</p>';
    try{
      const r1=await fetch('/api/lotte-seo-insights').catch(()=>null);
      if(r1?.ok){
        const d1=await r1.json().catch(()=>({}));
        if(d1?.insights&&(d1.insights.searchAdTop?.length||d1.insights.titleInsights?.benchmarkKeywords?.length)){
          renderBenchmarkInsights(d1.insights);
          return;
        }
      }
      const r2=await fetch('/api/lotte-seo-optimize',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({style:style.length===6?style:undefined,apply:false}),
      }).catch(()=>null);
      if(r2?.ok){
        const d2=await r2.json().catch(()=>({}));
        renderBenchmarkInsights({
          style:style.length===6?style:'',
          titleInsights:d2.titleInsights,
          searchAdTop:d2.searchAdTop,
          notes:d2.notes,
        });
      }else{
        renderBenchmarkInsights(null);
      }
    }finally{
      benchLoading=false;
    }
  }

  benchToggleBtn.addEventListener('click',()=>{
    const willOpen=benchPanel.hidden;
    benchPanel.hidden=!willOpen;
    benchToggleBtn.setAttribute('aria-expanded',willOpen?'true':'false');
    benchToggleBtn.textContent=willOpen?'📊 실측 분석 ▴':'📊 실측 분석 ▾';
    if(willOpen)void ensureBenchmarkInsights();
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

  nameInput.addEventListener('input',()=>{scheduleAudit();refreshModifierChipStates();});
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
