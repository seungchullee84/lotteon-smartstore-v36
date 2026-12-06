import {garmentSynonyms,featureSynonyms,titleFeatureGroups,titleCategoryAliases} from './apparel-title-synonyms.mjs';
import {buildKeywords,easyProductName,koreanTitle,SEARCH_KEYWORDS_MAX_LENGTH} from './product.mjs';
import {keywordCandidates,packKeywords,queryNaver} from './naver-keywords.mjs';
import {trendPeriod,interpretTrend} from './naver-title.mjs';

export const LOTTE_TITLE_RECOMMENDED_MAX=40;
export const LOTTE_TITLE_HARD_MAX=50;

// 롯데ON 공식 상품등록 가이드 반려·페널티 금칙어
const FORBIDDEN_PROMO_PATTERNS=[
  {label:'홍보/할인 문구',pattern:/최대\s*혜택가|최저가|특가|할인|세일|쿠폰|사은품|증정|1\+1|단독\s*최저가|한정\s*판매|백화점\s*동일|MD\s*추천|선물\s*포장/i},
  {label:'배송 문구',pattern:/무료\s*배송|당일\s*발송|당일\s*배송|총알\s*배송|익일\s*배송/i},
  {label:'과장/최상급 표현',pattern:/세계\s*최초|최고급|국내\s*유일|최상품|만병통치/i},
  {label:'모델/연예인명',pattern:/변우석|문가영|박현지/},
];

// 롯데ON 공식 허용 특수기호 외 불허 특수기호/이모지 감지
const DISALLOWED_SYMBOL_RE=/[^\p{L}\p{N}\s\-_.,/()\[\]:%+&*]/u;

// 동의어 중복 검사용 통합 그룹
const DUPLICATE_SYNONYM_GROUPS=[
  ...Object.values(garmentSynonyms).filter(list=>list.length>1),
  ...featureSynonyms.map(g=>g.variants).filter(list=>list.length>1),
  ['덕다운','오리털'],
  ['구스다운','거위털'],
  ['패딩조끼','패딩베스트'],
  ['니트조끼','니트베스트'],
];

const SEASON_ENGLISH_RE=/\b(?:2[0-9]\s*(?:SS|FW|S\/S|F\/W)|NEW|BEST|HOT|SALE)\b/i;

function normalizeToken(value){
  return String(value||'').replace(/\s+/g,'').toLowerCase();
}

export function cleanLotteForbidden(text){
  let out=String(text||'');
  out=out.replace(/\[[^\]]*\]/g,' ');
  for(const {pattern} of FORBIDDEN_PROMO_PATTERNS){
    out=out.replace(new RegExp(pattern.source,'gi'),' ');
  }
  out=out.replace(SEASON_ENGLISH_RE,' ');
  // 하이픈(-, –, —) 및 영문 결합 잔여 기호는 상품명에 남기지 않고 공백으로 제거
  out=out.replace(/[-–—_\/]+/g,' ');
  out=out.replace(DISALLOWED_SYMBOL_RE,' ');
  return out.replace(/\s+/g,' ').trim();
}

