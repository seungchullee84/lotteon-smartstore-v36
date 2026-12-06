import fs from 'node:fs';
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';

export function assistantPaths(dataRoot){
  return {
    chatFile:path.join(dataRoot,'register-assistant-chat.json'),
    queueFile:path.join(dataRoot,'register-assistant-queue.json'),
    heartbeatFile:path.join(dataRoot,'register-watcher-heartbeat.json'),
    ownerFile:path.join(dataRoot,'register-watcher-owner.json'),
    syncPauseLock:path.join(dataRoot,'sync-pause.lock'),
  };
}

async function readJsonSafe(file,fallback){
  try{
    return JSON.parse(await readFile(file,'utf8'));
  }catch{
    return fallback;
  }
}

export function createAssistantQueueStore(dataRoot){
  const paths=assistantPaths(dataRoot);

  async function ensureDir(){
    await mkdir(dataRoot,{recursive:true});
  }

  async function getListenerStatus(){
    const hb=await readJsonSafe(paths.heartbeatFile,null);
    const now=Date.now();
    const updatedAt=Number(hb?.updatedAt||0);
    const connected=!!(hb?.alive&&updatedAt&&(now-updatedAt)<15000);
    const syncPaused=fs.existsSync(paths.syncPauseLock);
    return {
      connected,
      pid:hb?.pid||null,
      updatedAt:updatedAt?new Date(updatedAt).toISOString():null,
      syncPaused,
      approvalMode:'plan-first',
      message:connected?'Antigravity 리스너 연결됨 (0.04초 즉시 응답)':'리스너 대기 중 · Antigravity에서 상품등록기 리스너를 켜 주세요.',
    };
  }

  async function loadChat(){
    const data=await readJsonSafe(paths.chatFile,{messages:[]});
    return Array.isArray(data.messages)?data.messages:[];
  }

  async function saveChat(messages){
    await ensureDir();
    await writeFile(paths.chatFile,JSON.stringify({messages:messages.slice(-120)},null,2),'utf8');
  }

  async function loadQueue(){
    const data=await readJsonSafe(paths.queueFile,{jobs:[]});
    return Array.isArray(data.jobs)?data.jobs:[];
  }

  async function saveQueue(jobs){
    await ensureDir();
    await writeFile(paths.queueFile,JSON.stringify({jobs:jobs.slice(-40)},null,2),'utf8');
  }

  async function getState(){
    const [listener,messages,jobs]=await Promise.all([getListenerStatus(),loadChat(),loadQueue()]);
    const activeJob=[...jobs].reverse().find(j=>['pending','running'].includes(j.status))||null;
    const latestPlan=[...jobs].reverse().find(j=>j.status==='awaiting_approval')||null;
    return {listener,messages,activeJob,latestPlan,jobs:jobs.slice(-15)};
  }

  async function enqueueRequest({text,context={},phase='plan',planJobId=null}){
    const cleanText=String(text||'').trim();
    if(!cleanText)throw Error('수정 요청 내용을 입력해 주세요.');
    if(cleanText.length>4000)throw Error('요청 내용이 너무 깁니다. 4,000자 이내로 입력해 주세요.');
    const now=new Date().toISOString();
    const id=`reg-${Date.now()}-${randomBytes(3).toString('hex')}`;
    const messages=await loadChat();
    const jobs=await loadQueue();

    const userMsg={
      id:`msg-${Date.now()}-${randomBytes(2).toString('hex')}`,
      role:'user',
      kind:phase==='execute'?'approval':'request',
      text:cleanText,
      jobId:id,
      planJobId:planJobId||null,
      context:{
        channel:context.channel||null,
        style:context.style||null,
        phase:context.phase||null,
        error:context.error?String(context.error).slice(0,800):null,
        recentLogs:Array.isArray(context.recentLogs)?context.recentLogs.slice(-12):[],
      },
      createdAt:now,
    };
    messages.push(userMsg);

    const job={
      id,
      type:'register-edit',
      phase, // 'plan' (A안: 계획 먼저 제안) | 'execute' (승인 후 실제 수정)
      planJobId:planJobId||null,
      status:'pending',
      text:cleanText,
      context:userMsg.context,
      logs:[phase==='execute'?'✅ 사용자 승인 접수 · Antigravity 리스너 실행 대기 중...':'📝 수정 요청 접수 · Antigravity 리스너가 계획을 준비할 대기 중...'],
      createdAt:now,
      updatedAt:now,
    };
    jobs.push(job);

    await Promise.all([saveChat(messages),saveQueue(jobs)]);
    return {job,message:userMsg};
  }

  async function approvePlan(planJobId,extraNote=''){
    const jobs=await loadQueue();
    const target=jobs.find(j=>j.id===planJobId);
    if(!target)throw Error('승인할 수정 계획 작업을 찾지 못했습니다.');
    if(target.status==='approved'||target.status==='done')throw Error('이미 승인되었거나 완료된 계획입니다.');
    target.status='approved';
    target.approvedAt=new Date().toISOString();
    target.updatedAt=target.approvedAt;
    await saveQueue(jobs);

    const messages=await loadChat();
    for(const msg of messages){
      if(msg.jobId===planJobId&&msg.kind==='plan'){
        msg.planStatus='approved';
      }
    }
    await saveChat(messages);

    const approvalText=extraNote.trim()
      ?`계획 승인 (${planJobId}): ${extraNote.trim()}`
      :`✅ 제안된 수정 계획(${planJobId})을 승인합니다. 계획대로 수정 및 테스트를 진행해 주세요.`;
    return enqueueRequest({
      text:approvalText,
      context:target.context||{},
      phase:'execute',
      planJobId,
    });
  }

  async function cancelPlan(planJobId){
    const jobs=await loadQueue();
    const target=jobs.find(j=>j.id===planJobId);
    if(target){
      target.status='cancelled';
      target.updatedAt=new Date().toISOString();
      await saveQueue(jobs);
    }
    const messages=await loadChat();
    for(const msg of messages){
      if(msg.jobId===planJobId&&msg.kind==='plan'){
        msg.planStatus='cancelled';
      }
    }
    messages.push({
      id:`msg-${Date.now()}-${randomBytes(2).toString('hex')}`,
      role:'system',
      kind:'system',
      text:'❌ 수정 계획을 취소했습니다. 다른 요청이 있으면 새로 입력해 주세요.',
      jobId:planJobId,
      createdAt:new Date().toISOString(),
    });
    await saveChat(messages);
    return {ok:true};
  }

  async function enqueueBackgroundJob({jobId,style,key,sourcePath,prompt}){
    if(!jobId||!sourcePath)throw Error('배경 합성 요청 정보가 부족합니다.');
    const now=new Date().toISOString();
    const jobs=await loadQueue();
    const job={
      id:`bg-${jobId}`,
      type:'background-composite',
      phase:'execute',
      jobId,
      style:style||null,
      key:key||'main',
      sourcePath,
      prompt:prompt||'',
      status:'pending',
      text:`품번 ${style||''} (${key||'main'}) 대표이미지 배경 늘리기·합성 요청`,
      logs:['🎨 배경 늘리기·합성 요청 접수 · Antigravity가 대표이미지를 확인하는 중...'],
      createdAt:now,
      updatedAt:now,
    };
    jobs.push(job);
    await saveQueue(jobs);
    return {job};
  }

  async function cancelBackgroundJob(jobId){
    if(!jobId)return {ok:true};
    const jobs=await loadQueue();
    let changed=false;
    for(const j of jobs){
      if(j.type==='background-composite'&&(j.jobId===jobId||j.id===`bg-${jobId}`)&&['pending','running'].includes(j.status)){
        j.status='cancelled';
        j.updatedAt=new Date().toISOString();
        changed=true;
      }
    }
    if(changed)await saveQueue(jobs);
    return {ok:true,cancelled:changed};
  }

  async function clearChat(){
    await saveChat([]);
    return {ok:true};
  }

  async function setSyncPaused(paused,reason='AI 수정 작업 중'){
    await ensureDir();
    if(paused){
      await writeFile(paths.syncPauseLock,JSON.stringify({paused:true,reason,at:new Date().toISOString()},null,2),'utf8');
    }else{
      await unlink(paths.syncPauseLock).catch(()=>{});
    }
    return {paused:!!paused};
  }

  return {
    paths,
    getListenerStatus,
    getState,
    enqueueRequest,
    enqueueBackgroundJob,
    cancelBackgroundJob,
    approvePlan,
    cancelPlan,
    clearChat,
    setSyncPaused,
  };
}
