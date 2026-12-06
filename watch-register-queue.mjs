#!/usr/bin/env node
/**
 * 지오다노 상품등록기 → Antigravity 전용 리스너 (0.04초 초고속 대기열 감시)
 * - data/register-assistant-queue.json에 pending 작업이 들어오면 즉시 running으로 전환하고
 *   작업 JSON을 stdout으로 출력한 뒤 종료(exit 0)하여 Antigravity 대화를 자동 깨웁니다.
 * - 새 리스너가 실행되면 이전 리스너는 LISTENER_REPLACED_BY_NEWER를 출력하고 깔끔히 종료합니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR=path.join(__dirname,'data');
const QUEUE_FILE=path.join(DATA_DIR,'register-assistant-queue.json');
const HEARTBEAT_FILE=path.join(DATA_DIR,'register-watcher-heartbeat.json');
const OWNER_FILE=path.join(DATA_DIR,'register-watcher-owner.json');
const MY_TOKEN=`${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;

fs.mkdirSync(DATA_DIR,{recursive:true});

function claimOwnership(){
  try{
    fs.writeFileSync(OWNER_FILE,JSON.stringify({token:MY_TOKEN,pid:process.pid,claimedAt:Date.now()}),'utf8');
  }catch{}
}

function getCurrentOwner(){
  try{
    if(!fs.existsSync(OWNER_FILE))return null;
    return JSON.parse(fs.readFileSync(OWNER_FILE,'utf8'));
  }catch{
    return null;
  }
}

function writeHeartbeat(alive=true){
  try{
    fs.writeFileSync(HEARTBEAT_FILE,JSON.stringify({alive,pid:process.pid,token:MY_TOKEN,updatedAt:Date.now()}),'utf8');
  }catch{}
}

function popNextPendingJob(){
  if(!fs.existsSync(QUEUE_FILE))return null;
  try{
    const data=JSON.parse(fs.readFileSync(QUEUE_FILE,'utf8'));
    const jobs=Array.isArray(data.jobs)?data.jobs:[];
    const idx=jobs.findIndex(j=>j.status==='pending');
    if(idx<0)return null;

    const job=jobs[idx];
    job.status='running';
    job.startedAt=new Date().toISOString();
    job.updatedAt=job.startedAt;
    const receivedLog=job.type==='background-composite'
      ?'🎨 Antigravity가 원본을 확인하고 1500×1500 배경 늘리기·합성을 시작합니다!'
      :job.phase==='execute'
        ?'🤖 Antigravity가 승인을 확인하고 코드 수정·검증을 시작합니다!'
        :'🤖 Antigravity가 요청을 확인하고 수정 계획을 작성 중입니다...';
    job.logs=[...(job.logs||[]),receivedLog].slice(-10);
    fs.writeFileSync(QUEUE_FILE,JSON.stringify({jobs:jobs.slice(-40)},null,2),'utf8');
    return job;
  }catch{
    return null;
  }
}

claimOwnership();
writeHeartbeat(true);

let checking=false;
let watchDebounce=null;
let dirWatcher=null;

function cleanupAndExit(payload){
  try{clearInterval(timer);}catch{}
  try{clearTimeout(watchDebounce);}catch{}
  try{dirWatcher?.close();}catch{}
  if(payload)console.log(JSON.stringify(payload));
  process.exit(0);
}

function checkOnce(updateHb=false){
  if(checking)return;
  checking=true;
  try{
    const owner=getCurrentOwner();
    if(owner&&owner.token&&owner.token!==MY_TOKEN){
      cleanupAndExit({
        event:'LISTENER_REPLACED_BY_NEWER',
        oldPid:process.pid,
        newPid:owner.pid,
        note:'새 대화창에서 상품등록기 리스너가 실행되어 이전 리스너를 자동 종료합니다. 이 창에서는 재연결하지 마세요.',
      });
      return;
    }
    if(updateHb)writeHeartbeat(true);
    const job=popNextPendingJob();
    if(job){
      cleanupAndExit({event:'REGISTER_JOB_RECEIVED',job});
    }
  }finally{
    checking=false;
  }
}

try{
  dirWatcher=fs.watch(DATA_DIR,{persistent:true},(_eventType,filename)=>{
    if(!filename||filename==='register-assistant-queue.json'||filename==='register-watcher-owner.json'){
      clearTimeout(watchDebounce);
      watchDebounce=setTimeout(()=>checkOnce(false),40);
    }
  });
  dirWatcher.on('error',()=>{});
}catch{}

const timer=setInterval(()=>checkOnce(true),1500);
checkOnce(true);

process.on('SIGINT',()=>{
  const owner=getCurrentOwner();
  if(!owner||owner.token===MY_TOKEN)writeHeartbeat(false);
  cleanupAndExit(null);
});
process.on('SIGTERM',()=>{
  const owner=getCurrentOwner();
  if(!owner||owner.token===MY_TOKEN)writeHeartbeat(false);
  cleanupAndExit(null);
});
