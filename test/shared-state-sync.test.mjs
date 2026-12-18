import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {syncSharedStateOnce,createSharedStateSync} from '../shared-state-sync.mjs';

const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
async function exists(p){try{await access(p);return true;}catch{return false;}}

test('안전 데이터 6종만 A PC → 공유 폴더 → B PC로 양방향 동기화하고 민감·위험 파일은 절대 제외한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'shared-state-sync-'));
 try{
  const pcA=path.join(tmp,'pcA','data');
  const pcB=path.join(tmp,'pcB','data');
  const shared=path.join(tmp,'gdrive','공유작업상태');
  await mkdir(path.join(pcA,'product-edits'),{recursive:true});
  await mkdir(path.join(pcA,'smartstore-tag-selections'),{recursive:true});
  await mkdir(path.join(pcA,'smartstore-photo-mappings'),{recursive:true});
  await mkdir(path.join(pcA,'smartstore-details','416972'),{recursive:true});
  await mkdir(path.join(pcA,'background-cache'),{recursive:true});
  await mkdir(pcB,{recursive:true});

  // 1~6 안전 데이터 생성
  await writeFile(path.join(pcA,'product-edits','416972.json'),JSON.stringify({style:'416972',fields:{smartstoreName:'테스트 상품명'},updatedAt:'2026-12-15T01:00:00.000Z'}));
  await writeFile(path.join(pcA,'smartstore-tag-selections','416972.json'),JSON.stringify({style:'416972',tags:[{id:'1',name:'남성바지'}],updatedAt:'2026-12-15T01:00:00.000Z'}));
  await writeFile(path.join(pcA,'smartstore-photo-mappings','416972.json'),JSON.stringify({style:'416972',files:[{hash:'abc',color:'01블랙',role:'front',reviewedAt:'2026-12-15T01:00:00.000Z'}]}));
  await writeFile(path.join(pcA,'smartstore-details','416972','main-selection.json'),JSON.stringify({style:'416972',sourceUrl:'https://example.com',sourceName:'1.jpg',sourceHash:'abc',selectedAt:'2026-12-15T01:00:00.000Z'}));
  await writeFile(path.join(pcA,'store-conversion-keywords.json'),JSON.stringify({updatedAt:'2026-12-15T01:00:00.000Z',keywords:[{keyword:'남성바지',orders:3}]}));
  await writeFile(path.join(pcA,'learned-naver-tags.json'),JSON.stringify({schema:'learned-naver-tags/1',updatedAt:'2026-12-18T09:00:00.000Z',tags:[{id:'6383',name:'남자벨트'}]}));
  await writeFile(path.join(pcA,'store-sales-diagnostics.json'),JSON.stringify({schema:'store-sales-diagnostics/1',uploadedAt:'2026-12-18T08:00:00.000Z',summary:{productCount:195}}));
  await writeFile(path.join(pcA,'sales-style-aliases.json'),JSON.stringify({schema:'sales-style-aliases/1',updatedAt:'2026-12-18T08:30:00.000Z',byProductId:{'9991':'134600'},byHint:{}}));
  await writeFile(path.join(pcA,'sales-revision-done.json'),JSON.stringify({schema:'sales-revision-done/1',updatedAt:'2026-12-18T08:45:00.000Z',items:{'pid:9991':{key:'pid:9991',style:'134600'}}}));

  const bgKey='a'.repeat(64);
  const bgBytes=Buffer.from('fake-jpeg-bytes-verified');
  const bgHash=sha256(bgBytes);
  await writeFile(path.join(pcA,'background-cache',`${bgKey}.jpg`),bgBytes);
  await writeFile(path.join(pcA,'background-cache',`${bgKey}.json`),JSON.stringify({cacheKey:bgKey,file:`${bgKey}.jpg`,outputHash:bgHash,reviewed:true}));

  // 제외되어야 할 민감·위험 파일
  await writeFile(path.join(pcA,'naver-searchad-settings.json'),JSON.stringify({secretKey:'TOP_SECRET'}));
  await writeFile(path.join(pcA,'browser-login-settings.json'),JSON.stringify({password:'TOP_SECRET'}));
  await writeFile(path.join(pcA,'smartstore-details','416972','draft.json'),JSON.stringify({localOnly:'must-not-sync'}));

  // PC A -> 공유 폴더
  const resA=await syncSharedStateOnce({dataRoot:pcA,sharedDir:shared});
  assert.equal(resA.available,true);
  assert.equal(resA.pushed,10);
  assert.equal(resA.errors.length,0);

  // 민감·위험 파일은 공유 폴더에 절대 올라가지 않음
  assert.equal(await exists(path.join(shared,'naver-searchad-settings.json')),false);
  assert.equal(await exists(path.join(shared,'browser-login-settings.json')),false);
  assert.equal(await exists(path.join(shared,'smartstore-details','416972','draft.json')),false);

  // 공유 폴더 -> PC B
  const resB=await syncSharedStateOnce({dataRoot:pcB,sharedDir:shared});
  assert.equal(resB.pulled,10);
  assert.equal(resB.errors.length,0);
  assert.equal(JSON.parse(await readFile(path.join(pcB,'product-edits','416972.json'),'utf8')).fields.smartstoreName,'테스트 상품명');
  assert.equal(JSON.parse(await readFile(path.join(pcB,'smartstore-details','416972','main-selection.json'),'utf8')).sourceHash,'abc');
  assert.equal(JSON.parse(await readFile(path.join(pcB,'learned-naver-tags.json'),'utf8')).tags[0].id,'6383');
  assert.equal(JSON.parse(await readFile(path.join(pcB,'sales-style-aliases.json'),'utf8')).byProductId['9991'],'134600');
  assert.equal(JSON.parse(await readFile(path.join(pcB,'sales-revision-done.json'),'utf8')).items['pid:9991'].style,'134600');
  assert.deepEqual(await readFile(path.join(pcB,'background-cache',`${bgKey}.jpg`)),bgBytes);

  // 동일 상태 재동기화 시 불필요한 쓰기 0건
  const resB2=await syncSharedStateOnce({dataRoot:pcB,sharedDir:shared});
  assert.equal(resB2.pushed,0);
  assert.equal(resB2.pulled,0);
  assert.equal(resB2.unchanged,10);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

test('최신 수정본이 구버전을 우선 덮어쓰고 깨진 JSON·반쪽 배경 이미지는 로컬 정상 데이터를 오염시키지 않는다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'shared-state-guard-'));
 try{
  const local=path.join(tmp,'local','data');
  const shared=path.join(tmp,'shared');
  await mkdir(path.join(local,'product-edits'),{recursive:true});
  await mkdir(path.join(shared,'product-edits'),{recursive:true});
  await mkdir(path.join(shared,'background-cache'),{recursive:true});

  // 최신 우선: shared가 더 최신 -> local로 pull
  await writeFile(path.join(local,'product-edits','026980.json'),JSON.stringify({style:'026980',fields:{smartstoreName:'구버전'},updatedAt:'2026-12-15T01:00:00.000Z'}));
  await writeFile(path.join(shared,'product-edits','026980.json'),JSON.stringify({style:'026980',fields:{smartstoreName:'최신버전'},updatedAt:'2026-12-15T02:00:00.000Z'}));

  // 깨진 JSON: shared가 깨져 있으면 local 정상 파일 보호
  await writeFile(path.join(local,'product-edits','375908.json'),JSON.stringify({style:'375908',fields:{smartstoreName:'정상로컬'},updatedAt:'2026-12-15T01:00:00.000Z'}));
  await writeFile(path.join(shared,'product-edits','375908.json'),'{broken json');

  // 해시 불일치 반쪽 배경 이미지: 복사 차단
  const badKey='b'.repeat(64);
  await writeFile(path.join(shared,'background-cache',`${badKey}.jpg`),Buffer.from('truncated-half-bytes'));
  await writeFile(path.join(shared,'background-cache',`${badKey}.json`),JSON.stringify({cacheKey:badKey,file:`${badKey}.jpg`,outputHash:'c'.repeat(64),reviewed:true}));

  // 미검수 배경 이미지: 복사 차단
  const unrevKey='d'.repeat(64);
  const unrevBytes=Buffer.from('unreviewed-image');
  await writeFile(path.join(shared,'background-cache',`${unrevKey}.jpg`),unrevBytes);
  await writeFile(path.join(shared,'background-cache',`${unrevKey}.json`),JSON.stringify({cacheKey:unrevKey,file:`${unrevKey}.jpg`,outputHash:sha256(unrevBytes),reviewed:false}));

  const res=await syncSharedStateOnce({dataRoot:local,sharedDir:shared});
  assert.equal(res.pulled,1);
  assert.equal(JSON.parse(await readFile(path.join(local,'product-edits','026980.json'),'utf8')).fields.smartstoreName,'최신버전');
  assert.equal(JSON.parse(await readFile(path.join(local,'product-edits','375908.json'),'utf8')).fields.smartstoreName,'정상로컬');
  assert.equal(await exists(path.join(local,'background-cache',`${badKey}.jpg`)),false);
  assert.equal(await exists(path.join(local,'background-cache',`${unrevKey}.jpg`)),false);
  assert.ok(res.skippedInvalid>=3);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

test('Google Drive 미연결 PC에서도 오류 없이 로컬 단독 동작 상태를 반환한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'shared-state-offline-'));
 try{
  const sync=createSharedStateSync({dataRoot:tmp,driveRoots:[],intervalMs:0});
  const state=await sync.runNow();
  assert.equal(state.available,false);
  assert.equal(state.error,null);
  assert.match(state.message,/로컬 단독 동작/);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

test('statCache를 전달하면 변경 없는 파일은 readFile·SHA256 없이 fastSkipped 처리하고, 파일이 변경되면 즉시 재동기화한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'shared-state-fast-'));
 try{
  const local=path.join(tmp,'local','data');
  const shared=path.join(tmp,'shared');
  await mkdir(path.join(local,'product-edits'),{recursive:true});
  await writeFile(path.join(local,'product-edits','375908.json'),JSON.stringify({style:'375908',fields:{name:'v1'},updatedAt:'2026-12-17T01:00:00.000Z'}));

  const statCache=new Map();
  const r1=await syncSharedStateOnce({dataRoot:local,sharedDir:shared,statCache});
  assert.equal(r1.pushed,1);

  const r2=await syncSharedStateOnce({dataRoot:local,sharedDir:shared,statCache});
  assert.equal(r2.pushed,0);
  assert.equal(r2.pulled,0);
  assert.equal(r2.fastSkipped,1);

  // 로컬 파일이 변경되면 mtime/size가 달라져 캐시 우회 후 즉시 push
  await writeFile(path.join(local,'product-edits','375908.json'),JSON.stringify({style:'375908',fields:{name:'v2-updated'},updatedAt:'2026-12-17T02:00:00.000Z'}));
  const r3=await syncSharedStateOnce({dataRoot:local,sharedDir:shared,statCache});
  assert.equal(r3.pushed,1);
  assert.equal(JSON.parse(await readFile(path.join(shared,'product-edits','375908.json'),'utf8')).fields.name,'v2-updated');
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});
