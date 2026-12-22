import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
 buildSmartstoreSeoTopText,
 buildSmartstoreSeoMiddleText,
 buildSmartstoreSeoRichHtml,
 injectSmartstorePreviewSeoBlocks,
 buildSmartstoreStyleLine,
 buildComplementaryDetailTitle,
 normalizeSeoTextForCompare,
 loadCachedProductForSeoText,
 formatNaturalKoreanKeyword,
} from '../smartstore-seo-text.mjs';
import {insertSmartstoreTopSeoText,smartstoreUploadParts} from '../smartstore-detail-upload.mjs';

test('보완형 상단 SEO 제목: 매장명 없이 상품명과 유의어를 교차 보완한다 (여성↔여자, 퀼팅↔누빔, 점퍼→아우터)',()=>{
 const title=buildComplementaryDetailTitle({
  style:'375908',
  smartstoreName:'지오다노 여성 경량 퀼팅 패딩 점퍼 자켓 겨울 375908',
  material:'겉감 나일론 100%, 충전재 폴리에스터 100%',
 });
 assert.match(title,/지오다노/);
 assert.match(title,/여자/);
 assert.match(title,/누빔/);
 assert.match(title,/아우터/);
 assert.match(title,/\(375908\)$/);
 assert.equal(/동탄롯데/.test(title),false);
 assert.equal(/(?:^|\s)울(?=\s|$)/.test(title),false);
 assert.notEqual(title,'지오다노 여성 경량 퀼팅 패딩 점퍼 자켓 겨울 375908');
});

test('후드티 상품은 성별·기모·내부어 중복 없이 유의어 교차 보완 제목을 생성한다 (026982 회귀)',()=>{
 const title=buildComplementaryDetailTitle({
  style:'026982',
  rawName:'[변우석] 기모 테리 패치 후드티',
  smartstoreName:'지오다노 남자 기모 후드티 면 겨울 후디 026982',
  gender:'남성',
  material:'면 60%, 폴리에스터 40%',
 });
 assert.match(title,/^지오다노 남성 기모 후드티셔츠 \(026982\)$/);
 assert.equal(/남자|테리|패치/.test(title),false);
 assert.equal((title.match(/기모/g)||[]).length,1);
});