function detectKind(product,source){
  const matchIn=text=>{
    const clean=String(text||'').replace(/버튼\s*다운/g,'');
    const checks=[
      [/벨트/,'벨트'],
      [/머플러|목도리/,'머플러'],
      // 베스트/조끼는 '패딩 베스트', '니트 베스트', '아우터 > 자켓 > 베스트'보다 최우선 판정!
      [/조끼|베스트/,'조끼'],
      [/슬랙스/,'슬랙스'],
      [/청바지|데님\s*(?:팬츠|바지)/,'청바지'],
      [/반바지|쇼츠|쇼트\s*팬츠/,'반바지'],
      [/레깅스/,'레깅스'],
      [/바지|팬츠|트라우저/,'바지'],
      [/(?<!트리)코트/,'코트'],
      [/패딩|푸퍼|다운/,'패딩'],
      [/바람막이|윈드브레이커/,'바람막이'],
      [/자켓|재킷/,'자켓'],
      [/점퍼/,'점퍼'],
      [/가디건|카디건/,'가디건'],
      [/니트|스웨터|풀오버/,'니트'],
      [/후드|후디/,'후드티'],
      [/맨투맨|스웨트셔츠|스웻셔츠/,'맨투맨'],
      [/블라우스/,'블라우스'],
      [/셔츠|남방/,'셔츠'],
      [/원피스|드레스/,'원피스'],
      [/스커트|치마/,'스커트'],
      [/티셔츠|긴팔\s*티|반팔\s*티/,'티셔츠'],
    ];
    for(const [re,kind] of checks){
      if(re.test(clean))return kind;
    }
    return '';
  };
  // 1순위: 실제 상품명(rawName/name)에서 먼저 판정 (상위 카테고리 '자켓/코트' 오분류 방지)
  const fromTitle=matchIn([product?.rawName,product?.name].filter(Boolean).join(' '));
  if(fromTitle)return fromTitle;
  // 2순위: 전체 소스 및 카테고리
  const fromSource=matchIn(source);
  if(fromSource)return fromSource;
  return matchIn([product?.category?.channelSmall,product?.category?.commonSmall].filter(Boolean).join(' '));
}

function findDuplicateSynonymPairs(title){
  const text=String(title||'');
  const found=[];
  for(const group of DUPLICATE_SYNONYM_GROUPS){
    const matched=group.filter(word=>{
      if(word.length<=1)return false;
      const escaped=word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      return new RegExp(`(?:^|[\\s/,-])${escaped}(?=$|[\\s/,-]|티|바지|팬츠|니트|자켓|점퍼|코트|셔츠|패딩|가디건)`,'i').test(text);
    });
    const distinct=[];
    for(const m of matched){
      if(!distinct.some(prev=>prev.includes(m)||m.includes(prev)))distinct.push(m);
    }
    if(distinct.length>=2){
      found.push(distinct.slice(0,2));
    }
  }
  return found;
}

