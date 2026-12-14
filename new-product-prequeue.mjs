// 자동화 A: 25분 공식몰 신상품 자동 감시 ↔ 백그라운드 사전 수집 · 1~9월 SS/4계절 SEO 자동 준비 대기열
// PC 메인 작업(상품등록·사진 준비·CPU/메모리)을 최우선으로 양보하며, 여유 시 1건씩 안전하게 사전 준비합니다.
import {readFile,mkdir,rm,access} from 'node:fs/promises';
import path from 'node:path';
import {atomicWrite} from './atomic-file.mjs';
import {resourcePause,systemSampler} from './new-product-research.mjs';

export const PREQUEUE_FILENAME='new-product-prequeue.json';
const MAX_ITEMS=30;
const COOLDOWN_MS=20000;
const RETRY_DELAY_MS=10*60*1000;
const MAX_ATTEMPTS=2;
const JUNIOR_RE=/JUNIOR|KIDS|주니어|키즈|아동/i;

async function readJsonSafe(file,fallback){
  try{
    return JSON.parse(await readFile(file,'utf8'));
  }catch(e){
    if(e.code==='ENOENT')return fallback;
    return fallback;
  }
}

export function extractNewAdultEvents(website,enabledAtIso){
  const since=Date.parse(enabledAtIso||0);
  const found=[];
  const seen=new Set();
  for(const batch of website?.batches||[]){
    for(const ev of batch?.events||[]){
      if(ev?.type!=='new')continue;
      const checkedMs=Date.parse(ev.firstCheckedAt||'');
      if(!Number.isFinite(checkedMs)||(Number.isFinite(since)&&checkedMs<since))continue;
      const style=String(ev.style||'').replace(/\D/g,'').slice(0,6);
      if(style.length!==6||seen.has(style))continue;
      if(JUNIOR_RE.test(ev.name||''))continue;
      let sourceUrl='';
      try{
        const u=new URL(ev.sourceUrl);
        if(u.origin==='https://www.giordano.co.kr'&&u.pathname==='/shop/detail.php')sourceUrl=u.href;
      }catch{}
      seen.add(style);
      found.push({
        style,
        rawName:String(ev.name||'').trim(),
        sourceUrl,
        discoveredAt:ev.firstCheckedAt,
      });
    }
  }
  return found;
}

