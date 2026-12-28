import {desktopOfficialUrl} from './desktop-official-research.mjs';
import {resolveCatalogCategory} from './category-catalog.mjs';
import {isMensUnderwear,MENS_UNDERWEAR_CATEGORY,mensTrainingCategory,isMensFleeceZipJacket} from './category.mjs';
import {officialColorChips,collectColorChips} from './color-chips.mjs';
import {prepareMainImage} from './main-image.mjs';
import {normalizeCountry} from './country.mjs';
export {normalizeCountry} from './country.mjs';
import * as cheerio from 'cheerio';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {collectColorImages,OFFICIAL_PRODUCT_IMAGE_SELECTOR} from './color-images.mjs';
import { acquireSharedHeadlessBrowser, releaseSharedHeadlessBrowser } from './browser-connection.mjs';
import {verifiedOcrMaterial} from './notice.mjs';
import {analyzeNoticeCached} from './notice-cache.mjs';
import {enrichOfficialProductFacts} from './apparel-product-facts.mjs';
import {readSourceImage,inspectDetailSource,sourceImageCandidates} from './source-image.mjs';
import {extractEmbeddedNotice} from './embedded-notice.mjs';

export const OFFICIAL = 'https://www.giordano.co.kr';
const juniorPattern=/주니어|쥬니어|키즈|아동|어린이|유아|(?:^|[^a-z])(?:junior|juniors|kids|kid|children|boys|girls)(?:$|[^a-z])/i;
export function assertAdultProduct(product){
  const evidence=[product.rawName,product.name,...(product.sourceCategory||[])];
  if(product.sourceUrl){try{const brand=new URL(product.sourceUrl).searchParams.get('brand');if(brand)evidence.push(brand.replaceAll('_',' '));}catch{}}
  if(evidence.some(value=>juniorPattern.test(String(value||'')))){
    const error=Error('주니어 상품으로 확인되어 적용하지 않았습니다. 성인 상품의 품번 또는 공식몰 상품 URL을 확인해 주세요.');
    error.code='JUNIOR_PRODUCT';throw error;
  }
}
export function assertAdultProductPage(html,sourceUrl){
  const $=cheerio.load(html);
  // Read this product's title and breadcrumb, never the shared site menu.
  const nav=$('.navi').filter((_,el)=>$(el).find('a.prdpath1').length>0).first();
  const rawName=$('title').text().split(' - ')[0].trim();
  assertAdultProduct({sourceUrl,rawName,name:rawName?'':$('h3').first().clone().children('a').remove().end().text(),sourceCategory:nav.find('a').map((_,el)=>$(el).text().trim()).get()});
}
export async function findAdultProductUrl(links,style,readCandidate,cancelled=()=>false){
  let juniorFound=false;
  for(const candidate of links){
    if(cancelled())throw Error('사용자가 중단했습니다.');
    if(new URL(candidate).origin!==OFFICIAL)continue;
    const html=await readCandidate(candidate);if(!html)continue;
    let actual;try{actual=styleFromDetail(html);}catch{continue;}
    if(actual!==style)continue;
    try{assertAdultProductPage(html,candidate);}catch(error){if(error.code!=='JUNIOR_PRODUCT')throw error;juniorFound=true;continue;}
    return candidate;
  }
  if(juniorFound)assertAdultProduct({sourceCategory:['JUNIOR']});
  throw Error('검색 결과에서 실제 품번 '+style+' 상품을 찾지 못했습니다. 공식몰 상품 URL을 확인해 주세요.');
}
export function productClassification(html) {
  const $=cheerio.load(html);
  // Only the product breadcrumb is authoritative. Global menus contain both sexes.
  const nav=$('.navi').filter((_,el)=>$(el).find('a.prdpath1').length>0).first();
  const majors=nav.find('a.prdpath1').map((_,e)=>$(e).text().trim()).get();
  const sourceCategory=nav.find('a').map((_,e)=>$(e).text().trim()).get().slice(1,-1);
  const genders=[...new Set([...majors,...sourceCategory].map(label=>({MEN:'남성',WOMEN:'여성',남성:'남성',여성:'여성'}[label.toUpperCase()])).filter(Boolean))];
  const gender=genders.length===1?genders[0]:'';
  const category={commonMiddle:'',commonSmall:'',channelMiddle:'',channelSmall:''};
  const itemTitle=(nav.find('a').last().text()||$('title').text()).replace(/트리코트/g,'');
  if(gender&&/벨트/.test(itemTitle))Object.assign(category,{commonMajor:'L0022 : 가방/피혁잡화',commonMiddle:'M0307 : 벨트',commonSmall:gender==='남성'?'01033 : 남성벨트':'01032 : 여성벨트',channelMajor:'브랜드가방',channelMiddle:'벨트',channelSmall:gender+'벨트'});
  if(gender&&sourceCategory.includes('PANTS')){
    const kind=sourceCategory.join(' ')+' '+nav.find('a').last().text();
    Object.assign(category,{commonMiddle:gender+'의류하의',commonSmall:gender+'바지',channelMiddle:/데님|진/.test(kind)?'청바지':/트레이닝|스웻|스웨트|조거/.test(kind)?'트레이닝복':'바지',channelSmall:/데님|청바지|진/.test(kind)?(/와이드|부츠컷|배럴|벌룬/.test(kind)?'부츠컷/와이드핏':/스키니|슬림/.test(kind)?'스키니/슬림핏':'스트레이트핏'):/트레이닝|스웻|스웨트|조거/.test(kind)?'트레이닝하의':/기모|브러시드|브러쉬드/.test(kind)?'기모팬츠':/슬랙스/.test(kind)?'슬랙스':'면바지'});
  }
  if(gender&&sourceCategory.includes('OUTER')){const title=itemTitle;const small=/코트/.test(title)?'코트':/패딩|다운/.test(title)?'패딩':/무스탕/.test(title)?'무스탕':sourceCategory.some(x=>/캐주얼(?:자켓|재킷)/.test(x))?'캐주얼자켓':'재킷';Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+(/코트/.test(title)?'코트':'자켓'),channelMiddle:/코트|무스탕/.test(title)?'코트':/패딩|다운|점퍼|푸퍼/.test(title)?'점퍼/패딩/야상':'자켓/코트',channelSmall:small});}
  if(gender&&sourceCategory.includes('TOP')){
    if(sourceCategory.includes('맨투맨/후드'))Object.assign(category,{commonMiddle:gender+'의류상의',commonSmall:gender==='남성'?'00681 : 남성스웨트셔츠/후드/집업':gender+'티셔츠/탑',channelMiddle:'티셔츠/맨투맨',channelSmall:/후드/.test(nav.find('a').last().text())?'후드티셔츠':'맨투맨'});
    else if(sourceCategory.includes('긴팔티'))Object.assign(category,{commonMiddle:gender+'의류상의',commonSmall:gender==='남성'?'00675 : 남성티셔츠':gender+'티셔츠/탑',channelMiddle:'티셔츠/맨투맨',channelSmall:'라운드넥티셔츠'});
  }
  if(gender&&sourceCategory.includes('TOP')&&sourceCategory.some(x=>/니트|가디건|스웨터/.test(x))){
    const title=itemTitle;
    const cardigan=/가디건|카디건/.test(title);
    Object.assign(category,{commonMiddle:gender+'의류상의',commonSmall:gender+(cardigan?'가디건':'니트/스웨터'),channelMiddle:'니트/가디건',channelSmall:cardigan?'가디건':/브이넥|V넥/i.test(title)?'브이넥니트':/터틀|폴라|목폴라/.test(title)?'터틀넥/폴라니트':/집업/.test(title)?'집업니트':'라운드넥니트'});
  }
  if(gender){
    const title=itemTitle;
    if(/코트/.test(title)&&!/머플러|스카프|벨트|가방/.test(title)){
      const small=/트렌치/.test(title)?'트렌치코트':/패딩|다운/.test(title)?'패딩/다운코트':/하프|숏|쇼트/.test(title)?'하프코트':/롱/.test(title)?'롱코트':'코트';
      Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+(/트렌치/.test(title)?'트렌치코트':'코트'),channelMiddle:'자켓/코트',channelSmall:small});
    }
  }
  if(gender&&sourceCategory.includes('OUTER')){
    const title=itemTitle;
    if(/패딩|푸퍼|다운/.test(title)&&!/코트/.test(title))Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+'점퍼',channelMiddle:'점퍼/패딩/야상',channelSmall:'패딩/다운점퍼'});
  }
  if(gender&&sourceCategory.includes('OUTER')&&/윈드브레이커|바람막이/.test(sourceCategory.join(' ')+' '+itemTitle))Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+'점퍼',channelMiddle:'점퍼/패딩/야상',channelSmall:'바람막이점퍼'});
  if((!category.channelSmall||['재킷','캐주얼자켓'].includes(category.channelSmall))&&isMensFleeceZipJacket({gender,sourceCategory,rawName:itemTitle})){
    Object.assign(category,{commonMiddle:'남성의류아우터',commonSmall:'남성점퍼',channelMiddle:'점퍼/패딩/야상',channelSmall:'집업점퍼'});
  }
  // Only mappings verified against the partner portal are prefilled.
  if(gender==='여성'&&sourceCategory.includes('TOP')&&sourceCategory.includes('긴팔티'))Object.assign(category,{commonMiddle:'M0210 : 여성의류상의',commonSmall:'00843 : 여성티셔츠/탑',channelMiddle:'티셔츠/맨투맨',channelSmall:'라운드넥티셔츠'});
  // Fall back to the product name when the official breadcrumb has no mapping.
  if(isMensUnderwear({gender,sourceCategory,rawName:itemTitle}))Object.assign(category,MENS_UNDERWEAR_CATEGORY);
  if(gender&&!category.commonMiddle){
    const title=itemTitle;
    const upper=(small,middle,channel)=>Object.assign(category,{commonMiddle:gender+'의류상의',commonSmall:gender+small,channelMiddle:middle,channelSmall:channel});
    if(/가디건|카디건/.test(title))upper('가디건','니트/가디건','가디건');
    else if(/니트|스웨터|풀오버/.test(title))upper('니트/스웨터','니트/가디건','니트/스웨터');
    else if(/후드|맨투맨|스웨트셔츠/.test(title))upper('스웨트셔츠/후드/집업','티셔츠/맨투맨',/후드/.test(title)?'후드티셔츠':'맨투맨');
    else if(/티셔츠|반팔티|긴팔티/.test(title))upper(gender==='여성'?'티셔츠/탑':'티셔츠','티셔츠/맨투맨','라운드넥티셔츠');
    else if(/블라우스/.test(title))upper('블라우스','셔츠/블라우스','블라우스');
    else if(/셔츠|남방/.test(title))upper('셔츠','셔츠/남방','셔츠');
    else if(/바람막이|윈드브레이커/.test(title))Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+'점퍼',channelMiddle:'점퍼/패딩/야상',channelSmall:'바람막이점퍼'});
    else if(/패딩|푸퍼/.test(title))Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+'패딩',channelMiddle:'점퍼/패딩/야상',channelSmall:'패딩/다운점퍼'});
    else if(/자켓|재킷|블레이저|셔켓/.test(title))Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+(gender==='남성'?'캐주얼재킷':'재킷'),channelMiddle:'자켓/코트',channelSmall:'캐주얼자켓'});
    else if(/점퍼|블루종/.test(title))Object.assign(category,{commonMiddle:gender+'의류아우터',commonSmall:gender+'점퍼',channelMiddle:'점퍼/패딩/야상',channelSmall:'캐주얼점퍼'});
    else if(/팬츠|바지|슬랙스|데님/.test(title))Object.assign(category,{commonMiddle:gender+'의류하의',commonSmall:gender+'바지',channelMiddle:/데님|청바지/.test(title)?'청바지':/트레이닝|스웨트|스웻/.test(title)?'트레이닝복':'바지',channelSmall:/데님|청바지/.test(title)?'청바지':/슬랙스/.test(title)?'슬랙스':/트레이닝|스웨트|스웻/.test(title)?'트레이닝바지':'면바지'});
  }
  // 2026-10-26 partner portal popup: filtered lookup returns 2076 머플러 / N.
  // This is the common classification, not the separate LotteON display tree.
  if(/머플러|\bMUFFLER\b/i.test(itemTitle))Object.assign(category,{commonMajor:'L0001 : 패션/장신',commonMiddle:'M0357 : 패션액세서리',commonSmall:'01068 : 머플러'});
  if(gender&&!category.commonSmall){
    if(/볼캡|야구모자|캡모자|비니|버킷햇|벙거지|모자/.test(itemTitle))Object.assign(category,{commonMajor:'L0001 : 패션/장신',commonMiddle:'M0357 : 패션액세서리',commonSmall:'모자'});
    else if(/양말|삭스/.test(itemTitle))Object.assign(category,{commonMajor:'L0001 : 패션/장신',commonMiddle:'M0357 : 패션액세서리',commonSmall:gender+'양말'});
    else if(/(?<!니트릴)장갑|글러브/.test(itemTitle))Object.assign(category,{commonMajor:'L0001 : 패션/장신',commonMiddle:'M0357 : 패션액세서리',commonSmall:gender+'장갑'});
    else if(/토트백|에코백|백팩|크로스백|숄더백|가방/.test(itemTitle))Object.assign(category,{commonMajor:'L0022 : 가방/피혁잡화',commonMiddle:'M0306 : 가방',commonSmall:gender+'가방'});
  }
  const trainingCategory=mensTrainingCategory({gender,sourceCategory,rawName:itemTitle,category});if(trainingCategory)Object.assign(category,trainingCategory);
  return {gender,sourceCategory,category};
}
export function validateStyle(value) {
  if (!/^\d{6}$/.test(String(value))) throw Error('품번은 숫자 6자리로 입력해 주세요.');
  return String(value);
}
export function repairCategoryFields(product){
  if(!product.category||!product.sourceCategory?.length)return;
  const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const links=product.sourceCategory.map((s,i)=>'<a'+(i===0?' class="prdpath1"':'')+'>'+escape(s)+'</a>').join('');
  const classification=productClassification('<div class="navi"><a>Home</a>'+links+'<a>'+escape(product.rawName||product.name)+'</a></div>');
  if(!product.gender&&classification.gender)product.gender=classification.gender;
  const suggested=classification.category;
  if(suggested.commonMajor&&/벨트/.test(product.rawName||product.name)){
    for(const field of ['commonMajor','commonMiddle','commonSmall'])product.category[field]=suggested[field];
    Object.assign(product.category,{channelMajor:'브랜드가방',channelMiddle:'벨트',channelSmall:product.gender+'벨트'});
  }
  for(const field of ['channelMiddle','channelSmall']){
    if(/^(남성|여성)/.test(product.category[field])&&suggested[field])product.category[field]=suggested[field];
  }
  if(/트리코트/.test(product.rawName||product.name)&&/^(남성|여성)코트$/.test(product.category.commonSmall)&&suggested.commonSmall)product.category.commonSmall=suggested.commonSmall;
  const matched=resolveCatalogCategory(product);
  if(matched.path){product.category=matched.category;product.categoryMatch={status:matched.status,path:matched.path};}
  if(suggested.commonSmall==='01068 : 머플러'){
    for(const field of ['commonMajor','commonMiddle','commonSmall'])product.category[field]=suggested[field];
  }
  if(suggested.commonSmall==='00715 : 남성내의'){
    Object.assign(product.category,MENS_UNDERWEAR_CATEGORY);delete product.category.channelCodes;
  }
}
export function koreanTitle(raw, gender, style) {
  const sex=String(gender||'').trim(),code=String(style||'').trim();
  let name=easyProductName(raw)
    .replace(/\bNEW\b/gi,'')
    // G-MOTION, 2-WAY 등 영문이 결합된 하이픈 토큰은 하이픈까지 깔끔히 제거해 고아 '-' / '(2-)' 잔해 방지
    .replace(/\(\s*\d*\s*[-–—/]\s*[A-Za-z][A-Za-z0-9-]*\s*\)/g,' ')
    .replace(/\b[A-Za-z0-9]*[-–—][A-Za-z][A-Za-z0-9-]*\b/g,' ')
    .replace(/\b[A-Za-z]+[-–—][A-Za-z0-9-]*\b/g,' ')
    // 19mm, 30cm 같은 치수 단위는 숫자와 함께 보존해 고아 숫자('19') 방지
    .replace(/(?<![0-9.A-Za-z])[A-Za-z]+/g,'')
    .replace(/(\d+(?:\.\d+)?)(?!mm\b|cm\b)[A-Za-z]+/gi,'$1')
    .replace(/\(\s*[-–—/\s]*\s*\)/g,' ')
    .replace(/(?:^|\s)[-–—/]+(?=\s|$)/g,' ');
  // Remove only the supplied gender and exact style token; keep other numbers and qualifiers.
  if(sex==='남성'||sex==='여성')name=name.replace(new RegExp(sex+'(?=[^가-힣]|$|니트|가디건|카디건|맨투맨|패딩|티셔츠|긴팔티|반팔티|바지|슬랙스|셔츠|코트|자켓|재킷|후드|벨트)','g'),' ');
  const words=name.split(/\s+/).filter(w=>w&&w!==code);
  return uniqueTitleWords([sex,...words,code].filter(Boolean).join(' '));
}
function uniqueTitleWords(value){
  return [...new Set(value.split(/\s+/).filter(Boolean))].join(' ');
}
export function easyProductName(value){
  return uniqueTitleWords(cleanMarketingText(value).replace(/브러[시쉬]드|\bBRUSHED\b/gi,'기모').replace(/크루\s*넥|\bCREW\s*NECK\b/gi,'라운드').replace(/\bV[\s-]*NECK\b|\bV[\s-]*넥/gi,'브이넥').replace(/팬츠|\bPANTS\b/gi,'바지').replace(/스웨터/g,'니트'));
}
export function cleanMarketingText(value) {
  return String(value).replace(/\[[^\]]*\]/g,'').replace(/변우석|문가영|박현지/g,'').replace(/[\[\]]/g,'').replace(/\s+/g,' ').trim();
}
export const SEARCH_KEYWORDS_MAX_LENGTH=40;
export const SEARCH_KEYWORDS_MAX_BYTES=100;
export function utf8ByteLength(value){
  return Buffer.byteLength(String(value??''),'utf8');
}
export function buildKeywords(p,maxLength,maxBytes) {
  const limitChars=maxLength===undefined?37:maxLength;
  const limitBytes=maxBytes===undefined?(maxLength===undefined?SEARCH_KEYWORDS_MAX_BYTES:Infinity):maxBytes;
  const name=easyProductName(String(p.name||'').trim()||p.rawName||'');
  const sex=['남성','여성'].includes(p.gender)?p.gender:'';
  const words=['지오다노'];
  const add=s=>{s=s.replace(/\s+/g,'');const next=[...words,s].join(',');if(s&&!words.includes(s)&&next.length<=limitChars&&utf8ByteLength(next)<=limitBytes)words.push(s);};
  // Product types precede fabrics/details: e.g. 니트 배색 패딩 and 스웨트 바지.
  // Rules use only supplied text, never search-volume or sales-effect assumptions.
  const rules=[
    [/벨트/,'벨트',[[/정장/,'정장벨트'],[/가죽/,'가죽벨트'],[/자동/,'자동벨트']]],
    [/바지|슬랙스/,'바지',[[/데님|청바지/,'데님팬츠'],[/슬랙스/,'슬랙스'],[/트레이닝|스웨트|스웻/,'트레이닝바지'],[/와이드/,'와이드바지'],[/밴딩/,'밴딩바지'],[/기모/,'기모바지']]],
    [/(?<!트리)코트/,'코트',[[/트렌치/,'트렌치코트'],[/하프/,'하프코트'],[/롱/,'롱코트'],[/패딩|다운/,'패딩코트']]],
    [/패딩|푸퍼|다운/,'패딩',[[/경량/,'경량패딩'],[/베스트|조끼/,'패딩조끼'],[/후드/,'후드패딩'],[/숏|쇼트/,'숏패딩'],[/롱/,'롱패딩']]],
    [/바람막이|윈드브레이커/,'바람막이',[[/후드/,'후드바람막이'],[/경량/,'경량바람막이']]],
    [/자켓|재킷/,'자켓',[[/퀼팅/,'퀼팅자켓'],[/후드/,'후드자켓'],[/집업/,'집업자켓']]],
    [/점퍼/,'점퍼',[[/후드/,'후드점퍼'],[/집업/,'집업점퍼']]],
    [/가디건|카디건/,'가디건',[[/브이넥/,'브이넥가디건'],[/라운드/,'라운드가디건'],[/집업/,'집업가디건'],[/스트라이프/,'스트라이프가디건']]],
    [/니트|풀오버/,'니트',[[/브이넥/,'브이넥니트'],[/터틀|폴라/,'터틀넥니트'],[/라운드/,'라운드니트'],[/집업/,'집업니트'],[/베스트|조끼/,'니트조끼'],[/아가일/,'아가일니트'],[/스트라이프/,'스트라이프니트']]],
    [/후드/,'후드티',[[/집업/,'후드집업'],[/기모/,'기모후드티']]],
    [/맨투맨|스웨트셔츠|스웻셔츠/,'맨투맨',[[/기모/,'기모맨투맨'],[/그래픽/,'그래픽맨투맨']]],
    [/티셔츠|긴팔\s*티|반팔\s*티/,'티셔츠',[[/긴팔/,'긴팔티셔츠'],[/반팔/,'반팔티셔츠'],[/라운드/,'라운드티'],[/기모/,'기모티셔츠'],[/하프넥/,'하프넥티셔츠'],[/터틀|폴라/,'터틀넥티셔츠']]],
    [/블라우스/,'블라우스',[]],
    [/셔츠|남방/,'셔츠',[[/체크/,'체크셔츠'],[/옥스포드/,'옥스포드셔츠']]]
  ];
  // 버튼다운 is a shirt detail, not down insulation.
  const typeName=name.replace(/버튼\s*다운/g,'');
  const rule=rules.find(([pattern])=>pattern.test(typeName));
  if(rule){
    const [,kind,features]=rule;
    add(sex+kind);
    for(const [pattern,keyword] of features)if(pattern.test(name))add(keyword);
    if(kind==='티셔츠'&&/^면\s*100\s*%$/.test(p.material||''))add('면티셔츠');
  }else{
    add(sex+'의류');
    for(const word of name.split(/\s+/)){
      if(/^[가-힣]+$/.test(word)&&!['남성','여성','지오다노'].includes(word))add(word);
    }
  }
  return words.join(',');
}
export function applyVerifiedNotice(product, bytes) {
  const hash=createHash('sha256').update(bytes).digest('hex');
  const verified={
    '6d97de4a64dacd1bd624414e77c02c38137de2b32db2feafe995d3db807064d8':{material:'면 100%',country:'방글라데시'},
    '323124b9e1d354c217dc789aa459137a4b1d1bd0d465499589503e29799446a2':{material:'면 60%, 폴리에스터 40%',country:'미얀마'},
    '6f3409cbfa1942d5a19b85004ea0686ae276f64105173bd806da5e94ac16542c':{material:'면 100%',country:'베트남'}
  }[hash];
  if(verified){Object.assign(product,{material:verified.material,country:verified.country});product.noticeVerified=true;}
  return product;
}
export function matchCategoryLabel(choice, labels) {
  const normalized=s=>s.replace(/^[^:：]*[:：]\s*/,'').replace(/\s+/g,'');
  const exact=labels.filter(s=>normalized(s)===normalized(choice));
  if(exact.length===1)return exact[0];
  if(exact.length>1)throw Error('동일 분류명이 여러 개입니다: '+choice);
  return null;
}
export function baseColor(value) {
  return value.replace(/\d+/g,'').split(/[+＋/]/)[0].replace(/\s+/g,'').replace(/(?:STR|ST)$/gi,'');
}
// Official color-chip review for uncommon Giordano names. Targets are LotteON labels.
const lotteColorAliases=Object.freeze({
  '마룬':'버건디','모카':'브라운','듄':'카멜','제이드':'청록','JADE':'청록',
  '시나몬':'브라운','드라이로즈':'핑크','어텀체크':'브라운','터콰이즈체크':'청록',
  '헤더오트':'오트밀','앰버탄':'카멜','오커':'오렌지','건메탈':'차콜',
  '라떼':'베이지','초콜렛':'초코','초콜릿':'초코','피스타치오':'민트',
  // Prefer the specific LotteON color over the first broad family in the name.
  '크림슨':'레드','그레이시블루':'블루','크림옐로우':'옐로우','크림체크':'크림',
  '민트그린':'민트','다크올리브':'올리브','워시드올리브':'올리브',
  '올리브카키':'올리브','라이트카키':'카키','브리티쉬카키':'카키','아미그린':'카키',
  '머스타드옐로우':'머스타드','브릭레드':'브릭','체리레드':'체리',
  '스카이블루':'스카이','라벤더':'라벤다','헤더차콜':'차콜',
});
export function matchColor(raw, choices) {
  const families=[
    ['블랙','검정','검정색','검은색','BLACK'],['화이트','흰색','백색','WHITE'],
    ['그레이','그레イ','회색','GREY','GRAY','차콜','챠콜'],['아이보리','오프화이트','크림','IVORY'],
    ['베이지','오트밀','샌드','BEIGE'],['브라운','갈색','카멜','토프','타우프','TAUPE','BROWN'],
    ['네이비','남색','NAVY'],['블루','파랑','파란색','청색','BLUE'],
    ['핑크','분홍','분홍색','PINK'],['퍼플','보라','보라색','자주','바이올렛','라벤더','PURPLE'],
    ['그린','초록','초록색','녹색','카키','올리브','GREEN'],['옐로우','노랑','노란색','YELLOW'],
    ['레드','빨강','빨간색','적색','버건디','와인','RED'],['오렌지','주황','주황색','ORANGE']
  ];
  const norm=s=>baseColor(s.replace(/[（(]\s*(?:AW|FW|SS)\s*[)）]\s*$/i,'')).toUpperCase().replace(/[()（）_-]/g,'');
  const base=norm(raw);
  // User-approved LotteON mapping, including the official seasonal suffix.
  if(/^(살몬|SALMON)(?:AW|FW|SS)?$/.test(base))return choices.find(c=>norm(c)==='살구')||null;
  // User-confirmed LotteON integrated color; do not substitute purple/pink.
  if(/^(라즈베리|RASPBERRY)$/.test(base))return choices.find(c=>norm(c)==='루비')||null;
  if(base==='체리래커')return choices.find(c=>norm(c)==='체리')||null;
  if(/^(에스프레소|ESPRESSO)(?:AW|FW|SS)?$/.test(base))return choices.find(c=>norm(c)==='커피')||null;
  if(/^(린스|RINSE)$/.test(base))return choices.find(c=>norm(c)==='블루')||null;
  const exact=choices.find(c=>norm(c)===base);if(exact)return exact;
  if(/인디고|INDIGO/.test(base)){
    for(const preferred of ['인디고블루','네이비','블루','데님']){const match=choices.find(c=>norm(c)===preferred);if(match)return match;}
    return null;
  }
  if(/^(스톤|STONE|에크루|ECRU)$/.test(base))return choices.find(c=>norm(c)==='아이보리')||null;
  if(/세이지|SAGE/.test(base)){
    for(const preferred of ['연두','올리브']){const match=choices.find(c=>norm(c)===preferred);if(match)return match;}
  }
  if(Object.hasOwn(lotteColorAliases,base))return choices.find(c=>norm(c)===lotteColorAliases[base])||null;
  const family=s=>families.find(g=>g.some(a=>s.includes(a.toUpperCase())));
  const group=family(base);if(!group)return null;
  const same=choices.find(c=>family(norm(c))===group);if(same)return same;
  const nearby={블랙:['그레이'],그레이:['블랙','화이트'],화이트:['아이보리','베이지'],아이보리:['화이트','베이지'],베이지:['아이보리','브라운'],브라운:['베이지'],네이비:['블루','블랙'],블루:['네이비'],핑크:['퍼플','레드'],퍼플:['핑크','블루'],그린:['블루'],옐로우:['오렌지','베이지'],레드:['핑크','오렌지'],오렌지:['레드','옐로우']};
  for(const key of nearby[group[0]]||[]){const match=choices.find(c=>family(norm(c))?.[0]===key);if(match)return match;}
  return null;
}
async function download(url) {
  const u=new URL(url); if(u.origin!==OFFICIAL) throw Error('공식몰 이외 이미지 주소입니다.');
  const r=await fetch(u,{signal:AbortSignal.timeout(30000)});
  if(!r.ok) throw Error(`공식몰 요청 실패 (${r.status})`);
  return r;
}
export function officialConsumerPrice(html) {
  const $=cheerio.load(html);
  const values=[];
  const add=value=>{
    const text=String(value??'').replace(/\s/g,'');
    if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:원)?$/.test(text))return;
    const price=Number(text.replace(/[,원]/g,''));
    if(Number.isSafeInteger(price)&&price>=1000)values.push(price);
  };
  // Explicit normal price only; selling/coupon prices must never be substituted.
  $('.info[data-normal_prc]').each((_,el)=>add($(el).attr('data-normal_prc')));
  $('th').each((_,el)=>{
    if(!/^소비자(?:가|가격)$/.test($(el).text().replace(/\s/g,'')))return;
    add($(el).next('td').text());
  });
  const unique=[...new Set(values)];
  return unique.length===1?unique[0]:null;
}
export function parseProduct(html, detailUrl, style) {
  assertAdultProductPage(html,detailUrl);
  const $=cheerio.load(html);
  const raw=$('title').text().split(' - ')[0].trim()||$('h3').first().clone().children('a').remove().end().text().trim();
  const text=$('body').text();
  const {gender,sourceCategory,category}=productClassification(html);
  const productImages=$(OFFICIAL_PRODUCT_IMAGE_SELECTOR).filter((_,image)=>new URL($(image).attr('src'),detailUrl).origin===OFFICIAL);
  const images=productImages.map((_,image)=>({src:new URL($(image).attr('src'),detailUrl).href.split('#')[0],alt:$(image).attr('alt')||''})).get();
  // Older accessories include the actual notice as <style>_info.jpg alongside
  // a legacy <style>info.jpg placeholder that can return an HTML page.
  const info=images.find(x=>new RegExp(style+'_info\\.(?:jpe?g|png|webp)(?:$|\\?)','i').test(x.src))?.src
    ||images.find(x=>new RegExp(style+'info\\.(?:jpe?g|png|webp)(?:$|\\?)','i').test(x.src))?.src;
  const size=images.find(x=>new RegExp(style+'size_?\\.(?:jpg|jpeg|png)(?:$|\\?)','i').test(x.src))?.src;
  const check=images.find(x=>x.src.includes(style+'ch.'))?.src;
  const expandedDetailPattern=new RegExp('^(?:\\d{2})?'+style+'(?:\\d{2}|_(?:E|eshop\\d*|봄용|수정|이샵컷|\\d+컬러))\\.(?:jpe?g|png|webp)$','i');
  const detailPattern=new RegExp('^(?:\\d{2})?'+style+'(?:_+\\d+|_*)\\.(?:jpe?g|png|webp)$','i');
  const detail=images.find(x=>detailPattern.test(path.posix.basename(new URL(x.src).pathname)))?.src
    ||productImages.filter((_,image)=>$(image).closest('.wing-detail-more-contents').length>0)
      .map((_,image)=>new URL($(image).attr('src'),detailUrl)).get()
      .find(url=>{
        if(url.origin!==OFFICIAL)return false;
        // The official 374952 page embeds its verified long detail as a hashed attachment.
        if(style==='374952'&&url.pathname==='/_data/attach/202411/07/880655827bffe4a6feb0df2e25d57f92.jpg')return true;
        if(!url.pathname.startsWith('/_gio_on/'))return false;
        try{return expandedDetailPattern.test(decodeURIComponent(path.posix.basename(url.pathname)));}
        catch{return false;}
      })?.href.split('#')[0];
  const main=images.find(x=>x.src.includes('/_data/attach/'))?.src;
  const gallery=[...new Set(productImages.filter('.product_image_tooltip_image_gio[data-image_no]').map((_,e)=>new URL($(e).attr('src')||'/',detailUrl).href.split('#')[0]).get())].filter(src=>src!==main&&new URL(src).origin===OFFICIAL).slice(0,2);
  if(!main||(!info&&!detail)) throw Error('공식몰 상품의 고시 또는 대표이미지를 찾지 못했습니다.');
  const colors=[...new Set(images.map(x=>x.alt).filter(x=>/^\d{2}\s*\S+/.test(x)))].map(x=>x.replace(/\s+/g,'')).sort();
  const sizes=[...new Set($('a').map((_,e)=>$(e).text().trim()).get().filter(x=>/^(?:XXS|XS|S|M|L|XL|XXL|2XL|3XL|FREE|\d{2,3})$/.test(x)))];
  const consumerPrice=officialConsumerPrice(html);
  const warnings=[];
  if(!consumerPrice)warnings.push('공식몰 소비자가를 직접 확인해 주세요.');
  if(!gender)warnings.push('상품 경로에서 성별을 확정하지 못했습니다. 성별을 직접 선택해야 등록할 수 있습니다.');
  if(!category.commonMiddle)warnings.push('롯데 상품분류 대응이 검증되지 않아 공란으로 두었습니다. 아래 공식몰 상품 경로를 참고해 선택해 주세요.');
  return {style,sourceUrl:detailUrl,officialDescription:$('.prd_detail_content_gio').first().text().replace(/\s+/g,' ').trim().slice(0,12000),originalDetailUrl:detail||null,rawName:raw,gender,sourceCategory,name:koreanTitle(raw,gender,style).trim(),consumerPrice,colors,sizes,material:'',country:'',washing:'',manufactured:'',images:{main,...(detail?{detail}:{}),...(size?{size}:{}),...(check?{check}:{}),info,...Object.fromEntries(gallery.map((src,i)=>["extra"+(i+1),src]))},category,ocrText:'',warnings};
}
export function applyOCR(product, text) {
  const clean=text.replace(/\r/g,'');
  const material=clean.match(/(?:제품\s*소재|제품소재)[\s:：]*([\s\S]*?)(?=색\s*상|치\s*수|제조자)/)?.[1]?.trim();
  const country=clean.match(/제조국[\s:：]*([\s\S]*?)(?=세탁|제조연월|품질)/)?.[1]?.trim();
  const date=clean.match(/(20\d{2})\s*[.\-/]\s*(0?[1-9]|1[0-2])\b/);
  product.ocrText=clean;
  if(material) {
    product.material=verifiedOcrMaterial(material);
    if(!product.material)product.warnings.push('소재 혼용률 숫자·% 인식이 불확실해 자동 입력하지 않았습니다. 원본을 확인해 주세요.');
  }
  product.country=normalizeCountry(country);
  if(date) product.manufactured=`${date[1]}-${date[2].padStart(2,'0')}`;
  // Washing symbols need visual review; do not infer instructions from OCR icons.
  product.warnings.push('소재·제조국·제조연월 OCR과 세탁기호를 고시 이미지와 대조해 주세요.');
  return product;
}
export function applyCollectedMaterial(product,notice){
  product.material=verifiedOcrMaterial(notice.material);
  product.fieldStatus={...product.fieldStatus,material:product.material?notice.fieldStatus.material:'확인 필요 · 고시 원본의 소재·혼용률 대조'};
  if(product.material)product.warnings=product.warnings.filter(w=>!w.startsWith('소재 혼용률'));
}
export function parseProductInput(value) {
  const input=String(value||'').trim();
  if(/^\d{6}$/.test(input))return {style:input,url:null};
  let url;try{url=new URL(input);}catch{throw Error('품번 6자리 또는 지오다노 공식몰 상품 URL을 입력해 주세요.');}
  if(url.protocol!=='https:'||!['www.giordano.co.kr','giordano.co.kr'].includes(url.hostname)||url.port||url.username||url.password||url.pathname!=='/shop/detail.php'||!url.searchParams.get('pno'))throw Error('지오다노 공식몰 상품 상세페이지 URL만 사용할 수 있습니다.');
  url.hostname='www.giordano.co.kr';url.hash='';return {style:null,url:url.href};
}
export function styleFromDetail(html){
  const $=cheerio.load(html),text=$('body').text();
  const named=text.match(/STYLE\s*[.:]\s*(?:\d{2})?(\d{6})(?!\d)/i)?.[1];
  if(named)return named;
  const styles=[...new Set($(OFFICIAL_PRODUCT_IMAGE_SELECTOR).map((_,image)=>{
    try{
      const src=new URL($(image).attr('src'),OFFICIAL);
      if(src.origin!==OFFICIAL)return;
      return path.posix.basename(src.pathname).match(/^(?:\d{2})?(\d{6})_?info\.(?:jpe?g|png|webp)$/i)?.[1];
    }catch{return undefined;}
  }).get().filter(Boolean))];
  if(styles.length===1)return styles[0];
  throw Error('상품 URL에서 품번을 확인하지 못했습니다. 품번 6자리로 입력해 주세요.');
}
const FAST_FETCH_UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fastOfficialGet(url,{headers={},timeout=12000,signal}={}){
  const mergedSignal=signal
    ?AbortSignal.any([signal,AbortSignal.timeout(timeout)])
    :AbortSignal.timeout(timeout);
  const res=await fetch(url,{
    headers:{'user-agent':FAST_FETCH_UA,'accept-language':'ko-KR,ko;q=0.9',...headers},
    redirect:'follow',
    signal:mergedSignal,
  });
  const headerObj=Object.fromEntries([...res.headers.entries()].map(([k,v])=>[k.toLowerCase(),v]));
  let cachedBuf=null;
  return {
    url:()=>res.url||url,
    ok:()=>res.ok,
    status:()=>res.status,
    headers:()=>headerObj,
    text:()=>res.text(),
    body:async()=>{if(!cachedBuf)cachedBuf=Buffer.from(await res.arrayBuffer());return cachedBuf;},
  };
}

