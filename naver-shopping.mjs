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

// 2026-12-07 실제 API 실측 통과 완료된 네이버 쇼핑 소분류 코드표
// (개편으로 비활성화된 코드는 제외하고 중분류 50000167/50000169로 안전 폴백)
export const SHOPPING_LEAF_CATEGORY_CODES={
  여성:{
    티셔츠:{code:'50000803',label:'여성의류 > 티셔츠'},
    맨투맨:{code:'50000803',label:'여성의류 > 티셔츠'},
    후드티:{code:'50000803',label:'여성의류 > 티셔츠'},
    카라티:{code:'50000803',label:'여성의류 > 티셔츠'},
    셔츠:{code:'50000804',label:'여성의류 > 블라우스/셔츠'},
    블라우스:{code:'50000804',label:'여성의류 > 블라우스/셔츠'},
    원피스:{code:'50000807',label:'여성의류 > 원피스'},
    스커트:{code:'50000808',label:'여성의류 > 스커트'},
    청바지:{code:'50000809',label:'여성의류 > 청바지'},
    바지:{code:'50000810',label:'여성의류 > 바지'},
    슬랙스:{code:'50000810',label:'여성의류 > 바지'},
    반바지:{code:'50000810',label:'여성의류 > 바지'},
    패딩:{code:'50000814',label:'여성의류 > 점퍼'},
    점퍼:{code:'50000814',label:'여성의류 > 점퍼'},
    바람막이:{code:'50000814',label:'여성의류 > 점퍼'},
    트레이닝복:{code:'50000818',label:'여성의류 > 트레이닝복'},
  },
  남성:{
    티셔츠:{code:'50000830',label:'남성의류 > 티셔츠'},
    맨투맨:{code:'50000830',label:'남성의류 > 티셔츠'},
    후드티:{code:'50000830',label:'남성의류 > 티셔츠'},
    카라티:{code:'50000830',label:'남성의류 > 티셔츠'},
    셔츠:{code:'50000833',label:'남성의류 > 셔츠/남방'},
    청바지:{code:'50000835',label:'남성의류 > 청바지'},
    바지:{code:'50000836',label:'남성의류 > 바지'},
    슬랙스:{code:'50000836',label:'남성의류 > 바지'},
    반바지:{code:'50000836',label:'남성의류 > 바지'},
    패딩:{code:'50000837',label:'남성의류 > 점퍼'},
    점퍼:{code:'50000837',label:'남성의류 > 점퍼'},
    바람막이:{code:'50000837',label:'남성의류 > 점퍼'},
    트레이닝복:{code:'50000841',label:'남성의류 > 트레이닝복'},
  },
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
    return {code:SHOPPING_CATEGORY_CODES.ACCESSORY,label:'패션잡화',level:'major'};
  }
  const gender=product?.gender;
  const text=[product?.rawName,product?.name].filter(Boolean).join(' ');
  const isTraining=/트레이닝|조거/.test(text)&&['바지','반바지'].includes(kind);
  const effectiveKind=isTraining?'트레이닝복':kind;
  const leaf=gender&&SHOPPING_LEAF_CATEGORY_CODES[gender]?.[effectiveKind];
  if(leaf){
    return {...leaf,level:'leaf'};
  }
  if(gender==='여성'){
    return {code:SHOPPING_CATEGORY_CODES.WOMEN,label:'여성의류',level:'middle'};
  }
  if(gender==='남성'){
    return {code:SHOPPING_CATEGORY_CODES.MEN,label:'남성의류',level:'middle'};
  }
  return {code:SHOPPING_CATEGORY_CODES.APPAREL,label:'패션의류',level:'major'};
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

function analyzeRatioSeries(points){
  if(!Array.isArray(points)||!points.length){
    return {sum:0,prevSum:0,recentSum:0,momentum:1,isRising:false};
  }
  const vals=points.map(p=>Math.max(0,Number(p?.ratio)||0));
  const sum=vals.reduce((acc,v)=>acc+v,0);
  if(vals.length<2){
    return {sum,prevSum:0,recentSum:sum,momentum:1,isRising:false};
  }
  const mid=Math.floor(vals.length/2);
  const prevSum=vals.slice(0,mid).reduce((acc,v)=>acc+v,0);
  const recentSum=vals.slice(mid).reduce((acc,v)=>acc+v,0);
  let momentum=1;
  if(prevSum>=1){
    momentum=recentSum/prevSum;
  }else if(recentSum>=5){
    momentum=2;
  }
  const roundedMomentum=Math.round(momentum*100)/100;
  const isRising=roundedMomentum>=1.2&&recentSum>=5;
  return {
    sum,
    prevSum:Math.round(prevSum*10)/10,
    recentSum:Math.round(recentSum*10)/10,
    momentum:roundedMomentum,
    isRising,
  };
}