export function createNewProductPrequeue({
  dataRoot,
  collectProduct,
  optimizeLotte,
  optimizeSmartstore,
  isBusy=()=>false,
  sample=systemSampler(),
  clock=()=>Date.now(),
  interval=30000,
  cooldownMs=COOLDOWN_MS,
}={}){
  const dbFile=path.join(dataRoot,PREQUEUE_FILENAME);
  const folderRoot=path.join(dataRoot,'prequeue');
  const state={
    enabled:true,
    status:'idle',
    message:'신상품 사전 준비 대기 중',
    queued:0,
    runningStyle:'',
    readyCount:0,
    failedCount:0,
    items:[],
    updatedAt:'',
  };

  let db={
    schema:'new-product-prequeue/1',
    enabled:true,
    enabledAt:new Date(clock()).toISOString(),
    nextWorkAt:'',
    items:[],
  };
  let loaded=false;
  let running=false;
  let stopped=false;
  let activeAbort=null;
  let timer=null;

  function syncState(){
    state.enabled=db.enabled!==false;
    state.queued=db.items.filter(x=>x.status==='queued'||x.status==='running').length;
    state.readyCount=db.items.filter(x=>x.status==='ready').length;
    state.failedCount=db.items.filter(x=>x.status==='failed').length;
    const runningItem=db.items.find(x=>x.status==='running');
    state.runningStyle=runningItem?.style||'';
    state.updatedAt=new Date(clock()).toISOString();
    state.items=db.items
      .filter(x=>x.status!=='dismissed')
      .map(x=>({
        style:x.style,
        rawName:x.rawName||'',
        sourceUrl:x.sourceUrl||'',
        status:x.status,
        discoveredAt:x.discoveredAt||'',
        finishedAt:x.finishedAt||'',
        loadedAt:x.loadedAt||'',
        gender:x.gender||'',
        consumerPrice:x.consumerPrice||0,
        lotteTitle:x.lotteTitle||'',
        lotteKeywords:x.lotteKeywords||'',
        lotteScore:x.lotteScore||0,
        smartstoreTitle:x.smartstoreTitle||'',
        smartstoreProposalCount:x.smartstoreProposalCount||0,
        lastError:x.lastError||'',
      }));
    if(!state.enabled){
      state.status='paused';
      state.message=`신상품 사전 준비 일시정지 · 준비 완료 ${state.readyCount}건`;
    }else if(runningItem){
      state.status='running';
      state.message=`신상품 사전 수집·SEO 준비 중 · ${runningItem.style}`;
    }else if(state.queued>0){
      state.status='waiting';
      state.message=`신상품 사전 준비 대기 ${state.queued}건 · 완료 ${state.readyCount}건`;
    }else{
      state.status='idle';
      state.message=state.readyCount>0
        ?`신상품 사전 준비 완료 ${state.readyCount}건 · 바로 검토·등록 가능`
        :'25분 신상품 감시 연동 중 · 새 신상품 발견 시 자동 사전 준비';
    }
  }

  async function persist(){
    // 최근 MAX_ITEMS개만 유지 (오래된 dismissed/loaded/failed 정리)
    if(db.items.length>MAX_ITEMS){
      const keep=db.items.slice(0,MAX_ITEMS);
      const removed=db.items.slice(MAX_ITEMS);
      db.items=keep;
      for(const r of removed){
        if(r.folder&&r.folder.startsWith(folderRoot)){
          await rm(r.folder,{recursive:true,force:true}).catch(()=>{});
        }
      }
    }
    await mkdir(dataRoot,{recursive:true});
    await atomicWrite(dbFile,JSON.stringify(db,null,2));
    syncState();
  }

  async function ensureLoaded(){
    if(loaded)return;
    loaded=true;
    const saved=await readJsonSafe(dbFile,null);
    if(saved&&Array.isArray(saved.items)){
      db={
        schema:'new-product-prequeue/1',
        enabled:saved.enabled!==false,
        enabledAt:saved.enabledAt||new Date(clock()).toISOString(),
        nextWorkAt:saved.nextWorkAt||'',
        items:saved.items,
      };
      // 비정상 종료로 running 상태로 남은 항목 복구
      for(const item of db.items){
        if(item.status==='running')item.status='queued';
      }
    }else{
      db.enabledAt=new Date(clock()).toISOString();
    }
    syncState();
  }

  async function enqueueOne({style,rawName='',sourceUrl='',discoveredAt=''}={}){
    await ensureLoaded();
    const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
    if(cleanStyle.length!==6)throw Error('6자리 품번을 입력해 주세요.');
    if(JUNIOR_RE.test(rawName))return {added:false,reason:'junior'};
    const existing=db.items.find(x=>x.style===cleanStyle);
    if(existing){
      if(existing.status==='dismissed'||existing.status==='failed'){
        existing.status='queued';
        existing.attempts=0;
        existing.lastError='';
        existing.retryAt='';
        await persist();
        void tick();
        return {added:true,requeued:true,style:cleanStyle};
      }
      return {added:false,reason:'exists',status:existing.status,style:cleanStyle};
    }
    db.items.unshift({
      style:cleanStyle,
      rawName:String(rawName||'').trim(),
      sourceUrl:String(sourceUrl||'').trim(),
      discoveredAt:discoveredAt||new Date(clock()).toISOString(),
      status:'queued',
      attempts:0,
      folder:'',
    });
    await persist();
    void tick();
    return {added:true,style:cleanStyle};
  }

  async function observe(website){
    await ensureLoaded();
    const events=extractNewAdultEvents(website,db.enabledAt);
    let added=0;
    for(const ev of events){
      if(db.items.some(x=>x.style===ev.style))continue;
      db.items.unshift({
        style:ev.style,
        rawName:ev.rawName,
        sourceUrl:ev.sourceUrl,
        discoveredAt:ev.discoveredAt,
        status:'queued',
        attempts:0,
        folder:'',
      });
      added++;
    }
    if(added>0)await persist();
    void tick();
    return {added};
  }

  async function processOne(item){
    const folder=path.join(folderRoot,`${item.style}-${new Date(clock()).toISOString().replace(/[:.]/g,'-')}`);
    await mkdir(folder,{recursive:true});
    const controller=new AbortController();
    activeAbort=controller;

    try{
      const product=await collectProduct(item.style,folder,controller.signal);
      if(controller.signal.aborted)throw Error('작업 양보로 중단');

      const lotteSeo=await optimizeLotte(product);
      product.name=lotteSeo.title;
      product.keywords=lotteSeo.keywords;

      let smartstoreSeo=null;
      try{
        smartstoreSeo=await optimizeSmartstore(product);
        if(smartstoreSeo?.title){
          product.smartstoreName=smartstoreSeo.title;
        }
      }catch{
        // 스마트스토어 SEO 실패 시에도 롯데ON 사전 준비 결과는 정상 보존
      }

      const payload={
        style:product.style,
        preparedAt:new Date(clock()).toISOString(),
        product,
        lotteSeo:{
          title:lotteSeo.title,
          keywords:lotteSeo.keywords,
          audit:lotteSeo.audit,
          titleInsights:lotteSeo.titleInsights,
          searchAdTop:lotteSeo.searchAdTop,
          notes:lotteSeo.notes,
          usedSearchAdApi:lotteSeo.usedSearchAdApi,
          usedShoppingApi:lotteSeo.usedShoppingApi,
          storeMatchedCount:lotteSeo.storeMatchedCount||0,
        },
        smartstoreSeo:smartstoreSeo?{
          title:smartstoreSeo.title,
          proposals:smartstoreSeo.proposals,
          candidates:smartstoreSeo.candidates,
          source:smartstoreSeo.source,
          categoryInfo:smartstoreSeo.categoryInfo,
        }:null,
      };
      await atomicWrite(path.join(folder,'prequeued.json'),JSON.stringify(payload,null,2));

      // 이전 폴더가 있었다면 정리
      if(item.folder&&item.folder!==folder&&item.folder.startsWith(folderRoot)){
        await rm(item.folder,{recursive:true,force:true}).catch(()=>{});
      }
      item.folder=folder;
      item.rawName=product.rawName||item.rawName;
      item.gender=product.gender||'';
      item.consumerPrice=Number(product.consumerPrice)||0;
      item.lotteTitle=lotteSeo.title;
      item.lotteKeywords=lotteSeo.keywords;
      item.lotteScore=lotteSeo.audit?.score||0;
      item.smartstoreTitle=smartstoreSeo?.title||'';
      item.smartstoreProposalCount=smartstoreSeo?.proposals?.length||0;
      item.status='ready';
      item.finishedAt=new Date(clock()).toISOString();
      item.lastError='';
    }catch(e){
      await rm(folder,{recursive:true,force:true}).catch(()=>{});
      const aborted=controller.signal.aborted;
      if(aborted){
        item.status='queued';
        item.lastError='';
      }else{
        item.attempts=(item.attempts||0)+1;
        item.status=item.attempts<MAX_ATTEMPTS?'queued':'failed';
        item.lastError=e?.message||'사전 준비 실패';
        item.retryAt=new Date(clock()+RETRY_DELAY_MS).toISOString();
      }
    }finally{
      activeAbort=null;
    }
  }

  async function tick(){
    if(stopped||running)return;
    await ensureLoaded();
    if(db.enabled===false){syncState();return;}
    const pauseReason=resourcePause(sample(),isBusy());
    if(pauseReason){
      if(state.queued>0){
        state.status='waiting';
        state.message=`신상품 사전 준비 대기 · ${pauseReason}`;
      }
      return;
    }
    const now=clock();
    if(db.nextWorkAt&&Date.parse(db.nextWorkAt)>now)return;
    const target=db.items.find(x=>x.status==='queued'&&(!x.retryAt||Date.parse(x.retryAt)<=now));
    if(!target){syncState();return;}

    running=true;
    target.status='running';
    target.startedAt=new Date(now).toISOString();
    await persist();
    try{
      await processOne(target);
      db.nextWorkAt=new Date(clock()+cooldownMs).toISOString();
      await persist();
    }finally{
      running=false;
    }
  }

  async function loadReady(style){
    await ensureLoaded();
    const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
    const item=db.items.find(x=>x.style===cleanStyle&&['ready','loaded'].includes(x.status));
    if(!item||!item.folder)throw Error('사전 준비된 신상품 데이터를 찾지 못했습니다.');
    const file=path.join(item.folder,'prequeued.json');
    await access(file);
    const payload=JSON.parse(await readFile(file,'utf8'));
    item.status='loaded';
    item.loadedAt=new Date(clock()).toISOString();
    await persist();
    return {folder:item.folder,payload};
  }

  async function dismiss(style){
    await ensureLoaded();
    const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
    const item=db.items.find(x=>x.style===cleanStyle);
    if(!item)return {ok:false};
    item.status='dismissed';
    if(item.folder&&item.folder.startsWith(folderRoot)){
      await rm(item.folder,{recursive:true,force:true}).catch(()=>{});
    }
    item.folder='';
    await persist();
    return {ok:true};
  }

  async function setEnabled(enabled){
    await ensureLoaded();
    db.enabled=!!enabled;
    if(!db.enabled)activeAbort?.abort(Error('사용자 일시정지'));
    await persist();
    if(db.enabled)void tick();
    return state;
  }

  function pause(){
    activeAbort?.abort(Error('상품등록·사진 작업 우선'));
  }

  function stop(){
    stopped=true;
    if(timer)clearInterval(timer);
    activeAbort?.abort(Error('등록기 종료'));
  }

  const ready=ensureLoaded().then(()=>{
    timer=setInterval(()=>{void tick();},Math.max(interval,15000));
    timer.unref();
    void tick();
  });

  return {state,ready,observe,enqueueOne,loadReady,dismiss,setEnabled,tick,pause,stop};
}