export function auditLotteSeo({name='',keywords='',product=null}={}){
  const title=String(name||'').trim();
  const kwText=String(keywords||'').trim();
  const issues=[];
  const warnings=[];
  const goods=[];

  // 1. 상품명 검사
  if(!title){
    issues.push('상품명이 비어 있습니다.');
  }else{
    if(/지오다노|giordano/i.test(title)){
      warnings.push('상품명에 브랜드명(지오다노)이 포함되어 있습니다. 롯데ON은 브랜드 필드에서 자동 노출되므로 제외하는 것이 유리합니다.');
    }else{
      goods.push('브랜드명 중복 제외 준수');
    }
    for(const {label,pattern} of FORBIDDEN_PROMO_PATTERNS){
      const m=title.match(pattern);
      if(m)issues.push(`상품명 금칙어 감지 (${label}: "${m[0]}") — 승인 반려 사유`);
    }
    if(DISALLOWED_SYMBOL_RE.test(title)){
      issues.push('롯데ON 불허 특수기호/이모지가 포함되어 있습니다.');
    }
    if(/[-–—]/.test(title)){
      issues.push('상품명에 하이픈(-)은 사용할 수 없습니다.');
    }
    if(SEASON_ENGLISH_RE.test(title)){
      warnings.push('영문 시즌/홍보 표기(26FW 등)가 포함되어 있습니다. (2-B 정책: 한글+품번 유지)');
    }
    const dupSynonyms=findDuplicateSynonymPairs(title);
    for(const pair of dupSynonyms){
      warnings.push(`상품명 동의어 중복 감지 (${pair.join(' / ')}) — 대표어 1개만 남기고 나머지는 검색키워드로 이동 권장`);
    }
    if(title.length>LOTTE_TITLE_HARD_MAX){
      warnings.push(`상품명이 ${title.length}자로 너무 깁니다. 핵심 키워드 중심 40자 이내를 권장합니다.`);
    }else if(title.length>LOTTE_TITLE_RECOMMENDED_MAX){
      warnings.push(`상품명이 ${title.length}자입니다. 40자 이내로 줄이면 모바일 가독성과 검색 적합도가 올라갑니다.`);
    }else if(title.length>=14){
      goods.push(`상품명 간결성 우수 (${title.length}자)`);
    }
    if(product?.style&&!title.includes(product.style)){
      warnings.push(`상품명에 6자리 품번(${product.style})이 빠져 있습니다.`);
    }
  }

  // 2. 검색키워드(40자) 검사
  const kwList=kwText?kwText.split(',').map(s=>s.trim()).filter(Boolean):[];
  const uniqueKw=[...new Set(kwList.map(normalizeToken))];
  if(!kwText){
    issues.push('검색키워드가 비어 있습니다.');
  }else{
    if(kwText.length>SEARCH_KEYWORDS_MAX_LENGTH){
      issues.push(`검색키워드가 ${kwText.length}자로 40자 제한을 초과했습니다.`);
    }else if(kwText.length>=34){
      goods.push(`검색키워드 40자 한도 최적화 (${kwText.length}/40자)`);
    }else{
      warnings.push(`검색키워드가 ${kwText.length}/40자입니다. 비중복 확장 키워드를 더 채워 유입을 넓힐 수 있습니다.`);
    }
    if(kwList[0]!=='지오다노'){
      warnings.push('첫 번째 검색키워드가 "지오다노"가 아닙니다. (1-B 정책: 지오다노 유지)');
    }
    if(uniqueKw.length<kwList.length){
      warnings.push('검색키워드에 중복 단어가 있습니다.');
    }
    for(const {label,pattern} of FORBIDDEN_PROMO_PATTERNS){
      const m=kwText.match(pattern);
      if(m)issues.push(`검색키워드 금칙어 감지 (${label}: "${m[0]}")`);
    }
  }

  // 3. 상품명 ↔ 검색키워드 비중복 확장률 검사
  const titleNoSpace=normalizeToken(title);
  const nonBrandKw=kwList.filter(k=>k!=='지오다노');
  const expandedKw=nonBrandKw.filter(k=>!titleNoSpace.includes(normalizeToken(k)));
  const overlapCount=nonBrandKw.length-expandedKw.length;
  if(nonBrandKw.length>0){
    if(expandedKw.length>=Math.max(2,Math.ceil(nonBrandKw.length*0.6))){
      goods.push(`비중복 확장 키워드 ${expandedKw.length}/${nonBrandKw.length}개 확보`);
    }else if(overlapCount>=2){
      warnings.push(`검색키워드 중 ${overlapCount}개가 상품명과 그대로 겹칩니다. 동의어·계절·별칭으로 교체하면 노출 범위가 넓어집니다.`);
    }
  }

  let score=100;
  score-=issues.length*22;
  score-=warnings.length*9;
  score=Math.max(0,Math.min(100,score));

  return {
    ok:issues.length===0,
    score,
    titleLength:title.length,
    keywordLength:kwText.length,
    keywordCount:kwList.length,
    expandedKeywordCount:expandedKw.length,
    issues,
    warnings,
    goods,
  };
}

async function rankTermsWithNaver(terms,credentials,fetchImpl){
  const unique=[...new Set(terms.map(t=>String(t||'').trim()).filter(Boolean))];
  if(!unique.length||!credentials?.clientId||!credentials?.clientSecret)return null;
  if(unique.length===1)return new Map([[unique[0],1]]);
  const period=trendPeriod();
  const anchor=unique[0];
  const batches=[];
  for(let i=1;i<unique.length;i+=4)batches.push([anchor,...unique.slice(i,i+4)]);
  const scores=new Map();
  for(const batch of batches){
    const request={...period,keywordGroups:batch.map(k=>({groupName:k,keywords:[k]}))};
    const payload=await queryNaver(credentials,request,fetchImpl);
    const parsed=interpretTrend(payload,request,batch.map(k=>({keyword:k})));
    const anchorTotal=parsed[0]?.points?.reduce((n,p)=>n+p.ratio,0)||0;
    if(!anchorTotal)continue;
    for(const entry of parsed){
      const sum=entry.points.reduce((n,p)=>n+p.ratio,0);
      scores.set(entry.keyword,sum/anchorTotal);
    }
  }
  return scores.size?scores:null;
}

