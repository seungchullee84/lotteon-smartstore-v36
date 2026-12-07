import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';

export const NAVER_SHOPPING_INSIGHT_URL='https://naverapihub.apigw.ntruss.com/shopping/v1/category/keywords';
export const DEFAULT_CACHE_TTL_MS=14*24*60*60*1000; // 14일 캐시 유지
const MAX_CACHE_ENTRIES=5000;

// NAVER API HUB 쇼핑 인사이트 실측 검증 완료 카테고리 코드
export const SHOPPING_CATEGORY_CODES={
  WOMEN:'50000167',     // 패션의류 > 여성의류
  MEN:'50000169',       // 패션의류 > 남성의류
  APPAREL:'50000000',   // 패션의류 전체
  ACCESSORY:'50000001', // 패션잡화 (벨트·머플러 등)
};

const ACCESSORY_KINDS=new Set(['벨트','머플러']);

function stripBom(text){
  return String(text||'').replace(/^\uFEFF/,'');
}

export function normalizeShoppingKeyword(value){
  return String(value||'').replace(/\s+/g,'').trim();
}

export function hasShoppingInsightCredentials(creds){
  return !!(creds?.clientId&&creds?.clientSecret);
}

export function resolveShoppingCategory(product,kind=''){
  if(ACCESSORY_KINDS.has(kind)){
    return {code:SHOPPING_CATEGORY_CODES.ACCESSORY,label:'패션잡화'};
  }
  if(product?.gender==='여성'){
    return {code:SHOPPING_CATEGORY_CODES.WOMEN,label:'여성의류'};
  }
  if(product?.gender==='남성'){
    return {code:SHOPPING_CATEGORY_CODES.MEN,label:'남성의류'};
  }
  return {code:SHOPPING_CATEGORY_CODES.APPAREL,label:'패션의류'};
}

export function insightPeriod(now=new Date()){
  const end=new Date(now.getTime()-86400000); // 어제까지 (미래 날짜 오류 방지)
  const start=new Date(end.getTime()-28*86400000); // 최근 4주
  return {
    startDate:start.toISOString().slice(0,10),
    endDate:end.toISOString().slice(0,10),
    timeUnit:'week',
  };
}

function sumRatios(points){
  if(!Array.isArray(points)||!points.length)return 0;
  return points.reduce((acc,p)=>acc+(Number(p?.ratio)||0),0);
}

export function evaluateInsightScore({sum,anchorSum,category,categoryLabel}){
  const roundedSum=Math.round(sum*10)/10;
  if(anchorSum>0){
    const ratio=sum/anchorSum;
    const status=sum<=0||ratio<0.02?'excluded':ratio>=0.15?'verified':'mixed';
    return {
      status,
      clickSum:roundedSum,
      relativeScore:Math.round(ratio*1000)/1000,
      category,
      categoryLabel,
    };
  }
  const status=sum>0?'verified':'unverified';
  return {
    status,
    clickSum:roundedSum,
    relativeScore:sum>0?1:0,
    category,
    categoryLabel,
  };
}

