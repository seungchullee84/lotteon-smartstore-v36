import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';

const URL_RE=/https?:\/\/\S+|(?:www\.)?(?:youtube\.com|youtu\.be)\S*/gi;
const BRUSHED_RE=/브러쉬드|브러시드|brushed/gi;
const FORBIDDEN_ADJECTIVE_RE=/(?:^|\s)(?:두꺼운|얇은|도톰한|가벼운|따뜻한|편한|편안한|시원한|부드러운|포근한|예쁜|이쁜|멋진|좋은|데일리|간절기|커플|캐주얼|오피스룩)(?=\s|$|[.,·/()])/g;
const SNAPSHOT_RE=/^(\d{5,8})-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)$/;

function cleanInline(value){
 return String(value||'')
  .replace(URL_RE,'')
  .replace(BRUSHED_RE,'기모')
  .replace(/[\r\n\t]+/g,' ')
  .replace(/\s+/g,' ')
  .trim();
}

function cleanFeatureTitle(value){
 const base=cleanInline(value)
  .replace(/코튼/g,'면')
  .replace(FORBIDDEN_ADJECTIVE_RE,' ')
  .replace(/\s+/g,' ')
  .trim();
 return base;
}

function cleanColorLabel(color){
 const raw=cleanInline(color);
 // Remove leading 2-digit option code (e.g. "01블랙" -> "블랙") for cleaner search/readability.
 return raw.replace(/^\d{2}\s*/,'').trim()||raw;
}

export function normalizeSeoTextForCompare(text){
 return String(text||'').replace(/[\s\u200b\ufeff]+/g,'');
}

export function buildSmartstoreSeoTopText(product){
 if(!product||typeof product!=='object')return '';
 const style=cleanInline(product.style);
 const title=cleanInline(product.smartstoreName||product.name||product.rawName);
 if(!title&&!style)return '';

 const lines=[];

 // 1줄: 상품명 (+ 품번 누락 시 보강) + 공식 매장 정품 안내
 const hasStyle=style&&title.includes(style);
 const titlePart=title?(hasStyle?title:(style?`${title} (${style})`:title)):`지오다노 ${style}`;
 const storeLabel=titlePart.includes('지오다노')?'동탄롯데백화점 공식 매장 정품':'동탄롯데백화점 지오다노 공식 매장 정품';
 lines.push(`${titlePart} · ${storeLabel}`);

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
  lines.push(`특징: ${features.join(' · ')}`);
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
  lines.push(`옵션: ${optionBits.join(' / ')}`);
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

 // Enrich with verified selling points saved under smartstore-details/<style> if missing.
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