async function tryFastFetchOfficialHtml({style,inputUrl,searchUrl,researchUrl,sourceUrlHint,log,cancelled,signal}){
  const tryDetailUrl=async(candidate,label)=>{
    if(!candidate)return null;
    const res=await fastOfficialGet(candidate,{timeout:8000,signal});
    const finalUrl=res.url();
    if(!res.ok()||new URL(finalUrl).origin!==OFFICIAL)return null;
    const html=await res.text();
    const actual=styleFromDetail(html);
    if(style&&actual!==style)return null;
    assertAdultProductPage(html,finalUrl);
    if(label)log(label);
    return {url:finalUrl,html,style:style||actual};
  };

  if(inputUrl){
    try{return await tryDetailUrl(inputUrl,'');}catch(e){if(e.code==='JUNIOR_PRODUCT')throw e;return null;}
  }
  if(researchUrl){
    try{
      const hit=await tryDetailUrl(researchUrl,'바탕화면 공식몰 조사자료의 주소 확인 · 현재 품번 일치');
      if(hit)return hit;
    }catch(e){if(e.code==='JUNIOR_PRODUCT')throw e;signal?.throwIfAborted();}
  }
  if(sourceUrlHint&&sourceUrlHint!==researchUrl){
    try{
      const hintUrl=parseProductInput(sourceUrlHint).url;
      const hit=await tryDetailUrl(hintUrl,'기존 공식 상품 주소 확인 · 현재 품번 일치');
      if(hit)return hit;
    }catch(e){if(e.code==='JUNIOR_PRODUCT')throw e;signal?.throwIfAborted();}
  }

  // 검색 페이지 정적 HTML 고속 조회
  const searchRes=await fastOfficialGet(searchUrl,{timeout:8000,signal});
  if(!searchRes.ok())return null;
  const searchHtml=await searchRes.text();
  const $=cheerio.load(searchHtml);
  const links=[...new Set($('a[href*="detail.php?pno="]').map((_,el)=>new URL($(el).attr('href'),searchUrl).href).get())];
  if(!links.length)return null;
  const htmlCache=new Map();
  const matchedUrl=await findAdultProductUrl(links,style,async candidate=>{
    const r=await fastOfficialGet(candidate,{timeout:10000,signal});
    if(!r.ok())return null;
    try{if(new URL(r.url()).origin!==OFFICIAL)return null;}catch{return null;}
    const t=await r.text();
    htmlCache.set(candidate,{url:r.url(),html:t});
    return t;
  },()=>signal?.aborted||cancelled());
  const cached=htmlCache.get(matchedUrl);
  if(cached)return {url:cached.url,html:cached.html,style};
  return await tryDetailUrl(matchedUrl,'');
}

