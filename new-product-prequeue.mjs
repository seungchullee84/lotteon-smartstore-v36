// 25분 공식몰 신상품 감시 → Google Drive 신상품 보관함 사전 준비 · 품번 호출 시 즉시 불러오기
// PC 메인 작업(상품등록·사진 준비·CPU/메모리)을 최우선으로 양보하며, 수집 완료 후 로컬 임시 폴더는 즉시 비우고 드라이브 보관함에만 보관합니다.
import {readFile,mkdir,rm,access,readdir,cp,rename,stat} from 'node:fs/promises';
import path from 'node:path';
import {atomicWrite} from './atomic-file.mjs';
import {resourcePause,systemSampler} from './new-product-research.mjs';
import {resolveGdriveDeployDir} from './mybox-deploy.mjs';

export const PREQUEUE_FILENAME='new-product-prequeue.json';
export const DRIVE_ARCHIVE_SUBDIR='신상품_보관함';
export const MAX_ARCHIVE_ITEMS=50;
export const MAX_ARCHIVE_AGE_MS=14*24*60*60*1000;
export const STALE_ARCHIVE_AGE_MS=48*60*60*1000;

const PATH_TOKEN='__ARCHIVE_ROOT__';
const MAX_QUEUE_RECORDS=60;
const COOLDOWN_MS=20000;
const RETRY_DELAY_MS=10*60*1000;
const MAX_ATTEMPTS=2;
const JUNIOR_RE=/JUNIOR|KIDS|주니어|키즈|아동/i;

async function pathExists(target){
  try{await access(target);return true;}catch{return false;}
}

async function readJsonSafe(file,fallback){
  try{
    return JSON.parse(await readFile(file,'utf8'));
  }catch{
    return fallback;
  }
}

function normalizeSep(p){
  return String(p||'').replace(/\\/g,'/');
}

export function relativizePaths(value,baseDir){
  if(!baseDir)return value;
  const normBase=normalizeSep(path.resolve(baseDir)).replace(/\/+$/,'');
  const normBaseLower=normBase.toLowerCase();
  const walk=node=>{
    if(typeof node==='string'){
      const norm=normalizeSep(node);
      const low=norm.toLowerCase();
      if(low===normBaseLower)return PATH_TOKEN;
      if(low.startsWith(normBaseLower+'/')){
        return PATH_TOKEN+norm.slice(normBase.length);
      }
      return node;
    }
    if(Array.isArray(node))return node.map(walk);
    if(node&&typeof node==='object'){
      const out={};
      for(const [k,v] of Object.entries(node))out[k]=walk(v);
      return out;
    }
    return node;
  };
  return walk(value);
}

export function absolutizePaths(value,targetDir){
  if(!targetDir)return value;
  const resolved=path.resolve(targetDir);
  const walk=node=>{
    if(typeof node==='string'){
      if(node===PATH_TOKEN)return resolved;
      if(node.startsWith(PATH_TOKEN+'/')){
        const rel=node.slice(PATH_TOKEN.length+1).split('/').filter(Boolean);
        return path.join(resolved,...rel);
      }
      return node;
    }
    if(Array.isArray(node))return node.map(walk);
    if(node&&typeof node==='object'){
      const out={};
      for(const [k,v] of Object.entries(node))out[k]=walk(v);
      return out;
    }
    return node;
  };
  return walk(value);
}

export async function resolveDriveArchiveDir({archiveDir,dataRoot,driveSettings}={}){
  if(archiveDir){
    return {dir:path.resolve(archiveDir),storage:'custom'};
  }
  const driveBase=await resolveGdriveDeployDir(driveSettings||{});
  const driveRoot=path.dirname(driveBase);
  if(await pathExists(driveBase)||await pathExists(driveRoot)){
    return {dir:path.join(driveBase,DRIVE_ARCHIVE_SUBDIR),storage:'google-drive'};
  }
  return {dir:path.join(dataRoot,'prequeue-archive'),storage:'local'};
}

