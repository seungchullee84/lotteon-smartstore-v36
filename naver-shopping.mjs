import {readFile,writeFile,unlink,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';

export const NAVER_SHOPPING_URL='https://openapi.naver.com/v1/search/shop.json';
export const DEFAULT_CACHE_TTL_MS=14*24*60*60*1000; // 14일 캐시 유지
const MAX_CACHE_ENTRIES=5000;

function stripBom(text){
  return String(text||'').replace(/^\uFEFF/,'');
}

export function normalizeShoppingKeyword(value){
  return String(value||'').replace(/\s+/g,'').trim();
}

export function hasShoppingCredentials(creds){
  return !!(creds?.clientId&&creds?.clientSecret);
}

export async function loadShoppingCredentials(dataRoot){
  const fromEnv={
    clientId:process.env.NAVER_SHOPPING_CLIENT_ID?.trim()||'',
    clientSecret:process.env.NAVER_SHOPPING_CLIENT_SECRET?.trim()||'',
  };
  if(hasShoppingCredentials(fromEnv))return fromEnv;
  try{
    const raw=stripBom(await readFile(path.join(dataRoot,'naver-shopping-settings.json'),'utf8'));
    const saved=JSON.parse(raw);
    return {
      clientId:String(saved.clientId||'').trim(),
      clientSecret:String(saved.clientSecret||'').trim(),
    };
  }catch(e){
    if(e.code==='ENOENT')return {clientId:'',clientSecret:''};
    throw e;
  }
}

export async function saveShoppingCredentials(dataRoot,creds){
  const file=path.join(dataRoot,'naver-shopping-settings.json');
  if(!creds||creds.clear){
    await unlink(file).catch(()=>{});
    return {clientId:'',clientSecret:''};
  }
  const clean={
    clientId:String(creds.clientId||'').trim(),
    clientSecret:String(creds.clientSecret||'').trim(),
  };
  if(!/^\S{5,100}$/.test(clean.clientId)||!/^\S{5,100}$/.test(clean.clientSecret)){
    throw Error('네이버 개발자센터 Client ID와 Client Secret을 확인해 주세요.');
  }
  await mkdir(dataRoot,{recursive:true});
  await writeFile(file,JSON.stringify(clean),{mode:0o600});
  return clean;
}

export function maskClientId(id){
  const s=String(id||'').trim();
  if(!s)return '';
  if(s.length<=5)return '****';
  return s.slice(0,3)+'****'+s.slice(-2);
}

export function analyzeShoppingPayload(keyword,payload,now=Date.now()){
  const items=Array.isArray(payload?.items)?payload.items:[];
  const totalProducts=Math.max(0,Math.round(Number(payload?.total)||0));
  const counts=new Map();
  let sampleCount=0;

  for(const item of items){
    const parts=[item?.category1,item?.category2,item?.category3,item?.category4]
      .map(s=>String(s||'').trim())
      .filter(Boolean);
    if(!parts.length)continue;
    const catPath=parts.join(' > ');
    counts.set(catPath,(counts.get(catPath)||0)+1);
    sampleCount++;
  }

  const categories=[...counts.entries()]
    .map(([catPath,count])=>({
      path:catPath,
      count,
      percent:sampleCount?Math.round((count/sampleCount)*100):0,
    }))
    .sort((a,b)=>b.count-a.count||a.path.localeCompare(b.path,'ko'));

  const top=categories[0]||null;
  return {
    keyword:normalizeShoppingKeyword(keyword),
    queriedAt:now,
    totalProducts,
    sampleCount,
    topCategory:top?.path||'',
    topPercent:top?.percent||0,
    categories,
  };
}

const ACCESSORY_KINDS=new Set(['벨트','머플러']);

const SHOPPING_KIND_MATCHERS={
  베스트:/조끼|베스트/,
  패딩:/패딩|점퍼|다운|아우터/,
  점퍼:/점퍼|패딩|블루종|아우터/,
  바람막이:/바람막이|점퍼|재킷|자켓|아우터/,
  자켓:/재킷|자켓|점퍼|아우터/,
  코트:/코트|아우터/,
  바지:/바지|팬츠|슬랙스|트레이닝/,
  슬랙스:/슬랙스|바지|팬츠/,
  청바지:/청바지|데님|바지/,
  반바지:/반바지|쇼츠|바지/,
  레깅스:/레깅스|바지/,
  니트:/니트|스웨터|풀오버/,
  가디건:/카디건|가디건|니트/,
  맨투맨:/티셔츠|맨투맨|스웨트|트레이닝/,
  후드티:/티셔츠|후드|맨투맨|트레이닝/,
  티셔츠:/티셔츠/,
  셔츠:/셔츠|남방|블라우스/,
  블라우스:/블라우스|셔츠/,
  원피스:/원피스/,
  스커트:/스커트|치마/,
  벨트:/벨트|허리띠/,
  머플러:/머플러|목도리|스카프/,
};

export function matchShoppingCategory(product,kind,categoryPath){
  const cat=String(categoryPath||'').trim();
  if(!cat||!kind)return false;
  const parts=cat.split('>').map(s=>s.trim()).filter(Boolean);
  const c1=parts[0]||'';
  const rest=parts.slice(1).join(' > ');

  if(ACCESSORY_KINDS.has(kind)){
    if(c1!=='패션잡화'&&c1!=='패션의류')return false;
  }else{
    if(c1!=='패션의류')return false;
    // 비대상 성별 차단
    if(product?.gender==='남성'&&/여성의류|여성언더웨어/.test(rest))return false;
    if(product?.gender==='여성'&&/남성의류|남성언더웨어/.test(rest))return false;
    if(/아동의류|유아동의류|주니어/.test(rest))return false;
  }

  const matcher=SHOPPING_KIND_MATCHERS[kind];
  if(!matcher)return true;
  return matcher.test(rest);
}

export function evaluateShoppingEntry(entry,product,kind){
  if(!entry||!entry.sampleCount||entry.sampleCount<3||!kind){
    return {
      status:'unverified',
      matchPercent:0,
      totalProducts:entry?.totalProducts||0,
      topCategory:entry?.topCategory||'',
      topPercent:entry?.topPercent||0,
    };
  }
  let matchedCount=0;
  for(const row of (entry.categories||[])){
    if(matchShoppingCategory(product,kind,row.path)){
      matchedCount+=Number(row.count)||0;
    }
  }
  const matchPercent=Math.round((matchedCount/entry.sampleCount)*100);
  const status=matchPercent>=70?'verified':matchPercent<35?'excluded':'mixed';
  return {
    status,
    matchPercent,
    totalProducts:entry.totalProducts||0,
    topCategory:entry.topCategory||'',
    topPercent:entry.topPercent||0,
  };
}

export function createShoppingClient({
  dataRoot='',
  fetchImpl=fetch,
  clock=()=>Date.now(),
  cacheTtlMs=DEFAULT_CACHE_TTL_MS,
}={}){
  const cacheFile=dataRoot?path.join(dataRoot,'naver-shopping-category-cache.json'):'';
  const entries=new Map();
  let loaded=false;
  let updatedAt='';
  let writeChain=Promise.resolve();

  async function ensureLoaded(){
    if(loaded)return;
    loaded=true;
    if(!cacheFile)return;
    try{
      const raw=stripBom(await readFile(cacheFile,'utf8'));
      const parsed=JSON.parse(raw);
      if(parsed?.entries&&typeof parsed.entries==='object'){
        for(const [k,v] of Object.entries(parsed.entries)){
          const norm=normalizeShoppingKeyword(k);
          if(norm&&v&&typeof v==='object')entries.set(norm,v);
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
      schema:'naver-shopping-category-cache/1',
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

  async function queryKeyword(keyword,credentials,{display=20}={}){
    await ensureLoaded();
    const norm=normalizeShoppingKeyword(keyword);
    if(!norm)return null;

    const cached=entries.get(norm);
    if(isFresh(cached))return {...cached,fromCache:true};

    if(!hasShoppingCredentials(credentials)){
      // 오프라인/키 미연결 시에도 과거 누적된 캐시가 있으면 보조 데이터로 반환
      return cached?{...cached,fromCache:true,stale:true}:null;
    }

    const url=new URL(NAVER_SHOPPING_URL);
    url.searchParams.set('query',norm);
    url.searchParams.set('display',String(Math.max(5,Math.min(40,display))));
    url.searchParams.set('sort','sim');

    let response;
    try{
      response=await fetchImpl(url.toString(),{
        method:'GET',
        headers:{
          'X-Naver-Client-Id':credentials.clientId,
          'X-Naver-Client-Secret':credentials.clientSecret,
        },
        signal:AbortSignal.timeout(8000),
      });
    }catch{
      throw Error('네이버 쇼핑 검색 API 연결에 실패했습니다. 네트워크를 확인해 주세요.');
    }

    if(!response.ok){
      const msg=({
        401:'네이버 쇼핑 검색 API 인증 실패 — 개발자센터 Client ID·Client Secret을 확인해 주세요.',
        403:'네이버 쇼핑 검색 API 권한이 없습니다. 개발자센터 애플리케이션에서 [검색] API가 체크되어 있는지 확인해 주세요.',
        429:'네이버 쇼핑 검색 API 일일 호출 한도를 초과했습니다.',
      })[response.status]||`네이버 쇼핑 검색 API 조회 실패 (HTTP ${response.status})`;
      throw Error(msg);
    }

    const payload=await response.json();
    const analyzed=analyzeShoppingPayload(norm,payload,clock());
    entries.set(norm,analyzed);
    await persist();
    return {...analyzed,fromCache:false};
  }

  async function verify(credentials){
    if(!hasShoppingCredentials(credentials)){
      throw Error('네이버 개발자센터 Client ID와 Client Secret을 입력해 주세요.');
    }
    const url=new URL(NAVER_SHOPPING_URL);
    url.searchParams.set('query','지오다노');
    url.searchParams.set('display','5');
    url.searchParams.set('sort','sim');

    let response;
    try{
      response=await fetchImpl(url.toString(),{
        method:'GET',
        headers:{
          'X-Naver-Client-Id':credentials.clientId,
          'X-Naver-Client-Secret':credentials.clientSecret,
        },
        signal:AbortSignal.timeout(8000),
      });
    }catch{
      throw Error('네이버 쇼핑 검색 API 연결에 실패했습니다. 네트워크를 확인해 주세요.');
    }

    if(!response.ok){
      const msg=({
        401:'네이버 쇼핑 검색 API 인증 실패 — 개발자센터 Client ID·Client Secret을 확인해 주세요.',
        403:'네이버 쇼핑 검색 API 권한이 없습니다. 개발자센터 애플리케이션에서 [검색] API가 체크되어 있는지 확인해 주세요.',
        429:'네이버 쇼핑 검색 API 일일 호출 한도를 초과했습니다.',
      })[response.status]||`네이버 쇼핑 검색 API 조회 실패 (HTTP ${response.status})`;
      throw Error(msg);
    }

    const payload=await response.json();
    const analyzed=analyzeShoppingPayload('지오다노',payload,clock());
    return {
      verified:true,
      verifiedAt:new Date(clock()).toISOString(),
      sampleTotal:analyzed.totalProducts,
      sampleCount:analyzed.sampleCount,
    };
  }

  async function auditKeywords(keywords,product,kind,credentials,{maxLiveQueries=8}={}){
    await ensureLoaded();
    const unique=[...new Set((keywords||[]).map(normalizeShoppingKeyword).filter(Boolean))];
    const results=new Map();
    const toFetch=[];
    let usedLiveApi=false;
    let usedCacheCount=0;

    for(const kw of unique){
      const cached=entries.get(kw);
      if(isFresh(cached)){
        results.set(kw,evaluateShoppingEntry(cached,product,kind));
        usedCacheCount++;
      }else if(hasShoppingCredentials(credentials)&&toFetch.length<maxLiveQueries){
        toFetch.push(kw);
      }else if(cached){
        results.set(kw,evaluateShoppingEntry(cached,product,kind));
        usedCacheCount++;
      }
    }

    if(toFetch.length){
      let cursor=0;
      let dirty=false;
      const workerCount=Math.min(2,toFetch.length);
      await Promise.all(Array.from({length:workerCount},async()=>{
        while(cursor<toFetch.length){
          const kw=toFetch[cursor++];
          try{
            const url=new URL(NAVER_SHOPPING_URL);
            url.searchParams.set('query',kw);
            url.searchParams.set('display','20');
            url.searchParams.set('sort','sim');
            const res=await fetchImpl(url.toString(),{
              method:'GET',
              headers:{
                'X-Naver-Client-Id':credentials.clientId,
                'X-Naver-Client-Secret':credentials.clientSecret,
              },
              signal:AbortSignal.timeout(7000),
            });
            if(!res.ok)continue;
            const payload=await res.json();
            const analyzed=analyzeShoppingPayload(kw,payload,clock());
            entries.set(kw,analyzed);
            results.set(kw,evaluateShoppingEntry(analyzed,product,kind));
            usedLiveApi=true;
            dirty=true;
          }catch{
            // 개별 키워드 일시 실패는 무시하고 기존 규칙으로 안전 진행
          }
        }
      }));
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

  return {queryKeyword,verify,auditKeywords,getStats};
}
