import {readdir,readFile,rm,stat} from 'node:fs/promises';
import path from 'node:path';

const SNAPSHOT_DIR_RE=/^(\d{5,8})-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)$/;
const SMARTSTORE_AUTO_DIR_RE=/^smartstore-auto-\d+$/;
const DEPLOY_PKG_RE=/^package-[A-Za-z0-9_-]+$/;
const DEPLOY_MANIFEST_RE=/^([a-f0-9]{40})\.manifest\.json$/i;
const DEPLOY_ZIP_RE=/^([a-f0-9]{40})\.zip$/i;

const HOUR_MS=60*60*1000;
const DAY_MS=24*HOUR_MS;

function isInside(parentDir,childPath){
 const parent=path.resolve(parentDir);
 const child=path.resolve(childPath);
 return child.toLowerCase().startsWith((parent+path.sep).toLowerCase());
}

async function measureSizeBytes(targetPath){
 try{
  const info=await stat(targetPath);
  if(info.isFile())return info.size;
  if(!info.isDirectory())return 0;
  let total=0;
  const entries=await readdir(targetPath,{withFileTypes:true});
  for(const e of entries){
   const child=path.join(targetPath,e.name);
   if(e.isDirectory())total+=await measureSizeBytes(child);
   else if(e.isFile()){
    try{total+=(await stat(child)).size;}catch{}
   }
  }
  return total;
 }catch{
  return 0;
 }
}

async function safeRemoveTarget(dataRoot,targetPath,summary,bucket){
 if(!isInside(dataRoot,targetPath))return;
 const bytes=await measureSizeBytes(targetPath);
 await rm(targetPath,{recursive:true,force:true});
 summary.removedCount++;
 summary.freedBytes+=bytes;
 summary.breakdown[bucket]=(summary.breakdown[bucket]||0)+bytes;
 summary.counts[bucket]=(summary.counts[bucket]||0)+1;
}