export async function pruneArchiveDir(archiveRoot,{maxItems=MAX_ARCHIVE_ITEMS,maxAgeMs=MAX_ARCHIVE_AGE_MS,now=Date.now()}={}){
  if(!(await pathExists(archiveRoot)))return {removed:0};
  const entries=await readdir(archiveRoot,{withFileTypes:true}).catch(()=>[]);
  const styles=[];
  let removed=0;
  for(const ent of entries){
    if(!ent.isDirectory())continue;
    const full=path.join(archiveRoot,ent.name);
    if(ent.name.startsWith('.tmp-')){
      // 1시간 이상 남은 잔여 임시 폴더 정리
      const st=await stat(full).catch(()=>null);
      if(st&&now-st.mtimeMs>60*60*1000){
        await rm(full,{recursive:true,force:true}).catch(()=>{});
        removed++;
      }
      continue;
    }
    if(!/^\d{6}$/.test(ent.name))continue;
    const meta=await readJsonSafe(path.join(full,'prequeued.json'),null);
    const st=await stat(full).catch(()=>null);
    const ts=Date.parse(meta?.preparedAt||'')||(st?.mtimeMs||0);
    if(ts&&now-ts>maxAgeMs){
      await rm(full,{recursive:true,force:true}).catch(()=>{});
      removed++;
      continue;
    }
    styles.push({name:ent.name,full,ts});
  }
  if(styles.length>maxItems){
    styles.sort((a,b)=>b.ts-a.ts);
    for(const old of styles.slice(maxItems)){
      await rm(old.full,{recursive:true,force:true}).catch(()=>{});
      removed++;
    }
  }
  return {removed,kept:Math.min(styles.length,maxItems)};
}

export async function saveArchiveBundle({archiveRoot,style,sourceFolder,payload,now=Date.now()}){
  const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
  if(cleanStyle.length!==6)throw Error('보관함 저장 품번이 올바르지 않습니다.');
  await mkdir(archiveRoot,{recursive:true});
  const tmpDir=path.join(archiveRoot,`.tmp-${cleanStyle}-${now}`);
  const finalDir=path.join(archiveRoot,cleanStyle);
  await mkdir(tmpDir,{recursive:true});
  try{
    const files=await readdir(sourceFolder,{withFileTypes:true});
    for(const ent of files){
      const src=path.join(sourceFolder,ent.name);
      const dst=path.join(tmpDir,ent.name);
      await cp(src,dst,{recursive:true,force:true});
    }
    const portablePayload=relativizePaths(payload,sourceFolder);
    await atomicWrite(path.join(tmpDir,'prequeued.json'),JSON.stringify(portablePayload,null,2));
    if(await pathExists(finalDir)){
      await rm(finalDir,{recursive:true,force:true}).catch(()=>{});
    }
    try{
      await rename(tmpDir,finalDir);
    }catch{
      await mkdir(finalDir,{recursive:true});
      await cp(tmpDir,finalDir,{recursive:true,force:true});
      await rm(tmpDir,{recursive:true,force:true}).catch(()=>{});
    }
  }catch(e){
    await rm(tmpDir,{recursive:true,force:true}).catch(()=>{});
    throw e;
  }
  await pruneArchiveDir(archiveRoot,{now}).catch(()=>{});
  return {dir:finalDir};
}

