import {chromium} from 'playwright';
import {mkdir,readFile,access} from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {prepareRegistrarChromeAppearance} from './browser-appearance.mjs';

let cachedGuiChromePath;
export async function findGuiChromeExecutable(){
  if(cachedGuiChromePath!==undefined)return cachedGuiChromePath;
  if(process.platform!=='win32'){cachedGuiChromePath=null;return null;}
  const candidates=[
    ...[process.env.PROGRAMFILES,process.env['PROGRAMFILES(X86)'],process.env.LOCALAPPDATA]
      .filter(Boolean)
      .map(base=>path.join(base,'Google','Chrome','Application','chrome.exe')),
    chromium.executablePath(),
  ].filter(Boolean);
  for(const file of candidates){
    if(/chrome-headless-shell\.exe$/i.test(file))continue;
    try{await access(file);cachedGuiChromePath=file;return file;}catch{}
  }
  cachedGuiChromePath=null;
  return null;
}

/**
 * Windows에서 Playwright 기본 chrome-headless-shell.exe(콘솔 CUI 앱)가 검은 도스창을 띄우는 문제를 막기 위해
 * GUI 서브시스템의 정식 chrome.exe(--headless=new)를 우선 사용합니다.
 */
export async function launchHeadlessChromium(options={}){
  const opts={headless:true,...options};
  if(process.platform==='win32'&&!opts.executablePath&&!opts.channel){
    const guiExe=await findGuiChromeExecutable();
    if(guiExe){
      try{return await chromium.launch({...opts,executablePath:guiExe});}catch{}
    }
  }
  return await chromium.launch(opts);
}

// 연속 품번 수집 시 헤드리스 크롬 프로세스 기동 비용(2~3초)을 제거하는 유휴 재사용 풀 (3분 유휴 시 자동 종료)
let sharedHeadless=null;
let sharedHeadlessLaunching=null;
let sharedHeadlessUsers=0;
let sharedHeadlessIdleTimer=null;
const SHARED_HEADLESS_IDLE_MS=180000;
let sharedHeadlessPoolEnabled=false;

export function enableSharedHeadlessPool(enabled=true){
  sharedHeadlessPoolEnabled=!!enabled;
}

function clearSharedHeadlessTimer(){
  if(sharedHeadlessIdleTimer){clearTimeout(sharedHeadlessIdleTimer);sharedHeadlessIdleTimer=null;}
}

function scheduleSharedHeadlessShutdown(){
  clearSharedHeadlessTimer();
  if(sharedHeadlessUsers>0||!sharedHeadless)return;
  sharedHeadlessIdleTimer=setTimeout(()=>{
    if(sharedHeadlessUsers>0)return;
    const b=sharedHeadless;sharedHeadless=null;sharedHeadlessIdleTimer=null;
    if(b)void b.close().catch(()=>{});
  },SHARED_HEADLESS_IDLE_MS);
  sharedHeadlessIdleTimer.unref?.();
}

export async function acquireSharedHeadlessBrowser(options={}){
  clearSharedHeadlessTimer();
  if(sharedHeadless?.isConnected()){
    sharedHeadlessUsers++;
    return sharedHeadless;
  }
  if(!sharedHeadlessLaunching){
    sharedHeadlessLaunching=launchHeadlessChromium(options).then(b=>{
      sharedHeadless=b;
      b.on('disconnected',()=>{if(sharedHeadless===b)sharedHeadless=null;});
      return b;
    }).finally(()=>{sharedHeadlessLaunching=null;});
  }
  const browser=await sharedHeadlessLaunching;
  sharedHeadlessUsers++;
  return browser;
}

export function releaseSharedHeadlessBrowser(browser){
  sharedHeadlessUsers=Math.max(0,sharedHeadlessUsers-1);
  if(browser&&!browser.isConnected()&&sharedHeadless===browser){
    sharedHeadless=null;
  }
  if(!sharedHeadlessPoolEnabled&&sharedHeadlessUsers===0){
    void closeSharedHeadlessBrowser();
    return;
  }
  scheduleSharedHeadlessShutdown();
}

export async function closeSharedHeadlessBrowser(){
  clearSharedHeadlessTimer();
  sharedHeadlessUsers=0;
  const b=sharedHeadless;
  sharedHeadless=null;
  if(b)await b.close().catch(()=>{});
}

export class BrowserAutomation {
  constructor(root,log){this.root=root;this.log=log;this.stopped=false;this.pending=null;}
  async stop(){
    this.stopped=true;this.pending?.reject(Error('사용자가 중단했습니다.'));this.pending=null;
    // Disconnect this automation client to cancel Playwright's in-flight waits.
    // The separately launched Chrome window and entered form stay open.
    await this.releaseConnection();
  }
  // 작업 완료 후 Playwright CDP 제어 연결만 해제 (크롬 창과 입력 내용은 100% 유지, 일반 크롬처럼 클릭·이동·확인창 정상 동작)
  async releaseConnection(){
    const connection=this.browser;this.browser=null;this.context=null;this.page=null;
    if(connection)await connection.close().catch(()=>{});
  }
  check(){if(this.stopped) throw Error('사용자가 중단했습니다.');}
  async connectChrome(initialURL,{restoreLastSession=true}={}){
    // A loopback CDP connection survives app restarts; ordinary Chrome profiles are untouched.
    const profile=path.join(this.root,'browser-profile-chrome-v2');
    await mkdir(profile,{recursive:true});
    const connect=async()=>{
      const port=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
      if(!Number.isInteger(port)||port<1024||port>65535)throw Error('크롬 연결 포트 확인 실패');
      this.browser=await chromium.connectOverCDP('http://127.0.0.1:'+port,{timeout:2000});
      this.context=this.browser.contexts()[0];
    };
    if(!this.browser?.isConnected()){
      try{await connect();}catch{
        const candidates=[process.env.PROGRAMFILES,process.env['PROGRAMFILES(X86)'],process.env.LOCALAPPDATA].filter(Boolean).map(base=>path.join(base,'Google','Chrome','Application','chrome.exe'));
        let exe=chromium.executablePath();
        for(const file of candidates){try{await access(file);exe=file;break;}catch{}}
        // Reuse live Chrome as-is; apply its identifying theme only on a new launch.
        await prepareRegistrarChromeAppearance(profile);
        // Cookies come from the profile. Restoring old tabs is a separate choice.
        const args=['--user-data-dir='+profile,'--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--no-first-run','--no-default-browser-check','--start-maximized'];
        if(restoreLastSession)args.push('--restore-last-session');
        args.push(initialURL);
        const child=spawn(exe,args,{detached:true,stdio:'ignore',windowsHide:false});
        let launchError;child.on('error',e=>{launchError=e;});child.unref();
        let connected=false;
        for(let n=0;n<30;n++){if(launchError)throw Error('크롬을 실행하지 못했습니다: '+launchError.message);try{await connect();connected=true;break;}catch{await new Promise(r=>setTimeout(r,400));}}
        if(!connected)throw Error('전용 크롬 연결에 실패했습니다. 크롬 설치와 창 실행 상태를 확인해 주세요.');
      }
    }
  }
}
