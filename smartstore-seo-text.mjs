import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {mannequinWearingNote} from './smartstore-template-one.mjs';
import {defaultSizeGuide,resolveSizeGuide,SIZE_GUIDE_FITS} from './smartstore-size-guide.mjs';
import {displaySellingPoints} from './smartstore-selling-points.mjs';
import {sanitizeNaverWashingText} from './notice.mjs';

const URL_RE=/https?:\/\/\S+|(?:www\.)?(?:youtube\.com|youtu\.be)\S*/gi;
const BRUSHED_RE=/브러쉬드|브러시드|brushed/gi;
const FORBIDDEN_ADJECTIVE_RE=/(?:^|\s)(?:두꺼운|얇은|도톰한|가벼운|따뜻한|편한|편안한|시원한|부드러운|포근한|예쁜|이쁜|멋진|좋은|데일리|간절기|커플|캐주얼|오피스룩)(?=\s|$|[.,·/()])/g;
const SNAPSHOT_RE=/^(\d{5,8})-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)$/;
const SEASON_RE=/^(?:봄|여름|가을|겨울)$/;

function cleanInline(value){
 return String(value||'')
  .replace(URL_RE,'')
  .replace(BRUSHED_RE,'기모')
  .replace(/[\r\n\t]+/g,' ')
  .replace(/\s+/g,' ')
  .trim();
}

function cleanTitleToken(value){
 return cleanInline(value)
  .replace(/코튼/g,'면')
  .replace(FORBIDDEN_ADJECTIVE_RE,' ')
  .replace(/\s+/g,' ')
  .trim();
}

function cleanFeatureTitle(value){
 // Feature bullets are body copy, not product titles: keep natural Korean intact while removing URLs/brushed/Konglish.
 return cleanInline(value)
  .replace(/코튼/g,'면')
  .replace(/이지하게/g,'편하게')
  .trim();
}

function cleanColorLabel(color){
 const raw=cleanInline(color);
 // Remove leading 2-digit option code (e.g. "01블랙" -> "블랙") for cleaner search/readability.
 return raw.replace(/^\d{2}\s*/,'').trim()||raw;
}

export function normalizeSeoTextForCompare(text){
 return String(text||'').replace(/[\s\u200b\ufeff]+/g,'');
}

function hasAny(text,re){
 return re.test(String(text||''));
}

// '버튼다운'이 다운/패딩으로, '비기모/기모 없음'이 기모/겨울로 오판되는 것을 전 구간 공통 차단
function sanitizeFactPool(text){
 return String(text||'')
  .replace(/버튼\s*다운|button[-\s]*down/gi,'버튼셔츠')
  .replace(/비\s*기모|노\s*기모|무\s*기모|안\s*기모|기모\s*(?:없[는음]|미포함|제외)/g,' ');
}

function complementaryGender(title,gender){
 if(title.includes('여성'))return '여자';
 if(title.includes('여자'))return '여성';
 if(title.includes('남성'))return '남자';
 if(title.includes('남자'))return '남성';
 if(String(gender||'').includes('여'))return '여자';
 if(String(gender||'').includes('남'))return '남자';
 return '';
}

export function buildComplementaryDetailTitle(product){
 const style=cleanInline(product?.style);
 const title=cleanInline(product?.smartstoreName||product?.name||product?.rawName);
 const raw=cleanInline(product?.rawName||'');
 const material=cleanInline(product?.material||'');
 const pointsText=(Array.isArray(product?.smartstoreDetail?.sellingPoints)?product.smartstoreDetail.sellingPoints:(Array.isArray(product?.sellingPoints)?product.sellingPoints:[]))
  .map(p=>cleanInline(p?.title)).join(' ');
 const factPool=sanitizeFactPool(`${title} ${raw} ${material} ${pointsText}`);

 const tokens=[];
 let seasonCount=0;
 const pushToken=tok=>{
  const clean=cleanTitleToken(tok);
  if(!clean)return;
  if(SEASON_RE.test(clean)){
   if(seasonCount>=1)return;
   seasonCount++;
  }
  const low=clean.toLowerCase();
  if(tokens.some(t=>t.toLowerCase()===low||t.toLowerCase().includes(low)))return;
  tokens.push(clean);
 };

 // 1. 브랜드 + 성별 교차 보완 (여성↔여자, 남성↔남자)
 pushToken('지오다노');
 const genderTok=complementaryGender(title,product?.gender);
 if(genderTok)pushToken(genderTok);

 // 2. 상품명에 없는 공식 계절 1개 보완 (실제 팩트 근거 있을 때만)
 const isWinterFact=hasAny(factPool,/기모|패딩|다운|충전재|플리스|후리스|코듀로이|골덴|캐시미어|메리노울|(?:^|\s)웜(?:\s|$)|발열|울\s*\d|모\s*\d/);
 const isSummerFact=!isWinterFact&&hasAny(factPool,/반팔|민소매|나시|반바지|버뮤다|린넨|냉감|쿨/);
 if(isWinterFact&&!title.includes('겨울'))pushToken('겨울');
 else if(isSummerFact&&!title.includes('여름'))pushToken('여름');

 // 3. 핵심 기능·소재·가공 1:1 검증 유의어 교차 보완
 const isHoodItem=hasAny(factPool,/후드\s*집업|후드(?:티|셔츠|풀오버)?|후디/);
 const modifierPairs=[
  [/경량/,()=>'경량'],
  [/기모/,()=>'기모'],
  [/퀼팅/,()=>title.includes('퀼팅')?'누빔':'퀼팅'],
  [/누빔/,()=>title.includes('누빔')?'퀼팅':'누빔'],
  [/플리스/,()=>title.includes('플리스')?'후리스':'플리스'],
  [/후리스/,()=>title.includes('후리스')?'플리스':'후리스'],
  [/덕다운|오리털/,()=>title.includes('덕다운')?'오리털':'덕다운'],
  [/구스다운|거위털/,()=>title.includes('구스다운')?'거위털':'구스다운'],
  [/코듀로이|골덴/,()=>title.includes('코듀로이')?'골덴':'코듀로이'],
  [/메리노울/,()=>'메리노울'],
  [/캐시미어/,()=>'캐시미어'],
  [/케이블/,()=>'케이블'],
  [/피셔맨/,()=>'피셔맨'],
  [/아가일/,()=>'아가일'],
  [/스웨이드/,()=>'스웨이드'],
  [/발마칸/,()=>'발마칸'],
  [/(?<![가-힣])울\s*\d|(?<![가-힣])모\s*\d|(?:^|\s)울(?=\s|$)|(?<![가-힣])울\s*(?:니트|케이블|스웨터|가디건|코트|자켓|혼방|블렌드)/,()=>'울'],
  [/반집업|하프집업|하프집/,()=>title.includes('반집업')?'하프집업':'반집업'],
  [/목폴라|터틀넥/,()=>title.includes('목폴라')?'터틀넥':'목폴라'],
  [/브이넥/,()=>'브이넥'],
  [/라운드|크루넥/,()=>title.includes('라운드')?'라운드넥':'라운드'],
  [/와이드/,()=>title.includes('와이드')&&hasAny(factPool,/루즈/)?'루즈핏':'와이드'],
  [/루즈핏/,()=>title.includes('루즈핏')&&hasAny(factPool,/와이드/)?'와이드핏':'루즈핏'],
  [/밴딩/,()=>title.includes('밴딩')?'':'밴딩'],
  [/후드/,()=>(isHoodItem||title.includes('후드'))?'':'후드'],
  [/린넨/,()=>'린넨'],
  [/냉감/,()=>'냉감'],
 ];
 for(const [re,pick] of modifierPairs){
  if(tokens.length>=5)break;
  if(hasAny(factPool,re)){
   const candidate=pick();
   if(candidate)pushToken(candidate);
  }
 }

 // 4. 품목 1:1 검증 유의어 교차 보완 (상품명과 다른 검색어 우선 배치)
 const itemRules=[
  [/벨트|허리띠/,()=>[title.includes('벨트')?'허리띠':'벨트']],
  [/머플러|목도리/,()=>[title.includes('머플러')?'목도리':'머플러']],
  [/우산|양산/,()=>[hasAny(factPool,/접이식|3단/)?(title.includes('접이식')?'3단우산':'접이식우산'):'우산']],
  [/볼캡|야구모자|캡모자/,()=>[title.includes('볼캡')?'야구모자':'볼캡']],
  [/비니/,()=>[title.includes('비니')?'니트모자':'비니']],
  [/버킷햇|벙거지/,()=>[title.includes('버킷햇')?'벙거지모자':'버킷햇']],
  [/모자/,()=>['모자']],
  [/(?<!니트릴)장갑|글러브/,()=>[title.includes('장갑')?'방한장갑':'장갑']],
  [/양말|삭스/,()=>[title.includes('양말')?'크루삭스':'양말']],
  [/토트백|에코백|쇼퍼백/,()=>[title.includes('토트백')?'에코백':'토트백']],
  [/백팩|배낭/,()=>[title.includes('백팩')?'배낭':'백팩']],
  [/가방|크로스백|숄더백/,()=>['가방']],
  [/발열\s*내의|보온\s*내의|히트텍|내복|내의/,()=>[title.includes('내의')?'보온내복':'발열내의']],
  [/트레이닝\s*팬츠|트레이닝\s*바지|스웻\s*팬츠|조거/,()=>{
   const out=[];
   if(!title.includes('트레이닝바지'))out.push('트레이닝바지');
   if(!title.includes('스웻팬츠'))out.push('스웻팬츠');
   if(!out.length)out.push('트레이닝팬츠');
   return out;
  }],
  [/패딩|다운/,()=>{
   const out=[];
   if(hasAny(factPool,/조끼|베스트/)){
    out.push(title.includes('베스트')?'패딩조끼':'패딩베스트');
   }else{
    out.push('패딩');
    if(!title.includes('아우터'))out.push('아우터');
   }
   return out;
  }],
  [/조끼|베스트/,()=>[title.includes('베스트')?'조끼':'베스트']],
  [/후드\s*집업/,()=>[title.includes('후드집업')?'집업후드':'후드집업']],
  [/후드(?:티|셔츠|풀오버)?|후디/,()=>{
   if(title.includes('후드티'))return [title.includes('후드티셔츠')?'후드':'후드티셔츠'];
   return ['후드티'];
  }],
  [/맨투맨|스웻셔츠/,()=>[title.includes('맨투맨')?'스웻셔츠':'맨투맨']],
  [/니트|스웨터/,()=>[title.includes('니트')?'스웨터':'니트']],
  [/가디건/,()=>['가디건']],
  [/청바지|데님\s*팬츠|데님\s*진/,()=>[title.includes('청바지')?'데님팬츠':'청바지']],
  [/슬랙스/,()=>[title.includes('슬랙스')?'정장바지':'슬랙스']],
  [/반바지|쇼츠|버뮤다/,()=>[title.includes('반바지')?'쇼츠':'반바지']],
  [/치마|스커트/,()=>[title.includes('스커트')?'치마':'스커트']],
  [/원피스/,()=>['원피스']],
  [/코트/,()=>['코트',...(title.includes('아우터')?[]:['아우터'])]],
  [/자켓|점퍼|바람막이|집업/,()=>[hasAny(factPool,/바람막이/)?'바람막이':(title.includes('자켓')?'점퍼':'자켓'),...(title.includes('아우터')?[]:['아우터'])]],
  [/카라티|폴로/,()=>['카라티셔츠']],
  [/(?<!티|스웻|스웨트)셔츠|남방/,()=>{
   const sleeve=hasAny(factPool,/반팔/)?'반팔':(hasAny(factPool,/긴팔/)?'긴팔':'');
   const base=title.includes('셔츠')?'남방':'셔츠';
   return [sleeve?`${sleeve} ${base}`:base];
  }],
  [/반팔/,()=>[title.includes('반팔티')?'반팔 티셔츠':'반팔티']],
  [/긴팔/,()=>[title.includes('긴팔티')?'긴팔 티셔츠':'긴팔티']],
  [/티셔츠/,()=>['티셔츠']],
  [/바지|팬츠/,()=>[title.includes('바지')?'팬츠':'바지']],
 ];
 let matchedItem=false;
 for(const [re,pick] of itemRules){
  if(hasAny(factPool,re)){
   for(const tok of pick())pushToken(tok);
   matchedItem=true;
   break;
  }
 }

 // Fallback: 품목 매칭이 없을 때 기존 상품명 핵심어를 정제해 사용 (성별·이미 포함된 토큰 중복 제외)
 if(!matchedItem&&title){
  const fallbackTokens=cleanFeatureTitle(title.replace(/\b\d{6}\b/g,'').replace(/지오다노/g,''))
   .split(/\s+/)
   .filter(t=>t&&!/^(?:남성|남자|여성|여자|공용)$/.test(t));
  for(const tok of fallbackTokens)pushToken(tok);
 }

 const body=tokens.join(' ').trim();
 return style?`${body} (${style})`:body;
}

