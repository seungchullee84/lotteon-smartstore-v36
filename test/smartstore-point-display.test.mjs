import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {load} from 'cheerio';
import {pointPicker,savePointSelection} from '../smartstore-point-picker.mjs';
import {reviewSellingPoints} from '../smartstore-selling-point-review.mjs';
import {displaySellingPoints,assertRequiredSellingPoints,officialSellingPoints,friendlyBenefitDescription,usableSellingPoints} from '../smartstore-selling-points.mjs';
import {buildSmartstoreDetail,smartstoreDetailDocument} from '../smartstore-detail.mjs';
import {smartstorePreparationStatus} from '../smartstore-preparation-status.mjs';

// Saved OCR-backed choices that used to pass selection/review but render only one card.
const points=[
 {title:'탄탄한 착용감',description:'265g/m* 중량의 탄탄한 폴리ㆍ레이온 혼방 립 원단 사용.',evidence:'265g/m* 중량의 탄탄한 폴리ㆍ레이온 혼방 립 원단 사용'},
 {title:'쌀쌀할 때도 따뜻하게',description:'브러쉬 표면 가공을 거쳐 피부에 당는 감촉이 부드럽고 따뜻한 착용감 선사.',evidence:'브러쉬 표면 가공을 거쳐 피부에 당는 감촉이 부드럽고 따뜻한 착용감 선사'},
 {title:'세탁 후에도 깔끔하게',description:'세탁 후 변형 부담을 줄여 깔끔하게.',evidence:'세탁 후에도 형태 변형 최소화'},
];
const source=points.map(point=>point.evidence).join('\n');
const knitWarmth={
 title:'쌀쌀할 때도 따뜻하게',
 description:'부드럽고 포근한 착용감과 탄탄한 조직감.',
 evidence:'부드럽고 포근한 착용감과 탄탄한 조직감',
};
const doubleKnitText='적당한 여유감이 있는 레귤러 핏의 12gg 더블니트 크루넥 스웨터입니다. 소매와 밑단 부분 스판사를 넣은 립조직으로 마감하였으며, 목에 잘 맞는 네크라인과 립 폭으로 제작되었습니다. 탄탄하면서 유연한 12gg 더블니트 조직으로 맨살에 입어도 될 만큼의 부드러운 촉감이 인상적이며, 더블니트 조직으로 짜여져 실루엣이 무너지지 않고 형태감을 잘 살려줍니다.';
const base={style:'326924',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=test',name:'여성 기모 헨리넥 긴팔티',gender:'여성',images:{},colors:[],sizes:['S','M','L']};
async function fixture(run){
 const dataRoot=await mkdtemp(path.join(os.tmpdir(),'point-display-'));
 const root=path.join(dataRoot,'smartstore-details',base.style);await mkdir(root,{recursive:true});
 const selection={style:base.style,sourceUrl:base.sourceUrl,detailHash:'current-official-image',method:'user-selected-official-points',points:structuredClone(points)};
 await writeFile(path.join(root,'selling-point-selection.json'),JSON.stringify(selection));
 try{await run({dataRoot,root,selection,options:{dataRoot,sourceOverride:{text:source,detailHash:selection.detailHash}}});}
 finally{await rm(dataRoot,{recursive:true,force:true});}
}

test('사용·선사로 끝나는 선택 문구 세 개를 같은 순서와 근거로 표시한다',()=>{
 const original=structuredClone(points),display=displaySellingPoints(points);
 assert.equal(display.length,3);assert.deepEqual(points,original);
 assert.deepEqual(display.map(point=>point.title),points.map(point=>point.title));
 assert.deepEqual(display.map(point=>point.evidence),points.map(point=>point.evidence));
 assert.equal(display[0].description,'탄탄한 폴리·레이온 혼방 립 원단을 사용했어요.');
 assert.equal(display[1].description,'기모 표면 가공을 거쳐 피부에 닿는 감촉이 부드럽고 따뜻한 착용감을 선사해요.');
 assert(display.every(point=>point.description.endsWith('요.')));
 assert.deepEqual(displaySellingPoints(display),display);
});

test('055910의 긴 공식 설명도 여유감·부드러운 촉감·형태감의 세 근거를 놓치지 않는다',()=>{
 const extracted=officialSellingPoints(doubleKnitText),display=displaySellingPoints(extracted);
 assert.equal(extracted.length,3);assert.equal(display.length,3);assert(usableSellingPoints(extracted,doubleKnitText));
 assert.deepEqual(display.map(point=>point.title),['편안한 착용감','맨살에도 부드러운 촉감','실루엣은 탄탄하게']);
 for(const detailTemplate of [1,2,3]){
  const $=load(buildSmartstoreDetail({...base,style:'055910',detailTemplate,smartstoreDetail:{style:'055910',sellingPoints:extracted}},{includeVideo:false}).html);
  assert.equal($('[data-inline-section="sellingPoints"] [data-inline-edit="sellingPoint"]').length,3);
 }
 assert.equal(friendlyBenefitDescription('탄탄하면서 유연한 더블니트 조직으로 맨살에 입어도.'),'');
 assert.equal(officialSellingPoints('더블니트 조직입니다. 촉감과 형태감은 미확인입니다.').length,0);
});

test('선택·저장·재열기·재검토·두 템플릿의 화면과 PNG 문서에 같은 세 소구점이 나온다',async()=>fixture(async({dataRoot,options,selection})=>{
 const picker=await pointPicker(base,dataRoot,options);
 const selected=picker.selectedIds.map(id=>picker.candidates.find(point=>point.id===id));
 assert.equal(selected.length,3);assert(selected.every(point=>point.displayReady));
 const saved=await savePointSelection(base,dataRoot,{channel:'smartstore',style:base.style,revision:picker.revision,selectedIds:picker.selectedIds},options);
 assert.deepEqual(saved.points,points);
 const reviewed=await reviewSellingPoints(base,source,{dataRoot,detailHash:selection.detailHash,supplement:true});
 assert.equal(reviewed.status,'ready');assert.deepEqual(reviewed.points,points);
 const reopened=await pointPicker(base,dataRoot,options);assert.deepEqual(reopened.selectedIds,picker.selectedIds);
 for(const detailTemplate of [1,2,3]){
  const product={...base,detailTemplate,smartstoreDetail:{style:base.style,sellingPoints:reviewed.points,sellingPointReview:{status:'ready'},photoCount:1}};
  for(const build of [buildSmartstoreDetail,smartstoreDetailDocument]){
   const $=load(build(product,{includeVideo:false}).html);
   const items=$('[data-inline-section="sellingPoints"] [data-inline-edit="sellingPoint"]');
   assert.deepEqual(items.toArray().map(node=>$(node).find('strong').text().replace(/^\d+\.\s*/,'')),points.map(point=>point.title));
   assert.deepEqual(items.toArray().map(node=>$(node).find('span').text()),selected.map(point=>point.displayDescription));
  }
  assert.equal(smartstorePreparationStatus(product,{extras:[]}).templateReady,true);
 }
}));

test('두 개 또는 세 개의 명시적 선택을 재검토가 임의로 추가하지 않는다',async()=>fixture(async({dataRoot,root,options,selection})=>{
 for(const order of [[2,0],[2,0,1]]){
  await writeFile(path.join(root,'selling-point-selection.json'),JSON.stringify(selection));
  const picker=await pointPicker(base,dataRoot,options),selectedIds=order.map(i=>picker.selectedIds[i]);
  const saved=await savePointSelection(base,dataRoot,{channel:'smartstore',style:base.style,revision:picker.revision,selectedIds},options);
  assert.deepEqual(saved.points,order.map(i=>points[i]));
  const reviewed=await reviewSellingPoints(base,source,{dataRoot,detailHash:selection.detailHash,supplement:true});
  assert.deepEqual(reviewed.points,saved.points);
  const reopened=await pointPicker(base,dataRoot,options);
  assert.deepEqual(reopened.selectedIds,selectedIds);
 }
}));

test('공식 설명이 조직감으로 끝나도 선택한 두 소구점을 모두 저장하고 표시한다',async()=>fixture(async({dataRoot,root,options,selection})=>{
 selection.points=[points[0],knitWarmth];
 await writeFile(path.join(root,'selling-point-selection.json'),JSON.stringify(selection));
 options.sourceOverride.text+='\n'+knitWarmth.evidence;
 const picker=await pointPicker(base,dataRoot,options);
 const saved=await savePointSelection(base,dataRoot,{channel:'smartstore',style:base.style,revision:picker.revision,selectedIds:picker.selectedIds},options);
 assert.deepEqual(saved.points,selection.points);
 const reviewed=await reviewSellingPoints(base,options.sourceOverride.text,{dataRoot,detailHash:selection.detailHash,supplement:true});
 assert.equal(reviewed.status,'ready');
 const detail={style:base.style,sellingPoints:reviewed.points,sellingPointReview:reviewed,photoCount:1};
 assert.equal(smartstorePreparationStatus({...base,smartstoreDetail:detail},{extras:[]}).templateReady,true);
 for(const detailTemplate of [1,2,3]){
  const $=load(buildSmartstoreDetail({...base,detailTemplate,smartstoreDetail:detail},{includeVideo:false}).html);
  assert.equal($('[data-inline-section="sellingPoints"] [data-inline-edit="sellingPoint"]').length,2);
  assert.match($('[data-inline-section="sellingPoints"]').text(),/탄탄한 조직감이에요/);
 }
}));

test('표시할 수 없는 선택 문구는 일부만 성공 처리하거나 기존 선택을 덮어쓰지 않는다',async()=>fixture(async({dataRoot,root,options,selection})=>{
 const broken={title:'다양한 코디에 활용',description:'다양한 코디에 편안한 착용 중간문구.',evidence:'다양한 코디에 편안한 착용 중간문구.'};
 selection.points=[points[0],points[2],broken];
 await writeFile(path.join(root,'selling-point-selection.json'),JSON.stringify(selection));
 options.sourceOverride.text+='\n'+broken.evidence;
 const picker=await pointPicker(base,dataRoot,options),bad=picker.candidates.find(point=>point.title===broken.title);
 assert.equal(bad.displayReady,false);assert.equal(bad.displayDescription,'');
 const before=await readFile(path.join(root,'selling-point-selection.json'),'utf8');
 await assert.rejects(savePointSelection(base,dataRoot,{channel:'smartstore',style:base.style,revision:picker.revision,selectedIds:picker.selectedIds},options),/표시 문구.*다양한 코디에 활용/);
 assert.equal(await readFile(path.join(root,'selling-point-selection.json'),'utf8'),before);
 const detail={sellingPoints:selection.points,photoCount:1};
 assert.throws(()=>assertRequiredSellingPoints(detail),/표시 문구/);
 for(const detailTemplate of [1,2])for(const build of [buildSmartstoreDetail,smartstoreDetailDocument])assert.throws(()=>build({...base,detailTemplate,smartstoreDetail:{...detail,style:base.style}},{includeVideo:false}),/표시 문구.*일부만 적용하지 않았습니다/);
 const status=smartstorePreparationStatus({...base,smartstoreDetail:detail},{extras:[]});
 assert.equal(status.templateReady,false);assert.equal(status.sellingPointCount,2);assert.match(status.message,/3개 중 1개 표시 문구/);
 const reviewed=await reviewSellingPoints(base,options.sourceOverride.text,{dataRoot,detailHash:selection.detailHash,supplement:true});
 assert.equal(reviewed.status,'needs-review');assert.deepEqual(reviewed.points,selection.points);assert.match(reviewed.message,/표시 문구/);
}));
