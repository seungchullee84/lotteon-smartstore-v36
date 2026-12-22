import {templateMainHeadline} from './smartstore-template-headline.mjs';
import {fitGuideSection} from './smartstore-fit-guide.mjs';
import {storeBannerAsset,STORE_BANNER_ASSET_NAMES} from './smartstore-store-banner.mjs';
import {buildDetailContent} from './detail-html.mjs';
import {colorCaption} from './smartstore-color-copy.mjs';
import {brandVideoHtml,brandVideoHeadingHtml,productVideoUrl} from './smartstore-brand-video.mjs';
import {officialSellingPoints,displaySellingPoints,sellingPointIntro} from './smartstore-selling-points.mjs';
import {sellingPointEditorialIcon} from './smartstore-point-icons.mjs';
import {officialTemplateTitle} from './smartstore-template-title.mjs';
import {sizeGuideSection,STAFF_AVATAR_ASSET_NAMES} from './smartstore-size-guide.mjs';

export const SMARTSTORE_DETAIL_TEMPLATE='dongtan-editorial-mobile-20261222-v17';
export const STORE_SHIPPING_PROMO_ASSET='shipping-promo.png';
export const STORE_SHIPPING_PROMO_ALT='롯데백화점 동탄점 지오다노의 공휴일 포함 주 7일 배송 안내. 주말 출고 상품은 배송 상황에 따라 월요일에 받으실 수 있어요. 오전 11시 30분까지 구매하시면 당일 발송해요. 백화점 정기휴무일은 제외하며, 매장에 재고가 없으면 발송까지 2~3일 더 걸릴 수 있어요.';
export const OFFICIAL_DETAIL_TITLE='디테일까지, 차근차근 살펴보세요.';
const STORE_BENEFITS_ASSET='benefits-store-reasons.jpg';
export const TEMPLATE_ASSET_NAMES=['giordano-official.png','lotte-department-official.png','benefits.jpg',STORE_BENEFITS_ASSET,STORE_SHIPPING_PROMO_ASSET,'shipping.jpg','returns.jpg','store.jpg',...STORE_BANNER_ASSET_NAMES,...STAFF_AVATAR_ASSET_NAMES,'GowunDodum-Regular.ttf'];
export const TEMPLATE_ASSET_BASE='https://raw.githubusercontent.com/seungchullee84/lotteon-smartstore-v36/main/public/smartstore-template/';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cleanText=value=>String(value??'').replace(/\s+/g,' ').trim();
const baseStyle="font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#171717;word-break:keep-all;overflow-wrap:break-word;line-height:1.7;";

export function colorPhotoDetailLabel(photoCount){
 return photoCount>1?'<p data-photo-note style="font-size:24px;font-weight:700;letter-spacing:2.4px;color:#7a5c3c;margin:18px 4% 0;line-height:1.5;">DETAIL</p>':'';
}

// 템플릿 1·2 공통 상단 초슬림 주 7일 당일출고 강조 띠 (첫 1~2스크롤 내 핵심 차별점 각인)
export function topShippingStripSection(){
 return `<div data-top-shipping-strip style="padding:22px 44px;background:#171717;border-top:1px solid #2e2b27;color:#ffffff;display:flex;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap;text-align:center;">`
  +`<span style="font-size:23px;font-weight:800;letter-spacing:-0.3px;color:#e5c89b;white-space:nowrap;">주 7일 당일 출고</span>`
  +`<span aria-hidden="true" style="width:1.5px;height:20px;background:#4a4640;flex-shrink:0;"></span>`
  +`<span style="font-size:23px;font-weight:700;letter-spacing:-0.4px;color:#ffffff;line-height:1.35;">평일·주말·공휴일 오전 11:30 이전 결제 시 매장 직출고</span>`
  +`</div>`;
}