function extractVerifiedSellingPoints(product,{maxCount=4}={}){
 const rawPoints=Array.isArray(product?.smartstoreDetail?.sellingPoints)
  ?product.smartstoreDetail.sellingPoints
  :(Array.isArray(product?.sellingPoints)?product.sellingPoints:[]);
 const normalized=displaySellingPoints(rawPoints);
 const source=normalized.length?normalized:rawPoints;
 const noun=inferCategoryNoun(product);
 const isAcc=isAccessoryNoun(noun);
 const seen=new Set();
 const out=[];
 for(const pt of source){
  const title=cleanFeatureTitle(pt?.title);
  let description=cleanFeatureTitle(pt?.description);
  if(isAcc&&description)description=description.replace(/원단/g,'소재');
  if(!title||title.length<2)continue;
  const key=title.toLowerCase();
  if(seen.has(key))continue;
  seen.add(key);
  out.push({title,description});
  if(out.length>=maxCount)break;
 }
 return out;
}

export function buildSmartstoreStyleLine(product,keywords,{maxKeywords=4}={}){
 if(!product||typeof product!=='object')return '';
 const picked=pickDistinctTopKeywords(product,keywords,{maxCount:Math.max(maxKeywords+4,8)});
 if(!picked.length)return '';

 const noun=inferCategoryNoun(product);
 const titleNorm=normalizeSeoTextForCompare(product.smartstoreName||product.name||'').toLowerCase();
 const topLineNorm=normalizeSeoTextForCompare(buildComplementaryDetailTitle(product)).toLowerCase();
 const usedRoots=new Set([noun]);
 for(const g of ['여성용','남성용','여자','여성','남자','남성'])usedRoots.add(g);

 const fragments=[];
 const seenFrag=new Set();

 for(const item of picked){
  if(fragments.length>=maxKeywords)break;
  let frag=cleanInline(item.name);
  if(!frag)continue;

  let changed=true;
  while(changed){
   changed=false;
   for(const root of DEDUP_STRIP_ROOTS){
    if(!usedRoots.has(root))continue;
    if(frag.startsWith(root)&&frag.length-root.length>=2){
     const next=frag.slice(root.length).trim();
     if(!/^(?:면반|쿨반|반|긴|상의|하의|의류)$/.test(next)){
      frag=next;
      changed=true;
     }
    }else if(frag.endsWith(root)&&frag.length-root.length>=2){
     const next=frag.slice(0,frag.length-root.length).trim();
     // 끝 품목어('바지'·'티셔츠' 등)를 잘랐을 때 '일자면', '가을면', '면반'처럼 비자연 조각이 되면 절단하지 않음
     if(!/(?:^|[^양단특표안])면$|면반$|쿨반$|^(?:반|긴|상의|하의|의류|캐주얼|데일리)$/.test(next)){
      frag=next;
      changed=true;
     }
    }
   }
  }

  frag=frag.trim();
  if(!frag||frag.length<2)continue;
  // 어근 절단 후 불완전 조각('면반', '쿨반' 등)이나 단독 포괄어/소재명('상의', '하의', '코튼', '캐주얼')은 자연 문장에 넣지 않음
  if(/^(?:면반|쿨반|반|긴|상의|하의|의류|코튼|면|울|나일론|폴리에스터|캐주얼|데일리|기본|베이직)$/.test(frag))continue;
  frag=frag.replace(/코튼/g,'면');
  const low=normalizeSeoTextForCompare(frag).toLowerCase();
  if(seenFrag.has(low))continue;
  // 성별·어근 제거 후 상품명이나 상단 1줄에 이미 들어 있는 단어와 겹치면 제외
  if(titleNorm&&titleNorm.includes(low))continue;
  if(topLineNorm&&topLineNorm.includes(low))continue;
  if(fragments.some(f=>{
   const fl=normalizeSeoTextForCompare(f).toLowerCase();
   return fl.includes(low)||low.includes(fl);
  }))continue;

  seenFrag.add(low);
  fragments.push(frag);
  for(const root of DEDUP_STRIP_ROOTS){
   if(frag.includes(root))usedRoots.add(root);
  }
 }

 if(!fragments.length)return '';
 const naturalFragments=fragments.map(f=>formatNaturalKoreanKeyword(f));
 const bodyJoined=naturalFragments.join(', ');
 const endingNoun=bodyJoined.includes(noun)?'아이템':noun;
 const hasGarmentWord=/패딩|점퍼|자켓|재킷|조끼|베스트|코트|바지|팬츠|니트|스웨터|가디건|후드|맨투맨|티셔츠|셔츠|원피스|스커트|벨트|우산|머플러|모자|장갑|양말|가방/.test(bodyJoined);
 const wearVerb=wearVerbForNoun(noun);
 return hasGarmentWord
  ?`${bodyJoined} 찾으실 때 ${wearVerb} ${endingNoun}입니다.`
  :`${bodyJoined} 스타일로 ${wearVerb} ${endingNoun}입니다.`;
}