async function cleanupDeployTemp(dataRoot,nowMs,options,summary){
 const deployDir=path.join(dataRoot,'mybox-deploy');
 let entries;
 try{entries=await readdir(deployDir,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}

 // Read status.json so active/latest deploy SHAs are never removed.
 const protectedShas=new Set();
 try{
  const raw=await readFile(path.join(deployDir,'status.json'),'utf8');
  const status=JSON.parse(raw.replace(/^\uFEFF/,''));
  for(const sha of [status?.lastSuccess?.sourceCommit,status?.lastAttempt?.sourceCommit,status?.lastSuccess?.sha,status?.sha]){
   if(typeof sha==='string'&&/^[a-f0-9]{40}$/i.test(sha))protectedShas.add(sha.toLowerCase());
  }
 }catch{}

 const pkgDirs=[];
 const manifests=[];
 const shaZips=[];
 for(const e of entries){
  const full=path.join(deployDir,e.name);
  try{
   const info=await stat(full);
   if(e.isDirectory()&&DEPLOY_PKG_RE.test(e.name)){
    pkgDirs.push({name:e.name,full,mtimeMs:info.mtimeMs});
   }else if(e.isFile()&&DEPLOY_MANIFEST_RE.test(e.name)){
    const sha=e.name.match(DEPLOY_MANIFEST_RE)[1].toLowerCase();
    manifests.push({name:e.name,full,sha,mtimeMs:info.mtimeMs});
   }else if(e.isFile()&&DEPLOY_ZIP_RE.test(e.name)){
    const sha=e.name.match(DEPLOY_ZIP_RE)[1].toLowerCase();
    shaZips.push({name:e.name,full,sha,mtimeMs:info.mtimeMs});
   }
  }catch{}
 }

 pkgDirs.sort((a,b)=>b.mtimeMs-a.mtimeMs);
 const keepPkgs=options.keepDeployPackages??2;
 const minAge=options.minTempAgeMs??HOUR_MS;
 for(let i=keepPkgs;i<pkgDirs.length;i++){
  const item=pkgDirs[i];
  if(nowMs-item.mtimeMs<minAge)continue;
  try{await safeRemoveTarget(dataRoot,item.full,summary,'deployTemp');}
  catch(e){summary.errors.push(`mybox-deploy/${item.name}: ${e.message}`);}
 }

 manifests.sort((a,b)=>b.mtimeMs-a.mtimeMs);
 const keepManifests=options.keepDeployManifests??3;
 for(let i=keepManifests;i<manifests.length;i++){
  const item=manifests[i];
  if(protectedShas.has(item.sha))continue;
  if(nowMs-item.mtimeMs<minAge)continue;
  try{await safeRemoveTarget(dataRoot,item.full,summary,'deployTemp');}
  catch(e){summary.errors.push(`mybox-deploy/${item.name}: ${e.message}`);}
 }

 shaZips.sort((a,b)=>b.mtimeMs-a.mtimeMs);
 const keepZips=options.keepDeployZips??2;
 for(let i=keepZips;i<shaZips.length;i++){
  const item=shaZips[i];
  if(protectedShas.has(item.sha))continue;
  if(nowMs-item.mtimeMs<minAge)continue;
  try{await safeRemoveTarget(dataRoot,item.full,summary,'deployTemp');}
  catch(e){summary.errors.push(`mybox-deploy/${item.name}: ${e.message}`);}
 }
}

async function cleanupDuplicateSnapshots(dataRoot,nowMs,options,summary){
 let entries;
 try{entries=await readdir(dataRoot,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}

 const activeResolved=options.activeFolder?path.resolve(options.activeFolder).toLowerCase():null;
 const byStyle=new Map();

 for(const e of entries){
  if(!e.isDirectory())continue;
  const match=e.name.match(SNAPSHOT_DIR_RE);
  if(!match)continue;
  const style=match[1];
  const full=path.join(dataRoot,e.name);
  let mtimeMs=0;
  try{mtimeMs=(await stat(full)).mtimeMs;}catch{continue;}
  if(!byStyle.has(style))byStyle.set(style,[]);
  byStyle.get(style).push({name:e.name,full,mtimeMs});
 }

 const keepPerStyle=Math.max(1,options.keepSnapshotsPerStyle??1);
 const minAge=options.minSnapshotAgeMs??HOUR_MS;

 for(const [,items] of byStyle){
  // Sort newest first by timestamped folder name (ISO UTC), tie-break by mtime.
  items.sort((a,b)=>b.name.localeCompare(a.name)||(b.mtimeMs-a.mtimeMs));
  for(let i=keepPerStyle;i<items.length;i++){
   const item=items[i];
   if(activeResolved&&path.resolve(item.full).toLowerCase()===activeResolved)continue;
   if(nowMs-item.mtimeMs<minAge)continue;
   try{await safeRemoveTarget(dataRoot,item.full,summary,'duplicateSnapshots');}
   catch(e){summary.errors.push(`${item.name}: ${e.message}`);}
  }
 }
}

async function cleanupOldBackgroundJobs(dataRoot,nowMs,options,summary){
 const jobsDir=path.join(dataRoot,'background-jobs');
 let entries;
 try{entries=await readdir(jobsDir,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}

 const maxAge=options.maxJobAgeMs??(3*DAY_MS);
 for(const e of entries){
  const full=path.join(jobsDir,e.name);
  let info;
  try{info=await stat(full);}catch{continue;}
  if(nowMs-info.mtimeMs<maxAge)continue;
  // Never delete a job that looks pending or running.
  if(e.isDirectory()){
   let active=false;
   for(const metaName of ['job.json','status.json','request.json']){
    try{
     const meta=JSON.parse(await readFile(path.join(full,metaName),'utf8'));
     if(['pending','running','queued','processing'].includes(String(meta?.status||'').toLowerCase())){active=true;break;}
    }catch{}
   }
   if(active)continue;
  }
  try{await safeRemoveTarget(dataRoot,full,summary,'backgroundJobs');}
  catch(e){summary.errors.push(`background-jobs/${e.name}: ${e.message}`);}
 }
}

async function cleanupOldRenderCache(dataRoot,nowMs,options,summary){
 const cacheRoot=path.join(dataRoot,'smartstore-render-cache');
 let variantDirs;
 try{variantDirs=await readdir(cacheRoot,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}

 const maxAge=options.maxRenderCacheAgeMs??(14*DAY_MS);
 for(const v of variantDirs){
  if(!v.isDirectory())continue;
  const vDir=path.join(cacheRoot,v.name);
  let entries;
  try{entries=await readdir(vDir,{withFileTypes:true});}catch{continue;}
  for(const e of entries){
   const full=path.join(vDir,e.name);
   let info;
   try{info=await stat(full);}catch{continue;}
   if(nowMs-info.mtimeMs<maxAge)continue;
   try{await safeRemoveTarget(dataRoot,full,summary,'renderCache');}
   catch(e){summary.errors.push(`smartstore-render-cache/${v.name}/${e.name}: ${e.message}`);}
  }
 }
}

async function cleanupOldSmartstoreAutoDirs(dataRoot,nowMs,options,summary){
 let entries;
 try{entries=await readdir(dataRoot,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return;throw e;}
 const activeResolved=options.activeFolder?path.resolve(options.activeFolder).toLowerCase():null;
 const maxAge=options.maxSmartstoreAutoAgeMs??DAY_MS;
 for(const e of entries){
  if(!e.isDirectory()||!SMARTSTORE_AUTO_DIR_RE.test(e.name))continue;
  const full=path.join(dataRoot,e.name);
  if(activeResolved&&path.resolve(full).toLowerCase()===activeResolved)continue;
  let info;
  try{info=await stat(full);}catch{continue;}
  if(nowMs-info.mtimeMs<maxAge)continue;
  try{await safeRemoveTarget(dataRoot,full,summary,'smartstoreAutoTemp');}
  catch(e){summary.errors.push(`${e.name}: ${e.message}`);}
 }
}

export async function runDataCleanupOnce({
 dataRoot,
 activeFolder=null,
 nowMs=Date.now(),
 keepDeployPackages=2,
 keepDeployManifests=3,
 keepDeployZips=2,
 keepSnapshotsPerStyle=1,
 minTempAgeMs=HOUR_MS,
 minSnapshotAgeMs=HOUR_MS,
 maxSmartstoreAutoAgeMs=DAY_MS,
 maxJobAgeMs=3*DAY_MS,
 maxRenderCacheAgeMs=14*DAY_MS,
}={}){
 const summary={
  ok:true,
  removedCount:0,
  freedBytes:0,
  freedMB:0,
  breakdown:{deployTemp:0,duplicateSnapshots:0,smartstoreAutoTemp:0,backgroundJobs:0,renderCache:0},
  counts:{deployTemp:0,duplicateSnapshots:0,smartstoreAutoTemp:0,backgroundJobs:0,renderCache:0},
  errors:[],
  cleanedAt:new Date(nowMs).toISOString(),
 };
 const opts={activeFolder,keepDeployPackages,keepDeployManifests,keepDeployZips,keepSnapshotsPerStyle,minTempAgeMs,minSnapshotAgeMs,maxSmartstoreAutoAgeMs,maxJobAgeMs,maxRenderCacheAgeMs};
 try{await cleanupDeployTemp(dataRoot,nowMs,opts,summary);}catch(e){summary.errors.push(`mybox-deploy: ${e.message}`);}
 try{await cleanupDuplicateSnapshots(dataRoot,nowMs,opts,summary);}catch(e){summary.errors.push(`snapshots: ${e.message}`);}
 try{await cleanupOldSmartstoreAutoDirs(dataRoot,nowMs,opts,summary);}catch(e){summary.errors.push(`smartstore-auto: ${e.message}`);}
 try{await cleanupOldBackgroundJobs(dataRoot,nowMs,opts,summary);}catch(e){summary.errors.push(`background-jobs: ${e.message}`);}
 try{await cleanupOldRenderCache(dataRoot,nowMs,opts,summary);}catch(e){summary.errors.push(`render-cache: ${e.message}`);}
 summary.freedMB=Math.round((summary.freedBytes/(1024*1024))*10)/10;
 return summary;
}

export function createDataCleanup({dataRoot,isBusy=()=>false,getActiveFolder=()=>null,intervalMs=2*HOUR_MS,initialDelayMs=15000}={}){
 let timer=null,startupTimer=null,activePromise=null;
 const state={
  running:false,
  lastRunAt:null,
  lastResult:null,
  message:'임시파일 자동 정리 대기',
  error:null,
 };

 function formatMessage(result){
  if(result.removedCount===0)return '임시파일 정리 완료 · 정리할 항목 없음';
  return `임시파일 정리 완료 · ${result.removedCount}개 삭제 (${result.freedMB}MB 확보)`;
 }

 async function runNow({force=false}={}){
  if(activePromise)return activePromise;
  if(isBusy()){
   state.message='작업 중이어서 임시파일 정리를 건너뛰었습니다.';
   return {...state,skippedBusy:true};
  }
  state.running=true;
  state.error=null;
  activePromise=(async()=>{
   try{
    const result=await runDataCleanupOnce({
     dataRoot,
     activeFolder:getActiveFolder(),
     // Manual run still preserves active folder & newest snapshot per style,
     // and still respects 1h safety guard on brand-new folders.
     minTempAgeMs:force?5*60*1000:HOUR_MS,
     minSnapshotAgeMs:force?5*60*1000:HOUR_MS,
    });
    state.lastRunAt=result.cleanedAt;
    state.lastResult=result;
    state.message=formatMessage(result);
    state.error=result.errors.length?result.errors[0]:null;
    return {...state};
   }catch(e){
    state.error=e?.message||'임시파일 정리 오류';
    state.message='임시파일 정리 일시 건너뜀 (등록기 정상 동작)';
    return {...state};
   }finally{
    state.running=false;
    activePromise=null;
   }
  })();
  return activePromise;
 }

 function start(){
  stop();
  startupTimer=setTimeout(()=>{
   startupTimer=null;
   void runNow();
  },initialDelayMs);
  startupTimer.unref?.();
  if(intervalMs>0){
   timer=setInterval(()=>{void runNow();},intervalMs);
   timer.unref?.();
  }
 }

 function stop(){
  if(startupTimer){clearTimeout(startupTimer);startupTimer=null;}
  if(timer){clearInterval(timer);timer=null;}
 }

 return {state,start,stop,runNow};
}
