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

export function parseSearchFloat(value){
  if(typeof value==='number'&&Number.isFinite(value))return Math.max(0,Math.round(value*100)/100);
  const text=String(value||'').trim();
  if(!text)return 0;
  if(/^<\s*10$/i.test(text))return 5;
  const num=Number(text.replace(/[^\d.]/g,''));
  return Number.isFinite(num)?Math.max(0,Math.round(num*100)/100):0;
}

/**
 * 네이버 검색광고 공식 API(월간검색량·광고밀도 plAvgDepth·클릭수·CTR)와
 * NAVER API HUB 쇼핑 인사이트(소분류 클릭 비중·최근 2주 상승률)를 결합해
 * 키워드별 실측 기회지수(0~100)와 등급(golden/rising/main/crowded)을 산출합니다.
 */
export function scoreKeywordOpportunity(adRow,shopRow=null){
  const total=Math.max(0,Number(adRow?.total)||0);
  const plAvgDepth=Number.isFinite(Number(adRow?.plAvgDepth))?Math.max(0,Number(adRow.plAvgDepth)):null;
  const compIdx=String(adRow?.compIdx||'');
  const aveMobileCtr=Math.max(0,Number(adRow?.aveMobileCtr)||0);
  const avePcCtr=Math.max(0,Number(adRow?.avePcCtr)||0);
  const aveCtr=aveMobileCtr>0||avePcCtr>0
    ?Math.round(((aveMobileCtr*0.75)+(avePcCtr*0.25))*100)/100
    :Math.max(0,Number(adRow?.aveCtr)||0);
  const aveTotalClicks=Math.max(0,Number(adRow?.aveTotalClicks)||((Number(adRow?.avePcClicks)||0)+(Number(adRow?.aveMobileClicks)||0)));

  const compBase=compIdx==='낮음'?0.28:compIdx==='중간'?0.62:compIdx==='높음'?0.95:0.6;
  const depthRatio=plAvgDepth===null?compBase:Math.min(1,plAvgDepth/15);
  const competitionDensity=Math.round(((compBase*0.45)+(depthRatio*0.55))*100)/100;

  // 1) 검색량 점수 (0~35)
  const volumeScore=total>0?Math.min(35,Math.round(Math.log10(total+10)*9.5)):0;
  // 2) 쇼핑 인사이트 실측 클릭 검증 점수 (0~30)
  let shopScore=0;
  if(shopRow){
    if(shopRow.status==='excluded')shopScore=-25;
    else if(shopRow.status==='verified')shopScore=18+Math.min(12,Math.round(Math.min(1,Number(shopRow.relativeScore)||0)*12));
    else if(shopRow.status==='mixed')shopScore=8+Math.min(6,Math.round(Math.min(1,Number(shopRow.relativeScore)||0)*6));
  }
  // 3) 클릭 효율 점수: CTR + 실제 월간 클릭수 (0~15)
  const ctrScore=Math.min(10,Math.round(aveCtr*3.2));
  const clickScore=aveTotalClicks>0?Math.min(5,Math.round(Math.log10(aveTotalClicks+1)*2.5)):0;
  // 4) 저경쟁 보너스 (0~12): 광고 밀도가 낮을수록 빈집 보너스
  const lowCompBonus=Math.round((1-competitionDensity)*12);
  // 5) 최근 2주 상승 모멘텀 보너스 (0~8)
  const momentumBonus=shopRow?.isRising?Math.min(8,4+Math.round(Math.max(0,(Number(shopRow.momentum)||1)-1.2)*5)):0;

  const opportunityScore=Math.max(0,Math.min(100,Math.round(volumeScore+shopScore+ctrScore+clickScore+lowCompBonus+momentumBonus)));

  let tier='main';
  if(shopRow?.status==='excluded'){
    tier='excluded';
  }else if(shopRow?.isRising&&(total>=100||shopRow.status==='verified')){
    tier='rising';
  }else if(total>=80&&((plAvgDepth!==null&&plAvgDepth<=6)||compIdx==='낮음'||(compIdx==='중간'&&total<=12000))&&opportunityScore>=48){
    tier='golden';
  }else if(compIdx==='높음'&&(plAvgDepth===null||plAvgDepth>=11)&&total<1500&&shopRow?.status!=='verified'){
    tier='crowded';
  }

  return {
    opportunityScore,
    competitionDensity,
    plAvgDepth,
    aveCtr,
    aveTotalClicks:Math.round(aveTotalClicks*10)/10,
    tier,
    tierLabel:({golden:'황금·저경쟁',rising:'최근 상승',main:'메인 유입',crowded:'경쟁 치열',excluded:'클릭 낮음'})[tier]||'메인 유입',
  };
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
  const inFlight=new Map();

  async function queryRelated(hintKeywords,credentials){
    if(!hasSearchAdCredentials(credentials)){
      throw Error('네이버 검색광고 API 설정(Customer ID · 액세스 라이선스 · 비밀키)이 필요합니다.');
    }
    const hints=[...new Set((Array.isArray(hintKeywords)?hintKeywords:[hintKeywords])
      .map(s=>String(s||'').replace(/\s+/g,'').trim())
      .filter(Boolean))].slice(0,5);
    if(!hints.length)return [];

    const sortedKey=[...hints].sort().join(',');
    const cacheKey=`${credentials.customerId}|${sortedKey}`;
    const hit=cache.get(cacheKey);
    if(hit&&clock()-hit.at<3600000)return hit.rows;
    if(inFlight.has(cacheKey))return inFlight.get(cacheKey);

    const reqPromise=(async()=>{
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
        const plAvgDepth=item.plAvgDepth===undefined||item.plAvgDepth===null||item.plAvgDepth===''
          ?null
          :parseSearchCount(item.plAvgDepth);
        const avePcClicks=parseSearchFloat(item.monthlyAvePcClkCnt);
        const aveMobileClicks=parseSearchFloat(item.monthlyAveMobileClkCnt);
        const avePcCtr=parseSearchFloat(item.monthlyAvePcCtr);
        const aveMobileCtr=parseSearchFloat(item.monthlyAveMobileCtr);
        const aveCtr=aveMobileCtr>0||avePcCtr>0
          ?Math.round(((aveMobileCtr*0.75)+(avePcCtr*0.25))*100)/100
          :0;
        return {
          keyword,
          pc,
          mobile,
          total:pc+mobile,
          compIdx:String(item.compIdx||''),
          plAvgDepth,
          avePcClicks,
          aveMobileClicks,
          aveTotalClicks:Math.round((avePcClicks+aveMobileClicks)*10)/10,
          avePcCtr,
          aveMobileCtr,
          aveCtr,
        };
      }).filter(r=>r.keyword);

      if(cache.size>=200)cache.delete(cache.keys().next().value);
      cache.set(cacheKey,{at:clock(),rows});
      return rows;
    })();

    inFlight.set(cacheKey,reqPromise);
    try{
      return await reqPromise;
    }finally{
      inFlight.delete(cacheKey);
    }
  }

  async function verify(credentials){
    const rows=await queryRelated(['지오다노'],credentials);
    return {verified:true,verifiedAt:new Date(clock()).toISOString(),sampleCount:rows.length};
  }

  return {queryRelated,verify};
}
