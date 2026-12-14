import {readFile,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {hasSearchAdCredentials,scoreKeywordOpportunity} from './naver-searchad.mjs';

export const NAVER_SHOP_OPENAPI_URL='https://openapi.naver.com/v1/search/shop.json';
const SHOP_OPENAPI_SETTINGS_FILE='naver-openapi-shop-settings.json';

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

export async function queryNaverShopCount(keyword,creds,{fetchImpl=fetch,timeoutMs=6000}={}){
  if(!hasShopOpenApiCredentials(creds))return null;
  const q=String(keyword||'').trim();
  if(!q)return null;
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
    return Number.isFinite(total)?Math.max(0,Math.round(total)):null;
  }finally{
    clearTimeout(timer);
  }
}

export async function verifyShopOpenApiCredentials(creds,{fetchImpl=fetch}={}){
  const total=await queryNaverShopCount('니트',creds,{fetchImpl});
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