function extractVerifiedMaterialToken(product,source){
  const material=String(product?.material||'').normalize('NFKC').trim();
  const text=source+' '+material;
  const verified=product?.noticeVerified||product?.fieldStatus?.material==='공식 이미지 대조 완료';
  if(/코듀로이|골덴/.test(text))return '코듀로이';
  if(/캐시미어/.test(text))return '캐시미어';
  if(/구스\s*다운|거위털/.test(text))return '구스다운';
  if(/덕\s*다운|오리털/.test(text))return '덕다운';
  if(/플리스|후리스|fleece/i.test(text))return '플리스';
  if(/린넨|리넨/.test(text))return '린넨';
  if(/데님|청바지/.test(text))return '데님';
  if(/(?<!겨)울\s*\d|모직|울\s*블렌|울\s*혼방/.test(text))return '울';
  if(verified&&/^(?:면|코튼|cotton)\s*100\s*%$/i.test(material))return '면100%';
  if(/가죽|레더|소\s*가죽/.test(text))return '가죽';
  return '';
}

function extractFitTokens(source){
  const fits=[];
  const map=[
    [/와이드\s*핏|와이드/,'와이드'],
    [/오버\s*핏|오버사이즈/,'오버핏'],
    [/세미\s*오버/,'세미오버핏'],
    [/릴렉스\s*핏|루즈\s*핏/,'루즈핏'],
    [/테이퍼드/,'테이퍼드'],
    [/스트레이트/,'스트레이트'],
    [/슬림\s*핏/,'슬림핏'],
    [/레귤러\s*핏/,'레귤러핏'],
    [/부츠컷/,'부츠컷'],
    [/배럴|벌룬/,'배럴핏'],
    [/크롭/,'크롭'],
  ];
  for(const [re,label] of map){
    if(re.test(source)){fits.push(label);break;}
  }
  return fits;
}

