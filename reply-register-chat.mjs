#!/usr/bin/env node
/**
 * Antigravity 리스너 → 상품등록기 채팅창 답변 게시 CLI
 * 사용 예:
 *   node reply-register-chat.mjs --job reg-123 --kind plan --text "1. 수정 계획..."
 *   node reply-register-chat.mjs --job reg-124 --kind reply --restart-needed --text "수정 완료했습니다!"
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR=path.join(__dirname,'data');
const CHAT_FILE=path.join(DATA_DIR,'register-assistant-chat.json');
const QUEUE_FILE=path.join(DATA_DIR,'register-assistant-queue.json');
const SYNC_LOCK=path.join(DATA_DIR,'sync-pause.lock');

function parseArgs(argv){
  const out={};
  for(let i=0;i<argv.length;i++){
    const a=argv[i];
    if(a==='--job')out.jobId=argv[++i];
    else if(a==='--kind')out.kind=argv[++i]; // 'plan' | 'reply' | 'error'
    else if(a==='--text')out.text=argv[++i];
    else if(a==='--text-file')out.textFile=argv[++i];
    else if(a==='--restart-needed')out.restartNeeded=true;
    else if(a==='--resume-sync')out.resumeSync=true;
    else if(a==='--pause-sync')out.pauseSync=true;
  }
  return out;
}

const args=parseArgs(process.argv.slice(2));
fs.mkdirSync(DATA_DIR,{recursive:true});

if(args.pauseSync){
  fs.writeFileSync(SYNC_LOCK,JSON.stringify({paused:true,jobId:args.jobId||null,at:new Date().toISOString()},null,2),'utf8');
}
if(args.resumeSync){
  try{fs.unlinkSync(SYNC_LOCK);}catch{}
}

const text=args.textFile?fs.readFileSync(args.textFile,'utf8').trim():String(args.text||'').trim();
if(!text){
  console.error('Missing --text or --text-file');
  process.exit(1);
}

const kind=args.kind||'reply';
const now=new Date().toISOString();

let chat={messages:[]};
try{chat=JSON.parse(fs.readFileSync(CHAT_FILE,'utf8'));}catch{}
if(!Array.isArray(chat.messages))chat.messages=[];

const msg={
  id:`msg-${Date.now()}-${randomBytes(2).toString('hex')}`,
  role:'assistant',
  kind,
  text,
  jobId:args.jobId||null,
  planStatus:kind==='plan'?'awaiting_approval':undefined,
  restartNeeded:!!args.restartNeeded,
  createdAt:now,
};
chat.messages.push(msg);
fs.writeFileSync(CHAT_FILE,JSON.stringify({messages:chat.messages.slice(-120)},null,2),'utf8');

if(args.jobId&&fs.existsSync(QUEUE_FILE)){
  try{
    const queue=JSON.parse(fs.readFileSync(QUEUE_FILE,'utf8'));
    const jobs=Array.isArray(queue.jobs)?queue.jobs:[];
    const target=jobs.find(j=>j.id===args.jobId);
    if(target){
      target.status=kind==='plan'?'awaiting_approval':(kind==='error'?'error':'done');
      target.updatedAt=now;
      target.completedAt=now;
      target.logs=[...(target.logs||[]),kind==='plan'?'📋 수정 계획 제안 완료 · 승인을 기다리고 있습니다.':'✅ 작업 완료!'].slice(-10);
      fs.writeFileSync(QUEUE_FILE,JSON.stringify({jobs:jobs.slice(-40)},null,2),'utf8');
    }
  }catch{}
}

console.log(JSON.stringify({ok:true,messageId:msg.id,kind,jobId:args.jobId||null}));
