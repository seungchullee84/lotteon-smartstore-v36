import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {isAllowedHostName,isAllowedRequestHost,isAllowedPostOrigin,isTailscaleIp} from '../network-access.mjs';
import {publishToGoogleDrive} from '../mybox-deploy.mjs';
import {isSyncPaused} from '../github-sync.mjs';
import {createAssistantQueueStore} from '../assistant-queue.mjs';

test('모바일 원격 호스트 검사: 로컬·Wi-Fi·Tailscale만 허용하고 외부 공인 IP 차단',()=>{
  assert.equal(isTailscaleIp('100.88.12.34'),true);
  assert.equal(isTailscaleIp('192.168.0.10'),false);
  assert.equal(isAllowedHostName('127.0.0.1'),true);
  assert.equal(isAllowedHostName('localhost'),true);
  assert.equal(isAllowedHostName('192.168.1.25'),true);
  assert.equal(isAllowedHostName('100.101.202.5'),true);
  assert.equal(isAllowedHostName('my-pc.tailnet-abc.ts.net'),true);
  assert.equal(isAllowedHostName('8.8.8.8'),false);
  assert.equal(isAllowedHostName('evil.example.com'),false);

  assert.equal(isAllowedRequestHost('100.101.202.5:58080',58080),true);
  assert.equal(isAllowedRequestHost('desktop-6ccrn4d.tailbd087c.ts.net:8444',58080),true);
  assert.equal(isAllowedRequestHost('100.101.202.5:9999',58080),false);
  assert.equal(isAllowedRequestHost('8.8.8.8:58080',58080),false);

  assert.equal(isAllowedPostOrigin('http://100.101.202.5:58080','100.101.202.5:58080'),true);
  assert.equal(isAllowedPostOrigin('https://desktop-6ccrn4d.tailbd087c.ts.net:8444','127.0.0.1:58080'),true);
  assert.equal(isAllowedPostOrigin('http://evil.example.com','100.101.202.5:58080'),false);
});

test('Google Drive 직접 배포는 최신업데이트.zip과 버전 안내 JSON을 안전하게 저장한다',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'gdrive-deploy-test-'));
  try{
    const srcZip=path.join(root,'built.zip');
    const driveDir=path.join(root,'drive','지오다노_상품등록기');
    await mkdir(path.dirname(driveDir),{recursive:true});
    await writeFile(srcZip,'PK\x03\x04dummy-zip');

    const info=await publishToGoogleDrive({
      zipPath:srcZip,
      sourceCommit:'a'.repeat(40),
      filename:'최신업데이트.zip',
      driveDir,
      version:'0.1519.0',
      fileCount:12,
    });
    assert.equal(info.channel,'google-drive');
    assert.equal(await readFile(path.join(driveDir,'최신업데이트.zip'),'utf8'),'PK\x03\x04dummy-zip');
    const savedInfo=JSON.parse(await readFile(path.join(driveDir,'최신버전_안내.json'),'utf8'));
    assert.equal(savedInfo.version,'0.1519.0');
    assert.equal(savedInfo.sourceCommit,'a'.repeat(40));
  }finally{
    await rm(root,{recursive:true,force:true});
  }
});

test('AI 수정 요청 대기열 A안(계획→승인→실행) 및 자동배포 일시정지 락 동작',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'assistant-queue-test-'));
  try{
    const dataRoot=path.join(root,'data');
    const store=createAssistantQueueStore(dataRoot);
    assert.equal(await isSyncPaused(root),false);
    await store.setSyncPaused(true,'테스트 수정 중');
    assert.equal(await isSyncPaused(root),true);
    await store.setSyncPaused(false);
    assert.equal(await isSyncPaused(root),false);

    const req1=await store.enqueueRequest({text:'버튼 글씨 키워줘',context:{channel:'smartstore',style:'375908'}});
    assert.equal(req1.job.phase,'plan');
    assert.equal(req1.job.status,'pending');

    const approved=await store.approvePlan(req1.job.id);
    assert.equal(approved.job.phase,'execute');
    assert.equal(approved.job.planJobId,req1.job.id);

    const req2=await store.enqueueRequest({text:'취소할 요청'});
    await store.cancelPlan(req2.job.id);
    const st=await store.getState();
    assert.ok(st.messages.some(m=>m.kind==='system'&&m.text.includes('취소')));

    const bg=await store.enqueueBackgroundJob({jobId:'abcdef123456',style:'375912',key:'main',sourcePath:'C:\\temp\\main.jpg',prompt:'test'});
    assert.equal(bg.job.type,'background-composite');
    assert.equal(bg.job.status,'pending');
    const cancelled=await store.cancelBackgroundJob('abcdef123456');
    assert.equal(cancelled.cancelled,true);
  }finally{
    await rm(root,{recursive:true,force:true});
  }
});

test('신규 프론트엔드 스크립트에 구문 오류가 없음',async()=>{
  for(const file of ['mybox-deploy.js','remote-browser.js','assistant-chat.js']){
    const js=await readFile(new URL('../public/'+file,import.meta.url),'utf8');
    assert.doesNotThrow(()=>new vm.Script(js),file);
  }
});
