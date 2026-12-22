import {load} from 'cheerio';
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import sharp from 'sharp';
import {buildSmartstoreDetail,productSellingPoints} from '../smartstore-detail.mjs';
import {prepareSmartstoreDetail,saveSmartstoreDetail,localSmartstorePreview} from '../smartstore-detail-files.mjs';
import {buildDetailContent} from '../detail-html.mjs';
import {smartstorePlan} from '../smartstore-form.mjs';
import {publishable} from '../github-sync.mjs';
import {prepareVideo,videoOptions,fixtureVideo} from './helpers/brand-video.mjs';
const product={detailTemplate:1,style:'375908',name:'여성 경량 패딩 자켓 375908',rawName:'여성 경량 패딩 자켓',gender:'여성',colors:['01핑크','02화이트'],sizes:['S','M'],material:'나일론100%',country:'미얀마',washing:'손세탁',manufactured:'2025-08',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=sample',originalDetailUrl:'https://www.giordano.co.kr/detail.jpg',images:{detail:'https://www.giordano.co.kr/detail.jpg',size:'https://www.giordano.co.kr/size.jpg',info:'https://www.giordano.co.kr/info.jpg'}};

test('두 템플릿 팔레트는 확인된 정면만 표시하고 다른 사진은 상세에 유지한다',()=>{
 for(const detailTemplate of [1,2]){
  const p={...product,detailTemplate,smartstoreDetail:{style:product.style,acceptAllFolderPhotos:true,colorImages:{'01핑크':['/smartstore-photo/side','/smartstore-photo/front'],'02화이트':['/smartstore-photo/closeup']},paletteImages:{'01핑크':'/smartstore-photo/front'}}};
  const html=buildSmartstoreDetail(p).html,palette=html.match(/<div data-color-palette[\s\S]*?<\/div>/)?.[0];
  assert(palette);assert.match(palette,/smartstore-photo\/front/);assert.doesNotMatch(palette,/smartstore-photo\/(side|closeup)/);
  assert.match(html,/smartstore-photo\/side/);assert.match(html,/smartstore-photo\/closeup/);if(detailTemplate===1)assert.match(html,/취향에 맞춰, 2가지/);assert.match(html,/data-palette-photo-pending/);assert.match(html,/02화이트/);
 }
});

test('기본 템플릿1과 명시적으로 선택한 템플릿2는 독립적으로 보존한다',()=>{
 const base={...product,detailTemplate:undefined},one=buildSmartstoreDetail(base),two=buildSmartstoreDetail({...base,detailTemplate:2});
 assert.equal(one.templateVariant,1);assert.equal(one.templateLabel,'템플릿 1');assert(one.html.indexOf('data-product-intro')<one.html.indexOf('data-official-detail'));assert(!one.html.includes('data-brand-intro'));assert(one.html.indexOf('data-official-detail')<one.html.indexOf('data-store-banner'));assert(!one.html.includes('data-aida-action'));
 assert.equal(two.templateVariant,2);assert.equal(two.templateLabel,'템플릿 2');assert(two.html.indexOf('data-product-intro')<two.html.indexOf('data-store-banner'));assert(one.html.includes('data-aida="attention"'));assert(two.html.includes('data-intro-layout="benefit-and-mannequin"'));assert(!two.html.includes('data-aida-action'));
 assert.throws(()=>buildSmartstoreDetail({...base,detailTemplate:3}),/템플릿 1 또는 2/);
});

test('모든 의류의 AIDA 순서는 상품·구매 장점부터 시작하고 중복 선택 안내 없이 스토어 배너로 이어진다',()=>{
 const point={title:'편안한 움직임',description:'여유로운 품으로 편안하게 입어요.',evidence:'여유로운 품으로 편안한 착용감을 제공합니다.'};
 for(const name of ['남성 맨투맨','여성 스커트','공용 경량 자켓']){
  const p={...product,name,colorImages:{'01핑크':['https://example.com/current.jpg']},smartstoreDetail:{style:product.style,sellingPoints:[point],colorImages:{'01핑크':['https://example.com/current.jpg']}}},html=buildSmartstoreDetail(p).html;
  const order=['data-product-intro','data-aida="interest"','data-color-palette','id="smartstore-color-0"','data-official-detail','data-store-banner','data-store-footer'].map(marker=>html.indexOf(marker));
  assert(order.every((index,i)=>index>=0&&(!i||index>order[i-1])));assert.doesNotMatch(html,/data-product-hero/);assert.match(html,/data-attention-benefit[^>]*>움직일 때도 편안하게/);assert.doesNotMatch(html,/나의 한 벌 고르기|마음에 드는 색상과|나에게 맞는 한 벌을 선택/);assert.equal((html.match(/<video /g)||[]).length,0);assert(!html.includes('<button'));
 }
});

test('하단 공통 MP4는 기본 제외하며 명시적 includeVideo 옵션일 때만 포함한다',()=>{
 const p={...product,smartstoreDetail:{style:product.style,includeBrandVideo:false}};
 assert.doesNotMatch(buildSmartstoreDetail(p).html,/youtube|<iframe|2026 F\/W FILM|<video/);
 assert.match(buildSmartstoreDetail(p).html,/<section data-official-detail\b/);
 assert.match(buildSmartstoreDetail(product,{includeVideo:true}).html,/smartstore-brand-video\.mp4/);
 assert.doesNotMatch(buildSmartstoreDetail(p,{includeVideo:false}).html,/<video/);
});
test('스마트스토어에만 확정 템플릿·공식 원본·INFORMATION 뒤 백화점 신뢰 안내 적용',()=>{
 const approved=buildSmartstoreDetail(product).html;assert.ok(approved.indexOf('data-store-banner')<approved.indexOf('data-store-footer'));assert.match(approved,/store-discovery-women(?:-[2-4])?\.jpg/);assert.equal(approved.includes('href="https://shopping.naver.com'),false);const lotte=buildDetailContent(product.images,product.colors,{},product.originalDetailUrl).html;
 assert.match(smartstorePlan(product,50000).html,/data-smartstore-template=/);
 assert.doesNotMatch(lotte,/smartstore-template|youtube|benefits|data-shipping-promo/);
 assert(!approved.includes('data-brand-intro'));assert(!approved.includes('영상으로 만나는 지오다노'));
 assert.ok(approved.indexOf('/info.jpg')<approved.indexOf('data-store-footer'));
 assert.match(approved,/100% 백화점 정품/);
 assert.match(approved,/031-8036-3539/);
 assert.match(approved,/상품 문의 및 Q&amp;A/);
 assert.doesNotMatch(approved,/네이버 톡톡|\/benefits\.jpg|benefits-store-reasons\.jpg/);
 assert.doesNotMatch(approved,/<video|youtube|클릭하면 해당 색상|href="#smartstore-color-/);assert.doesNotMatch(approved,/26920|모달|기모|CARE GUIDE/);
 assert.deepEqual(productSellingPoints(product),[]);assert.equal(productSellingPoints({...product,officialDescription:'가벼운 원단을 사용한 경량 패딩 상품입니다.'})[0].evidence,'가벼운 원단을 사용한 경량 패딩 상품입니다.');
 assert.equal((approved.match(/\/detail.jpg/g)||[]).length,1);
 assert.throws(()=>buildSmartstoreDetail({...product,images:{main:'https://www.giordano.co.kr/main.jpg'}}),/중단/);
});
test('색상별 사진은 현재 상품 순서·원본 크기 유지, 중복 삽입과 HTML 주입 방지',()=>{
 const p={...product,originalDetailUrl:null,images:{main:'https://www.giordano.co.kr/main.jpg',info:product.images.info},colorImages:{'02화이트':['https://www.giordano.co.kr/w.jpg'],'01핑크':['https://www.giordano.co.kr/p1.jpg','https://www.giordano.co.kr/p2.jpg']},name:'<script>bad()</script>',smartstoreDetail:undefined};
 const html=buildSmartstoreDetail(p).html;
 assert.ok(html.indexOf('01핑크')<html.indexOf('02화이트'));assert.equal((html.match(/p2.jpg/g)||[]).length,1);assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);
 assert.throws(()=>buildSmartstoreDetail({...p,smartstoreDetail:{style:'111111'}}),/다른 품번/);
 assert.equal(p.name,'<script>bad()</script>');
});
test('공통 템플릿 파일만 동기화하고 마네킨 컷과 상품 초안은 GitHub에서 제외',()=>{
 for(const file of ['benefits.jpg','benefits-store-reasons.jpg','shipping-promo.png','shipping-promo-men.png','shipping-promo-women.png','GowunDodum-Regular.ttf']){
  assert.equal(publishable('public/smartstore-template/'+file),true,file);
 }
 for(const file of ['public/smartstore-template/product.jpg','data/smartstore-details/375908/draft.json','data/375908/smartstore-photo-test.jpg'])assert.equal(publishable(file),false,file);
});
test('다른 품번·색상·외부 경로는 차단하고 사진 매핑과 상품별 소구점으로 저장',async()=>{
 const reviewedProduct={...product,officialDescription:'가벼운 원단의 경량 패딩입니다. 밑단 스트링으로 핏 조절이 가능합니다.'};
 const root=await mkdtemp(path.join(os.tmpdir(),'smartstore-template-'));const folder=path.join(root,'product'),dataRoot=path.join(root,'data'),draftRoot=path.join(dataRoot,'smartstore-details',product.style);
 try{
  await mkdir(folder,{recursive:true});await mkdir(draftRoot,{recursive:true});await prepareVideo(dataRoot);
  for(const key of ['detail','size','info'])await sharp({create:{width:120,height:key==='detail'?300:100,channels:3,background:key==='detail'?'#ac3c56':'white'}}).jpeg().toFile(path.join(folder,key+'.jpg'));
  await sharp({create:{width:300,height:400,channels:3,background:'pink'}}).jpeg().toFile(path.join(draftRoot,'front.jpg'));
  const draft={style:product.style,sourceUrl:product.sourceUrl,photos:[{color:'01핑크',files:['front.jpg']}],sellingPoints:[{title:'경량 패딩',description:'가벼운 원단으로 만든 경량 패딩.',evidence:'가벼운 원단의 경량 패딩입니다.'}]};
  await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify({...draft,style:'000000'}));await assert.rejects(prepareSmartstoreDetail(reviewedProduct,folder,{dataRoot}),/품번/);
  await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify({...draft,photos:[{color:'다른색상',files:['front.jpg']}]}));await assert.rejects(prepareSmartstoreDetail(reviewedProduct,folder,{dataRoot}),/없는 색상/);
  await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify({...draft,photos:[{color:'01핑크',files:['../outside.jpg']}]}));await assert.rejects(prepareSmartstoreDetail(reviewedProduct,folder,{dataRoot}),/폴더 안/);
  await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify(draft));
  const p=await prepareSmartstoreDetail(reviewedProduct,folder,{dataRoot});assert.equal(p.smartstoreDetail.photoCount,1);assert(p.smartstoreDetail.sellingPoints.length>=2);assert(p.smartstoreDetail.sellingPoints.some(p=>/가벼|가볍/.test(p.title)));
  assert.match(localSmartstorePreview(p).html,/smartstore-photo\/[a-f0-9]{24}/);assert.doesNotMatch(localSmartstorePreview(p).html,/기모/);
  const out=path.join(root,'detail.png');const result=await saveSmartstoreDetail(reviewedProduct,folder,out,{dataRoot,videoOptions});
  const meta=await sharp(out,{limitInputPixels:false}).metadata();assert.equal(meta.width,860);assert.ok(meta.height>3500);assert.equal(result.photoCount,1);
  assert.equal(result.includeVideo,false);assert.equal(result.videoAfterTop,null);assert.equal(result.videoPath,null);
  assert(result.officialTop<result.bannerTop,'공식 원본 뒤에 스토어 배너가 이어진다');
  assert.ok(Number.isInteger(result.bannerTop));assert.ok(result.bannerTop<result.footerTop);assert.equal((await sharp(result.bannerPath).metadata()).height,result.footerTop-result.bannerTop);assert.ok(Number.isInteger(result.footerTop));assert.equal((await sharp(result.footerPath).metadata()).height,result.height-result.footerTop);
  assert.deepEqual(await sharp(result.footerPath).raw().toBuffer(),await sharp(out,{limitInputPixels:false}).extract({left:0,top:result.footerTop,width:860,height:result.height-result.footerTop}).raw().toBuffer());
  assert.match(await readFile(result.htmlPath,'utf8'),/data:image\/jpeg;base64,/);
  assert.equal(result.storeVideoPlayback,'disabled');
  assert.ok(result.points.every(p=>!/모달|기모/.test(p.title+p.description)));
  const templateTwo=await saveSmartstoreDetail({...reviewedProduct,detailTemplate:2},folder,path.join(root,'template-two.png'),{dataRoot,videoOptions});assert.equal(templateTwo.templateVariant,2);assert.equal(templateTwo.includeVideo,false);assert(templateTwo.officialTop<templateTwo.bannerTop);assert.equal(templateTwo.renderCacheHit,false);
  const repeated=await saveSmartstoreDetail(reviewedProduct,folder,path.join(root,'repeated.png'),{dataRoot,videoOptions});
  assert.equal(result.renderCacheHit,false);assert.equal(repeated.renderCacheHit,true);assert.equal(repeated.footerTop,result.footerTop);
  assert.deepEqual(await readFile(out),await readFile(path.join(root,'repeated.png')));
  await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify({...draft,headline:'변경한 상품 소개'}));
  const changed=await saveSmartstoreDetail(reviewedProduct,folder,path.join(root,'changed.png'),{dataRoot,videoOptions});assert.equal(changed.renderCacheHit,false);
  assert.notDeepEqual(await readFile(out),await readFile(path.join(root,'changed.png')));
  await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify({...draft,includeBrandVideo:false}));
  const withoutVideo=await prepareSmartstoreDetail(reviewedProduct,folder,{dataRoot});
  assert.equal(withoutVideo.smartstoreDetail.includeBrandVideo,false);
  assert.doesNotMatch(localSmartstorePreview(withoutVideo).html,/youtube|<iframe|2026 F\/W FILM|<video/);
  const noVideoResult=await saveSmartstoreDetail(reviewedProduct,folder,path.join(root,'no-season-video.png'),{dataRoot,videoOptions});
  assert.equal(noVideoResult.includeVideo,false);assert.equal(noVideoResult.videoPath,null);
  assert.doesNotMatch(await readFile(noVideoResult.htmlPath,'utf8'),/youtube|<iframe|2026 F\/W FILM|<video/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('색상 팔레트는 한 줄 최대 4장으로 나열하며 상세 사진 네 번째도 빠뜨리지 않는다',()=>{
 const fourColors=['01화이트','02블랙','03베이지','04그린'];
 const fourHtml=buildSmartstoreDetail({...product,colors:fourColors}).html;
 assert.match(fourHtml,/data-color-palette[^>]*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 const colors=['01화이트','02블랙','03베이지','04그린','12브라운'];const colorImages=Object.fromEntries(colors.map(c=>[c,Array.from({length:4},(_,i)=>'https://example.com/'+c.slice(0,2)+'-'+i+'.jpg')]));
 const html=buildSmartstoreDetail({...product,colors,colorImages}).html;
 assert.match(html,/data-color-palette[^>]*grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);assert.match(html,/12-3.jpg/);assert.equal((html.match(/data-photo-layout="four"/g)||[]).length,5);
});


test('두 템플릿은 현재 선택한 매장 대표사진을 사용하고 변경하면 캐시 입력도 바뀐다',()=>{
 const hero='/smartstore-photo/'+'a'.repeat(24);for(const detailTemplate of [1,2]){const p={...product,detailTemplate,images:{...product.images,main:'https://www.giordano.co.kr/official-main.jpg'},smartstoreDetail:{style:product.style,heroImage:hero,colorImages:{},sellingPoints:[]}};const html=buildSmartstoreDetail(p).html,$=load(html);assert.equal($('[data-product-intro] img').filter((i,n)=>$(n).attr('src')===hero).length,1);assert.equal($('[data-product-intro] img').filter((i,n)=>$(n).attr('src')===p.images.main).length,0);const changed=buildSmartstoreDetail({...p,smartstoreDetail:{...p.smartstoreDetail,heroImage:hero.replace(/a/g,'b')}}).html;assert.notEqual(html,changed);}
});

test('별도 고시 이미지 누락으로 info가 detail URL을 공유해도 상세 미리보기는 전체 detail 원본을 사용한다',()=>{
 const shared='https://www.giordano.co.kr/_gio_on/2026/05416966.jpg';
 const fallbackProduct={...product,images:{main:'https://www.giordano.co.kr/main.jpg',detail:shared,info:shared},smartstoreDetail:{style:product.style,colorImages:{},sellingPoints:[],embeddedOfficialSections:['info']}};
 for(const detailTemplate of [1,2]){
  const html=localSmartstorePreview({...fallbackProduct,detailTemplate}).html;
  const $=load(html);
  const srcs=$('[data-official-detail] img').map((i,n)=>$(n).attr('src')).get();
  assert.ok(srcs.includes('/image/detail'),`템플릿 ${detailTemplate}의 공식 상세 영역에 /image/detail이 들어가야 합니다`);
  assert.ok(!srcs.includes('/image/info'),`템플릿 ${detailTemplate}의 공식 상세 영역이 잘린 /image/info로 덮어쓰이면 안 됩니다`);
 }
});
