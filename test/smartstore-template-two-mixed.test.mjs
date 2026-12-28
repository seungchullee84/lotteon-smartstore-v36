import test from 'node:test';import assert from 'node:assert/strict';import {load} from 'cheerio';
import {buildSmartstoreDetail,smartstoreDetailDocument} from '../smartstore-detail.mjs';
import {templateTwoTheme,templateTwoHeadline} from '../smartstore-template-two-theme.mjs';
const product={style:'123456',gender:'여성',rawName:'여성 웜 립 터틀넥',colors:['01화이트','02블랙','03그린'],sizes:['S','M'],images:{main:'https://www.giordano.co.kr/main.jpg',detail:'https://www.giordano.co.kr/detail.jpg',size:'https://www.giordano.co.kr/size.jpg'},smartstoreDetail:{style:'123456',heroImage:'/smartstore-photo/hero',acceptAllFolderPhotos:true,paletteImages:{'01화이트':'/smartstore-photo/front'},colorImages:{'01화이트':['/smartstore-photo/front','/smartstore-photo/side'],'02블랙':['/smartstore-photo/black']},sellingPoints:[{title:'다양하게 레이어드',description:'단독 착용과 레이어드에 활용합니다.',evidence:'단독으로 착용하거나 셔츠와 재킷에 레이어드해 활용할 수 있습니다.'},{title:'편안한 터틀넥',description:'부담 적은 착용감.',evidence:'적당한 폭의 터틀넥으로 편안하게 착용합니다.'}]}};
test('공식 성별 필드로 여성 로즈·남성 네이비를 고르고 이름에서 추측하지 않는다',()=>{
 for(const gender of ['여성','여자','WOMEN','female'])assert.equal(templateTwoTheme({gender}).key,'women');
 for(const gender of ['남성','남자','MEN','male'])assert.equal(templateTwoTheme({gender}).key,'men');
 for(const gender of ['','미확인','공용'])assert.equal(templateTwoTheme({gender,name:'여성 남성 의류'}).key,'neutral');
 assert(templateTwoTheme({}).needsGenderReview);assert(!templateTwoTheme({gender:'공용'}).needsGenderReview);
 const femaleBuilt=buildSmartstoreDetail({...product,detailTemplate:2}),maleBuilt=buildSmartstoreDetail({...product,gender:'남성',detailTemplate:2});
 assert.equal(femaleBuilt.templateVariant,3);assert.equal(maleBuilt.templateVariant,3);
 const female=load(femaleBuilt.html),male=load(maleBuilt.html);
 assert.deepEqual(female('img').not('[data-shipping-promo] img').toArray().map(n=>female(n).attr('src')),male('img').not('[data-shipping-promo] img').toArray().map(n=>male(n).attr('src')),'성별 변경은 원본 사진을 바꾸지 않는다');
});
test('템플릿 2 요청도 템플릿 3 네이티브로 상품명·공식 근거 장점·원본 전체·색상 사진·영상 제외·배너/매장 안내를 보존한다',()=>{
 const built=buildSmartstoreDetail({...product,detailTemplate:2},{includeNavigation:false});
 const {html}=built,$=load(html);
 assert.equal(built.templateVariant,3);
 assert.match($('[data-template-main-title="1"]').text(),/여성 웜 립 터틀넥/);
 assert.equal($('[data-brand-intro]').length,0);assert.equal($('video').length,0);assert.equal($('[data-brand-video-heading]').length,0);
 assert.equal($('[data-inline-section="sellingPoints"] .se-kicker').text(),'WHY THIS ITEM');
 assert.equal($('[data-inline-section="sellingPoints"] [data-inline-edit="sellingPoint"]').length,2);
 const colorImgSrcs=$('[data-inline-edit="colorPhoto"]').toArray().map(n=>$(n).is('img')?$(n).attr('src'):$(n).find('img').attr('src'));
 assert.equal(colorImgSrcs.length,3);
 for(const src of product.smartstoreDetail.colorImages['01화이트'])assert.equal(colorImgSrcs.filter(s=>s===src).length,1);
 const order=['data-template-main-title="1"','data-inline-section="sellingPoints"','data-inline-edit="colorGroup"','data-official-detail="1"','data-shipping-promo="1"','data-store-banner="1"','data-store-footer="1"'].map(x=>html.indexOf(x));
 assert(order.every((v,i)=>v>=0&&(!i||v>order[i-1])));
 assert.match($('[data-store-banner="1"]').text(),/스토어 바로가기/);
 assert.equal($('[data-store-footer="1"] img').length,1);
 assert.equal($('img').filter((i,n)=>$(n).attr('src').endsWith('giordano-official.png')).length,1);
 assert(!html.includes('127.0.0.1'));assert.equal(product.colors.length,3);
 assert.match(built.style,/Pretendard/);assert.match(html,/오전 11:30 마감/);
});
test('전체 공식 상세가 있으면 대표·추가 사진을 상세 앞뒤에 다시 붙이지 않는다',()=>{
 const p={...product,detailTemplate:2,images:{...product.images,extra1:'https://x.test/extra1.jpg',extra2:'https://x.test/extra2.jpg',info:'https://x.test/info.jpg'},smartstoreDetail:{...product.smartstoreDetail,embeddedOfficialSections:['info']}};
 const $=load(buildSmartstoreDetail(p).html),srcs=$('[data-official-detail] img').toArray().map(n=>$(n).attr('src'));
 assert.deepEqual(srcs,[p.images.detail,p.images.size]);
 const fallback=load(buildSmartstoreDetail({...p,images:{main:p.images.main,extra1:p.images.extra1,info:p.images.info},smartstoreDetail:{style:p.style}}).html);
 assert.deepEqual(fallback('[data-official-detail] img').toArray().map(n=>fallback(n).attr('src')),[p.images.info]);
});
test('과거 생략 설정은 현재 검증된 장점을 숨기지 않으며 다른 상품 제목을 재사용하지 않는다',()=>{
 assert.deepEqual(templateTwoHeadline({...product,rawName:'남성 울 코트'},[]),['남성 울 코트']);
 const $=load(buildSmartstoreDetail({...product,detailTemplate:2,smartstoreDetail:{...product.smartstoreDetail,omitSellingPoints:true}}).html);
 assert.match($('[data-template-main-title="1"]').text(),/여성 웜 립 터틀넥/);
 assert.equal($('[data-inline-section="sellingPoints"] [data-inline-edit="sellingPoint"]').length,2);
 assert.throws(()=>buildSmartstoreDetail({...product,detailTemplate:2,smartstoreDetail:{...product.smartstoreDetail,style:'654321'}}),/다른 품번/);
 const a=smartstoreDetailDocument({...product,detailTemplate:2},{includeVideo:false});assert(!a.html.includes('<video '));assert(!a.html.includes('data-brand-video-heading'));
});

