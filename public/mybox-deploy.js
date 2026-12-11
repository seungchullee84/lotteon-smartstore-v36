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
  };
  anchor.after(button,nowButton,statusToggle,status);
  let current;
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
  void refresh();setInterval(refresh,15000);
})();
