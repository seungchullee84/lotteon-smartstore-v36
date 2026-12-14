import {readFileSync} from 'node:fs';
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {hasSearchAdCredentials,scoreKeywordOpportunity} from './naver-searchad.mjs';
import {hasShoppingInsightCredentials} from './naver-shopping.mjs';
import {detectKind} from './lotte-seo.mjs';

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

// 현재 상품등록기에서 작업 중인 상품의 핵심 비교 키워드 3~5개 자동 생성
export function buildProductCompareKeywords(product){
  if(!product||(!product.rawName&&!product.name))return {keywords:[],category:'50000000',label:''};
  const rawText=[product.rawName,product.name,product.material,product.officialDescription].filter(Boolean).join(' ');
  const titleText=[product.rawName,product.name].filter(Boolean).join(' ');
  const kind=detectKind(product);
  const sex=String(product.gender||'').trim();
  const sexShort=sex==='남성'?'남자':sex==='여성'?'여자':'';
  const category=sex==='남성'?'50000169':sex==='여성'?'50000167':'50000000';

  const out=[];
  const push=(kw)=>{
    const clean=String(kw||'').replace(/\s+/g,'').trim();
    if(!clean||clean.length<2||clean.length>20)return;
    if(!out.includes(clean)&&out.length<5)out.push(clean);
  };

  // 1) 원본에 대립/치환 비교 가치가 높은 쌍이 있으면 최우선 배치
  if(/크루\s*넥|라운드/.test(titleText)&&kind){
    push(`크루넥${kind}`);
    push(`라운드${kind}`);
  }
  if(/목\s*넥|모크\s*넥|하이\s*넥/.test(titleText)&&kind){
    if(['패딩','점퍼','자켓','베스트','바람막이'].includes(kind)){
      push(`목넥${kind}`);
      push(`하이넥${kind}`);
    }else{
      push(`목넥${kind}`);
      push(`모크넥${kind}`);
      push(`반목${kind}`);
    }
  }
  if(/하프\s*집|반집업/.test(titleText)&&kind){
    push(`하프집업${kind}`);
    push(`반집업${kind}`);
  }
  if(/코튼/.test(titleText)&&['바지','반바지','니트','가디건','티셔츠'].includes(kind)){
    push(`코튼${kind}`);
    push(`면${kind}`);
  }
  if(/케이블|꽈배기/.test(rawText)&&kind==='니트'){
    push('케이블니트');
    push('꽈배기니트');
  }

  // 2) 품목별 실전 대표 비교 조합 보강
  if(kind==='베스트'){
    if(/경량/.test(rawText)){push('경량베스트');push('경량조끼');}
    if(/패딩|충전재|다운|푸퍼/.test(rawText)){push('패딩조끼');push('패딩베스트');}
    if(sexShort)push(`${sexShort}경량조끼`);
    push('조끼');
  }else if(kind==='패딩'){
    if(/경량/.test(rawText))push('경량패딩');
    if(/푸퍼/.test(rawText)){push('푸퍼패딩');push('숏패딩');}
    if(sexShort)push(`${sexShort}패딩`);
    push('패딩점퍼');
  }else if(kind==='니트'){
    if(/울|캐시미어|메리노/.test(rawText))push('울니트');
    if(/브이넥/.test(rawText))push('브이넥니트');
    if(sexShort)push(`${sexShort}니트`);
    push('라운드니트');
    push('스웨터');
  }else if(kind==='바지'||kind==='슬랙스'){
    if(/치노/.test(rawText))push('치노팬츠');
    if(/밴딩/.test(rawText))push(kind==='슬랙스'?'밴딩슬랙스':'밴딩바지');
    if(/와이드/.test(rawText))push(kind==='슬랙스'?'와이드슬랙스':'와이드팬츠');
    if(/기모/.test(rawText))push('기모바지');
    if(sexShort)push(`${sexShort}${kind}`);
    push(kind==='슬랙스'?'슬랙스':'면바지');
  }else if(kind==='청바지'){
    if(/와이드/.test(rawText))push('와이드청바지');
    if(/배럴/.test(rawText))push('배럴진');
    if(/스트레이트|레귤러/.test(rawText)){push('일자청바지');push('스트레이트청바지');}
    if(sexShort)push(`${sexShort}청바지`);
    push('데님팬츠');
  }else if(kind==='맨투맨'||kind==='후드티'){
    if(/기모/.test(rawText))push(`기모${kind}`);
    else push(kind==='맨투맨'?'쭈리맨투맨':`봄${kind}`);
    if(sexShort)push(`${sexShort}${kind}`);
    push(kind);
  }else if(kind){
    if(/린넨|리넨/.test(rawText))push(`린넨${kind}`);
    if(/냉감|쿨링/.test(rawText))push(`냉감${kind}`);
    if(/반팔/.test(rawText))push(`반팔${kind}`);
    if(/발마칸/.test(rawText))push('발마칸코트');
    if(/스웨이드/.test(rawText))push('스웨이드자켓');
    if(/레더|가죽/.test(rawText)){push('레더자켓');push('가죽자켓');}
    if(sexShort)push(`${sexShort}${kind}`);
    push(kind);
  }

  return {
    keywords:out.slice(0,5),
    category,
    label:`${product.style||''} ${product.rawName||product.name||''}`.trim(),
  };
}
