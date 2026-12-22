import {readFile,writeFile,mkdir,rename,rm} from 'node:fs/promises';
import path from 'node:path';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=value=>String(value??'').replace(/\s+/g,' ').trim();

export const SIZE_GUIDE_FITS=Object.freeze([
 {key:'slim',label:'슬림하게 나옴',short:'슬림핏'},
 {key:'regular',label:'정사이즈',short:'정사이즈'},
 {key:'loose',label:'여유 · 오버핏',short:'여유·오버핏'},
]);

export const SIZE_GUIDE_TIP_PRESETS=Object.freeze([
 {id:'regular-top',label:'정사이즈 추천',text:'정사이즈로 나와 평소 입으시는 호수를 추천드립니다. 여유 있는 실루엣을 원하시면 한 치수 업해 주세요.'},
 {id:'regular-outer',label:'아우터 겹쳐입기',text:'정사이즈로 나와 평소 호수를 추천드립니다. 두꺼운 니트·후드와 겹쳐 입으실 분은 한 치수 업해 주세요.'},
 {id:'loose-fit',label:'여유·오버핏',text:'여유 있게 나온 핏으로 평소 호수 선택 시 자연스럽게 떨어집니다. 단정하게 입으시려면 한 치수 다운도 고려해 보세요.'},
 {id:'slim-fit',label:'슬림핏 한치수 업',text:'몸에 깔끔하게 맞는 슬림 핏입니다. 여유 있게 입거나 이너를 겹쳐 입으실 분은 한 치수 업을 추천드립니다.'},
 {id:'pants-thigh',label:'하의 허리·허벅지',text:'정사이즈로 나와 평소 입으시는 허리 인치에 맞춰 선택하시면 됩니다. 허벅지가 탄탄하신 분은 한 치수 업을 권장합니다.'},
]);

export const DEFAULT_STAFF_PROFILES=Object.freeze([
 {id:'male-manager',label:'남매니저',gender:'men',height:'',weight:'',usualTop:'',usualBottom:''},
 {id:'female-staff-1',label:'여직원 1',gender:'women',height:'',weight:'',usualTop:'',usualBottom:''},
 {id:'female-staff-2',label:'여직원 2',gender:'women',height:'',weight:'',usualTop:'',usualBottom:''},
]);

export const STAFF_FIT_NOTE_PRESETS=Object.freeze([
 {id:'neat',label:'깔끔 정사이즈',text:'어깨와 품이 정사이즈로 깔끔하게 맞아요.'},
 {id:'relaxed',label:'적당히 여유',text:'품이 적당히 여유롭게 떨어져 편하게 입기 좋아요.'},
 {id:'oversized',label:'넉넉한 오버핏',text:'전체적으로 넉넉한 오버핏으로 여유 있게 맞아요.'},
 {id:'layering',label:'이너 겹쳐입기',text:'안에 니트나 후드를 겹쳐 입기 좋은 여유감이에요.'},
 {id:'size-up',label:'한 치수 업 추천',text:'살짝 슬림한 편이라 여유 있게 입으시려면 한 치수 업 추천해요.'},
]);

const ACCESSORY_RE=/벨트|머플러|목도리|양말|삭스|모자|볼캡|캡모자|비니|장갑|글러브|우산|가방|백팩|에코백|크로스백|토트백|파우치|스카프|넥워머|신발|슬리퍼|슈즈|지갑|키링|잡화|액세서리/i;
const BOTTOM_RE=/의류하의|PANTS|TROUSERS|바지|팬츠|슬랙스|청바지|데님\s*팬츠|반바지|스커트|치마|레깅스|조거|카고/i;
const OUTER_RE=/의류아우터|\bOUTER\b|패딩|점퍼|자켓|재킷|코트|블루종|무스탕|바람막이|윈드브레이커|야상|트렌치|베스트|조끼/i;
const SINGLE_SIZE_RE=/^(?:FREE|F|ONE\s*SIZE|ONESIZE|OS|단일|프리)$/i;