export function buildSmartstoreSeoTopText(product,keywords=[]){
 if(!product||typeof product!=='object')return '';
 const style=cleanInline(product.style);
 const title=cleanInline(product.smartstoreName||product.name||product.rawName);
 if(!title&&!style)return '';

 // 배치 ② 슬림 최상단 2줄: 1줄 유의어 교차 보완 제목 + 2줄 자연스러운 매장 MD 문장 (상·하단 중복 0%)
 const lines=[buildComplementaryDetailTitle(product)];
 const styleLine=buildSmartstoreStyleLine(product,keywords,{maxKeywords:4});
 if(styleLine){
  lines.push(styleLine);
 }else{
  const noun=inferCategoryNoun(product);
  const factPool=sanitizeFactPool(cleanInline(`${title} ${product.rawName||''} ${product.material||''}`));
  const isWinter=hasAny(factPool,/기모|패딩|다운|충전재|플리스|후리스|코듀로이|골덴|캐시미어|메리노울|(?:^|\s)웜(?:\s|$)|발열|(?<![가-힣])울\s*\d|(?<![가-힣])모\s*\d/);
  const isSummer=!isWinter&&hasAny(factPool,/반팔|민소매|나시|반바지|버뮤다|린넨|냉감|쿨/);
  const wearVerb=wearVerbForNoun(noun);
  if(noun==='우산'){
   lines.push(`비 오는 날 가볍게 휴대하기 좋은 지오다노 우산입니다.`);
  }else if(isAccessoryNoun(noun)){
   lines.push(`일상에서 ${wearVerb} 지오다노 ${noun}입니다.`);
  }else if(isWinter){
   lines.push(`겨울철 ${wearVerb} 지오다노 ${noun}입니다.`);
  }else if(isSummer){
   lines.push(`여름철 쾌적하게 입기 좋은 지오다노 ${noun}입니다.`);
  }else{
   lines.push(`일상에서 ${wearVerb} 지오다노 ${noun}입니다.`);
  }
 }

 return lines.slice(0,2).join('\n');
}

async function readJsonQuiet(filePath){
 try{return JSON.parse(await readFile(filePath,'utf8'));}catch{return null;}
}

export async function loadCachedProductForSeoText(dataRoot,style,{productEdits}={}){
 const cleanStyle=String(style||'').replace(/\D/g,'').slice(0,6);
 if(cleanStyle.length!==6||!dataRoot)return null;

 let entries=[];
 try{entries=await readdir(dataRoot,{withFileTypes:true});}catch{return null;}
 const dirs=entries
  .filter(e=>e.isDirectory()&&SNAPSHOT_RE.test(e.name)&&e.name.startsWith(cleanStyle+'-'))
  .map(e=>e.name)
  .sort((a,b)=>b.localeCompare(a));

 let product=null;
 for(const dir of dirs){
  const loaded=await readJsonQuiet(path.join(dataRoot,dir,'product.json'));
  if(loaded&&String(loaded.style)===cleanStyle){product=loaded;break;}
 }
 if(!product)return null;

 const detailDir=path.join(dataRoot,'smartstore-details',cleanStyle);
 const hasPoints=Array.isArray(product.smartstoreDetail?.sellingPoints)&&product.smartstoreDetail.sellingPoints.length>0;
 if(!hasPoints){
  const review=await readJsonQuiet(path.join(detailDir,'selling-point-review.json'));
  const draft=await readJsonQuiet(path.join(detailDir,'draft.json'));
  const points=Array.isArray(draft?.sellingPoints)&&draft.sellingPoints.length
   ?draft.sellingPoints
   :(Array.isArray(review?.points)&&review.points.length?review.points:[]);
  if(points.length){
   product={...product,smartstoreDetail:{...(product.smartstoreDetail||{}),sellingPoints:points}};
  }
 }

 if(productEdits?.apply){
  try{product=await productEdits.apply(product);}catch{}
 }
 try{
  const sizeGuide=await resolveSizeGuide(product,dataRoot);
  product={...product,smartstoreDetail:{...(product.smartstoreDetail||{}),sizeGuide}};
 }catch{}
 return product;
}

function inferCategoryNoun(product){
 const pool=cleanInline(`${product?.smartstoreName||''} ${product?.name||''} ${product?.rawName||''}`);
 if(/우산/.test(pool))return '우산';
 if(/벨트/.test(pool))return '벨트';
 if(/머플러|목도리/.test(pool))return '머플러';
 if(/장갑/.test(pool))return '장갑';
 if(/양말/.test(pool))return '양말';
 if(/모자|볼캡|비니/.test(pool))return '모자';
 if(/가방|백팩|토트백|에코백/.test(pool))return '가방';
 if(/패딩|다운|코트|자켓|점퍼|바람막이|베스트|조끼|플리스|후리스|아우터/.test(pool))return '아우터';
 if(/트레이닝|스웻팬츠|조거|슬랙스|청바지|데님|반바지|쇼츠|바지|팬츠|레깅스/.test(pool))return '팬츠';
 if(/니트|스웨터|가디건/.test(pool))return '니트';
 if(/맨투맨|후드|스웻셔츠|티셔츠|반팔|긴팔|카라티|셔츠/.test(pool))return '상의';
 if(/원피스/.test(pool))return '원피스';
 if(/스커트|치마/.test(pool))return '스커트';
 return '아이템';
}

function isAccessoryNoun(noun){
 return ['우산','벨트','머플러','장갑','양말','모자','가방'].includes(noun);
}

function wearVerbForNoun(noun){
 if(noun==='우산')return '가볍게 휴대하기 좋은';
 if(noun==='가방')return '편하게 들기 좋은';
 if(isAccessoryNoun(noun))return '부담 없이 착용하기 좋은';
 if(noun==='아우터')return '가볍게 걸치기 좋은';
 return '부담 없이 입기 좋은';
}

export function filterSeasonalKeywords(product,keywords){
 const list=Array.isArray(keywords)?keywords:[];
 const factPool=sanitizeFactPool(cleanInline(`${product?.smartstoreName||''} ${product?.name||''} ${product?.rawName||''} ${product?.material||''}`));
 const isWinterFact=/기모|패딩|다운|플리스|후리스|코듀로이|골덴|캐시미어|메리노울|(?<![가-힣])울\s*\d|(?<![가-힣])모\s*\d|(?:^|\s)울(?=\s|$)/.test(factPool);
 const isSummerFact=!isWinterFact&&/반팔|민소매|나시|반바지|버뮤다|린넨|냉감|쿨/.test(factPool);
 return list.filter(k=>{
  const name=cleanInline(typeof k==='string'?k:k?.name);
  if(!name)return false;
  if(isWinterFact&&/봄|여름|간절기|냉감|린넨|시원|반팔/.test(name))return false;
  if(isSummerFact&&/겨울|기모|패딩|방한|오리털|거위털/.test(name))return false;
  return true;
 });
}

function canonicalKeywordSignature(name){
 let s=normalizeSeoTextForCompare(name).toLowerCase();
 s=s.replace(/여자/g,'여성').replace(/남자/g,'남성').replace(/여성용/g,'여성').replace(/남성용/g,'남성');
 // Split common apparel morphemes so word-order permutations collapse (e.g. 여자경량패딩 === 경량패딩여자).
 const stems=[];
 const vocab=['여성','남성','경량','기모','겨울','여름','가을','봄','누빔','퀼팅','트레이닝','스웻','밴딩','와이드','루즈핏','라운드','브이넥','꽈배기','케이블','피셔맨','풀오버','패딩','점퍼','자켓','조끼','베스트','코트','바지','팬츠','니트','스웨터','맨투맨','후드','셔츠','티셔츠','면','울'];
 let rest=s;
 for(const v of vocab){
  if(rest.includes(v)){
   stems.push(v);
   rest=rest.split(v).join('');
  }
 }
 if(rest)stems.push(rest);
 return stems.sort().join('|');
}

export function pickDistinctTopKeywords(product,keywords,{maxCount=4}={}){
 if(!product||typeof product!=='object')return [];
 const filtered=filterSeasonalKeywords(product,keywords);
 const titleNorm=normalizeSeoTextForCompare(product.smartstoreName||product.name||'').toLowerCase();
 const topLineNorm=normalizeSeoTextForCompare(buildComplementaryDetailTitle(product)).toLowerCase();
 const picked=[];
 const seenNorm=new Set();
 const seenSig=new Set();

 // Prefer higher monthlySearch first, keeping original order as tie-breaker.
 const ranked=filtered
  .map((item,idx)=>({
   raw:item,
   name:cleanInline(typeof item==='string'?item:item?.name),
   monthlySearch:Number(item?.monthlySearch||0),
   idx,
  }))
  .filter(x=>x.name&&x.name.length>=2)
  .sort((a,b)=>(b.monthlySearch-a.monthlySearch)||(a.idx-b.idx));

 for(const item of ranked){
  const low=normalizeSeoTextForCompare(item.name).toLowerCase();
  const sig=canonicalKeywordSignature(item.name);
  if(seenNorm.has(low)||seenSig.has(sig))continue;
  if(titleNorm&&titleNorm.includes(low))continue;
  if(topLineNorm&&topLineNorm.includes(low))continue;
  if(picked.some(p=>{
   const pl=normalizeSeoTextForCompare(p.name).toLowerCase();
   return pl.includes(low)||low.includes(pl);
  }))continue;
  seenNorm.add(low);
  seenSig.add(sig);
  picked.push(typeof item.raw==='string'?{name:item.name,monthlySearch:0,fresh:true}:{...item.raw,name:item.name});
  if(picked.length>=maxCount)break;
 }
 return picked;
}