test('템플릿 3 네이티브 상단은 공식 로고 두 개와 품번이 포함된 메인 제목을 표시한다',()=>{
 for(const gender of ['여성','남성']){
  const $=load(buildSmartstoreDetail({...product,gender,detailTemplate:2}).html);
  assert.equal($('.se-logo img.se-logo-giordano').length,1);
  assert.equal($('.se-logo img.se-logo-lotte').length,1);
  assert($('[data-template-main-title="1"]').text().includes(product.style));
 }
});

test('색상별 제목은 정렬된 표시 라벨을 쓰고 사진 매칭용 원래 색상과 원본 배열은 보존한다',()=>{
 const $=load(buildSmartstoreDetail({...product,detailTemplate:2}).html);
 const first=$('[data-inline-edit="colorGroup"]').first();
 assert.equal(first.attr('data-color'),'01화이트');
 assert.equal(first.attr('data-color-label'),'01 화이트');
 assert.equal(first.find('strong').text(),'01 화이트');
 assert.deepEqual(product.colors,['01화이트','02블랙','03그린']);
});

test('모든 소구점 제목과 자세한 설명을 빠짐없이 보존하고 HTML 특수문자를 이스케이프한다',()=>{
 const points=[{...product.smartstoreDetail.sellingPoints[0],shortTitle:'단독·레이어드'},{...product.smartstoreDetail.sellingPoints[1],shortTitle:'브러시드 <소재>'},{...product.smartstoreDetail.sellingPoints[0],title:'세 번째 장점 <강조>'},{...product.smartstoreDetail.sellingPoints[1],title:'네 번째 장점'}];
 const p={...product,detailTemplate:2,smartstoreDetail:{...product.smartstoreDetail,sellingPoints:points}},{html}=buildSmartstoreDetail(p),$=load(html);
 const items=$('[data-inline-section="sellingPoints"] [data-inline-edit="sellingPoint"]');
 assert.deepEqual(items.toArray().map(n=>$(n).find('strong').text().replace(/^\d+\.\s*/,'')),points.map(pt=>pt.title));
 assert.equal(items.first().find('span').text(),'단독 착용과 레이어드에 활용해요.');
 assert.doesNotMatch(html,/<강조>/);assert.match(html,/&lt;강조&gt;/);
});
