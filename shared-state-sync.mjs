import {access,mkdir,readdir,readFile,rename,stat,unlink,writeFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import path from 'node:path';

export const SHARED_STATE_FOLDER_NAME='공유작업상태';
const GDRIVE_APP_FOLDER_NAME='지오다노_상품등록기';
const DRIVE_ROOT_NAMES=['내 드라이브','My Drive'];

const SAFE_JSON_DIRS=[
 'product-edits',
 'smartstore-tag-selections',
 'smartstore-photo-mappings',
];
const SAFE_SINGLE_JSON_FILES=[
 'store-conversion-keywords.json',
 'learned-naver-tags.json',
 'store-sales-diagnostics.json',
 'sales-style-aliases.json',
 'sales-revision-done.json',
 'store-staff-profiles.json',
];
const SAFE_JSON_NAME=/^[A-Za-z0-9._-]+\.json$/;
const STYLE_DIR_NAME=/^\d{5,8}$/;
const BG_META_NAME=/^[a-f0-9]{64}\.json$/i;
const BG_IMAGE_NAME=/^[a-f0-9]{64}\.(?:jpe?g|png|webp)$/i;
const SHA256_RE=/^[a-f0-9]{64}$/i;

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

async function pathExists(target){
 try{await access(target);return true;}catch{return false;}
}

async function detectWindowsGoogleDriveRoots(){
 if(process.platform!=='win32')return [];
 const fast=[];
 for(const name of DRIVE_ROOT_NAMES){
  const dir=`G:\\${name}`;
  if(await pathExists(dir))fast.push(dir);
 }
 if(fast.length)return fast;

 const checks=[];
 for(let code=68;code<=90;code++){
  const letter=String.fromCharCode(code);
  if(letter==='G')continue;
  for(const name of DRIVE_ROOT_NAMES){
   const dir=`${letter}:\\${name}`;
   checks.push(pathExists(dir).then(ok=>ok?dir:null));
  }
 }
 return (await Promise.all(checks)).filter(Boolean);
}

export async function resolveSharedStateDir({sharedDir,driveRoots,envDir}={}){
 const explicit=String(sharedDir??envDir??process.env.SHARED_STATE_DIR??'').trim();
 if(explicit)return path.resolve(explicit);

 const roots=Array.isArray(driveRoots)?driveRoots.filter(Boolean):await detectWindowsGoogleDriveRoots();
 for(const root of roots){
  const nested=path.join(root,GDRIVE_APP_FOLDER_NAME,SHARED_STATE_FOLDER_NAME);
  if(await pathExists(nested))return path.resolve(nested);
 }
 for(const root of roots){
  const appDir=path.join(root,GDRIVE_APP_FOLDER_NAME);
  if(await pathExists(appDir))return path.resolve(path.join(appDir,SHARED_STATE_FOLDER_NAME));
 }
 if(roots.length){
  return path.resolve(path.join(roots[0],GDRIVE_APP_FOLDER_NAME,SHARED_STATE_FOLDER_NAME));
 }
 return null;
}

async function atomicWriteBytes(destPath,bytes){
 await mkdir(path.dirname(destPath),{recursive:true});
 const tmpPath=`${destPath}.${process.pid}.${randomUUID().slice(0,8)}.tmp`;
 try{
  await writeFile(tmpPath,bytes);
  try{
   await rename(tmpPath,destPath);
  }catch{
   // Google DriveFS occasionally rejects rename over an existing file; fall back safely.
   await writeFile(destPath,bytes);
   await unlink(tmpPath).catch(()=>{});
  }
 }catch(error){
  await unlink(tmpPath).catch(()=>{});
  throw error;
 }
}

function parseIsoMs(value){
 if(typeof value!=='string'||!value.trim())return 0;
 const ms=Date.parse(value);
 return Number.isFinite(ms)?ms:0;
}

function extractLogicalTimestampMs(parsed){
 if(!parsed||typeof parsed!=='object')return 0;
 let best=Math.max(
  parseIsoMs(parsed.updatedAt),
  parseIsoMs(parsed.uploadedAt),
  parseIsoMs(parsed.selectedAt),
  parseIsoMs(parsed.savedAt),
  parseIsoMs(parsed.generatedAt),
  parseIsoMs(parsed.importedAt),
  parseIsoMs(parsed.reviewedAt),
 );
 if(Array.isArray(parsed.files)){
  for(const item of parsed.files){
   const t=parseIsoMs(item?.reviewedAt||item?.updatedAt);
   if(t>best)best=t;
  }
 }
 return best;
}

async function readValidatedJsonFile(filePath){
 let bytes,info;
 try{
  [bytes,info]=await Promise.all([readFile(filePath),stat(filePath)]);
 }catch(e){
  if(e.code==='ENOENT')return {exists:false,valid:false};
  return {exists:true,valid:false,error:e.message};
 }
 try{
  const text=bytes.toString('utf8').replace(/^\uFEFF/,'');
  const parsed=JSON.parse(text);
  if(!parsed||typeof parsed!=='object')return {exists:true,valid:false,error:'JSON 객체 아님'};
  return {
   exists:true,
   valid:true,
   bytes,
   hash:sha256(bytes),
   mtimeMs:info.mtimeMs,
   logicalMs:extractLogicalTimestampMs(parsed),
   parsed,
  };
 }catch(e){
  return {exists:true,valid:false,error:e.message};
 }
}

function pickWinner(localInfo,remoteInfo){
 if(!localInfo.exists&&!remoteInfo.exists)return 'absent';
 if(localInfo.valid&&!remoteInfo.valid){
  return remoteInfo.exists?'skip-remote-invalid':'push';
 }
 if(!localInfo.valid&&remoteInfo.valid){
  return localInfo.exists?'skip-local-invalid':'pull';
 }
 if(!localInfo.valid&&!remoteInfo.valid)return 'skip-both-invalid';
 if(localInfo.hash===remoteInfo.hash)return 'equal';

 // Both valid and different: compare logical timestamp if both present, else file mtime.
 if(localInfo.logicalMs>0&&remoteInfo.logicalMs>0&&localInfo.logicalMs!==remoteInfo.logicalMs){
  return localInfo.logicalMs>remoteInfo.logicalMs?'push':'pull';
 }
 // Require at least 1s difference on filesystem mtime to avoid clock jitter ping-pong.
 if(Math.abs(localInfo.mtimeMs-remoteInfo.mtimeMs)<1000)return 'equal';
 return localInfo.mtimeMs>remoteInfo.mtimeMs?'push':'pull';
}

async function fileStatSig(filePath){
 try{
  const info=await stat(filePath);
  return `${Math.trunc(info.mtimeMs)}:${info.size}`;
 }catch{
  return null;
 }
}

async function syncSingleJsonPair(localPath,remotePath,summary,statCache){
 const cacheKey=`json|${localPath}|${remotePath}`;
 if(statCache){
  const [lSig,rSig]=await Promise.all([fileStatSig(localPath),fileStatSig(remotePath)]);
  if(lSig&&rSig){
   const prev=statCache.get(cacheKey);
   if(prev&&prev.lSig===lSig&&prev.rSig===rSig){
    summary.unchanged++;
    summary.fastSkipped=(summary.fastSkipped||0)+1;
    return;
   }
  }
 }
 const [localInfo,remoteInfo]=await Promise.all([
  readValidatedJsonFile(localPath),
  readValidatedJsonFile(remotePath),
 ]);
 const decision=pickWinner(localInfo,remoteInfo);
 if(decision==='absent')return;
 if(decision==='equal'){
  if(localInfo.valid){
   summary.unchanged++;
   if(statCache){
    const [lSig,rSig]=await Promise.all([fileStatSig(localPath),fileStatSig(remotePath)]);
    if(lSig&&rSig)statCache.set(cacheKey,{lSig,rSig});
   }
  }
  return;
 }
 if(decision==='push'){
  await atomicWriteBytes(remotePath,localInfo.bytes);
  summary.pushed++;
  if(statCache){
   const [lSig,rSig]=await Promise.all([fileStatSig(localPath),fileStatSig(remotePath)]);
   if(lSig&&rSig)statCache.set(cacheKey,{lSig,rSig});
  }
  return;
 }
 if(decision==='pull'){
  await atomicWriteBytes(localPath,remoteInfo.bytes);
  summary.pulled++;
  if(statCache){
   const [lSig,rSig]=await Promise.all([fileStatSig(localPath),fileStatSig(remotePath)]);
   if(lSig&&rSig)statCache.set(cacheKey,{lSig,rSig});
  }
  return;
 }
 summary.skippedInvalid++;
}

async function listMatchingNames(dirPath,regex){
 try{
  const entries=await readdir(dirPath,{withFileTypes:true});
  return entries.filter(e=>e.isFile()&&regex.test(e.name)&&!e.name.endsWith('.tmp')).map(e=>e.name);
 }catch(e){
  if(e.code==='ENOENT'||e.code==='ENOTDIR')return [];
  throw e;
 }
}

async function listStyleDirs(dirPath){
 try{
  const entries=await readdir(dirPath,{withFileTypes:true});
  return entries.filter(e=>e.isDirectory()&&STYLE_DIR_NAME.test(e.name)).map(e=>e.name);
 }catch(e){
  if(e.code==='ENOENT'||e.code==='ENOTDIR')return [];
  throw e;
 }
}

async function readValidatedBackgroundPair(dirPath,metaName){
 const metaPath=path.join(dirPath,metaName);
 const meta=await readValidatedJsonFile(metaPath);
 if(!meta.exists)return {exists:false,valid:false};
 if(!meta.valid)return {exists:true,valid:false};
 const parsed=meta.parsed;
 if(parsed.reviewed!==true||!SHA256_RE.test(String(parsed.outputHash||''))||!BG_IMAGE_NAME.test(String(parsed.file||''))){
  return {exists:true,valid:false};
 }
 const imgPath=path.join(dirPath,parsed.file);
 let imgBytes;
 try{
  imgBytes=await readFile(imgPath);
 }catch{
  return {exists:true,valid:false};
 }
 if(sha256(imgBytes)!==parsed.outputHash.toLowerCase()){
  return {exists:true,valid:false};
 }
 return {
  exists:true,
  valid:true,
  metaPath,
  imgPath,
  imgName:parsed.file,
  metaBytes:meta.bytes,
  imgBytes,
  hash:meta.hash+'|'+parsed.outputHash.toLowerCase(),
  mtimeMs:meta.mtimeMs,
  logicalMs:meta.logicalMs,
 };
}

async function syncBackgroundCacheDir(localDir,remoteDir,summary,statCache){
 const [localNames,remoteNames]=await Promise.all([
  listMatchingNames(localDir,BG_META_NAME),
  listMatchingNames(remoteDir,BG_META_NAME),
 ]);
 const allNames=new Set([...localNames,...remoteNames]);
 for(const metaName of allNames){
  try{
   const cacheKey=`bg|${localDir}|${remoteDir}|${metaName}`;
   const localMetaPath=path.join(localDir,metaName);
   const remoteMetaPath=path.join(remoteDir,metaName);
   if(statCache){
    const prev=statCache.get(cacheKey);
    if(prev){
     const [lm,rm,li,ri]=await Promise.all([
      fileStatSig(localMetaPath),
      fileStatSig(remoteMetaPath),
      fileStatSig(path.join(localDir,prev.imgName)),
      fileStatSig(path.join(remoteDir,prev.imgName)),
     ]);
     if(lm&&rm&&li&&ri&&lm===prev.lm&&rm===prev.rm&&li===prev.li&&ri===prev.ri){
      summary.unchanged++;
      summary.fastSkipped=(summary.fastSkipped||0)+1;
      continue;
     }
    }
   }
   const [localPair,remotePair]=await Promise.all([
    readValidatedBackgroundPair(localDir,metaName),
    readValidatedBackgroundPair(remoteDir,metaName),
   ]);
   const saveBgCache=async imgName=>{
    if(!statCache||!imgName)return;
    const [lm,rm,li,ri]=await Promise.all([
     fileStatSig(localMetaPath),
     fileStatSig(remoteMetaPath),
     fileStatSig(path.join(localDir,imgName)),
     fileStatSig(path.join(remoteDir,imgName)),
    ]);
    if(lm&&rm&&li&&ri)statCache.set(cacheKey,{imgName,lm,rm,li,ri});
   };
   if(localPair.valid&&remotePair.valid&&localPair.hash===remotePair.hash){
    summary.unchanged++;
    await saveBgCache(localPair.imgName);
    continue;
   }
   if(localPair.valid&&!remotePair.valid){
    if(remotePair.exists){summary.skippedInvalid++;continue;}
    // Copy image first, then metadata, so another PC never observes a half-synced entry.
    await atomicWriteBytes(path.join(remoteDir,localPair.imgName),localPair.imgBytes);
    await atomicWriteBytes(path.join(remoteDir,metaName),localPair.metaBytes);
    summary.pushed++;
    await saveBgCache(localPair.imgName);
    continue;
   }
   if(!localPair.valid&&remotePair.valid){
    if(localPair.exists){summary.skippedInvalid++;continue;}
    await atomicWriteBytes(path.join(localDir,remotePair.imgName),remotePair.imgBytes);
    await atomicWriteBytes(path.join(localDir,metaName),remotePair.metaBytes);
    summary.pulled++;
    await saveBgCache(remotePair.imgName);
    continue;
   }
   if(localPair.valid&&remotePair.valid){
    const winner=pickWinner(localPair,remotePair);
    if(winner==='push'){
     await atomicWriteBytes(path.join(remoteDir,localPair.imgName),localPair.imgBytes);
     await atomicWriteBytes(path.join(remoteDir,metaName),localPair.metaBytes);
     summary.pushed++;
     await saveBgCache(localPair.imgName);
    }else if(winner==='pull'){
     await atomicWriteBytes(path.join(localDir,remotePair.imgName),remotePair.imgBytes);
     await atomicWriteBytes(path.join(localDir,metaName),remotePair.metaBytes);
     summary.pulled++;
     await saveBgCache(remotePair.imgName);
    }else{
     summary.unchanged++;
     await saveBgCache(localPair.imgName);
    }
    continue;
   }
   summary.skippedInvalid++;
  }catch(e){
   summary.errors.push(`background-cache/${metaName}: ${e.message}`);
  }
 }
}

export async function syncSharedStateOnce({dataRoot,sharedDir,driveRoots,envDir,statCache}={}){
 const resolvedSharedDir=await resolveSharedStateDir({sharedDir,driveRoots,envDir});
 if(!resolvedSharedDir){
  return {
   ok:true,
   available:false,
   sharedDir:null,
   pushed:0,
   pulled:0,
   unchanged:0,
   skippedInvalid:0,
   errors:[],
   syncedAt:new Date().toISOString(),
  };
 }

 await mkdir(resolvedSharedDir,{recursive:true});
 const summary={
  ok:true,
  available:true,
  sharedDir:resolvedSharedDir,
  pushed:0,
  pulled:0,
  unchanged:0,
  skippedInvalid:0,
  errors:[],
  syncedAt:new Date().toISOString(),
 };

 // 1. Safe single JSON files (e.g. store conversion keywords DB).
 for(const fileName of SAFE_SINGLE_JSON_FILES){
  try{
   await syncSingleJsonPair(path.join(dataRoot,fileName),path.join(resolvedSharedDir,fileName),summary,statCache);
  }catch(e){
   summary.errors.push(`${fileName}: ${e.message}`);
  }
 }

 // 2. Flat safe JSON directories (edits, tags, photo mappings).
 for(const dirName of SAFE_JSON_DIRS){
  const localDir=path.join(dataRoot,dirName);
  const remoteDir=path.join(resolvedSharedDir,dirName);
  try{
   const [localNames,remoteNames]=await Promise.all([
    listMatchingNames(localDir,SAFE_JSON_NAME),
    listMatchingNames(remoteDir,SAFE_JSON_NAME),
   ]);
   const allNames=new Set([...localNames,...remoteNames]);
   for(const name of allNames){
    try{
     await syncSingleJsonPair(path.join(localDir,name),path.join(remoteDir,name),summary,statCache);
    }catch(e){
     summary.errors.push(`${dirName}/${name}: ${e.message}`);
    }
   }
  }catch(e){
   summary.errors.push(`${dirName}: ${e.message}`);
  }
 }

 // 3. Main photo selection (data/smartstore-details/<style>/main-selection.json).
 try{
  const localDetails=path.join(dataRoot,'smartstore-details');
  const remoteDetails=path.join(resolvedSharedDir,'smartstore-details');
  const [localStyles,remoteStyles]=await Promise.all([
   listStyleDirs(localDetails),
   listStyleDirs(remoteDetails),
  ]);
  const allStyles=new Set([...localStyles,...remoteStyles]);
  for(const style of allStyles){
   try{
    await syncSingleJsonPair(
     path.join(localDetails,style,'main-selection.json'),
     path.join(remoteDetails,style,'main-selection.json'),
     summary,
     statCache,
    );
   }catch(e){
    summary.errors.push(`smartstore-details/${style}/main-selection.json: ${e.message}`);
   }
  }
 }catch(e){
  summary.errors.push(`smartstore-details: ${e.message}`);
 }

 // 4. Reviewed background composite cache (data/background-cache/*.json + verified image).
 try{
  await syncBackgroundCacheDir(
   path.join(dataRoot,'background-cache'),
   path.join(resolvedSharedDir,'background-cache'),
   summary,
   statCache,
  );
 }catch(e){
  summary.errors.push(`background-cache: ${e.message}`);
 }

 summary.syncedAt=new Date().toISOString();
 return summary;
}

export function createSharedStateSync({dataRoot,intervalMs=30000,initialDelayMs=2000,sharedDir,driveRoots,envDir}={}){
 let timer=null,startupTimer=null,activePromise=null;
 const statCache=new Map();
 const state={
  available:false,
  running:false,
  sharedDir:null,
  lastSyncAt:null,
  lastResult:null,
  message:'작업상태 동기화 대기',
  error:null,
 };

 function formatMessage(result){
  if(!result.available)return '작업상태 공유 미연결 (로컬 단독 동작)';
  const total=(result.pushed||0)+(result.pulled||0)+(result.unchanged||0);
  const changed=[];
  if(result.pushed)changed.push(`올림 ${result.pushed}`);
  if(result.pulled)changed.push(`받음 ${result.pulled}`);
  const tail=changed.length?` (${changed.join(' · ')})`:'';
  const warn=result.errors?.length?` · 일부 건너뜀 ${result.errors.length}`:'';
  return `작업상태 공유 정상 · ${total}건${tail}${warn}`;
 }

 async function runNow(){
  if(activePromise)return activePromise;
  state.running=true;
  state.error=null;
  activePromise=(async()=>{
   try{
    const result=await syncSharedStateOnce({dataRoot,sharedDir,driveRoots,envDir,statCache});
    state.available=result.available;
    state.sharedDir=result.sharedDir;
    state.lastSyncAt=result.syncedAt;
    state.lastResult=result;
    state.message=formatMessage(result);
    state.error=result.errors?.length?result.errors[0]:null;
    return {...state};
   }catch(e){
    state.error=e?.message||'작업상태 동기화 오류';
    state.message='작업상태 동기화 일시 건너뜀 (로컬 정상 동작)';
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