function buildLotteExpansionCandidates(product,finalTitle){
  const titleNoSpace=normalizeToken(finalTitle);
  const rawSource=[product.rawName,product.name,product.material,...(product.sourceCategory||[])].filter(Boolean).join(' ');
  const sex=['남성','여성'].includes(product.gender)?product.gender:'';
  const sexAlias=sex==='남성'?'남자':sex==='여성'?'여자':'';
  const kind=detectKind(product,rawSource);
  const candidates=[];
  const push=term=>{
    const clean=String(term||'').replace(/\s+/g,'').trim();
    if(!clean||clean==='지오다노'||clean.length>14)return;
    if(FORBIDDEN_PROMO_PATTERNS.some(f=>f.pattern.test(clean)))return;
    if(DISALLOWED_SYMBOL_RE.test(clean))return;
    if(!candidates.includes(clean))candidates.push(clean);
  };

  // 1) 성별 별칭 + 품목 (상품명이 '남성'이면 키워드는 '남자OO'로 확장!)
  const kindSynonymsMap={
    바지:['팬츠','바지','캐주얼바지','데일리바지'],
    슬랙스:['슬랙스','정장바지','면바지','팬츠'],
    청바지:['데님팬츠','청바지','진팬츠','데님바지'],
    반바지:['쇼츠','반바지','하프팬츠'],
    니트:['스웨터','니트','니트티','풀오버'],
    가디건:['가디건','카디건','니트가디건'],
    맨투맨:['스웨트셔츠','맨투맨','스웻셔츠','긴팔티'],
    후드티:['후드티','후드티셔츠','후디','후드맨투맨'],
    티셔츠:['티셔츠','긴팔티','반팔티','이너티'],
    셔츠:['셔츠','남방','캐주얼셔츠'],
    블라우스:['블라우스','여성셔츠'],
    패딩:['패딩점퍼','패딩자켓','아우터','겨울점퍼'],
    코트:['코트','겨울코트','아우터'],
    자켓:['재킷','자켓','캐주얼자켓','아우터'],
    점퍼:['점퍼','아우터','블루종'],
    바람막이:['윈드브레이커','바람막이','바람막이점퍼'],
    조끼:/니트|스웨터|울|캐시미어/.test(rawSource)
      ?['니트조끼','조끼','니트베스트','베스트','스웨터조끼']
      :['경량조끼','패딩조끼','조끼','경량베스트','베스트','패딩베스트'],
    벨트:['벨트','정장벨트','가죽벨트'],
    머플러:['목도리','머플러','겨울목도리'],
  };

  const synonyms=kindSynonymsMap[kind]||(kind?[kind]:[]);
  for(const syn of synonyms){
    if(sexAlias)push(sexAlias+syn);
    push(syn);
  }

  // 2) 상품명에 못 담은 핵심 동의어·별칭 (근거 기반!)
  const expansionPairs=[
    [/코듀로이|골덴/,['골덴바지','골덴팬츠','코듀로이팬츠','코듀로이바지']],
    [/플리스|후리스|fleece/i,['후리스','플리스자켓','후리스집업','뽀글이']],
    [/기모|브러[시쉬]드|brushed/i,['기모바지','기모팬츠','기모티','기모맨투맨','겨울바지','겨울옷','방한']],
    [/와이드/,['통바지','와이드팬츠','루즈핏']],
    [/오버\s*핏|오버사이즈/,['루즈핏','박시핏','오버사이즈']],
    [/밴딩/,['허리밴딩','편한바지','스판바지']],
    [/테리|쭈리/,['쭈리','프렌치테리']],
    [/스트라이프|단가라|줄무늬/,['단가라','줄무늬']],
    [/터틀|폴라|목폴라/,['목폴라','폴라티','터틀넥']],
    [/브이넥|v\s*넥/i,['브이넥','V넥니트']],
    [/라운드|크루\s*넥/,['크루넥','라운드넥']],
    [/경량/,kind==='조끼'?['경량조끼','경량패딩조끼','가벼운조끼','이너조끼']:['경량패딩','경량점퍼','가벼운패딩']],
    [/덕\s*다운|오리털/,['오리털패딩','덕다운','다운점퍼']],
    [/구스\s*다운|거위털/,['거위털패딩','구스다운','다운점퍼']],
    [/지워머|발열|히트/,['발열내의','히트텍','보온내의','겨울내복']],
    [/케이블|꽈배기/,['꽈배기니트','케이블니트']],
    [/퀼팅|누빔/,['누빔자켓','퀼팅점퍼']],
    [/린넨|리넨/,['마바지','마셔츠','여름셔츠','리넨']],
    [/캐시미어/,['캐시미어니트','울니트']],
    [/스누피|피너츠/,['스누피','캐릭터티','스누피맨투맨','스누피후드']],
  ];

  for(const [re,terms] of expansionPairs){
    if(!re.test(rawSource))continue;
    for(const term of terms){
      // 품목 불일치 방지 (예: 상의인데 '기모바지'가 붙지 않도록)
      if(/바지|팬츠/.test(term)&&!['바지','슬랙스','청바지','반바지'].includes(kind))continue;
      if(/티|맨투맨|후드/.test(term)&&!['티셔츠','맨투맨','후드티','니트'].includes(kind))continue;
      if(/패딩|점퍼|자켓/.test(term)&&!['패딩','점퍼','자켓','바람막이','조끼'].includes(kind))continue;
      if(/셔츠/.test(term)&&!['셔츠','블라우스'].includes(kind))continue;
      if(/니트/.test(term)&&!['니트','가디건','조끼'].includes(kind))continue;
      push(term);
    }
  }

  // 3) 근거 기반 계절·착용상황 확장
  if(/기모|패딩|다운|플리스|후리스|코듀로이|울|캐시미어|머플러|지워머|겨울/.test(rawSource)){
    if(kind)push('겨울'+kind);
    push('겨울코디');
  }else if(/린넨|반팔|반바지|민소매|여름/.test(rawSource)){
    if(kind)push('여름'+kind);
  }
  if(['슬랙스','셔츠','블라우스','코트','가디건','니트'].includes(kind))push('오피스룩');
  if(['바지','청바지','맨투맨','후드티','티셔츠','니트','가디건','자켓','점퍼','패딩'].includes(kind))push('데일리룩');

  // 4) 기존 keywordCandidates(로컬 조사자료 포함) 병합 (조끼/베스트에는 자켓/재킷/점퍼 혼입 차단!)
  for(const k of keywordCandidates(product)){
    if(kind==='조끼'&&/자켓|재킷|점퍼|코트|바지|팬츠/.test(k))continue;
    if(kind==='패딩'&&!/덕\s*다운|오리털|구스\s*다운|거위털/.test(rawSource)&&/다운|오리털|거위털/.test(k))continue;
    push(k);
  }

  // 상품명에 이미 들어간 단어는 후순위, 상품명에 없는 비중복 확장어를 최우선으로 분리!
  const nonOverlapping=[];
  const overlapping=[];
  for(const term of candidates){
    const norm=normalizeToken(term);
    if(!titleNoSpace.includes(norm))nonOverlapping.push(term);
    else overlapping.push(term);
  }
  return {nonOverlapping,overlapping,all:[...nonOverlapping,...overlapping]};
}

