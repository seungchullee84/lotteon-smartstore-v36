import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {access,readFile,writeFile,mkdir,mkdtemp,copyFile,readdir,rename,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {publishable,isSyncPaused} from './github-sync.mjs';
import {writeUpdateZip} from './mybox-zip.mjs';

const exec=promisify(execFile);
// The oldest verified portable bundle still in use. Include modules added
// after that bundle even if they have not changed in the latest release.
export const MYBOX_BASE='e9afe1b6cb345f4d22227af705fa51f6fddbe641';
const filename='최신업데이트.zip';
const versionInfoFilename='최신버전_안내.json';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const git=(root,args)=>exec('git',args,{cwd:root,windowsHide:true,timeout:45000,maxBuffer:32000000,encoding:'buffer'}).then(r=>r.stdout);

async function pathExists(target){
  try{await access(target);return true;}catch{return false;}
}

export async function resolveGdriveDeployDir(settings={}){
  const explicit=String(settings?.driveDir||process.env.GDRIVE_DEPLOY_DIR||'').trim();
  if(explicit)return explicit;
  const candidates=[
    'G:\\내 드라이브\\지오다노_상품등록기',
    'G:\\My Drive\\지오다노_상품등록기',
  ];
  for(const dir of candidates){
    if(await pathExists(dir))return dir;
  }
  const driveRoots=['G:\\내 드라이브','G:\\My Drive'];
  for(const driveRoot of driveRoots){
    if(await pathExists(driveRoot))return path.join(driveRoot,'지오다노_상품등록기');
  }
  return candidates[0];
}

export async function publishToGoogleDrive(request){
  const targetDir=await resolveGdriveDeployDir({driveDir:request.driveDir});
  const driveRoot=path.dirname(targetDir);
  if(!(await pathExists(targetDir))&&!(await pathExists(driveRoot))){
    throw Error('Google Drive 폴더를 찾지 못했습니다: '+targetDir+' (Google Drive 데스크톱 앱 연결을 확인해 주세요.)');
  }
  await mkdir(targetDir,{recursive:true});
  const destZip=path.join(targetDir,request.filename||filename);
  const tempZip=path.join(targetDir,`.${request.filename||filename}.${Date.now()}.tmp`);
  await copyFile(request.zipPath,tempZip);
  try{
    await rename(tempZip,destZip);
  }catch{
    await copyFile(tempZip,destZip);
    await unlink(tempZip).catch(()=>{});
  }
  const info={
    project:'giordano-lotte-register',
    channel:'google-drive',
    version:request.version||null,
    sourceCommit:request.sourceCommit,
    filename:request.filename||filename,
    driveDir:targetDir,
    deployedAt:new Date().toISOString(),
    fileCount:request.fileCount??null,
  };
  await writeFile(path.join(targetDir,versionInfoFilename),JSON.stringify(info,null,2),'utf8');
  return info;
}

export function updateFileAllowed(file){
  return publishable(file)&&!file.startsWith('test/')&&!/\.(?:md|cmd)$/.test(file)&&!['.gitignore','.gitattributes','mybox-apply-update.mjs','data/register-assistant-chat.json'].includes(file);
}

export async function buildMyboxUpdate(root,sha,{base=MYBOX_BASE,outputRoot=path.join(root,'data','mybox-deploy')}={}){
  if(!/^[a-f0-9]{40}$/.test(sha)||!/^[a-f0-9]{40}$/.test(base))throw Error('배포 커밋을 확인해 주세요.');
  await git(root,['merge-base','--is-ancestor',base,sha]);
  const oldPackage=JSON.parse(await git(root,['show',base+':package.json']));
  const newPackage=JSON.parse(await git(root,['show',sha+':package.json']));
  for(const key of ['dependencies','optionalDependencies','engines']){
    if(JSON.stringify(oldPackage[key])!==JSON.stringify(newPackage[key]))throw Error('실행 환경이 변경되어 통합 실행판을 새로 배포해야 합니다.');
  }
  await mkdir(outputRoot,{recursive:true});
  const stage=await mkdtemp(path.join(outputRoot,'package-'));
  const changed=(await git(root,['diff','--name-only','--no-renames','-z',base,sha])).toString('utf8').split('\0').filter(updateFileAllowed);
  const names=[...new Set([...changed,'package.json'])];
  const files=[],deleted=[];
  for(const file of names){
    let bytes;
    try{bytes=await git(root,['show',sha+':'+file]);}
    catch{await git(root,['cat-file','-e',sha+'^{commit}']);const present=(await git(root,['ls-tree','--name-only',sha,'--',file])).toString().trim();if(present)throw Error('배포 파일을 읽지 못했습니다: '+file);deleted.push(file);continue;}
    const output=path.join(stage,'app',file);
    await mkdir(path.dirname(output),{recursive:true});await writeFile(output,bytes);
    files.push({path:file,sha256:digest(bytes),bytes:bytes.length});
  }
  if(deleted.length)throw Error('파일 삭제가 필요한 변경은 통합 실행판으로 배포해 주세요.');
  const manifest={format:1,project:newPackage.name,baseCommit:base,sourceCommit:sha,minimumVersion:oldPackage.version,version:newPackage.version,builtAt:new Date().toISOString(),dependencies:newPackage.dependencies,files,deleted};
  await writeFile(path.join(outputRoot,sha+'.manifest.json'),JSON.stringify(manifest,null,2));
  await writeFile(path.join(stage,'업데이트 정보.json'),JSON.stringify(manifest,null,2));
  await copyFile(new URL('./mybox-apply-update.mjs',import.meta.url),path.join(stage,'mybox-apply-update.mjs'));
  const launcher=String.raw`@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
set "MYBOX_UPDATE_DIR=%~dp0"
set "MYBOX_UPDATE_TARGET=%~1"
if not defined MYBOX_UPDATE_TARGET if exist "%MYBOX_UPDATE_DIR%runtime\node.exe" if exist "%MYBOX_UPDATE_DIR%app\server.mjs" set "MYBOX_UPDATE_TARGET=%MYBOX_UPDATE_DIR:~0,-1%"
if defined MYBOX_UPDATE_TARGET (
  set "DIRECT_DIR=%MYBOX_UPDATE_TARGET%"
  if exist "%MYBOX_UPDATE_TARGET%\runtime\node.exe" (
    "%MYBOX_UPDATE_TARGET%\runtime\node.exe" "%MYBOX_UPDATE_DIR%mybox-apply-update.mjs" "%MYBOX_UPDATE_TARGET%"
    set "UPDATE_EXIT=%errorlevel%"
    pause
    exit /b %UPDATE_EXIT%
  )
)
powershell.exe -NoProfile -STA -Command "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $target=$env:MYBOX_UPDATE_TARGET; if(!$target){Add-Type -AssemblyName System.Windows.Forms; $d=New-Object Windows.Forms.OpenFileDialog; $d.Title='기존 상품등록기.exe 또는 상품등록기_실행.cmd 선택'; $d.Filter='상품등록기 실행 파일 (상품등록기.exe;상품등록기_실행.cmd)|상품등록기.exe;상품등록기_실행.cmd|모든 파일 (*.*)|*.*'; if($d.ShowDialog() -ne 'OK'){exit 0}; $target=$d.FileName}; $dir=if(Test-Path -LiteralPath $target -PathType Container){$target}else{[IO.Path]::GetDirectoryName($target)}; $node=Join-Path $dir 'runtime\node.exe'; if(!(Test-Path -LiteralPath $node -PathType Leaf)){Write-Error '기존 상품등록기 폴더 안의 상품등록기.exe 또는 상품등록기_실행.cmd를 선택해 주세요.'; exit 1}; & $node (Join-Path $env:MYBOX_UPDATE_DIR 'mybox-apply-update.mjs') $target; exit $LASTEXITCODE"
set "UPDATE_EXIT=%errorlevel%"
pause
exit /b %UPDATE_EXIT%
`;
  await writeFile(path.join(stage,'업데이트 적용.cmd'),launcher.replace(/\r?\n/g,'\r\n'));
  await writeFile(path.join(stage,'복사경로.txt'),'등록기 종료 → 압축 풀기 → 업데이트 적용.cmd 실행 → 기존 상품등록기.exe(또는 상품등록기_실행.cmd) 선택 → 완료 버전 확인 → 등록기 다시 실행\r\n\r\n(보안 경고로 선택창이 안 뜨면 기존 상품등록기 폴더를 업데이트 적용.cmd 위에 끌어다 놓거나, 압축의 app 안 파일을 기존 폴더의 app 안에 덮어쓰세요.)\r\n배포 경로: Google Drive (지오다노_상품등록기)\r\n적용 대상: '+oldPackage.version+' 이후의 호환 Windows 통합 실행판\r\n업데이트 버전: '+newPackage.version+' / '+sha.slice(0,8)+'\r\n','utf8');
  const temporary=path.join(outputRoot,sha+'.zip');
  const entries=[];
  async function walk(directory){for(const entry of await readdir(directory,{withFileTypes:true})){const file=path.join(directory,entry.name);if(entry.isDirectory())await walk(file);else entries.push({name:path.relative(stage,file).replaceAll('\\','/'),bytes:await readFile(file)});}}
  await walk(stage);await writeUpdateZip(temporary,entries);
  return {manifest,stage,zipPath:temporary};
}

export async function createGdriveDeployment(root,{publish,build=buildMyboxUpdate,check,isBusy=()=>false,delayMs=15000,base=MYBOX_BASE}={}){
  const home=path.join(root,'data','mybox-deploy');await mkdir(home,{recursive:true});
  const settingsFile=path.join(home,'settings.json'),statusFile=path.join(home,'status.json');
  const load=async file=>{try{return JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));}catch(e){if(e.code!=='ENOENT')throw e;return {};}};
  let settings=await load(settingsFile),saved=await load(statusFile),pending=null,running=false,timer,stopped=false,attemptedSha=null,activeSha=null;
  const resolvedDir=await resolveGdriveDeployDir(settings);
  // Google Drive 폴더가 이미 존재하고 settings.json이 아직 없으면 기본 ON으로 자동 활성화 (테스트 환경 등 폴더가 없으면 기본 OFF)
  const defaultEnabled=typeof settings.enabled==='boolean'?settings.enabled:(await pathExists(resolvedDir));
  const state={
    enabled:defaultEnabled,
    provider:'google-drive',
    driveDir:resolvedDir,
    status:'idle',
    message:defaultEnabled?'GitHub 반영 후 Google Drive 자동배포 대기':'Google Drive 자동배포 꺼짐',
    lastSuccess:saved.lastSuccess||null,
  };
  const persist=()=>writeFile(statusFile,JSON.stringify({lastSuccess:state.lastSuccess},null,2));
  async function validate(sha){
    if(await isSyncPaused(root))throw Error('AI 수정 작업 중이어서 배포를 잠시 대기합니다.');
    if((await git(root,['rev-parse','HEAD'])).toString().trim()!==sha)throw Error('새 수정이 있어 다음 GitHub 반영을 기다립니다.');
    if((await git(root,['status','--porcelain','--untracked-files=no'])).length)throw Error('수정 중인 파일이 있어 배포를 보류합니다.');
  }
  const runChecks=check||(()=>exec(process.execPath,['--test','test/product.test.mjs','test/color-options.test.mjs','test/mybox-deploy.test.mjs'],{cwd:root,windowsHide:true,timeout:180000,maxBuffer:4000000}));
  const upload=publish||publishToGoogleDrive;
  async function drain(){
    if(running||stopped||!state.enabled||!pending)return;
    if(isBusy()||await isSyncPaused(root)){
      state.status='pending';state.message=await isSyncPaused(root)?'AI 수정 작업 완료 후 Google Drive에 배포합니다.':'상품 작업이 끝나면 Google Drive에 배포합니다.';
      clearTimeout(timer);timer=setTimeout(drain,delayMs);timer.unref();return;
    }
    running=true;const sha=pending;pending=null;activeSha=sha;attemptedSha=sha;
    try{
      state.status='testing';state.message='Google Drive 배포 전 테스트 중';
      await validate(sha);await runChecks();await validate(sha);
      if(pending&&pending!==sha)return;
      if(isBusy()){pending||=sha;state.status='pending';state.message='상품 작업이 끝나면 Google Drive에 배포합니다.';return;}
      state.status='packing';state.message='누적 업데이트 파일 생성 중';
      const built=await build(root,sha,{base,outputRoot:home});
      await validate(sha);if(pending&&pending!==sha)return;
      if(stopped||!state.enabled)return;
      const fixed=path.join(home,filename);await copyFile(built.zipPath,fixed);
      state.status='uploading';state.message='Google Drive 최신 업데이트 반영 중';
      const latestSettings=await load(settingsFile);
      const driveDir=await resolveGdriveDeployDir(latestSettings);
      state.driveDir=driveDir;
      await upload({
        zipPath:fixed,
        sourceCommit:sha,
        filename,
        driveDir,
        version:built.manifest.version,
        fileCount:built.manifest.files?.length??null,
      });
      state.lastSuccess={sha,version:built.manifest.version,at:new Date().toISOString(),filename,driveDir};
      await persist();state.status='synced';state.message='Google Drive 최신 업데이트 반영 완료';
    }catch(error){state.status='error';state.message=error.message.startsWith('Command failed:')?'Google Drive 자동배포 실패 · 테스트 또는 드라이브 연결을 확인해 주세요.':error.message;}
    finally{running=false;activeSha=null;if(pending&&!stopped&&state.enabled){clearTimeout(timer);timer=setTimeout(drain,delayMs);timer.unref();}}
  }
  function schedule(sha,{force=false}={}){
    if(!state.enabled||stopped||!sha||!force&&(sha===state.lastSuccess?.sha||sha===pending||sha===activeSha||sha===attemptedSha))return;
    pending=sha;clearTimeout(timer);timer=setTimeout(drain,delayMs);timer.unref();
    if(!running){state.status='pending';state.message='수정이 안정되면 Google Drive에 자동배포합니다.';}
  }
  return {
    state,
    schedule,
    async runNow(sha){
      if(running)throw Error('Google Drive 배포가 진행 중입니다.');
      const targetSha=sha||(await git(root,['rev-parse','HEAD'])).toString().trim();
      pending=targetSha;clearTimeout(timer);await drain();return {...state};
    },
    async configure(enabled,driveDir){
      if(typeof enabled!=='boolean')throw Error('자동배포 설정을 확인해 주세요.');
      settings={...settings,enabled,...(driveDir?{driveDir:String(driveDir).trim()}:{})};
      await writeFile(settingsFile,JSON.stringify(settings,null,2));
      state.enabled=enabled;
      state.driveDir=await resolveGdriveDeployDir(settings);
      if(!enabled){pending=null;clearTimeout(timer);state.message=running?'현재 배포가 끝나면 자동배포를 중지합니다.':'Google Drive 자동배포 꺼짐';}
      else{state.message='GitHub 반영 후 Google Drive 자동배포 대기';}
      return {...state};
    },
    stop(){stopped=true;clearTimeout(timer);},
  };
}

export const createMyboxDeployment=createGdriveDeployment;