const DEDUP_STRIP_ROOTS=['여성용','남성용','여자','여성','남자','남성','트레이닝','패딩','점퍼','자켓','조끼','베스트','코트','반바지','팬츠','바지','스웨터','니트','맨투맨','후드','티셔츠','셔츠','스커트','치마','원피스','기모','경량','겨울','여름'];

function wrapCommaListForMobile(items,maxLineChars=26){
 const cleanItems=(Array.isArray(items)?items:[]).map(cleanInline).filter(Boolean);
 if(!cleanItems.length)return [];
 const lines=[];
 let current='';
 for(let i=0;i<cleanItems.length;i++){
  const item=cleanItems[i];
  const isLast=i===cleanItems.length-1;
  const suffix=isLast?'':',';
  if(!current){
   current=item+suffix;
  }else if((current+' '+item+suffix).length<=maxLineChars){
   current+=' '+item+suffix;
  }else{
   lines.push(current);
   current=item+suffix;
  }
 }
 if(current)lines.push(current);
 return lines;
}

function formatMaterialLinesForMobile(material){
 const clean=cleanInline(material);
 if(!clean)return [];
 // OCR 원문의 '겉감:나일론100, 안감:나일론100 충전재:폴리에스터100' 등을 파트별 줄 분리 + %·공백 정규화
 const partSplit=clean
  .replace(/\s*\/\s*/g,'\n')
  .replace(/,?\s*(?=(?:겉감|안감|충전재|배색|주머니감|소매안감|후드안감|털|퍼|립|시보리)\s*[:：])/g,'\n');
 const rawLines=partSplit.split('\n').map(s=>s.replace(/[,·/\s]+$/,'').trim()).filter(Boolean);
 const normalized=rawLines.map(line=>line
  .replace(/\s*[:：]\s*/g,': ')
  .replace(/([가-힣a-zA-Z])(\d{1,3})(?!\s*%|\d)/g,'$1 $2%')
  .replace(/(\d{1,3})\s*%/g,'$1%')
  .replace(/(\d{1,3}%)\s*([가-힣a-zA-Z])/g,'$1, $2')
  .replace(/,\s*/g,', ')
  .replace(/\s+/g,' ')
  .trim()
 );
 if(normalized.length>1)return normalized;
 if(normalized[0].length>30&&normalized[0].includes(',')){
  return wrapCommaListForMobile(normalized[0].split(','),28);
 }
 return normalized;
}

function formatWashingLinesForMobile(washing){
 const clean=cleanInline(washing);
 if(!clean)return [];
 // OCR에서 쉼표·띄어쓰기가 뒤섞인 세탁 지침을 표준 표기로 정규화
 let norm=clean
  .replace(/드라이\s*크리닝|드라이\s*클리닝/g,'드라이클리닝')
  .replace(/천\s*대고\s*다림질/g,'천 대고 다림질')
  .replace(/표백제\s*금지/g,'표백제 금지')
  .replace(/다림질\s*금지/g,'다림질 금지')
  .replace(/약하게\s*짜기/g,'약하게 짜기')
  .replace(/건조기\s*금지/g,'건조기 금지')
  .replace(/기계\s*건조\s*금지/g,'건조기 금지')
  .replace(/단독\s*손세탁/g,'단독 손세탁')
  .replace(/단독\s*세탁/g,'단독 세탁')
  .replace(/그늘\s*건조/g,'그늘 건조')
  .replace(/뉘어서\s*건조/g,'뉘어서 건조');
 const knownPhrases=[
  '석유계 드라이클리닝','드라이클리닝 금지','찬물 단독 손세탁','단독 손세탁','단독 세탁','약하게 손세탁','손세탁','물세탁','기계세탁','드라이클리닝',
  '표백제 금지','다림질 금지','약하게 짜기','건조기 금지','그늘 건조','뉘어서 건조',
 ];
 for(const phrase of knownPhrases){
  const guard=phrase==='드라이클리닝'
   ?'(?<!석유계\\s)(?!\\s*금지)'
   :phrase==='단독 손세탁'
    ?'(?<!찬물\\s)'
    :phrase==='손세탁'
     ?'(?<!단독\\s)(?<!찬물\\s)(?<!약하게\\s)(?<!오염 부위\\s)'
     :phrase==='그늘 건조'
      ?'(?<!사용 후\\s)'
      :'';
  norm=norm.replace(new RegExp(`(?<!^|,\\s*)${guard}${phrase}`,'g'),`, ${phrase}`);
 }
 const items=[...new Set(norm.split(/\s*,\s*/).map(s=>s.trim()).filter(Boolean))];
 const joinedSafe=sanitizeNaverWashingText(items.join(', '));
 const safeItems=joinedSafe.split(/\s*,\s*/).map(s=>s.trim()).filter(Boolean);
 return safeItems.length>1?wrapCommaListForMobile(safeItems,28):[safeItems[0]||sanitizeNaverWashingText(clean)];
}

function summarizeMaterialForQa(material,noun=''){
 const clean=cleanInline(material)
  .replace(/([가-힣a-zA-Z])(\d{1,3})\s*%/g,'$1 $2%')
  .replace(/([가-힣a-zA-Z])(\d{1,3})(?!\s*%|\d)/g,'$1 $2%');
 if(!clean)return '';
 const hasFill=/충전재|다운|오리털|거위털/.test(clean);
 if(hasFill){
  const shell=clean.match(/겉감[^/,\n]*(나일론|폴리에스터|면|울|모)/)?.[1]
   ||(/나일론/.test(clean)?'나일론':/면|코튼/.test(clean)?'면':'');
  const fillFiber=/거위털|구스다운/.test(clean)?'거위털'
   :/오리털|덕다운/.test(clean)?'오리털'
   :/폴리에스터/.test(clean)?'폴리에스터'
   :'';
  const fill=fillFiber?`${fillFiber} 충전재`:'가벼운 충전재';
  if(shell&&fillFiber&&shell===fillFiber)return `${shell} 겉감과 충전재`;
  return shell?`${shell} 겉감과 ${fill}`:fill;
 }
 const unit=(/가죽|피혁|천연|인조/.test(clean)||isAccessoryNoun(noun))?'소재':'원단';
 const hasPartLabels=/(?:겉감|안감|충전재|배색|주머니감)\s*[:：]|\//.test(clean);
 if(!hasPartLabels&&clean.length<=34)return `${clean} ${unit}`;
 const fibers=[];
 for(const [re,label] of [
  [/소가죽|양가죽|천연가죽|가죽/,'가죽'],
  [/캐시미어/,'캐시미어'],
  [/메리노울/,'메리노울'],
  [/(?<![가-힣])(?:울|모)(?:\s*\d|%|$|\s)/,'울'],
  [/린넨|리넨/,'린넨'],
  [/나일론/,'나일론'],
  [/면|코튼/,'면'],
  [/레이온/,'레이온'],
  [/모달/,'모달'],
  [/아크릴/,'아크릴'],
  [/폴리에스터/,'폴리에스터'],
  [/폴리우레탄|스판/,'스판'],
 ]){
  if(re.test(clean)&&!fibers.includes(label))fibers.push(label);
  if(fibers.length>=3)break;
 }
 return fibers.length?`${fibers.join('·')} ${unit==='소재'?'소재':'혼방 원단'}`:`${clean.slice(0,32).trimEnd()} ${unit}`;
}

const NATURAL_SPACE_COMPOUNDS=[
 '트레이닝팬츠','트레이닝바지','트렌치코트','발마칸코트','윈드브레이커','프렌치테리','세미와이드','후드티셔츠','카라티셔츠','긴팔티셔츠','반팔티셔츠',
 '스웻팬츠','조거팬츠','카고팬츠','치노팬츠','스웻셔츠','후드집업','버튼다운','하이웨스트','오피스룩','남녀공용','폴리에스터','시어서커','리버시블',
 '가을겨울','코듀로이','스웨이드','옥스포드','캐시미어','메리노울','블레이저','블라우스','바람막이','레이어드','스트라이프','라운드넥','지오다노',
 '출근룩','하객룩','여행룩','데일리','캐주얼','간절기','한겨울','초겨울','초경량','양기모','오버핏','루즈핏','와이드','슬림핏','레귤러핏','반집업',
 '터틀넥','목폴라','모크넥','하이넥','카라넥','헨리넥','브이넥','라운드','민소매','구스다운','덕다운','오리털','거위털','플리스','후리스','가디건',
 '카디건','스웨터','맨투맨','후드티','카라티','티셔츠','원피스','스커트','슬랙스','레깅스','버뮤다','청바지','면바지','반바지','아우터','무스탕',
 '머플러','여성용','남성용','나일론','아가일','케이블','꽈배기','피셔맨','봄가을','겨울철','여름철','여자','여성','남자','남성','커플','겨울','가을',
 '여름','경량','기모','누빔','퀼팅','방풍','발수','냉감','쿨링','발열','보온','양면','이너','무지','체크','와플','헤비','일자','배럴','밴딩','크롭',
 '미디','하프','긴팔','반팔','7부','5부','집업','후드','후디','단추','데님','린넨','코튼','모달','텐셀','레더','가죽','골덴','쭈리','트위드','패딩',
 '점퍼','자켓','재킷','코트','조끼','베스트','니트','셔츠','바지','팬츠','쇼츠','치마','상의','하의','벨트','봄','울','면','숏','롱',
];