const MEN_TOP_TABLE={
 XS:{usual:'85~90',body:'160~168cm · 50~58kg'},
 S:{usual:'90~95',body:'165~173cm · 58~67kg'},
 M:{usual:'95~100',body:'170~178cm · 66~75kg'},
 L:{usual:'100~105',body:'175~183cm · 74~84kg'},
 XL:{usual:'105~110',body:'178~186cm · 83~93kg'},
 '2XL':{usual:'110~115',body:'180~190cm · 92~104kg'},
 XXL:{usual:'110~115',body:'180~190cm · 92~104kg'},
 '3XL':{usual:'115+',body:'182cm 이상 · 102kg 이상'},
 '90':{usual:'S (90)',body:'165~172cm · 56~64kg'},
 '95':{usual:'M (95)',body:'170~176cm · 64~72kg'},
 '100':{usual:'L (100)',body:'174~181cm · 71~80kg'},
 '105':{usual:'XL (105)',body:'177~185cm · 80~90kg'},
 '110':{usual:'2XL (110)',body:'180~189cm · 90~102kg'},
};

const WOMEN_TOP_TABLE={
 XXS:{usual:'44 이하',body:'150~158cm · 40~45kg'},
 XS:{usual:'44 (85)',body:'152~162cm · 42~49kg'},
 S:{usual:'55 (90)',body:'155~165cm · 47~55kg'},
 M:{usual:'66 (95)',body:'158~168cm · 54~62kg'},
 L:{usual:'77 (100)',body:'160~170cm · 61~70kg'},
 XL:{usual:'88 (105)',body:'162~172cm · 68~78kg'},
 '2XL':{usual:'88~99',body:'164~174cm · 76~86kg'},
 '85':{usual:'XS (44)',body:'152~162cm · 42~49kg'},
 '90':{usual:'S (55)',body:'155~165cm · 47~55kg'},
 '95':{usual:'M (66)',body:'158~168cm · 54~62kg'},
 '100':{usual:'L (77)',body:'160~170cm · 61~70kg'},
 '105':{usual:'XL (88)',body:'162~172cm · 68~78kg'},
};

const UNISEX_TOP_TABLE={
 XS:{usual:'여성 44~55 · 남성 85',body:'155~165cm · 45~56kg'},
 S:{usual:'여성 55~66 · 남성 90~95',body:'160~170cm · 53~65kg'},
 M:{usual:'여성 66~77 · 남성 95~100',body:'168~177cm · 63~74kg'},
 L:{usual:'남성 100~105',body:'174~183cm · 73~84kg'},
 XL:{usual:'남성 105~110',body:'178~186cm · 83~95kg'},
 '2XL':{usual:'남성 110~115',body:'180~190cm · 92~105kg'},
 XXL:{usual:'남성 110~115',body:'180~190cm · 92~105kg'},
};

const MEN_BOTTOM_LETTER={
 XS:{usual:'26~27인치',body:'163~170cm · 52~60kg'},
 S:{usual:'28~29인치',body:'166~174cm · 58~67kg'},
 M:{usual:'30~31인치',body:'170~178cm · 66~75kg'},
 L:{usual:'32~33인치',body:'175~183cm · 74~84kg'},
 XL:{usual:'34~36인치',body:'178~186cm · 83~94kg'},
 '2XL':{usual:'36~38인치',body:'180~190cm · 92~105kg'},
 XXL:{usual:'36~38인치',body:'180~190cm · 92~105kg'},
};

const WOMEN_BOTTOM_LETTER={
 XXS:{usual:'23~24인치',body:'150~158cm · 40~45kg'},
 XS:{usual:'24~25인치 (44)',body:'152~162cm · 42~48kg'},
 S:{usual:'25~26인치 (55)',body:'155~165cm · 47~54kg'},
 M:{usual:'27~28인치 (66)',body:'158~168cm · 53~61kg'},
 L:{usual:'29~30인치 (77)',body:'160~170cm · 60~69kg'},
 XL:{usual:'31~32인치 (88)',body:'162~172cm · 67~77kg'},
};