export async function collect(style, folder, log, cancelled=()=>false,signal,options={}) {
  const input=parseProductInput(style);style=input.style;await mkdir(folder,{recursive:true});
  log('공식몰 품번 검색');
  const searchUrl=`${OFFICIAL}/shop/search_result.php?search_str=${style}`;
  const researchUrl=!input.url?await desktopOfficialUrl(style):null;

  let browser=null;
  let context=null;
  let page=null;
  const abort=()=>{if(context)void context.close().catch(()=>{});};
  signal?.addEventListener('abort',abort,{once:true});
  if(signal?.aborted)throw Error('사용자가 중단했습니다.');

  try {
  let url=input.url;
  let detailHtml='';

  // 1) 초고속 HTTP 직독 경로 우선 시도 (크롬 기동 없이 0.3~0.6초 완료)
  try {
    const fast=await tryFastFetchOfficialHtml({
      style,
      inputUrl:input.url,
      searchUrl,
      researchUrl,
      sourceUrlHint:options.sourceUrlHint,
      log,
      cancelled,
      signal,
    });
    if(fast?.html){
      url=fast.url;
      style=fast.style;
      detailHtml=fast.html;
    }
  } catch (e) {
    if(e.code==='JUNIOR_PRODUCT')throw e;
    if(cancelled())throw Error('사용자가 중단했습니다.');
    signal?.throwIfAborted();
  }
  if(cancelled())throw Error('사용자가 중단했습니다.');

  // 2) 고속 직독 실패 시 공유 헤드리스 크롬 풀로 안전 폴백
  const ensureBrowserPage=async()=>{
    if(page)return page;
    browser=await acquireSharedHeadlessBrowser();
    if(signal?.aborted)throw Error('사용자가 중단했습니다.');
    context=await browser.newContext();
    await context.route('**/*',route=>['image','media','font'].includes(route.request().resourceType())?route.abort():route.continue());
    page=await context.newPage();
    return page;
  };

  if(!detailHtml){
    await ensureBrowserPage();
    if(!url&&researchUrl){
      try{
        const response=await page.goto(researchUrl,{waitUntil:'domcontentloaded',timeout:12000});
        const html=await page.content();
        if(response?.ok()&&new URL(page.url()).origin===OFFICIAL&&styleFromDetail(html)===style){
          assertAdultProductPage(html,page.url());
          url=page.url();
          log('바탕화면 공식몰 조사자료의 주소 확인 · 현재 품번 일치');
        }
      }catch{signal?.throwIfAborted();}
      if(!url)log('조사자료의 공식 주소를 확인하지 못해 품번으로 다시 검색합니다.');
    }
    if(!url&&options.sourceUrlHint&&options.sourceUrlHint!==researchUrl){
      try{
        const hintUrl=parseProductInput(options.sourceUrlHint).url;
        const response=await page.goto(hintUrl,{waitUntil:'domcontentloaded',timeout:12000});
        const html=await page.content();
        if(response?.ok()&&new URL(page.url()).origin===OFFICIAL&&styleFromDetail(html)===style){
          assertAdultProductPage(html,page.url());
          url=page.url();
          log('기존 공식 상품 주소 확인 · 현재 품번 일치');
        }
      }catch{signal?.throwIfAborted();}
      if(!url)log('기존 공식 주소를 확인하지 못해 품번으로 다시 검색합니다.');
    }
    if(!url){
      await page.goto(searchUrl,{waitUntil:'domcontentloaded'});
      await page.locator('a[href*="detail.php?pno="]').first().waitFor({timeout:20000}).catch(()=>{});
      const $=cheerio.load(await page.content());
      const links=[...new Set($('a[href*="detail.php?pno="]').map((_,el)=>new URL($(el).attr('href'),searchUrl).href).get())];
      if(!links.length)throw Error('공식몰에서 해당 품번을 찾지 못했습니다.');
      url=await findAdultProductUrl(links,style,async candidate=>{
        const response=await context.request.get(candidate,{timeout:20000});
        return response.ok()?await response.text():null;
      },()=>signal?.aborted||cancelled());
    }
    if(page.url()!==url)await page.goto(url,{waitUntil:'domcontentloaded'});
    if(new URL(page.url()).origin!==OFFICIAL)throw Error('공식몰 이외 페이지로 이동했습니다.');
    if(!style){await page.waitForLoadState('load');style=styleFromDetail(await page.content());log('URL에서 확인한 품번: '+style);}
    validateStyle(style);
    const actualStyle=styleFromDetail(await page.content());
    if(actualStyle!==style)throw Error('입력 품번 '+style+'와 공식몰 상품 품번 '+actualStyle+'가 다릅니다.');
    assertAdultProductPage(await page.content(),page.url());
    detailHtml=await page.content();
  }else{
    if(!input.style)log('URL에서 확인한 품번: '+style);
    validateStyle(style);
  }

  const requestGet=(targetUrl,{headers={},timeout=20000}={})=>
    context
      ?context.request.get(targetUrl,{headers,timeout})
      :fastOfficialGet(targetUrl,{headers,timeout,signal});

  const product=parseProduct(detailHtml,url,style);
  if(options.saveSmartstoreSource===true)await writeFile(path.join(folder,'smartstore-official.html'),detailHtml);
  product.colorChips=officialColorChips(detailHtml,url,product.colors);
  let originalDetailBytes;
  if(product.images.detail&&options.allowMissingDetail===true){
    originalDetailBytes=await inspectDetailSource(product,src=>requestGet(src,{headers:{Referer:product.sourceUrl},timeout:20000}),true);
    if(product.detailFallbackApproved)log('상세 원본 누락 확인 · 승인된 대표·색상별 사진 구성으로 진행');
  }
  if(!product.images.detail){
    await ensureBrowserPage();
    if(page.url()!==url)await page.goto(url,{waitUntil:'domcontentloaded'});
    await collectColorImages(page,product,log);
  }
  if(cancelled()) throw Error('사용자가 중단했습니다.');
  let infoFailure;
  // info 이미지를 최우선 다운로드하여 확보 즉시 고시 OCR을 나머지 이미지·컬러칩 다운로드와 병렬 실행!
  const downloads=Object.entries(product.images)
    .filter(([,src])=>!!src)
    .sort((a,b)=>(a[0]==='info'?-1:(b[0]==='info'?1:0)));
  let downloaded=0;
  let noticePromise=null;
  const startNoticeOcr=()=>{
    if(noticePromise)return;
    log('공식 고시 이미지에서 글자 인식 중 (이미지·컬러칩 다운로드와 병렬 처리)');
    noticePromise=analyzeNoticeCached(path.join(folder,'info.jpg'),{
      cacheRoot:options.noticeCacheRoot,recognizeMaterial:options.recognizeMaterial,log,signal,
    }).then(notice=>({ok:true,notice})).catch(error=>({ok:false,error}));
  };

  log('공식 사진 원본 다운로드 시작 · '+downloads.length+'장 확인');
  const downloadImage=async([key,imgUrl])=>{
    if(new URL(imgUrl).origin!==OFFICIAL)throw Error('공식몰 이미지 주소를 확인해 주세요.');
    let bytes=key==='detail'?originalDetailBytes:null,issue;
    for(const candidate of sourceImageCandidates(imgUrl,product)){
    for(let attempt=0;!bytes&&attempt<2;attempt++){
      try{
        const response=await requestGet(candidate,{headers:{Referer:product.sourceUrl},timeout:20000});
        bytes=await readSourceImage(response);
        if(candidate!==imgUrl){product.images[key]=candidate;product.imageSourceRepairs||=[];product.imageSourceRepairs.push({key,original:imgUrl,resolved:candidate,basis:'같은 품번의 공식 이미지 주소에 표시된 단일 연도 폴더'});log('공식몰 '+key+' 이미지 주소 보정 · 같은 품번의 공식 연도 폴더 확인');}
        break;
      }catch(e){
        issue=e;
        if(cancelled()||signal?.aborted)throw Error('사용자가 중단했습니다.');
        if(/\bHTTP (404|410)\b/.test(e.message))break;
      }
    }
    if(bytes)break;
    }
    if(!bytes){
      if(key==='detail'){const error=Error('기존 상세 원본을 가져오지 못해 수집을 중단했습니다. '+issue?.message+' / 원본 주소: '+imgUrl+' / 대표컷·추가컷으로 대체하지 않습니다.');if(/HTML 페이지|HTTP (404|410)\b/.test(issue?.message||''))error.code='DETAIL_SOURCE_MISSING';throw error;}
      if(key==='info'){infoFailure=issue;delete product.images.info;log('별도 정보고시 이미지 수집 실패 · 같은 상품의 상세 하단 대비책 확인');return;}
      if(key==='main')throw Error('공식몰 필수 이미지 수집 실패: '+key+' — '+issue?.message);
      product.warnings.push('공식몰 '+({size:'사이즈',check:'체크업',detail:'상세'}[key]||key)+' 이미지를 받지 못했습니다.');
      delete product.images[key];log('수집 불가 이미지를 제외하고 진행: '+key);return;
    }
    await writeFile(path.join(folder,`${key}.jpg`),bytes);
    downloaded++;
    log('공식 사진 원본 '+downloaded+'/'+downloads.length+'장 확보');
    if(key==='info')startNoticeOcr();
  };
  let nextImage=0,downloadError;
  const imgTask=Promise.all(Array.from({length:Math.min(6,downloads.length)},async()=>{
    while(!downloadError&&nextImage<downloads.length){
      try{
        signal?.throwIfAborted();
        if(cancelled())throw Error('사용자가 중단했습니다.');
        await downloadImage(downloads[nextImage++]);
      }catch(error){downloadError??=error;}
    }
  }));
  const chipTask=collectColorChips(folder,product,src=>requestGet(src,{headers:{Referer:product.sourceUrl},timeout:8000}),log);
  await Promise.all([imgTask,chipTask]);
  if(downloadError)throw downloadError;
  if(!product.images.info){
    if(!product.images.detail)throw Error('공식몰 필수 이미지 수집 실패: info — '+(infoFailure?.message||'별도 정보고시와 상세 원본이 없습니다.'));
    try{const recovered=await extractEmbeddedNotice(product,await readFile(path.join(folder,'detail.jpg')),{signal});await writeFile(path.join(folder,'info.jpg'),recovered.bytes);product.noticeSource=recovered.source;product.images.info=product.images.detail;log('별도 고시 누락 대비책 적용 · 같은 품번의 상세 하단 INFORMATION 확인');}
    catch(error){throw Error('공식몰 필수 이미지 수집 실패: info — '+error.message);}
    startNoticeOcr();
  }
  if(product.colorImages){const available=new Set(Object.values(product.images));for(const color of Object.keys(product.colorImages))product.colorImages[color]=product.colorImages[color].filter(src=>available.has(src));}
  if(!noticePromise)startNoticeOcr();
  const noticeRes=await noticePromise;
  if(noticeRes.ok){
    const notice=noticeRes.notice;
    applyOCR(product,notice.ocrText);
    Object.assign(product,{country:notice.country||product.country,washing:notice.washing,fieldStatus:notice.fieldStatus,noticeAnalysis:notice});
    applyCollectedMaterial(product,notice);
  }else{
    signal?.throwIfAborted();
    product.warnings.push(`OCR 미완료: ${noticeRes.error?.message||'오류'}. 고시 이미지를 보고 입력해 주세요.`);
  }
  applyVerifiedNotice(product,await readFile(path.join(folder,'info.jpg')));
  if(product.noticeVerified){product.fieldStatus||={};product.fieldStatus.material='공식 이미지 대조 완료';}
  product.fieldStatus||={material:'확인 필요',washing:'확인 필요'};
  repairCategoryFields(product);
  product.fieldStatus.category=product.categoryMatch?.status||categoryStatus(product.category);
  product.keywords=buildKeywords(product);
  if(cancelled())throw Error('사용자가 중단했습니다.');
  await writeFile(path.join(folder,'product.json'),JSON.stringify(product,null,2));
  if(cancelled()||signal?.aborted)throw Error('사용자가 중단했습니다.');
  if(options.prepareMain!==false)try{
    await prepareMainImage(folder);
    let chipStatus;try{chipStatus=JSON.parse(await readFile(path.join(folder,'colorchip-status.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
    if(chipStatus)log(chipStatus.position?'대표이미지 색상칩 자동 배치: '+(chipStatus.position==='bottom-right'?'오른쪽 하단':'오른쪽 중단'):chipStatus.reason);
  }catch(e){log('대표이미지 색상칩 자동 처리 생략: '+e.message);}
  return product;
  } finally {
    signal?.removeEventListener('abort',abort);
    if(context)await context.close().catch(()=>{});
    if(browser)releaseSharedHeadlessBrowser(browser);
  }
}
export function categoryStatus(category){return ['commonMiddle','commonSmall','channelMiddle','channelSmall'].every(key=>category[key])?'추천 분류 · 포털 목록 대조 필요':'확인 필요';}
