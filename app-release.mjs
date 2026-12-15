import {readdir,readFile,writeFile,rename,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

const ignored=new Set(['data','node_modules','.git','.codex','research','runtime-browsers','exports']);
export function formatReleaseDate(value){
 const parts=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value));
 const p=Object.fromEntries(parts.map(v=>[v.type,v.value]));
 return `${p.year}.${p.month}.${p.day} (${p.weekday}) ${p.hour}:${p.minute}`;
}
function parseMinorVersion(versionText){
 const m=String(versionText||'').match(/^0\.(\d+)\.0$/);
 return m?Number(m[1]):0;
}
async function fingerprint(root,cache){
 const files=[];
 async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){
  if(entry.name.startsWith('.')||entry.name.startsWith('node_modules-')||ignored.has(entry.name))continue;
  const file=path.join(dir,entry.name);
  if(entry.isDirectory())await walk(file);
  else if(entry.isFile()&&/\.(mjs|js|json|html|css|ps1|cmd|md|yaml)$/.test(entry.name))files.push(file);
 }}
 await walk(root);
 const hash=createHash('sha256');let modified=0;
 const entries=await Promise.all(files.sort().map(async file=>{
  const info=await stat(file),signature=[info.size,info.mtimeMs,info.ctimeMs].join(':');
  let entry=cache.get(file);
  if(entry?.signature!==signature){let bytes=await readFile(file);if(file===path.join(root,'package.json')){const p=JSON.parse(bytes);delete p.version;bytes=JSON.stringify(p);}entry={signature,bytes};cache.set(file,entry);}
  return {file,bytes:entry.bytes,modified:info.mtimeMs};
 }));
 const present=new Set(files);for(const file of cache.keys())if(!present.has(file))cache.delete(file);
 for(const {file,bytes,modified:mtime} of entries){
  hash.update(path.relative(root,file).replaceAll('\\','/'));hash.update('\0');hash.update(bytes);hash.update('\0');
  modified=Math.max(modified,mtime);
 }
 return {hash:hash.digest('hex'),modified};
}
export function createReleaseTracker(root,{interval=5000,initialVersion=39,portable=false}={}){
 const file=path.join(root,'.app-release.json'),fingerprints=new Map();let cached=null,nextCheck=0,inflight=null;
 if(portable)return {async get(){
  cached??=JSON.parse(await readFile(file,'utf8'));
  return {...cached,displayDate:formatReleaseDate(cached.updatedAt)};
 }};
 async function check(){
  let disk=null;
  try{disk=JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const packagePath=path.join(root,'package.json');
  const pkg=JSON.parse(await readFile(packagePath,'utf8'));
  const pkgVersion=parseMinorVersion(pkg.version);
  const current=await fingerprint(root,fingerprints);

  // 다른 PC에서 git pull/merge로 최신화된 경우 디스크 버전이 더 높고 해시가 일치하면 그대로 채택(버전 역행 방지)
  const highestKnown=Math.max(Number(cached?.version)||0,Number(disk?.version)||0,pkgVersion);
  if(disk&&disk.hash===current.hash&&Number(disk.version)>=highestKnown){
   cached=disk;
  }else if(cached&&cached.hash===current.hash&&Number(cached.version)>=highestKnown){
   // 변동 없음
  }else{
   const nextVersion=highestKnown>0?highestKnown+1:initialVersion;
   cached={version:nextVersion,updatedAt:new Date(current.modified||Date.now()).toISOString(),hash:current.hash};
   const temporary=file+'.tmp';await writeFile(temporary,JSON.stringify(cached,null,2));await rename(temporary,file);
  }
  if(pkg.version!==`0.${cached.version}.0`){pkg.version=`0.${cached.version}.0`;await writeFile(packagePath,JSON.stringify(pkg,null,2)+'\n');}
  nextCheck=Date.now()+interval;
  return {...cached,displayDate:formatReleaseDate(cached.updatedAt)};
 }
 return {async get(){
  if(inflight)return inflight;
  if(cached&&Date.now()<nextCheck)return {...cached,displayDate:formatReleaseDate(cached.updatedAt)};
  inflight=check();try{return await inflight;}finally{inflight=null;}
 }};
}
