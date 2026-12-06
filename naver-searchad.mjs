import {createHmac} from 'node:crypto';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';

export const NAVER_SEARCHAD_BASE='https://api.searchad.naver.com';
const KEYWORDSTOOL_PATH='/keywordstool';

export function signSearchAd({timestamp,method='GET',uri=KEYWORDSTOOL_PATH,secretKey}){
  const message=`${timestamp}.${String(method).toUpperCase()}.${uri}`;
  return createHmac('sha256',String(secretKey||'')).update(message).digest('base64');
}

export function parseSearchCount(value){
  if(typeof value==='number'&&Number.isFinite(value))return Math.max(0,Math.round(value));
  const text=String(value||'').trim();
  if(!text)return 0;
  if(/^<\s*10$/i.test(text))return 5;
  const num=Number(text.replace(/[^\d.]/g,''));
  return Number.isFinite(num)?Math.max(0,Math.round(num)):0;
}

export function hasSearchAdCredentials(creds){
  return !!(creds?.customerId&&creds?.apiLicense&&creds?.secretKey);
}

export async function loadSearchAdCredentials(dataRoot){
  const fromEnv={
    customerId:process.env.NAVER_SEARCHAD_CUSTOMER_ID?.trim()||'',
    apiLicense:process.env.NAVER_SEARCHAD_API_LICENSE?.trim()||'',
    secretKey:process.env.NAVER_SEARCHAD_SECRET_KEY?.trim()||'',
  };
  if(hasSearchAdCredentials(fromEnv))return fromEnv;
  try{
    const saved=JSON.parse(await readFile(path.join(dataRoot,'naver-searchad-settings.json'),'utf8'));
    return {
      customerId:String(saved.customerId||'').trim(),
      apiLicense:String(saved.apiLicense||'').trim(),
      secretKey:String(saved.secretKey||'').trim(),
    };
  }catch(e){
    if(e.code==='ENOENT')return {customerId:'',apiLicense:'',secretKey:''};
    throw e;
  }
}

export async function saveSearchAdCredentials(dataRoot,creds){
  const file=path.join(dataRoot,'naver-searchad-settings.json');
  if(!creds||creds.clear){
    await unlink(file).catch(()=>{});
    return {customerId:'',apiLicense:'',secretKey:''};
  }
  const clean={
    customerId:String(creds.customerId||'').trim(),
    apiLicense:String(creds.apiLicense||'').trim(),
    secretKey:String(creds.secretKey||'').trim(),
  };
  if(!/^\d{3,20}$/.test(clean.customerId))throw Error('네이버 검색광고 Customer ID는 숫자로 입력해 주세요.');
  if(!/^\S{10,200}$/.test(clean.apiLicense)||!/^\S{10,200}$/.test(clean.secretKey)){
    throw Error('액세스 라이선스(API Key)와 비밀키(Secret Key)를 확인해 주세요.');
  }
  await writeFile(file,JSON.stringify(clean),{mode:0o600});
  return clean;
}

export function maskCustomerId(id){
  const s=String(id||'').trim();
  if(!s)return '';
  return s.length<=4?'****':s.slice(0,2)+'****'+s.slice(-2);
}

export function createSearchAdClient({fetchImpl=fetch,clock=()=>Date.now()}={}){
  const cache=new Map();

  async function queryRelated(hintKeywords,credentials){
    if(!hasSearchAdCredentials(credentials)){
      throw Error('네이버 검색광고 API 설정(Customer ID · 액세스 라이선스 · 비밀키)이 필요합니다.');
    }
    const hints=[...new Set((Array.isArray(hintKeywords)?hintKeywords:[hintKeywords])
      .map(s=>String(s||'').replace(/\s+/g,'').trim())
      .filter(Boolean))].slice(0,5);
    if(!hints.length)return [];

    const cacheKey=`${credentials.customerId}|${hints.join(',')}`;
    const hit=cache.get(cacheKey);
    if(hit&&clock()-hit.at<3600000)return hit.rows;

    const timestamp=String(clock());
    const signature=signSearchAd({timestamp,method:'GET',uri:KEYWORDSTOOL_PATH,secretKey:credentials.secretKey});
    const url=new URL(NAVER_SEARCHAD_BASE+KEYWORDSTOOL_PATH);
    url.searchParams.set('hintKeywords',hints.join(','));
    url.searchParams.set('showDetail','1');

    let response;
    try{
      response=await fetchImpl(url.toString(),{
        method:'GET',
        headers:{
          'X-Timestamp':timestamp,
          'X-API-KEY':credentials.apiLicense,
          'X-Customer':credentials.customerId,
          'X-Signature':signature,
        },
        signal:AbortSignal.timeout(8000),
      });
    }catch{
      throw Error('네이버 검색광고 API 연결에 실패했습니다. 네트워크를 확인해 주세요.');
    }

    if(!response.ok){
      const msg=({
        401:'네이버 검색광고 API 인증 실패 — Customer ID·액세스 라이선스·비밀키를 다시 확인해 주세요.',
        403:'네이버 검색광고 API 접근 권한을 확인해 주세요.',
        429:'네이버 검색광고 API 호출 한도를 잠시 초과했습니다. 잠시 후 다시 시도해 주세요.',
      })[response.status]||`네이버 검색광고 API 조회 실패 (HTTP ${response.status})`;
      throw Error(msg);
    }

    const payload=await response.json();
    const list=Array.isArray(payload?.keywordList)?payload.keywordList:[];
    const rows=list.map(item=>{
      const keyword=String(item.relKeyword||'').replace(/\s+/g,'').trim();
      const pc=parseSearchCount(item.monthlyPcQcCnt);
      const mobile=parseSearchCount(item.monthlyMobileQcCnt);
      return {
        keyword,
        pc,
        mobile,
        total:pc+mobile,
        compIdx:String(item.compIdx||''),
      };
    }).filter(r=>r.keyword);

    if(cache.size>=120)cache.delete(cache.keys().next().value);
    cache.set(cacheKey,{at:clock(),rows});
    return rows;
  }

  async function verify(credentials){
    const rows=await queryRelated(['지오다노'],credentials);
    return {verified:true,verifiedAt:new Date(clock()).toISOString(),sampleCount:rows.length};
  }

  return {queryRelated,verify};
}
