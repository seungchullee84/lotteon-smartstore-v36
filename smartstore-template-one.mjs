import {templateMainHeadline} from './smartstore-template-headline.mjs';
import {fitGuideSection} from './smartstore-fit-guide.mjs';
import {storeBannerAsset,STORE_BANNER_ASSET_NAMES} from './smartstore-store-banner.mjs';
import {buildDetailContent} from './detail-html.mjs';
import {colorCaption} from './smartstore-color-copy.mjs';
import {brandVideoHtml,brandVideoHeadingHtml,productVideoUrl} from './smartstore-brand-video.mjs';
import {officialSellingPoints,displaySellingPoints,sellingPointIntro} from './smartstore-selling-points.mjs';
import {sellingPointIcon} from './smartstore-point-icons.mjs';
import {officialTemplateTitle} from './smartstore-template-title.mjs';

export const SMARTSTORE_DETAIL_TEMPLATE='dongtan-minimal-geo-20261221-v4';
export const STORE_SHIPPING_PROMO_ASSET='shipping-promo.png';
export const STORE_SHIPPING_PROMO_ALT='롯데백화점 동탄점 지오다노의 공휴일 포함 주 7일 배송 안내. 주말 출고 상품은 배송 상황에 따라 월요일에 받으실 수 있어요. 오전 11시 30분까지 구매하시면 당일 발송해요. 백화점 정기휴무일은 제외하며, 매장에 재고가 없으면 발송까지 2~3일 더 걸릴 수 있어요.';
export const OFFICIAL_DETAIL_TITLE='디테일까지, 차근차근 살펴보세요.';
const STORE_BENEFITS_ASSET='benefits-store-reasons.jpg';
export const TEMPLATE_ASSET_NAMES=['giordano-official.png','lotte-department-official.png','benefits.jpg',STORE_BENEFITS_ASSET,STORE_SHIPPING_PROMO_ASSET,'shipping.jpg','returns.jpg','store.jpg',...STORE_BANNER_ASSET_NAMES,'GowunDodum-Regular.ttf'];
export const TEMPLATE_ASSET_BASE='https://raw.githubusercontent.com/seungchullee84/lotteon-smartstore-v36/main/public/smartstore-template/';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cleanText=value=>String(value??'').replace(/\s+/g,' ').trim();
const baseStyle="font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#171717;word-break:keep-all;overflow-wrap:break-word;line-height:1.7;";

export function colorPhotoDetailLabel(photoCount){
 return photoCount>1?'<p data-photo-note style="font-size:15px;font-weight:700;letter-spacing:1.8px;color:#7a5c3c;margin:14px 4% 0;line-height:1.6;">DETAIL</p>':'';
}