test('배치 ② 상단 SEO 텍스트: 슬림 2줄(보완 제목 + 스타일 문장)을 생성하고 브러시드·URL을 정제한다',()=>{
 const product={
  style:'375908',
  smartstoreName:'지오다노 여성 경량 패딩 베스트 조끼 375908',
  material:'겉감 나일론 100%, 충전재 폴리에스터 100%',
  colors:['01블랙','02화이트','03베이지'],
  sizes:['S','M','L','XL'],
  smartstoreDetail:{
   sellingPoints:[
    {title:'가벼운 브러시드 안감 보온',description:'안쪽 기모 처리로 따뜻합니다.'},
    {title:'발수 가공 경량 충전재',description:'가볍고 보온성이 좋습니다.'},
    {title:'깔끔한 브이넥 레이어드 https://youtu.be/abc123',description:'아우터 안에 겹쳐 입기 좋습니다.'},
    {title:'가벼운 브러시드 안감 보온'},
   ],
  },
 };
 const textWithKw=buildSmartstoreSeoTopText(product,[{name:'누빔조끼'},{name:'겨울조끼'},{name:'경량베스트'}]);
 const linesWithKw=textWithKw.split('\n');
 assert.equal(linesWithKw.length,2);
 assert.match(linesWithKw[0],/^지오다노 여자 .*패딩조끼 \(375908\)$/);
 assert.equal(/동탄롯데/.test(linesWithKw[0]),false);
 assert.match(linesWithKw[1],/누빔.*가볍게 걸치기 좋은 아우터입니다\.$/);

 const textFallback=buildSmartstoreSeoTopText(product);
 const linesFallback=textFallback.split('\n');
 assert.equal(linesFallback.length,2);
 assert.match(linesFallback[1],/^겨울철 가볍게 걸치기 좋은 지오다노 아우터입니다\.$/);
 const bottomChecked=buildSmartstoreSeoBottomText(product);
 assert.equal(/youtu\.be|https?:\/\//i.test(textFallback+'\n'+bottomChecked),false);
 assert.equal(/브러시드|브러쉬드/.test(textFallback+'\n'+bottomChecked),false);
});

test('트레이닝팬츠 상품은 상단 2줄 + 최하단 2·3·4번(포인트·공식 스펙·Q&A)을 중복 없이 분리 생성한다',()=>{
 const product={
  style:'416972',
  smartstoreName:'지오다노 여성 기모 트레이닝팬츠 원턱 와이드핏 바지 416972',
  material:'면 60%, 폴리에스터 40%',
  country:'베트남',
  manufactured:'2026-08',
  washing:'찬물 단독 손세탁, 건조기 금지',
  colors:['01블랙','02그레이'],
  sizes:['S','M','L'],
  smartstoreDetail:{
   sellingPoints:[
    {title:'부드러운 기모 안감',description:'기모 가공으로 보온성을 높였습니다.'},
   ],
  },
 };
 const top=buildSmartstoreSeoTopText(product,[{name:'와이드조거'},{name:'겨울트레이닝'}]);
 const topLines=top.split('\n');
 assert.equal(topLines.length,2);
 assert.match(topLines[0],/지오다노 여자 겨울 기모 .*트레이닝바지 스웻팬츠 \(416972\)/);

 const middle=buildSmartstoreSeoMiddleText(product);
 assert.match(middle,/\[상품 핵심 포인트 및 착용 안내\]/);
 assert.match(middle,/- 부드러운 기모 안감: 기모 가공으로 보온성을 높였어요\./);

 const bottom=buildSmartstoreSeoBottomText(product);
 assert.match(bottom,/\[상품 핵심 포인트\]/);
 assert.match(bottom,/- 부드러운 기모 안감\n기모 가공으로 보온성을 높였어요\./);
 const bottomWithoutPoints=buildSmartstoreSeoBottomText(product,[],{includePoints:false});
 assert.equal(bottomWithoutPoints.includes('부드러운 기모 안감'),false,'includePoints:false 옵션이면 핵심 포인트를 제외할 수 있어야 합니다');
 assert.match(bottom,/\[소재 및 관리 안내\]/);
 assert.match(bottom,/소재\n면 60%, 폴리에스터 40%/);
 assert.match(bottom,/색상 \(총 2종\)\n블랙, 그레이/);
 assert.match(bottom,/사이즈\nS, M, L/);
 assert.match(bottom,/제조 정보\n제조국 베트남 \/ 제조년월 2026-08/);
 assert.match(bottom,/세탁·관리\n찬물 단독 손세탁, 건조기 금지/);
 assert.match(bottom,/\[자주 묻는 질문\]/);
 assert.match(bottom,/네, 롯데백화점 동탄점 지오다노 공식 매장에서 직접 검수해 보내드리는 100% 정품입니다\./);
 assert.match(bottom,/오전 11시 30분 전까지 결제/);
 assert.equal(/\(품번 416972\)/.test(bottom),false,'Q&A 정품 안내에 품번을 넣지 않아야 합니다');
});

test('이어하기 비교용 정규화는 공백·줄바꿈·제로폭 문자를 제거해 일관되게 비교한다',()=>{
 const a='지오다노 테스트\n특징: 기모 보온';
 const b='지오다노   테스트\u200b\r\n 특징: 기모   보온\ufeff';
 assert.equal(normalizeSeoTextForCompare(a),normalizeSeoTextForCompare(b));
});

test('insertSmartstoreTopSeoText는 줄마다 insertText + Shift+Enter로 한 블록 입력 후 Enter로 이미지 커서를 분리한다',async()=>{
 const actions=[];
 const mockEditor={
  locator:()=>({
   filter:()=>({last:()=>({click:async()=>{actions.push(['focus']);}})}),
   focus:async()=>{actions.push(['bufferFocus']);},
  }),
  waitForFunction:async()=>{actions.push(['waitFocus']);},
  keyboard:{
   insertText:async t=>{actions.push(['insertText',t]);},
   press:async k=>{actions.push(['press',k]);},
  },
  evaluate:async fn=>{
   if(String(fn).includes('activeElement'))return true;
   actions.push(['raf']);
  },
 };
 const ok=await insertSmartstoreTopSeoText(mockEditor,'첫줄\n둘째줄\n셋째줄');
 assert.equal(ok,true);
 assert.deepEqual(actions,[
  ['focus'],
  ['waitFocus'],
  ['insertText','첫줄'],
  ['press','Shift+Enter'],
  ['insertText','둘째줄'],
  ['press','Shift+Enter'],
  ['insertText','셋째줄'],
  ['press','Enter'],
  ['raf'],
 ]);
});

test('loadCachedProductForSeoText는 최신 스냅샷·소구점·사용자 수정 내역을 조합해 0.1초 만에 텍스트를 구성한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'seo-text-cache-'));
 try{
  const oldDir=path.join(tmp,'375908-2026-12-10T01-00-00-000Z');
  const newDir=path.join(tmp,'375908-2026-12-15T01-00-00-000Z');
  const detailDir=path.join(tmp,'smartstore-details','375908');
  await mkdir(oldDir,{recursive:true});
  await mkdir(newDir,{recursive:true});
  await mkdir(detailDir,{recursive:true});

  await writeFile(path.join(oldDir,'product.json'),JSON.stringify({style:'375908',name:'구버전'}));
  await writeFile(path.join(newDir,'product.json'),JSON.stringify({
   style:'375908',
   name:'여성 경량 패딩 베스트 375908',
   material:'나일론 100%',
   colors:['01블랙','02베이지'],
   sizes:['S','M','L'],
  }));
  await writeFile(path.join(detailDir,'selling-point-review.json'),JSON.stringify({
   points:[{title:'경량 보온 충전재'},{title:'깔끔한 브이넥 실루엣'}],
  }));

  const loaded=await loadCachedProductForSeoText(tmp,'375908',{
   productEdits:{apply:async p=>({...p,smartstoreName:'지오다노 여성 경량 패딩 베스트 조끼 375908'})},
  });
  const text=buildSmartstoreSeoTopText(loaded);
  const middle=buildSmartstoreSeoMiddleText(loaded);
  const bottom=buildSmartstoreSeoBottomText(loaded);
  assert.match(text,/지오다노 여자 겨울 경량 .*패딩조끼 \(375908\)/);
  assert.match(text,/겨울철 가볍게 걸치기 좋은 지오다노 아우터입니다\./);
  assert.match(middle,/경량 보온 충전재/);
  assert.match(bottom,/소재\n나일론 100%/);
  assert.match(bottom,/색상 \(총 2종\)\n블랙, 베이지/);
  assert.match(bottom,/사이즈\nS, M, L/);
  assert.match(bottom,/롯데백화점 동탄점 지오다노 공식 매장/);
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

import {optimizeSmartstoreTagsSeo} from '../smartstore-seo.mjs';

test('optimizeSmartstoreTagsSeo는 excludeNames에 기존 태그를 넣으면 겹치지 않는 차별화 키워드를 우선 선별한다',async()=>{
 const fakeTagIndex={
  tags:Array.from({length:20},(_,i)=>({
   id:String(1000+i),
   name:`여성패딩후보${i+1}`,
   kind:'패딩',
   decision:'include',
   conflict:false,
   score:100-i,
  })),
 };
 const existing=['여성패딩후보1','여성패딩후보2','여성패딩후보3','여성패딩후보4','여성패딩후보5'];
 const res=await optimizeSmartstoreTagsSeo(
  {style:'375908',name:'지오다노 여성 경량 패딩 375908',gender:'여성',material:'나일론 100%, 충전재 폴리에스터 100%'},
  {
   title:'지오다노 여성 경량 패딩 375908',
   tagIndex:fakeTagIndex,
   shoppingClient:null,
   excludeNames:existing,
  },
 );
 assert.equal(res.tags.length,10);
 for(const ex of existing){
  assert.equal(res.tags.some(t=>t.name===ex),false,`기존 태그 ${ex}가 우선 제외되어야 합니다`);
 }
});

import {buildSmartstoreSeoBottomText,filterSeasonalKeywords} from '../smartstore-seo-text.mjs';
import {insertSmartstoreBottomSeoText} from '../smartstore-detail-upload.mjs';

test('filterSeasonalKeywords와 buildSmartstoreStyleLine은 겨울 상품에서 봄/여름 비계절어를 차단하고 자연스러운 스타일 문장을 생성한다',()=>{
 const product={style:'056940',smartstoreName:'지오다노 남성 겨울 케이블 니트 스웨터 056940',material:'나일론 49%, 모 47%, 아크릴 4%'};
 const filtered=filterSeasonalKeywords(product,[
  {name:'꽈배기니트'},{name:'남자겨울니트'},{name:'라운드니트'},{name:'남자봄니트'},{name:'여름니트'},{name:'풀오버'},
 ]);
 assert.equal(filtered.some(x=>/봄|여름/.test(x.name)),false);
 const styleLine=buildSmartstoreStyleLine(product,filtered);
 assert.match(styleLine,/꽈배기, /);
 assert.equal(styleLine.includes('·'),false,'가운뎃점 대신 쉼표를 사용해야 합니다');
 assert.match(styleLine,/라운드/);
 assert.match(styleLine,/부담 없이 입기 좋은 니트입니다\.$/);
 assert.equal((styleLine.match(/니트/g)||[]).length,1,'니트가 문장에 1회만 등장해야 합니다');
 assert.equal(/봄|여름|지오다노|정품/.test(styleLine),false);
});

test('insertSmartstoreBottomSeoText는 같은 단락 내 줄바꿈은 Shift+Enter, 단락 사이는 Enter로 모바일 여백 있게 입력한다',async()=>{
 const actions=[];
 const mockEditor={
  locator:()=>({
   filter:()=>({last:()=>({click:async()=>{actions.push(['focus']);}})}),
   focus:async()=>{actions.push(['bufferFocus']);},
  }),
  waitForFunction:async()=>{actions.push(['waitFocus']);},
  keyboard:{
   insertText:async t=>{actions.push(['insertText',t]);},
   press:async k=>{actions.push(['press',k]);},
  },
  evaluate:async fn=>{
   if(String(fn).includes('activeElement'))return true;
   actions.push(['raf']);
  },
 };
 const ok=await insertSmartstoreBottomSeoText(mockEditor,'■ 포인트\n\n• 보온성\n기모 안감\n\n■ 스펙\n\n• 소재\n면 100%');
 assert.equal(ok,true);
 assert.deepEqual(actions,[
  ['focus'],
  ['waitFocus'],
  ['press','End'],
  ['press','Enter'],
  ['insertText','■ 포인트'],
  ['press','Enter'],
  ['insertText','• 보온성'],
  ['press','Shift+Enter'],
  ['insertText','기모 안감'],
  ['press','Enter'],
  ['insertText','■ 스펙'],
  ['press','Enter'],
  ['insertText','• 소재'],
  ['press','Shift+Enter'],
  ['insertText','면 100%'],
  ['raf'],
 ]);
});

import {pickDistinctTopKeywords} from '../smartstore-seo-text.mjs';

test('pickDistinctTopKeywords는 어순 중복(여자경량패딩↔경량패딩여자)·성별 중복(여성겨울바지↔여자겨울바지)을 걸러내고 알짜 3~4개만 선별한다',()=>{
 const product={style:'375908',smartstoreName:'지오다노 여성 경량 퀼팅 패딩 점퍼 자켓 겨울 375908',material:'나일론 100%, 충전재 폴리에스터 100%'};
 const picked=pickDistinctTopKeywords(product,[
  {name:'여자경량패딩',monthlySearch:10470},
  {name:'경량패딩여자',monthlySearch:5770},
  {name:'경량패딩여성',monthlySearch:5090},
  {name:'겨울패딩',monthlySearch:9830},
  {name:'여자겨울패딩',monthlySearch:5730},
  {name:'여성겨울패딩',monthlySearch:4760},
  {name:'누빔점퍼',monthlySearch:2100},
  {name:'경량점퍼',monthlySearch:1900},
 ],{maxCount:4});
 assert.equal(picked.length,4);
 const names=picked.map(x=>x.name);
 assert.deepEqual(names,['여자경량패딩','겨울패딩','누빔점퍼','경량점퍼']);
});

import {
 parsePastedKeywords,
 applyKeywordsToSeoTopText,
 buildSmartstoreSeoBottomTextFromKeywords,
 sanitizeCustomSeoTopText,
 resolveSmartstoreSeoText,
} from '../smartstore-seo-text.mjs';
import {createProductEditStore} from '../product-edits.mjs';

test('parsePastedKeywords는 쉼표·줄바꿈·띄어쓰기·해시태그를 정리하고 중복을 제거한다',()=>{
 assert.deepEqual(
  parsePastedKeywords('#여자경량패딩, 경량 조끼\n#여자경량패딩, 누빔조끼'),
  ['여자경량패딩','경량 조끼','누빔조끼'],
 );
 assert.deepEqual(
  parsePastedKeywords('여자경량패딩 누빔조끼 겨울베스트 누빔조끼'),
  ['여자경량패딩','누빔조끼','겨울베스트'],
 );
});

test('applyKeywordsToSeoTopText는 스타일 문장이 있는 2줄째에 병합하거나 1줄 (품번) 앞에 중복 없는 키워드를 추가한다',()=>{
 const product={
  style:'375908',
  smartstoreName:'지오다노 여성 경량 패딩 베스트 조끼 375908',
  material:'겉감 나일론 100%',
  colors:['01블랙'],
  sizes:['S','M'],
 };
 const base=buildSmartstoreSeoTopText(product);
 const res=applyKeywordsToSeoTopText(base,product,'누빔조끼, 경량베스트, 지오다노');
 const lines=res.text.split('\n');
 assert.equal(lines.length,base.split('\n').length);
 assert.match(lines[0],/누빔조끼 경량베스트 \(375908\)$/);
 assert.deepEqual(res.added,['누빔조끼','경량베스트']);

 const baseWithStyle=buildSmartstoreSeoTopText(product,[{name:'누빔조끼'},{name:'겨울조끼'}]);
 const res2=applyKeywordsToSeoTopText(baseWithStyle,product,'출근룩, 레이어드');
 assert.match(res2.text.split('\n')[1],/출근룩, 레이어드.*가볍게 걸치기 좋은/);
 assert.deepEqual(res2.added,['출근룩','레이어드']);
});

test('buildSmartstoreSeoBottomTextFromKeywords는 단일 줄 병합과 여러 줄(배치 ② 상세 블록) 보존 추가를 모두 지원한다',()=>{
 const product={
  style:'056940',
  smartstoreName:'지오다노 남성 겨울 케이블 니트 스웨터 056940',
  material:'모 47%, 나일론 49%',
 };
 const first=buildSmartstoreSeoBottomTextFromKeywords(product,'꽈배기니트',{mode:'replace'});
 assert.equal(first.bottomText,'꽈배기 스타일로 부담 없이 입기 좋은 니트입니다.');
 const second=buildSmartstoreSeoBottomTextFromKeywords(product,'라운드니트, 겨울스웨터',{
  currentBottomText:first.bottomText,
  mode:'append',
 });
 assert.equal(second.bottomText,'꽈배기, 라운드, 겨울 스웨터 찾으실 때 부담 없이 입기 좋은 니트입니다.');
 assert.deepEqual(second.added,['라운드니트','겨울스웨터']);

 const structured=buildSmartstoreSeoBottomText(product);
 const mergedStructured=buildSmartstoreSeoBottomTextFromKeywords(product,'꽈배기니트, 겨울스웨터',{
  currentBottomText:structured,
  mode:'append',
 });
 assert.match(mergedStructured.bottomText,/^꽈배기, 겨울 스웨터 찾으실 때 부담 없이 입기 좋은 니트입니다\.\n\n\[소재 및 관리 안내\]/);
 assert.match(mergedStructured.bottomText,/\[자주 묻는 질문\]/);
});

test('sanitizeCustomSeoTopText는 4줄을 넘지 않게 정리하고 productEdits와 resolveSmartstoreSeoText가 저장·초기화를 우선 반영한다',async()=>{
 assert.equal(sanitizeCustomSeoTopText('1줄\n2줄\n3줄\n4줄\n5줄'),'1줄\n2줄\n3줄\n4줄 5줄');

 const tmp=await mkdtemp(path.join(os.tmpdir(),'seo-text-edits-'));
 try{
  const edits=createProductEditStore(tmp);
  const baseProduct={
   style:'375908',
   smartstoreName:'지오다노 여성 경량 패딩 베스트 375908',
   material:'나일론 100%',
  };
  await edits.save({
   style:'375908',
   fields:{
    seoTopText:'직접 저장 1줄 (375908)\n특징: 경량 보온\n소재: 나일론 100%\n옵션: 블랙',
    seoBottomText:'누빔, 경량 스타일로 활용하기 좋은 정품 조끼입니다.',
   },
  },'375908');
  const applied=await edits.apply(baseProduct);
  const resolved=resolveSmartstoreSeoText(applied,{text:'자동 상단',bottomText:'자동 하단'});
  assert.equal(resolved.isCustomTop,true);
  assert.equal(resolved.isCustomBottom,true);
  assert.match(resolved.text,/^직접 저장 1줄/);
  assert.equal(resolved.bottomText,'누빔, 경량 스타일로 활용하기 좋은 정품 조끼입니다.');

  await edits.clearFields('375908',['seoTopText','seoBottomText']);
  const resetApplied=await edits.apply(baseProduct);
  const afterReset=resolveSmartstoreSeoText(resetApplied,{text:'자동 상단',bottomText:'자동 하단'});
  assert.equal(afterReset.isCustomTop,false);
  assert.equal(afterReset.isCustomBottom,false);
  assert.equal(afterReset.text,'자동 상단');
  assert.equal(afterReset.bottomText,'자동 하단');
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

import {fillSmartstoreProductIdentifiers,detectSmartstoreCategoryMismatch} from '../smartstore-form.mjs';
import {learnedFields} from '../smartstore-learned.mjs';

test('buildSmartstoreStyleLine은 성별·어근 제거 후 상품명이나 상단 1줄과 겹치는 조각을 자동 차단한다',()=>{
 const product={
  style:'026982',
  rawName:'[변우석] 기모 테리 패치 후드티',
  smartstoreName:'지오다노 남자 기모 후드티 면 겨울 후디 026982',
  gender:'남성',
  material:'면 60%, 폴리에스터 40%',
 };
 const line=buildSmartstoreStyleLine(product,[
  {name:'남자후드티'},
  {name:'남성티셔츠'},
  {name:'기모티'},
  {name:'루즈핏후드'},
  {name:'캐주얼상의'},
 ]);
 assert.equal(/(?:^|,\s*)후드티(?=,|\s|$)/.test(line),false,'남자후드티에서 남자를 뗀 후드티가 1줄 후드티셔츠와 겹치지 않아야 합니다');
 assert.equal(/(?:^|,\s*)티셔츠(?=,|\s|$)/.test(line),false,'남성티셔츠에서 남성을 뗀 티셔츠가 1줄 후드티셔츠와 겹치지 않아야 합니다');
 assert.match(line,/기모티/);
});

test('fillSmartstoreProductIdentifiers는 상품 주요정보 품번과 모델명을 현재 품번으로 교체하고 미노출 칸은 안전하게 건너뛴다',async()=>{
 const values={품번:'999999',모델명:'지오다노 999999'};
 const makeField=key=>({
  count:async()=>1,
  first:()=>({
   isVisible:async()=>true,
   isEditable:async()=>true,
   evaluate:async()=>values[key],
   fill:async v=>{values[key]=v;},
   press:async()=>{},
  }),
 });
 const page={
  getByRole:(_role,{name})=>makeField(name),
 };
 const logs=[];
 const res=await fillSmartstoreProductIdentifiers(page,{style:'026982'},{log:m=>logs.push(m)});
 assert.deepEqual(res,{styleNumber:'026982',modelName:'지오다노 026982'});
 assert.equal(values['품번'],'026982');
 assert.equal(values['모델명'],'지오다노 026982');
 assert.ok(logs.some(m=>m.includes('품번 026982')&&m.includes('모델명 지오다노 026982')));
});

test('buildSmartstoreSeoBottomText는 차별화 롱테일 키워드를 자연 띄어쓰기 문체로 보정해 코디 Q&A를 추가하고 품번을 넣지 않는다',()=>{
 assert.equal(formatNaturalKoreanKeyword('여자경량패딩'),'여자 경량 패딩');
 assert.equal(formatNaturalKoreanKeyword('겨울이너자켓'),'겨울 이너 자켓');
 assert.equal(formatNaturalKoreanKeyword('남성기모후드티'),'남성 기모 후드티');
 const product={
  style:'375908',
  rawName:'여성 경량 패딩 자켓',
  smartstoreName:'지오다노 여성 경량 패딩 라운드 퀼팅 자켓 겨울 375908',
  gender:'여성',
  material:'겉감: 나일론 100% / 충전재: 폴리에스터 100%',
  colors:['블랙','아이보리'],
  sizes:['S','M','L'],
 };
 const bottom=buildSmartstoreSeoBottomText(product,[
  {name:'출근룩패딩',monthlySearch:1200},
  {name:'여성용패딩',monthlySearch:1100},
  {name:'겨울이너자켓',monthlySearch:900},
  {name:'누빔점퍼',monthlySearch:800},
 ]);
 assert.match(bottom,/Q\. 어떤 스타일로 입기 좋나요\?/);
 assert.match(bottom,/출근룩 패딩, 겨울 이너 자켓, 누빔 점퍼 등을 찾으시는 분들께/);
 assert.equal(bottom.includes('여성용패딩'),false,'기계적인 여성용 접두어보다 자연 키워드를 우선해야 합니다');
 assert.equal(bottom.includes('375908'),false,'Q&A 및 하단 SEO 본문에 품번이 노출되지 않아야 합니다');
});

test('detectSmartstoreCategoryMismatch는 복사등록 성별·품목 불일치를 감지하고 정상 카테고리는 통과시킨다',()=>{
 const mensOuter={gender:'남성',rawName:'남성 경량 패딩 점퍼',name:'남성 경량 패딩 점퍼 076910'};
 const wrongGender=detectSmartstoreCategoryMismatch('패션의류 > 여성의류 > 점퍼',mensOuter);
 assert.ok(wrongGender&&wrongGender.issues.some(i=>i.includes('성별 불일치')));
 const wrongKind=detectSmartstoreCategoryMismatch('패션의류 > 남성의류 > 바지',mensOuter);
 assert.ok(wrongKind&&wrongKind.issues.some(i=>i.includes('품목 불일치')));
 const ok=detectSmartstoreCategoryMismatch('패션의류 > 남성의류 > 점퍼',mensOuter);
 assert.equal(ok,null);
});

test('learnedFields는 공식 팩트 기반으로 핏·충전재·특징·소재·소매·네크라인 속성을 확장 추출하고 비기모를 오판하지 않는다',()=>{
 const winterPadded=learnedFields({
  style:'375908',
  rawName:'여성 경량 숏 패딩 자켓 하이넥',
  name:'여성 경량 숏 패딩 자켓 하이넥 375908',
  gender:'여성',
  material:'겉감: 나일론 100% / 충전재: 폴리에스터 100%',
  manufactured:'2026-09',
 });
 assert.equal(winterPadded.attributes['충전재'],'솜/폴리에스테르');
 assert.equal(winterPadded.attributes['총기장'],'숏');
 assert.equal(winterPadded.attributes['네크라인'],'스텐드/차이나칼라');
 assert.ok(winterPadded.attributes['특징'].includes('경량'));
 assert.equal(winterPadded.attributes['사용대상'],'여성용');

 const summerWide=learnedFields({
  style:'115501',
  rawName:'남성 비기모 린넨 와이드 팬츠',
  name:'남성 비기모 린넨 와이드 팬츠 115501',
  gender:'남성',
  material:'린넨 55%, 면 43%, 폴리우레탄 2%',
  manufactured:'2026-04',
 });
 assert.equal(summerWide.attributes['핏'],'와이드핏');
 assert.ok(summerWide.materials.includes('린넨/마'));
 assert.ok(summerWide.attributes['특징'].includes('신축성/스판'));
 assert.deepEqual(summerWide.materialFinishes,[],'비기모 상품에 기모 가공을 오판하지 않아야 합니다');
});

test('buildSmartstoreSeoMiddleText는 공식 포인트·마네킹 착용 기준·사이즈 요약을 중단 네이티브 텍스트로 생성하고 officialIndex를 제공한다',async()=>{
 const product={
  style:'375908',
  rawName:'여성 경량 패딩 자켓',
  smartstoreName:'지오다노 여성 경량 패딩 자켓 375908',
  gender:'여성',
  sizes:['XS','S','M','L'],
  smartstoreDetail:{
   sellingPoints:[
    {title:'가벼운 경량 보온',description:'가볍고 따뜻하게 입기 좋습니다.'},
    {title:'깔끔한 브러시드 마감 https://youtu.be/abc',description:'부드러운 착용감을 제공합니다.'},
   ],
  },
 };
 const middle=buildSmartstoreSeoMiddleText(product);
 assert.match(middle,/\[상품 핵심 포인트 및 착용 안내\]/);
 assert.match(middle,/- 가벼운 경량 보온: 가볍고 따뜻하게 입기 좋아요\./);
 assert.match(middle,/- 깔끔한 기모 마감: 부드러운 착용감을 제공해요\./);
 assert.match(middle,/- 매장 마네킹 착용 기준: 여성 상의 · S 사이즈 착용 \(XS, S, M, L 사이즈 구성\)/);
 assert.equal(/youtu\.be|브러시드|375908/.test(middle),false,'중단 텍스트에 URL·브러시드·품번이 들어가지 않아야 합니다');

 const sharp=(await import('sharp')).default;
 const tmp=await mkdtemp(path.join(os.tmpdir(),'seo-middle-parts-'));
 try{
  const png=path.join(tmp,'detail.png');
  await sharp({create:{width:860,height:2400,channels:3,background:'white'}}).png().toFile(png);
  const parts=await smartstoreUploadParts(png,tmp,null,{includeVideo:false,brandIntroHeight:0,officialTop:900,videoAfterTop:1600,bannerTop:1900,footerTop:2100});
  assert.equal(parts.officialIndex,1,'officialTop 경계에 해당하는 분할 인덱스를 정확히 반환해야 합니다');
 }finally{
  await rm(tmp,{recursive:true,force:true});
 }
});

test('injectSmartstorePreviewSeoBlocks는 미리보기 HTML의 최상단·중단(공식 상세 직전)·최하단에 3단 실제 텍스트를 순서대로 표시하고 XSS를 차단한다',()=>{
 const baseHtml='<!doctype html><html><body><div data-smartstore-template="test"><section data-product-intro>상단</section><section data-official-detail>공식</section></div></body></html>';
 const injected=injectSmartstorePreviewSeoBlocks(baseHtml,{
  topText:'지오다노 여자 경량 패딩 (375908)\n<script>alert(1)</script>',
  middleText:'■ 상품 핵심 포인트 및 매장 착용 안내\n\n• 가벼운 착용감: 우수합니다.',
  bottomText:'■ 자주 묻는 질문 (Q&A)\n\nQ. 정품인가요?\nA. 네, 100% 정품입니다.',
 });
 assert.equal(/<script>/.test(injected),false,'스크립트 태그가 이스케이프되어야 합니다');
 assert.match(injected,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
 const idxTop=injected.indexOf('data-preview-seo-block="top"');
 const idxTpl=injected.indexOf('data-smartstore-template="test"');
 const idxMid=injected.indexOf('data-preview-seo-block="middle"');
 const idxOff=injected.indexOf('<section data-official-detail');
 const idxBot=injected.indexOf('data-preview-seo-block="bottom"');
 assert(idxTop>=0&&idxTop<idxTpl&&idxTpl<idxMid&&idxMid<idxOff&&idxOff<idxBot,'최상단 → 템플릿 상단 → 중단 → 공식 상세 → 최하단 순서를 지켜야 합니다');
});

test('소재·세탁 OCR 원문 정규화 및 중단 포인트 문체 통일(이지하게 제거)이 동작한다',()=>{
 const product={
  style:'375908',
  rawName:'여성 경량 패딩 자켓',
  smartstoreName:'지오다노 여성 경량 패딩 자켓 375908',
  gender:'여성',
  material:'겉감:나일론100, 안감:나일론100 충전재:폴리에스터100',
  washing:'손세탁, 표백제 금지 다림질금지 약하게짜기 건조기금지 드라이 크리닝',
  colors:['01블랙'],
  sizes:['S','M'],
  smartstoreDetail:{
   sellingPoints:[
    {title:'따뜻하고 탄탄하게',description:'보온성과 복원력이 뛰어난 PTT 충전재.'},
    {title:'다양한 코디에 활용',description:'단정한 크루넥라인으로 다양한 이너 및 하의와 이지하게 매치 가능.'},
   ],
  },
 };
 const middle=buildSmartstoreSeoMiddleText(product);
 assert.equal(/이지하게/.test(middle),false,'콩글리시 표현이 자연스럽게 정제되어야 합니다');
 assert.match(middle,/충전재예요\./);
 assert.match(middle,/편하게 매치 가능해요\./);

 const bottom=buildSmartstoreSeoBottomText(product);
 assert.match(bottom,/겉감: 나일론 100%\n안감: 나일론 100%\n충전재: 폴리에스터 100%/);
 assert.match(bottom,/손세탁, 표백제 금지, 다림질 금지, 약하게 짜기,\n건조기 금지, 드라이클리닝/);
});

test('24종 전수 감사 회귀: 티셔츠→셔츠 오변환·잡화 입기·동일 겉감/충전재 중복·석유계 드라이클리닝 쪼개짐을 차단한다',()=>{
 const tee=buildSmartstoreSeoTopText({style:'026952',rawName:'[변우석] 퍼펙트 크루넥 티셔츠',gender:'남성',material:'면 100%'});
 assert.match(tee,/티셔츠 \(026952\)/);
 assert.equal(/라운드넥 셔츠/.test(tee),false,'티셔츠가 셔츠로 오변환되지 않아야 합니다');

 const beltTop=buildSmartstoreSeoTopText({style:'130004',rawName:'베이직 가죽 벨트',gender:'남성',material:'소가죽'});
 const beltBot=buildSmartstoreSeoBottomText({style:'130004',rawName:'베이직 가죽 벨트',gender:'남성',material:'소가죽'});
 assert.equal(/입기 좋은|원단/.test(beltTop+'\n'+beltBot),false,'벨트에 입기 좋은/원단 표현이 들어가지 않아야 합니다');
 assert.match(beltBot,/소가죽 소재로 일상에서 부담 없이 착용하기 좋습니다\./);

 const umbTop=buildSmartstoreSeoTopText({style:'264501',rawName:'단우산',gender:'남성',material:'폴리에스터 100%'});
 const umbBot=buildSmartstoreSeoBottomText({style:'264501',rawName:'단우산',gender:'남성',material:'폴리에스터 100%'});
 assert.equal(/입기 좋은|원단/.test(umbTop+'\n'+umbBot),false,'우산에 입기 좋은/원단 표현이 들어가지 않아야 합니다');
 assert.match(umbTop,/휴대하기 좋은 지오다노 우산입니다\./);

 const polyBot=buildSmartstoreSeoBottomText({
  style:'076910',
  rawName:'경량 패딩 자켓',
  gender:'남성',
  material:'겉감: 폴리에스터 100% / 충전재: 폴리에스터 100%',
  washing:'손세탁, 석유계 드라이클리닝, 천대고다림질',
 });
 assert.equal(/폴리에스터 겉감과 폴리에스터 충전재/.test(polyBot),false,'동일 소재 반복이 없어야 합니다');
 assert.match(polyBot,/폴리에스터 겉감과 충전재를 가볍게 넣어/);
 assert.match(polyBot,/석유계 드라이클리닝, 천 대고 다림질/);

 // 68종 스트레스 회귀: 잡화 키워드 포함 시에도 '입기' 미노출 + 복합 파트 OCR 소재·사용 후 그늘 건조 보존
 const beltKwTop=buildSmartstoreSeoTopText({style:'800040',rawName:'천연 소가죽 정장 벨트',gender:'남성',material:'천연가죽(소가죽) 100%'},[{name:'남자가죽벨트'},{name:'수트벨트'}]);
 const beltKwBot=buildSmartstoreSeoBottomText({style:'800040',rawName:'천연 소가죽 정장 벨트',gender:'남성',material:'천연가죽(소가죽) 100%',washing:'사용 후 그늘 건조'},[{name:'남자가죽벨트'},{name:'수트벨트'}]);
 assert.equal(/입기 좋은|입기 좋습니다/.test(beltKwTop+'\n'+beltKwBot),false,'잡화에 키워드가 붙어도 입기 표현이 나오지 않아야 합니다');
 assert.match(beltKwBot,/사용 후 그늘 건조/);
 assert.match(beltKwBot,/Q\. 어떤 용도나 스타일에 활용하기 좋나요\?/);

 const coatBot=buildSmartstoreSeoBottomText({style:'800007',rawName:'발마칸 울 코트',gender:'남성',material:'겉감:모70폴리에스터30/안감:폴리에스터100'});
 assert.match(coatBot,/겉감: 모 70%, 폴리에스터 30%\n안감: 폴리에스터 100%/);
 assert.match(coatBot,/A\. 울·폴리에스터 혼방 원단으로/);
});

test('AEO·GEO 보강: 의류는 사이즈·핏·스태프 실착과 교환·동탄매장 Q&A를 반영하고 총 분량을 황금 구간으로 유지한다',()=>{
 const menTop={
  style:'026980',
  name:'지오다노 남성 기모 테리 맨투맨',
  rawName:'남성 기모 테리 맨투맨',
  gender:'남성',
  material:'면 60%, 폴리에스터 40%',
  country:'베트남',
  manufactured:'2026.08',
  washing:'세탁기로 약하게 세탁, 건조기 금지',
  colors:['20블랙','21차콜'],
  sizes:['S','M','L','XL'],
  smartstoreDetail:{
   style:'026980',
   sellingPoints:[{title:'포근한 기모 안감',description:'안쪽 부드러운 기모 가공으로 따뜻해요.',evidence:'안쪽 부드러운 기모 가공으로 따뜻합니다.'}],
   sizeGuide:{
    enabled:true,
    fitFeel:'loose',
    rows:[{size:'M',usual:'95~100',body:'170~178cm'},{size:'L',usual:'100~105',body:'175~183cm'}],
    staffReviews:[
     {label:'남매니저',height:'175',weight:'77',wornSize:'L',enabled:true},
     {label:'남직원',height:'177',weight:'69',wornSize:'M',enabled:true},
    ],
    managerTip:'여유 있게 나온 핏으로 평소 호수 선택 시 자연스럽게 떨어집니다.',
   },
  },
 };
 const top=buildSmartstoreSeoTopText(menTop,['남성기모맨투맨']);
 const middle=buildSmartstoreSeoMiddleText(menTop);
 const bottom=buildSmartstoreSeoBottomText(menTop,['남성기모맨투맨']);
 assert.match(middle,/동탄점 사이즈 가이드: 여유 · 오버핏/);
 assert.match(middle,/동탄점 매장 스태프 실착 참고: 남매니저\(175cm·77kg\) L 착용, 남직원\(177cm·69kg\) M 착용/);
 assert.match(bottom,/Q\. 사이즈는 어떻게 고르면 좋나요\?/);
 assert.match(bottom,/남매니저\(175cm·77kg\) L 착용/);
 assert.match(bottom,/Q\. 교환·반품이나 매장 방문·상담은 어떻게 하나요\?/);
 assert.match(bottom,/왕복 6,000원/);
 assert.match(bottom,/동탄역로 160/);
 const totalLen=(top+bottom).length;
 assert.ok(totalLen>=650&&totalLen<=1450,`총 2단 SEO/AEO/GEO 분량 적정 범위 확인: ${totalLen}자`);
 assert.equal(/026980/.test(middle+bottom),false,'중·하단에 품번이 노출되지 않아야 합니다');

 const rich=buildSmartstoreSeoRichHtml(bottom);
 assert.match(rich,/color:#9b1c24;font-size:16px;"><strong>\[상품 핵심 포인트\]<\/strong>/);
 assert.match(rich,/color:#9b1c24;font-size:16px;"><strong>\[소재 및 관리 안내\]<\/strong>/);
 assert.match(rich,/color:#9b1c24;font-size:16px;"><strong>\[자주 묻는 질문\]<\/strong>/);
 assert.match(rich,/color:#111111;font-size:16px;"><strong>Q\. 정품인가요\? 어디에서 출고되나요\?<\/strong>/);
 assert.match(rich,/<strong style="color:#b91c1c;font-weight:700;">100% 정품<\/strong>/);
 assert.match(rich,/<strong style="color:#b91c1c;font-weight:700;">오전 11시 30분<\/strong>/);
 assert.match(rich,/<strong style="color:#b91c1c;font-weight:700;">왕복 6,000원<\/strong>/);
 assert.match(rich,/<strong style="color:#b91c1c;font-weight:700;">남매니저\(175cm·77kg\) L 착용<\/strong>/);
 const xssRich=buildSmartstoreSeoRichHtml('[테스트]\n\nQ. <script>alert(1)</script>');
 assert.equal(/<script>/i.test(xssRich),false,'리치 HTML 생성 시 스크립트 태그를 반드시 이스케이프해야 합니다');

 const upgraded=resolveSmartstoreSeoText(
  {style:'026980',seoBottomText:'■ 상품 핵심 포인트\n\n• 구버전 문구\n\n■ 공식 스펙 및 관리 안내\n\n• 소재\n면60%'},
  {text:'자동 상단',bottomText:bottom},
 );
 assert.equal(upgraded.isCustomBottom,false,'예전 ■ 구버전 저장본은 초기화 없이 최신 2단 통합본으로 자동 반영되어야 합니다');
 assert.equal(upgraded.bottomText,bottom);
});