// 템플릿 1·2 공통 백화점 스톤 톤 당일출고 안내 바 (모바일 360px 가독성 확보 1열 3행 헤어라인)
export function darkShippingPromoSection(){
 return `<section data-shipping-promo aria-labelledby="store-shipping-heading" style="padding:52px 44px;background:#f6f4ef;border-top:1px solid #dfd9ce;border-bottom:1px solid #dfd9ce;color:#171717;">`
  +`<div style="display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:16px;">`
  +`<span style="font-size:22px;font-weight:700;color:#7a5c3c;">롯데백화점 동탄점 직출고 · 주 7일 발송</span>`
  +`<span style="font-size:21px;font-weight:600;color:#555;">지오다노 공식 매장</span></div>`
  +`<h2 id="store-shipping-heading" style="margin:0 0 32px;font-size:40px;font-weight:800;letter-spacing:-0.8px;line-height:1.38;color:#141414;">평일·주말·공휴일 오전 11:30 이전 결제 시<br>백화점 매장에서 당일 출고됩니다.</h2>`
  +`<div data-shipping-rows style="display:flex;flex-direction:column;border-top:1.5px solid #171717;">`
  +`<div style="display:grid;grid-template-columns:242px minmax(0,1fr);gap:22px;align-items:baseline;padding:24px 0;border-bottom:1px solid #d8d2c6;"><div><div style="font-size:20px;font-weight:700;color:#7a5c3c;margin-bottom:4px;">당일 출고 마감</div><div style="font-size:29px;font-weight:800;color:#141414;line-height:1.28;">오전 11:30 마감</div></div><div style="font-size:25px;font-weight:500;color:#444;line-height:1.55;text-wrap:balance;">평일·주말·공휴일 오전 11시 30분 전 결제 시 당일 발송</div></div>`
  +`<div style="display:grid;grid-template-columns:242px minmax(0,1fr);gap:22px;align-items:baseline;padding:24px 0;border-bottom:1px solid #d8d2c6;"><div><div style="font-size:20px;font-weight:700;color:#7a5c3c;margin-bottom:4px;">주말 발송</div><div style="font-size:29px;font-weight:800;color:#141414;line-height:1.28;">주 7일 출고</div></div><div style="font-size:25px;font-weight:500;color:#444;line-height:1.55;text-wrap:balance;">주말 출고 건은 택배 일정에 따라 월요일 수령 가능</div></div>`
  +`<div style="display:grid;grid-template-columns:242px minmax(0,1fr);gap:22px;align-items:baseline;padding:24px 0;"><div><div style="font-size:20px;font-weight:700;color:#7a5c3c;margin-bottom:4px;">참고 안내</div><div style="font-size:29px;font-weight:800;color:#141414;line-height:1.28;">백화점 휴무일 제외</div></div><div style="font-size:25px;font-weight:500;color:#444;line-height:1.55;text-wrap:balance;">정기휴무일 제외 · 매장 재고 소진 시 2~3일 소요</div></div>`
  +`</div></section>`;
}

// 구 호출처 호환 유지
export function shippingPromoSection(image,{start='#fff',end='#fff'}={}){
 const background='linear-gradient(180deg,'+start+','+end+')';
 return `<section data-shipping-promo aria-labelledby="store-shipping-heading" style="background:${background};">
  <header style="padding:clamp(24px,5vw,42px) 6% clamp(12px,3vw,24px);text-align:center;color:inherit;">
   <p style="margin:0 0 8px;font-size:clamp(14px,2.4vw,19px);line-height:1.6;font-weight:700;">동탄 롯데 지오다노</p>
   <h2 id="store-shipping-heading" style="margin:0;font-size:clamp(21px,3.8vw,31px);line-height:1.45;word-break:keep-all;">주말과 공휴일에도 매장에서 직접 보내드려요.</h2>
  </header>
  <div style="mask-image:linear-gradient(180deg,transparent,#000 4%,#000 96%,transparent);">${image}</div>
 </section>`;
}

export function mannequinWearingNote(p){
 const gender=String(p.gender||'').trim();
 const male=/^(남성|남자|MEN|MALE)$/i.test(gender),female=/^(여성|여자|WOMEN|FEMALE)$/i.test(gender);
 if(!male&&!female)return '';
 const category=Object.values(p.category||{}).filter(v=>typeof v==='string').join(' ')+' '+(p.sourceCategory||[]).join(' ');
 const name=String(p.rawName||p.name||'');
 let bottom=/의류하의|PANTS|바지|팬츠|스커트/i.test(category);
 const top=/의류상의|의류아우터|\bTOP\b|\bOUTER\b/i.test(category);
 if(!bottom&&!top){
  if(/원피스|벨트|가방|양말|모자/.test(name))return '';
  bottom=/바지|팬츠|슬랙스|청바지|반바지|스커트/.test(name);
  if(!bottom&&!/티셔츠|후드|맨투맨|셔츠|니트|스웨터|스웻|스웨트|가디건|자켓|재킷|점퍼|패딩|코트|베스트|조끼|블라우스/.test(name))return '';
 }
 const letterSizing=Array.isArray(p.sizes)&&p.sizes.some(size=>/^(?:X{0,3}S|M|X{0,3}L|[2-5]XL)(?:\s*\([^)]*\))?$/i.test(String(size).normalize('NFKC').trim()));
 const wearingSize=bottom&&!letterSizing?(male?'32':'26'):(male?'L':'S');
 return `${male?'남성':'여성'} ${bottom?'하의':'상의'} · ${wearingSize} 사이즈 착용`;
}

function safeImage(src){
 if(typeof src!=='string'||!(/^(https?:\/\/|\/image\/|\/smartstore-photo\/|\/smartstore-template\/|data:image\/(png|jpeg|webp);base64,|file:\/\/)/.test(src)))throw Error('상세페이지 이미지 주소를 확인해 주세요.');
 return esc(src);
}

export function productSellingPoints(p){
 return officialSellingPoints(p.officialDetailText||p.officialDescription||'');
}

function summarizeHeroMaterial(material){
 const clean=cleanText(material);
 if(!clean)return '';
 if(clean.length<=24)return clean;
 const fibers=[];
 for(const [re,label] of [
  [/캐시미어/,'캐시미어'],
  [/메리노울/,'메리노울'],
  [/(?<![가-힣])(?:울|모)(?:\s*\d|%|$|\s)/,'울'],
  [/린넨|리넨/,'린넨'],
  [/나일론/,'나일론'],
  [/면|코튼/,'면'],
  [/레이온/,'레이온'],
  [/모달/,'모달'],
  [/아크릴/,'아크릴'],
  [/충전재|다운|오리털|거위털/,'경량 충전재'],
  [/폴리에스터/,'폴리에스터'],
  [/폴리우레탄|스판/,'스판'],
 ]){
  if(re.test(clean)&&!fibers.includes(label))fibers.push(label);
  if(fibers.length>=2)break;
 }
 return fibers.length?fibers.join(' · '):clean.slice(0,22);
}