// 템플릿 1·2 공통 고대비 다크 당일출고 3카드 섹션
export function darkShippingPromoSection(){
 return `<section data-shipping-promo aria-labelledby="store-shipping-heading" style="padding:44px 5%;background:#1c1b19;color:#faf9f6;">`
  +`<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:20px;">`
  +`<span style="padding:6px 14px;border-radius:999px;background:#c5a880;color:#141414;font-size:13px;font-weight:700;">주 7일 · 당일 출고</span>`
  +`<span style="font-size:14px;font-weight:500;color:#c9c3b8;">롯데백화점 동탄점 지오다노 공식 매장</span></div>`
  +`<h2 id="store-shipping-heading" style="margin:0 0 10px;font-size:32px;font-weight:800;letter-spacing:-0.8px;line-height:1.35;color:#ffffff;">주말과 공휴일에도<br>백화점 매장에서 직접 보내드립니다.</h2>`
  +`<p style="margin:0 0 26px;font-size:17px;color:#d5cfc4;line-height:1.6;">공식 매장 직출고 상품으로, 꼼꼼한 검수 후 빠르게 발송해 드립니다.</p>`
  +`<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;">`
  +`<div style="padding:20px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);border-radius:12px;"><div class="ss1-en" style="font-size:12px;font-weight:700;letter-spacing:1.2px;color:#c5a880;margin-bottom:8px;">SAME-DAY</div><div style="font-size:20px;font-weight:700;color:#ffffff;margin-bottom:6px;">오전 11:30 마감</div><div style="font-size:14px;color:#bbb5aa;line-height:1.5;">평일·주말·공휴일 오전 11시 30분 이전 결제 시 당일 출고</div></div>`
  +`<div style="padding:20px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);border-radius:12px;"><div class="ss1-en" style="font-size:12px;font-weight:700;letter-spacing:1.2px;color:#c5a880;margin-bottom:8px;">WEEKEND</div><div style="font-size:20px;font-weight:700;color:#ffffff;margin-bottom:6px;">주 7일 출고</div><div style="font-size:14px;color:#bbb5aa;line-height:1.5;">주말 출고 건은 택배사 일정에 따라 월요일 수령 가능</div></div>`
  +`<div style="padding:20px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);border-radius:12px;"><div class="ss1-en" style="font-size:12px;font-weight:700;letter-spacing:1.2px;color:#c5a880;margin-bottom:8px;">NOTICE</div><div style="font-size:20px;font-weight:700;color:#ffffff;margin-bottom:6px;">백화점 휴무 안내</div><div style="font-size:14px;color:#bbb5aa;line-height:1.5;">정기휴무일 제외 · 매장 재고 소진 시 2~3일 추가 소요</div></div>`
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

function inferHeroCategoryBadge(p){
 const g=/남성|남자|MEN/i.test(String(p?.gender||''))?'MEN':/여성|여자|WOMEN/i.test(String(p?.gender||''))?'WOMEN':'GIORDANO';
 const pool=cleanText(`${p?.rawName||''} ${p?.name||''} ${(p?.sourceCategory||[]).join(' ')}`);
 if(/패딩|다운|코트|자켓|재킷|점퍼|바람막이|베스트|조끼|플리스|OUTER/i.test(pool))return `${g} OUTERWEAR`;
 if(/바지|팬츠|슬랙스|청바지|데님|스커트|치마|레깅스|PANTS/i.test(pool))return `${g} BOTTOMS`;
 if(/니트|스웨터|가디건|카디건/.test(pool))return `${g} KNITWEAR`;
 if(/원피스/.test(pool))return `${g} DRESS`;
 if(/벨트|머플러|양말|모자|장갑|우산/.test(pool))return `${g} ACCESSORIES`;
 return `${g} COLLECTION`;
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
  return `<img src="${safeImage(url)}" alt="${esc(draft?.photoSources?.[src]==='official-model'?alt.replace(/디테일$/,'공식 모델 착용 모습'):alt)}" style="display:block;width:100%;height:auto;border:0;margin:0;${extra}">${draft?.photoSources?.[src]==='official-model'?'<p data-official-model-note style="font-size:15px;font-weight:600;color:#555;line-height:1.6;margin:10px 0 0;text-align:center;">지오다노 공식 모델 착용사진</p>':''}`;
 };
 const common=(name,alt,extra='')=>photo(assetBase+name,alt,extra);
 const sectionHead=(kicker,title,rightMeta='')=>`<div data-section-heading style="display:flex;align-items:flex-end;justify-content:space-between;gap:16px;padding-bottom:20px;border-bottom:2px solid #171717;margin:0 0 34px;"><div><p class="ss1-en" style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:2.2px;color:#7a5c3c;">${esc(kicker)}</p><h2 style="margin:0;font-size:34px;font-weight:800;line-height:1.3;letter-spacing:-0.8px;color:#141414;">${title}</h2></div>${rightMeta?`<span class="ss1-en" style="font-size:15px;font-weight:700;letter-spacing:1.2px;color:#777;white-space:nowrap;">${esc(rightMeta)}</span>`:''}</div>`;
 const divider='<div role="separator" style="height:0;margin:0 5%;border-top:1px solid #e6e2d9;"></div>';

 const name=p.name||p.rawName||'지오다노';
 const titleText=String(draft?.headline||name).trim().replace(/^(?:(?:지오다노|GIORDANO)\s*)+/i,'');
 const headlineBody=titleText?officialTemplateTitle({rawName:titleText,style:p.style}):'';
 const headline='지오다노'+(headlineBody?' '+headlineBody:'');

 const hero=draft?.heroImage?.startsWith('/smartstore-photo/')?draft.heroImage:null;
 const heroAlt='현재 상품 '+p.style+' 매장 마네킹 착용 모습';
 const introLead=sellingPointIntro(points);
 const mainHeadlineText=templateMainHeadline(p,introLead,1);
 const wearing=mannequinWearingNote(p);

 // 핵심 스펙 칩 (공식 팩트 확인 항목만)
 const specChips=[];
 const matShort=summarizeHeroMaterial(p.material);
 if(matShort)specChips.push(['소재',matShort]);
 if(allGroups.length)specChips.push(['컬러',`총 ${allGroups.length} COLORS`]);
 const cleanSizes=(Array.isArray(p.sizes)?p.sizes:[]).map(cleanText).filter(Boolean);
 if(cleanSizes.length)specChips.push(['사이즈',cleanSizes.join(' · ')]);

 const heroKicker=inferHeroCategoryBadge(p);
 const styleNumber=p.style?`<small data-style-number class="ss1-en" style="font-size:14px;font-weight:600;letter-spacing:1.4px;color:#666;">STYLE NO. ${esc(p.style)}</small>`:'';
 const heroSubtitle=points[0]?.description?`<p style="margin:0 0 24px;font-size:19px;font-weight:500;line-height:1.6;color:#4a4a4a;">${esc(points[0].description)}</p>`:'';
 const chipsHtml=specChips.length
  ?`<div data-hero-specs style="display:flex;flex-wrap:wrap;gap:10px;margin:0 0 30px;">${specChips.map(([k,v])=>`<div style="padding:9px 16px;background:#ffffff;border:1px solid #e4e0d7;border-radius:8px;font-size:15px;font-weight:600;color:#222;"><strong style="color:#7a5c3c;margin-right:6px;font-weight:700;">${esc(k)}</strong>${esc(v)}</div>`).join('')}</div>`
  :'';

 // 1. 백화점 미니멀 히어로 (OCR 고대비 + 매장 실착 극대화)
 let body=`<section data-product-intro data-aida="attention" style="padding:38px 5% 52px;background:#faf9f6;">`
  +`<div data-header-logos style="display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:22px;border-bottom:1px solid #e6e2d9;margin:0 0 30px;">`
  +`<div style="display:flex;align-items:center;gap:18px;min-width:0;">`
  +`<div data-giordano-logo style="width:175px;max-width:44%;">${photo(assetBase+'giordano-official.png','지오다노 공식 로고')}</div>`
  +`<span aria-hidden="true" style="width:1px;height:18px;background:#d4cfc4;flex-shrink:0;"></span>`
  +`<div data-lotte-logo style="width:155px;max-width:40%;">${photo(assetBase+'lotte-department-official.png','롯데백화점 공식 로고')}</div>`
  +`</div>`
  +`<span style="padding:7px 14px;border-radius:999px;background:#171717;color:#faf9f6;font-size:13px;font-weight:700;letter-spacing:-0.2px;white-space:nowrap;">동탄롯데백화점 공식 매장</span>`
  +`</div>`
  +`<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px;">`
  +`<span class="ss1-en" style="font-size:14px;font-weight:700;letter-spacing:2px;color:#7a5c3c;">${esc(heroKicker)}</span>${styleNumber}</div>`
  +`<h1 style="margin:0 0 10px;font-size:21px;font-weight:700;line-height:1.45;color:#555;">${esc(headline)}</h1>`
  +`<h2 data-attention-benefit data-template-main-title data-template-default-title="${esc(introLead)}" style="white-space:pre-line;overflow-wrap:anywhere;margin:0 0 16px;font-size:42px;font-weight:800;line-height:1.28;letter-spacing:-1px;color:#141414;">${esc(mainHeadlineText)}</h2>`
  +heroSubtitle
  +chipsHtml
  +(hero?`<div data-product-hero style="border-radius:16px;overflow:hidden;background:#eeece6;">${photo(hero,heroAlt,'aspect-ratio:4/5;object-fit:cover;object-position:center 15%;')}<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px 18px;background:#ffffff;border:1px solid #ece8df;border-top:0;border-radius:0 0 16px 16px;font-size:14px;font-weight:600;color:#555;"><span class="ss1-en">GIORDANO · DONGTAN LOTTE</span><span>매장 마네킹 실제 착용사진${wearing?' ('+esc(wearing)+')':''}</span></div></div>`:'')
  +`</section>`;

 // 2. 공식 팩트 핵심 포인트 2×2 에디토리얼 카드
 if(points.length){
  body+=`<section data-aida="interest" style="padding:64px 5%;background:#ffffff;">`
   +`<div data-product-point-heading>${sectionHead('PRODUCT POINTS','고를 때 확인할 포인트',`01 — ${String(points.length).padStart(2,'0')}`)}</div>`
   +`<div data-product-points data-point-count="${points.length}" style="display:${points.length===4?'grid;grid-template-columns:repeat(2,minmax(0,1fr))':'flex'};gap:16px;align-items:stretch;">`
   +points.map((point,i)=>`<div style="flex:1;min-width:0;padding:28px 26px;background:#faf9f6;border:1px solid #ebe7de;border-radius:14px;"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;"><span class="ss1-en" style="display:inline-block;font-size:13px;font-weight:700;letter-spacing:1.5px;color:#7a5c3c;padding-bottom:8px;border-bottom:2px solid #c5b39b;">POINT ${String(i+1).padStart(2,'0')}</span><div style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;color:#7a5c3c;flex-shrink:0;">${sellingPointIcon(point,p)}</div></div><h3 style="margin:0 0 10px;font-size:24px;font-weight:700;line-height:1.35;letter-spacing:-0.4px;color:#141414;">${esc(point.title)}</h3><p style="margin:0;font-size:17px;font-weight:500;line-height:1.65;color:#444;">${esc(point.description)}</p></div>`).join('')
   +`</div></section>`;
 }

 // 3. 핏 가이드 (해당 품목일 때만)
 body+=fitGuideSection({...p,detailTemplate:1},photo,{interactiveProductTags});

 // 4. 컬러 팔레트 (4열 3:4 고대비 카드)
 const paletteGroups=allGroups.map(g=>({...g,paletteUrl:(draft?.acceptAllFolderPhotos?draft.paletteImages?.[g.color]:g.urls[0])||draft?.paletteImages?.[g.color]}));
 if(paletteGroups.length){
  const palTitle=paletteGroups.length>=10
   ?`취향대로 <strong data-color-count style="font-size:44px;font-weight:800;color:#7a5c3c;white-space:nowrap;">${esc(paletteGroups.length)}가지</strong>`
   :`취향에 맞춰, ${esc(paletteGroups.length)}가지.`;
  body+=`<section data-aida="desire" style="padding:64px 5% 56px;background:#faf9f6;border-top:1px solid #ece8df;">`
   +sectionHead('COLOR PALETTE',palTitle,`${paletteGroups.length} COLORS`)
   +(includeNavigation?'<p style="padding:12px 16px;background:#ffffff;color:#7a5c3c;border-left:3px solid #7a5c3c;font-size:16px;font-weight:700;margin:0 0 20px;">색상 사진을 클릭하면 해당 색상으로 이동합니다.</p>':'')
   +`<div data-color-palette style="display:grid;grid-template-columns:repeat(${Math.min(4,paletteGroups.length)},minmax(0,1fr));gap:24px 14px;align-items:start;">`
   +paletteGroups.map(g=>{
    const isOff=draft?.paletteSources?.[g.color]==='official';
    const tag=includeNavigation&&g.urls.length?`a href="#smartstore-color-${g.index}"`:'div';
    const badgeLabel=isOff?'공식 원본':'매장 실착';
    return `<${tag} style="flex:1;min-width:0;text-decoration:none;color:inherit;">`
     +`<div style="position:relative;border-radius:10px;overflow:hidden;background:#f0ede6;">`
     +(g.paletteUrl
      ?photo(g.paletteUrl,g.color+(isOff?' 공식몰 원본':''),'aspect-ratio:3/4;object-fit:'+(isOff?'contain':'cover')+';')
        +`<span style="position:absolute;top:8px;left:8px;padding:4px 8px;border-radius:4px;background:rgba(23,23,23,0.78);color:#fff;font-size:12px;font-weight:600;line-height:1.2;">${badgeLabel}</span>`
      :'<div data-palette-photo-pending style="aspect-ratio:3/4;display:flex;align-items:center;justify-content:center;background:#f0ede6;color:#666;text-align:center;font-size:16px;padding:8px;">사진 준비 중</div>')
     +`</div>`
     +`<b style="display:block;font-size:17px;font-weight:700;line-height:1.4;margin-top:12px;color:#171717;">${esc(g.color)}</b>`
     +(isOff?'<small data-official-palette-original style="display:block;font-size:13px;color:#666;margin-top:2px;">공식몰 원본</small>':'')
     +`</${includeNavigation&&g.urls.length?'a':'div'}>`;
   }).join('')
   +`</div>`
   +`<p style="font-size:15px;line-height:1.7;margin:26px 0 0;color:#666;">※ 촬영 조명과 화면 설정에 따라 실제 색상과 미세한 차이가 있을 수 있습니다. 공식 상품 이미지도 함께 확인해 주세요.</p>`
   +`</section>`;
 }

 // 5. 매장 마네킹 실착 안내 바 + 색상별 상세 갤러리
 if(groups.length){
  if(draft?.photoCount>0&&groups.some(group=>draft.colorSources?.[group.color]!=='official')){
   body+=`<section data-mannequin-intro style="padding:36px 5% 8px;background:#ffffff;">`
    +`<div style="padding:20px 26px;background:#171717;color:#ffffff;border-radius:12px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">`
    +`<p style="margin:0;font-size:22px;font-weight:700;letter-spacing:-0.4px;color:#ffffff;">매장 마네킹 실제 착용사진</p>`
    +(wearing?`<p data-mannequin-size style="margin:0;font-size:16px;font-weight:600;color:#d8d2c7;">${esc(wearing)}</p>`:'')
    +`</div></section>`;
  }
  for(const group of groups){
   const official=draft?.colorSources?.[group.color]==='official';
   const bg=group.index%2?'#faf9f6':'#ffffff';
   const num=group.color.match(/^\s*(\d+)/)?.[1]||String(group.index+1).padStart(2,'0');
   const cleanColor=group.color.replace(/^\s*\d+\s*/,'')||group.color;
   const caption=colorCaption(group.color,{style:p.style});
   const captionTone=/^#[0-9a-f]{6}$/i.test(String(draft?.captionTones?.[group.color]||''))?draft.captionTones[group.color]:'#666';
   const photoAlt=index=>group.color+(official?' 공식 상품 사진':index===0?' 착용 모습':' 디테일');
   const photos=group.urls.length>=4
    ?`<div data-photo-layout="four" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start;">${group.urls.map((url,i)=>'<div>'+photo(url,photoAlt(i),'border-radius:12px;')+'</div>').join('')}</div>`
    :group.urls.length===3
    ?`<div data-photo-layout="three"><div>${photo(group.urls[0],photoAlt(0),'border-radius:12px;')}</div><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px;align-items:start;">${group.urls.slice(1).map(url=>'<div>'+photo(url,photoAlt(1),'border-radius:12px;')+'</div>').join('')}</div></div>`
    :`<div style="display:flex;gap:8px;align-items:start;"><div style="flex:1;min-width:0;">${photo(group.urls[0],photoAlt(0),'border-radius:12px;')}</div>${group.urls.length>1?`<div style="flex:1;min-width:0;">${group.urls.slice(1).map(url=>photo(url,photoAlt(1),'border-radius:12px;')).join('')}</div>`:''}</div>`;
   body+=`<section id="smartstore-color-${group.index}" style="padding:44px 4%;background:${bg};">`
    +`<div data-section-heading data-color-heading style="display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:14px;border-bottom:1px solid #e6e2d9;margin:0 0 20px;">`
    +`<div style="display:flex;align-items:baseline;gap:12px;"><span class="ss1-en" style="font-size:28px;font-weight:700;color:#7a5c3c;">${esc(num)}</span><h2 style="margin:0;font-size:28px;font-weight:800;letter-spacing:-0.5px;color:#141414;">${esc(cleanColor)}</h2></div>`
    +`<p style="margin:0;font-size:15px;font-weight:600;color:${esc(captionTone)};">${esc(caption)}</p></div>`
    +(official?'<p style="margin:0 0 18px;font-size:15px;font-weight:600;color:#666;">지오다노 공식 상품 사진</p>':'')
    +photos+colorPhotoDetailLabel(group.urls.length)+`</section>`;
  }
 }

 const folderPhotos=draft?.acceptAllFolderPhotos?(draft.providedImages||[]):[];
 if(folderPhotos.length){
  if(!groups.length)body+='<div style="padding:44px 5% 16px;text-align:center;font-size:22px;font-weight:700;">매장 마네킹 실제 착용사진</div>';
  body+='<div data-folder-photos style="padding:0 4% 36px;">'+folderPhotos.map(src=>photo(src,'현재 상품 '+p.style+' 착용사진','border-radius:12px;margin-bottom:8px;')).join('')+'</div>';
 }

 // 6. 주 7일 · 오전 11:30 당일 출고 다크 백화점 카드 (고대비 OCR + 전환력 강화)
 body+=darkShippingPromoSection();

 // 7. 공식 상세 원본 (ONE 업로드 officialTop 앵커 100% 보존 — 중단 네이티브 텍스트가 바로 이 직전에 삽입됨)
 body+=`<section data-official-detail data-aida="desire" style="background:#ffffff;">`
  +`<div style="padding:var(--official-detail-top,56px) 5% var(--official-detail-bottom,28px);text-align:center;">`
  +`<div style="width:165px;margin:0 auto 14px;">${photo(assetBase+'giordano-official.png','지오다노 공식 로고')}</div>`
  +`<h2 style="margin:0 0 8px;font-size:28px;font-weight:800;letter-spacing:-0.6px;color:#141414;">${OFFICIAL_DETAIL_TITLE}</h2>`
  +`<p style="margin:0;font-size:16px;color:#666;">지오다노 공식 원본 이미지와 정확한 사이즈·소재 정보를 확인해 주세요.</p>`
  +`<span aria-hidden="true" style="display:block;width:44px;height:2px;background:#171717;margin:20px auto 0;"></span>`
  +`</div>`;
 const embedded=new Set(p.images.detail?(draft?.embeddedOfficialSections||[]).map(key=>p.images[key]).filter(Boolean):[]);
 const officialSources=(p.images.detail||!groups.length?original.sources:[...new Set(['size','check','info'].map(key=>p.images[key]).filter(Boolean))]).filter(src=>src===p.images.detail||!embedded.has(src));
 for(const src of officialSources)body+=photo(src,'해당 상품의 공식 상세 및 상품정보');
 body+='</section>';

 // 8. 브랜드 필름 (기본 비활성 — 명시적 includeVideo:true일 때만 표시)
 if(includeVideo)body+=divider+brandVideoHtml(videoUrl||productVideoUrl(p));
 else body+=divider;

 // 9. 스토어 배너 (ONE 링크 연결 앵커 bannerTop 유지)
 body+=`<div data-store-banner style="padding:36px 5%;background:#ffffff;">${common(storeBannerAsset(p),'여길 누르면 지오다노 다른 상품을 구경할 수 있어요','border-radius:14px;')}</div>`;

 // 10. 통합 백화점 신뢰 · 출고/교환 안내 · 동탄 매장 카드 (footerTop 앵커 유지, 구식 JPG/형광펜 제거)
 body+=`<div data-store-footer style="background:#faf9f6;border-top:1px solid #e8e4db;padding:52px 5%;">`
  +sectionHead('OFFICIAL STORE PROMISE','동탄 롯데백화점 공식 매장의 약속','AUTH · CARE')
  +`<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:28px;">`
  +`<div style="background:#ffffff;border:1px solid #e8e4db;border-radius:12px;padding:24px 20px;"><div class="ss1-en" style="font-size:12px;font-weight:700;letter-spacing:1.4px;color:#7a5c3c;margin-bottom:10px;">01 · AUTHENTIC</div><h3 style="margin:0 0 8px;font-size:19px;font-weight:700;color:#141414;">100% 백화점 정품</h3><p style="margin:0;font-size:14px;color:#555;line-height:1.6;">롯데백화점 동탄점 지하 1층 지오다노 공식 매장에서 직접 검수 후 출고됩니다.</p></div>`
  +`<div style="background:#ffffff;border:1px solid #e8e4db;border-radius:12px;padding:24px 20px;"><div class="ss1-en" style="font-size:12px;font-weight:700;letter-spacing:1.4px;color:#7a5c3c;margin-bottom:10px;">02 · STOCK</div><h3 style="margin:0 0 8px;font-size:19px;font-weight:700;color:#141414;">넉넉한 매장 물량</h3><p style="margin:0;font-size:14px;color:#555;line-height:1.6;">5만 명 이상 관심 등록 공식 스토어로 인기 컬러·사이즈 재고를 안정적으로 운영합니다.</p></div>`
  +`<div style="background:#ffffff;border:1px solid #e8e4db;border-radius:12px;padding:24px 20px;"><div class="ss1-en" style="font-size:12px;font-weight:700;letter-spacing:1.4px;color:#7a5c3c;margin-bottom:10px;">03 · SUPPORT</div><h3 style="margin:0 0 8px;font-size:19px;font-weight:700;color:#141414;">빠른 1:1 매장 응대</h3><p style="margin:0;font-size:14px;color:#555;line-height:1.6;">사이즈·컬러 고민이 있으시면 네이버 톡톡 문의로 매장에서 직접 안내해 드립니다.</p></div>`
  +`</div>`
  +`<div data-returns-guide style="background:#ffffff;border:1px solid #e8e4db;border-radius:12px;padding:26px 28px;margin-bottom:28px;">`
  +`<h3 style="margin:0 0 16px;font-size:21px;font-weight:800;color:#141414;">출고 · 교환 및 반품 안내</h3>`
  +`<div style="display:flex;gap:16px;padding:10px 0;font-size:15px;line-height:1.6;"><span style="width:110px;flex-shrink:0;font-weight:700;color:#222;">정품 출고</span><span style="color:#444;">모든 상품은 출고 전 오염·불량·부자재 2차 검수 후 안전하게 포장해 발송됩니다.</span></div>`
  +`<div style="display:flex;gap:16px;padding:10px 0;border-top:1px solid #f0ede6;font-size:15px;line-height:1.6;"><span style="width:110px;flex-shrink:0;font-weight:700;color:#222;">교환 · 반품</span><span style="color:#444;">수령 후 7일 이내, 상품 택(TAG) 미제거 및 미착용·미세탁 상태에 한해 가능합니다.</span></div>`
  +`<div style="display:flex;gap:16px;padding:10px 0;border-top:1px solid #f0ede6;font-size:15px;line-height:1.6;"><span style="width:110px;flex-shrink:0;font-weight:700;color:#222;">불가 사유</span><span style="color:#444;">착용 흔적, 향수·화장품 오염, 세탁·수선, 택 훼손 시 교환 및 반품이 어렵습니다.</span></div>`
  +`</div>`
  +`<section style="display:grid;grid-template-columns:1fr 1.15fr;gap:24px;align-items:center;background:#ffffff;border:1px solid #e8e4db;border-radius:14px;padding:24px;">`
  +`<div style="border-radius:10px;overflow:hidden;">${common('store.jpg','매장 안내','aspect-ratio:4/3;object-fit:cover;')}</div>`
  +`<div><p class="ss1-en" style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:1.8px;color:#7a5c3c;">GIORDANO · DONGTAN</p><h3 style="margin:0 0 10px;font-size:25px;font-weight:800;line-height:1.35;color:#141414;">지오다노<br>롯데백화점 동탄점</h3><p style="margin:0;font-size:15px;color:#444;line-height:1.7;">경기도 화성시 동탄역로 160<br>롯데백화점 동탄점 지하 1층 지오다노 공식 매장</p></div>`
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
 [data-product-intro]{padding:26px 5% 34px!important}
 [data-header-logos]{flex-wrap:wrap!important;gap:10px!important;padding-bottom:16px!important;margin-bottom:22px!important}
 [data-product-intro] [data-attention-benefit]{font-size:28px!important}
 [data-product-points]{display:flex!important;flex-direction:column!important;gap:12px!important}
 [data-shipping-promo] > div:last-child{grid-template-columns:1fr!important}
 [data-store-footer] > div:nth-child(2){grid-template-columns:1fr!important}
 [data-store-footer] section{grid-template-columns:1fr!important}
}
</style></head><body>${result.html}</body></html>`};
}