const UNISEX_BOTTOM_LETTER={
 XS:{usual:'25~26인치',body:'155~165cm · 45~54kg'},
 S:{usual:'27~28인치',body:'162~172cm · 53~64kg'},
 M:{usual:'29~31인치',body:'168~177cm · 63~74kg'},
 L:{usual:'32~33인치',body:'174~183cm · 73~84kg'},
 XL:{usual:'34~36인치',body:'178~186cm · 83~94kg'},
 '2XL':{usual:'36~38인치',body:'180~190cm · 92~105kg'},
};

function detectGender(product){
 const g=clean(product?.gender);
 if(/^(여성|여자|WOMEN|FEMALE)$/i.test(g))return 'women';
 if(/^(남성|남자|MEN|MALE)$/i.test(g))return 'men';
 const text=clean(`${product?.rawName||''} ${product?.name||''} ${(product?.sourceCategory||[]).join(' ')}`);
 if(/여성|여자|WOMEN/i.test(text)&&!/남성|남자|\bMEN\b/i.test(text))return 'women';
 if(/남성|남자|\bMEN\b/i.test(text)&&!/여성|여자|WOMEN/i.test(text))return 'men';
 return 'unisex';
}

function detectGarmentKind(product){
 const pool=clean(`${product?.rawName||''} ${product?.name||''} ${Object.values(product?.category||{}).filter(v=>typeof v==='string').join(' ')} ${(product?.sourceCategory||[]).join(' ')}`);
 if(ACCESSORY_RE.test(pool))return 'accessory';
 if(BOTTOM_RE.test(pool))return 'bottom';
 if(OUTER_RE.test(pool))return 'outer';
 return 'top';
}

function detectFitFeel(product){
 const pool=clean(`${product?.rawName||''} ${product?.name||''} ${product?.officialDescription||''}`);
 if(/오버\s*핏|루즈\s*핏|와이드|세미\s*와이드|릴렉스\s*핏|벌룬|배기|여유로운\s*(?:실루엣|핏)/i.test(pool))return 'loose';
 if(/슬림\s*핏|스키니|타이트\s*핏|슬림\s*테이퍼드/i.test(pool))return 'slim';
 return 'regular';
}

