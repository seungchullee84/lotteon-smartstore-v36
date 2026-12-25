import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {access,readFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const exec=promisify(execFile);
const remote='https://github.com/seungchullee84/lotteon-smartstore-v36.git';
export async function isSyncPaused(root){
 try{await access(path.join(root,'data','sync-pause.lock'));return true;}catch{return false;}
}
export function publishable(file){
 if(/^research\/apparel-tags\/(?:source|index)\.json$/.test(file))return true;
 if(/^research\/official-benefits\/(?:manifest|shard-[0-9a-f])\.json$/.test(file))return true;
 if(/^public\/fonts\/Poppins-(?:(?:300|400|500|700)\.woff2|OFL\.txt)$/.test(file))return true;
 if(/^public\/smartstore-template\/(?:shipping-promo(?:-men|-women)?\.png|shipping-(?:top-strip|compare)-motion\.gif|benefits-store-reasons\.jpg)$/.test(file))return true;
 if(/^public\/smartstore-template\/(?:brand-intro-pair-(?:0[1-9]|10)\.jpg|brand-intro-variants\.json)$/.test(file))return true;
 if(/^public\/smartstore-template\/staff-(?:female-[12]|male-(?:manager|staff))\.jpg$/.test(file))return true;
 if(['giordano-official.png','giordano-logo-source.json','lotte-department-official.png','lotte-department-logo-source.json','store-discovery-men-2.jpg','store-discovery-men-3.jpg','store-discovery-men-4.jpg','store-discovery-women-2.jpg','store-discovery-women-3.jpg','store-discovery-women-4.jpg','store-discovery-men.jpg','store-discovery-women.jpg','store-discovery-unisex.jpg','store-discovery-sources.json','brand-intro.jpg','benefits.jpg','shipping.jpg','returns.jpg','store.jpg','GowunDodum-Regular.ttf'].some(name=>file==='public/smartstore-template/'+name))return true;
 if(file.includes('..')||file.includes('\\'))return false;
 if(['.gitignore','.gitattributes','.app-release.json','package.json','pnpm-lock.yaml'].includes(file))return true;
 if(['data/category-catalog-common.json','data/category-catalog-standard.json','data/category-crosswalk.json','data/category-matches.json','data/category-itemscout-verified.json','data/washing-icon-library.json','data/naver-season-peak-db.json','data/register-assistant-chat.json'].includes(file))return true;
 return /^(?:[^/.]+\.(?:mjs|js|md|ps1|cmd)|(?:public|test)\/(?:[^/]+\/)*[^/]+\.(?:mjs|js|html|css|md|svg))$/.test(file)&&!/(?:secret|credential|session|password|\.env)/i.test(file);
}
async function git(root,args){
 const r=await exec('git',args,{cwd:root,windowsHide:true,timeout:45000,maxBuffer:8000000,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'never'}});
 return r.stdout;
}
async function changed(root){
 const tracked=await git(root,['diff','--name-only','--no-renames','-z','HEAD']);
 const added=await git(root,['ls-files','--others','--exclude-standard','-z']);
 return [...new Set((tracked+added).split('\0').filter(Boolean))].filter(publishable).sort();
}
const sensitive=/(?:sk-(?:proj-)?[A-Za-z0-9_-]{30,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
async function hasTrackedChanges(root){
 const status=await git(root,['status','--porcelain','--untracked-files=no']);
 return status.trim().length>0;
}
async function isAncestor(root,ancestor,descendant){
 try{await git(root,['merge-base','--is-ancestor',ancestor,descendant]);return true;}catch{return false;}
}
async function readRefPackageVersion(root,ref){
 try{return JSON.parse(await git(root,['show',`${ref}:package.json`])).version||null;}catch{return null;}
}
export async function syncGithub(root,{expectedRemote=remote}={}){
 if((await git(root,['remote','get-url','origin'])).trim()!==expectedRemote)throw Error('설정된 GitHub 저장소가 다릅니다.');
 if((await git(root,['branch','--show-current'])).trim()!=='main')throw Error('main 브랜치에서만 자동 반영합니다.');
 const files=await changed(root);
 for(const file of files){
  let content;try{content=await readFile(path.join(root,file),'utf8');}catch(e){if(e.code==='ENOENT')continue;throw e;}
  if(sensitive.test(content))throw Error('인증 정보로 보이는 내용이 있어 자동 업로드를 중단했습니다.');
 }
 if(files.length){
  await git(root,['add','--all','--',...files]);
  const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
  await git(root,['commit','--only','-m',`Auto-sync project ${version}`,'--',...files]);
 }
 // Refresh the remote before reporting success: a freshly copied checkout can
 // have stale origin/main, especially after its remote URL has been changed.
 await git(root,['fetch','origin','main']);
 const localHead=(await git(root,['rev-parse','HEAD'])).trim();
 const remoteHead=(await git(root,['rev-parse','origin/main'])).trim();
 if(!(await isAncestor(root,'origin/main','HEAD'))){
  if(!files.length&&!(await hasTrackedChanges(root))&&(await isAncestor(root,'HEAD','origin/main'))){
   const behindList=(await git(root,['rev-list','HEAD..origin/main'])).trim().split('\n').filter(Boolean);
   const behindCount=behindList.length;
   const remoteVersion=await readRefPackageVersion(root,'origin/main');
   return {
    status:'update-available',
    sha:localHead,
    remoteSha:remoteHead,
    behindCount,
    remoteVersion,
    message:remoteVersion?`최신 버전 있음 (v${remoteVersion} · ${behindCount}건)`:`최신 버전 있음 (${behindCount}건)`,
   };
  }
  throw Error('GitHub에 다른 변경이 있습니다. 충돌 확인 후 다시 연결해 주세요.');
 }
 // Inspect every pending commit, including a previous failed push, before publishing.
 const commits=(await git(root,['rev-list','origin/main..HEAD'])).trim().split('\n').filter(Boolean);
 if(!commits.length)return {status:'synced',sha:localHead,remoteSha:remoteHead,behindCount:0,remoteVersion:null};
 for(const commit of commits){
  const paths=(await git(root,['diff-tree','--no-commit-id','--name-only','--no-renames','-r','-z',commit])).split('\0').filter(Boolean);
  if(paths.some(p=>!publishable(p)))throw Error('자동 반영 범위 밖의 파일이 커밋에 있어 업로드를 중단했습니다.');
  for(const file of paths){
   let content;try{content=await git(root,['show',commit+':'+file]);}catch{continue;}
   if(sensitive.test(content))throw Error('커밋에 인증 정보로 보이는 내용이 있어 업로드를 중단했습니다.');
  }
 }
 await git(root,['push','origin','HEAD:refs/heads/main']);
 const pushedHead=(await git(root,['rev-parse','HEAD'])).trim();
 return {status:'synced',sha:pushedHead,remoteSha:pushedHead,behindCount:0,remoteVersion:null,syncedAt:new Date().toISOString()};
}
export async function pullLatestFromGithub(root,{expectedRemote=remote}={}){
 if(await isSyncPaused(root))throw Error('AI 수정 작업 중에는 자동 업데이트를 실행할 수 없습니다.');
 if((await git(root,['remote','get-url','origin'])).trim()!==expectedRemote)throw Error('설정된 GitHub 저장소가 다릅니다.');
 if((await git(root,['branch','--show-current'])).trim()!=='main')throw Error('main 브랜치에서만 자동 업데이트합니다.');
 if(await hasTrackedChanges(root))throw Error('로컬에 저장되지 않은 수정이 있어 자동 업데이트를 건너뛰었습니다.');
 await git(root,['fetch','origin','main']);
 const localHead=(await git(root,['rev-parse','HEAD'])).trim();
 const remoteHead=(await git(root,['rev-parse','origin/main'])).trim();
 if(localHead===remoteHead){
  const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version||null;
  return {status:'up-to-date',updated:false,sha:localHead,remoteSha:remoteHead,version,depsChanged:false,message:'이미 최신 버전입니다.'};
 }
 if(!(await isAncestor(root,'HEAD','origin/main'))){
  throw Error('로컬에 아직 반영되지 않은 변경이 있어 자동 업데이트할 수 없습니다.');
 }
 let depsChanged=false;
 try{
  const oldPkg=JSON.parse(await git(root,['show','HEAD:package.json']));
  const newPkg=JSON.parse(await git(root,['show','origin/main:package.json']));
  depsChanged=JSON.stringify(oldPkg.dependencies||{})!==JSON.stringify(newPkg.dependencies||{});
 }catch{depsChanged=false;}
 await git(root,['pull','--ff-only','origin','main']);
 const nextHead=(await git(root,['rev-parse','HEAD'])).trim();
 const nextVersion=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version||null;
 return {
  status:'updated',
  updated:true,
  previousSha:localHead,
  sha:nextHead,
  remoteSha:remoteHead,
  version:nextVersion,
  depsChanged,
  message:nextVersion?`최신 버전(v${nextVersion})을 적용했습니다.`:'최신 버전을 적용했습니다.',
 };
}
export function startGithubSync(root,{beforeSync=async()=>{},onSynced=()=>{},interval=2000,quietMs=1000}={}){
 let busy=false,lastHash=null,changedAt=0,stopped=false;
 const state={status:'checking',message:'GitHub 연결 확인 중',behindCount:0,remoteSha:null,remoteVersion:null};
 async function waitIdle(timeoutMs=10000){
  const start=Date.now();
  while(busy&&Date.now()-start<timeoutMs)await new Promise(r=>setTimeout(r,60));
  if(busy)throw Error('GitHub 동기화 작업이 진행 중입니다. 잠시 후 다시 시도해 주세요.');
 }
 async function tick(){
  if(busy||stopped)return;busy=true;
  try{
   if(await isSyncPaused(root)){state.status='paused';state.message='AI 수정 작업 중 · 완료 후 GitHub에 자동 반영합니다.';return;}
   await beforeSync();
   const files=await changed(root);const hash=createHash('sha256');
   for(const file of files){hash.update(file);try{hash.update(await readFile(path.join(root,file)));}catch(e){if(e.code!=='ENOENT')throw e;hash.update('deleted');}}
   const digest=hash.digest('hex');
   if(digest!==lastHash){lastHash=digest;changedAt=Date.now();}
   if(files.length&&Date.now()-changedAt<quietMs){state.status='pending';state.message='수정 완료 후 GitHub에 자동 반영합니다.';return;}
   if(files.length||!['synced','update-available'].includes(state.status)){state.status='syncing';state.message='GitHub 반영 중';}
   const result=await syncGithub(root);
   if(result.status==='update-available'){
    Object.assign(state,result);
   }else{
    Object.assign(state,result,{message:'GitHub 반영 완료'});
    onSynced(state.sha);
   }
  }catch(e){state.status='error';state.message=e.message.startsWith('Command failed:')?'GitHub 반영 실패 — 네트워크 또는 Git 로그인을 확인해 주세요.':e.message;}
  finally{busy=false;}
 }
 async function checkNow(){
  await waitIdle();
  await tick();
  return {...state};
 }
 async function pullLatest(){
  await waitIdle();
  busy=true;
  try{
   state.status='syncing';state.message='최신 버전 받는 중…';
   const result=await pullLatestFromGithub(root);
   Object.assign(state,{
    status:'synced',
    sha:result.sha,
    remoteSha:result.remoteSha||result.sha,
    behindCount:0,
    remoteVersion:null,
    message:result.updated?'최신 버전 받기 완료 · 재시작 중':'GitHub 반영 완료',
   });
   return result;
  }catch(e){
   state.status='error';
   state.message=e.message.startsWith('Command failed:')?'자동 업데이트 실패 — 네트워크 또는 로컬 변경을 확인해 주세요.':e.message;
   throw e;
  }finally{busy=false;}
 }
 const timer=setInterval(tick,interval);timer.unref();void tick();
 return {state,checkNow,pullLatest,stop(){stopped=true;clearInterval(timer);}};
}
