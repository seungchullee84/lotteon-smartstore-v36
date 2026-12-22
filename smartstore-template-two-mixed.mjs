import {templateMainHeadline} from './smartstore-template-headline.mjs';
import {buildDetailContent} from './detail-html.mjs';
import {colorCaption} from './smartstore-color-copy.mjs';
import {displaySellingPoints} from './smartstore-selling-points.mjs';
import {sellingPointEditorialIcon} from './smartstore-point-icons.mjs';
import {colorPhotoDetailLabel,mannequinWearingNote,productSellingPoints,STORE_SHIPPING_PROMO_ASSET,STORE_SHIPPING_PROMO_ALT,topShippingStripSection,darkShippingPromoSection,OFFICIAL_DETAIL_TITLE} from './smartstore-template-one.mjs';
import {officialTemplateTitle} from './smartstore-template-title.mjs';
import {productVideoUrl,BRAND_VIDEO_HEADING_HEIGHT} from './smartstore-brand-video.mjs';
import {STORE_BANNER_URL} from './smartstore-store-banner.mjs';
import {templateTwoTheme,templateTwoHeadline} from './smartstore-template-two-theme.mjs';
import {templateTwoFooter} from './smartstore-template-two-footer.mjs';
import {templateTwoCss} from './smartstore-template-two-style.mjs';
import {templateTwoSxoBody,templateTwoSxoCss} from './smartstore-template-two-sxo.mjs';
import {sizeGuideSection,STAFF_AVATAR_ASSET_NAMES} from './smartstore-size-guide.mjs';

export {mannequinWearingNote,productSellingPoints};
export const SMARTSTORE_DETAIL_TEMPLATE='dongtan-editorial-magazine-20261222-v13';
const shippingPromoAssets={men:'shipping-promo-men.png',women:'shipping-promo-women.png',neutral:STORE_SHIPPING_PROMO_ASSET};
export const TEMPLATE_ASSET_NAMES=['giordano-official.png','lotte-department-official.png','store.jpg','GowunDodum-Regular.ttf',...Object.values(shippingPromoAssets),...STAFF_AVATAR_ASSET_NAMES];
export const TEMPLATE_ASSET_BASE='https://raw.githubusercontent.com/seungchullee84/lotteon-smartstore-v36/main/public/smartstore-template/';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safe(src){if(typeof src!=='string'||!(/^(https?:\/\/|\/image\/|\/smartstore-photo\/|\/smartstore-template\/|data:image\/(png|jpeg|webp);base64,|file:\/\/)/.test(src)))throw Error('상세페이지 이미지 주소를 확인해 주세요.');return esc(src);}