export async function loadArchiveBundle({archiveRoot,storage='google-drive',style,targetFolder,maxAgeMs=MAX_ARCHIVE_AGE_MS,staleAgeMs=STALE_ARCHIVE_AGE_MS,now=Date.now()}){
  const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
  if(cleanStyle.length!==6)return null;
  const bundleDir=path.join(archiveRoot,cleanStyle);
  const metaFile=path.join(bundleDir,'prequeued.json');
  if(!(await pathExists(metaFile)))return null;
  const rawPayload=await readJsonSafe(metaFile,null);
  if(!rawPayload?.product||rawPayload.product.style!==cleanStyle)return null;
  // 필수 이미지 존재 검증
  const hasMain=await pathExists(path.join(bundleDir,'main.jpg'));
  const hasInfo=await pathExists(path.join(bundleDir,'info.jpg'));
  if(!hasMain||!hasInfo)return null;
  const preparedMs=Date.parse(rawPayload.preparedAt||'');
  if(!Number.isFinite(preparedMs))return null;
  const ageMs=Math.max(0,now-preparedMs);
  if(ageMs>maxAgeMs)return null;

  await mkdir(targetFolder,{recursive:true});
  const entries=await readdir(bundleDir,{withFileTypes:true});
  for(const ent of entries){
    if(ent.name==='prequeued.json')continue;
    await cp(path.join(bundleDir,ent.name),path.join(targetFolder,ent.name),{recursive:true,force:true});
  }
  const restoredPayload=absolutizePaths(rawPayload,targetFolder);
  const ageHours=Math.round((ageMs/(60*60*1000))*10)/10;
  const archiveMeta={
    style:cleanStyle,
    preparedAt:rawPayload.preparedAt,
    ageHours,
    stale:ageMs>=staleAgeMs,
    storage,
    bundleDir,
  };
  restoredPayload.product={
    ...restoredPayload.product,
    prequeuedArchive:archiveMeta,
  };
  await atomicWrite(path.join(targetFolder,'product.json'),JSON.stringify(restoredPayload.product,null,2));
  return {
    folder:targetFolder,
    payload:restoredPayload,
    archive:archiveMeta,
  };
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
  archiveDir,
  driveSettings,
  collectProduct,
  optimizeLotte,
  optimizeSmartstore,
  warmSmartstore=null,
  isBusy=()=>false,
  sample=systemSampler(),
  clock=()=>Date.now(),
  interval=30000,
  cooldownMs=COOLDOWN_MS,
}={}){
  const dbFile=path.join(dataRoot,PREQUEUE_FILENAME);
  const workRoot=path.join(dataRoot,'prequeue-work');
  const state={
    enabled:true,
    status:'idle',
    storage:'google-drive',
    archiveDir:'',
    message:'신상품 드라이브 사전 보관 대기 중',
    queued:0,
    runningStyle:'',
    readyCount:0,
    failedCount:0,
    items:[],
    updatedAt:'',
  };

  let db={
    schema:'new-product-prequeue/2',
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

  async function currentArchive(){
    const resolved=await resolveDriveArchiveDir({archiveDir,dataRoot,driveSettings});
    state.storage=resolved.storage;
    state.archiveDir=resolved.dir;
    return resolved;
  }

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
        smartstoreWarm:x.smartstoreWarm||null,
        storage:x.storage||state.storage,
        lastError:x.lastError||'',
      }));
    if(!state.enabled){
      state.status='paused';
      state.message=`신상품 드라이브 보관 일시정지 · 보관 ${state.readyCount}건`;
    }else if(runningItem){
      state.status='running';
      state.message=`신상품 드라이브 보관 준비 중 · ${runningItem.style}`;
    }else if(state.queued>0){
      state.status='waiting';
      state.message=`신상품 드라이브 보관 대기 ${state.queued}건 · 보관 ${state.readyCount}건`;
    }else{
      state.status='idle';
      state.message=state.readyCount>0
        ?`신상품 드라이브 보관 ${state.readyCount}건 · 품번 검색 시 즉시 호출`
        :'25분 신상품 감시 연동 중 · 새 신상품 발견 시 드라이브 자동 보관';
    }
  }

  async function persist(){
    if(db.items.length>MAX_QUEUE_RECORDS){
      db.items=db.items.slice(0,MAX_QUEUE_RECORDS);
    }
    await mkdir(dataRoot,{recursive:true});
    await atomicWrite(dbFile,JSON.stringify(db,null,2));
    syncState();
  }

  async function ensureLoaded(){
    if(loaded)return;
    loaded=true;
    await currentArchive();
    const saved=await readJsonSafe(dbFile,null);
    if(saved&&Array.isArray(saved.items)){
      db={
        schema:'new-product-prequeue/2',
        enabled:saved.enabled!==false,
        enabledAt:saved.enabledAt||new Date(clock()).toISOString(),
        nextWorkAt:saved.nextWorkAt||'',
        items:saved.items,
      };
      for(const item of db.items){
        if(item.status==='running')item.status='queued';
      }
    }else{
      db.enabledAt=new Date(clock()).toISOString();
    }
    // 이전 로컬 임시 작업폴더가 남아있다면 정리
    await rm(workRoot,{recursive:true,force:true}).catch(()=>{});
    await rm(path.join(dataRoot,'prequeue'),{recursive:true,force:true}).catch(()=>{});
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
      });
      added++;
    }
    if(added>0)await persist();
    void tick();
    return {added};
  }

  async function processOne(item){
    const tmpFolder=path.join(workRoot,`${item.style}-${clock()}`);
    await mkdir(tmpFolder,{recursive:true});
    const controller=new AbortController();
    activeAbort=controller;

    try{
      const product=await collectProduct(item.style,tmpFolder,controller.signal);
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

      let smartstoreWarm=null;
      if(typeof warmSmartstore==='function'&&!controller.signal.aborted){
        try{
          smartstoreWarm=await warmSmartstore(product,tmpFolder,controller.signal)||null;
        }catch{
          // 스마트스토어 사진/소구점 사전 워밍업 실패 시에도 보관본 생성은 정상 유지
        }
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

      const target=await currentArchive();
      await saveArchiveBundle({
        archiveRoot:target.dir,
        style:product.style,
        sourceFolder:tmpFolder,
        payload,
        now:clock(),
      });

      item.rawName=product.rawName||item.rawName;
      item.gender=product.gender||'';
      item.consumerPrice=Number(product.consumerPrice)||0;
      item.lotteTitle=lotteSeo.title;
      item.lotteKeywords=lotteSeo.keywords;
      item.lotteScore=lotteSeo.audit?.score||0;
      item.smartstoreTitle=smartstoreSeo?.title||'';
      item.smartstoreProposalCount=smartstoreSeo?.proposals?.length||0;
      item.smartstoreWarm=smartstoreWarm;
      item.storage=target.storage;
      item.status='ready';
      item.finishedAt=new Date(clock()).toISOString();
      item.lastError='';
    }catch(e){
      const aborted=controller.signal.aborted;
      if(aborted){
        item.status='queued';
        item.lastError='';
      }else{
        item.attempts=(item.attempts||0)+1;
        item.status=item.attempts<MAX_ATTEMPTS?'queued':'failed';
        item.lastError=e?.message||'사전 보관 실패';
        item.retryAt=new Date(clock()+RETRY_DELAY_MS).toISOString();
      }
    }finally{
      activeAbort=null;
      // 로컬 임시 작업 폴더는 성공/실패와 무관하게 즉시 삭제 (내 PC에 백그라운드 잔여물 남기지 않음)
      await rm(tmpFolder,{recursive:true,force:true}).catch(()=>{});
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
        state.message=`신상품 드라이브 보관 대기 · ${pauseReason}`;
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

  async function loadFromArchive(style,targetFolder,{maxAgeMs=MAX_ARCHIVE_AGE_MS,staleAgeMs=STALE_ARCHIVE_AGE_MS}={}){
    await ensureLoaded();
    const target=await currentArchive();
    const loadedBundle=await loadArchiveBundle({
      archiveRoot:target.dir,
      storage:target.storage,
      style,
      targetFolder,
      maxAgeMs,
      staleAgeMs,
      now:clock(),
    });
    if(!loadedBundle)return null;
    const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
    const existing=db.items.find(x=>x.style===cleanStyle);
    if(existing){
      existing.loadedAt=new Date(clock()).toISOString();
      await persist();
    }
    return loadedBundle;
  }

  async function hasArchive(style){
    await ensureLoaded();
    const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
    if(cleanStyle.length!==6)return false;
    const target=await currentArchive();
    return pathExists(path.join(target.dir,cleanStyle,'prequeued.json'));
  }

  async function refreshArchiveFromCollect({style,sourceFolder,product,lotteSeo=null,smartstoreSeo=null}){
    await ensureLoaded();
    if(!(await hasArchive(style)))return false;
    const target=await currentArchive();
    const cleanProduct={...product};
    delete cleanProduct.prequeuedArchive;
    const payload={
      style:cleanProduct.style,
      preparedAt:new Date(clock()).toISOString(),
      product:cleanProduct,
      lotteSeo:lotteSeo?{
        title:lotteSeo.title,
        keywords:lotteSeo.keywords,
        audit:lotteSeo.audit,
        titleInsights:lotteSeo.titleInsights,
        searchAdTop:lotteSeo.searchAdTop,
        notes:lotteSeo.notes,
        usedSearchAdApi:lotteSeo.usedSearchAdApi,
        usedShoppingApi:lotteSeo.usedShoppingApi,
        storeMatchedCount:lotteSeo.storeMatchedCount||0,
      }:null,
      smartstoreSeo:smartstoreSeo?{
        title:smartstoreSeo.title,
        proposals:smartstoreSeo.proposals,
        candidates:smartstoreSeo.candidates,
        source:smartstoreSeo.source,
        categoryInfo:smartstoreSeo.categoryInfo,
      }:null,
    };
    await saveArchiveBundle({
      archiveRoot:target.dir,
      style:cleanProduct.style,
      sourceFolder,
      payload,
      now:clock(),
    });
    return true;
  }

  async function dismiss(style){
    await ensureLoaded();
    const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
    const target=await currentArchive();
    await rm(path.join(target.dir,cleanStyle),{recursive:true,force:true}).catch(()=>{});
    const item=db.items.find(x=>x.style===cleanStyle);
    if(item){
      item.status='dismissed';
      await persist();
      return {ok:true};
    }
    return {ok:false};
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

  return {
    state,
    ready,
    observe,
    enqueueOne,
    loadFromArchive,
    hasArchive,
    refreshArchiveFromCollect,
    dismiss,
    setEnabled,
    tick,
    pause,
    stop,
  };
}