export function formatNaturalKoreanKeyword(keyword){
 const raw=cleanInline(keyword);
 if(!raw)return '';
 // 이미 자연스러운 공백이 있는 구문은 그대로 유지
 if(/\s/.test(raw))return raw;
 const parts=[];
 let rest=raw;
 while(rest.length>0){
  let matched='';
  for(const token of NATURAL_SPACE_COMPOUNDS){
   if(rest.startsWith(token)){
    matched=token;
    break;
   }
  }
  if(matched){
   parts.push(matched);
   rest=rest.slice(matched.length);
  }else{
   // 미등록 조각은 앞 글자를 모아 자연스럽게 이어 붙임
   const prev=parts.length?parts[parts.length-1]:'';
   if(prev&&!NATURAL_SPACE_COMPOUNDS.includes(prev)){
    parts[parts.length-1]=prev+rest[0];
   }else{
    parts.push(rest[0]);
   }
   rest=rest.slice(1);
  }
 }
 // 1글자 조각이 고립되지 않게 뒤 단어와 결합(예: '울'·'면'·'봄'·'숏'·'롱' 제외)
 const keepSingle=new Set(['울','면','봄','숏','롱']);
 const merged=[];
 for(let i=0;i<parts.length;i++){
  const cur=parts[i];
  if(cur.length===1&&!keepSingle.has(cur)){
   if(merged.length)merged[merged.length-1]+=cur;
   else if(i+1<parts.length){parts[i+1]=cur+parts[i+1];}
   else merged.push(cur);
  }else{
   merged.push(cur);
  }
 }
 return merged.join(' ').replace(/\s+/g,' ').trim();
}

function resolveGuideForSeo(product){
 const raw=product?.smartstoreDetail?.sizeGuide||defaultSizeGuide(product);
 if(!raw||raw.enabled!==true)return null;
 return raw;
}

function fitLabelForSeo(fitKey){
 return SIZE_GUIDE_FITS.find(f=>f.key===fitKey)?.label||'정사이즈';
}

function formatStaffBriefForSeo(staffReviews){
 const active=(Array.isArray(staffReviews)?staffReviews:[]).filter(s=>s?.enabled===true&&cleanInline(s?.wornSize));
 if(!active.length)return '';
 return active.slice(0,4).map(s=>{
  const specs=[];
  if(s.height)specs.push(`${s.height}cm`);
  if(s.weight)specs.push(`${s.weight}kg`);
  const specText=specs.length?`(${specs.join('·')})`:'';
  const sizeText=/착용$/.test(s.wornSize)?s.wornSize:`${s.wornSize} 착용`;
  return `${cleanInline(s.label)}${specText} ${cleanInline(sizeText)}`;
 }).join(', ');
}

export function buildSmartstoreSeoMiddleText(product){
 if(!product||typeof product!=='object')return '';
 const points=extractVerifiedSellingPoints(product,{maxCount:4});
 const wearing=cleanInline(mannequinWearingNote(product));
 const sizes=[...new Set((Array.isArray(product.sizes)?product.sizes:[]).map(s=>cleanInline(s)).filter(Boolean))];
 const guide=resolveGuideForSeo(product);
 if(!points.length&&!wearing&&!guide)return '';
 const lines=[];
 lines.push('[상품 핵심 포인트 및 착용 안내]');
 for(const pt of points){
  if(pt.description&&pt.description!==pt.title){
   lines.push(`- ${pt.title}: ${pt.description}`);
  }else{
   lines.push(`- ${pt.title}`);
  }
 }
 if(wearing){
  const sizeNote=sizes.length?` (${sizes.join(', ')} 사이즈 구성)`:'';
  lines.push(`- 매장 마네킹 착용 기준: ${wearing}${sizeNote}`);
 }
 if(guide){
  const fitText=fitLabelForSeo(guide.fitFeel);
  const rowSummary=(Array.isArray(guide.rows)?guide.rows:[])
   .slice(0,5)
   .map(r=>`${cleanInline(r.size)}(${cleanInline(r.usual)})`)
   .filter(Boolean)
   .join(', ');
  lines.push(`- 동탄점 사이즈 가이드: ${fitText}${rowSummary?` · ${rowSummary} 기준`:''}`);
  const staffBrief=formatStaffBriefForSeo(guide.staffReviews);
  if(staffBrief){
   lines.push(`- 동탄점 매장 스태프 실착 참고: ${staffBrief}`);
  }
 }
 return sanitizeCustomSeoBottomText(lines.join('\n\n'));
}