export function evaluateInsightScore({sum,anchorSum,category,categoryLabel,momentum=1,isRising=false,prevSum=0,recentSum=0}){
  const roundedSum=Math.round(sum*10)/10;
  const safeMomentum=Math.round((Number(momentum)||1)*100)/100;
  const rising=!!isRising&&sum>0;
  if(anchorSum>0){
    const ratio=sum/anchorSum;
    const status=sum<=0||ratio<0.02?'excluded':ratio>=0.15?'verified':'mixed';
    return {
      status,
      clickSum:roundedSum,
      relativeScore:Math.round(ratio*1000)/1000,
      momentum:safeMomentum,
      isRising:status!=='excluded'&&rising,
      prevSum,
      recentSum,
      category,
      categoryLabel,
    };
  }
  const status=sum>0?'verified':'unverified';
  return {
    status,
    clickSum:roundedSum,
    relativeScore:sum>0?1:0,
    momentum:safeMomentum,
    isRising:status!=='excluded'&&rising,
    prevSum,
    recentSum,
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
  const peakFile=dataRoot?path.join(dataRoot,'naver-season-peak-db.json'):'';
  const entries=new Map();
  const peakEntries=new Map();
  let loaded=false;
  let updatedAt='';
  let peakTotal=0;
  let writeChain=Promise.resolve();

  function cacheKeyFor(categoryCode,keyword){
    return `${categoryCode}|${normalizeShoppingKeyword(keyword)}`;
  }

  function isWinterOnlyProduct(product){
    const text=[product?.rawName,product?.name,product?.material].filter(Boolean).join(' ');
    return /패딩|푸퍼|다운|기모|브러[시쉬]드|코듀로이|골덴|플리스|후리스|보아|겨울|방한|발열|지워머|울캐시/.test(text);
  }

  function middleCategoryForProduct(product,categoryCode){
    if(product?.gender==='여성')return SHOPPING_CATEGORY_CODES.WOMEN;
    if(product?.gender==='남성')return SHOPPING_CATEGORY_CODES.MEN;
    return categoryCode;
  }

  function lookupSeasonPeak(product,categoryCode,kw){
    if(!peakEntries.size)return null;
    const nkw=normalizeShoppingKeyword(kw);
    if(!nkw)return null;
    const mid=middleCategoryForProduct(product,categoryCode);
    return peakEntries.get(`${categoryCode}|${nkw}`)||peakEntries.get(`${mid}|${nkw}`)||null;
  }

  async function ensureLoaded(){
    if(loaded)return;
    loaded=true;
    if(cacheFile){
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
        if(e.code!=='ENOENT'){ /* ignore corrupt cache */ }
      }
    }
    if(peakFile){
      try{
        const raw=stripBom(await readFile(peakFile,'utf8'));
        const parsed=JSON.parse(raw);
        if(parsed?.entries&&typeof parsed.entries==='object'){
          const rankOf=st=>st==='verified'?2:st==='mixed'?1:0;
          peakTotal=Object.keys(parsed.entries).length;
          for(const row of Object.values(parsed.entries)){
            if(!row||typeof row!=='object'||!row.keyword||!row.category)continue;
            const key=`${row.category}|${normalizeShoppingKeyword(row.keyword)}`;
            const prev=peakEntries.get(key);
            if(!prev||rankOf(row.status)>rankOf(prev.status)||(rankOf(row.status)===rankOf(prev.status)&&(row.relativeScore||0)>(prev.relativeScore||0))){
              peakEntries.set(key,row);
            }
          }
        }
      }catch(e){
        if(e.code!=='ENOENT'){ /* ignore missing peak db */ }
      }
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
      throw Object.assign(Error(msg),{status:response.status});
    }

    const payload=await response.json();
    const rows=Array.isArray(payload?.results)?payload.results:[];
    const series=new Map();
    for(const row of rows){
      const name=normalizeShoppingKeyword(row?.title||row?.keyword?.[0]);
      if(name)series.set(name,analyzeRatioSeries(row?.data));
    }
    return series;
  }

  async function verify(credentials){
    if(!hasShoppingInsightCredentials(credentials)){
      throw Error('NAVER API HUB Client ID와 Client Secret이 필요합니다.');
    }
    const period=insightPeriod(new Date(clock()));
    const series=await queryBatch({
      categoryCode:SHOPPING_CATEGORY_CODES.APPAREL,
      keywords:['패딩','바지'],
      credentials,
      period,
    });
    return {
      verified:true,
      verifiedAt:new Date(clock()).toISOString(),
      sampleCount:series.size,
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
          momentum:cached.momentum??1,
          isRising:!!cached.isRising,
          prevSum:cached.prevSum??0,
          recentSum:cached.recentSum??0,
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
          momentum:cached.momentum??1,
          isRising:!!cached.isRising,
          prevSum:cached.prevSum??0,
          recentSum:cached.recentSum??0,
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
      // 쇼핑 인사이트 배치 병렬 조회 (최대 동시성 3 — 직렬 2.5~4초 → 0.8~1.2초 단축)
      const batchResults=new Array(batches.length);
      let nextBatch=0;
      const concurrency=Math.min(3,batches.length);
      await Promise.all(Array.from({length:concurrency},async()=>{
        while(nextBatch<batches.length){
          const idx=nextBatch++;
          const batch=batches[idx];
          try{
            const seriesMap=await queryBatch({categoryCode,keywords:batch,credentials,period});
            batchResults[idx]={batch,seriesMap};
          }catch(err){
            const isRateLimit=err?.status===429||/\b429\b/.test(String(err?.message||''));
            if(isRateLimit){
              await new Promise(resolve=>setTimeout(resolve,400));
              try{
                const retryMap=await queryBatch({categoryCode,keywords:batch,credentials,period});
                batchResults[idx]={batch,seriesMap:retryMap};
                continue;
              }catch{}
            }
            batchResults[idx]=null;
          }
        }
      }));

      for(const item of batchResults){
        if(!item)continue;
        const {batch,seriesMap}=item;
        usedLiveApi=true;
        const anchorSum=seriesMap.get(anchor)?.sum||0;
        const maxSum=Math.max(0,...[...seriesMap.values()].map(s=>s.sum));
        const effectiveAnchor=anchorSum>0?anchorSum:maxSum;
        for(const kw of batch){
          if(!toFetch.includes(kw))continue;
          const s=seriesMap.get(kw)||{sum:0,prevSum:0,recentSum:0,momentum:1,isRising:false};
          const ev=evaluateInsightScore({
            sum:s.sum,
            anchorSum:effectiveAnchor,
            category:categoryCode,
            categoryLabel,
            momentum:s.momentum,
            isRising:s.isRising,
            prevSum:s.prevSum,
            recentSum:s.recentSum,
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
            momentum:ev.momentum,
            isRising:ev.isRising,
            prevSum:ev.prevSum,
            recentSum:ev.recentSum,
          });
          dirty=true;
        }
      }
      if(dirty)await persist();
    }

    // 비수기 오차단 방지: 봄·여름·가을(비겨울) 상품은 1~2월 한겨울 4주 클릭이 낮아도
    // 2026년 봄·여름·가을 성수기 학습 DB에서 검증(verified/mixed)된 키워드를 성수기 실측 점수로 복구
    const winterProduct=isWinterOnlyProduct(product);
    if(!winterProduct&&peakEntries.size){
      const rankOf=st=>st==='verified'?2:st==='mixed'?1:0;
      for(const kw of unique){
        const peak=lookupSeasonPeak(product,categoryCode,kw);
        if(!peak||peak.status==='excluded')continue;
        const cur=results.get(kw);
        if(!cur||rankOf(peak.status)>rankOf(cur.status)){
          results.set(kw,{
            status:peak.status,
            clickSum:Math.max(cur?.clickSum||0,peak.clickSum||0),
            relativeScore:Math.max(cur?.relativeScore||0,peak.relativeScore||0),
            momentum:cur?.momentum??1,
            isRising:!!cur?.isRising,
            prevSum:cur?.prevSum??0,
            recentSum:cur?.recentSum??0,
            category:categoryCode,
            categoryLabel,
            fromSeasonPeak:true,
            peakSeason:peak.season,
            peakMonth:peak.peakMonth||'',
          });
        }
      }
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
      seasonPeakTotal:peakTotal,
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
      seasonPeakTotal:peakTotal,
      updatedAt,
    };
  }

  return {verify,auditKeywords,getStats};
}
