import {garmentSynonyms,featureSynonyms,titleCategoryAliases} from './apparel-title-synonyms.mjs';
import {buildKeywords,koreanTitle,SEARCH_KEYWORDS_MAX_LENGTH,SEARCH_KEYWORDS_MAX_BYTES,utf8ByteLength} from './product.mjs';
import {keywordCandidates,queryNaver} from './naver-keywords.mjs';
import {trendPeriod,interpretTrend} from './naver-title.mjs';
import {auditItemscoutKeywords} from './itemscout-categories.mjs';
import {createSearchAdClient,hasSearchAdCredentials,scoreKeywordOpportunity} from './naver-searchad.mjs';
import {createShoppingInsightClient,hasShoppingInsightCredentials,normalizeShoppingKeyword} from './naver-shopping.mjs';
import {computeStoreKeywordBoost,normalizeStoreKeyword} from './store-conversion-learning.mjs';

export const LOTTE_TITLE_RECOMMENDED_MAX=35;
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
  ['크루넥','라운드','라운드넥'],
  ['하프집업','반집업','하프집'],
  ['목넥','모크넥','하이넥','반목'],
  ['히든밴딩','밴딩'],
  ['쿨링','냉감'],
  ['솔리드','무지'],
  ['울혼방','울블렌드'],
  ['레더','가죽'],
];

const SEASON_ENGLISH_RE=/\b(?:2[0-9]\s*(?:SS|FW|S\/S|F\/W)|NEW|BEST|HOT|SALE)\b/i;

// 타 브랜드 혼입 차단용 (검색광고 연관어 필터)
const OTHER_BRAND_RE=/유니클로|스파오|탑텐|에잇세컨즈|무신사|자라|폴로|랄프로렌|노스페이스|나이키|아디다스|뉴발란스|코스|빈폴|헤지스|라코스테|파타고니아|디스커버리|네파|아이더|케이투|K2|내셔널지오그래픽|코오롱|블랙야크|몽벨/i;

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
  out=out.replace(/[-–—_\/]+/g,' ');
  out=out.replace(DISALLOWED_SYMBOL_RE,' ');
  return out.replace(/\s+/g,' ').trim();
}

// 성별 보완: product.gender가 비어 있으면 sourceCategory·category에서 추론
export function resolveEffectiveGender(product){
  if(['남성','여성'].includes(product?.gender))return product.gender;
  const src=[
    ...(Array.isArray(product?.sourceCategory)?product.sourceCategory:[]),
    product?.category?.commonMajor,
    product?.category?.channelMajor,
  ].filter(Boolean).join(' ');
  const hasMen=/\bMEN\b|남성|남자/i.test(src);
  const hasWomen=/\bWOMEN\b|여성|여자/i.test(src);
  if(hasMen&&!hasWomen)return '남성';
  if(hasWomen&&!hasMen)return '여성';
  return '';
}

// 팩트 기반 품목 판정: 1순위 상품명(rawName/name) → 2순위 롯데ON 확정 분류만 사용!
// (공식몰 메뉴 sourceCategory나 상세설명 코디 문구는 오매핑 원인이므로 절대 사용하지 않음)
// 주의: '티셔츠'는 '셔츠'보다 반드시 먼저 검사해야 함!
export function detectKind(product){
  const matchIn=text=>{
    const clean=String(text||'').replace(/버튼\s*다운/g,'');
    const checks=[
      [/벨트/,'벨트'],
      [/머플러|목도리/,'머플러'],
      [/우산|양산/,'우산'],
      [/볼캡|비니|버킷햇|야구모자|캡모자|모자/,'모자'],
      [/(?<!니트릴)장갑|글러브/,'장갑'],
      [/양말|삭스/,'양말'],
      [/토트백|에코백|백팩|크로스백|숄더백|가방/,'가방'],
      [/발열\s*내의|보온\s*내의|히트텍|내복|내의/,'내의'],
      [/조끼|베스트/,'베스트'],
      [/슬랙스/,'슬랙스'],
      [/청바지|데님\s*(?:팬츠|바지|진)/,'청바지'],
      [/반바지|쇼츠|쇼트\s*팬츠|버뮤다/,'반바지'],
      [/레깅스/,'레깅스'],
      [/바지|팬츠|트라우저|치노/,'바지'],
      [/(?<!트리)코트/,'코트'],
      [/패딩|푸퍼|다운/,'패딩'],
      [/바람막이|윈드브레이커/,'바람막이'],
      [/자켓|재킷|트러커|트위드/,'자켓'],
      [/점퍼|블루종/,'점퍼'],
      [/가디건|카디건/,'가디건'],
      [/원피스|드레스/,'원피스'],
      [/스커트|치마/,'스커트'],
      [/맨투맨|스웨트셔츠|스웻셔츠/,'맨투맨'],
      [/(?:테리|스웨트|스웻|기모|프렌치).*풀오버|풀오버.*(?:테리|스웨트|스웻)/,'맨투맨'],
      [/니트|스웨터|풀오버/,'니트'],
      [/후드|후디/,'후드티'],
      [/카라\s*티|폴로\s*(?:티|셔츠)?|피케\s*(?:티|폴로)?|\bpk\s*티/i,'카라티'],
      [/티셔츠|긴팔\s*티|반팔\s*티|이너\s*티|기본\s*티|라운드\s*티|민소매|나시|슬리브리스|브라탑/,'티셔츠'],
      [/블라우스/,'블라우스'],
      [/셔츠|남방/,'셔츠'],
      [/집업/,'점퍼'],
      [/데님/,'청바지'],
    ];
    for(const [re,kind] of checks){
      if(re.test(clean))return kind;
    }
    return '';
  };
  const fromTitle=matchIn([product?.rawName,product?.name].filter(Boolean).join(' '));
  if(fromTitle)return fromTitle;
  return matchIn([product?.category?.commonSmall,product?.category?.channelSmall].filter(Boolean).join(' '));
}