export function buildSmartstoreSeoBottomText(product,keywords=[],opts={}){
 if(!product||typeof product!=='object')return '';
 const style=cleanInline(product.style);
 const title=cleanInline(product.smartstoreName||product.name||product.rawName);
 const raw=cleanInline(product.rawName||'');
 const material=cleanInline(product.material||'');
 const country=cleanInline(product.country||product.origin||'');
 const manufactured=cleanInline(product.manufactured||product.manufactureDate||'');
 const washing=cleanInline(product.washing||product.care||'');

 const colors=[...new Set((Array.isArray(product.colors)?product.colors:[]).map(cleanColorLabel).filter(Boolean))];
 const sizes=[...new Set((Array.isArray(product.sizes)?product.sizes:[]).map(s=>cleanInline(s)).filter(Boolean))];
 const points=extractVerifiedSellingPoints(product,{maxCount:4});

 if(!style&&!title&&!material&&!points.length&&!colors.length&&!sizes.length)return '';

 const blocks=[];

 // 2단 구조(상단 + 최하단 통합): 별도 명시(includePoints:false)가 없으면 [상품 핵심 포인트]를 최하단 맨 위에 자동 포함
 if(opts?.includePoints!==false&&points.length){
  blocks.push('[상품 핵심 포인트]');
  for(const pt of points){
   if(pt.description&&pt.description!==pt.title){
    blocks.push(`- ${pt.title}\n${pt.description}`);
   }else{
    blocks.push(`- ${pt.title}`);
   }
  }
 }

 // 공식 스펙 및 관리 안내 (보고서 기호 제거 → 깔끔한 항목명 + 모바일 줄바꿈)
 const specItems=[];
 if(material){
  const matLines=formatMaterialLinesForMobile(material);
  specItems.push(['소재',...matLines].join('\n'));
 }
 if(colors.length){
  const colorLines=wrapCommaListForMobile(colors,26);
  specItems.push([`색상 (총 ${colors.length}종)`,...colorLines].join('\n'));
 }
 if(sizes.length){
  specItems.push(`사이즈\n${sizes.join(', ')}`);
 }
 const mfgParts=[];
 if(country)mfgParts.push(`제조국 ${country}`);
 if(manufactured)mfgParts.push(`제조년월 ${manufactured}`);
 if(mfgParts.length){
  specItems.push(`제조 정보\n${mfgParts.join(' / ')}`);
 }
 if(washing){
  const washLines=formatWashingLinesForMobile(washing);
  specItems.push(['세탁·관리',...washLines].join('\n'));
 }
 if(specItems.length){
  blocks.push('[소재 및 관리 안내]');
  blocks.push(...specItems);
 }

 // 자주 묻는 질문 (자연스러운 매장 직원 말투 + AEO 두괄식 직답, 품번 표기 제거)
 blocks.push('[자주 묻는 질문]');
 blocks.push('Q. 정품인가요? 어디에서 출고되나요?\nA. 네, 롯데백화점 동탄점 지오다노 공식 매장에서 직접 검수해 보내드리는 100% 정품입니다.');

 const noun=inferCategoryNoun(product);
 const factPool=sanitizeFactPool(`${title} ${raw} ${material} ${points.map(p=>`${p.title} ${p.description}`).join(' ')}`);
 const isWinterFact=hasAny(factPool,/기모|패딩|다운|충전재|플리스|후리스|코듀로이|골덴|캐시미어|메리노울|(?:^|\s)웜(?:\s|$)|발열|(?<![가-힣])울\s*\d|(?<![가-힣])모\s*\d/);
 const isSummerFact=!isWinterFact&&hasAny(factPool,/반팔|민소매|나시|반바지|버뮤다|린넨|냉감|쿨/);
 if(material){
  const matShort=summarizeMaterialForQa(material,noun);
  const matParticle=matShort.endsWith('소재')?'로':'으로';
  let matSentence='';
  if(noun==='우산'){
   matSentence=`${matShort}${matParticle} 비 오는 날 가볍고 편하게 사용하기 좋습니다.`;
  }else if(isAccessoryNoun(noun)){
   matSentence=`${matShort}${matParticle} 일상에서 부담 없이 착용하기 좋습니다.`;
  }else if(/충전재/.test(matShort)){
   matSentence=hasAny(factPool,/경량/)
    ?`${matShort}를 가볍게 넣어 겨울철에도 부담 없이 입기 좋습니다.`
    :`${matShort}를 사용해 겨울철 따뜻하게 입기 좋습니다.`;
  }else if(hasAny(factPool,/기모/)){
   matSentence=`${matShort}에 기모 가공을 더해 겨울철 따뜻하게 입기 좋습니다.`;
  }else if(hasAny(factPool,/린넨/)){
   matSentence=`통기성이 좋은 ${matShort}${matParticle} 여름철 쾌적하게 입기 좋습니다.`;
  }else if(hasAny(factPool,/냉감/)){
   matSentence=`시원한 촉감의 ${matShort}${matParticle} 여름철 쾌적하게 입기 좋습니다.`;
  }else{
   const seasonHint=isWinterFact
    ?'겨울철 따뜻하고 편하게 입기 좋습니다.'
    :isSummerFact
     ?'여름철 가볍고 쾌적하게 입기 좋습니다.'
     :'일상에서 부담 없이 입기 좋습니다.';
   matSentence=`${matShort}${matParticle} ${seasonHint}`;
  }
  blocks.push(`Q. 어떤 계절과 소재의 상품인가요?\nA. ${matSentence}`);
 }

 const wearing=cleanInline(mannequinWearingNote(product));
 if(colors.length||sizes.length||wearing){
  const parts=[];
  if(colors.length){
   parts.push(colors.length>=5
    ?`총 ${colors.length}가지 색상(${colors[0]} 외 ${colors.length-1}종)`
    :`${colors.join(', ')} 총 ${colors.length}가지 색상`);
  }
  if(sizes.length)parts.push(`${sizes.join(', ')} 사이즈`);
  const baseAnswer=parts.length?`${parts.join('과 ')}로 준비되어 있습니다.`:'';
  const wearAnswer=wearing?`매장 마네킹은 ${wearing} 기준입니다.`:'';
  blocks.push(`Q. 색상과 사이즈 구성은 어떻게 되나요?\nA. ${[baseAnswer,wearAnswer].filter(Boolean).join(' ')}`);
 }

 const guide=resolveGuideForSeo(product);
 if(guide&&!isAccessoryNoun(noun)){
  const fitText=fitLabelForSeo(guide.fitFeel);
  const fitTextForPhrase=fitText==='슬림하게 나옴'?'슬림핏':fitText;
  const tipText=cleanInline(guide.managerTip||'').replace(/브러쉬드|브러시드/g,'기모');
  const staffBrief=formatStaffBriefForSeo(guide.staffReviews);
  const sizeRows=(Array.isArray(guide.rows)?guide.rows:[])
   .filter(r=>cleanInline(r?.size)&&cleanInline(r?.usual))
   .slice(0,8)
   .map(r=>`${cleanInline(r.size)}: ${cleanInline(r.usual).replace(/\s+\(/g,'(')}`);
  const answerParts=[];
  if(tipText){
   const normalizedFit=fitText.replace(/\s*·\s*/g,'').slice(0,2);
   const alreadyHasFit=tipText.includes(fitText)||(normalizedFit&&tipText.startsWith(normalizedFit));
   answerParts.push(alreadyHasFit?tipText:`${fitTextForPhrase} 기준이며, ${tipText}`);
  }else{
   answerParts.push(`${fitTextForPhrase} 기준으로 평소 입으시는 호수에 맞춰 선택하시면 됩니다.`);
  }
  if(sizeRows.length){
   answerParts.push(`추천 호수 기준: ${sizeRows.join(' · ')}`);
  }
  if(staffBrief){
   answerParts.push(`동탄점 매장 스태프 참고: ${staffBrief}`);
  }
  blocks.push(`Q. 사이즈는 어떻게 고르면 좋나요?\nA. ${answerParts.join('\n')}`);
 }

 // 상품명·태그와 겹치지 않는 차별화 롱테일 키워드가 있으면 자연스러운 매장 설명 문체로 1문항 보강
 const distinctCandidates=pickDistinctTopKeywords(product,keywords,{maxCount:6})
  .map(k=>cleanInline(typeof k==='string'?k:k?.name))
  .filter(k=>k&&k.length>=2&&(!style||!k.includes(style)));
 const prioritized=[
  ...distinctCandidates.filter(k=>!/^(?:여성용|남성용)/.test(k)),
  ...distinctCandidates.filter(k=>/^(?:여성용|남성용)/.test(k)),
 ];
 const naturalPhrases=[];
 const seenNatural=new Set();
 for(const kw of prioritized){
  const spaced=formatNaturalKoreanKeyword(kw).replace(/^(여성용|남성용)\s+/,(_,g)=>g.slice(0,2)+' ');
  const key=spaced.replace(/\s+/g,'').toLowerCase();
  if(!spaced||seenNatural.has(key))continue;
  seenNatural.add(key);
  naturalPhrases.push(spaced);
  if(naturalPhrases.length>=3)break;
 }
 if(naturalPhrases.length>=2){
  const seasonWord=isWinterFact?'겨울철 외출이나 출근길에':isSummerFact?'여름철 일상이나 외출할 때':'평소 외출이나 일상에서';
  if(noun==='우산'){
   blocks.push(`Q. 어떤 용도나 스타일에 활용하기 좋나요?\nA. ${naturalPhrases.join(', ')} 등을 찾으시는 분들께 잘 어울리며, 비 오는 날 외출이나 출퇴근길에 가볍게 휴대하기 좋습니다.`);
  }else if(noun==='가방'){
   blocks.push(`Q. 어떤 용도나 스타일에 활용하기 좋나요?\nA. ${naturalPhrases.join(', ')} 등을 찾으시는 분들께 잘 어울리며, 평소 외출이나 일상에서 편하게 들고 다니기 좋습니다.`);
  }else if(isAccessoryNoun(noun)){
   blocks.push(`Q. 어떤 용도나 스타일에 활용하기 좋나요?\nA. ${naturalPhrases.join(', ')} 등을 찾으시는 분들께 잘 어울리며, ${seasonWord} 부담 없이 착용하기 좋습니다.`);
  }else{
   const wearAction=noun==='아우터'?'가볍게 걸쳐 입기 좋습니다.':'편하게 코디해 입기 좋습니다.';
   blocks.push(`Q. 어떤 스타일로 입기 좋나요?\nA. ${naturalPhrases.join(', ')} 등을 찾으시는 분들께 잘 어울리며, ${seasonWord} ${wearAction}`);
  }
 }

 if(washing){
  const washBrief=formatWashingLinesForMobile(washing).join(' ');
  if(washBrief){
   const washQuestion=(noun==='우산'||noun==='벨트')
    ?'Q. 세탁 및 관리는 어떻게 하나요?'
    :'Q. 세탁 및 관리는 어떻게 하나요?';
   blocks.push(`${washQuestion}\nA. 공식 취급 기준은 ${washBrief}이며, 제품 안쪽 케어라벨 안내에 따라 관리하시면 오래 깔끔하게 사용하실 수 있습니다.`);
  }
 }

 blocks.push('Q. 오늘 주문하면 언제 발송되나요?\nA. 주말·공휴일에 쉬는 일반 매장과 달리, 롯데백화점 동탄점 지오다노는 평일·토·일·공휴일(주 7일) 모두 오전 11시 30분 전까지 결제하시면 매장에서 당일 직출고됩니다.\n(백화점 정기휴무일 제외 · 매장 재고 소진 시 2~3일 소요)');

 const unusedLabel=isAccessoryNoun(noun)?'미사용·택 미제거':'미착용·택 미제거';
 blocks.push(`Q. 교환·반품이나 매장 방문·상담은 어떻게 하나요?\nA. 수령 후 7일 이내 ${unusedLabel} 상태에서 교환·반품 가능합니다. (왕복 6,000원, 환불금 차감 권장)\n오프라인 매장: 경기도 화성시 동탄역로 160 롯데백화점 동탄점 지하 1층 지오다노 · 031-8036-3539 (평일 10:30~20:00 · 주말 10:30~20:30)`);

 return sanitizeCustomSeoBottomText(blocks.join('\n\n'));
}

export function sanitizeCustomSeoTopText(raw){
 const lines=String(raw??'')
  .replace(/\r\n?/g,'\n')
  .split('\n')
  .map(line=>cleanInline(line))
  .filter(Boolean);
 if(!lines.length)return '';
 if(lines.length<=4)return lines.join('\n');
 return [...lines.slice(0,3),lines.slice(3).join(' ')].join('\n');
}

