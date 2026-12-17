import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';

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
 // Feature bullets are body copy, not product titles: keep natural Korean intact while removing URLs/brushed.
 return cleanInline(value)
  .replace(/코튼/g,'면')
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
 const factPool=`${title} ${raw} ${material} ${pointsText}`;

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
 const isWinterFact=hasAny(factPool,/기모|패딩|다운|플리스|후리스|코듀로이|골덴|캐시미어|메리노울|울\s*\d|모\s*\d/);
 const isSummerFact=!isWinterFact&&hasAny(factPool,/반팔|민소매|나시|반바지|버뮤다|린넨|냉감|쿨/);
 if(isWinterFact&&!title.includes('겨울'))pushToken('겨울');
 else if(isSummerFact&&!title.includes('여름'))pushToken('여름');

 // 3. 핵심 기능·소재·가공 1:1 검증 유의어 교차 보완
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
  [/후드/,()=>title.includes('후드')?'':'후드'],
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
  [/반팔/,()=>[title.includes('반팔티')?'반팔 티셔츠':'반팔티']],
  [/긴팔/,()=>[title.includes('긴팔티')?'긴팔 티셔츠':'긴팔티']],
  [/셔츠/,()=>['셔츠']],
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

 // Fallback: 품목 매칭이 없을 때 기존 상품명 핵심어를 정제해 사용
 if(!matchedItem&&title){
  const fallback=cleanFeatureTitle(title.replace(/\b\d{6}\b/g,'').replace(/지오다노/g,''));
  if(fallback)pushToken(fallback);
 }

 const body=tokens.join(' ').trim();
 return style?`${body} (${style})`:body;
}

export function buildSmartstoreSeoTopText(product){
 if(!product||typeof product!=='object')return '';
 const style=cleanInline(product.style);
 const title=cleanInline(product.smartstoreName||product.name||product.rawName);
 if(!title&&!style)return '';

 const lines=[];

 // 1줄: 상품명과 유의어 교차 보완된 핵심 SEO 제목 (매장명 제외, 품번 포함)
 lines.push(buildComplementaryDetailTitle(product));

 // 2줄: 공식 검증 소구점 핵심 특징 (최대 4개, 중복/금지어 제거)
 const rawPoints=Array.isArray(product.smartstoreDetail?.sellingPoints)
  ?product.smartstoreDetail.sellingPoints
  :(Array.isArray(product.sellingPoints)?product.sellingPoints:[]);
 const seenFeatures=new Set();
 const features=[];
 for(const pt of rawPoints){
  const t=cleanFeatureTitle(pt?.title);
  if(!t||t.length<2)continue;
  const key=t.toLowerCase();
  if(seenFeatures.has(key))continue;
  seenFeatures.add(key);
  features.push(t);
  if(features.length>=4)break;
 }
 if(features.length){
  lines.push(`특징: ${features.join(', ')}`);
 }

 // 3줄: 공식 정보고시 소재
 const material=cleanInline(product.material);
 if(material){
  const trimmed=material.length>90?material.slice(0,89).trimEnd()+'…':material;
  lines.push(`소재: ${trimmed}`);
 }

 // 4줄: 공식 색상·사이즈 옵션 요약
 const colors=(Array.isArray(product.colors)?product.colors:[])
  .map(cleanColorLabel)
  .filter(Boolean);
 const uniqueColors=[...new Set(colors)];
 const sizes=(Array.isArray(product.sizes)?product.sizes:[])
  .map(s=>cleanInline(s))
  .filter(Boolean);
 const uniqueSizes=[...new Set(sizes)];

 const optionBits=[];
 if(uniqueColors.length){
  const colorText=uniqueColors.length>10
   ?`${uniqueColors.slice(0,10).join(', ')} 외 ${uniqueColors.length-10}색`
   :uniqueColors.join(', ');
  optionBits.push(`색상 ${colorText}`);
 }
 if(uniqueSizes.length){
  optionBits.push(`사이즈 ${uniqueSizes.join(', ')}`);
 }
 if(optionBits.length){
  lines.push(`옵션: ${optionBits.join(' / ')}, 롯데백화점 동탄점 정품 출고`);
 }else{
  lines.push('안내: 롯데백화점 동탄점 정품 출고');
 }

 return lines.slice(0,4).join('\n');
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
 return product;
}

function inferCategoryNoun(product){
 const pool=cleanInline(`${product?.smartstoreName||''} ${product?.name||''} ${product?.rawName||''}`);
 if(/패딩|다운|코트|자켓|점퍼|바람막이|베스트|조끼|플리스|후리스|아우터/.test(pool))return '아우터';
 if(/트레이닝|스웻팬츠|조거|슬랙스|청바지|데님|반바지|쇼츠|바지|팬츠|레깅스/.test(pool))return '팬츠';
 if(/니트|스웨터|가디건/.test(pool))return '니트';
 if(/맨투맨|후드|스웻셔츠|티셔츠|반팔|긴팔|카라티|셔츠/.test(pool))return '상의';
 if(/원피스/.test(pool))return '원피스';
 if(/스커트|치마/.test(pool))return '스커트';
 return '아이템';
}

