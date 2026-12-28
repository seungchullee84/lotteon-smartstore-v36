import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWashing,sanitizeNaverWashingText} from '../notice.mjs';
import {iconWashingResult} from '../washing-icons.mjs';
import {learnedFields} from '../smartstore-learned.mjs';
import {buildSmartstoreSeoBottomText} from '../smartstore-seo-text.mjs';
import {smartstoreDetailDocument} from '../smartstore-template-three-native.mjs';
import {buildDetailContent} from '../detail-html.mjs';
test('375908 인식 원문에서 손세탁과 다림질 금지를 누락하지 않음',()=>{
 const r=parseWashing('손세탁 표백제 금지 다림질금지 약하게짜기 건조기금지 드라이 크리닝');
 for(const text of ['손세탁','다림질 금지','드라이클리닝','표백제 금지','건조기 금지'])assert.ok(r.value.includes(text));
});
test('금지된 드라이와 손세탁을 허용으로 바꾸지 않음',()=>{
 const r=parseWashing('손세탁 금지 드라이크리닝 금지 세탁기 사용 금지 다림질 금지');
 assert.equal(r.value,'세탁기 사용 금지, 손세탁 금지, 드라이클리닝 금지, 다림질 금지');
});
test('기계세탁과 손세탁이 함께 있으면 둘 다 보존',()=>{
 assert.equal(parseWashing('세탁기로 약하게 세탁 (손세탁 가능)').value,'세탁기로 약하게 세탁, 손세탁');
});
test('인식되지 않은 기호나 온도는 추측하지 않음',()=>{
 assert.equal(parseWashing('EAA XK &').value,'');
 assert.doesNotMatch(parseWashing('손세탁').value,/30|중성|다림질/);
});
test('네이버 금칙어 오탐(질건조) 차단: 다림질 뒤 건조/건조기 금지를 전 구간에서 안전 표기로 변환한다',()=>{
 const cases=[
  '다림질 건조금지',
  '다림질, 건조기 금지',
  '천 대고 다림질, 건조기 금지',
  '천 대고 다림질(80~120℃), 건조기 금지',
  '세탁기로 약하게 세탁, 손세탁, 표백제 금지, 천 대고 다림질(80~120℃), 건조기 금지',
 ];
 for(const raw of cases){
  const safe=sanitizeNaverWashingText(raw);
  assert.equal(safe.replace(/[^가-힣]/g,'').includes('질건조'),false,`원문 "${raw}" -> "${safe}"`);
  assert.match(safe,/기계건조 금지/);
 }
 const parsed=parseWashing('손세탁, 표백제 금지, 천 대고 다림질(80~120℃), 건조기 금지');
 assert.equal(parsed.value.replace(/[^가-힣]/g,'').includes('질건조'),false,parsed.value);

 const iconRes=iconWashingResult([
  {known:true,meaning:'손세탁'},
  {known:true,meaning:'천대고다림질'},
  {known:true,meaning:'건조기금지'},
 ]);
 assert.equal(iconRes.value.replace(/[^가-힣]/g,'').includes('질건조'),false,iconRes.value);

 const prod={
  style:'026952',
  gender:'남성',
  rawName:'퍼펙트 크루넥 티셔츠',
  name:'남성 퍼펙트 라운드 티셔츠 026952',
  material:'면 100%',
  washing:'세탁기로 약하게 세탁, 손세탁, 표백제 금지, 천 대고 다림질(80~120℃), 건조기 금지',
  colors:['09 블랙'],
  sizes:['M','L'],
 };
 const lf=learnedFields(prod);
 assert.equal(String(lf.washing||'').replace(/[^가-힣]/g,'').includes('질건조'),false);
 const bot=buildSmartstoreSeoBottomText(prod);
 assert.equal(bot.replace(/[^가-힣]/g,'').includes('질건조'),false);
 const t3=smartstoreDetailDocument(prod).html;
 assert.equal(t3.replace(/<[^>]+>/g,'').replace(/[^가-힣]/g,'').includes('질건조'),false);
 const lotte=buildDetailContent({detail:'d.jpg'},prod.colors,{},null,[],prod).html;
 assert.equal(lotte.replace(/<[^>]+>/g,'').replace(/[^가-힣]/g,'').includes('질건조'),false);
});
