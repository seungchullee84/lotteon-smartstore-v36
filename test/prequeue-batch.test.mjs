import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePrequeueStyles,MAX_PREQUEUE_BATCH_ITEMS} from '../prequeue-batch.mjs';

test('쉼표·공백·줄바꿈·괄호로 섞인 다중 품번에서 6자리만 순서대로 중복 제거 추출한다',()=>{
 const res=parsePrequeueStyles('375908, 026982\n416972  375908\t#056940  abc123  12345  1234567');
 assert.deepEqual(res.styles,['375908','026982','416972','056940']);
 assert.equal(res.duplicateCount,1);
 assert.deepEqual(res.invalid,['abc123','12345','1234567']);
 assert.equal(res.truncatedCount,0);
});

test('최대 20개 상한을 초과한 품번은 안전하게 잘라내고 보류 건수를 알린다',()=>{
 const many=Array.from({length:25},(_,i)=>String(100000+i));
 const res=parsePrequeueStyles(many);
 assert.equal(res.styles.length,MAX_PREQUEUE_BATCH_ITEMS);
 assert.equal(res.truncatedCount,5);
 assert.equal(res.invalid.length,0);
});

test('빈 입력이나 잘못된 문자열만 넣으면 유효 품번 0건을 반환한다',()=>{
 const res=parsePrequeueStyles('hello world 123');
 assert.deepEqual(res.styles,[]);
 assert.deepEqual(res.invalid,['hello','world','123']);
});

import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createNewProductPrequeue} from '../new-product-prequeue.mjs';

test('백그라운드 사전 준비 시 warmSmartstore 훅이 안전하게 실행되고 사진 워밍업 요약을 보존한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'prequeue-warm-'));
 try{
  const dataRoot=path.join(tmp,'data');
  const archiveDir=path.join(tmp,'archive');
  await mkdir(dataRoot,{recursive:true});
  let warmCalled=0,busy=true;
  const pq=createNewProductPrequeue({
   dataRoot,
   archiveDir,
   interval:600000,
   cooldownMs:0,
   isBusy:()=>busy,
   sample:()=>({cpuPercent:10,freeMemoryMb:4096}),
   collectProduct:async(style,folder)=>{
    await writeFile(path.join(folder,'main.jpg'),'img');
    return {style,rawName:'테스트 바지',name:'남성 바지 테스트',sourceUrl:'https://example.com/1',colors:['01블랙']};
   },
   optimizeLotte:async p=>({title:p.name,keywords:'남성바지',audit:{score:95}}),
   optimizeSmartstore:async p=>({title:'지오다노 남성 바지 테스트 겨울 기모 416972',proposals:[{title:'1안'}]}),
   warmSmartstore:async(p,folder)=>{
    warmCalled++;
    assert.equal(p.style,'416972');
    assert.ok(folder);
    return {photoCount:12,filled:10,remaining:2,warmedAt:'2026-12-15T05:50:00.000Z'};
   },
  });
  await pq.ready;
  await pq.enqueueOne({style:'416972'});
  busy=false;
  await pq.tick();
  pq.stop();

  assert.equal(warmCalled,1);
  assert.equal(pq.state.readyCount,1);
  assert.equal(pq.state.items[0].smartstoreWarm?.photoCount,12);
  assert.equal(pq.state.items[0].smartstoreWarm?.filled,10);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

test('warmSmartstore가 예외를 던져도 사전 보관본 생성은 절대 실패하지 않는다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'prequeue-warm-err-'));
 try{
  const dataRoot=path.join(tmp,'data');
  const archiveDir=path.join(tmp,'archive');
  await mkdir(dataRoot,{recursive:true});
  let busy=true;
  const pq=createNewProductPrequeue({
   dataRoot,
   archiveDir,
   interval:600000,
   cooldownMs:0,
   isBusy:()=>busy,
   sample:()=>({cpuPercent:10,freeMemoryMb:4096}),
   collectProduct:async(style,folder)=>{
    await writeFile(path.join(folder,'main.jpg'),'img');
    return {style,rawName:'테스트 바지',name:'남성 바지 테스트',sourceUrl:'https://example.com/1',colors:['01블랙']};
   },
   optimizeLotte:async p=>({title:p.name,keywords:'남성바지',audit:{score:95}}),
   optimizeSmartstore:async p=>({title:'지오다노 남성 바지 테스트 겨울 기모 416972',proposals:[{title:'1안'}]}),
   warmSmartstore:async()=>{throw Error('일시적 워밍업 오류');},
  });
  await pq.ready;
  await pq.enqueueOne({style:'416972'});
  busy=false;
  await pq.tick();
  pq.stop();

  assert.equal(pq.state.readyCount,1);
  assert.equal(pq.state.failedCount,0);
  assert.equal(pq.state.items[0].smartstoreWarm,null);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});
