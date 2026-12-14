import {readFile,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {hasSearchAdCredentials,scoreKeywordOpportunity} from './naver-searchad.mjs';

export const NAVER_SHOP_OPENAPI_URL='https://openapi.naver.com/v1/search/shop.json';
const SHOP_OPENAPI_SETTINGS_FILE='naver-openapi-shop-settings.json';
const SHOP_COUNT_CACHE_TTL_MS=6*60*60*1000;
const shopCountCache=new Map();

const TOP40_STOPWORDS=new Set([
  '무료배송','당일발송','당일출고','국내배송','백화점','공식','정품','특가','세일','할인','신상','추천','인기',
  '남녀공용','남녀','공용','사이즈','빅사이즈','오버','프리','컬러','색상','단품','세트','묶음','증정',
  '지오다노','유니클로','스파오','탑텐','무신사','에잇세컨즈','자라','폴로','랄프로렌','나이키','아디다스','노스페이스',
  '빈폴','헤지스','라코스테','파타고니아','뉴발란스','코스','마인드브릿지','지오지아','앤드지','올젠','타미힐피거',
  '캘빈클라인','디스커버리','네파','아이더','블랙야크','코오롱','내셔널지오그래픽',
]);

function stripHtmlTags(text){
  return String(text||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim();
}

export function gradeCompetitionRatio(ratio){
  if(ratio===null||!Number.isFinite(ratio))return '';
  if(ratio<=1)return '초저경쟁';
  if(ratio<=5)return '저경쟁';
  if(ratio<=20)return '보통';
  if(ratio<=60)return '높음';
  return '치열';
}

export function hasShopOpenApiCredentials(creds){
  return !!(creds?.clientId&&creds?.clientSecret);
}

export async function loadShopOpenApiCredentials(dataRoot){
  const fromEnv={
    clientId:process.env.NAVER_SHOP_OPENAPI_CLIENT_ID?.trim()||'',
    clientSecret:process.env.NAVER_SHOP_OPENAPI_CLIENT_SECRET?.trim()||'',
  };
  if(hasShopOpenApiCredentials(fromEnv))return fromEnv;
  try{
    const saved=JSON.parse(await readFile(path.join(dataRoot,SHOP_OPENAPI_SETTINGS_FILE),'utf8'));
    return {
      clientId:String(saved.clientId||'').trim(),
      clientSecret:String(saved.clientSecret||'').trim(),
    };
  }catch(e){
    if(e.code==='ENOENT')return {clientId:'',clientSecret:''};
    throw e;
  }
}

export async function saveShopOpenApiCredentials(dataRoot,creds){
  const file=path.join(dataRoot,SHOP_OPENAPI_SETTINGS_FILE);
  if(!creds||creds.clear){
    await unlink(file).catch(()=>{});
    return {clientId:'',clientSecret:''};
  }
  const clean={
    clientId:String(creds.clientId||'').trim(),
    clientSecret:String(creds.clientSecret||'').trim(),
  };
  if(!/^\S{6,120}$/.test(clean.clientId)||!/^\S{6,120}$/.test(clean.clientSecret)){
    throw Error('네이버 개발자센터 쇼핑 검색 Client ID와 Client Secret을 확인해 주세요.');
  }
  await writeFile(file,JSON.stringify(clean),{mode:0o600});
  return clean;
}

export function maskClientId(id){
  const s=String(id||'').trim();
  if(!s)return '';
  if(s.length<=4)return '*'.repeat(s.length);
  return s.slice(0,3)+'***'+s.slice(-2);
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

export async function queryNaverShopCount(keyword,creds,{fetchImpl=fetch,timeoutMs=6000,useCache=true}={}){
  if(!hasShopOpenApiCredentials(creds))return null;
  const q=String(keyword||'').trim();
  if(!q)return null;
  const cacheKey=q.replace(/\s+/g,'').toLowerCase();
  if(useCache&&fetchImpl===fetch){
    const cached=shopCountCache.get(cacheKey);
    if(cached&&Date.now()-cached.at<SHOP_COUNT_CACHE_TTL_MS)return cached.total;
  }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    const url=`${NAVER_SHOP_OPENAPI_URL}?query=${encodeURIComponent(q)}&display=1`;
    const res=await fetchImpl(url,{
      method:'GET',
      headers:{
        'X-Naver-Client-Id':creds.clientId,
        'X-Naver-Client-Secret':creds.clientSecret,
      },
      signal:controller.signal,
    });
    if(!res.ok){
      const body=await res.json().catch(()=>({}));
      if(res.status===401||res.status===403){
        throw Error(`네이버 쇼핑 검색 OpenAPI 인증 실패 (${body.errorCode||res.status})`);
      }
      return null;
    }
    const data=await res.json();
    const total=Number(data?.total);
    const value=Number.isFinite(total)?Math.max(0,Math.round(total)):null;
    if(value!==null&&fetchImpl===fetch){
      shopCountCache.set(cacheKey,{total:value,at:Date.now()});
      if(shopCountCache.size>2000){
        const first=shopCountCache.keys().next().value;
        shopCountCache.delete(first);
      }
    }
    return value;
  }finally{
    clearTimeout(timer);
  }
}

export async function queryNaverShopBatchCounts(keywords,creds,{fetchImpl=fetch,concurrency=3,maxCount=20}={}){
  const out=new Map();
  if(!hasShopOpenApiCredentials(creds)||!Array.isArray(keywords)||!keywords.length)return {map:out,error:''};
  const unique=[];
  const seen=new Set();
  for(const raw of keywords){
    const clean=String(raw||'').trim();
    const norm=clean.replace(/\s+/g,'').toLowerCase();
    if(!norm||seen.has(norm))continue;
    seen.add(norm);
    unique.push({clean,norm});
    if(unique.length>=maxCount)break;
  }
  let idx=0;
  let firstError='';
  const worker=async()=>{
    while(idx<unique.length&&!firstError){
      const cur=unique[idx++];
      try{
        const count=await queryNaverShopCount(cur.clean,creds,{fetchImpl});
        if(count!==null)out.set(cur.norm,count);
      }catch(e){
        firstError=e.message;
        break;
      }
    }
  };
  await Promise.all(Array.from({length:Math.min(concurrency,unique.length)},()=>worker()));
  return {map:out,error:firstError};
}

export async function analyzeNaverShopTop40(keyword,creds,{monthlySearch=0,fetchImpl=fetch,timeoutMs=8000}={}){
  const q=String(keyword||'').trim();
  if(!q)throw Error('분석할 키워드를 입력해 주세요.');
  if(!hasShopOpenApiCredentials(creds)){
    throw Error('네이버 개발자센터 쇼핑 검색 OpenAPI 키가 설정되어 있지 않습니다. 우측 상단 [쇼핑 상품수 설정]에서 무료 키를 입력해 주세요.');
  }
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  let data;
  try{
    const url=`${NAVER_SHOP_OPENAPI_URL}?query=${encodeURIComponent(q)}&display=40&sort=sim`;
    const res=await fetchImpl(url,{
      method:'GET',
      headers:{
        'X-Naver-Client-Id':creds.clientId,
        'X-Naver-Client-Secret':creds.clientSecret,
      },
      signal:controller.signal,
    });
    if(!res.ok){
      const body=await res.json().catch(()=>({}));
      throw Error(`네이버 쇼핑 검색 API 오류 (${body.errorCode||res.status}: ${body.errorMessage||'요청 실패'})`);
    }
    data=await res.json();
  }finally{
    clearTimeout(timer);
  }

  const totalProducts=Number.isFinite(Number(data?.total))?Math.max(0,Math.round(Number(data.total))):0;
  const items=Array.isArray(data?.items)?data.items:[];
  const sampleCount=items.length;

  const catCounts=new Map();
  const wordDocCounts=new Map();
  const prices=[];
  const queryNorm=q.replace(/\s+/g,'').toLowerCase();

  const topItems=items.map((item,i)=>{
    const cleanTitle=stripHtmlTags(item?.title);
    const catPath=[item?.category1,item?.category2,item?.category3,item?.category4].filter(Boolean).join(' > ');
    if(catPath)catCounts.set(catPath,(catCounts.get(catPath)||0)+1);
    const price=Number(item?.lprice)||0;
    if(price>0)prices.push(price);

    const brandNorm=String(item?.brand||'').trim().toLowerCase();
    const makerNorm=String(item?.maker||'').trim().toLowerCase();
    const tokens=cleanTitle
      .replace(/\[[^\]]*\]|\([^)]*\)|[A-Za-z0-9]{5,}|[0-9]{4,}/g,' ')
      .replace(/[^\p{L}\p{N}%]+/gu,' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const seenInDoc=new Set();
    for(const rawTok of tokens){
      const tok=rawTok.trim();
      const nt=tok.toLowerCase();
      if(tok.length<2||tok.length>12||/^\d+$/.test(tok))continue;
      if(TOP40_STOPWORDS.has(tok)||TOP40_STOPWORDS.has(nt))continue;
      if(brandNorm&&(nt===brandNorm||brandNorm.includes(nt)))continue;
      if(makerNorm&&(nt===makerNorm||makerNorm.includes(nt)))continue;
      if(nt===queryNorm)continue;
      if(seenInDoc.has(nt))continue;
      seenInDoc.add(nt);
      wordDocCounts.set(tok,(wordDocCounts.get(tok)||0)+1);
    }

    return {
      rank:i+1,
      title:cleanTitle,
      lprice:price,
      mallName:stripHtmlTags(item?.mallName),
      brand:stripHtmlTags(item?.brand),
      category:catPath,
      link:String(item?.link||''),
    };
  });

  const categories=[...catCounts.entries()]
    .sort((a,b)=>b[1]-a[1])
    .slice(0,5)
    .map(([pathLabel,count])=>({
      path:pathLabel,
      count,
      ratioPct:sampleCount?Math.round((count/sampleCount)*100):0,
    }));

  const topKeywords=[...wordDocCounts.entries()]
    .filter(([,c])=>c>=2)
    .sort((a,b)=>b[1]-a[1]||b[0].length-a[0].length)
    .slice(0,18)
    .map(([word,count])=>({
      word,
      count,
      ratioPct:sampleCount?Math.round((count/sampleCount)*100):0,
    }));

  prices.sort((a,b)=>a-b);
  const priceStats=prices.length?{
    min:prices[0],
    median:prices[Math.floor(prices.length/2)],
    avg:Math.round(prices.reduce((s,v)=>s+v,0)/prices.length),
    max:prices[prices.length-1],
  }:null;

  const mv=Number(monthlySearch)||0;
  const competitionRatio=mv>0?Math.round((totalProducts/mv)*100)/100:null;

  return {
    analyzedAt:new Date().toISOString(),
    keyword:q,
    totalProducts,
    monthlySearch:mv,
    competitionRatio,
    competitionGrade:gradeCompetitionRatio(competitionRatio),
    sampleCount,
    primaryCategory:categories[0]||null,
    categories,
    topKeywords,
    priceStats,
    topItems:topItems.slice(0,12),
  };
}

export async function verifyShopOpenApiCredentials(creds,{fetchImpl=fetch}={}){
  const total=await queryNaverShopCount('니트',creds,{fetchImpl,useCache:false});
  if(total===null)throw Error('네이버 쇼핑 검색 API 응답을 확인할 수 없습니다.');
  return {ok:true,sampleTotal:total};
}

function enrichRow(row){
  const opp=scoreKeywordOpportunity(row,null);
  return {
    keyword:row.keyword,
    pc:row.pc||0,
    mobile:row.mobile||0,
    total:row.total||0,
    compIdx:row.compIdx||'',
    plAvgDepth:opp.plAvgDepth,
    aveCtr:opp.aveCtr,
    aveTotalClicks:opp.aveTotalClicks,
    opportunityScore:opp.opportunityScore,
    tier:opp.tier,
    tierLabel:opp.tierLabel,
    productCount:null,
    competitionRatio:null,
  };
}

export async function lookupKeywords({
  keywords,
  searchAdCredentials,
  searchAdClient,
  shopOpenApiCredentials=null,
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

  const rawList=await searchAdClient.queryRelated(parsed,searchAdCredentials);
  const byKey=new Map();
  for(const row of rawList){
    const key=String(row?.keyword||'').replace(/\s+/g,'').toLowerCase();
    if(!key||byKey.has(key))continue;
    byKey.set(key,enrichRow(row));
  }

  const inputKeys=new Set(parsed.map(k=>k.toLowerCase()));
  const exact=parsed.map(kw=>{
    const hit=byKey.get(kw.toLowerCase());
    if(hit)return {...hit,isExact:true};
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
      productCount:null,
      competitionRatio:null,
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

  let usedShopOpenApi=false;
  let shopCountError='';
  if(hasShopOpenApiCredentials(shopOpenApiCredentials)){
    const targets=[...exact,...related.slice(0,15)];
    let idx=0;
    const worker=async()=>{
      while(idx<targets.length){
        const cur=targets[idx++];
        try{
          const count=await queryNaverShopCount(cur.keyword,shopOpenApiCredentials,{fetchImpl});
          if(count!==null){
            cur.productCount=count;
            cur.competitionRatio=cur.total>0?Math.round((count/cur.total)*100)/100:null;
            usedShopOpenApi=true;
          }
        }catch(e){
          if(!shopCountError)shopCountError=e.message;
          break;
        }
      }
    };
    await Promise.all([worker(),worker(),worker()]);
  }

  return {
    queriedAt:new Date().toISOString(),
    inputs:parsed,
    exact,
    related,
    totalRelated:related.length,
    usedShopOpenApi,
    shopCountError,
  };
}