export function createShoppingInsightClient({
  dataRoot='',
  fetchImpl=fetch,
  clock=()=>Date.now(),
  cacheTtlMs=DEFAULT_CACHE_TTL_MS,
}={}){
  const cacheFile=dataRoot?path.join(dataRoot,'naver-shopping-insight-cache.json'):'';
  const entries=new Map();
  let loaded=false;
  let updatedAt='';
  let writeChain=Promise.resolve();

  function cacheKeyFor(categoryCode,keyword){
    return `${categoryCode}|${normalizeShoppingKeyword(keyword)}`;
  }

  async function ensureLoaded(){
    if(loaded)return;
    loaded=true;
    if(!cacheFile)return;
    try{
      const raw=stripBom(await readFile(cacheFile,'utf8'));
      const parsed=JSON.parse(raw);
      if(parsed?.entries&&typeof parsed.entries==='object'){
        for(const [k,v] of Object.entries(parsed.entries)){
          if(k&&v&&typeof v==='object')entries.set(k,v);
        }
        updatedAt=String(parsed.updatedAt||'');
      }
    }catch(e){
      if(e.code!=='ENOENT')return;
    }
  }

  function pruneIfNeeded(){
    if(entries.size<=MAX_CACHE_ENTRIES)return;
    const sorted=[...entries.entries()].sort((a,b)=>(a[1].queriedAt||0)-(b[1].queriedAt||0));
    const removeCount=entries.size-MAX_CACHE_ENTRIES;
    for(let i=0;i<removeCount;i++)entries.delete(sorted[i][0]);
  }

  async function persist(){
    if(!cacheFile)return;
    pruneIfNeeded();
    updatedAt=new Date(clock()).toISOString();
    const payload={
      schema:'naver-shopping-insight-cache/1',
      updatedAt,
      entries:Object.fromEntries(entries),
    };
    const tmpFile=cacheFile+'.tmp';
    writeChain=writeChain.then(async()=>{
      await mkdir(path.dirname(cacheFile),{recursive:true});
      await writeFile(tmpFile,JSON.stringify(payload));
      await rename(tmpFile,cacheFile);
    }).catch(()=>{});
    await writeChain;
  }

  function isFresh(entry){
    if(!entry||!entry.queriedAt)return false;
    return clock()-entry.queriedAt<cacheTtlMs;
  }

  async function queryBatch({categoryCode,keywords,credentials,period}){
    const body={
      ...period,
      category:categoryCode,
      keyword:keywords.slice(0,5).map(k=>({name:k,param:[k]})),
    };
    let response;
    try{
      response=await fetchImpl(NAVER_SHOPPING_INSIGHT_URL,{
        method:'POST',
        headers:{
          'Content-Type':'application/json',
          'X-NCP-APIGW-API-KEY-ID':credentials.clientId,
          'X-NCP-APIGW-API-KEY':credentials.clientSecret,
        },
        body:JSON.stringify(body),
        signal:AbortSignal.timeout(8000),
      });
    }catch{
      throw Error('NAVER API HUB 쇼핑 인사이트 연결에 실패했습니다.');
    }

    if(!response.ok){
      const msg=({
        401:'NAVER API HUB 인증 실패 — 네이버 API 설정(Client ID·Client Secret)을 확인해 주세요.',
        403:'NAVER API HUB 콘솔에서 [쇼핑 인사이트] API 사용 권한을 확인해 주세요.',
        429:'NAVER API HUB 일일 호출 한도를 초과했습니다.',
      })[response.status]||`NAVER API HUB 쇼핑 인사이트 조회 실패 (HTTP ${response.status})`;
      throw Error(msg);
    }

    const payload=await response.json();
    const rows=Array.isArray(payload?.results)?payload.results:[];
    const sums=new Map();
    for(const row of rows){
      const name=normalizeShoppingKeyword(row?.title||row?.keyword?.[0]);
      if(name)sums.set(name,sumRatios(row?.data));
    }
    return sums;
  }

  async function verify(credentials){
    if(!hasShoppingInsightCredentials(credentials)){
      throw Error('NAVER API HUB Client ID와 Client Secret이 필요합니다.');
    }
    const period=insightPeriod(new Date(clock()));
    const sums=await queryBatch({
      categoryCode:SHOPPING_CATEGORY_CODES.APPAREL,
      keywords:['패딩','바지'],
      credentials,
      period,
    });
    return {
      verified:true,
      verifiedAt:new Date(clock()).toISOString(),
      sampleCount:sums.size,
    };
  }

  async function auditKeywords(keywords,product,kind,credentials,{anchorKeyword='',maxLiveQueries=12}={}){
    await ensureLoaded();
    const {code:categoryCode,label:categoryLabel}=resolveShoppingCategory(product,kind);
    const unique=[...new Set((keywords||[]).map(normalizeShoppingKeyword).filter(Boolean))];
    const results=new Map();
    const toFetch=[];
    let usedLiveApi=false;
    let usedCacheCount=0;

    for(const kw of unique){
      const cached=entries.get(cacheKeyFor(categoryCode,kw));
      if(isFresh(cached)){
        results.set(kw,{
          status:cached.status,
          clickSum:cached.clickSum,
          relativeScore:cached.relativeScore,
          category:categoryCode,
          categoryLabel,
          fromCache:true,
        });
        usedCacheCount++;
      }else if(hasShoppingInsightCredentials(credentials)&&toFetch.length<maxLiveQueries){
        toFetch.push(kw);
      }else if(cached){
        results.set(kw,{
          status:cached.status,
          clickSum:cached.clickSum,
          relativeScore:cached.relativeScore,
          category:categoryCode,
          categoryLabel,
          fromCache:true,
          stale:true,
        });
        usedCacheCount++;
      }
    }

    if(toFetch.length&&hasShoppingInsightCredentials(credentials)){
      const period=insightPeriod(new Date(clock()));
      const anchor=normalizeShoppingKeyword(anchorKeyword)||toFetch[0];
      const others=toFetch.filter(k=>k!==anchor);
      const batches=[];
      if(!others.length){
        batches.push([anchor]);
      }else{
        for(let i=0;i<others.length;i+=4){
          batches.push([anchor,...others.slice(i,i+4)]);
        }
      }

      let dirty=false;
      const now=clock();
      for(const batch of batches){
        try{
          const sums=await queryBatch({categoryCode,keywords:batch,credentials,period});
          usedLiveApi=true;
          const anchorSum=sums.get(anchor)||0;
          // 앵커 자체가 0이면 배치 내 최대값을 보조 기준점으로 사용
          const effectiveAnchor=anchorSum>0?anchorSum:Math.max(0,...sums.values());
          for(const kw of batch){
            if(!toFetch.includes(kw))continue;
            const sum=sums.get(kw)||0;
            const ev=evaluateInsightScore({
              sum,
              anchorSum:effectiveAnchor,
              category:categoryCode,
              categoryLabel,
            });
            results.set(kw,ev);
            entries.set(cacheKeyFor(categoryCode,kw),{
              keyword:kw,
              category:categoryCode,
              categoryLabel,
              queriedAt:now,
              status:ev.status,
              clickSum:ev.clickSum,
              relativeScore:ev.relativeScore,
            });
            dirty=true;
          }
        }catch{
          // 일시 오류 시 기존 랭킹 유지
          break;
        }
      }
      if(dirty)await persist();
    }

    let verifiedCount=0;
    let excludedCount=0;
    for(const ev of results.values()){
      if(ev.status==='verified')verifiedCount++;
      else if(ev.status==='excluded')excludedCount++;
    }

    return {
      map:results,
      categoryCode,
      categoryLabel,
      usedLiveApi,
      usedCacheCount,
      verifiedCount,
      excludedCount,
      cachedTotal:entries.size,
    };
  }

  async function getStats(){
    await ensureLoaded();
    let freshCount=0;
    for(const v of entries.values()){
      if(isFresh(v))freshCount++;
    }
    return {
      cachedCount:entries.size,
      freshCount,
      updatedAt,
    };
  }

  return {verify,auditKeywords,getStats};
}