export function filterSeasonalKeywords(product,keywords){
 const list=Array.isArray(keywords)?keywords:[];
 const factPool=cleanInline(`${product?.smartstoreName||''} ${product?.name||''} ${product?.rawName||''} ${product?.material||''}`);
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

const DEDUP_STRIP_ROOTS=['여성용','남성용','여자','여성','남자','남성','트레이닝','패딩','점퍼','자켓','조끼','베스트','코트','팬츠','바지','스웨터','니트','맨투맨','후드','티셔츠','셔츠','스커트','치마','원피스','기모','경량','겨울','여름'];

export function buildSmartstoreSeoBottomText(product,keywords,{maxKeywords=4}={}){
 if(!product||typeof product!=='object')return '';
 const picked=pickDistinctTopKeywords(product,keywords,{maxCount:Math.max(maxKeywords,6)});
 if(picked.length<2)return '';

 const noun=inferCategoryNoun(product);
 const usedRoots=new Set([noun]);
 // Avoid repeating gender words already present in top line / product title.
 for(const g of ['여성용','남성용','여자','여성','남자','남성'])usedRoots.add(g);

 const fragments=[];
 const seenFrag=new Set();

 for(const item of picked){
  if(fragments.length>=maxKeywords)break;
  let frag=cleanInline(item.name);
  if(!frag)continue;

  // Strip already-used roots from front/back only when a clean >=2-char fragment remains.
  let changed=true;
  while(changed){
   changed=false;
   for(const root of DEDUP_STRIP_ROOTS){
    if(!usedRoots.has(root))continue;
    if(frag.startsWith(root)&&frag.length-root.length>=2){
     frag=frag.slice(root.length).trim();
     changed=true;
    }else if(frag.endsWith(root)&&frag.length-root.length>=2){
     frag=frag.slice(0,frag.length-root.length).trim();
     changed=true;
    }
   }
  }

  frag=frag.trim();
  if(!frag||frag.length<2)continue;
  const low=normalizeSeoTextForCompare(frag).toLowerCase();
  if(seenFrag.has(low))continue;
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

 if(fragments.length<2)return '';
 const bodyJoined=fragments.join(', ');
 const endingNoun=bodyJoined.includes(noun)?'아이템':noun;
 return `${bodyJoined} 스타일로 활용하기 좋은 정품 ${endingNoun}입니다.`;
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
 return cleanInline(String(raw??'').replace(/\r?\n/g,' '));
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
 const pasted=parsePastedKeywords(rawKeywords);
 if(!pasted.length)return {bottomText:sanitizeCustomSeoBottomText(currentBottomText),added:[]};

 const existingFragments=[];
 const curClean=sanitizeCustomSeoBottomText(currentBottomText);
 if(mode==='append'&&curClean){
  const match=curClean.match(/^(.+?)\s*스타일로 활용하기 좋은 정품\s+.+입니다\.?$/);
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
     frag=frag.slice(root.length).trim();
     changed=true;
    }else if(frag.endsWith(root)&&frag.length-root.length>=2){
     frag=frag.slice(0,frag.length-root.length).trim();
     changed=true;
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
  return {bottomText:curClean,added:[]};
 }
 const bodyJoined=fragments.join(', ');
 const endingNoun=bodyJoined.includes(noun)?'아이템':noun;
 return {
  bottomText:`${bodyJoined} 스타일로 활용하기 좋은 정품 ${endingNoun}입니다.`,
  added,
 };
}

export function resolveSmartstoreSeoText(product,autoResult={}){
 const autoText=sanitizeCustomSeoTopText(autoResult.text??buildSmartstoreSeoTopText(product));
 const autoBottomText=sanitizeCustomSeoBottomText(autoResult.bottomText||'');
 const rawCustomTop=product?.userEditedFields?.seoTopText??product?.seoTopText??'';
 const rawCustomBottom=product?.userEditedFields?.seoBottomText??product?.seoBottomText??'';
 const customTop=sanitizeCustomSeoTopText(rawCustomTop);
 const customBottom=sanitizeCustomSeoBottomText(rawCustomBottom);
 return {
  text:customTop||autoText,
  bottomText:customBottom||autoBottomText,
  autoText,
  autoBottomText,
  isCustomTop:Boolean(customTop),
  isCustomBottom:Boolean(customBottom),
 };
}