export function sanitizeCustomSeoBottomText(raw){
 const rawLines=String(raw??'').replace(/\r\n?/g,'\n').split('\n');
 const cleaned=[];
 let prevBlank=false;
 for(const line of rawLines){
  const text=cleanInline(line);
  if(!text){
   if(cleaned.length&&!prevBlank){
    cleaned.push('');
    prevBlank=true;
   }
   continue;
  }
  cleaned.push(text);
  prevBlank=false;
 }
 while(cleaned.length&&cleaned.at(-1)==='')cleaned.pop();
 if(!cleaned.length)return '';
 return cleaned.slice(0,80).join('\n').slice(0,2400).trim();
}

const STYLE_LINE_RE=/^(.+?)\s*(?:찾으실 때|스타일로(?:\s+활용하기 좋은(?:\s+정품)?)?|등 다양하게 매치하기 좋은)\s+.+입니다\.?$/;

function mergeStyleLineKeywords(product,rawKeywords,{currentStyleLine='',mode='append',maxKeywords=6}={}){
 const pasted=parsePastedKeywords(rawKeywords);
 if(!pasted.length)return {line:cleanInline(currentStyleLine),added:[]};

 const existingFragments=[];
 const curClean=cleanInline(currentStyleLine);
 if(mode==='append'&&curClean){
  const match=curClean.match(STYLE_LINE_RE);
  if(match){
   for(const frag of parsePastedKeywords(match[1]))existingFragments.push(frag);
  }
 }

 const noun=inferCategoryNoun(product||{});
 const usedRoots=new Set([noun,'여성용','남성용','여자','여성','남자','남성']);
 const fragments=[];
 const seenFrag=new Set();

 const pushFragment=(raw,allowOriginalFallback=true)=>{
  let frag=cleanInline(raw);
  if(!frag)return false;
  let changed=true;
  while(changed){
   changed=false;
   for(const root of DEDUP_STRIP_ROOTS){
    if(!usedRoots.has(root))continue;
    if(frag.startsWith(root)&&frag.length-root.length>=2){
     const next=frag.slice(root.length).trim();
     if(!/^(?:면반|쿨반|반|긴|상의|하의|의류)$/.test(next)){
      frag=next;
      changed=true;
     }
    }else if(frag.endsWith(root)&&frag.length-root.length>=2){
     const next=frag.slice(0,frag.length-root.length).trim();
     // 끝 품목어('바지'·'티셔츠' 등)를 잘랐을 때 '일자면', '가을면', '면반'처럼 비자연 조각이 되면 절단하지 않음
     if(!/(?:^|[^양단특표안])면$|면반$|쿨반$|^(?:반|긴|상의|하의|의류|캐주얼|데일리)$/.test(next)){
      frag=next;
      changed=true;
     }
    }
   }
  }
  frag=frag.trim();
  if((!frag||frag.length<2)&&allowOriginalFallback)frag=cleanInline(raw);
  if(!frag||frag.length<2)return false;
  const low=normalizeSeoTextForCompare(frag).toLowerCase();
  if(seenFrag.has(low))return false;
  if(fragments.some(f=>{
   const fl=normalizeSeoTextForCompare(f).toLowerCase();
   return fl.includes(low)||low.includes(fl);
  }))return false;
  seenFrag.add(low);
  fragments.push(frag);
  for(const root of DEDUP_STRIP_ROOTS){
   if(frag.includes(root))usedRoots.add(root);
  }
  return true;
 };

 for(const ex of existingFragments){
  if(fragments.length>=maxKeywords)break;
  pushFragment(ex,true);
 }
 const added=[];
 for(const kw of pasted){
  if(fragments.length>=maxKeywords)break;
  if(pushFragment(kw,true))added.push(kw);
 }

 if(!fragments.length){
  return {line:curClean,added:[]};
 }
 const naturalFragments=fragments.map(f=>formatNaturalKoreanKeyword(f));
 const bodyJoined=naturalFragments.join(', ');
 const endingNoun=bodyJoined.includes(noun)?'아이템':noun;
 const hasGarmentWord=/패딩|점퍼|자켓|재킷|조끼|베스트|코트|바지|팬츠|니트|스웨터|가디건|후드|맨투맨|티셔츠|셔츠|원피스|스커트|벨트|우산|머플러|모자|장갑|양말|가방/.test(bodyJoined);
 const wearVerb=wearVerbForNoun(noun);
 return {
  line:hasGarmentWord
   ?`${bodyJoined} 찾으실 때 ${wearVerb} ${endingNoun}입니다.`
   :`${bodyJoined} 스타일로 ${wearVerb} ${endingNoun}입니다.`,
  added,
 };
}