function isFullLengthGarment(p){
 const pool=cleanText(`${p?.rawName||''} ${p?.name||''} ${Object.values(p?.category||{}).filter(v=>typeof v==='string').join(' ')} ${(p?.sourceCategory||[]).join(' ')}`);
 return /바지|팬츠|슬랙스|청바지|데님|스커트|치마|레깅스|원피스|롱코트|롱패딩|트렌치코트|발마칸|맥시|PANTS|의류하의/i.test(pool);
}

export function buildSmartstoreDetail(p,{assetBase=TEMPLATE_ASSET_BASE,imageUrl=src=>src,includeVideo=false,videoUrl,includeNavigation=false,interactiveProductTags=true}={}){
 if(!p?.images)throw Error('먼저 상품 정보를 수집해 주세요.');
 const original=buildDetailContent(p.images,p.colors,p.colorImages,p.originalDetailUrl);
 const draft=p.smartstoreDetail;
 if(draft&&String(draft.style)!==String(p.style))throw Error('다른 품번의 상세페이지 자료는 적용하지 않습니다.');
 const allGroups=(draft?.displayColors||p.colors||[]).map((color,index)=>({color,index,urls:[...new Set(draft?.colorImages?.[color]||p.colorImages?.[color]||[])]}));
 const groups=allGroups.filter(g=>g.urls.length);
 const points=displaySellingPoints(draft?.sellingPoints?.length?draft.sellingPoints.slice(0,4):productSellingPoints(p));
 const sources=[];
 const photo=(src,alt='',extra='')=>{
  const url=imageUrl(src);
  sources.push(src);
  return `<img src="${safeImage(url)}" alt="${esc(draft?.photoSources?.[src]==='official-model'?alt.replace(/디테일$/,'공식 모델 착용 모습'):alt)}" style="display:block;width:100%;height:auto;border:0;margin:0;${extra}">${draft?.photoSources?.[src]==='official-model'?'<p data-official-model-note style="font-size:23px;font-weight:600;color:#555;line-height:1.55;margin:12px 0 0;text-align:center;">지오다노 공식 모델 착용사진</p>':''}`;
 };
 const common=(name,alt,extra='')=>photo(assetBase+name,alt,extra);
 const sectionHead=(title,rightMeta='')=>`<div data-section-heading style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-bottom:20px;border-bottom:1.5px solid #171717;margin:0 0 36px;"><h2 style="margin:0;font-size:44px;font-weight:800;line-height:1.3;letter-spacing:-0.9px;color:#141414;">${title}</h2>${rightMeta?`<span class="ss1-en" style="font-size:22px;font-weight:700;letter-spacing:0.8px;color:#7a5c3c;white-space:nowrap;">${esc(rightMeta)}</span>`:''}</div>`;
 const divider='<div role="separator" style="height:0;margin:0 44px;border-top:1px solid #e6e2d9;"></div>';

 const name=p.name||p.rawName||'지오다노';
 const titleText=String(draft?.headline||name).trim().replace(/^(?:(?:지오다노|GIORDANO)\s*)+/i,'');
 const headlineBody=titleText?officialTemplateTitle({rawName:titleText,style:p.style}):'';
 const headline='지오다노'+(headlineBody?' '+headlineBody:'');

 const hero=draft?.heroImage?.startsWith('/smartstore-photo/')?draft.heroImage:null;
 const heroAlt='현재 상품 '+p.style+' 매장 마네킹 착용 모습';
 const introLead=sellingPointIntro(points);
 const mainHeadlineText=templateMainHeadline(p,introLead,1);
 const wearing=mannequinWearingNote(p);

 // 핵심 스펙 1px 헤어라인 스트립 (둥근 SaaS 칩 대신 백화점 의류 태그 스타일)
 const specChips=[];
 const matShort=summarizeHeroMaterial(p.material);
 if(matShort)specChips.push(['소재',matShort]);
 if(allGroups.length)specChips.push(['컬러',`${allGroups.length}가지`]);
 const cleanSizes=(Array.isArray(p.sizes)?p.sizes:[]).map(cleanText).filter(Boolean);
 if(cleanSizes.length)specChips.push(['사이즈',cleanSizes.join(' · ')]);

 const styleNumber=p.style?`<small data-style-number class="ss1-en" style="font-size:22px;font-weight:700;letter-spacing:1px;color:#666;white-space:nowrap;">STYLE NO. ${esc(p.style)}</small>`:'';
 const chipsHtml=specChips.length
  ?`<div data-hero-specs style="display:flex;flex-direction:column;gap:20px;padding:28px 0;border-top:1px solid #d8d2c6;border-bottom:1px solid #d8d2c6;margin:0 0 44px;">${specChips.map(([k,v])=>`<div style="display:flex;align-items:baseline;gap:20px;font-size:25px;font-weight:600;line-height:1.55;letter-spacing:-0.2px;color:#1c1b19;"><span style="width:94px;flex-shrink:0;color:#7a5c3c;font-weight:700;">${esc(k)}</span><span style="min-width:0;flex:1;">${esc(v)}</span></div>`).join('')}</div>`
  :'';

 // 1. 백화점 룩북 히어로 (모바일 360px 고가독성 대형 타이포 + 각진 룩북 사진)
 let body=`<section data-product-intro data-aida="attention" style="padding:48px 44px 60px;background:#ffffff;">`
  +`<div data-header-logos style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-bottom:28px;border-bottom:1px solid #e6e2d9;margin:0 0 46px;">`
  +`<div style="display:flex;align-items:center;gap:18px;min-width:0;">`
  +`<div data-giordano-logo style="width:186px;max-width:46%;">${photo(assetBase+'giordano-official.png','지오다노 공식 로고')}</div>`
  +`<span aria-hidden="true" style="width:1px;height:20px;background:#d4cfc4;flex-shrink:0;"></span>`
  +`<div data-lotte-logo style="width:164px;max-width:42%;">${photo(assetBase+'lotte-department-official.png','롯데백화점 공식 로고')}</div>`
  +`</div>`
  +`<span style="font-size:22px;font-weight:700;color:#444;letter-spacing:-0.2px;white-space:nowrap;">롯데백화점 동탄점 공식 매장</span>`
  +`</div>`
  +`<div style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:0 0 26px;">`
  +`<h1 style="margin:0;font-size:28px;font-weight:600;line-height:1.52;letter-spacing:-0.2px;color:#444;">${esc(headline)}</h1>${styleNumber}</div>`
  +(mainHeadlineText?`<h2 data-attention-benefit data-template-main-title data-template-default-title="${esc(introLead)}" style="white-space:pre-line;overflow-wrap:anywhere;margin:0 0 38px;font-size:54px;font-weight:800;line-height:1.4;letter-spacing:-0.6px;color:#141414;">${esc(mainHeadlineText)}</h2>`:'')
  +chipsHtml
  +(hero?`<div data-product-hero style="background:#f5f3ee;">${photo(hero,heroAlt,isFullLengthGarment(p)?'':'aspect-ratio:4/5;object-fit:cover;object-position:center 15%;')}</div>`:'')
  +`</section>`
  +topShippingStripSection();

 // 2. 공식 팩트 핵심 포인트 (모바일 1열 행 + 소구점 맞춤 백화점 에디토리얼 아이콘)
 if(points.length){
  body+=`<section data-aida="interest" style="padding:64px 44px;background:#faf9f6;border-top:1px solid #ece8df;">`
   +`<div data-product-point-heading>${sectionHead('고를 때 확인할 포인트',`01 — ${String(points.length).padStart(2,'0')}`)}</div>`
   +`<div data-product-points data-point-count="${points.length}" style="display:flex;flex-direction:column;">`
   +points.map((point,i)=>`<div style="display:grid;grid-template-columns:84px minmax(0,1fr);gap:24px;align-items:start;padding:34px 0;${i?'border-top:1px solid #d8d2c6;':'padding-top:8px;'}"><div style="padding-top:4px;">${sellingPointEditorialIcon(point,p,{size:76})}</div><div style="min-width:0;"><span class="ss1-en" style="display:block;font-size:22px;font-weight:700;letter-spacing:1px;color:#7a5c3c;margin-bottom:10px;line-height:1.25;">POINT ${String(i+1).padStart(2,'0')}</span><h3 style="margin:0 0 14px;font-size:34px;font-weight:800;line-height:1.42;letter-spacing:-0.3px;color:#141414;">${esc(point.title)}</h3><p style="margin:0;font-size:27px;font-weight:500;line-height:1.68;letter-spacing:-0.15px;color:#444;">${esc(point.description)}</p></div></div>`).join('')
   +`</div></section>`;
 }

 // 3. 핏 가이드 (해당 품목일 때만)
 body+=fitGuideSection({...p,detailTemplate:1},photo,{interactiveProductTags});

 // 4. 컬러 팔레트 (한 줄 최대 4장 나열 + 2단 번호/색상명·길이별 폰트로 모바일 가독성 확보)
 const paletteGroups=allGroups.map(g=>({...g,paletteUrl:(draft?.acceptAllFolderPhotos?draft.paletteImages?.[g.color]:g.urls[0])||draft?.paletteImages?.[g.color]}));
 if(paletteGroups.length){
  const paletteCols=Math.min(4,paletteGroups.length);
  const palTitle=paletteGroups.length===1
   ?'컬러 안내'
   :paletteGroups.length>=10
    ?`취향대로 <strong data-color-count style="font-size:52px;font-weight:800;color:#7a5c3c;white-space:nowrap;">${esc(paletteGroups.length)}가지</strong>`
    :`취향에 맞춰, ${esc(paletteGroups.length)}가지.`;
  body+=`<section data-aida="desire" style="padding:64px 36px 56px;background:#ffffff;border-top:1px solid #ece8df;">`
   +sectionHead(palTitle)
   +(includeNavigation?'<p style="padding:14px 18px;background:#faf9f6;color:#7a5c3c;border-left:3px solid #7a5c3c;font-size:23px;font-weight:600;margin:0 0 24px;">색상 사진을 클릭하면 해당 색상으로 이동합니다.</p>':'')
   +`<div data-color-palette style="display:grid;grid-template-columns:repeat(${paletteCols},minmax(0,1fr));gap:28px 14px;align-items:start;">`
   +paletteGroups.map(g=>{
    const isOff=draft?.paletteSources?.[g.color]==='official';
    const tag=includeNavigation&&g.urls.length?`a href="#smartstore-color-${g.index}"`:'div';
    const numMatch=g.color.match(/^\s*(\d{2})\s*(.+)$/);
    const colorNameText=numMatch?numMatch[2]:g.color;
    const nameFontSize=paletteCols>=4
     ?(colorNameText.length>=9?19:colorNameText.length>=7?20:23)
     :(paletteCols<=2?(colorNameText.length>=10?27:30):(colorNameText.length>=9?23:26));
    const numFontSize=paletteCols>=4?19:22;
    const colorLabelHtml=numMatch
     ?`<span class="ss1-en" style="display:block;color:#7a5c3c;font-size:${numFontSize}px;font-weight:800;letter-spacing:0.5px;line-height:1.2;margin-bottom:4px;">${esc(numMatch[1])}</span><span style="display:block;font-size:${nameFontSize}px;font-weight:800;line-height:1.28;letter-spacing:-0.6px;color:#141414;">${esc(numMatch[2])}</span>`
     :`<span style="display:block;font-size:${nameFontSize}px;font-weight:800;line-height:1.28;letter-spacing:-0.6px;color:#141414;">${esc(g.color)}</span>`;
    return `<${tag} style="flex:1;min-width:0;text-decoration:none;color:inherit;">`
     +`<div style="background:#f3f1ec;overflow:hidden;">`
     +(g.paletteUrl
      ?photo(g.paletteUrl,g.color+(isOff?' 공식몰 원본':''),'aspect-ratio:3/4;object-fit:'+(isOff?'contain':'cover')+';')
      :'<div data-palette-photo-pending style="aspect-ratio:3/4;display:flex;align-items:center;justify-content:center;background:#f3f1ec;color:#666;text-align:center;font-size:21px;font-weight:600;padding:10px;">사진 준비 중</div>')
     +`</div>`
     +`<b style="display:block;margin-top:12px;padding-top:10px;border-top:1.5px solid #171717;">${colorLabelHtml}</b>`
     +(isOff?'<small data-official-palette-original style="display:block;font-size:17px;font-weight:600;color:#666;margin-top:4px;">공식 이미지</small>':'')
     +`</${includeNavigation&&g.urls.length?'a':'div'}>`;
   }).join('')
   +`</div>`
   +`<p style="font-size:22px;line-height:1.62;margin:30px 0 0;color:#666;">※ 조명과 화면 설정에 따라 실제 색상과 차이가 있을 수 있습니다. 아래 공식 상세 이미지도 함께 확인해 주세요.</p>`
   +`</section>`;
 }

 // 5. 매장 마네킹 실착 안내 띠 (절제된 1회 표기) + 색상별 각진 룩북 갤러리
 if(groups.length){
  if(draft?.photoCount>0&&groups.some(group=>draft.colorSources?.[group.color]!=='official')){
   body+=`<section data-mannequin-intro style="padding:36px 44px;background:#faf9f6;border-top:1px solid #ece8df;border-bottom:1px solid #ece8df;">`
    +`<div style="display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;">`
    +`<p style="margin:0;font-size:32px;font-weight:800;letter-spacing:-0.6px;color:#141414;">매장 마네킹 실제 착용사진</p>`
    +(wearing?`<p data-mannequin-size style="margin:0;font-size:25px;font-weight:700;color:#7a5c3c;">${esc(wearing)}</p>`:'')
    +`</div></section>`;
  }
  for(const group of groups){
   const official=draft?.colorSources?.[group.color]==='official';
   const bg=group.index%2?'#faf9f6':'#ffffff';
   const num=group.color.match(/^\s*(\d+)/)?.[1]||String(group.index+1).padStart(2,'0');
   const cleanColor=group.color.replace(/^\s*\d+\s*/,'')||group.color;
   const caption=colorCaption(group.color,{style:p.style});
   const captionTone=/^#[0-9a-f]{6}$/i.test(String(draft?.captionTones?.[group.color]||''))?draft.captionTones[group.color]:'#555';
   const photoAlt=index=>group.color+(official?' 공식 상품 사진':index===0?' 착용 모습':' 디테일');
   const photos=group.urls.length>=4
    ?`<div data-photo-layout="four" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start;">${group.urls.map((url,i)=>'<div>'+photo(url,photoAlt(i))+'</div>').join('')}</div>`
    :group.urls.length===3
    ?`<div data-photo-layout="three"><div>${photo(group.urls[0],photoAlt(0))}</div><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px;align-items:start;">${group.urls.slice(1).map(url=>'<div>'+photo(url,photoAlt(1))+'</div>').join('')}</div></div>`
    :`<div style="display:flex;gap:8px;align-items:start;"><div style="flex:1;min-width:0;">${photo(group.urls[0],photoAlt(0))}</div>${group.urls.length>1?`<div style="flex:1;min-width:0;">${group.urls.slice(1).map(url=>photo(url,photoAlt(1))).join('')}</div>`:''}</div>`;
   body+=`<section id="smartstore-color-${group.index}" style="padding:54px 36px;background:${bg};">`
    +`<div data-section-heading data-color-heading style="display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:18px;border-bottom:1.5px solid #171717;margin:0 0 24px;">`
    +`<div style="display:flex;align-items:baseline;gap:16px;"><span class="ss1-en" style="font-size:54px;font-weight:800;line-height:1;letter-spacing:-0.6px;color:#7a5c3c;">${esc(num)}</span><h2 style="margin:0;font-size:52px;font-weight:800;line-height:1.2;letter-spacing:-0.8px;color:#141414;">${esc(cleanColor)}</h2></div>`
    +`<p style="margin:0;font-size:25px;font-weight:600;color:${esc(captionTone)};line-height:1.45;">${esc(caption)}</p></div>`
    +(official?'<p style="margin:0 0 16px;font-size:23px;font-weight:600;color:#666;">지오다노 공식 상품 사진</p>':'')
    +photos+colorPhotoDetailLabel(group.urls.length)+`</section>`;
  }
 }

 const folderPhotos=draft?.acceptAllFolderPhotos?(draft.providedImages||[]):[];
 if(folderPhotos.length){
  if(!groups.length)body+='<div style="padding:48px 44px 20px;text-align:center;font-size:32px;font-weight:800;">매장 마네킹 실제 착용사진</div>';
  body+='<div data-folder-photos style="padding:0 36px 40px;">'+folderPhotos.map(src=>photo(src,'현재 상품 '+p.style+' 착용사진','margin-bottom:8px;')).join('')+'</div>';
 }

 // 5.5 동탄 롯데백화점 매니저 체형별 사이즈 추천 가이드 (의류 기본 ON · 잡화/단일사이즈 자동 숨김 · 품번별 수정/OFF 지원)
 body+=sizeGuideSection(p,{mannequinNote:wearing,assetBase,imageUrl,usePhotoAvatars:true});

 // 6. 공식 상세 원본 (ONE 업로드 officialTop 앵커 100% 보존)
 body+=`<section data-official-detail data-aida="desire" style="background:#ffffff;">`
  +`<div style="padding:var(--official-detail-top,56px) 44px var(--official-detail-bottom,32px);text-align:center;">`
  +`<div style="width:184px;margin:0 auto 18px;">${photo(assetBase+'giordano-official.png','지오다노 공식 로고')}</div>`
  +`<h2 style="margin:0 0 12px;font-size:40px;font-weight:800;letter-spacing:-0.7px;line-height:1.34;color:#141414;">${OFFICIAL_DETAIL_TITLE}</h2>`
  +`<p style="margin:0;font-size:25px;font-weight:500;color:#555;line-height:1.55;">지오다노 공식 이미지와 정확한 사이즈·소재 정보를 확인해 주세요.</p>`
  +`<span aria-hidden="true" style="display:block;width:48px;height:2px;background:#171717;margin:26px auto 0;"></span>`
  +`</div>`;
 const embedded=new Set(p.images.detail?(draft?.embeddedOfficialSections||[]).map(key=>p.images[key]).filter(Boolean):[]);
 const officialSources=(p.images.detail||!groups.length?original.sources:[...new Set(['size','check','info'].map(key=>p.images[key]).filter(Boolean))]).filter(src=>src===p.images.detail||!embedded.has(src));
 for(const src of officialSources)body+=photo(src,'해당 상품의 공식 상세 및 상품정보');
 body+='</section>';

 // 7. 백화점 스톤 톤 주 7일 당일 출고 안내 바 (공식 상세 INFORMATION 바로 아래)
 body+=darkShippingPromoSection();

 // 8. 브랜드 필름 (기본 비활성 — 명시적 includeVideo:true일 때만 표시)
 if(includeVideo)body+=divider+brandVideoHtml(videoUrl||productVideoUrl(p));
 else body+=divider;

 // 9. 스토어 배너 (ONE 링크 연결 앵커 bannerTop 유지 · 9종 화보별 인물 위치 정밀 크롭)
 const bannerFile=storeBannerAsset(p);
 const bannerCrop=bannerFile.endsWith('-3.jpg')
  ?'width:860px;max-width:none;height:100%;min-height:420px;object-fit:cover;object-position:left center;margin-left:-20px;'
  :bannerFile.endsWith('-4.jpg')
  ?'width:860px;max-width:none;height:100%;min-height:420px;object-fit:cover;object-position:right center;margin-left:-542px;'
  :'width:860px;max-width:none;height:100%;min-height:420px;object-fit:cover;object-position:right center;margin-left:-555px;';
 body+=`<div data-store-banner style="padding:40px 44px;background:#ffffff;">`
  +`<div style="display:grid;grid-template-columns:minmax(0,1fr) 290px;align-items:stretch;background:#f4f1ea;border-top:2px solid #171717;border-bottom:1px solid #dfd9ce;overflow:hidden;">`
  +`<div style="padding:44px 36px;display:flex;flex-direction:column;justify-content:center;">`
  +`<p style="margin:0 0 12px;font-size:22px;font-weight:700;color:#7a5c3c;">롯데백화점 동탄점 · 지오다노</p>`
  +`<h2 style="margin:0 0 16px;font-size:44px;font-weight:800;line-height:1.3;letter-spacing:-0.9px;color:#141414;">마음에 드는 옷,<br>더 살펴보세요.</h2>`
  +`<p style="margin:0 0 30px;font-size:24px;font-weight:500;color:#444;line-height:1.55;">여길 누르면 지오다노 다른 상품을<br>구경할 수 있어요.</p>`
  +`<div style="display:inline-flex;align-items:center;justify-content:space-between;gap:18px;padding:18px 28px;background:#171717;color:#faf9f6;font-size:26px;font-weight:700;width:max-content;max-width:100%;"><span>다른 상품 보러 가기</span><span aria-hidden="true">→</span></div>`
  +`</div>`
  +`<div style="width:290px;min-height:420px;overflow:hidden;background:#ece8df;">${common(bannerFile,'여길 누르면 지오다노 다른 상품을 구경할 수 있어요',bannerCrop)}</div>`
  +`</div></div>`;

 // 10. 통합 백화점 신뢰 · 출고/교환 안내 · 동탄 매장 및 상담 전화 안내 (모바일 1열 고가독성)
 body+=`<div data-store-footer style="background:#faf9f6;border-top:1px solid #e6e2d9;padding:60px 44px;">`
  +sectionHead('동탄 롯데백화점 공식 매장 안내')
  +`<div data-store-reasons style="display:flex;flex-direction:column;padding-bottom:24px;border-bottom:1.5px solid #d8d2c6;margin-bottom:44px;">`
  +`<div style="display:grid;grid-template-columns:64px minmax(0,1fr);gap:18px;align-items:start;padding:0 0 26px;border-bottom:1px solid #e6e2d9;"><div class="ss1-en" style="font-size:28px;font-weight:800;color:#7a5c3c;line-height:1.25;">01</div><div><h3 style="margin:0 0 8px;font-size:32px;font-weight:800;color:#141414;line-height:1.32;">100% 백화점 정품</h3><p style="margin:0;font-size:26px;font-weight:500;color:#444;line-height:1.6;">롯데백화점 동탄점 지하 1층 지오다노 공식 매장에서 직접 검수해 출고합니다.</p></div></div>`
  +`<div style="display:grid;grid-template-columns:64px minmax(0,1fr);gap:18px;align-items:start;padding:26px 0;border-bottom:1px solid #e6e2d9;"><div class="ss1-en" style="font-size:28px;font-weight:800;color:#7a5c3c;line-height:1.25;">02</div><div><h3 style="margin:0 0 8px;font-size:32px;font-weight:800;color:#141414;line-height:1.32;">넉넉한 매장 물량</h3><p style="margin:0;font-size:26px;font-weight:500;color:#444;line-height:1.6;">5만 명 이상 관심 등록된 공식 스토어로 인기 컬러와 사이즈 재고를 안정적으로 보유합니다.</p></div></div>`
  +`<div style="display:grid;grid-template-columns:64px minmax(0,1fr);gap:18px;align-items:start;padding:26px 0 8px;"><div class="ss1-en" style="font-size:28px;font-weight:800;color:#7a5c3c;line-height:1.25;">03</div><div><h3 style="margin:0 0 8px;font-size:32px;font-weight:800;color:#141414;line-height:1.32;">상품 문의 · Q&amp;A 응대</h3><p style="margin:0;font-size:26px;font-weight:500;color:#444;line-height:1.6;">사이즈나 색상 문의는 상품 문의 및 Q&amp;A로 남겨 주시면 매장 상담시간 내 순차 답변드립니다.</p></div></div>`
  +`</div>`
  +`<div data-returns-guide style="padding-bottom:44px;border-bottom:1.5px solid #d8d2c6;margin-bottom:44px;">`
  +`<h3 style="margin:0 0 24px;font-size:34px;font-weight:800;color:#141414;letter-spacing:-0.5px;">출고 · 교환 및 반품 안내</h3>`
  +`<div style="display:flex;gap:22px;padding:18px 0;border-top:1px solid #d8d2c6;font-size:26px;line-height:1.58;"><span style="width:166px;flex-shrink:0;font-weight:800;color:#141414;">정품 검수</span><span style="color:#444;font-weight:500;">출고 전 오염·불량·부자재를 한 번 더 확인한 뒤 포장해 보내드립니다.</span></div>`
  +`<div style="display:flex;gap:22px;padding:18px 0;border-top:1px solid #e6e2d9;font-size:26px;line-height:1.58;"><span style="width:166px;flex-shrink:0;font-weight:800;color:#141414;">교환 · 반품</span><span style="color:#444;font-weight:500;">수령 후 7일 이내 미착용·택 미제거 상태에서 가능합니다. (왕복 6,000원 동일 · 환불금 차감 권장)</span></div>`
  +`<div style="display:flex;gap:22px;padding:18px 0;border-top:1px solid #e6e2d9;font-size:26px;line-height:1.58;"><span style="width:166px;flex-shrink:0;font-weight:800;color:#141414;">빠른 교환</span><span style="color:#444;font-weight:500;">일반 교환은 5~8일 정도 소요되므로, 기존 상품 반품 후 재주문하시면 가장 빠르게 받으실 수 있습니다.</span></div>`
  +`<div style="display:flex;gap:22px;padding:18px 0;border-top:1px solid #e6e2d9;font-size:26px;line-height:1.58;"><span style="width:166px;flex-shrink:0;font-weight:800;color:#141414;">불가 사유</span><span style="color:#444;font-weight:500;">착용 흔적, 향수·화장품 오염, 세탁·수선, 택 훼손 시 교환 및 반품이 어렵습니다.</span></div>`
  +`</div>`
  +`<section style="display:flex;flex-direction:column;gap:28px;">`
  +`<div>${common('store.jpg','매장 안내','aspect-ratio:16/10;object-fit:cover;')}</div>`
  +`<div><p style="margin:0 0 8px;font-size:22px;font-weight:700;color:#7a5c3c;">오프라인 공식 매장 · 상담 안내</p><h3 style="margin:0 0 12px;font-size:36px;font-weight:800;line-height:1.3;color:#141414;">지오다노 롯데백화점 동탄점</h3><p style="margin:0 0 22px;font-size:26px;font-weight:500;color:#444;line-height:1.6;">경기도 화성시 동탄역로 160<br>롯데백화점 동탄점 지하 1층 지오다노</p><div style="padding-top:22px;border-top:1px solid #d8d2c6;"><div class="ss1-en" style="font-size:42px;font-weight:800;color:#141414;letter-spacing:0.4px;line-height:1.2;margin-bottom:10px;">031-8036-3539</div><p style="margin:0;font-size:25px;font-weight:600;color:#333;line-height:1.6;">평일 10:30 ~ 20:00 · 주말 10:30 ~ 20:30<br><span style="color:#666;font-size:23px;font-weight:500;">매장 응대로 통화가 지연될 수 있어 상품 문의·Q&amp;A 이용을 권장합니다.</span></p></div></div>`
  +`</section></div>`;

 return {html:`<div data-smartstore-template="${SMARTSTORE_DETAIL_TEMPLATE}" style="${baseStyle}max-width:860px;margin:0 auto;background:#ffffff;text-align:left;">${body}</div>`,sources:[...new Set(sources)],template:SMARTSTORE_DETAIL_TEMPLATE,points,brandIntro:null};
}

