import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
 buildSmartstoreSeoTopText,
 buildComplementaryDetailTitle,
 normalizeSeoTextForCompare,
 loadCachedProductForSeoText,
} from '../smartstore-seo-text.mjs';
import {insertSmartstoreTopSeoText} from '../smartstore-detail-upload.mjs';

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

test('B안 상단 SEO 텍스트: 공식 팩트 기반 3~4줄 컴팩트 요약을 생성하고 금지어·브러시드·URL을 정제한다',()=>{
 const text=buildSmartstoreSeoTopText({
  style:'375908',
  smartstoreName:'지오다노 여성 경량 패딩 베스트 조끼 375908',
  material:'겉감 나일론 100%, 충전재 폴리에스터 100%',
  colors:['01블랙','02화이트','03베이지'],
  sizes:['S','M','L','XL'],
  smartstoreDetail:{
   sellingPoints:[
    {title:'가벼운 브러시드 안감 보온'},
    {title:'발수 가공 경량 충전재'},
    {title:'깔끔한 브이넥 레이어드 https://youtu.be/abc123'},
    {title:'가벼운 브러시드 안감 보온'},
   ],
  },
 });
 const lines=text.split('\n');
 assert.equal(lines.length,4);
 assert.match(lines[0],/^지오다노 여자 .*패딩조끼 \(375908\)$/);
 assert.equal(/동탄롯데/.test(lines[0]),false);
 assert.equal(/가벼운/.test(lines[0]),false);
 assert.match(lines[1],/^특징: 가벼운 기모 안감 보온, 발수 가공 경량 충전재, 깔끔한 브이넥 레이어드$/);
 assert.match(lines[2],/^소재: 겉감 나일론 100%, 충전재 폴리에스터 100%$/);
 assert.match(lines[3],/^옵션: 색상 블랙, 화이트, 베이지 \/ 사이즈 S, M, L, XL, 롯데백화점 동탄점 정품 출고$/);
 assert.equal(/youtu\.be|https?:\/\//i.test(text),false);
 assert.equal(/브러시드|브러쉬드/.test(text),false);
});

test('트레이닝팬츠 상품은 여자·겨울·트레이닝바지·스웻팬츠로 교차 보완하고 소구점 없으면 3줄로 구성한다',()=>{
 const text=buildSmartstoreSeoTopText({
  style:'416972',
  smartstoreName:'지오다노 여성 기모 트레이닝팬츠 원턱 와이드핏 바지 416972',
  material:'면 60%, 폴리에스터 40%',
  colors:['01블랙','02그레이'],
  sizes:['S','M','L'],
 });
 const lines=text.split('\n');
 assert.equal(lines.length,3);
 assert.match(lines[0],/지오다노 여자 겨울 기모 .*트레이닝바지 스웻팬츠 \(416972\)/);
 assert.equal(/동탄롯데/.test(lines[0]),false);
 assert.match(lines[1],/^소재: 면 60%, 폴리에스터 40%$/);
 assert.match(lines[2],/^옵션: 색상 블랙, 그레이 \/ 사이즈 S, M, L, 롯데백화점 동탄점 정품 출고$/);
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
  assert.match(text,/지오다노 여자 겨울 경량 .*패딩조끼 \(375908\)/);
  assert.match(text,/특징: 경량 보온 충전재, 깔끔한 브이넥 실루엣/);
  assert.match(text,/소재: 나일론 100%/);
  assert.match(text,/옵션: 색상 블랙, 베이지 \/ 사이즈 S, M, L, 롯데백화점 동탄점 정품 출고/);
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

test('filterSeasonalKeywords와 buildSmartstoreSeoBottomText는 겨울 상품에서 봄/여름 비계절어를 차단하고 자연스러운 최하단 1줄을 생성한다',()=>{
 const product={style:'056940',smartstoreName:'지오다노 남성 겨울 케이블 니트 스웨터 056940',material:'나일론 49%, 모 47%, 아크릴 4%'};
 const filtered=filterSeasonalKeywords(product,[
  {name:'꽈배기니트'},{name:'남자겨울니트'},{name:'라운드니트'},{name:'남자봄니트'},{name:'여름니트'},{name:'풀오버'},
 ]);
 assert.equal(filtered.some(x=>/봄|여름/.test(x.name)),false);
 const bottom=buildSmartstoreSeoBottomText(product,filtered);
 assert.match(bottom,/꽈배기, /);
 assert.equal(bottom.includes('·'),false,'가운뎃점 대신 쉼표를 사용해야 합니다');
 assert.match(bottom,/라운드/);
 assert.match(bottom,/정품 니트입니다\.$/);
 assert.equal((bottom.match(/니트/g)||[]).length,1,'니트가 문장에 1회만 등장해야 합니다');
 assert.equal(/봄|여름|지오다노/.test(bottom),false);
});

test('insertSmartstoreBottomSeoText는 마지막 빈 줄로 이동해 Enter 후 최하단 1줄 문장을 입력한다',async()=>{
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
 const ok=await insertSmartstoreBottomSeoText(mockEditor,'함께 찾는 스타일: 테스트 문장입니다.');
 assert.equal(ok,true);
 assert.deepEqual(actions,[
  ['focus'],
  ['waitFocus'],
  ['press','End'],
  ['press','Enter'],
  ['insertText','함께 찾는 스타일: 테스트 문장입니다.'],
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

test('applyKeywordsToSeoTopText는 상단 4줄의 첫 줄 (품번) 앞에 중복 없는 키워드만 추가한다',()=>{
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
});

test('buildSmartstoreSeoBottomTextFromKeywords는 1개 키워드와 append 누적 추가 모두 자연스러운 1줄 문장으로 조립한다',()=>{
 const product={
  style:'056940',
  smartstoreName:'지오다노 남성 겨울 케이블 니트 스웨터 056940',
  material:'모 47%, 나일론 49%',
 };
 const first=buildSmartstoreSeoBottomTextFromKeywords(product,'꽈배기니트',{mode:'replace'});
 assert.equal(first.bottomText,'꽈배기 스타일로 활용하기 좋은 정품 니트입니다.');
 const second=buildSmartstoreSeoBottomTextFromKeywords(product,'라운드니트, 겨울스웨터',{
  currentBottomText:first.bottomText,
  mode:'append',
 });
 assert.equal(second.bottomText,'꽈배기, 라운드, 겨울스웨터 스타일로 활용하기 좋은 정품 니트입니다.');
 assert.deepEqual(second.added,['라운드니트','겨울스웨터']);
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
