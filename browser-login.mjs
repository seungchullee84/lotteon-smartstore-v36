const attempts=new WeakMap();
export const isLottePortalPage=page=>{try{const u=new URL(page.url());return u.origin==='https://together.lotteshopping.com'&&u.pathname.startsWith('/EMDV3/');}catch{return false;}};
const idSelector='[id$="div_Login_edt_LoginId_input"]',passwordSelector='[id$="div_Login_edt_LoginPassword_input"]',buttonSelector='[id$="div_Login_btn_Login"]';
const otpInputSelector='[id$="BSCFUROtpInpM_form_info_edt_athnNo_input"]';
const expiryMessage=/(?:세션\s*(?:정보\s*)?|로그인\s*시간\s*)(?:이|가)?\s*만료\s*(?:되|됐|된)/;
export const LOTTE_SESSION_EXPIRED='롯데 EDI 세션이 만료됐습니다. 전용 크롬에서 안내창을 닫고 다시 로그인해 주세요.';
export async function lotteSessionExpired(page){
 return isLottePortalPage(page)&&await page.getByText(expiryMessage).filter({visible:true}).first().isVisible().catch(()=>false);
}
export async function selectLottePage(pages,previous){
 const eligible=pages.filter(page=>!page.isClosed()&&isLottePortalPage(page));
 if(eligible.includes(previous))return previous;
 for(const page of [...eligible].reverse())if(await page.getByText('로그아웃',{exact:true}).first().isVisible().catch(()=>false))return page;
 return eligible.at(-1)||null;
}
export async function cleanupLotteOtpEnterSupport(page){
 if(!page||page.isClosed()||!isLottePortalPage(page))return false;
 return await page.evaluate(()=>{
  if(typeof window.__lotteOtpEnterCleanup==='function'){
   try{window.__lotteOtpEnterCleanup();}catch{}
  }
  window.__lotteOtpEnterCleanup=null;
  window.__lotteOtpEnterInstalled=false;
  window.__lotteOtpEnterVersion=0;
  return true;
 }).catch(()=>false);
}
export async function installLotteOtpEnterSupport(page){
 if(!page||page.isClosed()||!isLottePortalPage(page))return false;
 return await page.evaluate(()=>{
  if(window.__lotteOtpEnterVersion===3)return true;
  if(typeof window.__lotteOtpEnterCleanup==='function'){
   try{window.__lotteOtpEnterCleanup();}catch{}
  }
  const OTP_INPUT_SEL='[id$="BSCFUROtpInpM_form_info_edt_athnNo_input"]';
  const OTP_BTN_SEL='[id$="BSCFUROtpInpM_form_info_btn_confirm"]';
  const LOGIN_ID_SEL='[id$="div_Login_edt_LoginId_input"]';
  const TOP_MENU_SEL='[id$="_form_men_TopMenu_6001268"]';
  const isVisible=el=>{
   if(!el||!el.isConnected)return false;
   if(el.offsetWidth<=0||el.offsetHeight<=0)return false;
   const cs=getComputedStyle(el);
   return cs.visibility!=='hidden'&&cs.display!=='none';
  };
  const isPortalLoggedIn=()=>{
   const topMenu=document.querySelector(TOP_MENU_SEL);
   if(isVisible(topMenu))return true;
   return false;
  };
  const getNexacroParts=()=>{
   const inp=document.querySelector(OTP_INPUT_SEL);
   const btn=document.querySelector(OTP_BTN_SEL);
   const btnComp=btn&&btn._linked_element&&btn._linked_element.linkedcontrol||null;
   const edtComp=btnComp&&btnComp.parent&&btnComp.parent.edt_athnNo||null;
   return {inp,btn,btnComp,edtComp};
  };
  const readOtpValue=(inp,edtComp)=>{
   const domVal=inp?String(inp.value||''):'';
   if(domVal.trim())return domVal.trim();
   const compVal=edtComp?String(edtComp.value||edtComp.text||''):'';
   return compVal.trim();
  };
  if(!isVisible(document.querySelector(LOGIN_ID_SEL))&&!isVisible(document.querySelector(OTP_INPUT_SEL))&&isPortalLoggedIn()){
   window.__lotteOtpEnterInstalled=false;
   window.__lotteOtpEnterVersion=0;
   return false;
  }
  window.__lotteOtpEnterInstalled=true;
  window.__lotteOtpEnterVersion=3;
  let lastTriggerAt=0;
  let lastAutoFocusedEl=null;
  let checkTimer=null;
  let pollTimer=null;
  let disposed=false;
  const focusOtpInput=(force=false)=>{
   const inp=document.querySelector(OTP_INPUT_SEL);
   if(!isVisible(inp))return false;
   if(!force&&inp===lastAutoFocusedEl)return false;
   if(document.activeElement!==inp){
    try{inp.focus();}catch{}
   }
   lastAutoFocusedEl=inp;
   return true;
  };
  const submitOtp=()=>{
   const now=Date.now();
   if(now-lastTriggerAt<450)return false;
   const {inp,btn,btnComp,edtComp}=getNexacroParts();
   if(!isVisible(inp)||!isVisible(btn))return false;
   const val=readOtpValue(inp,edtComp);
   if(!val)return false;
   lastTriggerAt=now;
   try{
    if(edtComp){
     if(typeof edtComp.set_value==='function')edtComp.set_value(val);
     if(typeof edtComp.updateToDataset==='function')edtComp.updateToDataset();
    }
   }catch{}
   try{inp.dispatchEvent(new Event('input',{bubbles:true}));}catch{}
   try{inp.dispatchEvent(new Event('change',{bubbles:true}));}catch{}
   try{inp.blur();}catch{}
   setTimeout(()=>{
    const parts=getNexacroParts();
    if(!isVisible(parts.btn))return;
    try{
     if(parts.edtComp){
      const latest=readOtpValue(parts.inp,parts.edtComp)||val;
      if(typeof parts.edtComp.set_value==='function')parts.edtComp.set_value(latest);
      if(typeof parts.edtComp.updateToDataset==='function')parts.edtComp.updateToDataset();
     }
    }catch{}
    if(parts.btnComp&&typeof parts.btnComp.click==='function'){
     parts.btnComp.click();
     return;
    }
    if(parts.btnComp&&typeof parts.btnComp.on_fire_onclick==='function'){
     parts.btnComp.on_fire_onclick('none',false,false,false,-1,-1,-1,-1,-1,-1,parts.btnComp,parts.btnComp);
     return;
    }
    try{parts.btn.click();}catch{}
   },30);
   return true;
  };
  const cleanup=()=>{
   if(disposed)return;
   disposed=true;
   if(checkTimer){clearTimeout(checkTimer);checkTimer=null;}
   if(pollTimer){clearInterval(pollTimer);pollTimer=null;}
   window.removeEventListener('keydown',onKeyDown,true);
   window.removeEventListener('focus',onFocus);
   observer.disconnect();
   window.__lotteOtpEnterInstalled=false;
   window.__lotteOtpEnterVersion=0;
   window.__lotteOtpEnterCleanup=null;
  };
  const checkOtpState=()=>{
   if(disposed)return;
   checkTimer=null;
   const inp=document.querySelector(OTP_INPUT_SEL);
   if(isVisible(inp)){
    if(inp!==lastAutoFocusedEl)focusOtpInput(false);
    return;
   }
   lastAutoFocusedEl=null;
   if(!isVisible(document.querySelector(LOGIN_ID_SEL))&&isPortalLoggedIn()){
    cleanup();
   }
  };
  const scheduleCheck=()=>{
   if(disposed||checkTimer)return;
   checkTimer=setTimeout(checkOtpState,250);
  };
  const onKeyDown=e=>{
   if(e.key!=='Enter'&&e.keyCode!==13)return;
   const {inp,btn,edtComp}=getNexacroParts();
   if(!isVisible(inp)||!isVisible(btn))return;
   const val=readOtpValue(inp,edtComp);
   if(!val)return;
   const active=document.activeElement;
   const inOtpPopup=!active||active===document.body||active===inp||!!(active.id&&(active.id.includes('BSCFUROtpInpM')||active.id==='mainframe'));
   if(!inOtpPopup)return;
   e.preventDefault();
   e.stopPropagation();
   e.stopImmediatePropagation();
   submitOtp();
  };
  const onFocus=()=>{
   const {inp,edtComp}=getNexacroParts();
   if(isVisible(inp)&&!readOtpValue(inp,edtComp)){
    setTimeout(()=>focusOtpInput(true),60);
   }
  };
  window.addEventListener('keydown',onKeyDown,true);
  window.addEventListener('focus',onFocus);
  // Nexacro의 style/class 빈번한 변경으로 인한 강제 리플로우를 막기 위해 childList만 쓰로틀 감시하고 로그인 완료 시 자동 해제
  const observer=new MutationObserver(mutations=>{
   if(disposed)return;
   for(const m of mutations){
    for(const node of m.addedNodes){
     if(node&&node.nodeType===1){
      const id=String(node.id||'');
      if(id.includes('BSCFUROtpInpM')||id.includes('TopMenu_')){
       scheduleCheck();
       return;
      }
     }
    }
   }
  });
  observer.observe(document.documentElement||document.body,{childList:true,subtree:true});
  pollTimer=setInterval(checkOtpState,600);
  window.__lotteOtpEnterCleanup=cleanup;
  focusOtpInput(true);
  return true;
 }).catch(()=>false);
}
export async function tryLotteLogin(page,{store,log=()=>{},check=()=>{},timeout=12000,waitForForm=false}={}){
 if(!isLottePortalPage(page))return {status:'unrelated'};
 const id=page.locator(idSelector),password=page.locator(passwordSelector),button=page.locator(buttonSelector);
 const otpInput=page.locator(otpInputSelector).first();
 if(await lotteSessionExpired(page))return {status:'expired'};
 if(await page.getByText('로그아웃',{exact:true}).first().isVisible().catch(()=>false)&&!await id.isVisible().catch(()=>false)){
  attempts.delete(page);
  await cleanupLotteOtpEnterSupport(page);
  return {status:'session'};
 }
 await installLotteOtpEnterSupport(page);
 if(waitForForm&&!await id.isVisible().catch(()=>false)&&!await otpInput.isVisible().catch(()=>false)&&!await page.getByText('로그아웃',{exact:true}).first().isVisible().catch(()=>false)){
  await id.or(otpInput).or(page.getByText('로그아웃',{exact:true}).first()).first().waitFor({state:'visible',timeout:6000}).catch(()=>{});
 }
 if(await lotteSessionExpired(page))return {status:'expired'};
 if(await otpInput.isVisible().catch(()=>false)){
  await otpInput.focus().catch(()=>{});
  return {status:'manual',otpRequired:true};
 }
 // Only the known visible official login form is eligible. Never inspect cookies.
 if(!await id.isVisible().catch(()=>false)){
  if(await page.getByText('로그아웃',{exact:true}).first().isVisible().catch(()=>false)){
   attempts.delete(page);
   await cleanupLotteOtpEnterSupport(page);
   return {status:'session'};
  }
  return {status:'unknown'};
 }
 if(!await password.isVisible().catch(()=>false)||!await button.isVisible().catch(()=>false))return {status:'manual'};
 let credentials;try{credentials=await store.load();}catch{log('자동 로그인 설정을 읽지 못했습니다. 설정 화면에서 다시 저장하거나 직접 로그인해 주세요.');return {status:'unavailable'};}
 if(!credentials)return {status:'unconfigured'};
 if(attempts.get(page)===credentials.revision)return {status:'manual'};
 const captcha=page.locator('iframe[src*="captcha"], input[id*="captcha" i], input[name*="captcha" i]');
 for(let i=0;i<await captcha.count();i++)if(await captcha.nth(i).isVisible())return {status:'manual'};
 const entered=await id.inputValue(),enteredPassword=await password.inputValue();
 const matchingPrefill=entered===credentials.username&&enteredPassword===credentials.password;
 if(!matchingPrefill&&((entered&&entered!==credentials.username)||enteredPassword)){
  log('직접 입력 중인 로그인 정보를 유지합니다. 전용 크롬에서 로그인을 완료해 주세요.');return {status:'manual'};
 }
 attempts.set(page,credentials.revision);let dialog=false;
 const onDialog=()=>{dialog=true;};page.on('dialog',onDialog);
 try{
  if(!matchingPrefill){
   check();if(!isLottePortalPage(page))return {status:'unrelated'};
   await id.fill(credentials.username,{timeout:3000});await id.press('Tab');
   check();if(!isLottePortalPage(page))return {status:'unrelated'};
   await password.fill(credentials.password,{timeout:3000});await password.press('Tab');
  }
  check();if(!isLottePortalPage(page))return {status:'unrelated'};
  log('저장된 계정으로 롯데 자동 로그인을 한 번 시도합니다.');
  await button.click({timeout:5000,noWaitAfter:true});
  const until=Date.now()+timeout;
  while(Date.now()<until&&!dialog){
   check();if(!isLottePortalPage(page))break;
   if(await lotteSessionExpired(page))return {status:'expired'};
   if(await otpInput.isVisible().catch(()=>false)){
    await otpInput.focus().catch(()=>{});
    log('롯데 2차 인증(OTP) 창을 확인했습니다. OTP 번호 입력 후 Enter를 눌러 주세요.');
    return {status:'manual',otpRequired:true};
   }
   if(!await id.isVisible()){
    const logout=page.getByText('로그아웃',{exact:true});
    if(await logout.first().isVisible().catch(()=>false)){
     attempts.delete(page);
     await cleanupLotteOtpEnterSupport(page);
     log('롯데 로그인 상태를 확인했습니다.');
     return {status:'authenticated'};
    }
   }
   await page.waitForTimeout(200);
  }
 }catch{check();}
 finally{page.off('dialog',onDialog);credentials=null;}
 log('자동 로그인 후 확인이 필요합니다. 전용 크롬에서 계정 정보·추가 인증을 확인해 주세요. 자동으로 반복 시도하지 않습니다.');
 return {status:'manual'};
}
