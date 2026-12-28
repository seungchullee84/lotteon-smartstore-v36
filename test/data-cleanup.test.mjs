import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,utimes,rm,access} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {runDataCleanupOnce,createDataCleanup} from '../data-cleanup.mjs';

async function exists(p){try{await access(p);return true;}catch{return false;}}
async function setAgeHours(targetPath,hoursAgo,nowMs){
 const t=new Date(nowMs-hoursAgo*60*60*1000);
 await utimes(targetPath,t,t);
}

test('오래된 임시 배포본·중복 스냅샷만 정리하고 최신 스냅샷·활성 폴더·smartstore-details·설정은 100% 보존한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'data-cleanup-test-'));
 const nowMs=Date.parse('2026-12-15T12:00:00.000Z');
 try{
  // 1. mybox-deploy 임시 패키지 4개 + settings/status
  const deployDir=path.join(tmp,'mybox-deploy');
  await mkdir(deployDir,{recursive:true});
  await writeFile(path.join(deployDir,'settings.json'),'{"enabled":true}');
  const activeSha='a'.repeat(40);
  await writeFile(path.join(deployDir,'status.json'),JSON.stringify({lastSuccess:{sourceCommit:activeSha}}));

  for(const [name,ageH] of [['package-new1',2],['package-new2',3],['package-old1',10],['package-old2',20]]){
   const p=path.join(deployDir,name);
   await mkdir(p,{recursive:true});
   await writeFile(path.join(p,'app.zip'),Buffer.alloc(2048,1));
   await setAgeHours(p,ageH,nowMs);
  }
  await writeFile(path.join(deployDir,`${activeSha}.manifest.json`),'{}');
  await setAgeHours(path.join(deployDir,`${activeSha}.manifest.json`),50,nowMs);
  const oldSha='b'.repeat(40);
  for(const [i,ageH] of [[1,2],[2,3],[3,4]]){
   const s=String(i).repeat(40);
   const f=path.join(deployDir,`${s}.manifest.json`);
   await writeFile(f,'{}');
   await setAgeHours(f,ageH,nowMs);
  }
  const oldManifest=path.join(deployDir,`${oldSha}.manifest.json`);
  await writeFile(oldManifest,'{}');
  await setAgeHours(oldManifest,40,nowMs);

  // 2. 중복 수집 스냅샷: 375908 3개(최신 1개 + 활성 1개 + 오래된 1개)
  const snapNewest=path.join(tmp,'375908-2026-12-15T05-00-00-000Z');
  const snapActive=path.join(tmp,'375908-2026-12-14T05-00-00-000Z');
  const snapOld=path.join(tmp,'375908-2026-12-13T05-00-00-000Z');
  for(const [dir,ageH] of [[snapNewest,7],[snapActive,31],[snapOld,55]]){
   await mkdir(dir,{recursive:true});
   await writeFile(path.join(dir,'main.jpg'),Buffer.alloc(4096,2));
   await setAgeHours(dir,ageH,nowMs);
  }

  // 3. 절대 보호 영역: smartstore-details, product-edits, background-cache, settings
  await mkdir(path.join(tmp,'smartstore-details','375908','trusted'),{recursive:true});
  await writeFile(path.join(tmp,'smartstore-details','375908','trusted','keep.jpg'),Buffer.alloc(4096,3));
  await writeFile(path.join(tmp,'smartstore-details','375908','draft.json'),'{"keep":true}');
  await mkdir(path.join(tmp,'product-edits'),{recursive:true});
  await writeFile(path.join(tmp,'product-edits','375908.json'),'{"keep":true}');
  await writeFile(path.join(tmp,'naver-searchad-settings.json'),'{"secret":true}');

  const res=await runDataCleanupOnce({dataRoot:tmp,activeFolder:snapActive,nowMs});
  assert.equal(res.errors.length,0);
  // 삭제 대상: package-old1, package-old2, oldSha.manifest.json, snapOld (총 4개)
  assert.equal(res.removedCount,4);
  assert.ok(res.freedBytes>=8192);

  // 삭제 확인
  assert.equal(await exists(path.join(deployDir,'package-old1')),false);
  assert.equal(await exists(path.join(deployDir,'package-old2')),false);
  assert.equal(await exists(oldManifest),false);
  assert.equal(await exists(snapOld),false);

  // 보존 확인
  assert.equal(await exists(path.join(deployDir,'settings.json')),true);
  assert.equal(await exists(path.join(deployDir,'status.json')),true);
  assert.equal(await exists(path.join(deployDir,'package-new1')),true);
  assert.equal(await exists(path.join(deployDir,'package-new2')),true);
  assert.equal(await exists(path.join(deployDir,`${activeSha}.manifest.json`)),true);
  assert.equal(await exists(snapNewest),true);
  assert.equal(await exists(snapActive),true);
  assert.equal(await exists(path.join(tmp,'smartstore-details','375908','trusted','keep.jpg')),true);
  assert.equal(await exists(path.join(tmp,'smartstore-details','375908','draft.json')),true);
  assert.equal(await exists(path.join(tmp,'product-edits','375908.json')),true);
  assert.equal(await exists(path.join(tmp,'naver-searchad-settings.json')),true);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

test('진행 중(running) background-job과 작업 중(isBusy=true) 상태에서는 정리를 건너뛴다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'data-cleanup-busy-'));
 const nowMs=Date.parse('2026-12-15T12:00:00.000Z');
 try{
  const jobRun=path.join(tmp,'background-jobs','job-active');
  const jobDone=path.join(tmp,'background-jobs','job-done');
  await mkdir(jobRun,{recursive:true});
  await mkdir(jobDone,{recursive:true});
  await writeFile(path.join(jobRun,'job.json'),'{"status":"running"}');
  await writeFile(path.join(jobDone,'job.json'),'{"status":"done"}');
  await setAgeHours(jobRun,100,nowMs);
  await setAgeHours(jobDone,100,nowMs);

  // isBusy=true이면 건너뜀
  const cleaner=createDataCleanup({dataRoot:tmp,isBusy:()=>true,intervalMs:0});
  const busyRes=await cleaner.runNow();
  assert.equal(busyRes.skippedBusy,true);
  assert.equal(await exists(jobDone),true);

  // 직접 정리 시 done 작업만 정리, running 작업은 보존
  const res=await runDataCleanupOnce({dataRoot:tmp,nowMs});
  assert.equal(await exists(jobRun),true);
  assert.equal(await exists(jobDone),false);
  assert.equal(res.counts.backgroundJobs,1);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

test('구 40자리 SHA 배포 ZIP과 24시간 초과 smartstore-auto 임시 폴더만 정리하고 최신업데이트.zip과 활성 폴더는 보존한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'data-cleanup-sha-auto-'));
 const nowMs=Date.parse('2026-12-27T12:00:00.000Z');
 try{
  const deployDir=path.join(tmp,'mybox-deploy');
  await mkdir(deployDir,{recursive:true});
  const activeSha='c'.repeat(40);
  await writeFile(path.join(deployDir,'status.json'),JSON.stringify({lastSuccess:{sourceCommit:activeSha}}));
  await writeFile(path.join(deployDir,'최신업데이트.zip'),Buffer.alloc(1024,9));
  await setAgeHours(path.join(deployDir,'최신업데이트.zip'),72,nowMs);

  // 보호 SHA zip + 최신 2개 zip + 오래된 2개 zip
  const protectedZip=path.join(deployDir,`${activeSha}.zip`);
  await writeFile(protectedZip,Buffer.alloc(1024,1));
  await setAgeHours(protectedZip,72,nowMs);
  for(const [hex,ageH] of [['1',2],['2',3],['3',30],['4',40]]){
   const z=path.join(deployDir,`${hex.repeat(40)}.zip`);
   await writeFile(z,Buffer.alloc(2048,2));
   await setAgeHours(z,ageH,nowMs);
  }

  // smartstore-auto 임시 폴더: 오래된 1개(삭제), 최근 2시간 1개(보존), 활성 1개(보존)
  const autoOld=path.join(tmp,'smartstore-auto-1000001');
  const autoFresh=path.join(tmp,'smartstore-auto-1000002');
  const autoActive=path.join(tmp,'smartstore-auto-1000003');
  for(const [dir,ageH] of [[autoOld,48],[autoFresh,2],[autoActive,72]]){
   await mkdir(dir,{recursive:true});
   await writeFile(path.join(dir,'detail.png'),Buffer.alloc(4096,3));
   await setAgeHours(dir,ageH,nowMs);
  }

  const res=await runDataCleanupOnce({dataRoot:tmp,activeFolder:autoActive,nowMs});
  assert.equal(res.errors.length,0);
  assert.equal(res.counts.deployTemp,2);
  assert.equal(res.counts.smartstoreAutoTemp,1);

  // 삭제 확인
  assert.equal(await exists(path.join(deployDir,`${'3'.repeat(40)}.zip`)),false);
  assert.equal(await exists(path.join(deployDir,`${'4'.repeat(40)}.zip`)),false);
  assert.equal(await exists(autoOld),false);

  // 보존 확인
  assert.equal(await exists(path.join(deployDir,'최신업데이트.zip')),true);
  assert.equal(await exists(protectedZip),true);
  assert.equal(await exists(path.join(deployDir,`${'1'.repeat(40)}.zip`)),true);
  assert.equal(await exists(path.join(deployDir,`${'2'.repeat(40)}.zip`)),true);
  assert.equal(await exists(autoFresh),true);
  assert.equal(await exists(autoActive),true);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});
