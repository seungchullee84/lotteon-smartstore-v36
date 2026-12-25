import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import path from 'node:path';
import {tryLotteLogin,isLottePortalPage} from './browser-login.mjs';
import {closeLoginNotices} from './lotte-registration.mjs';
import {trySmartstoreLogin} from './smartstore-login.mjs';
import {openEnteAuthSplitLayout} from './ente-auth-split.mjs';

const ALLOWED_KEYS=new Set([
  'Enter','Backspace','Delete','Tab','Escape',
  'ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'Home','End','PageUp','PageDown','Space',' ',
]);

const ALLOWED_GOTO_ORIGINS=new Set([
  'https://together.lotteshopping.com',
  'https://sell.smartstore.naver.com',
  'https://accounts.commerce.naver.com',
  'https://nid.naver.com',
  'https://www.giordano.co.kr',
]);

function classifyTab(url){
  try{
    const parsed=new URL(url);
    if(parsed.origin==='https://together.lotteshopping.com')return 'lotte';
    if(parsed.origin==='https://sell.smartstore.naver.com'||parsed.origin==='https://accounts.commerce.naver.com'||parsed.origin==='https://nid.naver.com')return 'smartstore';
    if(parsed.origin==='https://www.giordano.co.kr')return 'giordano';
  }catch{}
  return 'other';
}

function isLoginLikeUrl(url){
  return /nidlogin|nid\.naver\.com\/oauth2\.0\/authorize|accounts\.commerce\.naver\.com\/login|together\.lotteshopping\.com\/EMDV3/i.test(String(url||''));
}