function normalizeSizeKey(raw){
 const s=clean(String(raw||'').normalize('NFKC')).toUpperCase();
 const base=s.replace(/\s*\([^)]*\)\s*/g,' ').trim();
 const inch=base.match(/^(\d{2})(?:\s*(?:인치|INCH|"))?$/i);
 if(inch)return inch[1];
 const letter=base.match(/^(X{0,3}S|M|X{0,3}L|[2-4]XL)$/);
 if(letter)return letter[1];
 const numSize=base.match(/^(85|90|95|100|105|110|115)$/);
 if(numSize)return numSize[1];
 return base;
}

function inchBottomEntry(inchStr,gender){
 const n=Number(inchStr);
 if(!Number.isFinite(n)||n<22||n>44)return null;
 if(gender==='women'){
  const usual=n<=25?`${n}인치 (44~55)`:n<=27?`${n}인치 (55~66)`:n<=29?`${n}인치 (66~77)`:`${n}인치 (77~88)`;
  const kgMin=Math.max(40,Math.round((n-23)*5+43)),kgMax=kgMin+7;
  const cmMin=n<=25?152:n<=27?156:n<=29?159:161;
  return {usual,body:`${cmMin}~${cmMin+10}cm · ${kgMin}~${kgMax}kg`};
 }
 const usual=n<=28?`${n}인치 (S)`:n<=31?`${n}인치 (M)`:n<=33?`${n}인치 (L)`:n<=35?`${n}인치 (XL)`:`${n}인치 (2XL)`;
 const kgMin=Math.max(52,Math.round((n-27)*4.5+56)),kgMax=kgMin+8;
 const cmMin=n<=28?165:n<=31?170:n<=33?174:178;
 return {usual,body:`${cmMin}~${cmMin+9}cm · ${kgMin}~${kgMax}kg`};
}

export function isApparelSizeGuideEligible(product){
 if(!product)return false;
 if(detectGarmentKind(product)==='accessory')return false;
 const sizes=(Array.isArray(product.sizes)?product.sizes:[]).map(clean).filter(Boolean);
 const valid=sizes.filter(s=>!SINGLE_SIZE_RE.test(s));
 return valid.length>=2;
}

function defaultTip(kind,fitFeel){
 if(fitFeel==='loose')return SIZE_GUIDE_TIP_PRESETS[2].text;
 if(fitFeel==='slim')return SIZE_GUIDE_TIP_PRESETS[3].text;
 if(kind==='bottom')return SIZE_GUIDE_TIP_PRESETS[4].text;
 if(kind==='outer')return SIZE_GUIDE_TIP_PRESETS[1].text;
 return SIZE_GUIDE_TIP_PRESETS[0].text;
}

export function defaultSizeGuide(product){
 const kind=detectGarmentKind(product);
 const gender=detectGender(product);
 const fitFeel=detectFitFeel(product);
 const sizes=(Array.isArray(product?.sizes)?product.sizes:[]).map(clean).filter(Boolean);
 const eligible=isApparelSizeGuideEligible(product);
 const rows=[];
 if(eligible){
  const table=kind==='bottom'
   ?(gender==='women'?WOMEN_BOTTOM_LETTER:gender==='men'?MEN_BOTTOM_LETTER:UNISEX_BOTTOM_LETTER)
   :(gender==='women'?WOMEN_TOP_TABLE:gender==='men'?MEN_TOP_TABLE:UNISEX_TOP_TABLE);
  for(const rawSize of sizes){
   if(SINGLE_SIZE_RE.test(rawSize))continue;
   const key=normalizeSizeKey(rawSize);
   let entry=table[key];
   if(!entry&&kind==='bottom'&&/^\d{2}$/.test(key))entry=inchBottomEntry(key,gender);
   if(!entry)entry={usual:rawSize,body:'아래 공식 실측표 참고'};
   rows.push({size:rawSize,usual:entry.usual,body:entry.body});
  }
 }
 return {
  version:1,
  style:String(product?.style||''),
  sourceUrl:String(product?.sourceUrl||''),
  eligible,
  enabled:eligible&&rows.length>=2,
  customized:false,
  gender,
  kind,
  fitFeel,
  usualHeader:kind==='bottom'?'평소 허리':'평소 호수',
  rows,
  staffReviews:[],
  managerTip:defaultTip(kind,fitFeel),
 };
}

function staffProfilesPath(dataRoot){
 return path.join(dataRoot,'store-staff-profiles.json');
}

function sanitizeStaffProfile(raw,index){
 const id=clean(raw?.id||`staff-${index+1}`).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,32)||`staff-${index+1}`;
 const label=clean(raw?.label).slice(0,24);
 if(!label)return null;
 const gender=['men','women','unisex'].includes(raw?.gender)?raw.gender:'unisex';
 const height=clean(raw?.height).replace(/[^0-9.~-]/g,'').slice(0,12);
 const weight=clean(raw?.weight).replace(/[^0-9.~-]/g,'').slice(0,12);
 const usualTop=clean(raw?.usualTop).slice(0,24);
 const usualBottom=clean(raw?.usualBottom).slice(0,24);
 return {id,label,gender,height,weight,usualTop,usualBottom};
}

export async function readStaffProfiles(dataRoot){
 if(!dataRoot)return DEFAULT_STAFF_PROFILES.map(p=>({...p}));
 try{
  const parsed=JSON.parse(await readFile(staffProfilesPath(dataRoot),'utf8'));
  const list=Array.isArray(parsed?.profiles)?parsed.profiles:Array.isArray(parsed)?parsed:[];
  const cleaned=list.map(sanitizeStaffProfile).filter(Boolean);
  if(cleaned.length)return cleaned;
 }catch(e){
  if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;
 }
 return DEFAULT_STAFF_PROFILES.map(p=>({...p}));
}

export async function saveStaffProfiles(dataRoot,profiles){
 if(!dataRoot)throw Error('저장 경로를 확인해 주세요.');
 const list=(Array.isArray(profiles)?profiles:[]).slice(0,12).map(sanitizeStaffProfile).filter(Boolean);
 if(!list.length)throw Error('최소 1명 이상의 스태프 이름을 입력해 주세요.');
 const file=staffProfilesPath(dataRoot);
 await mkdir(path.dirname(file),{recursive:true});
 const tmp=file+'.tmp';
 const payload={version:1,updatedAt:new Date().toISOString(),profiles:list};
 await writeFile(tmp,JSON.stringify(payload,null,2),'utf8');
 await rename(tmp,file);
 return list;
}

function sanitizeStaffReviews(reviews){
 if(!Array.isArray(reviews))return [];
 const out=[];
 for(const item of reviews.slice(0,10)){
  const label=clean(item?.label).slice(0,24);
  if(!label)continue;
  const id=clean(item?.id).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,32);
  const gender=['men','women','unisex'].includes(item?.gender)?item.gender:'unisex';
  const height=clean(item?.height).replace(/[^0-9.~-]/g,'').slice(0,12);
  const weight=clean(item?.weight).replace(/[^0-9.~-]/g,'').slice(0,12);
  const usual=clean(item?.usual).slice(0,28);
  const wornSize=clean(item?.wornSize).slice(0,24);
  const note=clean(item?.note).slice(0,120);
  const enabled=item?.enabled===true;
  out.push({id,label,gender,height,weight,usual,wornSize,note,enabled});
 }
 return out;
}

