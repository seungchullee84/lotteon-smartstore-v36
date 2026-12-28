import {readFileSync} from 'node:fs';
import {writeFile,mkdir,readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as cheerio from 'cheerio';
import {hasSearchAdCredentials,scoreKeywordOpportunity} from './naver-searchad.mjs';
import {hasShoppingInsightCredentials} from './naver-shopping.mjs';
import {detectKind,stripOfficialChartBlocks} from './lotte-seo.mjs';
import {parseProduct,findAdultProductUrl,styleFromDetail} from './product.mjs';
import {acquireSharedHeadlessBrowser,releaseSharedHeadlessBrowser,BrowserAutomation} from './browser-connection.mjs';

const MODULE_DIR=path.dirname(fileURLToPath(import.meta.url));
const ITEMSCOUT_DB_PATH=path.join(MODULE_DIR,'data','category-itemscout-verified.json');
const USER_CATEGORY_DB_PATH=path.join(MODULE_DIR,'data','category-user-verified.json');
export const CATEGORY_FRESH_DAYS=90;
let itemscoutIndexCache=null;
let userCategoryCache=null;

export const COMMON_APPAREL_CATEGORIES=[
  '여성의류 > 니트/스웨터','여성의류 > 티셔츠','여성의류 > 카디건','여성의류 > 블라우스/셔츠',
  '여성의류 > 바지','여성의류 > 청바지','여성의류 > 점퍼','여성의류 > 재킷','여성의류 > 코트',
  '여성의류 > 조끼','여성의류 > 원피스','여성의류 > 스커트','여성의류 > 트레이닝복',
  '남성의류 > 니트/스웨터','남성의류 > 티셔츠','남성의류 > 카디건','남성의류 > 셔츠/남방',
  '남성의류 > 바지','남성의류 > 청바지','남성의류 > 점퍼','남성의류 > 재킷','남성의류 > 코트',
  '남성의류 > 조끼','남성의류 > 트레이닝복','남성의류 > 언더웨어/잠옷',
  '스포츠/레저 > 등산 > 등산의류 > 점퍼','패션잡화 > 벨트','패션잡화 > 목도리/머플러',
];

function compactCategoryPath(rawPath){
  return String(rawPath||'').trim().replace(/^패션의류\s*>\s*/,'');
}

function isCategoryStale(dateStr,now=new Date()){
  const clean=String(dateStr||'').trim();
  if(!clean)return true;
  const parsed=Date.parse(clean);
  if(!Number.isFinite(parsed))return true;
  return (now.getTime()-parsed)>CATEGORY_FRESH_DAYS*86400*1000;
}

function loadUserCategoryMap(filePath=USER_CATEGORY_DB_PATH){
  if(filePath===USER_CATEGORY_DB_PATH&&userCategoryCache)return userCategoryCache;
  const map=new Map();
  try{
    const parsed=JSON.parse(readFileSync(filePath,'utf8'));
    for(const [k,v] of Object.entries(parsed?.entries||{})){
      if(k&&v?.primary)map.set(k,v);
    }
  }catch{}
  if(filePath===USER_CATEGORY_DB_PATH)userCategoryCache=map;
  return map;
}

export async function saveUserVerifiedCategory({
  keyword,
  primary='',
  percent=null,
  secondary='',
  clear=false,
  filePath=USER_CATEGORY_DB_PATH,
  now=new Date(),
}={}){
  const cleanKw=String(keyword||'').trim();
  const key=cleanKw.replace(/\s+/g,'').toLowerCase();
  if(!key)throw Error('키워드를 확인해 주세요.');
  const map=new Map(loadUserCategoryMap(filePath));
  if(clear){
    map.delete(key);
  }else{
    const cleanPrimary=compactCategoryPath(primary);
    if(!cleanPrimary||cleanPrimary.length>80){
      throw Error('대표 카테고리를 입력하거나 선택해 주세요.');
    }
    const pctNum=percent===''||percent===null||percent===undefined?null:Number(percent);
    const validPct=Number.isFinite(pctNum)&&pctNum>=1&&pctNum<=100?Math.round(pctNum):null;
    map.set(key,{
      keyword:cleanKw,
      primary:cleanPrimary,
      percent:validPct,
      secondary:compactCategoryPath(secondary).slice(0,80),
      updatedAt:formatDateYmd(now),
    });
  }
  const payload={
    schema:'giordano-category-user-verified/1',
    updatedAt:now.toISOString(),
    entries:Object.fromEntries(map.entries()),
  };
  await mkdir(path.dirname(filePath),{recursive:true});
  await writeFile(filePath,JSON.stringify(payload,null,2),'utf8');
  if(filePath===USER_CATEGORY_DB_PATH)userCategoryCache=map;
  return map.get(key)||null;
}

function loadItemscoutCategoryIndex(){
  if(itemscoutIndexCache)return itemscoutIndexCache;
  const map=new Map();
  try{
    const parsed=JSON.parse(readFileSync(ITEMSCOUT_DB_PATH,'utf8'));
    for(const row of (parsed?.rows||[])){
      const kw=String(row?.keyword||'').replace(/\s+/g,'').toLowerCase();
      const catPath=compactCategoryPath(row?.category_path);
      const pct=Number(row?.category_percent);
      const queriedOn=String(row?.queried_on||'').trim();
      const note=String(row?.note||'').trim();
      if(!kw||!catPath)continue;
      if(!map.has(kw))map.set(kw,[]);
      const list=map.get(kw);
      if(!list.some(x=>x.path===catPath)){
        list.push({path:catPath,percent:Number.isFinite(pct)?pct:null,queriedOn,note});
      }
    }
    for(const list of map.values()){
      list.sort((a,b)=>(b.percent??-1)-(a.percent??-1));
    }
  }catch{}
  itemscoutIndexCache=map;
  return map;
}

const LEAF_BY_KIND={
  티셔츠:'티셔츠',
  맨투맨:'티셔츠(맨투맨)',
  후드티:'티셔츠(후드)',
  카라티:'티셔츠(카라티)',
  블라우스:'블라우스/셔츠',
  니트:'니트/스웨터',
  가디건:'카디건',
  베스트:'조끼',
  패딩:'점퍼/패딩',
  점퍼:'점퍼',
  바람막이:'점퍼(바람막이)',
  자켓:'재킷',
  코트:'코트',
  바지:'바지',
  슬랙스:'바지(슬랙스)',
  반바지:'바지(반바지)',
  청바지:'청바지',
  원피스:'원피스',
  스커트:'스커트',
  레깅스:'레깅스/언더웨어',
};

export function resolveKeywordMainCategory(keyword,genderSummary=null,{now=new Date(),userMap=null}={}){
  const clean=String(keyword||'').trim();
  const key=clean.replace(/\s+/g,'').toLowerCase();
  if(!key)return {primary:'',percent:null,secondary:'',source:'none',badge:'',stale:false,tooltip:'',mismatchWarning:''};

  const buildMismatch=(catPath)=>{
    const hasSexPrefix=/^(?:남자|남성|여자|여성)/.test(clean);
    if(hasSexPrefix||genderSummary?.source!=='api')return '';
    if(genderSummary.dominant==='male'&&/^여성의류/.test(catPath)){
      return `클릭은 남성 ${Math.round(genderSummary.malePct)}%인데 대표카테고리는 여성의류 → '남자 ${clean}' 조합 권장`;
    }
    if(genderSummary.dominant==='female'&&/^남성의류/.test(catPath)){
      return `클릭은 여성 ${Math.round(genderSummary.femalePct)}%인데 대표카테고리는 남성의류 → '여자 ${clean}' 조합 권장`;
    }
    return '';
  };

  // 1순위: 사용자가 대시보드에서 직접 검증·갱신한 카테고리 DB (90일 이내 '검증', 초과 시 '재확인')
  const activeUserMap=userMap||loadUserCategoryMap();
  const userHit=activeUserMap.get(key);
  if(userHit&&userHit.primary){
    const stale=isCategoryStale(userHit.updatedAt,now);
    const displayPercent=(userHit.secondary||userHit.percent!==100)?userHit.percent:null;
    return {
      primary:userHit.primary,
      percent:displayPercent,
      secondary:userHit.secondary||'',
      source:'user',
      badge:stale?'재확인':'검증',
      stale,
      queriedOn:userHit.updatedAt||'',
      tooltip:`직접 확인 (${userHit.updatedAt||'날짜 미상'})${stale?' · 90일 경과(시즌 변동 재확인 권장)':''}`,
      mismatchWarning:buildMismatch(userHit.primary),
    };
  }

  // 2순위: 내장 ItemScout 검증 DB (분할 점유율이 있을 때만 % 표기, 90일 경과 시 자동 '재확인')
  const dbRows=loadItemscoutCategoryIndex().get(key);
  if(dbRows&&dbRows.length){
    const top=dbRows[0];
    const second=dbRows[1];
    const hasSplit=dbRows.length>=2||(top.percent!==null&&top.percent<100);
    const displayPercent=hasSplit?top.percent:null;
    const stale=isCategoryStale(top.queriedOn,now);
    return {
      primary:top.path,
      percent:displayPercent,
      secondary:second?`${second.path}${second.percent!==null?` ${second.percent}%`:''}`:'',
      source:'itemscout',
      badge:stale?'재확인':'검증',
      stale,
      queriedOn:top.queriedOn||'',
      tooltip:`내장 검증 DB (${top.queriedOn||'날짜 미상'})${stale?' · 90일 경과(시즌 변동 재확인 권장)':''}`,
      mismatchWarning:buildMismatch(top.path),
    };
  }

  // 3순위: 실측 성별 비중 + 의류 품목 판별 결합
  const kind=detectKind({rawName:clean,name:clean});
  if(!kind){
    return {primary:'복합 (품목 미지정)',percent:null,secondary:'',source:'none',badge:'',stale:false,tooltip:'',mismatchWarning:''};
  }
  if(kind==='벨트')return {primary:'패션잡화 > 벨트',percent:null,secondary:'',source:'inferred',badge:'추정',stale:false,tooltip:'품목 기준 자동 추정',mismatchWarning:''};
  if(kind==='머플러')return {primary:'패션잡화 > 목도리/머플러',percent:null,secondary:'',source:'inferred',badge:'추정',stale:false,tooltip:'품목 기준 자동 추정',mismatchWarning:''};

  let groupLabel='패션의류';
  if(['원피스','스커트','블라우스'].includes(kind)){
    groupLabel='여성의류';
  }else if(genderSummary?.dominant==='female'){
    groupLabel='여성의류';
  }else if(genderSummary?.dominant==='male'){
    groupLabel='남성의류';
  }else if(genderSummary?.dominant==='unisex'){
    groupLabel='남녀공용';
  }

  const leaf=kind==='셔츠'
    ?(groupLabel==='여성의류'?'블라우스/셔츠':'셔츠/남방')
    :(LEAF_BY_KIND[kind]||kind);

  return {
    primary:`${groupLabel} > ${leaf}`,
    percent:null,
    secondary:'',
    source:'inferred',
    badge:'추정',
    stale:false,
    tooltip:genderSummary?.source==='api'?'최근 60일 실측 성별 + 품목 기준 자동 추정':'품목 기준 자동 추정',
    mismatchWarning:'',
  };
}

export const NAVER_API_HUB_BASE='https://naverapihub.apigw.ntruss.com';
export const INSIGHT_CATEGORY_OPTIONS=[
  {code:'50000000',label:'패션의류 전체'},
  {code:'50000169',label:'남성의류'},
  {code:'50000167',label:'여성의류'},
  {code:'50000001',label:'패션잡화'},
];

const VALID_CATEGORY_CODES=new Set(INSIGHT_CATEGORY_OPTIONS.map(c=>c.code));
const AGE_LABELS={'10':'10대','20':'20대','30':'30대','40':'40대','50':'50대','60':'60대+'};
const GENDER_CACHE_TTL_MS=6*60*60*1000;
const genderCache=new Map();

function inferGenderFromKeywordText(keyword){
  const k=String(keyword||'');
  const hasM=/남자|남성|맨즈/.test(k);
  const hasF=/여자|여성|우먼/.test(k);
  if(hasM&&!hasF)return {dominant:'male',label:'남성 (표기)',shortLabel:'남성',femalePct:null,malePct:null,source:'keyword'};
  if(hasF&&!hasM)return {dominant:'female',label:'여성 (표기)',shortLabel:'여성',femalePct:null,malePct:null,source:'keyword'};
  return {dominant:'unknown',label:'미확인',shortLabel:'확인',femalePct:null,malePct:null,source:'none'};
}

export function classifyGenderRatio(femalePct,malePct,keyword=''){
  const f=Math.round((Number(femalePct)||0)*10)/10;
  const m=Math.round((Number(malePct)||0)*10)/10;
  if(f+m<=0)return inferGenderFromKeywordText(keyword);
  if(f>=65)return {dominant:'female',label:`여성 중심 ${Math.round(f)}%`,shortLabel:`여성 ${Math.round(f)}%`,femalePct:f,malePct:m,source:'api'};
  if(m>=65)return {dominant:'male',label:`남성 중심 ${Math.round(m)}%`,shortLabel:`남성 ${Math.round(m)}%`,femalePct:f,malePct:m,source:'api'};
  return {dominant:'unisex',label:`남녀공용 (여 ${Math.round(f)}·남 ${Math.round(m)})`,shortLabel:`공용 ${Math.round(f)}:${Math.round(m)}`,femalePct:f,malePct:m,source:'api'};
}

export async function fetchKeywordGenderSummary(keyword,{category='50000000',naverCredentials,fetchImpl=fetch,now=new Date(),useCache=true}={}){
  const q=String(keyword||'').trim();
  if(!q)return inferGenderFromKeywordText('');
  if(!hasShoppingInsightCredentials(naverCredentials))return inferGenderFromKeywordText(q);
  // 성별 왜곡 방지: 남성의류/여성의류로 좁히지 않고 패션의류 전체(50000000) 또는 패션잡화(50000001) 기준으로 조회
  const genderCat=resolveInsightCategory(category)==='50000001'?'50000001':'50000000';
  const cacheKey=`${genderCat}|${q.replace(/\s+/g,'').toLowerCase()}`;
  if(useCache&&fetchImpl===fetch){
    const hit=genderCache.get(cacheKey);
    if(hit&&Date.now()-hit.at<GENDER_CACHE_TTL_MS)return hit.value;
  }
  const end=new Date(now.getTime()-86400*1000);
  const start=new Date(end.getTime()-59*86400*1000);
  try{
    const res=await postApiHub('/shopping/v1/category/keyword/gender',{
      startDate:formatDateYmd(start),
      endDate:formatDateYmd(end),
      timeUnit:'month',
      category:genderCat,
      keyword:q,
    },naverCredentials,{fetchImpl});
    const agg=aggregateGroupShares(res?.results?.[0]?.data);
    const value=agg.hasData
      ?classifyGenderRatio(agg.pctMap.get('f')||0,agg.pctMap.get('m')||0,q)
      :inferGenderFromKeywordText(q);
    if(fetchImpl===fetch){
      genderCache.set(cacheKey,{value,at:Date.now()});
      if(genderCache.size>2000){
        const first=genderCache.keys().next().value;
        genderCache.delete(first);
      }
    }
    return value;
  }catch{
    return inferGenderFromKeywordText(q);
  }
}

export async function fetchBatchKeywordGenders(keywords,{category='50000000',naverCredentials,fetchImpl=fetch,concurrency=5,maxCount=15}={}){
  const out=new Map();
  if(!hasShoppingInsightCredentials(naverCredentials)||!Array.isArray(keywords)||!keywords.length)return out;
  const targets=[];
  const seen=new Set();
  for(const raw of keywords){
    const clean=String(raw||'').trim();
    const key=clean.replace(/\s+/g,'').toLowerCase();
    if(!key||seen.has(key))continue;
    seen.add(key);
    targets.push({clean,key});
    if(targets.length>=maxCount)break;
  }
  let idx=0;
  const worker=async()=>{
    while(idx<targets.length){
      const cur=targets[idx++];
      const summary=await fetchKeywordGenderSummary(cur.clean,{category,naverCredentials,fetchImpl});
      out.set(cur.key,summary);
    }
  };
  await Promise.all(Array.from({length:Math.min(concurrency,targets.length)},()=>worker()));
  return out;
}

function formatDateYmd(date){
  const y=date.getFullYear();
  const m=String(date.getMonth()+1).padStart(2,'0');
  const d=String(date.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}

export function resolveInsightCategory(code){
  const clean=String(code||'').trim();
  return VALID_CATEGORY_CODES.has(clean)?clean:'50000000';
}

export function parseInputKeywords(rawInput){
  const text=Array.isArray(rawInput)?rawInput.join(','):String(rawInput||'');
  const seen=new Set();
  const out=[];
  for(const part of text.split(/[,\n\r/]+/)){
    const clean=part.trim().replace(/\s+/g,'');
    if(!clean||clean.length>30)continue;
    const key=clean.toLowerCase();
    if(seen.has(key))continue;
    seen.add(key);
    out.push(clean);
    if(out.length>=5)break;
  }
  return out;
}

async function postApiHub(pathname,payload,naverCredentials,{fetchImpl=fetch,timeoutMs=8000}={}){
  if(!hasShoppingInsightCredentials(naverCredentials)){
    throw Error('NAVER API HUB 쇼핑인사이트 키(Client ID · Client Secret)가 설정되어 있지 않습니다.');
  }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const res=await fetchImpl(`${NAVER_API_HUB_BASE}${pathname}`,{
      method:'POST',
      headers:{
        'Content-Type':'application/json',
        'X-NCP-APIGW-API-KEY-ID':naverCredentials.clientId,
        'X-NCP-APIGW-API-KEY':naverCredentials.clientSecret,
      },
      body:JSON.stringify(payload),
      signal:controller.signal,
    });
    if(!res.ok){
      const msg=({
        401:'NAVER API HUB 인증 실패 — 네이버 API 설정을 확인해 주세요.',
        403:'NAVER API HUB 콘솔에서 [쇼핑인사이트] 사용 권한을 확인해 주세요.',
        429:'NAVER API HUB 호출 한도를 잠시 초과했습니다.',
      })[res.status]||`NAVER API HUB 조회 실패 (HTTP ${res.status})`;
      throw Error(msg);
    }
    return await res.json();
  }finally{
    clearTimeout(timer);
  }
}

export function analyzeTrendPoints(points){
  const rows=Array.isArray(points)?points:[];
  if(!rows.length)return {hasClicks:false,recentAvg:0,prevAvg:0,changePct:null,trendLabel:'클릭 없음'};
  const values=rows.map(p=>Number(p?.ratio)||0);
  const sum=values.reduce((s,v)=>s+v,0);
  if(sum<=0)return {hasClicks:false,recentAvg:0,prevAvg:0,changePct:null,trendLabel:'클릭 없음'};
  const half=Math.max(1,Math.floor(values.length/2));
  const prevSlice=values.slice(0,values.length-half);
  const recentSlice=values.slice(values.length-half);
  const prevAvg=prevSlice.length?prevSlice.reduce((s,v)=>s+v,0)/prevSlice.length:0;
  const recentAvg=recentSlice.length?recentSlice.reduce((s,v)=>s+v,0)/recentSlice.length:0;
  let changePct=0;
  if(prevAvg>0.5){
    changePct=Math.round(((recentAvg-prevAvg)/prevAvg)*100);
  }else if(recentAvg>0){
    changePct=100;
  }
  const trendLabel=changePct>=20?'급상승':changePct>=8?'상승':changePct<=-15?'하락':'유지';
  return {
    hasClicks:true,
    recentAvg:Math.round(recentAvg*10)/10,
    prevAvg:Math.round(prevAvg*10)/10,
    changePct,
    trendLabel,
  };
}

export async function fetchKeywordShoppingTrends(keywords,{category='50000000',naverCredentials,fetchImpl=fetch,now=new Date()}={}){
  const out=new Map();
  if(!hasShoppingInsightCredentials(naverCredentials)||!Array.isArray(keywords)||!keywords.length)return out;
  const catCode=resolveInsightCategory(category);
  const end=new Date(now.getTime()-86400*1000);
  const start=new Date(end.getTime()-29*86400*1000);
  const body={
    startDate:formatDateYmd(start),
    endDate:formatDateYmd(end),
    timeUnit:'date',
    category:catCode,
    keyword:keywords.slice(0,5).map(k=>({name:k,param:[k]})),
  };
  const data=await postApiHub('/shopping/v1/category/keywords',body,naverCredentials,{fetchImpl});
  for(const row of (data?.results||[])){
    const key=String(row?.title||row?.keyword?.[0]||'').replace(/\s+/g,'').toLowerCase();
    if(!key)continue;
    out.set(key,analyzeTrendPoints(row?.data));
  }
  return out;
}

function aggregateGroupShares(dataRows){
  const sums=new Map();
  for(const row of (dataRows||[])){
    const g=String(row?.group||'').trim();
    const r=Number(row?.ratio)||0;
    if(!g)continue;
    sums.set(g,(sums.get(g)||0)+r);
  }
  const total=[...sums.values()].reduce((s,v)=>s+v,0);
  const pctMap=new Map();
  for(const [g,v] of sums.entries()){
    pctMap.set(g,total>0?Math.round((v/total)*1000)/10:0);
  }
  return {pctMap,hasData:total>0};
}

export function buildEstimatedMonthlySearchSeries(rawPoints,currentMonthlySearch,{now=new Date()}={}){
  const points=(Array.isArray(rawPoints)?rawPoints:[]).map(p=>({
    period:String(p?.period||'').slice(0,7),
    label:String(p?.period||'').slice(5,7)?`${Number(String(p.period).slice(5,7))}월`:String(p?.period||''),
    ratio:Math.round((Number(p?.ratio)||0)*10)/10,
  })).filter(p=>p.period);

  const curYm=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  // 진행 중인 이번 달(반쪽 집계로 급락 왜곡 방지)은 제외하고 최근 12개 완성월 사용
  const completed=points.filter(p=>p.period<curYm);
  const seriesBase=(completed.length>=6?completed:points).slice(-12);
  if(!seriesBase.length)return {series:[],peakMonth:null,anchorPeriod:''};

  const mv=Math.max(0,Number(currentMonthlySearch)||0);
  // 가장 최근 양수 완성월을 최근 30일 실측 검색량의 기준점으로 사용
  let anchor=null;
  for(let i=seriesBase.length-1;i>=0;i--){
    if(seriesBase[i].ratio>0){anchor=seriesBase[i];break;}
  }

  const series=seriesBase.map(p=>{
    const estVolume=(mv>0&&anchor&&anchor.ratio>0)
      ?Math.round((p.ratio/anchor.ratio)*mv)
      :null;
    return {...p,estVolume};
  });

  const peak=series.reduce((best,cur)=>{
    const bv=best.estVolume??best.ratio;
    const cv=cur.estVolume??cur.ratio;
    return cv>bv?cur:best;
  },series[0]);

  return {
    series,
    peakMonth:peak&&(peak.estVolume>0||peak.ratio>0)?peak:null,
    anchorPeriod:anchor?.period||'',
  };
}

export async function fetchKeywordShoppingInsightDetail(keyword,{category='50000000',monthlySearch=0,naverCredentials,fetchImpl=fetch,now=new Date()}={}){
  const q=String(keyword||'').trim();
  if(!q)throw Error('분석할 키워드를 입력해 주세요.');
  const catCode=resolveInsightCategory(category);
  const catInfo=INSIGHT_CATEGORY_OPTIONS.find(c=>c.code===catCode)||INSIGHT_CATEGORY_OPTIONS[0];

  const end=new Date(now.getTime()-86400*1000);
  const yearStart=new Date(end.getFullYear()-1,end.getMonth(),1);
  const recentStart=new Date(end.getTime()-59*86400*1000);

  const endStr=formatDateYmd(end);
  const yearStartStr=formatDateYmd(yearStart);
  const recentStartStr=formatDateYmd(recentStart);

  const genderCat=catCode==='50000001'?'50000001':'50000000';
  const [monthlyRes,genderRes,ageRes,deviceRes,searchTrendRes]=await Promise.all([
    postApiHub('/shopping/v1/category/keywords',{
      startDate:yearStartStr,
      endDate:endStr,
      timeUnit:'month',
      category:catCode,
      keyword:[{name:q,param:[q]}],
    },naverCredentials,{fetchImpl}),
    postApiHub('/shopping/v1/category/keyword/gender',{
      startDate:recentStartStr,
      endDate:endStr,
      timeUnit:'month',
      category:genderCat,
      keyword:q,
    },naverCredentials,{fetchImpl}),
    postApiHub('/shopping/v1/category/keyword/age',{
      startDate:recentStartStr,
      endDate:endStr,
      timeUnit:'month',
      category:catCode,
      keyword:q,
    },naverCredentials,{fetchImpl}),
    postApiHub('/shopping/v1/category/keyword/device',{
      startDate:recentStartStr,
      endDate:endStr,
      timeUnit:'month',
      category:catCode,
      keyword:q,
    },naverCredentials,{fetchImpl}),
    postApiHub('/search-trend/v1/search',{
      startDate:yearStartStr,
      endDate:endStr,
      timeUnit:'month',
      keywordGroups:[{groupName:q,keywords:[q]}],
    },naverCredentials,{fetchImpl}).catch(()=>null),
  ]);

  const curYm=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const rawMonthly=(monthlyRes?.results?.[0]?.data||[]).map(p=>({
    period:String(p?.period||'').slice(0,7),
    label:String(p?.period||'').slice(5,7)?`${Number(String(p.period).slice(5,7))}월`:String(p?.period||''),
    ratio:Math.round((Number(p?.ratio)||0)*10)/10,
  }));
  const completedShop=rawMonthly.filter(p=>p.period<curYm);
  const monthlySeries=(completedShop.length>=6?completedShop:rawMonthly).slice(-12);
  const peakPoint=monthlySeries.length
    ?monthlySeries.reduce((best,cur)=>cur.ratio>best.ratio?cur:best,monthlySeries[0])
    :null;

  const estSearch=buildEstimatedMonthlySearchSeries(searchTrendRes?.results?.[0]?.data||[],monthlySearch,{now});

  const genderAgg=aggregateGroupShares(genderRes?.results?.[0]?.data);
  const femalePct=genderAgg.pctMap.get('f')||0;
  const malePct=genderAgg.pctMap.get('m')||0;
  const gender={
    hasData:genderAgg.hasData,
    femalePct,
    malePct,
    topLabel:!genderAgg.hasData?'-':(femalePct>=malePct?`여성 ${femalePct}%`:`남성 ${malePct}%`),
  };

  const ageAgg=aggregateGroupShares(ageRes?.results?.[0]?.data);
  const ages=['10','20','30','40','50','60'].map(code=>({
    code,
    label:AGE_LABELS[code],
    pct:ageAgg.pctMap.get(code)||0,
  }));
  const topAge=ageAgg.hasData?ages.reduce((best,cur)=>cur.pct>best.pct?cur:best,ages[0]):null;

  const devAgg=aggregateGroupShares(deviceRes?.results?.[0]?.data);
  const mobilePct=devAgg.pctMap.get('mo')||0;
  const pcPct=devAgg.pctMap.get('pc')||0;
  const device={
    hasData:devAgg.hasData,
    mobilePct,
    pcPct,
    topLabel:!devAgg.hasData?'-':(mobilePct>=pcPct?`모바일 ${mobilePct}%`:`PC ${pcPct}%`),
  };

  return {
    analyzedAt:new Date().toISOString(),
    keyword:q,
    category:catInfo,
    period:{startDate:yearStartStr,endDate:endStr},
    monthlySeries,
    peakMonth:peakPoint&&peakPoint.ratio>0?peakPoint:null,
    searchVolumeSeries:estSearch.series,
    searchPeakMonth:estSearch.peakMonth,
    searchAnchorPeriod:estSearch.anchorPeriod,
    currentMonthlySearch:Math.max(0,Number(monthlySearch)||0),
    gender,
    ages,
    topAge:topAge&&topAge.pct>0?topAge:null,
    device,
  };
}

export function scoreOrganicExposure(row,shopTrend=null){
  const total=Math.max(0,Number(row?.total)||0);
  const compIdx=String(row?.compIdx||'');
  const plAvgDepth=row?.plAvgDepth===null||row?.plAvgDepth===undefined?null:Math.max(0,Number(row.plAvgDepth));
  const aveCtr=Math.max(0,Number(row?.aveCtr)||0);

  // 1) 검색 수요 (0~45점)
  const demandScore=total>0?Math.min(45,Math.round(Math.log10(total+10)*11)):0;
  // 2) 빈집 여유도 (0~35점): 상단 광고가 적고 경쟁이 낮을수록 무료 자연노출 유리
  const compRatio=compIdx==='낮음'?0.18:compIdx==='중간'?0.52:compIdx==='높음'?0.88:0.55;
  const depthRatio=plAvgDepth!==null&&Number.isFinite(plAvgDepth)?Math.min(1,plAvgDepth/15):compRatio;
  const crowd=depthRatio*0.6+compRatio*0.4;
  const freeSpaceScore=Math.max(0,Math.min(35,Math.round((1-crowd)*35)));
  // 3) 클릭 의도 (0~10점)
  const intentScore=Math.min(10,Math.round(aveCtr*3.5));
  // 4) 최근 2주 추세 (0~10점)
  let trendScore=4;
  if(shopTrend?.hasClicks){
    const pct=Number(shopTrend.changePct)||0;
    trendScore=pct>=20?10:pct>=8?8:pct>-15?5:2;
  }

  const organicScore=Math.max(0,Math.min(100,demandScore+freeSpaceScore+intentScore+trendScore));
  let spaceLevel='mid';
  let spaceLabel='보통';
  if((plAvgDepth!==null&&plAvgDepth<=4)||compIdx==='낮음'){
    spaceLevel='open';
    spaceLabel='여유';
  }else if((plAvgDepth!==null&&plAvgDepth>=9)||(compIdx==='높음'&&plAvgDepth===null)){
    spaceLevel='tight';
    spaceLabel='빡셈';
  }

  let tier='main';
  let tierLabel='필수 메인어';
  if(total>=80&&freeSpaceScore>=18&&organicScore>=58){
    tier='golden';
    tierLabel='무광고 추천';
  }else if(total<1500&&freeSpaceScore<=10&&(plAvgDepth===null||plAvgDepth>=10)){
    tier='crowded';
    tierLabel='경쟁 과밀';
  }

  const breakdown=`검색수요 ${demandScore}/45 + 빈집여유 ${freeSpaceScore}/35 + 클릭의도 ${intentScore}/10 + 2주추세 ${trendScore}/10 = ${organicScore}점`;
  return {
    organicScore,
    demandScore,
    freeSpaceScore,
    intentScore,
    trendScore,
    spaceLevel,
    spaceLabel,
    tier,
    tierLabel,
    breakdown,
  };
}

function enrichRow(row,shopTrend=null){
  const opp=scoreKeywordOpportunity(row,null);
  const org=scoreOrganicExposure({...row,plAvgDepth:opp.plAvgDepth,aveCtr:opp.aveCtr},shopTrend);
  return {
    keyword:row.keyword,
    pc:row.pc||0,
    mobile:row.mobile||0,
    total:row.total||0,
    compIdx:row.compIdx||'',
    plAvgDepth:opp.plAvgDepth,
    aveCtr:opp.aveCtr,
    aveTotalClicks:opp.aveTotalClicks,
    opportunityScore:org.organicScore,
    tier:org.tier,
    tierLabel:org.tierLabel,
    spaceLevel:org.spaceLevel,
    spaceLabel:org.spaceLabel,
    scoreBreakdown:org.breakdown,
    shopTrend,
  };
}

export async function lookupKeywords({
  keywords,
  category='50000000',
  searchAdCredentials,
  searchAdClient,
  naverCredentials=null,
  fetchImpl=fetch,
  maxRelated=150,
}={}){
  const parsed=parseInputKeywords(keywords);
  if(!parsed.length){
    throw Error('조회할 키워드를 1개 이상 입력해 주세요. (쉼표·줄바꿈으로 최대 5개 동시 비교)');
  }
  if(!hasSearchAdCredentials(searchAdCredentials)){
    throw Error('네이버 검색광고 API 설정(Customer ID · 액세스 라이선스 · 비밀키)이 필요합니다.');
  }

  const catCode=resolveInsightCategory(category);
  const [rawList,trendMap]=await Promise.all([
    searchAdClient.queryRelated(parsed,searchAdCredentials),
    hasShoppingInsightCredentials(naverCredentials)
      ?fetchKeywordShoppingTrends(parsed,{category:catCode,naverCredentials,fetchImpl}).catch(()=>new Map())
      :Promise.resolve(new Map()),
  ]);

  const byKey=new Map();
  for(const row of rawList){
    const key=String(row?.keyword||'').replace(/\s+/g,'').toLowerCase();
    if(!key||byKey.has(key))continue;
    byKey.set(key,enrichRow(row));
  }

  const inputKeys=new Set(parsed.map(k=>k.toLowerCase()));
  const exact=parsed.map(kw=>{
    const key=kw.toLowerCase();
    const hit=byKey.get(key);
    const trend=trendMap.get(key)||null;
    if(hit){
      const reScored=scoreOrganicExposure(hit,trend);
      return {
        ...hit,
        opportunityScore:reScored.organicScore,
        tier:reScored.tier,
        tierLabel:reScored.tierLabel,
        spaceLevel:reScored.spaceLevel,
        spaceLabel:reScored.spaceLabel,
        scoreBreakdown:reScored.breakdown,
        shopTrend:trend,
        isExact:true,
      };
    }
    return {
      keyword:kw,
      pc:0,
      mobile:0,
      total:0,
      compIdx:'-',
      plAvgDepth:null,
      aveCtr:0,
      aveTotalClicks:0,
      opportunityScore:0,
      tier:'main',
      tierLabel:'데이터 없음',
      spaceLevel:'mid',
      spaceLabel:'-',
      scoreBreakdown:'조회 데이터 없음',
      shopTrend:trend,
      isExact:true,
    };
  });

  if(exact.length>=2){
    const maxTotal=Math.max(...exact.map(x=>x.total));
    if(maxTotal>0){
      for(const item of exact){
        if(item.total===maxTotal)item.isTopVolume=true;
      }
    }
  }

  const related=[...byKey.values()]
    .filter(item=>!inputKeys.has(item.keyword.replace(/\s+/g,'').toLowerCase()))
    .sort((a,b)=>b.total-a.total||b.opportunityScore-a.opportunityScore)
    .slice(0,Math.max(10,Math.min(300,maxRelated)));

  // 입력 키워드 전체(최대 5개) + 조회수 상위 연관어 10개 실측 성별 비중 병렬 조회 (6시간 캐시)
  const genderMap=hasShoppingInsightCredentials(naverCredentials)
    ?await fetchBatchKeywordGenders(
      [...parsed,...related.slice(0,10).map(r=>r.keyword)],
      {category:catCode,naverCredentials,fetchImpl,concurrency:5,maxCount:15}
    ).catch(()=>new Map())
    :new Map();

  for(const item of exact){
    const k=item.keyword.replace(/\s+/g,'').toLowerCase();
    item.gender=genderMap.get(k)||inferGenderFromKeywordText(item.keyword);
    item.mainCategory=resolveKeywordMainCategory(item.keyword,item.gender);
  }
  for(const item of related){
    const k=item.keyword.replace(/\s+/g,'').toLowerCase();
    item.gender=genderMap.get(k)||inferGenderFromKeywordText(item.keyword);
    item.mainCategory=resolveKeywordMainCategory(item.keyword,item.gender);
  }

  return {
    queriedAt:new Date().toISOString(),
    category:INSIGHT_CATEGORY_OPTIONS.find(c=>c.code===catCode)||INSIGHT_CATEGORY_OPTIONS[0],
    inputs:parsed,
    exact,
    related,
    totalRelated:related.length,
    usedShoppingInsight:trendMap.size>0||genderMap.size>0,
  };
}

const OFFICIAL_GIORDANO='https://www.giordano.co.kr';
const styleProductCache=new Map();

// 로컬 data/<style>-*/product.json 중 최신본 탐색 (0.01초)
async function loadCachedProductByStyle(style,dataRoot){
  if(!dataRoot||!/^\d{6}$/.test(style))return null;
  try{
    const dirs=(await readdir(dataRoot,{withFileTypes:true}))
      .filter(d=>d.isDirectory()&&d.name.startsWith(`${style}-`))
      .map(d=>d.name)
      .sort()
      .reverse();
    for(const dirName of dirs.slice(0,5)){
      try{
        const raw=await readFile(path.join(dataRoot,dirName,'product.json'),'utf8');
        const parsed=JSON.parse(raw);
        if(parsed&&(parsed.rawName||parsed.name))return parsed;
      }catch{}
    }
  }catch{}
  return null;
}

// 공식몰에서 6자리 품번 텍스트 정보만 초고속 조회 (이미지/OCR 생략)
async function fetchOfficialProductByStyle(style,{fetchImpl=fetch}={}){
  const searchUrl=`${OFFICIAL_GIORDANO}/shop/search_result.php?search_str=${style}`;
  const getText=async(url)=>{
    const res=await fetchImpl(url,{
      headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36'},
      signal:AbortSignal.timeout(10000),
    });
    return res.ok?await res.text():null;
  };

  let links=[];
  try{
    const searchHtml=await getText(searchUrl);
    if(searchHtml){
      const $=cheerio.load(searchHtml);
      links=[...new Set($('a[href*="detail.php?pno="]').map((_,el)=>new URL($(el).attr('href'),searchUrl).href).get())];
    }
  }catch{}

  if(links.length){
    try{
      const url=await findAdultProductUrl(links,style,getText);
      const detailHtml=await getText(url);
      if(detailHtml&&styleFromDetail(detailHtml)===style){
        return parseProduct(detailHtml,url,style);
      }
    }catch{}
  }

  // 정적 HTML에 링크가 안 뜨는 경우에만 공유 헤드리스 경량 폴백
  const browser=await acquireSharedHeadlessBrowser();
  let context;
  try{
    context=await browser.newContext();
    await context.route('**/*',route=>['image','media','font','stylesheet'].includes(route.request().resourceType())?route.abort():route.continue());
    const page=await context.newPage();
    await page.goto(searchUrl,{waitUntil:'domcontentloaded',timeout:12000});
    await page.locator('a[href*="detail.php?pno="]').first().waitFor({timeout:8000}).catch(()=>{});
    const $=cheerio.load(await page.content());
    const dynLinks=[...new Set($('a[href*="detail.php?pno="]').map((_,el)=>new URL($(el).attr('href'),searchUrl).href).get())];
    if(!dynLinks.length)throw Error(`공식몰에서 품번 ${style} 상품을 찾지 못했습니다.`);
    const url=await findAdultProductUrl(dynLinks,style,async candidate=>{
      const res=await context.request.get(candidate,{timeout:10000});
      return res.ok()?await res.text():null;
    });
    const detailRes=await context.request.get(url,{timeout:10000});
    if(!detailRes.ok())throw Error(`공식몰 상품 상세 페이지 조회 실패 (${style})`);
    return parseProduct(await detailRes.text(),url,style);
  }finally{
    await context?.close().catch(()=>{});
    releaseSharedHeadlessBrowser(browser);
  }
}

export async function resolveProductByStyle(style,{activeProduct=null,dataRoot='',fetchImpl=fetch}={}){
  const clean=String(style||'').trim();
  if(!/^\d{6}$/.test(clean))throw Error('6자리 숫자 품번을 입력해 주세요. (예: 375912)');
  if(activeProduct&&String(activeProduct.style||'').trim()===clean)return activeProduct;
  const cachedMem=styleProductCache.get(clean);
  if(cachedMem&&Date.now()-cachedMem.at<6*60*60*1000)return cachedMem.product;

  const local=await loadCachedProductByStyle(clean,dataRoot);
  if(local){
    styleProductCache.set(clean,{product:local,at:Date.now()});
    return local;
  }
  const fetched=await fetchOfficialProductByStyle(clean,{fetchImpl});
  styleProductCache.set(clean,{product:fetched,at:Date.now()});
  return fetched;
}

// 품번 상품 정보에서 실제 상품명 선택 시 고민되는 "유사 단어 vs 비교 세트" 6~7개 축 자동 생성 (셀럽명 제외)
export function buildProductCompareSets(product){
  if(!product||(!product.rawName&&!product.name)){
    return {sets:[],keywords:[],category:'50000000',label:'',kind:''};
  }
  const titleText=[product.rawName,product.name].filter(Boolean).join(' ');
  const fullText=[product.rawName,product.name,product.material,stripOfficialChartBlocks(product.officialDescription)].filter(Boolean).join(' ');
  const kind=detectKind(product);
  const sex=String(product.gender||'').trim();
  const isMale=sex==='남성';
  const isFemale=sex==='여성';
  const sexShort=isMale?'남자':isFemale?'여자':'';
  const sexFormal=isMale?'남성':isFemale?'여성':'';
  const category=isMale?'50000169':isFemale?'50000167':'50000000';

  const isGimo=/기모|브러[시쉬]드|플리스|후리스/.test(fullText.replace(/비\s*기모|노\s*기모|무\s*기모/g,' '));
  const isShortSleeve=/반팔|숏\s*슬리브|하프\s*슬리브/.test(fullText);
  const isLongSleeve=/긴팔|롱\s*슬리브/.test(fullText);

  const sets=[];
  const addSet=(topic,rawList)=>{
    const uniq=[];
    for(const raw of rawList){
      const clean=String(raw||'').replace(/\s+/g,'').trim();
      if(!clean||clean.length<2||clean.length>20)continue;
      if(!uniq.includes(clean))uniq.push(clean);
      if(uniq.length>=5)break;
    }
    if(uniq.length<2)return;
    const sig=uniq.join(',');
    if(sets.some(s=>s.query===uniq.join(', ')||s.sig===sig))return;
    const head=uniq.slice(0,3).join(' vs ');
    const extra=uniq.length>3?` (+${uniq.length-3})`:'';
    sets.push({
      topic,
      label:`${head}${extra}`,
      keywords:uniq,
      query:uniq.join(', '),
      sig,
    });
  };

  if(kind==='베스트'){
    if(/경량/.test(fullText))addSet('품목·유사어',['경량베스트','경량조끼','패딩조끼','패딩베스트','경량패딩조끼']);
    else if(/패딩|충전재|다운|푸퍼/.test(fullText))addSet('품목·유사어',['패딩조끼','패딩베스트','겨울조끼','경량조끼','덕다운조끼']);
    else if(/니트/.test(fullText))addSet('품목·유사어',['니트조끼','니트베스트','조끼니트','레이어드조끼','브이넥조끼']);
    else addSet('품목·유사어',['베스트','조끼','캐주얼조끼','레이어드조끼','간절기조끼']);

    if(/크루\s*넥|라운드/.test(fullText))addSet('넥·디테일',['크루넥베스트','라운드조끼','브이넥조끼','퀼팅조끼','이너조끼']);
    else if(/브이\s*넥|v\s*넥/i.test(fullText))addSet('넥·디테일',['브이넥조끼','V넥조끼','브이넥베스트','라운드조끼','이너조끼']);
    else addSet('넥·디테일',['라운드조끼','브이넥조끼','하이넥조끼','집업조끼','퀼팅조끼']);

    if(/경량|패딩|충전재|다운|푸퍼/.test(fullText))addSet('충전재·소재',['덕다운조끼','오리털조끼','경량패딩조끼','웰론조끼','누빔조끼']);
    else if(/후리스|플리스|보아/.test(fullText))addSet('원단·소재',['후리스조끼','플리스조끼','보아조끼','양털조끼','겨울조끼']);
    else addSet('원단·소재',['울조끼','면니트조끼','코튼조끼','캐시미어조끼','케이블조끼']);

    addSet('핏·기장',isMale?['오버핏조끼','루즈핏조끼','레귤러핏조끼','레이어드조끼','기본조끼']:['오버핏조끼','루즈핏조끼','숏조끼','크롭조끼','레이어드조끼']);
    addSet('계절·용도',['겨울조끼','이너조끼','간절기조끼','사무실조끼','골프조끼']);
    addSet('성별 표기',sexShort?[`${sexShort}조끼`,`${sexFormal}조끼`,`${sexShort}베스트`,`${sexFormal}베스트`,`${sexShort}패딩조끼`]:['남자조끼','여자조끼','남성조끼','여성조끼','남녀공용조끼']);
    if(sexShort){
      const core=/경량/.test(fullText)?'경량':/니트/.test(fullText)?'니트':'패딩';
      addSet('실전 롱테일',[`${sexShort}${core}조끼`,`${sexFormal}${core}조끼`,`${sexShort}${core}베스트`,`${sexShort}이너조끼`,`${sexShort}겨울조끼`]);
    }
  }else if(kind==='패딩'){
    if(/경량/.test(fullText))addSet('품목·유사어',['경량패딩','경량패딩점퍼','경량자켓','초경량패딩','경량다운']);
    else if(/푸퍼/.test(fullText))addSet('품목·유사어',['푸퍼패딩','숏패딩','덕다운패딩','겨울패딩','다운점퍼']);
    else if(/롱/.test(titleText))addSet('품목·유사어',['롱패딩','롱다운','구스롱패딩','겨울롱패딩','벤치파카']);
    else addSet('품목·유사어',['패딩','숏패딩','패딩점퍼','겨울패딩','다운점퍼']);

    if(/목\s*넥|모크\s*넥|하이\s*넥/.test(titleText))addSet('넥·디테일',['목넥패딩','하이넥패딩','스탠드넥패딩','노카라패딩','후드패딩']);
    else if(/후드/.test(fullText))addSet('넥·디테일',['후드패딩','후드숏패딩','하이넥패딩','집업패딩','덕다운패딩']);
    else addSet('넥·디테일',['하이넥패딩','후드패딩','노카라패딩','퀼팅패딩','경량패딩']);

    addSet('충전재·소재',['덕다운패딩','오리털패딩','구스다운패딩','웰론패딩','경량패딩']);
    addSet('기장·핏',isMale?['숏패딩','미들패딩','롱패딩','오버핏패딩','루즈핏패딩']:['숏패딩','크롭패딩','미들패딩','롱패딩','오버핏패딩']);
    addSet('계절·용도',['겨울패딩','한파패딩','초겨울패딩','간절기패딩','데일리패딩']);
    addSet('성별 표기',sexShort?[`${sexShort}패딩`,`${sexFormal}패딩`,`${sexShort}숏패딩`,`${sexFormal}숏패딩`,`${sexShort}경량패딩`]:['남자패딩','여자패딩','남성패딩','여성패딩','남녀공용패딩']);
    if(sexShort){
      const core=/경량/.test(fullText)?'경량패딩':/푸퍼/.test(fullText)?'푸퍼패딩':/롱/.test(titleText)?'롱패딩':'숏패딩';
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}덕다운패딩`,`${sexShort}겨울패딩`,`${sexShort}오버핏패딩`]);
    }
  }else if(kind==='니트'){
    addSet('품목·유사어',['니트','스웨터','풀오버니트','긴팔니트','기본니트']);

    if(/크루\s*넥|라운드/.test(fullText))addSet('넥라인 비교',['크루넥니트','라운드니트','라운드스웨터','기본니트','이너니트']);
    else if(/목\s*넥|모크\s*넥|반목/.test(fullText))addSet('넥라인 비교',['목넥니트','모크넥니트','반목니트','터틀넥니트','목폴라니트']);
    else if(/하프\s*집|반집업/.test(fullText))addSet('여밈·넥라인',['하프집업니트','반집업니트','집업니트','카라니트','집업스웨터']);
    else if(/브이\s*넥|v\s*넥/i.test(fullText))addSet('넥라인 비교',['브이넥니트','V넥니트','브이넥스웨터','라운드니트','카라니트']);
    else if(/카라|폴로/.test(fullText))addSet('넥라인 비교',['카라니트','폴로니트','반집업니트','브이넥니트','니트카라티']);
    else addSet('넥라인 비교',['라운드니트','크루넥니트','브이넥니트','모크넥니트','반집업니트']);

    if(/울|메리노|캐시미어/.test(fullText))addSet('소재 비교',['울니트','울블렌드니트','울혼방니트','메리노울니트','캐시미어니트']);
    else if(/코튼|면/.test(fullText))addSet('소재 비교',['코튼니트','면니트','면100니트','코튼스웨터','봄니트']);
    else addSet('소재 비교',['울니트','면니트','코튼니트','캐시미어니트','부클니트']);

    if(/케이블|꽈배기|피셔맨/.test(fullText))addSet('짜임·디테일',['케이블니트','꽈배기니트','피셔맨니트','하찌니트','골지니트']);
    else if(/아가일|스트라이프|단가라/.test(fullText))addSet('패턴·짜임',['아가일니트','스트라이프니트','단가라니트','케이블니트','하찌니트']);
    else addSet('짜임·디테일',['무지니트','골지니트','하찌니트','와플니트','케이블니트']);

    addSet('핏·실루엣',['오버핏니트','루즈핏니트','세미오버핏니트','정핏니트','슬림핏니트']);
    addSet('계절·용도',['겨울니트','가을니트','봄니트','간절기니트','이너니트']);
    addSet('성별 표기',sexShort?[`${sexShort}니트`,`${sexFormal}니트`,`${sexShort}스웨터`,`${sexFormal}스웨터`,`${sexShort}라운드니트`]:['남자니트','여자니트','남성니트','여성니트','남녀공용니트']);
    if(sexShort){
      const core=/울|메리노/.test(fullText)?'울니트':/반집업|하프집/.test(fullText)?'반집업니트':/모크넥|목넥|반목/.test(fullText)?'모크넥니트':'라운드니트';
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}겨울니트`,`${sexShort}오버핏니트`,`${sexShort}이너니트`]);
    }
  }else if(kind==='맨투맨'||kind==='후드티'){
    addSet('품목·유사어',kind==='맨투맨'
      ?['맨투맨','스웨트셔츠','스웻셔츠','라운드맨투맨','무지맨투맨']
      :['후드티','후디','후드맨투맨','후드집업','무지후드티']);

    if(isGimo)addSet('원단·가공',[`기모${kind}`,`양기모${kind}`,`브러시드${kind}`,`헤비코튼${kind}`,`겨울${kind}`]);
    else if(/테리|쭈리/.test(fullText))addSet('원단·가공',[`쭈리${kind}`,`테리${kind}`,`프렌치테리${kind}`,`면${kind}`,`무기모${kind}`]);
    else addSet('원단·가공',[`면${kind}`,`쭈리${kind}`,`기모${kind}`,`헤비코튼${kind}`,`코튼${kind}`]);

    if(/하프\s*집|반집업/.test(fullText))addSet('넥·여밈',[`하프집업${kind}`,`반집업${kind}`,`집업${kind}`,`카라${kind}`,`오버핏${kind}`]);
    else if(kind==='맨투맨')addSet('넥·디테일',['크루넥맨투맨','라운드맨투맨','무지맨투맨','레글런맨투맨','스웨트셔츠']);
    else addSet('넥·디테일',['후드티','후드집업','반집업후드티','무지후드티','로고후드티']);

    addSet('핏·실루엣',[`오버핏${kind}`,`루즈핏${kind}`,`세미오버핏${kind}`,`박시핏${kind}`,`정핏${kind}`]);
    addSet('계절·용도',[`겨울${kind}`,`가을${kind}`,`봄${kind}`,`커플${kind}`,`데일리${kind}`]);
    addSet('성별 표기',sexShort
      ?[`${sexShort}${kind}`,`${sexFormal}${kind}`,`남녀공용${kind}`,`${sexShort}오버핏${kind}`,`${sexFormal}오버핏${kind}`]
      :[`남자${kind}`,`여자${kind}`,`남녀공용${kind}`,`커플${kind}`,`남성${kind}`]);
    if(sexShort){
      const core=isGimo?`기모${kind}`:/테리|쭈리/.test(fullText)?`쭈리${kind}`:`무지${kind}`;
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}겨울${kind}`,`${sexShort}루즈핏${kind}`,`${sexShort}면${kind}`]);
    }
  }else if(kind==='바지'||kind==='슬랙스'){
    if(kind==='슬랙스')addSet('품목·유사어',['슬랙스','정장바지','면슬랙스','데일리슬랙스','오피스룩바지']);
    else if(/코튼|치노|면/.test(fullText))addSet('품목·유사어',['면바지','코튼바지','치노팬츠','코튼팬츠','캐주얼바지']);
    else addSet('품목·유사어',['바지','팬츠','면바지','치노팬츠','슬랙스']);

    addSet('핏·실루엣',kind==='슬랙스'
      ?['와이드슬랙스','세미와이드슬랙스','일자슬랙스','테이퍼드슬랙스','투턱슬랙스']
      :['와이드팬츠','일자바지','배럴팬츠','테이퍼드팬츠','조거팬츠']);

    addSet('허리·디테일',kind==='슬랙스'
      ?['밴딩슬랙스','히든밴딩슬랙스','스판슬랙스','핀턱슬랙스','허리밴딩슬랙스']
      :['밴딩바지','히든밴딩바지','밴딩팬츠','스판바지','허리밴딩바지']);

    if(isGimo||/코듀로이|골덴/.test(fullText))addSet('원단·계절',['기모바지','기모슬랙스','코듀로이바지','골덴바지','겨울바지']);
    else if(/냉감|쿨링|린넨|여름/.test(fullText))addSet('원단·계절',['냉감바지','쿨링바지','린넨바지','여름슬랙스','시원한바지']);
    else addSet('원단·계절',['면바지','스판바지','기모바지','봄가을바지','사계절슬랙스']);

    addSet('용도·스타일',['출근룩슬랙스','데일리바지','캐주얼팬츠','골프바지','정장바지']);
    addSet('성별 표기',sexShort
      ?[`${sexShort}${kind}`,`${sexFormal}${kind}`,`${sexShort}면바지`,`${sexFormal}면바지`,`${sexShort}팬츠`]
      :[`남자${kind}`,`여자${kind}`,`남성${kind}`,`여성${kind}`,'남녀공용팬츠']);
    if(sexShort){
      const core=/와이드/.test(fullText)?`와이드${kind}`:/밴딩/.test(fullText)?`밴딩${kind}`:isGimo?`기모${kind}`:`일자${kind}`;
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}면바지`,`${sexShort}밴딩바지`,`${sexShort}와이드팬츠`]);
    }
  }else if(kind==='청바지'){
    addSet('품목·유사어',['청바지','데님팬츠','데님바지','와이드데님','진']);
    addSet('핏 비교',['일자청바지','와이드청바지','스트레이트청바지','테이퍼드청바지','레귤러핏청바지']);
    addSet('트렌드·디테일',['배럴진','배럴팬츠','세미와이드청바지','밴딩청바지','스판청바지']);
    addSet('색상·워싱',['중청바지','연청바지','진청바지','흑청바지','생지데님']);
    addSet('계절·원단',isGimo?['기모청바지','겨울청바지','융기모청바지','스판청바지','밴딩청바지']:['스판청바지','면청바지','사계절청바지','여름청바지','얇은청바지']);
    addSet('성별 표기',sexShort?[`${sexShort}청바지`,`${sexFormal}청바지`,`${sexShort}데님팬츠`,`${sexFormal}데님팬츠`,`${sexShort}와이드청바지`]:['남자청바지','여자청바지','남성청바지','여성청바지','남녀공용청바지']);
    if(sexShort){
      const core=/배럴/.test(fullText)?'배럴진':/와이드/.test(fullText)?'와이드청바지':isGimo?'기모청바지':'일자청바지';
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}스트레이트청바지`,`${sexShort}스판청바지`,`${sexShort}밴딩청바지`]);
    }
  }else if(kind==='반바지'){
    addSet('품목·소재',['반바지','면반바지','코튼반바지','쇼츠','트레이닝반바지']);
    addSet('기장·핏',['버뮤다팬츠','5부반바지','4부반바지','와이드반바지','오버핏반바지']);
    addSet('허리·기능',['밴딩반바지','냉감반바지','쿨링반바지','린넨반바지','나일론반바지']);
    addSet('계절·용도',['여름반바지','데일리반바지','홈웨어반바지','운동반바지','휴양지반바지']);
    addSet('성별 표기',sexShort?[`${sexShort}반바지`,`${sexFormal}반바지`,`${sexShort}쇼츠`,`${sexShort}면반바지`,`${sexShort}버뮤다팬츠`]:['남자반바지','여자반바지','남성반바지','여성반바지','커플반바지']);
    if(sexShort){
      addSet('실전 롱테일',[`${sexShort}면반바지`,`${sexFormal}면반바지`,`${sexShort}5부반바지`,`${sexShort}밴딩반바지`,`${sexShort}여름반바지`]);
    }
  }else if(kind==='카라티'){
    addSet('품목·유사어',['카라티','폴로티','피케티','PK티셔츠','카라반팔티']);
    addSet('소매·계절',['반팔카라티','긴팔카라티','여름카라티','간절기카라티','쿨링카라티']);
    addSet('소재·디테일',['면카라티','피케카라티','니트카라티','지퍼카라티','무지카라티']);
    addSet('핏·용도',['오버핏카라티','레귤러카라티','골프카라티','출근룩카라티','데일리카라티']);
    addSet('성별 표기',sexShort?[`${sexShort}카라티`,`${sexFormal}카라티`,`${sexShort}폴로티`,`${sexShort}피케티`,`${sexShort}반팔카라티`]:['남자카라티','여자카라티','남성카라티','여성카라티','커플카라티']);
    if(sexShort){
      const core=isLongSleeve?'긴팔카라티':'반팔카라티';
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}면카라티`,`${sexShort}피케티`,`${sexShort}골프카라티`]);
    }
  }else if(kind==='티셔츠'){
    const sleeve=isLongSleeve?'긴팔티':isShortSleeve?'반팔티':'티셔츠';
    addSet('품목·소매',isLongSleeve
      ?['긴팔티','긴팔티셔츠','라운드긴팔티','기본긴팔티','이너티셔츠']
      :['반팔티','반팔티셔츠','면반팔티','무지반팔티','기본반팔티']);
    if(/냉감|쿨링/.test(fullText))addSet('소재·기능',['냉감티셔츠','쿨링티셔츠','쿨반팔티','기능성티셔츠','여름티셔츠']);
    else addSet('소재·기능',['코튼티셔츠','면티셔츠','면100티셔츠','헤비코튼티셔츠','무지티셔츠']);
    if(/헨리\s*넥/.test(fullText))addSet('넥라인 비교',['헨리넥티셔츠','헨리넥긴팔','헨리넥반팔','단추티셔츠','라운드티셔츠']);
    else addSet('넥라인 비교',['크루넥티셔츠','라운드티셔츠','브이넥티셔츠','모크넥티셔츠','무지티셔츠']);
    addSet('핏·실루엣',isLongSleeve
      ?['오버핏긴팔티','루즈핏긴팔티','슬림핏긴팔티','박시핏긴팔티','레이어드긴팔티']
      :['오버핏반팔티','루즈핏반팔티','머슬핏반팔티','슬림핏반팔티','박시핏반팔티']);
    addSet('계절·용도',['여름티셔츠','이너티셔츠','레이어드티셔츠','데일리반팔티','커플반팔티']);
    addSet('성별 표기',sexShort?[`${sexShort}티셔츠`,`${sexFormal}티셔츠`,`${sexShort}반팔티`,`${sexShort}긴팔티`,`${sexShort}무지티`]:['남자반팔티','여자반팔티','남녀공용반팔티','커플반팔티','남자긴팔티']);
    if(sexShort){
      addSet('실전 롱테일',[`${sexShort}${sleeve}`,`${sexFormal}${sleeve}`,`${sexShort}면티셔츠`,`${sexShort}오버핏${sleeve}`,`${sexShort}이너티`]);
    }
  }else if(kind==='가디건'){
    addSet('표기·품목',['가디건','카디건','니트가디건','봄가디건','가을가디건']);
    addSet('넥라인 비교',['라운드가디건','크루넥가디건','브이넥가디건','카라가디건','집업가디건']);
    addSet('소재 비교',['면가디건','코튼가디건','울가디건','캐시미어가디건','아크릴가디건']);
    addSet('핏·기장',isMale?['오버핏가디건','루즈핏가디건','세미오버가디건','기본가디건','롱가디건']:['오버핏가디건','루즈핏가디건','크롭가디건','숏가디건','롱가디건']);
    addSet('계절·용도',['간절기가디건','겨울가디건','여름가디건','냉방병가디건','출근룩가디건']);
    addSet('성별 표기',sexShort?[`${sexShort}가디건`,`${sexFormal}가디건`,`${sexShort}니트가디건`,`${sexFormal}니트가디건`,`${sexShort}카디건`]:['남자가디건','여자가디건','남성가디건','여성가디건','남녀공용가디건']);
    if(sexShort){
      const core=/브이\s*넥|v\s*넥/i.test(fullText)?'브이넥가디건':/울|캐시미어/.test(fullText)?'울가디건':'라운드가디건';
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}봄가디건`,`${sexShort}오버핏가디건`,`${sexShort}면가디건`]);
    }
  }else if(kind==='자켓'||kind==='코트'||kind==='점퍼'||kind==='바람막이'){
    if(kind==='바람막이')addSet('품목·유사어',['바람막이','윈드브레이커','경량바람막이','바람막이점퍼','나일론점퍼']);
    else if(kind==='코트')addSet('품목·유사어',['코트','울코트','발마칸코트','맥코트','트렌치코트']);
    else if(kind==='점퍼')addSet('품목·유사어',['점퍼','블루종','항공점퍼','야상점퍼','간절기점퍼']);
    else addSet('품목·유사어',['자켓','재킷','블루종자켓','트러커자켓','캐주얼자켓']);

    if(/레더|가죽|신세틱/.test(fullText))addSet('소재·스타일',['레더자켓','신세틱레더자켓','가죽자켓','라이더자켓','블루종자켓']);
    else if(/스웨이드/.test(fullText))addSet('소재·스타일',['스웨이드자켓','테일러드자켓','블루종자켓','트러커자켓','가을자켓']);
    else if(kind==='코트')addSet('소재·디자인',['울코트','캐시미어코트','하프코트','롱코트','싱글코트']);
    else if(kind==='바람막이')addSet('기능·디테일',['후드바람막이','생활방수바람막이','투웨이바람막이','초경량바람막이','등산바람막이']);
    else addSet('소재·스타일',['면자켓','나일론자켓','코듀로이자켓','데님자켓','셔켓']);

    addSet('핏·기장',kind==='코트'
      ?['오버핏코트','롱코트','하프코트','숏코트','루즈핏코트']
      :[`오버핏${kind}`,`루즈핏${kind}`,`크롭${kind}`,`숏${kind}`,`세미오버${kind}`].filter(k=>!(isMale&&k.includes('크롭'))));
    addSet('계절·용도',['간절기아우터','봄아우터','가을아우터','겨울아우터',`데일리${kind}`]);
    addSet('성별 표기',sexShort
      ?[`${sexShort}${kind}`,`${sexFormal}${kind}`,kind==='자켓'?`${sexShort}재킷`:`${sexShort}아우터`,`${sexShort}간절기아우터`,`${sexFormal}아우터`]
      :[`남자${kind}`,`여자${kind}`,`남성${kind}`,`여성${kind}`,`남녀공용${kind}`]);
    if(sexShort){
      const core=/레더|가죽/.test(fullText)?'레더자켓':/스웨이드/.test(fullText)?'스웨이드자켓':/발마칸/.test(fullText)?'발마칸코트':kind;
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}가을${kind}`,`${sexShort}봄${kind}`,`${sexShort}오버핏${kind}`]);
    }
  }else if(kind==='셔츠'||kind==='블라우스'){
    addSet('품목·유사어',kind==='블라우스'
      ?['블라우스','셔츠블라우스','여성셔츠','오피스룩블라우스','긴팔블라우스']
      :['셔츠','남방','긴팔셔츠','캐주얼셔츠','데일리셔츠']);
    addSet('소재 비교',['옥스포드셔츠','린넨셔츠','포플린셔츠','면셔츠','코튼셔츠']);
    addSet('패턴·디테일',['무지셔츠','솔리드셔츠','스트라이프셔츠','체크셔츠','오버셔츠']);
    addSet('핏·실루엣',['오버핏셔츠','루즈핏셔츠','세미오버셔츠','정핏셔츠','박시셔츠']);
    addSet('계절·용도',['봄셔츠','가을셔츠','여름셔츠','출근룩셔츠','레이어드셔츠']);
    addSet('성별 표기',sexShort
      ?[`${sexShort}${kind}`,`${sexFormal}${kind}`,`${sexShort}남방`,`${sexShort}옥스포드셔츠`,`${sexShort}면셔츠`]
      :['남자셔츠','여자셔츠','남성셔츠','여성셔츠','커플셔츠']);
    if(sexShort){
      const core=/옥스포드/.test(fullText)?'옥스포드셔츠':/린넨/.test(fullText)?'린넨셔츠':/포플린/.test(fullText)?'포플린셔츠':'면셔츠';
      addSet('실전 롱테일',[`${sexShort}${core}`,`${sexFormal}${core}`,`${sexShort}오버핏셔츠`,`${sexShort}무지셔츠`,`${sexShort}긴팔셔츠`]);
    }
  }else if(kind==='원피스'||kind==='스커트'){
    if(kind==='스커트'){
      addSet('품목·기장',['스커트','치마','미디스커트','롱스커트','미니스커트']);
      addSet('핏·실루엣',['A라인스커트','H라인스커트','플레어스커트','플리츠스커트','밴딩스커트']);
      addSet('소재 비교',['면스커트','데님스커트','코듀로이스커트','니트스커트','린넨스커트']);
      addSet('계절·용도',['봄스커트','가을스커트','겨울스커트','출근룩스커트','데일리스커트']);
      addSet('성별·롱테일',['여자롱스커트','여성롱스커트','여자미디스커트','여자밴딩스커트','여자H라인스커트']);
    }else{
      addSet('품목·기장',['원피스','미디원피스','롱원피스','셔츠원피스','니트원피스']);
      addSet('디자인·넥',['셔츠형원피스','셔츠원피스','카라원피스','브이넥원피스','라운드원피스']);
      addSet('핏·실루엣',['A라인원피스','루즈핏원피스','허리밴딩원피스','플레어원피스','H라인원피스']);
      addSet('계절·용도',['봄원피스','가을원피스','하객원피스','출근룩원피스','데일리원피스']);
      addSet('성별·롱테일',['여자롱원피스','여성롱원피스','여자셔츠원피스','여자미디원피스','여자출근룩원피스']);
    }
  }else if(kind==='레깅스'){
    addSet('품목·유사어',['지워머','발열내의','발열레깅스','겨울내복','기모레깅스']);
    addSet('원단·기능',['히트텍','발열내복','기모내의','보온내의','얇은내복']);
    addSet('부위·구성',['내의세트','발열티','발열내의상의','발열내의하의','기모타이즈']);
    addSet('성별 표기',sexShort?[`${sexShort}발열내의`,`${sexFormal}발열내의`,`${sexShort}내복`,`${sexShort}기모레깅스`,`${sexShort}지워머`]:['남자발열내의','여자발열내의','남성내복','여성내복','남녀공용발열내의']);
    addSet('계절·용도',['겨울내의','한파내복','등산내복','군인내복','스키내복']);
  }else if(kind){
    addSet('성별·품목',sexShort?[`${sexShort}${kind}`,`${sexFormal}${kind}`,kind,`데일리${kind}`,`오버핏${kind}`]:[`남자${kind}`,`여자${kind}`,`남성${kind}`,`여성${kind}`,kind]);
  }

  // 세트가 너무 적으면 기본 성별/품목 세트 보강
  if(!sets.length&&kind){
    addSet('기본 비교',[sexShort?`${sexShort}${kind}`:'',sexFormal?`${sexFormal}${kind}`:'',kind].filter(Boolean));
  }

  const trimmedSets=sets.slice(0,8).map(({sig,...rest})=>rest);
  return {
    sets:trimmedSets,
    keywords:trimmedSets[0]?.keywords||[],
    category,
    kind,
    style:String(product.style||'').trim(),
    gender:sex,
    label:`${product.style||''} ${product.rawName||product.name||''}`.trim(),
  };
}

