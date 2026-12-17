(() => {
  const anchor=document.getElementById('githubSyncStatus');
  if(!anchor)return;
  const button=document.createElement('button');
  button.type='button';
  button.id='gdriveDeployToggle';
  button.textContent='Google Drive 자동배포';
  const nowButton=document.createElement('button');
  nowButton.type='button';
  nowButton.id='gdriveDeployNow';
  nowButton.className='secondary';
  nowButton.textContent='지금 배포';
  nowButton.style.marginLeft='6px';
  const status=document.createElement('span');
  status.id='gdriveDeployStatus';
  status.style.marginLeft='8px';
  status.setAttribute('role','status');
  const statusToggle=document.createElement('button');
  statusToggle.type='button';
  statusToggle.id='systemStatusToggle';
  statusToggle.className='secondary';
  statusToggle.setAttribute('aria-expanded','false');
  statusToggle.textContent='⚙️ 상태 ▾';
  statusToggle.title='Google Drive 배포 · 신상품 자동 조사 상세 상태 펼치기/접기';
  statusToggle.onclick=()=>{
    const open=document.body.classList.toggle('system-status-open');
    statusToggle.setAttribute('aria-expanded',String(open));
    statusToggle.textContent=open?'⚙️ 상태 ▴':'⚙️ 상태 ▾';
    if(open){void refreshAll();}
    scheduleStatusPoll();
  };
  const sharedNowButton=document.createElement('button');
  sharedNowButton.type='button';
  sharedNowButton.id='sharedStateSyncNow';
  sharedNowButton.className='secondary';
  sharedNowButton.textContent='☁️ 작업상태 동기화';
  sharedNowButton.style.marginLeft='6px';
  const sharedStatus=document.createElement('span');
  sharedStatus.id='sharedStateSyncStatus';
  sharedStatus.style.marginLeft='8px';
  sharedStatus.setAttribute('role','status');
  const cleanupButton=document.createElement('button');
  cleanupButton.type='button';
  cleanupButton.id='dataCleanupNow';
  cleanupButton.className='secondary';
  cleanupButton.textContent='🧹 임시파일 정리';
  cleanupButton.style.marginLeft='6px';
  cleanupButton.title='오래된 임시 배포본·중복 스냅샷만 안전하게 정리합니다. (작업 데이터·상세·설정은 보존)';
  const cleanupStatus=document.createElement('span');
  cleanupStatus.id='dataCleanupStatus';
  cleanupStatus.style.marginLeft='8px';
  cleanupStatus.setAttribute('role','status');
  anchor.after(button,nowButton,statusToggle,status,sharedNowButton,sharedStatus,cleanupButton,cleanupStatus);
  let current;
  async function refreshShared(){
    try{
      const response=await fetch('/api/shared-state-sync');
      if(!response.ok)return;
      const info=await response.json();
      const timeLabel=info.lastSyncAt?` (${new Date(info.lastSyncAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})})`:'';
      sharedStatus.textContent=`${info.message||'작업상태 동기화 대기'}${timeLabel}`;
      sharedNowButton.title=info.sharedDir?`공유 경로: ${info.sharedDir}`:'Google Drive 연결 시 작업상태(사진분류·대표선택·배경합성·수정내역)를 자동 공유합니다.';
    }catch{sharedStatus.textContent='작업상태 동기화 대기';}
  }
  sharedNowButton.onclick=async()=>{
    sharedNowButton.disabled=true;
    sharedStatus.textContent='작업상태 동기화 중…';
    try{
      const response=await fetch('/api/shared-state-sync',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
      if(!response.ok)throw Error('작업상태 동기화에 실패했습니다.');
      await refreshShared();
    }catch(error){sharedStatus.textContent=error.message;}
    finally{sharedNowButton.disabled=false;}
  };
  async function refreshCleanup(){
    try{
      const response=await fetch('/api/data-cleanup');
      if(!response.ok)return;
      const info=await response.json();
      const timeLabel=info.lastRunAt?` (${new Date(info.lastRunAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})})`:'';
      cleanupStatus.textContent=`${info.message||'임시파일 자동 정리 대기'}${timeLabel}`;
    }catch{cleanupStatus.textContent='임시파일 자동 정리 대기';}
  }
  cleanupButton.onclick=async()=>{
    cleanupButton.disabled=true;
    cleanupStatus.textContent='임시파일 정리 중…';
    try{
      const response=await fetch('/api/data-cleanup',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
      if(!response.ok)throw Error('임시파일 정리에 실패했습니다.');
      await refreshCleanup();
    }catch(error){cleanupStatus.textContent=error.message;}
    finally{cleanupButton.disabled=false;}
  };
  async function refresh(){
    try{
      const response=await fetch('/api/gdrive-deploy');
      if(!response.ok)return;
      current=await response.json();
      const hide=!!current.portable;
      button.hidden=hide;nowButton.hidden=hide;status.hidden=hide;
      const lastVer=current.lastSuccess?.version?` (v${current.lastSuccess.version})`:'';
      status.textContent=`${current.message}${lastVer}`;
      button.textContent=current.enabled?'Google Drive 자동배포 켜짐':'Google Drive 자동배포 꺼짐';
      const dirHint=current.driveDir||'G:\\내 드라이브\\지오다노_상품등록기';
      button.title=`GitHub 반영 후 테스트하고 ${dirHint}\\최신업데이트.zip을 자동 교체합니다.`;
      nowButton.title=`${dirHint}\\최신업데이트.zip을 즉시 생성·반영합니다.`;
    }catch{status.textContent='Google Drive 배포 상태 연결 대기';}
  }
  button.onclick=async()=>{
    if(!current)return;
    button.disabled=true;
    try{
      const response=await fetch('/api/gdrive-deploy',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({enabled:!current.enabled})});
      if(!response.ok){const result=await response.json();throw Error(result.error||'설정을 저장하지 못했습니다.');}
      await refresh();
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;}
  };
  nowButton.onclick=async()=>{
    nowButton.disabled=true;
    status.textContent='Google Drive 수동 배포 중…';
    try{
      const response=await fetch('/api/gdrive-deploy',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'runNow'})});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Google Drive 배포에 실패했습니다.');
      await refresh();
    }catch(error){status.textContent=error.message;}
    finally{nowButton.disabled=false;}
  };
  let statusPollTimer=null;
  async function refreshAll(){
    if(document.hidden)return;
    await Promise.all([refresh(),refreshShared(),refreshCleanup()]);
  }
  function scheduleStatusPoll(){
    if(statusPollTimer){clearTimeout(statusPollTimer);statusPollTimer=null;}
    if(document.hidden)return;
    const isOpen=document.body.classList.contains('system-status-open');
    statusPollTimer=setTimeout(async()=>{
      await refreshAll();
      scheduleStatusPoll();
    },isOpen?15000:60000);
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      if(statusPollTimer){clearTimeout(statusPollTimer);statusPollTimer=null;}
    }else{
      void refreshAll().then(scheduleStatusPoll);
    }
  });
  void refreshAll().then(scheduleStatusPoll);
})();