function validStyle(style){
 const s=String(style||'').trim();
 if(!/^\d{6}$/.test(s))throw Error('6자리 품번을 확인해 주세요.');
 return s;
}

function configPath(dataRoot,style){
 return path.join(dataRoot,'smartstore-details',validStyle(style),'size-guide.json');
}

export async function readSizeGuideConfig(product,dataRoot){
 if(!product?.style||!/^\d{6}$/.test(String(product.style))||!dataRoot)return null;
 try{
  const saved=JSON.parse(await readFile(configPath(dataRoot,product.style),'utf8'));
  if(saved?.version!==1||String(saved.style)!==String(product.style))return null;
  if(product.sourceUrl&&saved.sourceUrl&&saved.sourceUrl!==product.sourceUrl)return null;
  return saved;
 }catch(e){
  if(e.code==='ENOENT'||e instanceof SyntaxError)return null;
  throw e;
 }
}

function sanitizeRows(rows,fallbackRows){
 if(!Array.isArray(rows)||!rows.length)return fallbackRows;
 const out=[];
 for(const row of rows.slice(0,12)){
  const size=clean(row?.size).slice(0,24);
  const usual=clean(row?.usual).slice(0,40);
  const body=clean(row?.body).slice(0,60);
  if(!size)continue;
  out.push({size,usual:usual||size,body:body||'아래 공식 실측표 참고'});
 }
 return out.length?out:fallbackRows;
}

export async function resolveSizeGuide(product,dataRoot){
 const base=defaultSizeGuide(product);
 const saved=await readSizeGuideConfig(product,dataRoot);
 if(!saved)return base;
 const fitFeel=SIZE_GUIDE_FITS.some(f=>f.key===saved.fitFeel)?saved.fitFeel:base.fitFeel;
 return {
  ...base,
  enabled:saved.enabled===true,
  customized:true,
  fitFeel,
  usualHeader:typeof saved.usualHeader==='string'&&clean(saved.usualHeader)?clean(saved.usualHeader).slice(0,24):base.usualHeader,
  mannequinNote:typeof saved.mannequinNote==='string'?clean(saved.mannequinNote).slice(0,80):null,
  rows:sanitizeRows(saved.rows,base.rows),
  staffReviews:sanitizeStaffReviews(saved.staffReviews),
  managerTip:typeof saved.managerTip==='string'?clean(saved.managerTip).slice(0,220):base.managerTip,
  updatedAt:saved.updatedAt||null,
 };
}