function findDuplicateSynonymPairs(title){
  const text=String(title||'');
  const found=[];
  for(const group of DUPLICATE_SYNONYM_GROUPS){
    const matched=group.filter(word=>{
      if(word.length<=1)return false;
      const escaped=word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      return new RegExp(`(?:^|[\\s/,-]|남성|여성|남자|여자)${escaped}(?=$|[\\s/,-]|티|바지|팬츠|니트|자켓|점퍼|코트|셔츠|패딩|가디건|베스트|조끼)`,'i').test(text);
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
      warnings.push(`상품명이 ${title.length}자로 너무 깁니다. 핵심 키워드 중심 ${LOTTE_TITLE_RECOMMENDED_MAX}자 이내를 권장합니다.`);
    }else if(title.length>LOTTE_TITLE_RECOMMENDED_MAX){
      warnings.push(`상품명이 ${title.length}자입니다. ${LOTTE_TITLE_RECOMMENDED_MAX}자 이내로 줄이면 모바일 가독성과 검색 적합도가 올라갑니다.`);
    }else if(title.length>=14){
      goods.push(`상품명 간결성 우수 (${title.length}자)`);
    }
    if(product?.style&&!title.includes(product.style)){
      warnings.push(`상품명에 6자리 품번(${product.style})이 빠져 있습니다.`);
    }
  }

  const kwList=kwText?kwText.split(',').map(s=>s.trim()).filter(Boolean):[];
  const uniqueKw=[...new Set(kwList.map(normalizeToken))];
  const kwBytes=utf8ByteLength(kwText);
  if(!kwText){
    issues.push('검색키워드가 비어 있습니다.');
  }else{
    if(kwText.length>SEARCH_KEYWORDS_MAX_LENGTH||kwBytes>SEARCH_KEYWORDS_MAX_BYTES){
      issues.push(`검색키워드가 ${kwText.length}자(${kwBytes}바이트)로 40자 제한(100바이트)을 초과했습니다.`);
    }else if(kwBytes>=85||kwText.length>=30){
      goods.push(`검색키워드 한도 최적화 (${kwText.length}자 · ${kwBytes}/100B)`);
    }else{
      warnings.push(`검색키워드가 ${kwText.length}자(${kwBytes}/100B)입니다. 비중복 확장 키워드를 더 채워 유입을 넓힐 수 있습니다.`);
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
    keywordBytes:kwBytes,
    keywordCount:kwList.length,
    expandedKeywordCount:expandedKw.length,
    issues,
    warnings,
    goods,
  };
}

// 공식 고시 소재 + 상품명만 사용 (상세설명 코디/부정 문구 배제!)
function extractVerifiedMaterialToken(product){
  const titleText=[product?.rawName,product?.name].filter(Boolean).join(' ');
  const material=String(product?.material||'').normalize('NFKC').trim();
  const text=titleText+' '+material;
  const verified=product?.noticeVerified||product?.fieldStatus?.material==='공식 이미지 대조 완료';
  if(/코듀로이|골덴/.test(text))return '코듀로이';
  if(/캐시미어/.test(text))return '캐시미어';
  if(/구스\s*다운|거위털/.test(text))return '구스다운';
  if(/덕\s*다운|오리털/.test(text))return '덕다운';
  if(/플리스|후리스|fleece/i.test(text))return '플리스';
  if(/린넨|리넨/.test(text))return '린넨';
  if(/시어서커/.test(text))return '시어서커';
  if(/옥스포드|옥스퍼드/.test(titleText))return '옥스포드';
  if(/포플린/.test(titleText))return '포플린';
  if(/데님|청바지/.test(titleText))return '데님';
  if(/(?<!겨)울\s*\d|모직|울\s*블렌|울\s*혼방/.test(text))return '울';
  if(/^(?:면|코튼|cotton)\s*100\s*%$/i.test(material))return '면100%';
  if(/가죽|레더|소\s*가죽/.test(text)){
    return /합성\s*가죽|인조\s*가죽|신세틱|폴리우레탄|\bPU\b/i.test(text)?'레더':'가죽';
  }
  return '';
}

// 공식 설명에서 부정 문구('~없는', '~아닌')와 코디 추천 문구('~안에 레이어드', '~와 매치')를 제거한 뒤 긍정 특징만 추출
function extractOfficialFeatureTokens(product,kind){
  const desc=stripOfficialChartBlocks(product?.officialDescription||'');
  const titleText=[product?.rawName,product?.name].filter(Boolean).join(' ');
  const safeSentences=desc
    .split(/[.!?。\n]+/)
    .map(s=>s.trim())
    .filter(s=>s&&!/믹스\s*매치|어울리|함께\s*착용|레이어드\s*하기/.test(s))
    .map(s=>s.replace(/[가-힣A-Za-z0-9]+\s*(?:이|가)?\s*없는/g,' '));
  const safeDesc=safeSentences.join(' ');
  const combined=titleText+' '+safeDesc;

  const features=[];
  const push=word=>{if(word&&!features.includes(word))features.push(word);};

  // 가공·기능·조직 (덕다운/구스다운 패딩·울 니트는 주머니 안감/브러시드 가공 문구로 '기모' 오탐 방지 — 원본 상품명 명시 시만 허용)
  const gimoCheckCombined=combined.replace(/비\s*기모|노\s*기모|무\s*기모|안\s*기모|기모\s*없/g,' ');
  const isDownOrWoolItem=kind==='패딩'||kind==='니트'||/덕\s*다운|오리털|구스\s*다운|거위털|메리노\s*울|캐시미어|(?<!겨)울\s*(?:\d|블렌|혼방)/.test([titleText,product?.material].filter(Boolean).join(' '));
  if(isDownOrWoolItem?/기모/.test(titleText):/기모|브러[시쉬]드|brushed/i.test(gimoCheckCombined))push('기모');
  if(/냉감|쿨링|쿨맥스|쿨\s*터치|아이스/.test(combined))push('냉감');
  if(/경량/.test(combined))push('경량');
  if(/피케|폴로/.test(titleText)&&kind==='카라티')push('피케');
  if(/치노/.test(titleText)&&kind==='바지')push('치노');
  if(/버뮤다|5부/.test(titleText)&&kind==='반바지')push(/버뮤다/.test(titleText)?'버뮤다':'5부');
  if(/반팔/.test(titleText)&&['티셔츠','카라티','셔츠','니트','가디건','블라우스','원피스'].includes(kind))push('반팔');
  else if(/민소매|나시|슬리브리스/.test(titleText)&&['티셔츠','원피스'].includes(kind))push('민소매');
  else if(['티셔츠','셔츠','니트','가디건','블라우스'].includes(kind)&&!/반팔|민소매|나시|슬리브리스|숏\s*슬리브/.test(combined))push('긴팔');
  if(/롱/.test(titleText)&&['코트','패딩','원피스','스커트','가디건'].includes(kind))push('롱');
  else if(/숏/.test(titleText)&&['패딩','점퍼','자켓','코트','가디건'].includes(kind))push('숏');
  else if(/미디/.test(titleText)&&['원피스','스커트'].includes(kind))push('미디');
  if(kind==='베스트'&&/충전재|패딩|푸퍼|덕\s*다운|오리털|구스\s*다운|거위털/.test([titleText,product?.material].filter(Boolean).join(' '))&&!/니트|스웨터|플리스|후리스|보아|코듀로이|골덴|데님|린넨/.test(combined))push('패딩');
  if(kind==='패딩'&&/심리스/.test(combined))push('심리스');
  if(/퀼팅|누빔/.test(combined))push('퀼팅');
  if(/케이블|꽈배기/.test(combined))push('케이블');
  if(/골지/.test(combined))push('골지');
  if(/스판|스트레치/.test(titleText))push('스판');
  if(/밴딩/.test(combined)&&['바지','슬랙스','청바지','반바지'].includes(kind))push('밴딩');

  // 핏·실루엣
  if(/와이드/.test(combined))push('와이드');
  else if(/오버\s*핏|오버사이즈/.test(combined))push('오버핏');
  else if(/테이퍼드/.test(combined))push('테이퍼드');
  else if(/스트레이트/.test(combined))push('스트레이트');
  else if(/슬림\s*핏/.test(combined))push('슬림핏');
  else if(/크롭/.test(titleText))push('크롭');

  // 넥/디테일 (상품명 기준 우선, 상세 코디 문구 오탐 방지 — 실측: 아우터 하이넥 2,470 vs 목넥 10 / 상의 모크넥 3,720 vs 목넥 60)
  const isOuterNeck=['패딩','점퍼','자켓','베스트','바람막이','코트'].includes(kind);
  if(/목\s*넥|모크\s*넥|하이\s*넥/.test(titleText))push(isOuterNeck?'하이넥':'모크넥');
  else if(/터틀넥|목폴라/.test(titleText))push('터틀넥');
  else if(/브이넥|v\s*넥/i.test(titleText))push('브이넥');
  else if(/크루\s*넥|라운드/.test(combined)&&!['바지','슬랙스','청바지','반바지','벨트','머플러','셔츠','블라우스'].includes(kind)&&!/브이넥|v\s*넥|터틀넥|목폴라|목\s*넥|모크\s*넥|하이\s*넥|하프넥/i.test(titleText))push('라운드');
  if(/반집업|하프\s*집업|하프\s*집(?:\s|$|니트|맨투맨|후드|티셔츠|가디건|플리스|스웨터)/i.test(titleText))push('반집업');
  else if(/집업/.test(titleText)&&!/풀\s*집/.test(titleText))push('집업');
  if(/후드/.test(titleText)&&kind!=='후드티')push('후드');

  // 용도·계절 (실제 긍정 근거 확인 시만 — '버튼다운'은 다운 패딩이 아니므로 제외)
  const matText=String(product?.material||'');
  const seasonCheckText=(titleText+' '+safeDesc).replace(/버튼\s*다운/g,'버튼').replace(/비\s*기모|노\s*기모|무\s*기모|안\s*기모|기모\s*없/g,' ');
  const isWoolMat=/(?<!겨)울\s*\d|울\s*(?:블렌|혼방)|메리노울|캐시미어|모직/.test(titleText+' '+matText);
  if(/이너(?:로|\s*활용|\s*착용)/.test(safeDesc)&&['베스트','티셔츠','니트'].includes(kind))push('이너');
  if(/겨울|보온|방한|기모|패딩|다운|플리스|코듀로이/.test(seasonCheckText)||isWoolMat)push('겨울');
  else if(/여름|린넨|리넨|반팔|민소매|나시|반바지|버뮤다|냉감|쿨링|쿨맥스|시어서커|아이스/.test(seasonCheckText))push('여름');
  else if(/가을|플란넬/.test(titleText))push('가을');
  else if(/봄|트렌치|바람막이/.test(seasonCheckText))push('봄');

  return features;
}

// 부분문자열 중복 제거 + 1-B(지오다노 첫 고정) 40자 · UTF-8 100바이트 정밀 팩커
export function packDistinctKeywords(ranked,max=SEARCH_KEYWORDS_MAX_LENGTH,maxBytes=SEARCH_KEYWORDS_MAX_BYTES){
  const brand='지오다노';
  const brandBytes=utf8ByteLength(brand);
  const cleaned=[];
  for(const raw of ranked){
    const k=String(raw||'').replace(/\s+/g,'').trim();
    const kBytes=utf8ByteLength(k);
    if(!k||k===brand||brand.length+1+k.length>max||brandBytes+1+kBytes>maxBytes)continue;
    if(!cleaned.includes(k))cleaned.push(k);
  }
  const picked=[brand];
  let len=brand.length;
  let bytes=brandBytes;

  const stripSex=s=>s.replace(/^(?:남성용|여성용|남성|여성|남자|여자)/,'');
  const sexGroupOf=s=>/^(?:남성|남자)/.test(s)?'M':(/^(?:여성|여자)/.test(s)?'F':'');
  const canonicalBag=s=>[...normalizeToken(s)].sort().join('');

  const overlapsPicked=cand=>{
    const c=normalizeToken(cand);
    const cSex=sexGroupOf(c);
    const cBody=stripSex(c);
    const cBag=canonicalBag(c);
    for(let i=1;i<picked.length;i++){
      const p=normalizeToken(picked[i]);
      const pSex=sexGroupOf(p);
      const pBody=stripSex(p);
      // 1) 완전 일치 또는 한쪽이 다른 쪽을 그대로 포함하는 부분문자열 중복 차단
      if(p===c||p.includes(c)||c.includes(p))return true;
      // 2) 어순만 바뀐 동일 조합 중복 차단 (예: '코듀로이남성팬츠' <-> '남성코듀로이팬츠')
      if(c.length>=5&&p.length===c.length&&canonicalBag(p)===cBag)return true;
      // 3) 같은 성별군(남성=남자, 여성=여자) + 동일/포함 핵심어 중복 차단 (예: '남성남방'<->'남자남방', '여자바지'<->'여성바지')
      if(cSex&&cSex===pSex&&cBody.length>=2&&pBody.length>=2&&(pBody===cBody||pBody.includes(cBody)||cBody.includes(pBody)))return true;
    }
    return false;
  };

  // 1패스: 부분문자열 중복 0%로 최우선 채우기 (40자 + UTF-8 100바이트 동시 준수 — 끝 단어 잘림 0%)
  for(const cand of cleaned){
    if(overlapsPicked(cand))continue;
    const candBytes=utf8ByteLength(cand);
    if(len+1+cand.length<=max&&bytes+1+candBytes<=maxBytes){
      picked.push(cand);
      len+=1+cand.length;
      bytes+=1+candBytes;
    }
    if(bytes>=maxBytes-4||len>=max)break;
  }

  // 2패스: 아직 바이트 여유(90B 미만)가 충분하면 짧은 비중복 후보 1개 보충
  if(bytes<maxBytes-10&&len<34){
    for(const cand of cleaned){
      if(picked.includes(cand))continue;
      const candBytes=utf8ByteLength(cand);
      if(len+1+cand.length<=max&&bytes+1+candBytes<=maxBytes){
        const c=normalizeToken(cand);
        const alreadyExact=picked.slice(1).some(p=>normalizeToken(p)===c);
        if(!alreadyExact&&!overlapsPicked(cand)){
          picked.push(cand);
          len+=1+cand.length;
          bytes+=1+candBytes;
        }
      }
      if(bytes>=maxBytes-4||len>=max)break;
    }
  }

  return picked.join(',');
}

// 지오다노 상세 이미지 OCR에 섞이는 체크포인트 표(착용시기/두께감/신축성/촉감/안감/비침/상의핏/하의핏)와
// 고시/품질보증기준 구간만 섹션별로 정밀 제거하고, 뒤에 이어 붙은 깨끗한 공식 본문은 보존한다.
const CHART_SECTION_CUT_RE=/(?:^|\n)\s*(?:DETAIL\s*SIZE|CHECK\s*UP|INFORMATION|착용\s*시기|두께\s*감|신축\s*성(?=\s|$|[:：\[\(°])|촉\s*감(?=\s|$|[:：\[\(°])|안\s*감(?=\s|$|[:：\[\(°])|비\s*침(?=\s|$|[:：\[\(°])|상\s*의\s*핏|하\s*의\s*핏|스타일\s*코드|제품\s*소재|품질\s*보증\s*기준|소비자\s*분쟁\s*해결\s*기준|A\s*\/\s*S\s*책임자)(?=\s|$|[:：\[\(°])/i;

export function stripOfficialChartBlocks(text){
  const raw=String(text||'').replace(/\r\n?/g,'\n');
  if(!raw)return '';
  return raw
    .split(/\n?\s*[•●]\s*\n?/)
    .map(section=>section
      .split(CHART_SECTION_CUT_RE)[0]
      .replace(/착용\s*시기[\s\S]*?(?:하의\s*핏[^\n]*\n[^\n]*|스타일\s*코드|제품\s*소재|$)/g,' ')
      .replace(/안\s*감[^\n]*\n[^\n]*없음[^\n]*기모[^\n]*/g,' ')
      .trim()
    )
    .filter(Boolean)
    .join('\n');
}

// 공식 설명에서 체크포인트 표·부정 문구('~없는', '~아닌')와 코디 추천 문구('~안에 레이어드', '~와 매치')를 제거한 순수 상품 팩트 텍스트
function extractSafeDetailText(product){
  const desc=stripOfficialChartBlocks(product?.officialDescription||'');
  const researchText=(()=>{
    if(product?.researchFacts?.style!==product?.style)return '';
    const cleanedResearch=stripOfficialChartBlocks(product.researchFacts.text||'');
    const safeFeatures=(product.researchFacts.features||[]).filter(f=>{
      if(f==='기모'&&product.researchFacts.text&&!/기모|브러[시쉬]드|brushed/i.test(cleanedResearch))return false;
      return true;
    });
    return [cleanedResearch,...safeFeatures,...(product.researchFacts.visualFeatures||[])].filter(Boolean).join(' ');
  })();
  const raw=[desc,researchText].filter(Boolean).join('\n');
  return raw
    .split(/[.!?。\n]+/)
    .map(s=>s.trim())
    .filter(s=>s&&!/믹스\s*매치|어울리|함께\s*착용|레이어드\s*하기/.test(s))
    .map(s=>s.replace(/[가-힣A-Za-z0-9]+\s*(?:이|가)?\s*없는/g,' '))
    .join(' ');
}

// 상세페이지(본문 + 고시 OCR + 조사 특징) 기반 상품 팩트 프로필 추출
export function extractProductFactProfile(product,kind=''){
  const titleText=[product?.rawName,product?.name].filter(Boolean).join(' ');
  const material=String(product?.material||'');
  const matText=[titleText,material].filter(Boolean).join(' ');
  const safeDetail=extractSafeDetailText(product);
  const fullText=[matText,safeDetail].filter(Boolean).join(' ');

  const hasWool=/(?:캐시미어|모\s*\d+%?|양모|메리노|(?<![가-힣])울(?:\s*\d+%?|블렌드|혼방|니트|조끼|베스트|코트|자켓|가디건|스웨터|바지|팬츠|머플러|캐시)?)/.test(matText);
  // 니트 판정은 반드시 상품명·고시·품목만 사용 (상세설명 "니트와 레이어드" 오탐 원천 차단)
  const hasKnit=/(?:니트|스웨터|카디건|가디건)/.test(matText)||['니트','가디건'].includes(kind)||(kind==='베스트'&&hasWool);
  const hasDuckDown=/덕\s*다운|오리털/.test(matText);
  const hasGooseDown=/구스\s*다운|거위털/.test(matText);
  const hasDown=hasDuckDown||hasGooseDown;
  const gimoCheckText=fullText.replace(/비\s*기모|노\s*기모|무\s*기모|안\s*기모|기모\s*없/g,' ');
  const isDownOrWoolBase=kind==='패딩'||kind==='니트'||hasDown||hasWool;
  const hasGimo=isDownOrWoolBase?/기모|브러[시쉬]드|brushed/i.test(titleText):/기모|브러[시쉬]드|brushed/i.test(gimoCheckText);
  const hasLight=/경량|라이트|light/i.test(fullText);
  const hasCotton=/면\s*\d|(?<![가-힣])면(?:\s*100|바지|티|셔츠|혼방|팬츠|$)|코튼|cotton/i.test(matText);
  const hasSpan=/폴리우레탄|스판|라이크라|엘라스탄|스트레치|spandex/i.test(matText);
  const hasTerry=/테리|스웨트|스웻|프렌치\s*테리/i.test(fullText);
  const hasFleece=/플리스|후리스|보아|fleece/i.test(fullText);
  const hasPaddingFill=kind==='패딩'||hasDown||/패딩|푸퍼|충전재|퀼팅|누빔/.test(fullText)||(kind==='베스트'&&hasLight&&!hasFleece&&!hasKnit);
  const isHeavyPuffer=(kind==='패딩'||/푸퍼|헤비|미드렝스|롱\s*패딩/.test(matText))&&!hasLight;

  const hasWide=/와이드|통\s*바지/.test(fullText);
  const hasSlim=/슬림\s*핏|스키니/.test(fullText);
  const hasRegularFit=/레귤러\s*핏/.test(matText);
  const hasTapered=/테이퍼드/.test(fullText);
  const hasStraight=/스트레이트/.test(fullText);
  const hasOverfit=/오버\s*핏|오버\s*사이즈|루즈\s*핏|박시\s*핏/.test(fullText)&&!hasSlim&&!hasRegularFit;

  return {
    titleText,
    matText,
    safeDetail,
    fullText,
    // 소재·기능·조직
    hasDown,
    hasDuckDown,
    hasGooseDown,
    hasWool,
    hasKnit,
    hasGimo,
    hasLight,
    hasCotton,
    hasSpan,
    hasTerry,
    hasPaddingFill,
    isHeavyPuffer,
    hasCashmere:/캐시미어|울캐시/.test(matText),
    hasLinen:/린넨|리넨/.test(matText),
    hasCool:/냉감|쿨링|쿨맥스|쿨\s*(?:터치|팬츠|슬랙스|티|반팔|카라|가디건)|아이스|시원/.test(fullText),
    hasSeersucker:/시어서커/.test(fullText),
    hasOxford:/옥스포드|옥스퍼드/.test(fullText),
    hasPique:/피케|폴로|카라\s*티|\bpk\b/i.test(titleText)||kind==='카라티',
    hasChino:/치노/.test(fullText),
    hasBermuda:/버뮤다|5부/.test(fullText),
    hasTrench:/트렌치|맥코트/.test(fullText),
    hasBlouson:/블루종/.test(fullText),
    hasTrucker:/트러커/.test(fullText),
    hasTweed:/트위드/.test(fullText),
    hasUv:/uv|자외선/i.test(fullText),
    hasQuickDry:/속건|흡한|기능성|드라이/.test(fullText),
    hasLeather:/가죽|레더|소\s*가죽/.test(matText),
    hasCorduroy:/코듀로이|골덴/.test(fullText),
    hasFleece,
    hasDenim:/데님|청바지/.test(matText)||kind==='청바지',
    hasQuilting:/퀼팅|누빔/.test(fullText),
    hasCable:/케이블|꽈배기/.test(fullText),
    hasRibbed:/골지/.test(fullText),
    hasThermal:/지워머|발열|히트|내의|내복/.test(fullText),
    // 핏·실루엣
    hasOverfit,
    hasWide,
    hasSlim,
    hasTapered,
    hasStraight,
    hasBanding:/밴딩|허리\s*밴드/.test(fullText),
    hasSlacks:/슬랙스|정장|포멀|수트|슈트/.test(fullText)||kind==='슬랙스',
    // 넥·여밈·디테일 (상세 코디 문구 오탐 방지를 위해 핵심 넥·집업은 상품명 기준 우선)
    hasHalfZip:/반집업|하프\s*집업|하프\s*집(?:\s|$|니트|맨투맨|후드|티셔츠|가디건|플리스|스웨터)/i.test(titleText),
    hasZip:/반집업|하프\s*집업|하프\s*집(?:\s|$|니트|맨투맨|후드|티셔츠|가디건|플리스|스웨터)|집업|풀\s*집|지퍼/i.test(titleText),
    hasCollar:/카라|칼라|폴로|피케/.test(titleText)||['셔츠','블라우스'].includes(kind),
    hasVneck:/브이넥|v\s*넥/i.test(titleText),
    hasTurtleneck:/터틀\s*넥|목폴라/.test(titleText),
    hasMockNeck:/목\s*넥|모크\s*넥|하이\s*넥/.test(titleText),
    hasCrewneck:/크루\s*넥|라운드/.test(fullText)&&!/브이넥|v\s*넥|터틀\s*넥|목폴라|목\s*넥|모크\s*넥|하이\s*넥/i.test(titleText),
    hasHood:/후드|후디/.test(matText)||kind==='후드티',
    hasButton:/단추|버튼/.test(fullText)||['셔츠','가디건','블라우스'].includes(kind),
    // 패턴·캐릭터·그래픽
    hasStripe:/스트라이프|단가라|줄무늬/.test(fullText),
    hasCheck:/체크/.test(fullText),
    hasCharacter:/스누피|피너츠|캐릭터/.test(fullText),
    hasGraphic:/패치|그래픽|자수|프린트|아플리케|로고|노르딕|아가일|레터링/.test(fullText),
    // 소매·기장·계절
    hasSleeveless:/민소매|나시|슬리브리스|브라탑/.test(titleText),
    hasShortSleeve:/반팔|민소매|나시|슬리브리스|숏\s*슬리브/.test(fullText),
    hasLong:/롱/.test(matText),
    hasShort:/숏|크롭/.test(matText),
    hasHalf:/하프|미디|5부|7부/.test(matText),
    isWinter:/패딩|푸퍼|다운|기모|브러[시쉬]드|코듀로이|골덴|플리스|후리스|보아|겨울|방한|퀼팅|누빔|부클|울캐시|발열|지워머/.test(gimoCheckText.replace(/버튼\s*다운/g,'버튼'))||hasWool,
    isSummer:/여름|썸머|반팔|민소매|나시|슬리브리스|반바지|버뮤다|린넨|리넨|냉감|쿨링|쿨맥스|시어서커|아이스/.test(fullText)&&!(/패딩|푸퍼|다운|기모|브러[시쉬]드|코듀로이|골덴|플리스|후리스|보아|겨울|방한|발열|지워머/.test(fullText.replace(/버튼\s*다운/g,'버튼'))||hasWool),
    hasThin:/얇은|시스루|메쉬|통기|시원|린넨|리넨|시어서커|냉감|쿨링|여름/.test(fullText.replace(/얇은\s*(?:\d+\s*호(?:\s*미싱)?\s*바늘|미싱\s*바늘|바늘|원단)/g,' '))&&!hasGimo&&!isHeavyPuffer&&!hasPaddingFill&&!hasDown&&!hasFleece,
    hasSpringSummer:/봄|여름|썸머|반팔|민소매|나시|반바지|버뮤다|린넨|리넨|냉감|쿨링|쿨맥스|시어서커|아이스|간절기|트렌치|바람막이/.test(fullText),
  };
}

// 품목별 타 품목어 전면 교차 차단 테이블 (패딩코트·셔츠자켓·가디건자켓·조끼가디건·니트셔츠·후드조끼 등 일괄 차단)
const FORBIDDEN_OTHER_KINDS_BY_KIND={
  머플러:/조끼|베스트|니트|스웨터|가디건|카디건|코트|자켓|재킷|점퍼|셔츠|남방|블라우스|맨투맨|후드|티셔츠|바지|팬츠|청바지|슬랙스|벨트|허리띠|원피스|스커트|레깅스/,
  벨트:/패딩|조끼|베스트|니트|스웨터|가디건|카디건|코트|자켓|재킷|점퍼|셔츠|남방|블라우스|맨투맨|후드|티셔츠|바지|팬츠|청바지|슬랙스|머플러|목도리|원피스|스커트|레깅스/,
  코트:/패딩|조끼|베스트|니트|스웨터|가디건|카디건|자켓|재킷|점퍼|셔츠|남방|블라우스|맨투맨|후드|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  자켓:/조끼|베스트|니트|스웨터|가디건|카디건|코트|셔츠|남방|블라우스|맨투맨|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  점퍼:/조끼|베스트|니트|스웨터|가디건|카디건|코트|셔츠|남방|블라우스|맨투맨|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  바람막이:/조끼|베스트|니트|스웨터|가디건|카디건|코트|셔츠|남방|블라우스|맨투맨|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  패딩:/조끼|베스트|니트|스웨터|가디건|카디건|코트|자켓|재킷|셔츠|남방|블라우스|맨투맨|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  베스트:/자켓|재킷|점퍼|코트|가디건|카디건|셔츠|남방|블라우스|맨투맨|후드|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  가디건:/조끼|베스트|패딩|코트|자켓|재킷|점퍼|셔츠|남방|블라우스|맨투맨|후드|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  니트:/가디건|카디건|조끼|베스트|패딩|코트|자켓|재킷|점퍼|셔츠|남방|블라우스|맨투맨|후드|티셔츠|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  셔츠:/니트|스웨터|가디건|카디건|조끼|베스트|패딩|코트|자켓|재킷|점퍼|티셔츠|맨투맨|후드|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  블라우스:/니트|스웨터|가디건|카디건|조끼|베스트|패딩|코트|자켓|재킷|점퍼|티셔츠|맨투맨|후드|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  후드티:/조끼|베스트|점퍼|자켓|재킷|패딩|코트|니트|스웨터|가디건|카디건|(?<!스웨트|스웻|티)셔츠|남방|블라우스|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  맨투맨:/후드|후디|조끼|베스트|점퍼|자켓|재킷|패딩|코트|니트|스웨터|가디건|카디건|(?<!스웨트|스웻|티)셔츠|남방|블라우스|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  카라티:/맨투맨|후드|후디|조끼|베스트|점퍼|자켓|재킷|패딩|코트|니트|스웨터|가디건|카디건|남방|블라우스|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  티셔츠:/맨투맨|후드|후디|카라티|폴로|피케|조끼|베스트|점퍼|자켓|재킷|패딩|코트|니트|스웨터|가디건|카디건|(?<!티)셔츠|남방|블라우스|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/,
  바지:/치마|반바지|쇼츠|자켓|재킷|점퍼|패딩|코트|니트|스웨터|가디건|카디건|셔츠|남방|블라우스|맨투맨|후드|티셔츠|조끼|베스트|원피스|스커트|레깅스/,
  슬랙스:/치마|반바지|쇼츠|청바지|데님|면바지|트레이닝|자켓|재킷|점퍼|패딩|코트|니트|스웨터|가디건|카디건|셔츠|남방|블라우스|맨투맨|후드|티셔츠|조끼|베스트|원피스|스커트|레깅스/,
  청바지:/치마|반바지|쇼츠|슬랙스|정장|트레이닝|자켓|재킷|점퍼|패딩|코트|니트|스웨터|가디건|카디건|셔츠|남방|블라우스|맨투맨|후드|티셔츠|조끼|베스트|원피스|스커트|레깅스/,
  반바지:/슬랙스|정장|자켓|재킷|점퍼|패딩|코트|니트|스웨터|가디건|카디건|셔츠|남방|블라우스|맨투맨|후드|티셔츠|조끼|베스트|원피스|스커트|레깅스/,
  레깅스:/반바지|쇼츠|진$|패딩|조끼|베스트|코트|자켓|재킷|점퍼|니트|스웨터|가디건|카디건|셔츠|남방|블라우스|맨투맨|후드|티셔츠|청바지|슬랙스|원피스|스커트/,
  원피스:/패딩|조끼|베스트|코트|자켓|재킷|점퍼|가디건|카디건|셔츠|남방|맨투맨|후드|바지|팬츠|청바지|슬랙스|레깅스/,
  스커트:/패딩|조끼|베스트|코트|자켓|재킷|점퍼|니트|가디건|셔츠|남방|맨투맨|후드|티셔츠|바지|팬츠|청바지|슬랙스|원피스|레깅스/,
};

// 품목·성별·상세페이지 팩트 프로필과 100% 일치하는지 엄격 화이트리스트 검문
export function isKeywordConsistentWithFacts(keyword,product,kind,hasRealDown,profile=null){
  const k=String(keyword||'').trim();
  if(!k||k==='지오다노'||k.length<2||k.length>12)return false;
  if(!/^[가-힣A-Za-z0-9]+$/.test(k))return false;
  if(OTHER_BRAND_RE.test(k))return false;
  if(FORBIDDEN_PROMO_PATTERNS.some(f=>f.pattern.test(k)))return false;

  const effectiveGender=resolveEffectiveGender(product);
  // 성별·연령·비의류 충돌 차단
  if(effectiveGender==='남성'&&/여성|여자|여아|우먼|블라우스|원피스|스커트|치마/.test(k))return false;
  if(effectiveGender==='여성'&&/남성|남자|남아|맨즈/.test(k))return false;
  if(!effectiveGender&&/^(?:남성|여성|남자|여자)/.test(k))return false;
  if(/아기|유아|키즈|아동|초등|주니어|어린이|임부|임산부|강아지|반려견|애견|등산|골프|낚시|작업|전술|군용|안전|구명|방탄|열선|충전|배달|할매|할머니|꽃무늬|구제|빈티지|수선|세탁/.test(k))return false;
  if(kind!=='머플러'&&/목도리|머플러/.test(k))return false;
  if(kind!=='벨트'&&/벨트|허리띠/.test(k))return false;
  if(kind!=='장갑'&&/장갑|글러브/.test(k))return false;
  if(kind!=='모자'&&/모자|비니|볼캡|버킷햇/.test(k))return false;
  if(kind!=='양말'&&/양말|삭스/.test(k))return false;
  if(kind!=='가방'&&/가방|백팩|토트백|에코백|크로스백|숄더백/.test(k))return false;
  if(/넥타이|신발|부츠|무스탕|양털|모피|밍크|폭스|라쿤|수영복|래쉬가드|잠옷|파자마/.test(k))return false;

  // 추상·단독 포괄 일반명사 차단 ('의류', '상의' 및 자기 품목 외 단독어 차단)
  if(/^(?:의류|상의|하의|패션|코디|옷|상품)$/.test(k))return false;
  if(kind==='맨투맨'&&/^(?:티셔츠|긴팔티|반팔티)$/.test(k))return false;
  if(kind==='후드티'&&/^(?:티셔츠|맨투맨)$/.test(k))return false;

  const f=profile||extractProductFactProfile(product,kind);

  // [상세페이지 팩트 기반 속성 화이트리스트] — 실제 상품 근거에 없는 속성은 100% 차단!
  // 1) 소재·기능·조직
  if(!hasRealDown&&!f.hasDown&&/다운|오리털|거위털|구스|덕다운/.test(k))return false;
  if(f.hasDuckDown&&!f.hasGooseDown&&/구스|거위털/.test(k))return false;
  if(f.hasGooseDown&&!f.hasDuckDown&&/덕다운|오리털/.test(k))return false;
  if(!f.hasPaddingFill&&/패딩/.test(k))return false;
  if(!f.hasCashmere&&/캐시미어/.test(k))return false;
  if(!f.hasWool&&/(?<!겨)울(?:조끼|베스트|니트|스웨터|가디건|카디건|코트|자켓|재킷|바지|팬츠|슬랙스|셔츠|원피스|스커트|치마|머플러|목도리|혼방|블렌드|$)|모직|양모|메리노/.test(k))return false;
  if(!f.hasKnit&&/니트|스웨터/.test(k))return false;
  if(!f.hasCotton&&/(?:^|남성|여성|남자|여자|긴팔|반팔|기모|겨울|여름|와이드|베이직)면(?:바지|팬츠|슬랙스|티|셔츠|니트|스웨터|풀오버|가디건|카디건|맨투맨|후드|머플러|목도리|조끼|원피스|스커트|100)|코튼/.test(k))return false;
  if(!f.hasSpan&&/스판|스트레치/.test(k))return false;
  if(!f.hasTerry&&/테리/.test(k))return false;
  if(!f.hasGimo&&/기모/.test(k))return false;
  if((f.isHeavyPuffer||f.hasGimo)&&/얇은/.test(k))return false;
  if(!f.hasLight&&/경량|초경량/.test(k))return false;
  if(f.hasFleece&&/바람막이|윈드브레이커/.test(k))return false;
  if(!f.hasLinen&&/린넨|리넨/.test(k))return false;
  if(!f.hasLeather&&/가죽|레더/.test(k))return false;
  if(!f.hasCorduroy&&/코듀로이|골덴/.test(k))return false;
  if(!f.hasFleece&&/플리스|후리스|뽀글이/.test(k))return false;
  if(!f.hasDenim&&/청바지|데님|청팬츠|진팬츠/.test(k))return false;
  if(!f.hasQuilting&&/퀼팅|누빔/.test(k))return false;
  if(!f.hasCable&&/케이블|꽈배기/.test(k))return false;
  if(!f.hasRibbed&&/골지/.test(k))return false;
  if(!f.hasThermal&&/발열|내의|내복/.test(k))return false;
  if(!f.isWinter&&/겨울|방한|한겨울/.test(k))return false;
  if(!f.hasCool&&/냉감|쿨링|쿨맥스|쿨(?:팬츠|슬랙스|반팔|카라|티|가디건|바지)|아이스/.test(k))return false;
  if(!f.hasSeersucker&&/시어서커/.test(k))return false;
  if(!/플란넬/.test(f.fullText)&&/플란넬/.test(k))return false;
  if(!/플리츠/.test(f.fullText)&&/플리츠/.test(k))return false;
  if(!f.hasOxford&&/옥스포드|옥스퍼드/.test(k))return false;
  if(!/포플린/.test(f.fullText)&&/포플린/.test(k))return false;
  if(!f.hasPique&&/피케|폴로|pk/i.test(k))return false;
  if(!f.hasChino&&/치노/.test(k))return false;
  if(!f.hasBermuda&&/버뮤다|5부/.test(k))return false;
  if(!f.hasTrench&&/트렌치|맥코트/.test(k))return false;
  if(!f.hasBlouson&&/블루종/.test(k))return false;
  if(!f.hasTrucker&&/트러커/.test(k))return false;
  if(!f.hasTweed&&/트위드/.test(k))return false;
  if(!f.hasUv&&/uv|자외선/i.test(k))return false;
  if(!f.hasQuickDry&&/속건|흡한|기능성/.test(k))return false;
  if(/쭈리/.test(k)&&!(!f.hasGimo&&(f.hasTerry||['맨투맨','후드티'].includes(kind))))return false;
  if(/보온/.test(k)&&!(f.isWinter||f.hasThermal||f.hasPaddingFill||f.hasGimo||f.hasWool||f.hasFleece))return false;
  if(/이너/.test(k)&&!(['베스트','니트','가디건','티셔츠','레깅스'].includes(kind)||/이너(?:로|\s*활용|\s*착용)/.test(f.safeDetail)))return false;
  if(/라운드/.test(k)&&(!f.hasCrewneck||['코트','바지','슬랙스','청바지','반바지','셔츠','블라우스','벨트','머플러'].includes(kind)))return false;
  if((f.isSummer||f.hasShortSleeve||f.hasLinen||f.hasSeersucker||f.hasCool)&&/(?:^|남성|여성|남자|여자)봄/.test(k))return false;
  if(!(f.isSummer||f.hasShortSleeve||f.hasLinen||f.hasSeersucker||f.hasCool||kind==='반바지')&&/여름|썸머/.test(k))return false;

  // 2) 핏·실루엣 (근거 없는 핏 + 상호 모순 핏 동시 차단)
  if(!f.hasOverfit&&/오버핏|오버사이즈|루즈핏|박시핏/.test(k))return false;
  if(!f.hasWide&&/와이드|통바지/.test(k))return false;
  if(!f.hasSlim&&/슬림핏|스키니/.test(k))return false;
  if(!f.hasTapered&&/테이퍼드/.test(k))return false;
  if(!f.hasStraight&&/스트레이트/.test(k))return false;
  if(f.hasWide&&!f.hasStraight&&/스트레이트|슬림핏|스키니|테이퍼드/.test(k))return false;
  if(f.hasSlim&&/오버핏|루즈핏|박시핏|와이드/.test(k))return false;
  if(!f.hasBanding&&/밴딩/.test(k))return false;
  if(!f.hasSlacks&&/슬랙스|정장/.test(k))return false;

  // 3) 넥·여밈·디테일
  if(!f.hasHalfZip&&/반집업|하프집업/.test(k))return false;
  if(!f.hasZip&&/집업|지퍼/.test(k))return false;
  if(!f.hasCollar&&/카라/.test(k))return false;
  if(!f.hasVneck&&/브이넥/.test(k))return false;
  if(f.hasVneck&&/라운드|크루넥|터틀넥|목폴라/.test(k))return false;
  if(!f.hasTurtleneck&&/터틀넥|목폴라/.test(k))return false;
  if(f.hasCrewneck&&/브이넥|터틀넥|목폴라/.test(k))return false;
  if(!f.hasHood&&/후드|후디/.test(k))return false;
  if(!f.hasButton&&/단추/.test(k))return false;
  if(!/포켓|주머니/.test(f.fullText)&&/포켓|주머니/.test(k))return false;

  // 4) 패턴·캐릭터·그래픽
  if(!f.hasStripe&&/스트라이프|단가라|줄무늬/.test(k))return false;
  if(!f.hasCheck&&/체크/.test(k))return false;
  if(!f.hasCharacter&&/스누피|캐릭터/.test(k))return false;
  if((f.hasCharacter||f.hasGraphic||f.hasStripe||f.hasCheck)&&/무지/.test(k))return false;

  // 5) 소매·기장·계절
  if(!f.hasSleeveless&&/민소매|나시|슬리브리스|브라탑/.test(k))return false;
  if(!/브라탑|캡\s*내장|패드\s*내장/.test(f.fullText)&&/브라탑/.test(k))return false;
  if(!/시스루|메쉬|망사|레이스/.test(f.fullText)&&/시스루|메쉬|망사|레이스/.test(k))return false;
  if(f.hasSleeveless&&/반팔/.test(k))return false;
  if(!f.hasShortSleeve&&/반팔|민소매/.test(k))return false;
  if(f.hasShortSleeve&&/긴팔|겨울|방한/.test(k))return false;
  if(!f.hasLong&&/롱/.test(k))return false;
  if(!f.hasShort&&/숏|크롭/.test(k))return false;
  if(!f.hasHalf&&/하프|미디|5부|7부/.test(k))return false;
  if(!/7부/.test(f.matText)&&/7부/.test(k))return false;
  if(!f.hasSpringSummer&&!f.hasLinen&&!f.hasCool&&!f.isSummer&&/여름|썸머/.test(k))return false;
  if(f.isWinter&&!f.hasSpringSummer&&/(?:^|남성|여성|남자|여자)(?:봄|여름|썸머)|봄조끼|봄패딩|봄바지|봄맨투맨|여름바지/.test(k))return false;
  if((f.hasGimo||f.hasDown||f.hasFleece||kind==='패딩')&&!/가을/.test(f.matText)&&/가을/.test(k))return false;

  // 5-1) 단품 상품에 '세트' 태그 혼입 차단 및 우산 형태(접이식/3단 vs 장우산) 교차 차단
  const isSetProduct=/세트|상하의|패키지|[23]\s*팩|[23]\s*개|\bset\b/i.test(f.matText);
  if(!isSetProduct&&/세트/.test(k))return false;
  if(kind==='우산'){
    const isFolding=/접이식|3단|5단|미니|양우산/.test(f.fullText);
    const isLongUmbrella=/장우산/.test(f.matText);
    if(isFolding&&!isLongUmbrella&&/장우산/.test(k))return false;
    if(isLongUmbrella&&!isFolding&&/접이식|3단|미니/.test(k))return false;
    if(/포장기|꽂이|거치대|커버/.test(k))return false;
  }
  if(kind==='모자'){
    const isBallcap=/볼캡|야구모자|캡모자/.test(f.matText);
    const isBeanie=/비니/.test(f.matText);
    const isBucket=/버킷햇|벙거지/.test(f.matText);
    if(isBallcap&&!isBeanie&&/비니/.test(k))return false;
    if(isBallcap&&!isBucket&&/버킷햇|벙거지/.test(k))return false;
    if(isBeanie&&!isBallcap&&/볼캡|야구모자|캡모자/.test(k))return false;
    if(isBucket&&!isBallcap&&/볼캡|야구모자|비니/.test(k))return false;
  }
  if(kind==='벨트'&&!/자동/.test(f.fullText)&&/자동/.test(k))return false;
  if(['벨트','머플러','우산','모자','장갑','양말','가방'].includes(kind)&&/레귤러핏|스탠다드핏|오버핏|루즈핏|슬림핏|와이드핏|남자의류|여자의류|남성의류|여성의류/.test(k))return false;
  if(f.isSummer&&!f.isWinter&&/가을/.test(k)&&!/가을/.test(f.matText))return false;

  // 6) 품목 교차 오매핑 전면 차단 (단, 후드집업은 아우터 결합 태그 '후드점퍼/집업점퍼/후드자켓/집업자켓' 허용)
  const forbiddenKindRe=FORBIDDEN_OTHER_KINDS_BY_KIND[kind];
  if(forbiddenKindRe&&forbiddenKindRe.test(k)){
    const allowHoodZipOuter=kind==='후드티'&&f.hasZip&&/(?:후드|집업).*(?:점퍼|자켓|재킷)|(?:점퍼|자켓|재킷).*집업/.test(k)&&!/조끼|베스트|패딩|코트|니트|스웨터|가디건|카디건|셔츠|남방|블라우스|바지|팬츠|청바지|슬랙스|원피스|스커트|레깅스/.test(k);
    if(!allowHoodZipOuter)return false;
  }

  return true;
}

// 검색광고 API 연관어 전용 4중 화이트리스트 (전 품목 앵커 필수 + 일반 의류 토큰 조합만 허용)
export const SEARCHAD_KIND_ANCHORS={
  베스트:/조끼|베스트/,
  패딩:/패딩|점퍼|아우터/,
  바지:/바지|팬츠|트라우저/,
  슬랙스:/슬랙스|바지|팬츠/,
  청바지:/청바지|데님|진팬츠|청팬츠/,
  반바지:/반바지|쇼츠|하프팬츠/,
  레깅스:/레깅스|타이즈|내의|내복/,
  니트:/니트|스웨터|풀오버/,
  가디건:/가디건|카디건/,
  맨투맨:/맨투맨|스웨트셔츠|스웻셔츠/,
  후드티:/후드|후디/,
  카라티:/카라티|폴로|피케|pk/i,
  티셔츠:/티셔츠|긴팔티|반팔티|이너티|기본티|라운드티|반팔|긴팔|나시|민소매|슬리브리스|브라탑/,
  셔츠:/셔츠|남방/,
  블라우스:/블라우스|셔츠/,
  코트:/코트/,
  자켓:/자켓|재킷/,
  점퍼:/점퍼|블루종/,
  바람막이:/바람막이|윈드브레이커|점퍼/,
  원피스:/원피스|드레스/,
  스커트:/스커트|치마/,
  벨트:/벨트|허리띠/,
  머플러:/머플러|목도리/,
  내의:/내의|내복|발열|히트텍|이너웨어/,
  우산:/우산|양산/,
  모자:/모자|볼캡|비니|버킷햇|야구모자|캡모자/,
  장갑:/장갑|글러브/,
  양말:/양말|삭스/,
  가방:/가방|토트백|에코백|백팩|크로스백|숄더백/,
};

const ALLOWED_APPAREL_DICT=[
  // 성별
  '남성용','여성용','남녀공용','남성','여성','남자','여자','공용',
  // 품목
  '윈드브레이커','스웨트셔츠','스웻셔츠','트라우저','카디건','가디건','블라우스','맨투맨','티셔츠','후드티','반팔카라티','피케폴로티','카라티','폴로티','피케티','pk티','반바지','버뮤다팬츠','버뮤다','하프팬츠','치노팬츠','청바지','슬랙스','바람막이','트렌치코트','트렌치','맥코트','트러커자켓','트위드자켓','베스트','스웨터','풀오버','머플러','목도리','허리띠','블루종','아우터','레깅스','원피스','스커트','조끼','패딩','점퍼','자켓','재킷','코트','니트','셔츠','남방','바지','팬츠','쇼츠','후디','후드','벨트','치마','긴팔티','반팔티','이너티','기본티','라운드티','나시티','슬리브리스','브라탑','나시','진','이너웨어','우산','양산','접이식우산','장우산','자동우산','볼캡','야구모자','캡모자','버킷햇','비니','모자','장갑','글러브','양말','크루삭스','삭스','토트백','에코백','백팩','크로스백','숄더백','가방',
  // 계절·용도·코디
  '간절기','한겨울','초겨울','초봄','초여름','초가을','데일리룩','오피스룩','출근룩','하객룩','캐주얼','데일리','레이어드','세미정장','비즈니스','정장','출근','일상','실내','이너','코디','겨울','여름','썸머','봄가을','사계절','가을','봄','방한','보온','발열','내의','내복','커플','상하의','세트','히트텍','터치','자동','접이식','3단','휴대용','캔버스',
  // 기능·가공·소재
  '초경량','경량','심리스','퀼팅','누빔','기모','덕다운','구스다운','오리털','거위털','다운','코듀로이','골덴','캐시미어','메리노','플리스','후리스','데님','린넨','리넨','시어서커','옥스포드','옥스퍼드','포플린','플란넬','피케','치노','코튼','스판','스트레치','가죽','레더','소가죽','면100%','면','울','모직','프렌치테리','테리','쭈리','골지','케이블','꽈배기','플리츠','트러커','트위드','냉감','쿨링','쿨맥스','아이스','시원한','시원','쿨','uv차단','자외선','기능성','속건','흡한','시스루','메쉬','통기성','밴딩','허리밴딩','스누피','캐릭터','단가라','스트라이프','줄무늬','체크','무지','3팩','2팩','트윌',
  // 핏·기장·디테일
  '오버사이즈','스트레이트','테이퍼드','세미와이드','와이드','오버핏','루즈핏','슬림핏','박시핏','레귤러','베이직','기본','편한','얇은','가벼운','따뜻한','두꺼운','부드러운','터틀넥','목폴라','브이넥','크루넥','라운드','오픈카라','반집업','집업','목넥','카라','긴팔','반팔','민소매','5부','7부','하프','미디','통','롱','숏','크롭','지퍼','단추','포켓','주머니','패딩','조끼','크루','헤비',
].sort((a,b)=>b.length-a.length);

// 첫 글자 버킷 인덱스로 선형 탐색 제거 (O(N) -> O(1) 버킷 조회)
const ALLOWED_DICT_BY_CHAR=new Map();
for(const token of ALLOWED_APPAREL_DICT){
  const ch=token[0];
  let bucket=ALLOWED_DICT_BY_CHAR.get(ch);
  if(!bucket){bucket=[];ALLOWED_DICT_BY_CHAR.set(ch,bucket);}
  if(!bucket.includes(token))bucket.push(token);
}

export function isSearchAdRelatedStrict(keyword,product,kind,hasRealDown,profile=null){
  const anchor=SEARCHAD_KIND_ANCHORS[kind];
  if(anchor&&!anchor.test(keyword))return false;
  if(!isKeywordConsistentWithFacts(keyword,product,kind,hasRealDown,profile))return false;
  // 허용된 일반 의류 사전 토큰만으로 완전히 분해되는지 검증 (미등록 타 브랜드 100% 차단)
  let rem=normalizeToken(keyword);
  while(rem.length>0){
    const bucket=ALLOWED_DICT_BY_CHAR.get(rem[0]);
    if(!bucket)return false;
    let matched=false;
    for(let i=0;i<bucket.length;i++){
      const token=bucket[i];
      if(rem.startsWith(token)){
        rem=rem.slice(token.length);
        matched=true;
        break;
      }
    }
    if(!matched)return false;
  }
  return true;
}

function buildLotteExpansionCandidates(product,finalTitle,kind,profile=null){
  const titleNoSpace=normalizeToken(finalTitle);
  const f=profile||extractProductFactProfile(product,kind);
  const titleMatSource=f.fullText;
  const sex=resolveEffectiveGender(product);
  const sexAlias=sex==='남성'?'남자':sex==='여성'?'여자':'';
  const hasRealDown=f.hasDown;
  const isKnitVest=kind==='베스트'&&f.hasKnit;
  const isFleeceVest=kind==='베스트'&&f.hasFleece;

  const candidates=[];
  const push=term=>{
    const clean=String(term||'').replace(/\s+/g,'').trim();
    if(!isKeywordConsistentWithFacts(clean,product,kind,hasRealDown,f))return;
    if(!candidates.includes(clean))candidates.push(clean);
  };

  // 1) 품목별 + 계절 분기(겨울 vs 여름 vs 봄·가을) 정확한 조합 키워드
  const mappedByKind={
    베스트:isKnitVest
      ?[sexAlias+'니트조끼','니트베스트','스웨터조끼','조끼코디','레이어드조끼','데일리룩']
      :(isFleeceVest
        ?[sexAlias+'플리스조끼','플리스베스트','후리스조끼','보아조끼','겨울조끼','레이어드조끼','데일리룩']
        :[sexAlias+'경량조끼','패딩조끼','이너조끼','간절기조끼',sexAlias+'패딩베스트','겨울조끼','데일리룩']),
    패딩:hasRealDown
      ?[sexAlias+'경량패딩','오리털패딩','덕다운점퍼','겨울점퍼',sexAlias+'아우터','방한점퍼','데일리룩']
      :[sexAlias+'경량패딩','패딩점퍼','겨울점퍼','경량점퍼',sexAlias+'아우터','방한점퍼','데일리룩'],
    바지:f.isSummer
      ?[sexAlias+'여름바지',sexAlias+'냉감바지','쿨팬츠','린넨바지','시어서커바지','얇은바지','시원한바지','면바지','데일리팬츠']
      :(f.isWinter
        ?[sexAlias+'바지','캐주얼팬츠','겨울팬츠','데일리팬츠','편한바지','면팬츠','데일리룩']
        :[sexAlias+'면바지','치노팬츠',sexAlias+'봄바지',sexAlias+'가을바지','캐주얼팬츠','데일리팬츠','편한바지']),
    슬랙스:f.isSummer
      ?[sexAlias+'여름슬랙스','냉감슬랙스','쿨팬츠','얇은슬랙스','와이드슬랙스','정장바지','출근슬랙스','오피스룩']
      :(f.isWinter
        ?[sexAlias+'슬랙스','정장바지','출근룩','오피스룩','세미정장바지','데일리팬츠']
        :[sexAlias+'봄슬랙스',sexAlias+'가을슬랙스',sexAlias+'슬랙스','밴딩슬랙스','와이드슬랙스','출근슬랙스','정장바지','오피스룩']),
    청바지:f.isSummer
      ?[sexAlias+'여름청바지','얇은청바지',sexAlias+'청바지','데님팬츠','와이드청바지','캐주얼팬츠']
      :[sexAlias+'청바지','데님팬츠','와이드청바지','스트레이트청바지','진팬츠','캐주얼팬츠','데일리룩'],
    반바지:[sexAlias+'반바지','여름반바지','5부반바지','버뮤다팬츠','면반바지','치노반바지','린넨반바지','밴딩반바지','냉감반바지','하프팬츠','캐주얼반바지'],
    레깅스:[sexAlias+'레깅스','발열레깅스','기모레깅스','발열내의','겨울내복','보온내의'],
    니트:f.isSummer
      ?[sexAlias+'반팔니트','여름니트','얇은니트','면니트',sexAlias+'니트','데일리룩']
      :(f.isWinter
        ?[sexAlias+'니트','스웨터','겨울니트','이너니트','오피스룩','데일리룩']
        :[sexAlias+'봄니트',sexAlias+'가을니트','면니트','브이넥니트','라운드니트',sexAlias+'니트','이너니트','오피스룩']),
    가디건:f.isSummer
      ?[sexAlias+'여름가디건','반팔가디건','얇은가디건','냉감가디건','시스루가디건',sexAlias+'가디건','데일리룩']
      :(f.isWinter
        ?[sexAlias+'가디건','니트가디건','울가디건','겨울가디건','이너가디건','오피스룩','데일리룩']
        :[sexAlias+'봄가디건',sexAlias+'가을가디건','간절기가디건','얇은가디건','니트가디건','브이넥가디건','크롭가디건','오피스룩']),
    맨투맨:f.isWinter
      ?[sexAlias+'맨투맨',sexAlias+'기모맨투맨','스웨트셔츠','기모맨투맨','겨울맨투맨','크루넥맨투맨','라운드맨투맨','베이직맨투맨','데일리룩']
      :[sexAlias+'봄맨투맨',sexAlias+'가을맨투맨','쭈리맨투맨','프렌치테리맨투맨',sexAlias+'맨투맨','스웨트셔츠','크루넥맨투맨','오버핏맨투맨','데일리룩'],
    후드티:f.isWinter
      ?[sexAlias+'후드티','후드티셔츠','후디','기모후드','겨울후드티','캐주얼후드','데일리룩']
      :[sexAlias+'봄후드티',sexAlias+'가을후드티',sexAlias+'후드집업','간절기후드집업',sexAlias+'후드티','후드티셔츠','후디','캐주얼후드'],
    카라티:[sexAlias+'카라티',sexAlias+'반팔카라티','피케티','피케폴로티',sexAlias+'폴로티','여름카라티','쿨카라티','냉감카라티','오피스룩','데일리룩'],
    티셔츠:f.hasSleeveless
      ?[sexAlias+'나시',sexAlias+'민소매','슬리브리스','나시티','골지나시','여름나시','브라탑','이너나시']
      :(f.hasShortSleeve
        ?[sexAlias+'반팔티',sexAlias+'반팔티셔츠','면반팔티','무지반팔티','기본반팔티','오버핏반팔티','여름반팔티','쿨반팔티','냉감반팔티','기능성반팔티','3팩반팔티']
        :[sexAlias+'긴팔티',sexAlias+'봄긴팔티',sexAlias+'가을긴팔티','면긴팔티','라운드긴팔티','무지긴팔티','이너티셔츠','레이어드티','기본티']),
    셔츠:f.isSummer
      ?[sexAlias+'린넨셔츠',sexAlias+'반팔셔츠','여름셔츠','린넨반팔셔츠','오픈카라셔츠','시어서커셔츠','시원한셔츠','반팔남방']
      :[sexAlias+'봄셔츠',sexAlias+'가을셔츠','옥스포드셔츠','포플린셔츠','스트라이프셔츠','체크셔츠','데님셔츠',sexAlias+'면셔츠','캐주얼남방','오피스룩'],
    블라우스:f.isSummer
      ?['여름블라우스','반팔블라우스','린넨블라우스','시원한블라우스','오피스반팔블라우스','여자블라우스','출근룩']
      :['여자블라우스','여자가을블라우스','긴팔블라우스','오피스블라우스','출근블라우스','하객룩','카라블라우스'],
    코트:f.isWinter
      ?[sexAlias+'코트','겨울코트','하프코트',sexAlias+'아우터','오피스룩','데일리룩']
      :[sexAlias+'트렌치코트','트렌치코트',sexAlias+'맥코트','봄코트','간절기아우터',sexAlias+'코트','오피스룩'],
    자켓:f.isWinter
      ?[sexAlias+'자켓','겨울자켓','캐주얼재킷',sexAlias+'아우터','데일리룩']
      :[sexAlias+'봄자켓',sexAlias+'가을자켓','간절기자켓','트위드자켓','데님자켓','트러커자켓','경량자켓','간절기아우터'],
    점퍼:[sexAlias+'블루종','블루종',sexAlias+'점퍼','간절기점퍼','가을아우터','간절기아우터','데일리룩'],
    바람막이:f.isSummer
      ?['여름바람막이','UV차단바람막이','경량바람막이',sexAlias+'바람막이','윈드브레이커']
      :[sexAlias+'바람막이','바람막이점퍼','윈드브레이커','가을바람막이','간절기점퍼','경량아우터'],
    원피스:f.isSummer
      ?['여자여름원피스','여름원피스','린넨원피스','반팔원피스','민소매원피스','롱원피스','데일리원피스']
      :['여자봄원피스','여자가을원피스','셔츠원피스','니트원피스','롱원피스','데일리원피스','하객룩'],
    스커트:f.isSummer
      ?['여자여름스커트','린넨스커트','롱스커트','미디스커트','플리츠스커트','데님스커트']
      :['여자봄스커트','여자가을스커트','롱스커트','미디스커트','데님스커트','플리츠스커트','오피스룩'],
    벨트:[sexAlias+'벨트','정장벨트','가죽벨트','캐주얼벨트','허리띠'],
    머플러:['겨울목도리',sexAlias+'머플러','방한목도리','겨울선물','데일리룩'],
  };

  for(const term of (mappedByKind[kind]||[]))push(term);

  // 2) 상품명·고시 근거 기반 동의어/소재 조합 확장 (4계절 풀대응)
  const featureExpansions=[
    [/코듀로이|골덴/,['골덴바지','코듀로이팬츠','겨울팬츠']],
    [/플리스|후리스|fleece/i,['후리스집업','플리스자켓','뽀글이']],
    [/기모|브러[시쉬]드|brushed/i,[sexAlias+'기모바지','기모팬츠','기모맨투맨','기모후드','겨울옷']],
    [/린넨|리넨/,[sexAlias+'린넨셔츠','린넨반팔셔츠','린넨바지','린넨반바지','린넨원피스','린넨블라우스','여름셔츠']],
    [/냉감|쿨링|쿨맥스|아이스|시원/,[sexAlias+'냉감바지','쿨팬츠','냉감슬랙스','쿨반팔티','냉감반팔티','쿨카라티','냉감가디건','시원한바지']],
    [/시어서커/,['시어서커셔츠','시어서커바지','여름셔츠','시원한바지']],
    [/옥스포드|옥스퍼드|포플린/,[sexAlias+'옥스포드셔츠','옥스포드셔츠','포플린셔츠',sexAlias+'면셔츠']],
    [/피케|폴로|카라\s*티/,[sexAlias+'카라티','반팔카라티','피케티','피케폴로티',sexAlias+'폴로티']],
    [/버뮤다|5부/,['5부반바지','버뮤다팬츠',sexAlias+'5부반바지',sexAlias+'버뮤다팬츠']],
    [/치노/,['치노팬츠',sexAlias+'치노팬츠',sexAlias+'면바지','치노반바지']],
    [/트렌치|맥코트/,[sexAlias+'트렌치코트','트렌치코트',sexAlias+'맥코트','봄코트']],
    [/uv|자외선/i,['UV차단바람막이','여름바람막이','경량바람막이']],
    [/3팩|3pack/i,['3팩반팔티','무지반팔티','면반팔티']],
    [/와이드/,['통바지','와이드팬츠','와이드슬랙스','와이드청바지','와이드린넨바지','루즈핏바지']],
    [/오버\s*핏|오버사이즈/,['루즈핏','박시핏','오버핏반팔티','오버핏맨투맨']],
    [/밴딩/,['허리밴딩바지','밴딩슬랙스','밴딩반바지','편한바지']],
    [/스트라이프|단가라|줄무늬/,['단가라티','스트라이프셔츠','스트라이프티셔츠','줄무늬니트']],
    [/터틀|폴라|목폴라/,['목폴라티','폴라니트']],
    [/지워머|발열|히트/,['발열내의','보온내의','겨울내복']],
    [/케이블|꽈배기/,['꽈배기니트','겨울스웨터']],
    [/스누피|피너츠/,['스누피','캐릭터맨투맨','스누피후드']],
    [/크루\s*넥|라운드/,['크루넥니트','크루넥맨투맨','라운드니트']],
    [/하프\s*집|반집업/,['하프집업니트','반집업니트','하프집업맨투맨']],
    [/목\s*넥|모크\s*넥/,['모크넥니트','반목니트','하이넥패딩']],
    [/발마칸/,['발마칸코트','울코트','겨울코트']],
    [/스웨이드/,['스웨이드자켓','가을자켓']],
    [/레더|가죽/,['가죽자켓','레더자켓']],
    [/배럴/,['배럴팬츠','와이드팬츠']],
    [/푸퍼/,['숏패딩','푸퍼패딩','겨울패딩']],
  ];
  for(const [re,terms] of featureExpansions){
    if(re.test(titleMatSource)){
      for(const t of terms)push(t);
    }
  }

  // 3) 기존 keywordCandidates(로컬 조사자료 포함) 병합 후 팩트 필터링
  for(const k of keywordCandidates(product))push(k);

  // 4) ItemScout 411건 검증 DB 검문! (카테고리 불일치 excluded 키워드 원천 탈락!)
  const itemscoutAudit=auditItemscoutKeywords(product,candidates);
  const verifiedSet=new Set();
  const eligible=[];
  for(const entry of itemscoutAudit.entries){
    if(entry.status==='excluded')continue;
    if(entry.status==='verified')verifiedSet.add(entry.keyword);
    eligible.push(entry.keyword);
  }

  // 상품명에 없는 비중복 확장어 + ItemScout verified 우선 정렬
  // (상품명 토큰 조합만으로 이미 다 커버되는 조합 예: '여성패딩 경량...' vs '여성경량패딩'은 overlapping으로 분류!)
  const titlePieces=finalTitle.split(/\s+/).map(normalizeToken).filter(Boolean);
  const titleCharTokens=new Set(titlePieces);
  for(const piece of titlePieces){
    const m=piece.match(/^(남성|여성|남자|여자)(.+)$/);
    if(m){titleCharTokens.add(m[1]);titleCharTokens.add(m[2]);}
  }
  const coveredByTitleTokens=norm=>{
    if(titleNoSpace.includes(norm))return true;
    // 상품명에 있는 조각들만으로 정확히 이어 붙여 만들 수 있으면 상품명과 의미 중복
    let rem=norm;
    const sorted=[...titleCharTokens].filter(t=>t.length>=2).sort((a,b)=>b.length-a.length);
    for(const t of sorted){
      if(rem.includes(t))rem=rem.replaceAll(t,'');
    }
    return rem.length===0;
  };

  const nonOverlapping=[];
  const overlapping=[];
  for(const term of eligible){
    const norm=normalizeToken(term);
    if(!coveredByTitleTokens(norm))nonOverlapping.push(term);
    else overlapping.push(term);
  }
  nonOverlapping.sort((a,b)=>(verifiedSet.has(b)?1:0)-(verifiedSet.has(a)?1:0));

  return {nonOverlapping,overlapping,verifiedSet,itemscoutAudit,coveredByTitleTokens};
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

const defaultSearchAdClient=createSearchAdClient();
const defaultShoppingClient=createShoppingInsightClient();

// 공통 3단 균형 키워드 포트폴리오 선별기 (롯데ON · 추후 스마트스토어 공용)
// - main  : 월간 검색량 높고 쇼핑 인사이트 검증 통과한 대표 유입 키워드
// - rising: 최근 2주 쇼핑 클릭이 이전 2주 대비 +20% 이상 치고 올라오는 뜨는 키워드
// - niche : 경쟁 낮음/중간 + 중소형 검색량(50~8,000건)의 알짜 선점(롱테일) 키워드
export function buildKeywordPortfolio({candidates=[],searchAdMap=new Map(),shopAuditMap=new Map(),storeConversionMap=null}={}){
  const unique=[];
  const seen=new Set();
  for(const raw of candidates){
    const k=normalizeShoppingKeyword(raw);
    if(!k||seen.has(k))continue;
    seen.add(k);
    unique.push(k);
  }

  const excluded=[];
  const eligible=[];
  for(const k of unique){
    const shop=shopAuditMap.get(k);
    if(shop?.status==='excluded'){
      excluded.push(k);
      continue;
    }
    eligible.push(k);
  }

  if(!eligible.length){
    return {
      ordered:unique,
      main:[],
      rising:[],
      niche:[],
      excluded,
      roleByKeyword:new Map(),
    };
  }

  const isLowComp=ad=>ad&&(ad.compIdx==='낮음'||ad.compIdx==='중간'||(Number.isFinite(ad.plAvgDepth)&&ad.plAvgDepth<=6));
  const isNicheCandidate=(k)=>{
    const ad=searchAdMap.get(k);
    if(!ad)return false;
    const lowDepth=Number.isFinite(ad.plAvgDepth)&&ad.plAvgDepth<=6;
    if((ad.compIdx==='낮음'||lowDepth)&&ad.total>=50&&ad.total<=18000)return true;
    if(ad.compIdx==='중간'&&ad.total>=50&&ad.total<=8000)return true;
    return false;
  };
  const statusWeight=(k)=>{
    const st=shopAuditMap.get(k)?.status;
    return st==='verified'?2:st==='mixed'?1:0;
  };
  const oppScoreOf=(k)=>{
    const ad=searchAdMap.get(k);
    const sh=shopAuditMap.get(k);
    return ad?scoreKeywordOpportunity(ad,sh).opportunityScore:0;
  };

  // 1) 뜨는 상승 키워드 (최근 2주 상승률 >= 1.2)
  const rising=eligible
    .filter(k=>shopAuditMap.get(k)?.isRising)
    .sort((a,b)=>{
      const sa=shopAuditMap.get(a),sb=shopAuditMap.get(b);
      if((sb?.momentum||1)!==(sa?.momentum||1))return (sb?.momentum||1)-(sa?.momentum||1);
      return (searchAdMap.get(b)?.total||0)-(searchAdMap.get(a)?.total||0);
    });

  // 2) 저경쟁 알짜 선점 키워드 (낮음/중간 경쟁 + 낮은 광고밀도 plAvgDepth + 기회지수 우선)
  const niche=eligible
    .filter(isNicheCandidate)
    .sort((a,b)=>{
      const sw=statusWeight(b)-statusWeight(a);
      if(sw!==0)return sw;
      const aa=searchAdMap.get(a),ab=searchAdMap.get(b);
      const ca=aa?.compIdx==='낮음'?1:0,cb=ab?.compIdx==='낮음'?1:0;
      if(cb!==ca)return cb-ca;
      const oppDiff=oppScoreOf(b)-oppScoreOf(a);
      if(Math.abs(oppDiff)>=6)return oppDiff;
      return (ab?.total||0)-(aa?.total||0);
    });

  const storeBoostOf=(k)=>{
    if(!storeConversionMap||!storeConversionMap.size)return 0;
    const entry=storeConversionMap.get(normalizeStoreKeyword(k));
    return entry?computeStoreKeywordBoost(entry).boost:0;
  };

  // 3) 메인 유입 대표 키워드 (우리 매장 판매검증 최우선 + 쇼핑 검증 + 원래 검색량/팩트 순위 유지)
  const main=eligible
    .slice()
    .sort((a,b)=>{
      const sb=storeBoostOf(b)-storeBoostOf(a);
      if(sb!==0)return sb;
      const sw=statusWeight(b)-statusWeight(a);
      if(sw!==0)return sw;
      const ta=searchAdMap.get(a)?.total||0;
      const tb=searchAdMap.get(b)?.total||0;
      if(tb!==ta)return tb-ta;
      return eligible.indexOf(a)-eligible.indexOf(b);
    });

  // 인터리빙 순서: 메인1 -> 급상승1 -> 저경쟁선점1 -> 메인2 -> 저경쟁선점2 -> 급상승2 -> 나머지
  const ordered=[];
  const picked=new Set();
  const roleByKeyword=new Map();

  const takeFrom=(list,role)=>{
    for(const k of list){
      if(!picked.has(k)){
        picked.add(k);
        ordered.push(k);
        roleByKeyword.set(k,role);
        return k;
      }
    }
    return null;
  };

  const mainHead=takeFrom(main,'main');
  // 메인 1위가 이미 급상승/저경쟁 특성도 있으면 역할 태그는 유지하되 다음 슬롯에서 다른 키워드를 선별
  const risingSlot1=takeFrom(rising,'rising');
  const nicheSlot1=takeFrom(niche,'niche');
  takeFrom(main,'main');
  takeFrom(niche,'niche');
  takeFrom(rising,'rising');

  // 남은 verified 우선 -> 나머지 eligible 순으로 채우기
  for(const k of main){
    if(!picked.has(k)){
      picked.add(k);
      ordered.push(k);
      const ad=searchAdMap.get(k);
      const sh=shopAuditMap.get(k);
      roleByKeyword.set(k,sh?.isRising?'rising':(isLowComp(ad)&&isNicheCandidate(k)?'niche':'main'));
    }
  }

  return {
    ordered,
    main:mainHead?[mainHead,...main.filter(k=>k!==mainHead)].slice(0,5):main.slice(0,5),
    rising:risingSlot1?[risingSlot1,...rising.filter(k=>k!==risingSlot1)].slice(0,5):rising.slice(0,5),
    niche:nicheSlot1?[nicheSlot1,...niche.filter(k=>k!==nicheSlot1)].slice(0,5):niche.slice(0,5),
    excluded,
    roleByKeyword,
  };
}

// 롯데ON 백화점 표준 어순 슬롯 분류 (0: 핵심 소재·기능 -> 1: 실루엣·핏·디자인·넥 -> 2: 소매·계절·용도 -> 3: 보조어)
const LOTTE_SLOT_0_MATERIAL_FUNC=new Set([
  '패딩','기모','경량','초경량','구스다운','덕다운','오리털','다운','푸퍼','캐시미어','울캐시미어','메리노울','울','울혼방',
  '코듀로이','골덴','플리스','후리스','보아','린넨','리넨','냉감','쿨','시어서커','옥스포드','포플린','피케','치노','데님',
  '스웨이드','레더','가죽','면100%','면','코튼','쭈리','발열','스판','스누피',
]);
const LOTTE_SLOT_1_FIT_DESIGN=new Set([
  '발마칸','블루종','테일러드','트렌치','와이드','세미와이드','일자','스트레이트','테이퍼드','배럴','오버핏','루즈핏','슬림핏',
  '조거','밴딩','퀼팅','누빔','케이블','피셔맨','아가일','골지','체크','스트라이프','무지','반집업','집업','라운드','브이넥',
  '모크넥','하이넥','반목','터틀넥','헨리넥','카라','심리스','후드','버뮤다','5부','7부','미디','롱','숏','크롭','스웻',
]);
const LOTTE_SLOT_2_SEASON_SLEEVE=new Set([
  '긴팔','반팔','민소매','겨울','초겨울','봄','가을','간절기','여름','출근룩','오피스룩','이너','레이어드',
]);
const LOTTE_EXCLUDED_GENERIC_MODS=new Set(['데일리','캐주얼','베이직','기본']);

function lotteDepartmentSlot(word){
  const nw=normalizeToken(word);
  if(LOTTE_SLOT_0_MATERIAL_FUNC.has(word)||LOTTE_SLOT_0_MATERIAL_FUNC.has(nw))return 0;
  if(LOTTE_SLOT_1_FIT_DESIGN.has(word)||LOTTE_SLOT_1_FIT_DESIGN.has(nw))return 1;
  if(LOTTE_SLOT_2_SEASON_SLEEVE.has(word)||LOTTE_SLOT_2_SEASON_SLEEVE.has(nw))return 2;
  if(LOW_SEARCH_INTERNAL_TOKENS.has(word)||LOW_SEARCH_INTERNAL_TOKENS.has(nw))return 3;
  return 1;
}

function sortLotteDepartmentTokens(tokens){
  return tokens
    .map((word,index)=>({word,index,slot:lotteDepartmentSlot(word)}))
    .sort((a,b)=>a.slot-b.slot||a.index-b.index)
    .map(x=>x.word);
}

// 상품명 어순 고도화용: 브랜드 내부 원단/디자인 보조어(뒤쪽 배치) vs 핵심 구매 검색 특징어(앞단 배치)
const LOW_SEARCH_INTERNAL_TOKENS=new Set([
  '테리','프렌치','패치','심리스','에센셜','컨템포러리','솔리드','베이직','캐주얼','데일리',
  '프린트','로고','포켓','디테일','포인트','라인','컬렉션','클래식','모던','시그니처','풀오버','공용','지워머','3팩',
]);

// 실측 검증(네이버 검색광고 API 120종 전수 조회): 검색 효율 0~90건 이하로 상품명 글자 수만 낭비하는 내부 원단·라인명 차단
export const DROP_ZERO_EFFICIENCY_TOKENS=new Set([
  '브러시드','브러쉬드','신세틱','러버','패치','퍼펙트','에센셜','컨템포러리','클래식','시그니처',
  '모던','디테일','포인트','라인','컬렉션','트윌','저지','블렌드','풀오버','패키지','프렌치','테리',
  '레귤러','레귤러핏','공용',
]);

// 실측 기반 저효율 원본 외래어·내부어 -> 한국인 실검색 고효율 키워드 공용 치환 엔진 (스마트스토어 + 롯데ON 공용)
export function rewriteLowEfficiencyTitleText(text,{kind='',primaryKind='',factProfile=null}={}){
  let out=String(text||'')
    .replace(/\b(?:CLOUD\s*LIGHT|CLOUD\s*PUFF|G[\s-]*MOTION|20D|NEW|ALL)\b/gi,' ')
    .replace(/지오다노|giordano/gi,' ');

  const effectivePrimary=normalizeToken(primaryKind||kind);
  const isOuter=['패딩','점퍼','자켓','베스트','바람막이','코트'].includes(kind);

  // 1) 크루넥 -> 라운드 (단, 대표품목이 '베스트'일 때만 크루넥베스트 265 > 라운드베스트 55로 유지)
  if(effectivePrimary!=='베스트'){
    out=out.replace(/크루\s*넥(?=(?:\s|$|니트|스웨터|맨투맨|티셔츠|긴팔|반팔|가디건|조끼|베스트|풀오버))/g,'라운드 ');
  }
  // 2) 목넥 -> 아우터 하이넥(2,470 vs 10, 247배), 상의 모크넥(3,720 vs 60, 62배)
  out=out.replace(/목\s*넥/g,isOuter?'하이넥':'모크넥');
  // 3) 하프집/하프집업 -> 반집업 (니트 5,540 vs 25~3,350 / 맨투맨 3,850 vs 15~1,700)
  out=out.replace(/하프\s*집업|하프\s*집(?=(?:\s|$|니트|맨투맨|후드|티셔츠|가디건|플리스|스웨터))/gi,'반집업 ');
  // 4) 히든밴딩 -> 밴딩 (슬랙스 1,600 vs 210 / 바지 890 vs 80)
  out=out.replace(/히든\s*밴딩/g,'밴딩');
  // 5) 프렌치 테리 / 테리 -> 비기모 맨투맨·후드티는 쭈리(170 vs 40, 6자->2자), 기모 등 그 외는 삭제
  if(['맨투맨','후드티'].includes(kind)&&!factProfile?.hasGimo&&!/기모/.test(out)){
    out=out.replace(/프렌치\s*테리|(?<![가-힣])테리(?=\s|$|맨투맨|후드)/g,'쭈리 ');
  }else{
    out=out.replace(/프렌치\s*테리|프렌치|(?<![가-힣])테리(?=\s|$|맨투맨|후드|풀오버|팬츠|바지)/g,' ');
  }
  // 6) 코튼 -> 전 품목 공통 '면'으로 치환 (사용자 불변 규칙: 상품명에 '코튼' 영구 금지, 면/면100% 사용)
  out=out.replace(/코튼/g,'면 ');
  // 7) 울 블렌드 / 울혼방 -> 울 (울니트 4,440 vs 울블렌드니트 65, 68배 / 블렌드 단독어 제거)
  if(factProfile?.hasWool||/울\s*(?:블렌드|혼방)/.test(out)){
    out=out.replace(/울\s*(?:블렌드|혼방)/g,'울 ');
  }
  out=out.replace(/블렌드/g,' ');
  // 8) 솔리드 -> 상의 무지(무지티셔츠 1,220 vs 솔리드티셔츠 35, 35배), 그 외 삭제
  if(['티셔츠','셔츠','니트','맨투맨','가디건'].includes(kind)){
    out=out.replace(/솔리드/g,'무지');
  }else{
    out=out.replace(/솔리드/g,' ');
  }
  // 9) 셔츠형 -> 셔츠 (셔츠원피스 3,470 vs 셔츠형원피스 200, 17.4배)
  out=out.replace(/셔츠형/g,'셔츠');
  // 10) 쿨링 -> 냉감 (냉감티셔츠 160 vs 90, 냉감바지 100 vs 45)
  out=out.replace(/쿨링/g,'냉감');
  // 11) 신세틱 제거 -> 레더 단독 유지 (레더자켓 7,930 vs 신세틱레더자켓 15, 528배 / 허위 가죽 리스크 0%)
  out=out.replace(/신세틱/g,' ');
  // 12) 레귤러핏/레귤러 -> 바지·청바지·슬랙스(타 핏 미지정 시)는 일자(600 vs 70, 8.6배), 그 외 삭제
  if(['청바지','바지','슬랙스'].includes(kind)&&!/와이드|스트레이트|테이퍼드|배럴|조거|슬림|부츠컷/.test(out)){
    out=out.replace(/레귤러\s*핏|레귤러/g,'일자');
  }else{
    out=out.replace(/레귤러\s*핏|레귤러/g,' ');
  }
  // 13) 폴로(타 브랜드 혼동 리스크) -> 카라(카라티 4,660 / 카라니트 6,320)
  if(['카라티','니트','티셔츠','원피스'].includes(kind)){
    out=out.replace(/폴로(?=(?:\s|$|티|니트|셔츠|원피스|스웨터))/g,'카라 ');
  }
  // 14) 스웻 -> 바지/반바지는 유지(스웻팬츠 4,750), 후드/맨투맨은 삭제(스웻후드 10)
  if(['후드티','맨투맨'].includes(kind)){
    out=out.replace(/스웻(?=(?:\s|$|후드|맨투맨|셔츠|풀오버))/g,' ');
  }
  // 15) 심리스 -> 패딩(530)만 유지, 비패딩(티셔츠 40 등) 삭제
  if(kind!=='패딩'){
    out=out.replace(/심리스/g,' ');
  }
  // 16) 저효율 외래 품목 표기 정규화 (카디건->가디건 5.6배, 재킷->자켓 4.8배, 트라우저->슬랙스/바지)
  out=out
    .replace(/카디건/g,'가디건')
    .replace(/재킷/g,'자켓')
    .replace(/트라우저/g,kind==='슬랙스'?'슬랙스':'바지');

  return out.replace(/\s+/g,' ').trim();
}

// 사용자 불변 규칙: 상품명에 주관적·구어체 형용사 및 금지 일반어(코튼·데일리·간절기·커플·캐주얼·오피스룩) 영구 금지
export const FORBIDDEN_TITLE_ADJECTIVES_RE=/두꺼운|얇은|도톰한|가벼운|따뜻한|편한|편안한|시원한|부드러운|포근한|예쁜|이쁜|멋진|좋은|코튼|데일리|간절기|커플|캐주얼|오피스룩/;
export const SEASON_TOKEN_IN_TITLE_RE=/초겨울|한겨울|봄가을|겨울|가을|여름|봄/;

const HIGH_INTENT_TITLE_TOKENS=new Set([
  '패딩','기모','경량','초경량','구스다운','덕다운','오리털','캐시미어','코듀로이','골덴','플리스','후리스','보아',
  '린넨','리넨','냉감','쿨','시어서커','옥스포드','포플린','피케','치노','버뮤다','5부','7부','트렌치','블루종',
  '면100%','울','울혼방','울캐시미어','메리노울','와이드','오버핏','루즈핏','스트레이트','테이퍼드','슬림핏','세미와이드','배럴','일자',
  '조거','밴딩','스판','발열','퀼팅','누빔','케이블','골지','반집업','집업','후드','브이넥','라운드','모크넥','하이넥','반목','헨리넥',
  '터틀넥','카라','체크','스트라이프','아가일','무지','반팔','긴팔','민소매','숏','롱','미디','크롭',
  '발마칸','스웨이드','레더','푸퍼','스웻','테일러드','피셔맨',
  '봄','여름','가을','겨울','초겨울','간절기','쭈리','출근룩','오피스룩','레이어드','이너',
]);

// 검색광고 연관어에서 품목어를 뗀 수식어를 카테고리·팩트 근거와 1:1 교차 검증하는 안전 규칙 (4계절 풀대응)
// - track:'fact'     : 소재·충전재·핏·디테일 등 물리적 팩트가 확인된 경우에만 허용 (허위 스펙 100% 차단)
// - track:'category' : 상세설명에 글자가 없어도 카테고리·계절과 모순되지 않으면 인기 검색어 적극 허용
// - 사용자 불변 규칙 : '두꺼운·얇은·가벼운·따뜻한·편한·시원한' 등 주관적 형용사는 상품명에 절대 사용하지 않음
const VERIFIED_MARKET_MODIFIER_RULES=[
  // [Track 1: 소재·구조·스펙 팩트 일치]
  {modifier:'패딩',track:'fact',pattern:/패딩/,check:(p,f,k)=>k!=='패딩'&&f.hasPaddingFill&&!f.hasKnit&&!f.hasFleece&&!f.hasCorduroy&&!f.hasDenim&&!f.hasLinen},
  {modifier:'냉감',track:'fact',pattern:/냉감|쿨링|쿨맥스|쿨(?:팬츠|슬랙스|반팔|카라|티|가디건|바지)|아이스/,check:(p,f)=>f.hasCool},
  {modifier:'린넨',track:'fact',pattern:/린넨|리넨/,check:(p,f)=>f.hasLinen},
  {modifier:'시어서커',track:'fact',pattern:/시어서커/,check:(p,f)=>f.hasSeersucker},
  {modifier:'옥스포드',track:'fact',pattern:/옥스포드|옥스퍼드/,check:(p,f)=>f.hasOxford},
  {modifier:'피케',track:'fact',pattern:/피케|폴로/,check:(p,f)=>f.hasPique},
  {modifier:'치노',track:'fact',pattern:/치노/,check:(p,f)=>f.hasChino},
  {modifier:'버뮤다',track:'fact',pattern:/버뮤다/,check:(p,f)=>f.hasBermuda&&/버뮤다/.test(f.fullText)},
  {modifier:'5부',track:'fact',pattern:/5부/,check:(p,f)=>f.hasBermuda},
  {modifier:'반팔',track:'fact',pattern:/반팔/,check:(p,f)=>f.hasShortSleeve&&!f.hasSleeveless},
  {modifier:'민소매',track:'fact',pattern:/민소매|나시|슬리브리스/,check:(p,f)=>f.hasSleeveless},
  {modifier:'쭈리',track:'fact',pattern:/쭈리/,check:(p,f)=>f.hasTerry&&!f.hasGimo},
  {modifier:'기모',track:'fact',pattern:/기모/,check:(p,f)=>f.hasGimo},
  {modifier:'경량',track:'fact',pattern:/경량/,check:(p,f)=>f.hasLight},
  {modifier:'퀼팅',track:'fact',pattern:/퀼팅|누빔/,check:(p,f)=>f.hasQuilting},
  {modifier:'와이드',track:'fact',pattern:/와이드/,check:(p,f)=>f.hasWide},
  {modifier:'루즈핏',track:'fact',pattern:/루즈핏/,check:(p,f)=>f.hasOverfit||/루즈\s*핏/.test(f.fullText)},
  {modifier:'오버핏',track:'fact',pattern:/오버핏/,check:(p,f)=>f.hasOverfit},
  {modifier:'밴딩',track:'fact',pattern:/밴딩/,check:(p,f)=>f.hasBanding},
  {modifier:'스판',track:'fact',pattern:/스판|신축/,check:(p,f)=>f.hasSpan},
  {modifier:'발열',track:'fact',pattern:/발열|보온/,check:(p,f)=>f.hasThermal},
  {modifier:'플리스',track:'fact',pattern:/플리스|후리스/,check:(p,f)=>f.hasFleece},
  {modifier:'코듀로이',track:'fact',pattern:/코듀로이|골덴/,check:(p,f)=>f.hasCorduroy},
  {modifier:'반집업',track:'fact',pattern:/반집업/,check:(p,f)=>f.hasHalfZip},
  {modifier:'면100%',track:'fact',pattern:/면100|순면/,check:(p,f)=>f.hasCotton&&/^(?:면|코튼)\s*100\s*%$/i.test(String(p?.material||'').trim())},
  // [Track 2: 카테고리·계절·용도 인기 수식어 (상세 본문에 글자가 없어도 카테고리 일치 시 적극 반영)]
  {modifier:'봄',track:'category',pattern:/^봄|봄(?:가디건|니트|맨투맨|후드|셔츠|자켓|바지|슬랙스|원피스|스커트|코트|긴팔|블라우스|바람막이)/,check:(p,f,k)=>!f.isWinter&&!f.isSummer&&!['패딩','머플러','레깅스','반바지'].includes(k)},
  {modifier:'여름',track:'category',pattern:/여름|썸머/,check:(p,f,k)=>(f.isSummer||f.hasLinen||f.hasCool||f.hasShortSleeve||k==='반바지'||k==='카라티')&&!f.isWinter},
  {modifier:'가을',track:'category',pattern:/가을/,check:(p,f,k)=>!f.hasGimo&&!f.hasDown&&!f.hasFleece&&!f.isSummer&&!['패딩','반바지','머플러'].includes(k)},
  {modifier:'겨울',track:'category',pattern:/겨울/,check:(p,f,k)=>(f.isWinter||['패딩','코트','머플러'].includes(k))&&!f.hasShortSleeve&&!f.hasLinen&&!f.hasCool},
  {modifier:'초겨울',track:'category',pattern:/초겨울/,check:(p,f,k)=>(f.isWinter||f.hasLight||['베스트','가디건','자켓','점퍼','니트','코트'].includes(k))&&!f.hasShortSleeve&&!f.hasLinen&&!f.hasCool},
  {modifier:'이너',track:'category',pattern:/이너/,check:(p,f,k)=>['베스트','니트','가디건','티셔츠','레깅스'].includes(k)||/이너|레이어드/.test(f.safeDetail)},
  {modifier:'레이어드',track:'category',pattern:/레이어드/,check:(p,f,k)=>['베스트','니트','가디건','티셔츠','셔츠','블라우스'].includes(k)||/이너|레이어드/.test(f.safeDetail)},
  {modifier:'출근룩',track:'category',pattern:/출근룩|출근/,check:(p,f,k)=>['슬랙스','셔츠','블라우스','가디건','니트','코트','자켓','스커트','원피스','카라티'].includes(k)||/오피스|출근|정장|포멀/.test(f.safeDetail)},
  {modifier:'기본',track:'category',pattern:/기본/,check:(p,f,k)=>['티셔츠','맨투맨','후드티','니트','가디건','셔츠','바지','청바지','슬랙스','베스트'].includes(k)&&!f.hasCharacter&&!f.hasStripe&&!f.hasCheck},
];

export function extractVerifiedMarketModifiers(product,factProfile,searchAdRows=[],shopAuditMap=new Map(),kind=''){
  const resolvedKind=kind||detectKind(product);
  const byMod=new Map();
  for(const row of searchAdRows){
    const kw=normalizeShoppingKeyword(row?.keyword||'');
    if(!kw)continue;
    const shop=shopAuditMap.get(kw)||null;
    if(shop?.status==='excluded')continue;
    const opp=scoreKeywordOpportunity(row,shop);
    for(const rule of VERIFIED_MARKET_MODIFIER_RULES){
      if(!rule.pattern.test(kw))continue;
      if(!rule.check(product,factProfile,resolvedKind))continue;
      const prev=byMod.get(rule.modifier);
      if(!prev||opp.opportunityScore>prev.opportunityScore||(opp.opportunityScore===prev.opportunityScore&&(row.total||0)>(prev.total||0))){
        byMod.set(rule.modifier,{
          modifier:rule.modifier,
          track:rule.track||'fact',
          keyword:row.keyword,
          total:row.total||0,
          compIdx:row.compIdx||'',
          plAvgDepth:opp.plAvgDepth,
          aveCtr:opp.aveCtr,
          aveTotalClicks:opp.aveTotalClicks,
          opportunityScore:opp.opportunityScore,
          tier:opp.tier,
          tierLabel:opp.tierLabel,
          isRising:!!shop?.isRising,
          momentum:shop?.momentum||1,
        });
      }
    }
  }
  return [...byMod.values()].sort((a,b)=>b.opportunityScore-a.opportunityScore||b.total-a.total);
}

// 카테고리 100% 일치 실측 검색어(검색광고 + 쇼핑인사이트 미탈락)를 토큰 단위로 분해해
// 해당 카테고리에서 실제 검색·클릭되는 검증 단어 랭킹표를 생성 (고정 채우기 대체용)
const KIND_ONLY_TOKENS=new Set([
  '윈드브레이커','스웨트셔츠','스웻셔츠','트라우저','카디건','가디건','블라우스','맨투맨','티셔츠','후드티','반바지','청바지','슬랙스','바람막이','베스트','스웨터','풀오버','머플러','목도리','허리띠','블루종','아우터','레깅스','원피스','스커트','조끼','패딩','점퍼','자켓','재킷','코트','니트','셔츠','남방','바지','팬츠','쇼츠','후디','후드','벨트','치마','긴팔티','반팔티','이너티','기본티','라운드티','나시티','슬리브리스','브라탑','나시','진',
  '카라티','반팔카라티','피케폴로티','폴로티','피케티','pk티',
  '남성용','여성용','남녀공용','남성','여성','남자','여자','공용','기본','베이직','코디',
]);

export function extractCategoryVerifiedTitleTokens(product,factProfile,searchAdRows=[],shopAuditMap=new Map(),kind=''){
  const resolvedKind=kind||detectKind(product);
  const f=factProfile||extractProductFactProfile(product,resolvedKind);
  const byToken=new Map();

  for(const row of searchAdRows){
    const rawKw=String(row?.keyword||'').trim();
    const nk=normalizeShoppingKeyword(rawKw);
    if(!nk||(row?.total||0)<30)continue;
    const shop=shopAuditMap.get(nk)||null;
    if(shop?.status==='excluded')continue;
    const opp=scoreKeywordOpportunity(row,shop);
    const verifiedBonus=shop?.status==='verified'?25:(shop?.status==='mixed'?10:0);
    const score=verifiedBonus+opp.opportunityScore+Math.log10((row.total||0)+10)*15;

    // 허용 의류 사전 기준으로 실제 검색어를 의미 토큰으로 분해
    let rem=normalizeToken(rawKw);
    const pieces=[];
    let changed=true;
    while(rem.length>0&&changed){
      changed=false;
      for(const tok of ALLOWED_APPAREL_DICT){
        if(rem.startsWith(tok)){
          pieces.push(tok);
          rem=rem.slice(tok.length);
          changed=true;
          break;
        }
      }
    }
    if(rem.length>0)continue;

    for(const rawTok of pieces){
      let tok=rawTok;
      if(tok==='코튼')tok='면';
      if(tok==='크루넥'&&resolvedKind!=='베스트')tok='라운드';
      if(tok==='하프집업')tok='반집업';
      if(tok==='히든밴딩')tok='밴딩';
      if(tok==='쿨링')tok='냉감';
      if(tok==='솔리드')tok='무지';
      if(tok==='목넥')tok=['패딩','점퍼','자켓','베스트','바람막이','코트'].includes(resolvedKind)?'하이넥':'모크넥';

      const nt=normalizeToken(tok);
      if(!nt)continue;
      if(nt.length<2&&!['면','울','롱','숏','봄'].includes(nt))continue;
      if(KIND_ONLY_TOKENS.has(tok)||KIND_ONLY_TOKENS.has(nt))continue;
      if(FORBIDDEN_TITLE_ADJECTIVES_RE.test(tok))continue;
      if(DROP_ZERO_EFFICIENCY_TOKENS.has(tok)||DROP_ZERO_EFFICIENCY_TOKENS.has(nt))continue;
      // 패딩 토큰은 비패딩 베스트/아우터 오탐 방지
      if(nt==='패딩'&&!(f.hasPaddingFill&&!f.hasKnit&&!f.hasFleece&&!f.hasCorduroy&&!f.hasDenim&&!f.hasLinen))continue;
      // 분해된 단일 토큰이 상품 팩트와 충돌하지 않는지 한 번 더 확인
      if(resolvedKind&&!isKeywordConsistentWithFacts(`${tok}${resolvedKind}`,product,resolvedKind,f.hasDown,f))continue;

      const prev=byToken.get(nt);
      if(!prev||score>prev.score||(score===prev.score&&(row.total||0)>prev.total)){
        byToken.set(nt,{
          token:tok,
          sourceKeyword:rawKw,
          total:row.total||0,
          compIdx:row.compIdx||'',
          plAvgDepth:opp.plAvgDepth,
          opportunityScore:opp.opportunityScore,
          verified:shop?.status==='verified',
          score,
        });
      }
    }
  }

  return [...byToken.values()].sort((a,b)=>b.score-a.score||b.total-a.total);
}

export function rankTitleTokensByMarketData(tokens,searchAdRows=[],shopAuditMap=new Map()){
  if(!Array.isArray(tokens)||tokens.length<=1){
    return {ordered:[...(tokens||[])],reordered:false,promoted:[],demoted:[]};
  }
  const tokenMarketBoost=new Map();
  for(const row of searchAdRows){
    const kw=normalizeShoppingKeyword(row?.keyword||'');
    if(!kw)continue;
    const shop=shopAuditMap.get(kw)||null;
    if(shop?.status==='excluded')continue;
    const opp=scoreKeywordOpportunity(row,shop).opportunityScore;
    for(const t of tokens){
      const nt=normalizeToken(t);
      if(nt.length>=2&&kw.includes(nt)){
        const prev=tokenMarketBoost.get(nt)||0;
        if(opp>prev)tokenMarketBoost.set(nt,opp);
      }
    }
  }

  const scored=tokens.map((word,index)=>{
    const nw=normalizeToken(word);
    const isInternal=LOW_SEARCH_INTERNAL_TOKENS.has(word)||LOW_SEARCH_INTERNAL_TOKENS.has(nw);
    const isHighIntent=HIGH_INTENT_TITLE_TOKENS.has(word)||HIGH_INTENT_TITLE_TOKENS.has(nw);
    const marketScore=tokenMarketBoost.get(nw)||0;
    // 계층: 2=핵심 구매검색어, 1=일반/고유 특징어(캐릭터·모델 등), 0=내부 원단/디자인 보조어
    const tier=isInternal?0:(isHighIntent||marketScore>=50?2:1);
    return {word,index,tier,marketScore,isInternal,isHighIntent};
  });

  const sorted=scored.slice().sort((a,b)=>{
    if(b.tier!==a.tier)return b.tier-a.tier;
    if(b.marketScore!==a.marketScore&&Math.abs(b.marketScore-a.marketScore)>=5)return b.marketScore-a.marketScore;
    return a.index-b.index;
  });

  const ordered=sorted.map(x=>x.word);
  const reordered=ordered.some((w,i)=>w!==tokens[i]);
  const promoted=sorted.filter((x,newIdx)=>newIdx<x.index).map(x=>x.word);
  const demoted=sorted.filter((x,newIdx)=>newIdx>x.index&&x.isInternal).map(x=>x.word);
  return {ordered,reordered,promoted,demoted};
}

export async function optimizeLotteSeo(product,{currentTitle,naverCredentials,searchAdCredentials,searchAdClient=defaultSearchAdClient,shoppingCredentials,shoppingClient=null,storeConversionMap=null,fetchImpl=fetch}={}){
  const sex=resolveEffectiveGender(product);
  const baseProduct={...product,gender:sex||product.gender};
  const style=String(product.style||'').trim();
  const kind=detectKind(baseProduct);
  const titleMatSource=[product.rawName,product.name,product.material].filter(Boolean).join(' ');
  const hasRealDown=/덕\s*다운|오리털|구스\s*다운|거위털/.test(titleMatSource);

  const titleNotes=[];
  let usedNaverApi=false;
  let usedSearchAdApi=false;
  let usedShoppingApi=false;
  let shoppingVerifiedCount=0;
  let shoppingExcludedCount=0;
  let shoppingCachedTotal=0;

  // 1) 상품명 앞쪽 [성별 품목] 띄어쓰기 구성 (예: 여성 베스트, 남성 패딩, 남성 바지, 남성 후드티)
  //    검색광고·쇼핑 인사이트 조회용 힌트(searchComboHead)는 공백 없는 조합 키워드 유지
  const comboHead=sex&&kind?`${sex} ${kind}`:(kind||sex);
  const searchComboHead=sex&&kind?`${sex}${kind}`:(kind||sex);
  if(sex&&kind)titleNotes.push(`핵심 키워드 전진 배치: ${comboHead}`);

  const factProfile=extractProductFactProfile(baseProduct,kind);

  // 2) 원본 제목에서 잔여 특징 토큰 추출 (2-B 정책 + 실측 기반 저효율 외래어/내부어 자동 치환·차단)
  const rawPreCleaned=cleanLotteForbidden(product.rawName||currentTitle||product.name||'')
    .replace(/UV\s*차단|자외선\s*차단|흡한\s*속건|구김\s*(?:방지|없는)|논\s*아이론/gi,' ');
  const rewrittenRaw=rewriteLowEfficiencyTitleText(rawPreCleaned,{kind,primaryKind:kind,factProfile});
  const cleanedRaw=koreanTitle(rewrittenRaw,sex,style)
    .replace(/[()]/g,' ')
    .replace(/\s+/g,' ')
    .trim();
  const rawWords=cleanedRaw.split(/\s+/).filter(Boolean);
  const kindAliases=new Set([
    kind,
    ...(garmentSynonyms[kind]||[]),
    ...(kind==='베스트'?['베스트','조끼']:[]),
    ...(kind==='청바지'?['청바지','데님팬츠','데님바지','바지','팬츠']:[]),
    ...(kind==='슬랙스'?['슬랙스','바지','팬츠']:[]),
  ].filter(Boolean).map(normalizeToken));
  // 실측 고검색 특징어 '푸퍼'(월 5,070건)는 패딩 상품명에서 보존
  if(kind==='패딩')kindAliases.delete('푸퍼');

  const bodyTokens=[];
  const canAddTitleToken=(word,currentTokens=bodyTokens)=>{
    const w=String(word||'').replace(/[-–—]+/g,'').trim();
    if(!w||w===style||w===sex||/지오다노/i.test(w))return false;
    // 사용자 불변 규칙: 상품명에 금지 형용사·금지 일반어(코튼·데일리·간절기·커플·캐주얼·오피스룩) 영구 금지
    if(FORBIDDEN_TITLE_ADJECTIVES_RE.test(w))return false;
    const nw=normalizeToken(w);
    // 사용자 불변 규칙: 한 상품명에 계절 단어 2개 동시 금지 (예: 가을 겨울, 봄 가을, 겨울 초겨울)
    if(SEASON_TOKEN_IN_TITLE_RE.test(nw)&&currentTokens.some(t=>SEASON_TOKEN_IN_TITLE_RE.test(normalizeToken(t))))return false;
    if(DROP_ZERO_EFFICIENCY_TOKENS.has(nw)||DROP_ZERO_EFFICIENCY_TOKENS.has(w))return false;
    if(kindAliases.has(nw))return false;
    // 단독 '면'/'코튼'과 '면100%' 동시 중복 차단 + '메리노울/울캐시미어'와 단독 '울' 중복 차단 ('겨울'은 제외)
    if((nw==='면100%'&&currentTokens.some(t=>['면','코튼'].includes(normalizeToken(t))))||(['면','코튼'].includes(nw)&&currentTokens.some(t=>normalizeToken(t)==='면100%')))return false;
    if(nw==='울'&&currentTokens.some(t=>/(?<!겨)울/.test(normalizeToken(t))))return false;
    if(currentTokens.some(t=>{
      const nt=normalizeToken(t);
      if(nt===nw)return true;
      // 1글자 토큰('울'->'겨울' 등)이 다른 정상 단어를 오차단하지 않도록 2글자 이상만 부분포함 비교
      return nt.length>=2&&nw.length>=2&&(nt.includes(nw)||nw.includes(nt));
    }))return false;
    // 앞 조합 키워드에 이미 포함된 단어 중복 차단
    if(comboHead&&normalizeToken(comboHead).includes(nw)&&nw.length>=2)return false;
    // 동의어 그룹 중복 차단 (실측 고검색 실루엣 특징어 '푸퍼'는 패딩 상품명 내 병기 허용)
    const currentText=[comboHead,...currentTokens].join(' ');
    for(const grp of DUPLICATE_SYNONYM_GROUPS){
      if(nw==='푸퍼'&&kind==='패딩')continue;
      if(grp.some(v=>normalizeToken(v)===nw)&&grp.some(v=>normalizeToken(currentText).includes(normalizeToken(v))))return false;
    }
    return true;
  };

  for(const w of rawWords){
    if(canAddTitleToken(w))bodyTokens.push(w);
  }

  // 3) 공식 고시 소재 + 공식 설명 긍정 특징으로 제목 보강 (목표 24~35자, 최대 35자)
  const verifiedMaterial=extractVerifiedMaterialToken(product);
  const officialFeatures=extractOfficialFeatureTokens(product,kind);
  const enrichPool=[verifiedMaterial,...officialFeatures].filter(Boolean);

  for(const feat of enrichPool){
    if(!canAddTitleToken(feat))continue;
    const preview=[comboHead,...bodyTokens,feat,...(style?[style]:[])].filter(Boolean).join(' ');
    if(preview.length<=LOTTE_TITLE_RECOMMENDED_MAX){
      bodyTokens.push(feat);
      titleNotes.push(`공식 근거 보강: ${feat}`);
    }
  }

  let optimizedTitle=[comboHead,...bodyTokens,...(style?[style]:[])].filter(Boolean).join(' ').trim();
  while(optimizedTitle.length>LOTTE_TITLE_RECOMMENDED_MAX&&bodyTokens.length>1){
    bodyTokens.pop();
    optimizedTitle=[comboHead,...bodyTokens,...(style?[style]:[])].filter(Boolean).join(' ').trim();
  }

  // 4) 40자 검색키워드: 상세페이지 팩트 프로필 + ItemScout 411건 DB + 네이버 검색광고 API + 쇼핑 인사이트 + 3단 균형 포트폴리오!
  const expansion=buildLotteExpansionCandidates({...baseProduct,name:optimizedTitle},optimizedTitle,kind,factProfile);
  let rankedKeywords=[...expansion.nonOverlapping,...expansion.overlapping];
  const searchAdRanking=[];
  const searchAdMap=new Map();

  // 4-A) 네이버 검색광고 공식 API (블랙키위 원천 데이터: 실제 월간 검색량 + 경쟁정도 + 연관 조합 키워드)
  if(hasSearchAdCredentials(searchAdCredentials)){
    try{
      const hints=[searchComboHead,expansion.nonOverlapping[0],expansion.nonOverlapping[1]].filter(Boolean).slice(0,3);
      const related=await searchAdClient.queryRelated(hints,searchAdCredentials);
      if(related.length){
        usedSearchAdApi=true;
        const filteredRelated=related
          .filter(r=>r.total>=20&&!expansion.coveredByTitleTokens(normalizeToken(r.keyword)))
          .filter(r=>isSearchAdRelatedStrict(r.keyword,product,kind,hasRealDown,factProfile))
          .sort((a,b)=>b.total-a.total);
        // ItemScout DB로도 한 번 더 교차 검문해 타 카테고리 차단
        const adAudit=auditItemscoutKeywords(product,filteredRelated.map(r=>r.keyword));
        const adAllowed=new Set(adAudit.entries.filter(e=>e.status!=='excluded').map(e=>e.keyword));
        const topAd=filteredRelated.filter(r=>adAllowed.has(r.keyword));
        for(const r of topAd)searchAdMap.set(normalizeShoppingKeyword(r.keyword),r);
        for(const r of topAd.slice(0,12))searchAdRanking.push(r);
        rankedKeywords=[...new Set([...topAd.map(r=>r.keyword),...rankedKeywords])];
      }
    }catch{
      // 검색광고 API 일시 오류 시 1차 팩트+ItemScout 매핑으로 안전 진행
    }
  }

  // 4-B) 검색광고 미연결 시 기존 네이버 데이터랩 API 상대지수로 랭킹 보강
  if(!usedSearchAdApi&&naverCredentials?.clientId&&naverCredentials?.clientSecret&&expansion.nonOverlapping.length>=2){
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
      // API 미연결·오류 시 1차 팩트+ItemScout 우선순위 유지
    }
  }

  // 4-C) NAVER API HUB 쇼핑 인사이트 + 자동 누적 캐시로 실제 네이버 쇼핑 카테고리 클릭·상승 추세 검증
  // (별도 키 없이 기존 naverCredentials를 그대로 활용, 별도 shoppingCredentials 전달 시 우선)
  const insightCreds=hasShoppingInsightCredentials(shoppingCredentials)?shoppingCredentials:naverCredentials;
  const activeShoppingClient=shoppingClient||(hasShoppingInsightCredentials(insightCreds)?defaultShoppingClient:null);
  let shopAuditMap=new Map();
  if(activeShoppingClient&&kind&&rankedKeywords.length){
    try{
      // 메인 상위 6개 + 저경쟁(낮음/중간) 중소형 후보 6개를 함께 골라 쇼핑 인사이트 검증
      const topMain=rankedKeywords.slice(0,6);
      const lowCompExtra=rankedKeywords
        .filter(k=>{
          const ad=searchAdMap.get(normalizeShoppingKeyword(k));
          return ad&&(ad.compIdx==='낮음'||ad.compIdx==='중간')&&ad.total>=50&&ad.total<=8000;
        })
        .slice(0,6);
      const auditTarget=[...new Set([...topMain,...lowCompExtra,...rankedKeywords.slice(0,12)])].slice(0,12);
      const shopAudit=await activeShoppingClient.auditKeywords(auditTarget,baseProduct,kind,insightCreds,{
        anchorKeyword:searchComboHead||auditTarget[0],
        maxLiveQueries:12,
      });
      usedShoppingApi=shopAudit.usedLiveApi;
      shoppingVerifiedCount=shopAudit.verifiedCount;
      shoppingExcludedCount=shopAudit.excludedCount;
      shoppingCachedTotal=shopAudit.cachedTotal;
      shopAuditMap=shopAudit.map;

      for(const item of searchAdRanking){
        const ev=shopAuditMap.get(normalizeShoppingKeyword(item.keyword));
        if(ev){
          item.shoppingStatus=ev.status;
          item.shoppingClickSum=ev.clickSum;
          item.shoppingRelativeScore=ev.relativeScore;
          item.shoppingMomentum=ev.momentum;
          item.shoppingRising=ev.isRising;
        }
      }
    }catch{
      // 쇼핑 인사이트 API 일시 오류 시 기존 검색광고/팩트 랭킹으로 안전 진행
    }
  }

  // 4-C1) 우리 매장 실제 유입·판매 학습 DB(storeConversionMap) 교차 매칭 (팩트+화이트리스트 통과 시 최우선 반영)
  const storeMatchedRows=[];
  if(storeConversionMap&&storeConversionMap.size){
    for(const entry of storeConversionMap.values()){
      const kw=normalizeShoppingKeyword(entry?.keyword||'');
      if(!kw||kw==='지오다노')continue;
      if(!isSearchAdRelatedStrict(kw,product,kind,hasRealDown,factProfile))continue;
      const st=computeStoreKeywordBoost(entry);
      if(st.boost<=0)continue;
      storeMatchedRows.push({keyword:kw,entry,st});
    }
    storeMatchedRows.sort((a,b)=>b.st.boost-a.st.boost||b.st.orders-a.st.orders||b.st.clicks-a.st.clicks);
    if(storeMatchedRows.length){
      rankedKeywords=[...new Set([...storeMatchedRows.map(x=>x.keyword),...rankedKeywords])];
      for(const sm of storeMatchedRows.slice(0,8)){
        if(!searchAdRanking.some(r=>normalizeShoppingKeyword(r.keyword)===sm.keyword)){
          const adHit=searchAdMap.get(sm.keyword);
          searchAdRanking.push({
            keyword:sm.keyword,
            pc:adHit?.pc||0,
            mobile:adHit?.mobile||0,
            total:adHit?.total||0,
            compIdx:adHit?.compIdx||'',
            plAvgDepth:adHit?.plAvgDepth??null,
            aveCtr:adHit?.aveCtr||0,
            aveTotalClicks:adHit?.aveTotalClicks||0,
          });
        }
      }
      titleNotes.push(`매장 판매·유입 학습 반영: ${storeMatchedRows.slice(0,3).map(x=>x.keyword).join('·')}`);
    }
  }

  // 4-C2) 검색광고+쇼핑 인사이트+매장 판매 실측 지표로 기회지수·등급 부여 및 상품명 어순/황금 수식어 최종 고도화!
  const enrichedAdRows=searchAdRanking.map(item=>{
    const nkw=normalizeShoppingKeyword(item.keyword);
    const ev=shopAuditMap.get(nkw)||null;
    const opp=scoreKeywordOpportunity(item,ev);
    const storeEntry=storeConversionMap?.get(normalizeStoreKeyword(item.keyword))||null;
    const st=computeStoreKeywordBoost(storeEntry);
    const boostedScore=Math.min(100,opp.opportunityScore+st.boost);
    const finalTier=st.tier==='converted'?'golden':opp.tier;
    const finalTierLabel=st.tier==='converted'?st.label:(st.tier==='clicked'&&opp.tier==='main'?st.label:opp.tierLabel);
    return {
      ...item,
      plAvgDepth:opp.plAvgDepth,
      aveCtr:opp.aveCtr,
      aveTotalClicks:opp.aveTotalClicks,
      opportunityScore:boostedScore,
      competitionDensity:opp.competitionDensity,
      tier:finalTier,
      tierLabel:finalTierLabel,
      storeBoost:st.boost,
      storeTier:st.tier,
      storeLabel:st.label,
      storeOrders:st.orders,
      storeClicks:st.clicks,
    };
  }).sort((a,b)=>b.opportunityScore-a.opportunityScore||(b.storeOrders||0)-(a.storeOrders||0)||b.total-a.total);

  const verifiedMarketModifiers=extractVerifiedMarketModifiers(baseProduct,factProfile,enrichedAdRows,shopAuditMap,kind);

  // 상품명 어순 고도화: 핵심 구매 검색어 앞단 배치 + 내부 원단/디자인 보조어(테리·패치 등) 뒤쪽 배치
  const rankedTitle=rankTitleTokensByMarketData(bodyTokens,enrichedAdRows,shopAuditMap);
  let finalBodyTokens=[...rankedTitle.ordered];
  if(rankedTitle.reordered&&rankedTitle.promoted.length){
    titleNotes.push(`실측 어순 최적화: ${rankedTitle.promoted.join('·')} 전진 배치`);
  }

  // 카테고리·팩트 검증을 통과한 고효율 실측 인기 수식어를 롯데ON 권장 길이(최대 35자) 내에서 최대 2개까지 보강
  // (롯데ON 백화점몰 표준: '데일리·캐주얼·베이직·기본' 등 막연한 홍보어는 제외하고 스펙·계절·확실한 용도만 반영)
  const LOTTE_ENRICH_TARGET_MAX=LOTTE_TITLE_RECOMMENDED_MAX;
  let addedMarketMods=0;
  for(const mod of verifiedMarketModifiers){
    if(addedMarketMods>=2)break;
    const isStrongMarket=mod.opportunityScore>=55||(mod.total>=3000&&mod.opportunityScore>=42);
    if(!isStrongMarket)continue;
    const nm=normalizeToken(mod.modifier);
    if(LOTTE_EXCLUDED_GENERIC_MODS.has(mod.modifier)||LOTTE_EXCLUDED_GENERIC_MODS.has(nm))continue;
    const currentNormText=normalizeToken([comboHead,...finalBodyTokens].join(' '));
    if(currentNormText.includes(nm))continue;
    if(!canAddTitleToken(mod.modifier,finalBodyTokens))continue;
    const insertAt=finalBodyTokens.findIndex(w=>LOW_SEARCH_INTERNAL_TOKENS.has(w)||LOW_SEARCH_INTERNAL_TOKENS.has(normalizeToken(w)));
    const candidateBody=insertAt>=0
      ?[...finalBodyTokens.slice(0,insertAt),mod.modifier,...finalBodyTokens.slice(insertAt)]
      :[...finalBodyTokens,mod.modifier];
    const preview=[comboHead,...candidateBody,...(style?[style]:[])].filter(Boolean).join(' ');
    if(preview.length<=LOTTE_ENRICH_TARGET_MAX){
      finalBodyTokens=candidateBody;
      addedMarketMods++;
      const trackNote=mod.track==='category'?'롯데ON 카테고리 스펙 보강':'롯데ON 실측 고효율 보강';
      titleNotes.push(`${trackNote}: ${mod.modifier} (${mod.tierLabel})`);
    }
  }

  // 롯데ON 백화점 표준 어순 최종 정렬: [소재·기능] -> [실루엣·핏·넥] -> [소매·계절·용도] -> [보조어]
  if(finalBodyTokens.length>1){
    finalBodyTokens=sortLotteDepartmentTokens(finalBodyTokens);
  }

  optimizedTitle=[comboHead,...finalBodyTokens,...(style?[style]:[])].filter(Boolean).join(' ').trim();
  while(optimizedTitle.length>LOTTE_TITLE_RECOMMENDED_MAX&&finalBodyTokens.length>1){
    finalBodyTokens.pop();
    optimizedTitle=[comboHead,...finalBodyTokens,...(style?[style]:[])].filter(Boolean).join(' ').trim();
  }

  // 4-D) 3단 균형 포트폴리오 적용 (매장 판매검증 + 메인 검증 + 뜨는 상승 + 저경쟁 선점)
  const portfolio=buildKeywordPortfolio({
    candidates:rankedKeywords,
    searchAdMap,
    shopAuditMap,
    storeConversionMap,
  });
  rankedKeywords=portfolio.ordered;

  const optimizedKeywords=packDistinctKeywords(rankedKeywords,SEARCH_KEYWORDS_MAX_LENGTH);
  const pickedKeywords=optimizedKeywords.split(',').slice(1);
  const pickedRoles={main:0,rising:0,niche:0};
  for(const kw of pickedKeywords){
    const role=portfolio.roleByKeyword.get(normalizeShoppingKeyword(kw))||'main';
    if(Object.hasOwn(pickedRoles,role))pickedRoles[role]++;
  }
  const audit=auditLotteSeo({name:optimizedTitle,keywords:optimizedKeywords,product});

  return {
    title:optimizedTitle,
    keywords:optimizedKeywords,
    audit,
    usedNaverApi,
    usedSearchAdApi,
    usedShoppingApi,
    itemscoutVerifiedCount:expansion.verifiedSet.size,
    shoppingVerifiedCount,
    shoppingExcludedCount,
    shoppingCachedTotal,
    storeMatchedCount:storeMatchedRows.length,
    portfolio:{
      pickedRoles,
      main:portfolio.main,
      rising:portfolio.rising,
      niche:portfolio.niche,
    },
    searchAdTop:enrichedAdRows.slice(0,8),
    titleInsights:{
      reordered:rankedTitle.reordered,
      promoted:rankedTitle.promoted,
      demoted:rankedTitle.demoted,
      benchmarkKeywords:enrichedAdRows.slice(0,8),
      suggestedModifiers:verifiedMarketModifiers.slice(0,8),
    },
    policy:{keepBrandKeyword:true,includeSeasonInTitle:false,comboTitleHead:true},
    notes:titleNotes,
    expandedPreview:expansion.nonOverlapping.slice(0,12),
    fallbackKeywords:buildKeywords({...baseProduct,name:optimizedTitle}),
  };
}