export function buildSmartstoreDetail(p,{assetBase=TEMPLATE_ASSET_BASE,imageUrl=src=>src,includeVideo=false,videoUrl,includeNavigation=false}={}){
 if(!p?.images)throw Error('먼저 상품 정보를 수집해 주세요.');
 const original=buildDetailContent(p.images,p.colors,p.colorImages,p.originalDetailUrl),draft=p.smartstoreDetail;
 if(draft&&String(draft.style)!==String(p.style))throw Error('다른 품번의 상세페이지 자료는 적용하지 않습니다.');
 const groups=(draft?.displayColors||p.colors||[]).map((color,index)=>({color,index,urls:[...new Set(draft?.colorImages?.[color]||p.colorImages?.[color]||[])]}));
 const points=displaySellingPoints(draft?.sellingPoints?.length?draft.sellingPoints.slice(0,4):productSellingPoints(p));
 const theme=templateTwoTheme(p),headline=templateTwoHeadline(p,points),name=officialTemplateTitle(p),sources=[];
 const photo=(src,alt)=>{const url=imageUrl(src);sources.push(src);return `<img src="${safe(url)}" alt="${esc(alt)}">`;};
 const common=(file,alt)=>photo(assetBase+file,alt);
 const vars=Object.entries(theme).filter(([,v])=>/^#[a-f0-9]{6}$/i.test(v)).map(([k,v])=>'--'+k+':'+v).join(';');
 const hero=draft?.heroImage?.startsWith('/smartstore-photo/')?draft.heroImage:null;

 let body=`<header class="ss2-header"><div class="ss2-logo" data-giordano-logo>${common('giordano-official.png','지오다노 공식 홈페이지 로고')}</div><div class="ss2-lotte-logo" data-lotte-logo>${common('lotte-department-official.png','롯데백화점 공식 로고')}</div><span class="ss2-meta">${theme.key==='women'?'WOMEN':theme.key==='men'?'MEN':''}</span></header>`;

 body+=`<section data-product-intro data-intro-layout="benefit-and-mannequin" data-editorial-layout="magazine-half-dark" class="ss2-intro${hero?'':' ss2-no-hero'}"><div class="ss2-intro-band"><div class="ss2-intro-topbar"><span class="ss2-intro-store">동탄롯데백화점 공식 매장</span><div class="ss2-product-line"><span>${esc(name)}</span><small data-style-number>STYLE NO. ${esc(p.style)}</small></div></div><p class="ss2-kicker">${esc(name)}</p><h1 data-benefit-headline data-template-main-title data-template-default-title="${esc(headline.join('\n'))}" style="white-space:pre-line;overflow-wrap:anywhere;">${templateMainHeadline(p)?esc(templateMainHeadline(p)):headline.map(line=>'<span style="display:block">'+esc(line)+'</span>').join('')}</h1></div>${hero?'<div class="ss2-hero-wrap"><div class="ss2-hero-frame">'+photo(hero,'현재 상품 '+p.style+' 매장 마네킹 착용 모습')+'</div><div class="ss2-photo-signature"><span>GIORDANO</span><span>매장 마네킹 실제 착용사진</span></div></div>':'<div class="ss2-photo-signature ss2-photo-signature-empty"><span>GIORDANO</span><span></span></div>'}</section>`;
 body+=topShippingStripSection();

 if(includeVideo){
  body+=`<section data-brand-video-heading class="ss2-video-title" style="height:${BRAND_VIDEO_HEADING_HEIGHT}px"><p>GIORDANO FILM</p><h2>지오다노가 담은 일상의 순간</h2></section>`;
  const videoSource=videoUrl||productVideoUrl(p);
  if(typeof videoSource!=='string'||/^(?:javascript|data):/i.test(videoSource))throw Error('브랜드 영상 주소를 확인해 주세요.');
  body+=`<section data-brand-video="mp4" class="ss2-video"><video src="${esc(videoSource)}" title="지오다노 브랜드 영상" controls autoplay muted loop playsinline preload="metadata"></video></section>`;
 }

 if(groups.length){
  const paletteCols=Math.min(4,groups.length);
  body+=`<section class="ss2-palette"><div class="ss2-section-bar"><h2 class="ss2-section-title">색상, 한눈에 비교해 보세요.</h2><span class="ss2-section-index">${groups.length} COLORS</span></div><div data-color-palette class="ss2-palette-grid" data-palette-cols="${paletteCols}" style="--columns:${paletteCols}">`;
  for(const g of groups){
   const front=(draft?.acceptAllFolderPhotos?draft.paletteImages?.[g.color]:g.urls[0])||draft?.paletteImages?.[g.color],tag=includeNavigation&&g.urls.length?'a':'div';
   const numMatch=g.color.match(/^\s*(\d{2})\s*(.+)$/);
   const colorNameText=numMatch?numMatch[2]:g.color;
   const sizeClass=colorNameText.length>=9?' ss2-palette-label-long':colorNameText.length>=7?' ss2-palette-label-mid':'';
   const labelHtml=numMatch
    ?`<span class="ss2-palette-num">${esc(numMatch[1])}</span><span class="ss2-palette-label${sizeClass}">${esc(numMatch[2])}</span>`
    :`<span class="ss2-palette-label${sizeClass}">${esc(g.color)}</span>`;
   body+=`<${tag} class="ss2-palette-item" data-palette-color="${esc(g.color)}"${tag==='a'?' href="#smartstore-color-'+g.index+'"':''}><div class="ss2-palette-photo">${front?photo(front,g.color+(draft?.paletteSources?.[g.color]==='official'?' 공식 상품 사진':' 정면')):'<div data-palette-photo-pending class="ss2-pending">사진 준비 중</div>'}</div><span class="ss2-palette-name">${labelHtml}</span>${draft?.paletteSources?.[g.color]==='official'?'<small data-official-palette-original style="display:block;font-size:17px;font-weight:600;color:#666;margin-top:4px;">공식몰 원본</small>':''}</${tag}>`;
  }
  body+='</div><p class="ss2-source-note">촬영 조명과 화면 설정에 따라 실제 색상과 차이가 있을 수 있습니다.</p></section>';

  const hasStorePhotos=groups.some(g=>draft?.colorImages?.[g.color]?.length&&draft.colorSources?.[g.color]!=='official');
  if(hasStorePhotos){
   const wearing=mannequinWearingNote(p);
   body+=`<div class="ss2-mannequin-band"><div class="ss2-photo-heading" data-mannequin-intro>매장 마네킹 실제 착용사진</div>${wearing?'<p data-mannequin-size class="ss2-source-note">'+esc(wearing)+'</p>':''}</div>`;
  }

  for(const g of groups){
   if(!g.urls.length)continue;
   const official=draft?.colorSources?.[g.color]==='official';
   const photos=g.urls.map((url,i)=>{
    const alt=g.color+' '+(official?'공식 상품 사진':i===0?'착용 모습':'디테일');
    const note=draft?.photoSources?.[url]==='official-model'?'<p data-official-model-note class="ss2-source-note">지오다노 공식 모델 착용사진</p>':'';
    return '<figure>'+photo(url,alt)+note+'</figure>';
   }).join('');
   const countAttr=g.urls.length===3?' data-count-three':g.urls.length>3?' data-count-many':'';
   body+=`<section id="smartstore-color-${g.index}" data-color-name="${esc(g.color)}" data-color-source="${official?'official':'store'}" class="ss2-color"><div class="ss2-color-head"><span class="ss2-color-number">${esc(g.color.match(/^\s*(\d+)/)?.[1]||String(g.index+1).padStart(2,'0'))}</span><h2>${esc(g.color.replace(/^\s*\d+\s*/,''))}</h2><span class="ss2-caption">${esc(colorCaption(g.color,{style:p.style}))}</span></div>${official?'<p class="ss2-source-note">지오다노 공식 상품 사진</p>':''}<div class="ss2-color-photos"${countAttr}>${photos}</div>${colorPhotoDetailLabel(g.urls.length)}</section>`;
  }
 }

 if(draft?.acceptAllFolderPhotos&&draft.providedImages?.length)body+='<div data-folder-photos>'+draft.providedImages.map(src=>photo(src,'현재 상품 '+p.style+' 착용사진')).join('')+'</div>';

 if(points.length){
  body+=`<section class="ss2-points"><div class="ss2-section-bar"><h2 data-product-point-heading class="ss2-section-title">이 옷을 고르는 이유</h2><span class="ss2-section-index">01 / ${String(points.length).padStart(2,'0')}</span></div><div data-product-points data-point-count="${points.length}" class="ss2-point-grid">${points.map((point,i)=>`<div class="ss2-point-row"><div class="ss2-point-icon">${sellingPointEditorialIcon(point,p,{size:76})}</div><div class="ss2-point-copy"><span class="ss2-point-num">POINT ${String(i+1).padStart(2,'0')}</span><h3>${esc(point.title)}</h3><p>${esc(point.description)}</p></div></div>`).join('')}</div></section>`;
 }

 body+=sizeGuideSection(p,{mannequinNote:mannequinWearingNote(p),assetBase,imageUrl,usePhotoAvatars:true});
 body+=`<section data-official-detail-bridge class="ss2-detail-bridge"><div class="ss2-detail-bridge-logo">${common('giordano-official.png','지오다노 공식 홈페이지 로고')}</div><h2>상품을 조금 더 자세히</h2><p>공식 이미지와 상품 정보를 확인해 주세요.</p><span class="ss2-detail-bridge-rule" aria-hidden="true"></span></section>`;

 const embedded=new Set(p.images.detail?(draft?.embeddedOfficialSections||[]).map(k=>p.images[k]).filter(Boolean):[]);
 const officialSources=original.sources.filter(src=>src===p.images.detail||!embedded.has(src));
 body+='<section data-official-detail class="ss2-official"><div class="ss2-section-bar"><h2 class="ss2-section-title">'+OFFICIAL_DETAIL_TITLE+'</h2><span class="ss2-section-index">OFFICIAL DETAIL</span></div>'+officialSources.map(src=>'<figure>'+photo(src,'현재 상품의 공식 상세 및 상품정보')+'</figure>').join('')+'</section>';

 body+=darkShippingPromoSection();

 body+=`<section data-store-banner><a class="ss2-banner" href="${STORE_BANNER_URL}" target="_blank" rel="noopener" aria-label="다른 상품 보기 · 공식 스토어로 이동"><div class="ss2-banner-copy"><span class="ss2-banner-badge">MORE ITEMS</span><h2><strong>다른 상품도</strong><br>살펴보세요.</h2><span class="ss2-banner-action">다른 상품 보러 가기 <b aria-hidden="true">↗</b></span><p>이 배너를 누르면 스토어로 이동합니다.</p></div>${p.images.main?'<div class="ss2-banner-model">'+photo(p.images.main,'현재 상품의 지오다노 공식 상품사진')+'</div>':''}</a></section>`;

 body+=templateTwoFooter(common);
 body=templateTwoSxoBody(body,p,name,points);

 return {html:`<style>${templateTwoCss}\n${templateTwoSxoCss}</style><div data-smartstore-template="${SMARTSTORE_DETAIL_TEMPLATE}" data-template-theme="${theme.key}"${theme.needsGenderReview?' data-gender-review="required"':''} class="ss2" style="${vars}">${body}</div>`,sources:[...new Set(sources)],template:SMARTSTORE_DETAIL_TEMPLATE,points,brandIntro:null,theme:theme.key};
}

export function smartstoreDetailDocument(p,options={}){
 const result=buildSmartstoreDetail(p,options),font=options.fontUrl,pf=options.pretendardFonts||{};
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
html,body{margin:0;padding:0}html{scrollbar-width:none}body{background:#ece9e2;-webkit-font-smoothing:antialiased}img{max-width:100%}.ss1-en{font-family:'Poppins','Pretendard',sans-serif}</style></head><body>${result.html}</body></html>`};
}