export async function saveSizeGuideConfig(product,dataRoot,payload={}){
 const style=validStyle(product?.style);
 const file=configPath(dataRoot,style);
 if(payload.reset===true){
  await rm(file,{force:true});
  return defaultSizeGuide(product);
 }
 const base=defaultSizeGuide(product);
 const fitFeel=SIZE_GUIDE_FITS.some(f=>f.key===payload.fitFeel)?payload.fitFeel:base.fitFeel;
 const rows=sanitizeRows(payload.rows,base.rows);
 const staffReviews=sanitizeStaffReviews(payload.staffReviews);
 const managerTip=typeof payload.managerTip==='string'?clean(payload.managerTip).slice(0,220):base.managerTip;
 const usualHeader=typeof payload.usualHeader==='string'&&clean(payload.usualHeader)?clean(payload.usualHeader).slice(0,24):base.usualHeader;
 const mannequinNote=typeof payload.mannequinNote==='string'?clean(payload.mannequinNote).slice(0,80):null;
 const record={
  version:1,
  style,
  sourceUrl:String(product?.sourceUrl||''),
  enabled:payload.enabled===true,
  fitFeel,
  usualHeader,
  ...(mannequinNote!==null?{mannequinNote}:{}),
  rows,
  staffReviews,
  managerTip,
  updatedAt:new Date().toISOString(),
 };
 await mkdir(path.dirname(file),{recursive:true});
 const tmp=file+'.tmp';
 await writeFile(tmp,JSON.stringify(record,null,2),'utf8');
 await rename(tmp,file);
 return {
  ...base,
  ...record,
  customized:true,
 };
}

function formatStaffSpecs(staff){
 const parts=[];
 if(staff.height)parts.push(`${staff.height}cm`);
 if(staff.weight)parts.push(`${staff.weight}kg`);
 if(staff.usual)parts.push(`평소 ${staff.usual}`);
 return parts.join(' · ');
}