export async function optimizeLotteSeo(product,{currentTitle,naverCredentials,fetchImpl=fetch}={}){
  const baseProduct={...product};
  const rawSource=[product.rawName,product.name,product.material,...(product.sourceCategory||[])].filter(Boolean).join(' ');
  const sex=['남성','여성'].includes(product.gender)?product.gender:'';
  const style=String(product.style||'').trim();
  const kind=detectKind(product,rawSource);

  // 1) 상품명 기본 베이스 생성 (2-B 정책: 영문 시즌 제외 · 한글 + 품번)
  let baseTitle=koreanTitle(cleanLotteForbidden(product.rawName||currentTitle||product.name||''),sex,style);
  const titleNotes=[];

  // 2) 네이버 API로 핵심 동의어 1개 선택 (연결된 경우에만 실행)
  let usedNaverApi=false;
  const featureGroups=titleFeatureGroups(rawSource,product);
  const categoryAliases=kind?titleCategoryAliases(product,kind).filter(a=>/^[가-힣]+$/.test(a)):[];

  if(naverCredentials?.clientId&&naverCredentials?.clientSecret){
    try{
      // 품목 대표어 비교 (예: 바지 vs 팬츠, 니트 vs 스웨터, 자켓 vs 재킷)
      if(categoryAliases.length>=2){
        const prefix=sex?sex+' ':'';
        const queries=categoryAliases.slice(0,4).map(a=>prefix+a);
        const scores=await rankTermsWithNaver(queries,naverCredentials,fetchImpl);
        if(scores){
          usedNaverApi=true;
          const bestQuery=[...scores.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];
          const bestAlias=bestQuery?.replace(prefix,'').trim();
          if(bestAlias){
            for(const alias of categoryAliases){
              if(alias!==bestAlias&&baseTitle.includes(alias)){
                baseTitle=baseTitle.replace(new RegExp(alias,'g'),bestAlias);
                titleNotes.push(`품목 대표어 검색량 최적화: ${alias} → ${bestAlias}`);
                break;
              }
            }
          }
        }
      }
    }catch{
      // API 오류 시에도 규칙 기반 최적화는 안전하게 계속 진행
    }
  }

  // 3) 고시·상세에서 확인된 핵심 소재/핏이 상품명에 누락되어 있으면 자동 보강 (40자 이내 유지)
  const verifiedMaterial=extractVerifiedMaterialToken(product,rawSource);
  const fits=extractFitTokens(rawSource);
  const tokens=baseTitle.split(/\s+/).filter(Boolean);
  const hasStyle=style&&tokens.at(-1)===style;
  const coreTokens=hasStyle?tokens.slice(0,-1):tokens;

  const insertBeforeKind=(word)=>{
    if(!word)return;
    const normTitle=normalizeToken(coreTokens.join(' '));
    if(normTitle.includes(normalizeToken(word)))return;
    // 동의어가 이미 들어가 있으면 중복 삽입 방지
    for(const grp of DUPLICATE_SYNONYM_GROUPS){
      if(grp.includes(word)&&grp.some(v=>normTitle.includes(normalizeToken(v))))return;
    }
    const candidate=[...coreTokens];
    const insertIdx=sex&&candidate[0]===sex?1:0;
    candidate.splice(insertIdx,0,word);
    const preview=[...candidate,...(style?[style]:[])].join(' ');
    if(preview.length<=LOTTE_TITLE_RECOMMENDED_MAX){
      coreTokens.splice(insertIdx,0,word);
      titleNotes.push(`고시/공식 근거 보강: ${word}`);
    }
  };

  if(verifiedMaterial)insertBeforeKind(verifiedMaterial);
  for(const fit of fits)insertBeforeKind(fit);

  // 중복 단어 및 금칙어·하이픈 최종 정화 + 동의어 중복 제거
  const deduped=[];
  for(const rawTok of coreTokens){
    const tok=String(rawTok||'').replace(/[-–—]+/g,' ').trim();
    if(!tok||tok===style||/지오다노/i.test(tok))continue;
    for(const part of tok.split(/\s+/)){
      if(!part||part===style||/지오다노/i.test(part))continue;
      if(deduped.some(prev=>normalizeToken(prev)===normalizeToken(part)))continue;
      deduped.push(part);
    }
  }
  let optimizedTitle=[...deduped,...(style?[style]:[])].join(' ').trim();
  // 40자 초과 시 뒤쪽 보조 토큰부터 단어 단위로 정리 (성별·품목·품번 보존)
  while(optimizedTitle.length>LOTTE_TITLE_RECOMMENDED_MAX&&deduped.length>3){
    deduped.splice(deduped.length-2,1);
    optimizedTitle=[...deduped,...(style?[style]:[])].join(' ').trim();
  }

  // 4) 롯데ON 40자 검색키워드 "비중복 확장형" 재정립 (1-B 정책: 지오다노 맨 앞 고정)
  const expansion=buildLotteExpansionCandidates({...baseProduct,name:optimizedTitle},optimizedTitle);
  let rankedKeywords=[...expansion.nonOverlapping,...expansion.overlapping];

  if(naverCredentials?.clientId&&naverCredentials?.clientSecret&&expansion.nonOverlapping.length>=2){
    try{
      const pool=expansion.nonOverlapping.slice(0,16);
      const scores=await rankTermsWithNaver(pool,naverCredentials,fetchImpl);
      if(scores){
        usedNaverApi=true;
        const scoredNonOverlap=pool
          .map(k=>({k,score:scores.get(k)??0}))
          .sort((a,b)=>b.score-a.score)
          .map(x=>x.k);
        rankedKeywords=[...new Set([...scoredNonOverlap,...expansion.nonOverlapping,...expansion.overlapping])];
      }
    }catch{
      // API 미연결·오류 시 비중복 우선순위 유지
    }
  }

  const optimizedKeywords=packKeywords(rankedKeywords,SEARCH_KEYWORDS_MAX_LENGTH);
  const audit=auditLotteSeo({name:optimizedTitle,keywords:optimizedKeywords,product});

  return {
    title:optimizedTitle,
    keywords:optimizedKeywords,
    audit,
    usedNaverApi,
    policy:{keepBrandKeyword:true,includeSeasonInTitle:false},
    notes:titleNotes,
    expandedPreview:expansion.nonOverlapping.slice(0,12),
    fallbackKeywords:buildKeywords({...baseProduct,name:optimizedTitle}),
  };
}