// 기존 호환 유지
export function buildProductCompareKeywords(product){
  return buildProductCompareSets(product);
}

const KNOWN_NAVER_CAT_ROOTS=/^(?:패션의류|패션잡화|여성의류|남성의류|여성언더웨어\/잠옷|남성언더웨어\/잠옷|언더웨어\/잠옷|스포츠\/레저|출산\/육아|화장품\/미용|디지털\/가전|가구\/인테리어|생활\/건강|식품|여가\/생활편의|도서|면세점)(?=\s*>)/;

function normalizeCatBreadcrumb(raw){
  let s=String(raw||'')
    .replace(/[\u200B-\u200D\uFEFF]/g,'')
    .replace(/^\s*(?:\d+\s*(?:위|순위|\.)\s*|대표\s*카테고리\s*[:：]?\s*|카테고리\s*[:：]?\s*|[•·▪■▶\-]+)\s*/i,'')
    .replace(/\s*[>›»→]\s*/g,' > ')
    .replace(/\s+/g,' ')
    .trim();
  // 뒤쪽 괄호/퍼센트/건수 제거
  s=s.replace(/\s*[\(\[\|:]?\s*\d+(?:\.\d+)?\s*%.*$/,'').trim();
  s=s.replace(/\s*[\(\[]\s*[\d,]+\s*개?\s*[\)\]]\s*$/,'').trim();
  s=s.replace(/\s*>\s*$/,'').trim();
  const parts=s.split(/\s*>\s*/).map(p=>p.trim()).filter(Boolean);
  if(parts.length<2||parts.length>5)return '';
  const joined=parts.join(' > ');
  if(!KNOWN_NAVER_CAT_ROOTS.test(joined))return '';
  if(joined.length>90)return '';
  return compactCategoryPath(joined);
}

/**
 * 아이템스카우트 확장 프로그램 / 판다랭크 / 네이버 쇼핑 페이지 텍스트에서
 * 카테고리 경로와 점유율(%) 분포를 자동 추출합니다.
 */
export function parseCategoryDistributionText(rawText){
  const text=String(rawText||'').replace(/\r\n?/g,'\n');
  if(!text.trim())return {ok:false,primary:'',percent:null,secondary:'',items:[],sourceType:'none'};

  const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
  const found=new Map();

  const addEntry=(pathStr,pct)=>{
    const clean=normalizeCatBreadcrumb(pathStr);
    if(!clean)return;
    const num=Number(pct);
    const validPct=Number.isFinite(num)&&num>0&&num<=100?Math.round(num):null;
    const prev=found.get(clean);
    if(!prev||(validPct!==null&&(prev.percent===null||validPct>prev.percent))){
      found.set(clean,{path:clean,percent:validPct});
    }
  };

  // 1) 한 줄에 카테고리 + %가 함께 있는 경우 (복수 항목 한 줄 포함)
  const inlineRe=/((?:패션의류|패션잡화|여성의류|남성의류|여성언더웨어\/잠옷|남성언더웨어\/잠옷|언더웨어\/잠옷|스포츠\/레저|출산\/육아|화장품\/미용|디지털\/가전|가구\/인테리어|생활\/건강|식품|여가\/생활편의)(?:\s*[>›»→]\s*[가-힣A-Za-z0-9\/&·\s]{1,24}){1,4})\s*[\(\[\s:\-|]*(\d{1,3}(?:\.\d+)?)\s*%/g;
  for(const line of lines){
    let matchedInline=false;
    for(const m of line.matchAll(inlineRe)){
      matchedInline=true;
      addEntry(m[1],m[2]);
    }
    if(matchedInline)continue;

    // 2) 줄 자체가 카테고리 경로이고, 다음 1~2줄에 퍼센트만 따로 나오는 경우
    const pathOnlyRe=/((?:패션의류|패션잡화|여성의류|남성의류|여성언더웨어\/잠옷|남성언더웨어\/잠옷|언더웨어\/잠옷|스포츠\/레저|출산\/육아|화장품\/미용|디지털\/가전|가구\/인테리어|생활\/건강|식품|여가\/생활편의)(?:\s*[>›»→]\s*[가-힣A-Za-z0-9\/&·\s]{1,24}){1,4})/;
    const pm=line.match(pathOnlyRe);
    if(pm){
      const idx=lines.indexOf(line);
      let pct=null;
      for(let offset=1;offset<=2&&idx+offset<lines.length;offset++){
        const nxt=lines[idx+offset];
        const pctM=nxt.match(/^[\(\[\s]*(\d{1,3}(?:\.\d+)?)\s*%[\)\]\s]*$/);
        if(pctM){pct=pctM[1];break;}
        if(pathOnlyRe.test(nxt))break;
      }
      if(pct!==null){
        addEntry(pm[1],pct);
      }
    }
  }

  // 퍼센트가 하나도 없는 단일/복수 경로 붙여넣기도 1순위 경로는 인식
  if(!found.size){
    const pathOnlyRe=/((?:패션의류|패션잡화|여성의류|남성의류|여성언더웨어\/잠옷|남성언더웨어\/잠옷|언더웨어\/잠옷|스포츠\/레저|출산\/육아|화장품\/미용|디지털\/가전|가구\/인테리어|생활\/건강|식품|여가\/생활편의)(?:\s*[>›»→]\s*[가-힣A-Za-z0-9\/&·\s]{1,24}){1,4})/g;
    const rawPaths=[];
    for(const line of lines){
      for(const m of line.matchAll(pathOnlyRe)){
        const clean=normalizeCatBreadcrumb(m[1]);
        if(clean)rawPaths.push(clean);
      }
    }
    if(rawPaths.length>=3){
      return aggregateShopCategoryPaths(rawPaths);
    }
    if(rawPaths.length>=1){
      const uniq=[...new Set(rawPaths)];
      return {
        ok:true,
        primary:uniq[0],
        percent:null,
        secondary:uniq[1]||'',
        items:uniq.map(p=>({path:p,percent:null})),
        sourceType:'path-only',
      };
    }
    return {ok:false,primary:'',percent:null,secondary:'',items:[],sourceType:'none'};
  }

  const items=[...found.values()].sort((a,b)=>(b.percent??-1)-(a.percent??-1));
  const top=items[0];
  const second=items[1]||null;
  return {
    ok:true,
    primary:top.path,
    percent:top.percent,
    secondary:second?`${second.path}${second.percent!==null?` ${second.percent}%`:''}`:'',
    items,
    sourceType:'percentage-text',
  };
}

/**
 * 네이버 쇼핑 상위 노출 상품들의 카테고리 경로 목록을 빈도 집계해 대표·2순위 비율(%)을 산출합니다.
 */
export function aggregateShopCategoryPaths(paths){
  const counts=new Map();
  let total=0;
  for(const raw of (paths||[])){
    const clean=normalizeCatBreadcrumb(raw);
    if(!clean)continue;
    counts.set(clean,(counts.get(clean)||0)+1);
    total++;
  }
  if(total<3){
    return {ok:false,primary:'',percent:null,secondary:'',sampleCount:total,items:[],sourceType:'none'};
  }
  const items=[...counts.entries()]
    .map(([p,c])=>({path:p,count:c,percent:Math.max(1,Math.round((c/total)*100))}))
    .sort((a,b)=>b.count-a.count);
  const top=items[0];
  const second=items[1]||null;
  return {
    ok:true,
    primary:top.path,
    percent:top.percent,
    secondary:second?`${second.path} ${second.percent}%`:'',
    sampleCount:total,
    items,
    sourceType:'naver-shop-items',
  };
}

export function detectNaverShopBlockReason(url,bodyText){
  const u=String(url||'').toLowerCase();
  const t=String(bodyText||'');
  if(/nid\.naver\.com\/nidlogin|accounts\.naver\.com/.test(u))return 'login';
  if(/자동입력\s*방지|보안\s*문자|captcha|비정상적인\s*접근|일시적으로\s*제한|쇼핑\s*서비스\s*접속이\s*일시적으로/.test(t)){
    return 'captcha';
  }
  return '';
}

export function parseItemscoutKeywordMetrics(bodyText){
  const text=String(bodyText||'').replace(/\r\n?/g,'\n');
  let itemCount=null;
  let competitionRatio=null;
  const prodM=text.match(/(?:총\s*)?상품수[\s:：\n]{1,12}([\d,]+)\s*개?/);
  if(prodM){
    const n=Number(prodM[1].replace(/,/g,''));
    if(Number.isFinite(n)&&n>=0)itemCount=Math.round(n);
  }
  const compM=text.match(/경쟁\s*강도[\s:：\n]{1,12}(\d+(?:\.\d+)?)/);
  if(compM){
    const r=Number(compM[1]);
    if(Number.isFinite(r)&&r>=0&&r<=100000)competitionRatio=Math.round(r*100)/100;
  }
  return {itemCount,competitionRatio};
}

/**
 * 상품등록기 전용 크롬의 itemscout.io 키워드분석 페이지에서
 * 대표 카테고리·비율(%)·2순위 카테고리·상품수·경쟁강도를 직접 읽어옵니다.
 * 로그인 필요 또는 보안문자 감지 시 절대 우회하지 않고 즉시 중단·안내합니다.
 */
export async function inspectItemscoutCategoryViaChrome({keyword,dataRoot,log=()=>{}}={}){
  const clean=String(keyword||'').trim();
  if(!clean)throw Error('확인할 키워드를 입력해 주세요.');
  if(!dataRoot)throw Error('전용 크롬 프로필 경로를 찾을 수 없습니다.');

  const entryUrl='https://itemscout.io/keyword';
  const auto=new BrowserAutomation(dataRoot,log);
  let page=null;
  let shouldCloseTab=false;

  try{
    await auto.connectChrome(entryUrl,{restoreLastSession:true});
    const ctx=auto.context;
    if(!ctx)throw Error('전용 크롬 컨텍스트 연결에 실패했습니다.');

    page=await ctx.newPage();
    shouldCloseTab=true;
    await page.goto(entryUrl,{waitUntil:'domcontentloaded',timeout:15000});

    const input=page.locator('input[placeholder*="검색어"]').first();
    await input.waitFor({state:'visible',timeout:10000});
    await input.click();
    await input.fill('');
    await input.type(clean,{delay:30});
    await page.waitForTimeout(200);

    const searchBtn=page.locator('button').filter({hasText:/^검색$/}).first();
    if(await searchBtn.count()){
      await searchBtn.click();
    }else{
      await input.press('Enter');
    }

    let parsed=null;
    let metrics={itemCount:null,competitionRatio:null};
    let blocked='';
    let finalUrl='';

    for(let attempt=0;attempt<14;attempt++){
      await page.waitForTimeout(500);
      const snap=await page.evaluate(()=>({
        url:location.href,
        bodyText:(document.body?.innerText||'').slice(0,18000),
      })).catch(()=>null);
      if(!snap)continue;
      finalUrl=snap.url;

      if(/\/signin\b|\/login\b/i.test(snap.url)||(/카카오\s*로그인/.test(snap.bodyText)&&/이메일\s*로그인/.test(snap.bodyText))){
        blocked='login';
        break;
      }
      if(/자동입력\s*방지|보안\s*문자|captcha|비정상적인\s*접근/i.test(snap.bodyText)){
        blocked='captcha';
        break;
      }

      if(/\/keyword\/\d+/.test(snap.url)){
        const p=parseCategoryDistributionText(snap.bodyText);
        metrics=parseItemscoutKeywordMetrics(snap.bodyText);
        if(p.ok&&(p.percent!==null||attempt>=5)){
          parsed=p;
          break;
        }
      }
    }

    if(blocked==='login'){
      shouldCloseTab=false;
      await page.bringToFront().catch(()=>{});
      return {
        ok:false,
        blocked:'login',
        sourceType:'itemscout-web',
        error:'전용 크롬의 itemscout.io 웹 로그인이 필요합니다. 전용 크롬에 열린 로그인 창에서 1회 로그인(로그인 유지 체크)하신 뒤 다시 [🔎 실측 확인]을 눌러 주세요.',
      };
    }
    if(blocked==='captcha'){
      shouldCloseTab=false;
      return {
        ok:false,
        blocked:'captcha',
        sourceType:'itemscout-web',
        error:'아이템스카우트 보안문자/접속 제한이 표시되어 자동 확인을 중단했습니다. 직접 확인 후 [수정] 창의 붙여넣기 칸을 이용해 주세요.',
      };
    }
    if(parsed?.ok){
      const extraParts=[];
      if(metrics.itemCount!==null)extraParts.push(`상품수 ${metrics.itemCount.toLocaleString()}개`);
      if(metrics.competitionRatio!==null)extraParts.push(`경쟁강도 ${metrics.competitionRatio}`);
      return {
        ok:true,
        ...parsed,
        sourceType:'itemscout-web',
        sourceUrl:finalUrl,
        itemCount:metrics.itemCount,
        competitionRatio:metrics.competitionRatio,
        note:`itemscout.io 실측${extraParts.length?` · ${extraParts.join(' · ')}`:''}`,
      };
    }

    shouldCloseTab=false;
    return {
      ok:false,
      blocked:'not-found',
      sourceType:'itemscout-web',
      sourceUrl:finalUrl,
      error:'itemscout.io에서 카테고리 분포 수치를 읽지 못했습니다. 열린 전용 크롬 탭의 화면을 확인하거나, 텍스트를 복사해 [수정] 창에 붙여넣어 주세요.',
    };
  }finally{
    if(shouldCloseTab&&page){
      await page.close().catch(()=>{});
    }
    await auto.releaseConnection();
  }
}

export async function detectItemscoutExtensionInProfile(dataRoot){
  if(!dataRoot)return {installed:false,extensionName:''};
  const extDir=path.join(dataRoot,'browser-profile-chrome-v2','Default','Extensions');
  try{
    const ids=await readdir(extDir);
    for(const id of ids){
      const idPath=path.join(extDir,id);
      const vers=await readdir(idPath).catch(()=>[]);
      for(const ver of vers){
        const raw=await readFile(path.join(idPath,ver,'manifest.json'),'utf8').catch(()=>'');
        if(!raw)continue;
        if(/itemscout|아이템스카우트/i.test(raw)){
          let name='아이템스카우트';
          try{const m=JSON.parse(raw);if(m?.name&&!/^__MSG_/.test(m.name))name=m.name;}catch{}
          return {installed:true,extensionName:name,extensionId:id};
        }
      }
    }
  }catch{}
  return {installed:false,extensionName:''};
}

/**
 * 상품등록기 전용 크롬으로 네이버 쇼핑 검색 페이지를 열어
 * 아이템스카우트 확장 프로그램(1순위) 또는 네이버 쇼핑 상위 상품 카테고리(2순위)를 실측 확인합니다.
 * 보안문자·로그인 차단 시 절대 우회하지 않고 즉시 중단·안내합니다.
 */
export async function inspectNaverShopCategoryViaChrome({keyword,dataRoot,log=()=>{}}={}){
  const clean=String(keyword||'').trim();
  if(!clean)throw Error('확인할 키워드를 입력해 주세요.');
  if(!dataRoot)throw Error('전용 크롬 프로필 경로를 찾을 수 없습니다.');

  const extInfo=await detectItemscoutExtensionInProfile(dataRoot);
  const targetUrl=`https://search.shopping.naver.com/search/all?query=${encodeURIComponent(clean)}`;
  const auto=new BrowserAutomation(dataRoot,log);
  let page=null;
  let shouldCloseTab=false;

  try{
    await auto.connectChrome(targetUrl,{restoreLastSession:true});
    const ctx=auto.context;
    if(!ctx)throw Error('전용 크롬 컨텍스트 연결에 실패했습니다.');

    // 기존 탭이 이미 같은 URL을 열었는지 확인하고, 아니면 임시 새 탭에서 조회
    const existing=ctx.pages().find(p=>p.url().includes(`query=${encodeURIComponent(clean)}`));
    if(existing){
      page=existing;
    }else{
      page=await ctx.newPage();
      shouldCloseTab=true;
      await page.goto(targetUrl,{waitUntil:'domcontentloaded',timeout:15000});
    }

    // 페이지 및 아이템스카우트 확장 위젯 렌더링 대기 (최대 4.5초, 500ms 폴링)
    let bestExtParsed=null;
    let bestShopItems=null;
    let blocked='';

    for(let attempt=0;attempt<9;attempt++){
      await page.waitForTimeout(500);
      const snapshot=await page.evaluate(()=>{
        const extChunks=[];
        const itemPaths=[];
        const collectFromRoot=(root,inExt=false)=>{
          if(!root)return;
          const all=root.querySelectorAll('*');
          for(const el of all){
            const tag=(el.tagName||'').toLowerCase();
            if(tag==='script'||tag==='style'||tag==='noscript')continue;
            const idCls=`${el.id||''} ${typeof el.className==='string'?el.className:''}`.toLowerCase();
            const isExtNode=inExt||/itemscout|item-scout|is-ext|scout/.test(idCls);
            if(isExtNode&&!inExt){
              const txt=(el.innerText||el.textContent||'').trim();
              if(txt&&txt.length<4000)extChunks.push(txt);
            }
            if(el.shadowRoot){
              const sTxt=(el.shadowRoot.textContent||'').trim();
              if(sTxt&&(isExtNode||/아이템스카우트|itemscout|대표\s*카테고리|카테고리/i.test(sTxt))){
                extChunks.push(sTxt.slice(0,4000));
              }
              collectFromRoot(el.shadowRoot,isExtNode);
            }
          }
        };
        collectFromRoot(document,false);

        // 네이버 쇼핑 상품 카드의 카테고리 브레드크럼 수집
        const catNodes=document.querySelectorAll('[class*="depth"], [class*="category"], [data-testid*="category"]');
        for(const node of catNodes){
          const txt=(node.innerText||'').replace(/\s*\n\s*/g,' > ').replace(/\s+/g,' ').trim();
          if(txt.includes('>')&&txt.length>=5&&txt.length<=90){
            itemPaths.push(txt);
          }
        }

        const bodyText=(document.body?.innerText||'').slice(0,15000);
        return {
          url:location.href,
          bodyText,
          extText:extChunks.join('\n'),
          itemPaths:itemPaths.slice(0,80),
        };
      }).catch(()=>null);

      if(!snapshot)continue;
      blocked=detectNaverShopBlockReason(snapshot.url,snapshot.bodyText);
      if(blocked)break;

      const extParsed=snapshot.extText?parseCategoryDistributionText(snapshot.extText):null;
      if(extParsed?.ok&&extParsed.percent!==null){
        bestExtParsed={...extParsed,sourceType:'itemscout-extension'};
        break;
      }
      const bodyParsed=parseCategoryDistributionText(snapshot.bodyText);
      if(bodyParsed?.ok&&bodyParsed.sourceType==='percentage-text'){
        bestExtParsed={...bodyParsed,sourceType:extInfo.installed?'itemscout-extension':'page-percentage'};
        break;
      }
      if(!bestShopItems&&snapshot.itemPaths.length>=3){
        const agg=aggregateShopCategoryPaths(snapshot.itemPaths);
        if(agg.ok)bestShopItems=agg;
      }
      // 확장이 설치돼 있지 않고 상위 상품 카테고리가 충분히 잡혔으면 2초 후 종료
      if(!extInfo.installed&&bestShopItems&&attempt>=3)break;
    }

    if(blocked==='captcha'){
      shouldCloseTab=false; // 사용자가 전용 크롬에서 직접 확인할 수 있게 유지
      return {
        ok:false,
        blocked:'captcha',
        extensionInstalled:extInfo.installed,
        error:'네이버 쇼핑 보안문자(접속 제한)가 표시되어 자동 확인을 중단했습니다. 일반 크롬 [N 네이버 쇼핑 ↗]에서 확인 후 [수정] 창의 붙여넣기 칸을 이용해 주세요.',
      };
    }
    if(blocked==='login'){
      shouldCloseTab=false;
      return {
        ok:false,
        blocked:'login',
        extensionInstalled:extInfo.installed,
        error:'네이버 로그인이 필요합니다. 전용 크롬에서 로그인하거나 일반 크롬 [N 네이버 쇼핑 ↗]에서 확인해 주세요.',
      };
    }

    if(bestExtParsed){
      return {
        ok:true,
        ...bestExtParsed,
        extensionInstalled:extInfo.installed,
        note:bestExtParsed.sourceType==='itemscout-extension'
          ?'전용 크롬 아이템스카우트 확장 실측'
          :'네이버 쇼핑 화면 비율 실측',
      };
    }
    if(bestShopItems){
      return {
        ok:true,
        ...bestShopItems,
        extensionInstalled:extInfo.installed,
        note:extInfo.installed
          ?`확장 비율 미노출 — 네이버 쇼핑 상위 ${bestShopItems.sampleCount}개 상품 카테고리 집계`
          :`전용 크롬에 아이템스카우트 확장 미설치 — 네이버 쇼핑 상위 ${bestShopItems.sampleCount}개 상품 카테고리 집계`,
      };
    }

    shouldCloseTab=false;
    return {
      ok:false,
      blocked:'not-found',
      extensionInstalled:extInfo.installed,
      error:extInfo.installed
        ?'전용 크롬에서 아이템스카우트 카테고리 수치를 읽지 못했습니다. 열린 전용 크롬 탭에서 확장 로그인 상태를 확인하거나, 텍스트를 복사해 [수정] 창에 붙여넣어 주세요.'
        :'전용 크롬에 아이템스카우트 확장이 아직 설치되어 있지 않습니다. 전용 크롬에 1회 설치하시거나, 일반 크롬 [N 네이버 쇼핑 ↗]에서 카테고리 텍스트를 복사해 [수정] 창에 붙여넣어 주세요.',
    };
  }finally{
    if(shouldCloseTab&&page){
      await page.close().catch(()=>{});
    }
    await auto.releaseConnection();
  }
}