export function sizeGuideSection(product,{mannequinNote=''}={}){
 const guide=product?.smartstoreDetail?.sizeGuide||defaultSizeGuide(product);
 if(!guide||guide.enabled!==true)return '';
 const hasRows=Array.isArray(guide.rows)&&guide.rows.length>0;
 const activeStaff=(Array.isArray(guide.staffReviews)?guide.staffReviews:[]).filter(s=>s.enabled===true&&clean(s.wornSize));
 if(!hasRows&&!activeStaff.length)return '';
 const usualHeader=guide.usualHeader||(guide.kind==='bottom'?'평소 허리':'평소 호수');
 const resolvedMannequin=typeof guide.mannequinNote==='string'?guide.mannequinNote:mannequinNote;
 const fitBar=SIZE_GUIDE_FITS.map(item=>{
  const active=item.key===guide.fitFeel;
  return `<div data-fit-step="${esc(item.key)}"${active?' data-fit-active="true"':''} style="text-align:center;padding:16px 10px;font-size:24px;font-weight:${active?'800':'600'};line-height:1.25;letter-spacing:-0.4px;background:${active?'#171717':'#f6f4ef'};color:${active?'#ffffff':'#666'};border:1px solid ${active?'#171717':'#dfd9ce'};">${esc(item.label)}</div>`;
 }).join('');
 const mannequinRow=resolvedMannequin
  ?`<div data-size-guide-mannequin style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:20px 24px;background:#faf9f6;border:1px solid #e2ddd3;margin:0 0 28px;"><span style="font-size:22px;font-weight:700;color:#7a5c3c;">매장 마네킹 착용 기준</span><strong style="font-size:26px;font-weight:800;color:#141414;">${esc(resolvedMannequin)}</strong></div>`
  :'';
 const rowsHtml=hasRows
  ?`<table style="width:100%;border-collapse:collapse;border-top:1.5px solid #171717;border-bottom:1.5px solid #171717;">`
   +`<thead><tr style="background:#f6f4ef;border-bottom:1px solid #d8d2c6;"><th scope="col" style="padding:16px 14px;text-align:left;font-size:22px;font-weight:700;color:#555;">사이즈</th><th scope="col" style="padding:16px 14px;text-align:left;font-size:22px;font-weight:700;color:#555;">${esc(usualHeader)}</th><th scope="col" style="padding:16px 14px;text-align:left;font-size:22px;font-weight:700;color:#555;">추천 체형 참고</th></tr></thead>`
   +`<tbody>${guide.rows.map((row,i)=>`<tr style="${i?'border-top:1px solid #e6e2d9;':''}"><th scope="row" style="padding:20px 14px;text-align:left;font-size:30px;font-weight:800;color:#141414;white-space:nowrap;width:120px;">${esc(row.size)}</th><td style="padding:20px 14px;font-size:26px;font-weight:700;color:#7a5c3c;line-height:1.35;">${esc(row.usual)}</td><td style="padding:20px 14px;font-size:25px;font-weight:500;color:#333;line-height:1.4;">${esc(row.body)}</td></tr>`).join('')}</tbody></table>`
  :'';
 const staffHtml=activeStaff.length
  ?`<div data-size-guide-staff style="margin:32px 0 0;border-top:1.5px solid #171717;padding-top:24px;">`
   +`<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px;">`
   +`<div style="font-size:28px;font-weight:800;color:#141414;letter-spacing:-0.5px;">동탄점 매장 스태프 착용 참고</div>`
   +`<span class="ss1-en" style="font-size:20px;font-weight:700;color:#7a5c3c;">STAFF FIT</span></div>`
   +`<div style="display:flex;flex-direction:column;gap:14px;">`
   +activeStaff.map(staff=>{
    const specs=formatStaffSpecs(staff);
    const sizeText=/착용$/.test(staff.wornSize)?staff.wornSize:`${staff.wornSize} 착용`;
    return `<div data-staff-review style="padding:22px 24px;background:#f6f4ef;border:1px solid #dfd9ce;">`
     +`<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;${staff.note?'margin-bottom:12px;':''}">`
     +`<div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap;"><strong style="font-size:27px;font-weight:800;color:#141414;">${esc(staff.label)}</strong>${specs?`<span style="font-size:23px;font-weight:600;color:#555;">${esc(specs)}</span>`:''}</div>`
     +`<span style="display:inline-block;padding:8px 18px;background:#171717;color:#ffffff;font-size:24px;font-weight:800;line-height:1.2;white-space:nowrap;">${esc(sizeText)}</span>`
     +`</div>`
     +(staff.note?`<p style="margin:0;font-size:25px;font-weight:500;line-height:1.55;color:#2c2a27;">“${esc(staff.note)}”</p>`:'')
     +`</div>`;
   }).join('')
   +`</div></div>`
  :'';
 const tipHtml=guide.managerTip
  ?`<div data-size-guide-tip style="margin:28px 0 0;padding:24px 26px;background:#faf9f6;border-left:4px solid #7a5c3c;"><div style="font-size:22px;font-weight:800;color:#7a5c3c;margin-bottom:8px;">동탄 매장 매니저 한마디</div><p style="margin:0;font-size:26px;font-weight:500;line-height:1.58;color:#222;">${esc(guide.managerTip)}</p></div>`
  :'';
 return `<section data-size-guide data-size-guide-fit="${esc(guide.fitFeel)}" aria-labelledby="store-size-guide-heading" style="padding:60px 44px;background:#ffffff;border-top:1px solid #ece8df;">`
  +`<div style="display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:20px;border-bottom:1.5px solid #171717;margin:0 0 32px;">`
  +`<div><div style="font-size:22px;font-weight:700;color:#7a5c3c;margin-bottom:8px;">롯데백화점 동탄점 매니저 가이드</div><h2 id="store-size-guide-heading" style="margin:0;font-size:44px;font-weight:800;line-height:1.28;letter-spacing:-0.9px;color:#141414;">체형별 사이즈 추천</h2></div>`
  +`<span class="ss1-en" style="font-size:22px;font-weight:700;letter-spacing:0.8px;color:#7a5c3c;white-space:nowrap;">SIZE GUIDE</span></div>`
  +`<div style="margin:0 0 24px;"><div style="font-size:22px;font-weight:700;color:#555;margin-bottom:12px;">착용 핏 체감</div><div data-size-guide-fit-bar style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">${fitBar}</div></div>`
  +mannequinRow
  +rowsHtml
  +staffHtml
  +tipHtml
  +`<p style="margin:22px 0 0;font-size:21px;font-weight:500;line-height:1.6;color:#666;">※ 롯데백화점 동탄점 매장 응대 기준 참고 가이드이며, 체형과 선호 핏에 따라 차이가 있을 수 있습니다. 아래 공식 실측표와 함께 확인해 주세요.</p>`
  +`</section>`;
}