export function createRemoteBrowserController({dataRoot,getAutomations=()=>[]}={}){
  let attachedBrowser=null;
  let activeTabIndex=null;
  let compactActive=false;
  let savedWindowBounds=null;
  let idleTimer=null;

  function clearIdleTimer(){
    if(idleTimer){
      clearTimeout(idleTimer);
      idleTimer=null;
    }
  }

  function scheduleIdleRelease(delayMs=4000){
    clearIdleTimer();
    idleTimer=setTimeout(()=>{
      idleTimer=null;
      void close().catch(()=>{});
    },delayMs);
    idleTimer.unref?.();
  }

  async function resolveContext(){
    for(const bot of getAutomations()){
      if(bot?.browser?.isConnected?.()&&bot?.context){
        return bot.context;
      }
    }
    if(attachedBrowser?.isConnected?.()){
      const ctx=attachedBrowser.contexts()[0];
      if(ctx)return ctx;
    }
    const profile=path.join(dataRoot,'browser-profile-chrome-v2');
    let portText;
    try{
      portText=await readFile(path.join(profile,'DevToolsActivePort'),'utf8');
    }catch{
      return null;
    }
    const port=Number(portText.split(/\r?\n/)[0]);
    if(!Number.isInteger(port)||port<1024||port>65535)return null;
    try{
      attachedBrowser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:2000});
      return attachedBrowser.contexts()[0]||null;
    }catch{
      attachedBrowser=null;
      return null;
    }
  }

  async function getPages({keepIdle=true}={}){
    const context=await resolveContext();
    if(!context)return {connected:false,pages:[]};
    if(keepIdle&&attachedBrowser?.isConnected?.())scheduleIdleRelease(4000);
    const pages=context.pages().filter(p=>!p.isClosed());
    return {connected:true,pages};
  }

  function pickPage(pages,requestedIndex,preferredChannel){
    if(!pages.length)return {page:null,index:-1};
    if(Number.isInteger(requestedIndex)&&requestedIndex>=0&&requestedIndex<pages.length){
      activeTabIndex=requestedIndex;
      return {page:pages[requestedIndex],index:requestedIndex};
    }
    if(Number.isInteger(activeTabIndex)&&activeTabIndex>=0&&activeTabIndex<pages.length){
      return {page:pages[activeTabIndex],index:activeTabIndex};
    }
    if(preferredChannel){
      for(let i=pages.length-1;i>=0;i--){
        if(classifyTab(pages[i].url())===preferredChannel){
          activeTabIndex=i;
          return {page:pages[i],index:i};
        }
      }
    }
    activeTabIndex=pages.length-1;
    return {page:pages[activeTabIndex],index:activeTabIndex};
  }

  async function getStatus({preferredChannel}={}){
    const {connected,pages}=await getPages();
    if(!connected){
      return {
        connected:false,
        activeIndex:-1,
        tabs:[],
        message:'전용 크롬이 아직 열려 있지 않습니다. 아래 버튼으로 롯데ON 또는 스마트스토어 창을 열어 주세요.',
      };
    }
    const tabs=[];
    for(let i=0;i<pages.length;i++){
      const p=pages[i];
      const url=p.url();
      const title=await p.title().catch(()=>'');
      tabs.push({
        index:i,
        title:title||url||'새 탭',
        url,
        channel:classifyTab(url),
        loginLike:isLoginLikeUrl(url),
      });
    }
    const picked=pickPage(pages,null,preferredChannel);
    return {
      connected:true,
      activeIndex:picked.index,
      tabs,
      message:tabs.length?`전용 크롬 연결됨 · 탭 ${tabs.length}개`:'열린 탭이 없습니다.',
    };
  }

  async function inspectFocusedInput(page){
    try{
      return await page.evaluate(()=>{
        let doc=document;
        let el=doc.activeElement;
        while(el&&el.tagName==='IFRAME'){
          try{
            const nextDoc=el.contentDocument;
            if(!nextDoc||!nextDoc.activeElement)break;
            doc=nextDoc;
            el=nextDoc.activeElement;
          }catch{
            break;
          }
        }
        if(!el)return {isInput:false};
        const tag=String(el.tagName||'').toUpperCase();
        const type=String(el.getAttribute?.('type')||'text').toLowerCase();
        const isEditable=!!el.isContentEditable;
        const nonTextTypes=new Set(['button','submit','reset','checkbox','radio','file','image','hidden','range','color']);
        const isTextField=(tag==='INPUT'&&!nonTextTypes.has(type))||tag==='TEXTAREA'||isEditable;
        if(!isTextField)return {isInput:false};
        const isPassword=tag==='INPUT'&&type==='password';
        const nameHint=String(el.getAttribute?.('name')||el.getAttribute?.('id')||'').toLowerCase();
        const rawValue=isPassword?'':(isEditable?String(el.innerText||''):String(el.value||''));
        const placeholder=String(el.getAttribute?.('placeholder')||el.getAttribute?.('aria-label')||'').trim().slice(0,40);
        const isUsername=!isPassword&&(type==='email'||/id|user|login|email|account/.test(nameHint)||/아이디|이메일|계정/.test(placeholder));
        return {
          isInput:true,
          isPassword,
          isUsername,
          tag:tag.toLowerCase(),
          type,
          value:rawValue.slice(0,300),
          placeholder,
        };
      });
    }catch{
      return {isInput:false};
    }
  }

  function focusWindowsChromeForeground(){
    if(process.platform!=='win32')return Promise.resolve();
    const psScript=[
      "$ErrorActionPreference='SilentlyContinue'",
      "$main = Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Where-Object { $_.CommandLine -like '*browser-profile-chrome-v2*' -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1",
      "if (-not $main) { exit 0 }",
      "$gp = Get-Process -Id $main.ProcessId",
      "if (-not $gp -or $gp.MainWindowHandle -eq 0) { exit 0 }",
      "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class AgyWinTop { [DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport(\"user32.dll\")] public static extern bool IsIconic(IntPtr h); [DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport(\"user32.dll\")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f); }'",
      "$h = [IntPtr]$gp.MainWindowHandle",
      "if ([AgyWinTop]::IsIconic($h)) { [AgyWinTop]::ShowWindow($h, 9) | Out-Null }",
      "[AgyWinTop]::ShowWindow($h, 3) | Out-Null",
      "[AgyWinTop]::SetWindowPos($h, [IntPtr](-1), 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null",
      "[AgyWinTop]::SetWindowPos($h, [IntPtr](-2), 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null",
      "[AgyWinTop]::SetForegroundWindow($h) | Out-Null",
    ].join('; ');
    return new Promise(resolve=>{
      execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',psScript],{windowsHide:true,timeout:4000},()=>resolve());
    });
  }

  async function raiseWindow(page,{preferredChannel}={}){
    if(preferredChannel!=='smartstore'){
      const split=await openEnteAuthSplitLayout({appRoot:path.dirname(dataRoot)}).catch(()=>({opened:false}));
      if(split?.opened)return;
    }
    try{
      const cdp=await page.context().newCDPSession(page);
      try{
        const {windowId,bounds}=await cdp.send('Browser.getWindowForTarget');
        if(bounds?.windowState==='minimized'){
          await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}}).catch(()=>{});
        }
        if(bounds?.windowState!=='maximized'){
          await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'maximized'}}).catch(()=>{});
        }
      }finally{
        await cdp.detach().catch(()=>{});
      }
    }catch{}
    await page.bringToFront().catch(()=>{});
    await focusWindowsChromeForeground();
  }

  async function focusWindow({preferredChannel}={}){
    const {connected,pages}=await getPages({keepIdle:false});
    if(!connected||!pages.length)return false;
    const {page}=pickPage(pages,null,preferredChannel);
    if(!page)return false;
    try{
      await raiseWindow(page,{preferredChannel});
      return true;
    }finally{
      await close().catch(()=>{});
    }
  }

  async function capture({tabIndex,preferredChannel,quality=85}={}){
    const {connected,pages}=await getPages();
    if(!connected)throw Error('전용 크롬이 열려 있지 않습니다.');
    const idx=Number.isInteger(tabIndex)?tabIndex:null;
    const {page,index}=pickPage(pages,idx,preferredChannel);
    if(!page)throw Error('표시할 브라우저 탭이 없습니다.');
    const viewport=await page.evaluate(()=>({
      width:window.innerWidth||document.documentElement.clientWidth||1280,
      height:window.innerHeight||document.documentElement.clientHeight||800,
    })).catch(()=>({width:1280,height:800}));
    const clampedQuality=Math.max(30,Math.min(95,Number(quality)||85));
    const buffer=await page.screenshot({type:'jpeg',quality:clampedQuality,timeout:6000});
    return {
      buffer,
      width:viewport.width,
      height:viewport.height,
      tabIndex:index,
      url:page.url(),
      title:await page.title().catch(()=>''),
    };
  }

  async function performAction(payload={}){
    const {connected,pages}=await getPages();
    if(!connected)throw Error('전용 크롬이 열려 있지 않습니다. 먼저 로그인 창을 열어 주세요.');
    const requestedIndex=Number.isInteger(payload.tabIndex)?payload.tabIndex:null;
    const {page,index}=pickPage(pages,requestedIndex,payload.preferredChannel);
    if(!page)throw Error('조작할 브라우저 탭이 없습니다.');

    const action=String(payload.action||'');
    if(action==='selectTab'){
      await page.bringToFront().catch(()=>{});
      return {ok:true,tabIndex:index,url:page.url()};
    }

    await page.bringToFront().catch(()=>{});
    const viewport=await page.evaluate(()=>({
      width:window.innerWidth||document.documentElement.clientWidth||1280,
      height:window.innerHeight||document.documentElement.clientHeight||800,
    })).catch(()=>({width:1280,height:800}));

    if(action==='click'||action==='dblclick'){
      const xRatio=Number(payload.xRatio);
      const yRatio=Number(payload.yRatio);
      if(!Number.isFinite(xRatio)||!Number.isFinite(yRatio)||xRatio<0||xRatio>1||yRatio<0||yRatio>1){
        throw Error('클릭 좌표가 올바르지 않습니다.');
      }
      const x=Math.max(1,Math.min(viewport.width-1,Math.round(xRatio*viewport.width)));
      const y=Math.max(1,Math.min(viewport.height-1,Math.round(yRatio*viewport.height)));
      if(action==='dblclick')await page.mouse.dblclick(x,y);
      else await page.mouse.click(x,y);
      const focusedInput=await inspectFocusedInput(page);
      return {ok:true,tabIndex:index,x,y,focusedInput};
    }

    if(action==='type'){
      const text=String(payload.text??'');
      if(text.length>500)throw Error('한 번에 입력할 수 있는 글자 수를 초과했습니다.');
      if(payload.clearFirst){
        await page.keyboard.press('Control+A').catch(()=>{});
        await page.keyboard.press('Backspace').catch(()=>{});
      }
      if(text)await page.keyboard.insertText(text);
      if(payload.enter)await page.keyboard.press('Enter');
      return {ok:true,tabIndex:index,typedLength:text.length,cleared:!!payload.clearFirst};
    }

    if(action==='key'){
      const key=String(payload.key||'');
      if(!ALLOWED_KEYS.has(key))throw Error('지원하지 않는 키 입력입니다.');
      await page.keyboard.press(key);
      return {ok:true,tabIndex:index,key};
    }

    if(action==='scroll'){
      const deltaY=Math.max(-2000,Math.min(2000,Number(payload.deltaY)||320));
      await page.mouse.wheel(0,deltaY);
      return {ok:true,tabIndex:index,deltaY};
    }

    if(action==='reload'){
      await page.reload({waitUntil:'domcontentloaded',timeout:12000}).catch(()=>{});
      return {ok:true,tabIndex:index,url:page.url()};
    }

    if(action==='back'){
      await page.goBack({waitUntil:'domcontentloaded',timeout:8000}).catch(()=>{});
      return {ok:true,tabIndex:index,url:page.url()};
    }

    if(action==='goto'){
      const target=new URL(String(payload.url||''));
      if(!ALLOWED_GOTO_ORIGINS.has(target.origin))throw Error('허용된 판매처/공식몰 주소로만 이동할 수 있습니다.');
      await page.goto(target.href,{waitUntil:'domcontentloaded',timeout:15000});
      return {ok:true,tabIndex:index,url:page.url()};
    }

    throw Error('알 수 없는 원격 브라우저 명령입니다.');
  }

  async function autoLogin({tabIndex,preferredChannel,stores={}}={}){
    const {connected,pages}=await getPages();
    if(!connected)throw Error('전용 크롬이 열려 있지 않습니다. 먼저 롯데 또는 스스 버튼을 눌러 주세요.');
    const requestedIndex=Number.isInteger(tabIndex)?tabIndex:null;
    const {page,index}=pickPage(pages,requestedIndex,preferredChannel);
    if(!page)throw Error('로그인할 브라우저 탭이 없습니다.');
    await page.bringToFront().catch(()=>{});

    const detected=classifyTab(page.url());
    const channel=['lotte','smartstore'].includes(detected)?detected:(preferredChannel==='smartstore'?'smartstore':'lotte');
    const store=stores[channel];
    if(!store)throw Error('자동 로그인 저장소를 찾을 수 없습니다.');

    const st=await store.status();
    if(!st.configured||!st.enabled){
      return {
        ok:false,
        needsConfig:true,
        channel,
        tabIndex:index,
        message:(channel==='smartstore'?'스마트스토어':'롯데ON')+' 저장된 비밀번호가 없습니다. 지금 암호화 저장해 주세요.',
      };
    }

    if(channel==='lotte'){
      if(!isLottePortalPage(page)){
        return {ok:false,channel,tabIndex:index,status:'unrelated',message:'현재 탭이 롯데ON 로그인 화면이 아닙니다.'};
      }
      const res=await tryLotteLogin(page,{store,waitForForm:true});
      if(res.status==='authenticated'||res.status==='session'){
        await closeLoginNotices(page,()=>{},{waitInitialMs:res.status==='authenticated'?2500:350}).catch(()=>{});
        return {ok:true,channel,tabIndex:index,status:res.status,message:'롯데ON 자동 로그인 완료'};
      }
      if(res.status==='manual'){
        // 사용자가 원격 화면에서 직접 재시도를 눌렀을 때, CAPTCHA가 없고 로그인 폼이 그대로면 1회 안전 입력 지원
        const idLoc=page.locator('[id$="div_Login_edt_LoginId_input"]');
        const pwLoc=page.locator('[id$="div_Login_edt_LoginPassword_input"]');
        const btnLoc=page.locator('[id$="div_Login_btn_Login"]');
        const captcha=page.locator('iframe[src*="captcha"], input[id*="captcha" i], input[name*="captcha" i]');
        let hasCaptcha=false;
        for(let i=0;i<await captcha.count();i++){if(await captcha.nth(i).isVisible().catch(()=>false))hasCaptcha=true;}
        if(!hasCaptcha&&await idLoc.isVisible().catch(()=>false)&&await pwLoc.isVisible().catch(()=>false)&&await btnLoc.isVisible().catch(()=>false)){
          const creds=await store.load();
          if(creds){
            await idLoc.fill(creds.username,{timeout:3000});
            await pwLoc.fill(creds.password,{timeout:3000});
            await btnLoc.click({timeout:5000,noWaitAfter:true});
            await page.waitForTimeout(900);
            await closeLoginNotices(page,()=>{},{waitInitialMs:2500}).catch(()=>{});
            return {ok:true,channel,tabIndex:index,status:'submitted',message:'저장된 계정으로 롯데ON 로그인을 요청했습니다.'};
          }
        }
        return {ok:false,channel,tabIndex:index,status:'manual',message:'보안문자·추가 인증 또는 알림창을 화면에서 직접 확인해 주세요.'};
      }
      if(res.status==='expired'){
        return {ok:false,channel,tabIndex:index,status:'expired',message:'세션 만료 안내창을 화면에서 먼저 닫아 주세요.'};
      }
      return {ok:false,channel,tabIndex:index,status:res.status,message:'로그인 입력칸을 찾지 못했습니다. 로그인 화면에서 눌러 주세요.'};
    }

    const res=await trySmartstoreLogin(page,{context:page.context(),store,forceRetry:true});
    if(res.status==='authenticated'||res.status==='session'){
      return {ok:true,channel,tabIndex:index,status:res.status,message:'스마트스토어 자동 로그인 완료'};
    }
    if(res.status==='manual'){
      return {ok:false,channel,tabIndex:index,status:'manual',message:'보안문자·2차 인증을 화면에서 직접 완료해 주세요.'};
    }
    return {ok:false,channel,tabIndex:index,status:res.status,message:'스마트스토어 로그인 화면에서 다시 눌러 주세요.'};
  }

  async function setViewportPreset({mode='compact',tabIndex,preferredChannel}={}){
    const {connected,pages}=await getPages();
    if(!connected||!pages.length){
      compactActive=false;
      return {ok:false,compact:false,message:'전용 크롬이 열려 있지 않습니다.'};
    }
    const requestedIndex=Number.isInteger(tabIndex)?tabIndex:null;
    const {page}=pickPage(pages,requestedIndex,preferredChannel);
    if(!page)return {ok:false,compact:false,message:'조작할 브라우저 탭이 없습니다.'};

    const cdp=await page.context().newCDPSession(page);
    try{
      const {windowId,bounds}=await cdp.send('Browser.getWindowForTarget');
      if(mode==='compact'){
        if(!compactActive&&bounds){
          savedWindowBounds={...bounds};
        }
        await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});
        await new Promise(r=>setTimeout(r,60));
        await cdp.send('Browser.setWindowBounds',{windowId,bounds:{left:40,top:40,width:1280,height:860,windowState:'normal'}});
        compactActive=true;
        return {ok:true,compact:true,width:1280,height:860,message:'1280 고가독성 모드로 전환했습니다.'};
      }
      const restoreState=savedWindowBounds?.windowState==='normal'?'normal':'maximized';
      if(restoreState==='normal'&&savedWindowBounds?.width&&savedWindowBounds?.height){
        await cdp.send('Browser.setWindowBounds',{windowId,bounds:{
          left:savedWindowBounds.left??0,
          top:savedWindowBounds.top??0,
          width:savedWindowBounds.width,
          height:savedWindowBounds.height,
          windowState:'normal',
        }});
      }else{
        await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'maximized'}});
      }
      compactActive=false;
      savedWindowBounds=null;
      return {ok:true,compact:false,message:'PC 최대화 화면으로 복구했습니다.'};
    }finally{
      await cdp.detach().catch(()=>{});
      if(mode!=='compact')await close().catch(()=>{});
    }
  }

  async function close(){
    clearIdleTimer();
    if(attachedBrowser){
      const b=attachedBrowser;
      attachedBrowser=null;
      await b.close().catch(()=>{});
    }
  }

  return {getStatus,capture,performAction,autoLogin,focusWindow,setViewportPreset,close};
}
