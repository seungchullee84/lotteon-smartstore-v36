#!/usr/bin/env node
/**
 * Antigravity 리스너 작업 중 실시간 진행 로그 & 동기화 락 업데이트 CLI
 * 사용 예:
 *   node update-register-job.mjs --id reg-123 --log "코드 수정 중..." --pause-sync
 *   node update-register-job.mjs --id reg-123 --log "테스트 통과 완료!" --resume-sync
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR=path.join(__dirname,'data');
const QUEUE_FILE=path.join(DATA_DIR,'register-assistant-queue.json');
const SYNC_LOCK=path.join(DATA_DIR,'sync-pause.lock');

const argv=process.argv.slice(2);
let id='',logMsg='',pauseSync=false,resumeSync=false;
for(let i=0;i<argv.length;i++){
  if(argv[i]==='--id')id=argv[++i]||'';
  else if(argv[i]==='--log')logMsg=argv[++i]||'';
  else if(argv[i]==='--pause-sync')pauseSync=true;
  else if(argv[i]==='--resume-sync')resumeSync=true;
}

fs.mkdirSync(DATA_DIR,{recursive:true});
if(pauseSync){
  fs.writeFileSync(SYNC_LOCK,JSON.stringify({paused:true,jobId:id||null,at:new Date().toISOString()},null,2),'utf8');
}
if(resumeSync){
  try{fs.unlinkSync(SYNC_LOCK);}catch{}
}

if(id&&logMsg&&fs.existsSync(QUEUE_FILE)){
  try{
    const queue=JSON.parse(fs.readFileSync(QUEUE_FILE,'utf8'));
    const jobs=Array.isArray(queue.jobs)?queue.jobs:[];
    const job=jobs.find(j=>j.id===id);
    if(job){
      job.updatedAt=new Date().toISOString();
      job.logs=[...(job.logs||[]),logMsg].slice(-12);
      fs.writeFileSync(QUEUE_FILE,JSON.stringify({jobs:jobs.slice(-40)},null,2),'utf8');
    }
  }catch{}
}

console.log(JSON.stringify({ok:true,id:id||null,log:logMsg||null,syncPaused:fs.existsSync(SYNC_LOCK)}));
