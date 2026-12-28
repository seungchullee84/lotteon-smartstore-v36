import test from 'node:test';import assert from 'node:assert/strict';import {load} from 'cheerio';
import {buildSmartstoreDetail} from '../smartstore-detail.mjs';
const color='01그레이',storeColor='02블랙';
function fixture(detailTemplate,count){
 const photos=Array.from({length:count},(_,index)=>'/smartstore-photo/official'+index);
 return {style:'356946',gender:'여성',rawName:'하프집 니트',detailTemplate,colors:[color],images:{detail:'https://www.giordano.co.kr/detail.jpg'},smartstoreDetail:{style:'356946',photoCount:0,acceptAllFolderPhotos:true,heroImage:'/smartstore-photo/store-main',colorImages:{[color]:photos},colorSources:{[color]:'official'},paletteImages:count?{[color]:photos[0]}:{},paletteSources:{[color]:'official'}}};
}
for(const detailTemplate of [1,2,3])test('템플릿 '+detailTemplate+' 요청(템플릿 3 정규화) 공식 사진 0·1·2장은 실제 수대로 표시하고 매장 마네킹 촬영으로 단정하지 않는다',()=>{
 for(const count of [0,1,2]){
  const product=fixture(detailTemplate,count),original=structuredClone(product),built=buildSmartstoreDetail(product),$=load(built.html);
  assert.equal(built.templateVariant,3);
  const section=$('section[data-inline-edit="colorGroup"][data-color="'+color+'"]');
  const photos=$('[data-inline-edit="colorPhoto"][data-color="'+color+'"]');
  assert.equal(section.length,count?1:0);assert.equal(photos.length,count);
  assert.doesNotMatch(built.html,/매장 마네킹 실제 착용사진/);
  if(count){
   assert.equal(section.attr('data-photo-count'),String(count));
   assert.match(built.html,/COLOR GALLERY/);
   assert.match(built.html,/색상별 착용사진/);
  }
  assert.deepEqual(photos.map((_,node)=>$(node).attr('data-photo-src')).get(),product.smartstoreDetail.colorImages[color]);
  assert.deepEqual(product,original);
 }
});
for(const detailTemplate of [1,2,3])test('템플릿 '+detailTemplate+' 요청(템플릿 3 정규화) 매장 사진과 공식 사진이 함께 있으면 실제 매장 구간 안내와 각 색상 사진 수를 유지한다',()=>{
 const product=fixture(detailTemplate,1);product.colors.push(storeColor);product.smartstoreDetail.colorImages[storeColor]=['/smartstore-photo/store-front','/smartstore-photo/store-side','/smartstore-photo/store-detail'];product.smartstoreDetail.photoCount=3;
 const built=buildSmartstoreDetail(product),$=load(built.html),groups=$('section[data-inline-edit="colorGroup"]');
 assert.equal(built.templateVariant,3);
 assert.match(built.html,/STORE REAL FIT/);
 assert.match(built.html,/매장 마네킹 실제 착용사진/);
 assert.match(built.html,/여성 상의 · S 사이즈 착용 기준/);
 assert.equal(groups.length,2);
 assert.equal(groups.eq(0).attr('data-color'),color);assert.equal(groups.eq(0).attr('data-photo-count'),'1');
 assert.equal(groups.eq(1).attr('data-color'),storeColor);assert.equal(groups.eq(1).attr('data-photo-count'),'3');
 assert.deepEqual($('[data-inline-edit="colorPhoto"][data-color="'+color+'"]').map((_,n)=>$(n).attr('data-photo-src')).get(),['/smartstore-photo/official0']);
 assert.deepEqual($('[data-inline-edit="colorPhoto"][data-color="'+storeColor+'"]').map((_,n)=>$(n).attr('data-photo-src')).get(),['/smartstore-photo/store-front','/smartstore-photo/store-side','/smartstore-photo/store-detail']);
});