export function parsePastedKeywords(raw){
 const list=Array.isArray(raw)?raw:[raw];
 const tokens=[];
 const seen=new Set();
 for(const entry of list){
  const text=String(entry??'').replace(/\r\n?/g,'\n').trim();
  if(!text)continue;
  const hasExplicitSep=/[,\n;·/|]/.test(text);
  const parts=hasExplicitSep?text.split(/[,\n;·/|]+/):text.split(/\s+/);
  for(const part of parts){
   const cleaned=cleanInline(part.replace(/^#+/,'').replace(/^['"`]+|['"`]+$/g,''));
   if(!cleaned||cleaned.length<2)continue;
   const key=normalizeSeoTextForCompare(cleaned).toLowerCase();
   if(!key||seen.has(key))continue;
   seen.add(key);
   tokens.push(cleaned);
  }
 }
 return tokens;
}

export function applyKeywordsToSeoTopText(currentTopText,product,rawKeywords){
 const keywords=parsePastedKeywords(rawKeywords);
 const baseText=sanitizeCustomSeoTopText(currentTopText)||buildSmartstoreSeoTopText(product);
 if(!keywords.length)return {text:baseText,added:[]};
 const lines=baseText?baseText.split('\n'):[];
 if(!lines.length){
  const style=cleanInline(product?.style);
  const joined=keywords.join(' ');
  const firstLine=style?`${joined} (${style})`:joined;
  return {text:firstLine,added:keywords};
 }

 // 배치 ② 상단 2줄 중 2번째 줄이 스타일 문장이면 해당 문장에 자연 병합, 아니면 1줄 (품번) 앞에 보강
 if(lines.length>=2&&STYLE_LINE_RE.test(lines[1])){
  const merged=mergeStyleLineKeywords(product,keywords,{currentStyleLine:lines[1],mode:'append',maxKeywords:6});
  if(merged.added.length){
   lines[1]=merged.line;
  }
  return {text:sanitizeCustomSeoTopText(lines.join('\n')),added:merged.added};
 }

 let firstLine=lines[0];
 const styleMatch=firstLine.match(/\s*(\(\d{6}\))$/);
 const styleSuffix=styleMatch?styleMatch[1]:'';
 let head=styleSuffix?firstLine.slice(0,styleMatch.index).trim():firstLine.trim();
 const headNorm=normalizeSeoTextForCompare(head).toLowerCase();
 const added=[];
 const usedNorm=new Set();
 for(const kw of keywords){
  const kwNorm=normalizeSeoTextForCompare(kw).toLowerCase();
  if(!kwNorm||usedNorm.has(kwNorm))continue;
  if(headNorm.includes(kwNorm))continue;
  if(added.some(prev=>{
   const pl=normalizeSeoTextForCompare(prev).toLowerCase();
   return pl.includes(kwNorm)||kwNorm.includes(pl);
  }))continue;
  usedNorm.add(kwNorm);
  added.push(kw);
 }
 if(added.length){
  head=[head,...added].filter(Boolean).join(' ').trim();
  lines[0]=styleSuffix?`${head} ${styleSuffix}`:head;
 }
 return {text:sanitizeCustomSeoTopText(lines.join('\n')),added};
}

export function buildSmartstoreSeoBottomTextFromKeywords(product,rawKeywords,{currentBottomText='',mode='replace',maxKeywords=6}={}){
 const curClean=sanitizeCustomSeoBottomText(currentBottomText);
 const pasted=parsePastedKeywords(rawKeywords);
 if(!pasted.length)return {bottomText:curClean,added:[]};

 // 기존 여러 줄(배치 ② 2·3·4번) 구조가 있으면 본문을 보존하고 스타일 문장 줄만 갱신/추가
 const curLines=curClean?curClean.split('\n'):[];
 const styleIdx=curLines.findIndex(line=>STYLE_LINE_RE.test(line));
 const isStructured=curLines.some(line=>/^(\[.+\]|■\s)/.test(line))||curLines.length>1;

 if(!isStructured){
  const res=mergeStyleLineKeywords(product,pasted,{
   currentStyleLine:styleIdx>=0?curLines[styleIdx]:curClean,
   mode,
   maxKeywords,
  });
  return {bottomText:res.line||curClean,added:res.added};
 }

 const res=mergeStyleLineKeywords(product,pasted,{
  currentStyleLine:styleIdx>=0?curLines[styleIdx]:'',
  mode:styleIdx>=0?mode:'replace',
  maxKeywords,
 });
 if(!res.line)return {bottomText:curClean,added:[]};
 const nextLines=[...curLines];
 if(styleIdx>=0){
  nextLines[styleIdx]=res.line;
 }else{
  nextLines.unshift(res.line,'');
 }
 return {
  bottomText:sanitizeCustomSeoBottomText(nextLines.join('\n')),
  added:res.added,
 };
}

export function isLegacyAutoSeoBottomFormat(text){
 const s=String(text||'');
 if(!s)return false;
 return /^■\s*(?:상품 핵심 포인트|공식 스펙 및 관리 안내|자주 묻는 질문)/m.test(s);
}

export function resolveSmartstoreSeoText(product,autoResult={}){
 const autoText=sanitizeCustomSeoTopText(autoResult.text??buildSmartstoreSeoTopText(product));
 const autoBottomText=sanitizeCustomSeoBottomText(autoResult.bottomText||'');
 const rawCustomTop=product?.userEditedFields?.seoTopText??product?.seoTopText??'';
 const rawCustomBottom=product?.userEditedFields?.seoBottomText??product?.seoBottomText??'';
 const customTop=sanitizeCustomSeoTopText(rawCustomTop);
 const parsedCustomBottom=sanitizeCustomSeoBottomText(rawCustomBottom);
 // 예전 보고서 기호(■ ...) 시절 자동 저장되어 있던 구버전 하단 문구는 초기화 버튼을 누르지 않아도 최신 2단 통합본으로 자동 업그레이드
 const customBottom=(parsedCustomBottom&&autoBottomText&&isLegacyAutoSeoBottomFormat(parsedCustomBottom))?'':parsedCustomBottom;
 return {
  text:customTop||autoText,
  bottomText:customBottom||autoBottomText,
  autoText,
  autoBottomText,
  isCustomTop:Boolean(customTop),
  isCustomBottom:Boolean(customBottom),
 };
}

function escapePreviewHtml(v){
 return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

const SEO_RICH_FACT_HIGHLIGHT_RE=/(100%\s*정품|롯데백화점\s*동탄점(?:\s+지하\s*1층\s*지오다노|\s+지오다노\s+공식\s+매장)?|오전\s*11시\s*30분|주\s*7일|당일(?:\s+매장에서)?\s+출고|왕복\s*6,000원|수령\s+후\s+7일\s+이내|여유\s*·\s*오버핏|정사이즈|슬림하게\s*나옴|(?:남매니저|남직원|여직원\s*\d+)\([^)]+\)\s*[A-Za-z0-9가-힣]+\s*착용)/g;

function highlightSeoRichFacts(escapedLine){
 return String(escapedLine||'').replace(SEO_RICH_FACT_HIGHLIGHT_RE,m=>`<strong style="color:#b91c1c;font-weight:700;">${m}</strong>`);
}

/**
 * 스마트스토어 최하단 SEO 텍스트를 백화점 에디토리얼 고대비 톤
 * (섹션 제목 딥 버건디 #9b1c24 · 핵심 팩트 강조 #b91c1c · 질문/항목 딥 블랙 #111111 · 본문 미디엄 그레이 #555555)
 * 컬러·굵기 강조 인라인 HTML(기본 글자 크기 16px, 미리보기 iframe용 확대 가능)로 변환한다.
 * SmartEditor ONE 붙여넣기, 수동 서식 복사, 웹 미리보기 3곳에서 공통 사용한다.
 */
export function buildSmartstoreSeoRichHtml(text,{fontSize=16}={}){
 const fs=Number.isFinite(fontSize)&&fontSize>=12?Math.round(fontSize):16;
 const clean=String(text||'').replace(/\r\n?/g,'\n').trim();
 if(!clean)return '';
 const blocks=clean.split(/\n{2,}/).map(part=>part.trim()).filter(Boolean);
 const htmlParts=[];
 for(let bIdx=0;bIdx<blocks.length;bIdx++){
  const lines=blocks[bIdx].split('\n').map(l=>l.trim()).filter(Boolean);
  if(!lines.length)continue;
  if(lines.length===1&&/^(?:■ |\[.+\]$)/.test(lines[0])){
   const mt=bIdx===0?'0':`${Math.round(fs*1.4)}px`;
   htmlParts.push(
    `<p style="margin:${mt} 0 ${Math.round(fs*0.55)}px;font-size:${fs}px;line-height:1.62;color:#9b1c24;font-weight:800;letter-spacing:-0.2px;">`
    +`<span style="color:#9b1c24;font-size:${fs}px;"><strong>${escapePreviewHtml(lines[0])}</strong></span>`
    +`</p>`
   );
   continue;
  }
  const rendered=lines.map((line,idx)=>{
   const br=idx<lines.length-1?'<br>':'';
   if(/^Q\.\s*/.test(line)){
    return `<span style="color:#111111;font-size:${fs}px;"><strong>${escapePreviewHtml(line)}</strong></span>${br}`;
   }
   if(/^A\.\s*/.test(line)){
    const rest=escapePreviewHtml(line.replace(/^A\.\s*/,''));
    return `<span style="color:#9b1c24;font-size:${fs}px;"><strong>A.</strong></span> <span style="color:#555555;font-size:${fs}px;">${highlightSeoRichFacts(rest)}</span>${br}`;
   }
   if(/^(?:•|-)\s*/.test(line)){
    const colonMatch=line.match(/^((?:•|-)\s*[^:]{1,42}:)\s*(.+)$/);
    if(colonMatch){
     return `<span style="color:#111111;font-size:${fs}px;"><strong>${escapePreviewHtml(colonMatch[1])}</strong></span> <span style="color:#555555;font-size:${fs}px;">${highlightSeoRichFacts(escapePreviewHtml(colonMatch[2]))}</span>${br}`;
    }
    return `<span style="color:#111111;font-size:${fs}px;"><strong>${escapePreviewHtml(line)}</strong></span>${br}`;
   }
   if(idx===0&&lines.length>1&&/^(?:소재|색상|사이즈|제조 정보|세탁·관리)/.test(line)){
    return `<span style="color:#111111;font-size:${fs}px;"><strong>${escapePreviewHtml(line)}</strong></span>${br}`;
   }
   return `<span style="color:#555555;font-size:${fs}px;">${highlightSeoRichFacts(escapePreviewHtml(line))}</span>${br}`;
  }).join('');
  htmlParts.push(`<p style="margin:0 0 ${Math.round(fs*0.78)}px;font-size:${fs}px;line-height:1.72;color:#555555;word-break:keep-all;">${rendered}</p>`);
 }
 return htmlParts.join('');
}

function renderPreviewSeoBlock(position,badge,text){
 const clean=String(text||'').trim();
 if(!clean)return '';
 // 860px 미리보기 iframe은 화면에서 약 55% 축소 표시되므로, 실제 모바일 16px 체감 크기에 맞춰 24px로 선명하게 렌더
 const inner=buildSmartstoreSeoRichHtml(clean,{fontSize:24});
 const topBorder=position==='top'?'border-bottom:1px solid #e6e2d9;':position==='middle'?'border-top:1px solid #e6e2d9;border-bottom:1px solid #e6e2d9;':'border-top:2px solid #171717;';
 return `<aside data-preview-seo-block="${position}" style="max-width:860px;margin:0 auto;padding:34px 5%;background:#ffffff;${topBorder}font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;text-align:left;box-sizing:border-box;">`
  +`<div style="display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:#fef2f2;border:1px solid #fecaca;color:#9b1c24;font-size:18px;font-weight:700;margin-bottom:20px;">${escapePreviewHtml(badge)}</div>`
  +`<div style="padding-left:18px;border-left:4px solid #9b1c24;">${inner}</div>`
  +`</aside>`;
}

/**
 * 로컬 미리보기 HTML 전용: 실제 SmartEditor ONE 업로드 시 자동 삽입되는
 * 최상단 · 최하단(필요 시 중단) HTML 실제 텍스트를 동일 위치에 미리보기로 표시한다.
 * (실제 업로드 PNG 생성 경로에는 사용하지 않는다.)
 */
export function injectSmartstorePreviewSeoBlocks(html,{topText='',middleText='',bottomText=''}={}){
 let out=String(html||'');
 const topBlock=renderPreviewSeoBlock('top','HTML 실제 텍스트 · 최상단 자동 입력 (SEO · GEO)',topText);
 const middleBlock=renderPreviewSeoBlock('middle','HTML 실제 텍스트 · 중단 자동 입력 (공식 상세 직전)',middleText);
 const bottomBlock=renderPreviewSeoBlock('bottom','HTML 실제 텍스트 · 최하단 통합 입력 (핵심 포인트 · 스펙 · AEO Q&A)',bottomText);
 if(topBlock){
  if(/<div data-smartstore-template="/.test(out))out=out.replace(/<div data-smartstore-template="/,m=>topBlock+m);
  else if(/<body[^>]*>/.test(out))out=out.replace(/<body[^>]*>/,m=>m+topBlock);
 }
 if(middleBlock&&/<section data-official-detail\b/.test(out)){
  out=out.replace(/<section data-official-detail\b/,m=>middleBlock+m);
 }
 if(bottomBlock){
  if(/<\/body>/i.test(out))out=out.replace(/<\/body>/i,m=>bottomBlock+m);
  else out+=bottomBlock;
 }
 return out;
}