export function smartstoreDetailDocument(p,options={}){
 const result=buildSmartstoreDetail(p,options);
 const font=options.fontUrl;
 const pf=options.pretendardFonts||{};
 const fontFaces=[
  pf.pretSemi?`@font-face{font-family:'Pretendard';src:url('${esc(pf.pretSemi)}') format('woff2');font-weight:500;font-display:swap}`:'',
  pf.pretSemi?`@font-face{font-family:'Pretendard';src:url('${esc(pf.pretSemi)}') format('woff2');font-weight:600;font-display:swap}`:'',
  pf.pretBold?`@font-face{font-family:'Pretendard';src:url('${esc(pf.pretBold)}') format('woff2');font-weight:700;font-display:swap}`:'',
  pf.pretExtra?`@font-face{font-family:'Pretendard';src:url('${esc(pf.pretExtra)}') format('woff2');font-weight:800;font-display:swap}`:'',
  pf.pop500?`@font-face{font-family:'Poppins';src:url('${esc(pf.pop500)}') format('woff2');font-weight:500;font-display:swap}`:'',
  pf.pop700?`@font-face{font-family:'Poppins';src:url('${esc(pf.pop700)}') format('woff2');font-weight:700;font-display:swap}`:'',
  font?`@font-face{font-family:GowunDodum;src:url('${esc(font)}') format('truetype');font-weight:400;font-display:swap}`:'',
 ].filter(Boolean).join('\n');

 return {...result,html:`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(p.style)} · 스마트스토어 상세페이지</title><style>${fontFaces}
*{box-sizing:border-box}html{scrollbar-width:none}html::-webkit-scrollbar{display:none}
body{margin:0;background:#ecebe7;-webkit-font-smoothing:antialiased}
body>div{max-width:860px!important}
img{max-width:100%}
.ss1-en{font-family:'Poppins','Pretendard',sans-serif}
h1,h2,h3,b,strong{word-break:keep-all;overflow-wrap:break-word;text-wrap:pretty}
[data-attention-benefit]:empty{display:none}
@media(max-width:600px){
 [data-product-intro]{padding:26px 20px 34px!important}
 [data-header-logos]{flex-wrap:wrap!important;gap:10px!important;padding-bottom:16px!important;margin-bottom:22px!important}
 [data-product-intro] [data-attention-benefit]{font-size:32px!important}
 [data-shipping-promo]{padding:32px 20px!important}
 [data-top-shipping-strip]{padding:16px 20px!important;gap:10px!important}
 [data-size-guide]{padding:36px 20px!important}
 [data-shipping-rows] > div{grid-template-columns:1fr!important;gap:8px!important}
 [data-store-banner]{padding:28px 20px!important}
 [data-store-banner] > div{grid-template-columns:1fr!important}
 [data-store-banner] > div > div:last-child{display:none!important}
 [data-store-footer]{padding:36px 20px!important}
}
</style></head><body>${result.html}</body></html>`};
}
