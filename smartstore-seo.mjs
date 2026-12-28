import {smartstoreTitle} from './smartstore-title.mjs';
import {
  detectKind,
  resolveEffectiveGender,
  extractProductFactProfile,
  isKeywordConsistentWithFacts,
  isSearchAdRelatedStrict,
  cleanLotteForbidden,
  buildKeywordPortfolio,
  rankTitleTokensByMarketData,
  extractVerifiedMarketModifiers,
  extractCategoryVerifiedTitleTokens,
  FORBIDDEN_TITLE_ADJECTIVES_RE,
  SEASON_TOKEN_IN_TITLE_RE,
  DROP_ZERO_EFFICIENCY_TOKENS,
  rewriteLowEfficiencyTitleText,
  SEARCHAD_KIND_ANCHORS,
} from './lotte-seo.mjs';
import {createSearchAdClient,hasSearchAdCredentials,scoreKeywordOpportunity} from './naver-searchad.mjs';
import {
  createShoppingInsightClient,
  hasShoppingInsightCredentials,
  resolveShoppingCategory,
  normalizeShoppingKeyword,
  insightPeriod,
} from './naver-shopping.mjs';
import {loadTagResearch,matchResearchTags,getPrecomputedTags} from './apparel-tag-research.mjs';
import {computeStoreKeywordBoost,normalizeStoreKeyword} from './store-conversion-learning.mjs';

export const SMARTSTORE_TITLE_MIN=27;
export const SMARTSTORE_TITLE_MAX=39;

const defaultSearchAdClient=createSearchAdClient();
const defaultShoppingClient=createShoppingInsightClient();

function normalizeToken(value){
  return String(value||'').replace(/\s+/g,'').toLowerCase();
}

function canonicalBag(value){
  return [...normalizeToken(value)].sort().join('');
}

// headWords(품목 앞)에 들어가면 안 되는 타 품목 보조어 (품목 뒤로 배치: 예) 경량 패딩 자켓)
const SECONDARY_KIND_WORDS=new Set([
  '자켓','재킷','점퍼','아우터','코트','조끼','베스트','팬츠','바지','슬랙스','셔츠','남방','티셔츠','스웨터','풀오버','후디','가디건','카디건',
]);

// 계절 수식어는 본질 핵심어(경량·기모·와이드 등)보다 앞단에 강제 삽입하지 않고 뒤쪽 보강어로 유지
const SEASON_ONLY_MODIFIERS=new Set(['겨울','초겨울','한겨울','간절기','봄','가을','봄가을','여름','썸머']);

// 품목별 소분류 승자 판별용 대표 표기 후보 + 실전 확장 보조 조합어(A안 2안용)
const KIND_PRIMARY_VARIANTS={
  청바지:{primary:['청바지','데님팬츠'],expand:['데님팬츠','청바지','와이드데님','스트레이트청바지','여름청바지','진팬츠']},
  바지:{primary:['바지','팬츠'],expand:['면바지','치노팬츠','냉감바지','린넨바지','쿨팬츠','봄바지','가을바지','여름바지','데일리팬츠','기모팬츠','코듀로이팬츠','와이드팬츠']},
  슬랙스:{primary:['슬랙스','정장바지'],expand:['냉감슬랙스','여름슬랙스','봄슬랙스','가을슬랙스','밴딩슬랙스','와이드슬랙스','정장바지','출근바지','오피스룩']},
  반바지:{primary:['반바지','쇼츠'],expand:['5부반바지','버뮤다팬츠','여름반바지','면반바지','치노반바지','린넨반바지','하프팬츠','쇼츠','캐주얼반바지']},
  레깅스:{primary:['레깅스','발열내의'],expand:['발열레깅스','겨울내복','보온내의','이너레깅스']},
  패딩:{primary:['패딩','패딩점퍼'],expand:['패딩점퍼','겨울점퍼','경량패딩','오리털패딩','겨울아우터']},
  점퍼:{primary:['점퍼','블루종'],expand:['블루종','간절기점퍼','가을아우터','캐주얼점퍼','겨울아우터','플리스집업']},
  바람막이:{primary:['바람막이','윈드브레이커'],expand:['윈드브레이커','바람막이점퍼','여름바람막이','UV차단바람막이','가을바람막이','경량아우터']},
  코트:{primary:['코트','울코트'],expand:['트렌치코트','맥코트','봄코트','모직코트','울코트','캐시미어코트','겨울아우터']},
  자켓:{primary:['자켓','재킷'],expand:['봄자켓','가을자켓','간절기자켓','트러커자켓','트위드자켓','데님자켓','재킷','누빔자켓','경량자켓']},
  베스트:{primary:['베스트','조끼'],expand:['패딩조끼','후리스조끼','니트조끼','이너조끼','경량조끼','겨울조끼']},
  니트:{primary:['니트','스웨터'],expand:['봄니트','가을니트','여름니트','반팔니트','면니트','스웨터','울니트','꽈배기니트','레이어드니트']},
  가디건:{primary:['가디건','카디건'],expand:['봄가디건','가을가디건','여름가디건','얇은가디건','반팔가디건','니트가디건','카디건','집업가디건','울가디건']},
  맨투맨:{primary:['맨투맨','스웨트셔츠'],expand:['봄맨투맨','가을맨투맨','쭈리맨투맨','스웨트셔츠','기모맨투맨','맨투맨티셔츠','라운드맨투맨','반집업맨투맨']},
  후드티:{primary:['후드티','후드집업'],expand:['봄후드티','가을후드티','후드집업','후드티셔츠','기모후드','후드후리스','후디']},
  카라티:{primary:['카라티','폴로티'],expand:['반팔카라티','피케티','피케폴로티','폴로티','여름카라티','쿨카라티','냉감카라티']},
  티셔츠:{primary:['티셔츠','긴팔티'],expand:['반팔티셔츠','긴팔티셔츠','면반팔티','무지반팔티','쿨반팔티','냉감반팔티','이너티셔츠','라운드티','기본티']},
  셔츠:{primary:['셔츠','남방'],expand:['린넨셔츠','반팔셔츠','옥스포드셔츠','포플린셔츠','봄셔츠','가을셔츠','스트라이프셔츠','캐주얼남방','체크남방','면셔츠']},
  블라우스:{primary:['블라우스','셔츠'],expand:['여름블라우스','반팔블라우스','린넨블라우스','오피스블라우스','출근블라우스','셔츠블라우스','데일리블라우스']},
  원피스:{primary:['원피스'],expand:['봄원피스','여름원피스','가을원피스','린넨원피스','셔츠원피스','니트원피스','롱원피스','데일리원피스']},
  스커트:{primary:['스커트','치마'],expand:['봄스커트','여름스커트','린넨스커트','롱스커트','미디스커트','데님스커트','플리츠스커트','데일리치마']},
  벨트:{primary:['벨트','허리띠'],expand:['가죽허리띠','정장벨트','캐주얼벨트']},
  머플러:{primary:['머플러','목도리'],expand:['겨울목도리','패딩머플러','방한목도리']},
  내의:{primary:['발열내의','내의'],expand:['보온내의','겨울내복','히트텍','이너웨어']},
  우산:{primary:['우산','접이식우산'],expand:['자동우산','3단우산','경량우산','휴대용우산']},
  모자:{primary:['볼캡','모자'],expand:['야구모자','캡모자','비니','버킷햇']},
  장갑:{primary:['장갑','니트장갑'],expand:['터치장갑','겨울장갑','방한장갑']},
  양말:{primary:['양말','크루삭스'],expand:['면양말','골지양말','발목양말','3팩양말']},
  가방:{primary:['토트백','가방'],expand:['에코백','캔버스백','백팩','크로스백','숄더백']},
};

// 상세페이지 팩트 기반 보강 특징 토큰 (27~39자 자연 완성용, 실제 근거 있는 항목만 포함)
function buildFactualTitleFillers(product,kind,profile){
  const fillers=[];
  const push=word=>{
    const clean=String(word||'').trim();
    if(clean&&!fillers.includes(clean))fillers.push(clean);
  };

  // 1) 소재 근거
  if(profile.hasCashmere)push('캐시미어');
  if(profile.hasGooseDown)push('구스다운');
  else if(profile.hasDuckDown)push('덕다운');
  if(profile.hasCorduroy)push('코듀로이');
  if(profile.hasFleece)push('플리스');
  if(profile.hasLinen)push('린넨');
  if(profile.hasSeersucker)push('시어서커');
  if(profile.hasOxford)push('옥스포드');
  if(profile.hasCool)push('냉감');
  if(profile.hasPique)push('피케');
  if(profile.hasChino)push('치노');
  if(profile.hasBermuda)push(/버뮤다/.test(profile.fullText)?'버뮤다':'5부');
  if(profile.hasLeather)push('레더');
  if(profile.hasWool)push('울');
  if(profile.hasCotton&&/^(?:면|코튼)\s*100\s*%$/i.test(String(product?.material||'').trim()))push('면100%');
  else if(profile.hasCotton&&!['청바지'].includes(kind))push('면');

  // 2) 가공·조직·기능
  if(profile.hasGimo)push('기모');
  if(profile.hasLight)push('경량');
  if(profile.hasQuilting)push('퀼팅');
  if(profile.hasCable)push('케이블');
  if(profile.hasRibbed)push('골지');
  if(profile.hasThermal)push('발열');
  if(profile.hasSpan)push('스판');
  if(profile.hasBanding&&['바지','슬랙스','청바지','반바지'].includes(kind))push('밴딩');

  // 3) 핏·넥·여밈·패턴
  if(profile.hasWide)push('와이드');
  else if(profile.hasOverfit)push('오버핏');
  else if(profile.hasTapered)push('테이퍼드');
  else if(profile.hasStraight)push('스트레이트');
  else if(profile.hasSlim)push('슬림핏');

  if(profile.hasHalfZip)push('반집업');
  else if(profile.hasZip)push('집업');
  if(profile.hasVneck)push('브이넥');
  else if(profile.hasTurtleneck)push('터틀넥');
  else if(profile.hasMockNeck)push(['패딩','점퍼','자켓','베스트','바람막이','코트'].includes(kind)?'하이넥':'모크넥');
  else if(profile.hasCrewneck&&!['바지','슬랙스','청바지','반바지','셔츠','블라우스','벨트','머플러'].includes(kind))push('라운드');
  if(profile.hasStripe)push('스트라이프');
  if(profile.hasCheck)push('체크');
  if(profile.hasSleeveless)push('민소매');
  else if(profile.hasShortSleeve)push('반팔');
  else if(['티셔츠','셔츠','니트','가디건'].includes(kind))push('긴팔');

  // 4) 실제 확인된 계절·착용 용도만 포함 (무검증 '가을·기본·베이직·아우터·방한·이너' 고정 채우기 전면 제거!)
  if(profile.isWinter)push('겨울');
  else if(profile.isSummer||profile.hasShortSleeve||profile.hasLinen||profile.hasCool)push('여름');
  else if(/봄|트렌치|바람막이/.test(profile.fullText))push('봄');
  else if(/가을|플란넬/.test(profile.fullText))push('가을');
  if(/이너|레이어드/.test(profile.safeDetail))push('레이어드');
  if(/출근|정장|포멀|비즈니스/.test(profile.safeDetail)||kind==='슬랙스')push('출근룩');

  return fillers;
}

function cleanRawTokens(product,sex,style,kind,primaryKind='',factProfile=null){
  const rawBase=cleanLotteForbidden(product?.rawName||product?.name||'')
    .replace(/[()]/g,' ')
    .replace(/UV\s*차단|자외선\s*차단|흡한\s*속건|구김\s*(?:방지|없는)|논\s*아이론/gi,' ');
  const raw=rewriteLowEfficiencyTitleText(rawBase,{kind,primaryKind,factProfile});
  const synByKind={
    바지:['바지','팬츠','트라우저'],
    슬랙스:['슬랙스','바지','팬츠'],
    청바지:['청바지','데님팬츠','데님바지'],
    니트:['니트','스웨터','풀오버'],
    가디건:['가디건','카디건'],
    자켓:['자켓','재킷'],
    베스트:['베스트','조끼'],
    후드티:['후드티','후드','후디','후드집업'],
    맨투맨:['맨투맨','스웨트셔츠','스웻셔츠'],
    티셔츠:['티셔츠','긴팔티','반팔티'],
    셔츠:['셔츠','남방'],
    머플러:['머플러','목도리'],
    벨트:['벨트','허리띠'],
  };
  const skip=new Set([
    style,
    sex,
    sex==='남성'?'남자':sex==='여성'?'여자':'',
    kind,
    primaryKind,
    ...(synByKind[kind]||[]),
    ...DROP_ZERO_EFFICIENCY_TOKENS,
  ].filter(Boolean).map(normalizeToken));
  const out=[];
  for(const word of raw.split(/\s+/).filter(Boolean)){
    const nw=normalizeToken(word);
    if(!nw||skip.has(nw)||nw===normalizeToken(style))continue;
    if(!out.some(t=>normalizeToken(t)===nw))out.push(word);
  }
  return out;
}

const SMARTSTORE_TITLE_SYNONYM_GROUPS=[
  ['크루넥','라운드','라운드넥'],
  ['하프집업','반집업','하프집'],
  ['목넥','모크넥','하이넥','반목'],
  ['터틀넥','목폴라'],
  ['히든밴딩','밴딩'],
  ['쿨링','냉감'],
  ['솔리드','무지'],
  ['와이드','세미와이드'],
  ['가죽','소가죽','레더'],
  ['덕다운','오리털'],
  ['구스다운','거위털'],
  ['코듀로이','골덴'],
  ['플리스','후리스'],
  ['퀼팅','누빔'],
  ['자켓','재킷'],
  ['가디건','카디건'],
];

function assembleSmartstoreTitle({
  sexWord,
  primaryKind,
  extraComboWord='',
  priorityModifiers=[],
  rawTokens=[],
  fillers=[],
  minLenBackfill=[],
  style,
  allowSynonyms=false,
}){
  const tokens=['지오다노'];
  if(sexWord)tokens.push(sexWord);

  const hasAlready=(candidate)=>{
    const nc=normalizeToken(candidate);
    if(!nc)return true;
    // 사용자 불변 규칙: 상품명에 금지 형용사·금지 일반어(코튼·데일리·간절기·커플·캐주얼·오피스룩) 영구 금지
    if(FORBIDDEN_TITLE_ADJECTIVES_RE.test(nc))return true;
    // 사용자 불변 규칙: 한 상품명에 계절 단어 2개 동시 금지 (예: 가을 겨울, 봄 가을, 겨울 초겨울)
    if(SEASON_TOKEN_IN_TITLE_RE.test(nc)&&tokens.some(t=>SEASON_TOKEN_IN_TITLE_RE.test(normalizeToken(t))))return true;
    const joined=normalizeToken(tokens.join(''));
    if(joined.includes(nc))return true;
    // 단독 '면'과 '면100%' 중복 방지 (예: '면 반바지 면100%' 차단)
    if((nc==='면100%'&&tokens.some(t=>normalizeToken(t)==='면'))||(nc==='면'&&tokens.some(t=>normalizeToken(t)==='면100%')))return true;
    for(const grp of SMARTSTORE_TITLE_SYNONYM_GROUPS){
      const hitSelf=grp.some(v=>nc===v||nc.includes(v));
      if(hitSelf&&grp.some(v=>joined.includes(v)))return true;
    }
    const ncBag=canonicalBag(nc);
    // 동일 단어 반복 및 어순 역순 중복(예: 패딩점퍼 <-> 점퍼패딩, 패딩조끼 <-> 조끼패딩) 차단
    for(const t of tokens){
      const nt=normalizeToken(t);
      if(nt===nc)return true;
      if(nc.length>=4&&nt.length===nc.length&&canonicalBag(nt)===ncBag)return true;
      if(!allowSynonyms&&nt.length>=2&&nc.length>=2&&(nt.includes(nc)||nc.includes(nt)))return true;
    }
    return false;
  };

  // 앞단 핵심어 배치 (모바일 첫 25자 노출 구간):
  // 1) 원본 본질 핵심어(타 품목 보조어 제외)를 먼저 두고,
  // 2) 실측 고효율 본질 인기 수식어(최대 1개, 계절어 제외)를 바로 옆 핵심 자리에 배치
  //    (예: 경량 + 패딩 + 베스트 / 와이드 + 출근룩 + 슬랙스)
  const headWords=[];
  const primaryNorm=normalizeToken(primaryKind);
  const canPlaceInHead=(w)=>{
    const nw=normalizeToken(w);
    if(!nw||hasAlready(w))return false;
    if(SECONDARY_KIND_WORDS.has(w)||SECONDARY_KIND_WORDS.has(nw))return false;
    if(headWords.some(h=>{
      const nh=normalizeToken(h);
      return nh===nw||nh.includes(nw)||nw.includes(nh)||(nw.length>=4&&nh.length===nw.length&&canonicalBag(nh)===canonicalBag(nw));
    }))return false;
    if(primaryNorm&&(primaryNorm===nw||primaryNorm.includes(nw)||nw.includes(primaryNorm)))return false;
    return true;
  };

  const extraNorm=normalizeToken(extraComboWord);
  const extraBag=extraNorm?canonicalBag(extraNorm):'';
  const pickedPriority=[];
  for(const mod of priorityModifiers){
    if(pickedPriority.length>=1)break;
    const nm=normalizeToken(mod);
    if(extraNorm&&(extraNorm.includes(nm)||nm.includes(extraNorm)||(nm.length>=4&&extraNorm.length===nm.length&&extraBag===canonicalBag(nm))))continue;
    if(canPlaceInHead(mod))pickedPriority.push(mod);
  }

  // 원본에 '경량'+'패딩' 핵심 페어가 이미 둘 다 있으면 그대로 앞단에 보존('경량 패딩 조끼'),
  // 그 외에는 원본 핵심어 1개 + 실측 인기 수식어 1개를 앞단에 결합
  const cleanRawHeads=rawTokens.filter(w=>canPlaceInHead(w));
  const hasLightPaddingPair=cleanRawHeads.includes('경량')&&cleanRawHeads.includes('패딩');
  if(hasLightPaddingPair){
    headWords.push('경량','패딩');
  }else{
    const maxRawHead=pickedPriority.length?1:2;
    for(const w of cleanRawHeads){
      if(headWords.length>=maxRawHead)break;
      if(canPlaceInHead(w))headWords.push(w);
    }
    for(const mod of pickedPriority){
      if(canPlaceInHead(mod))headWords.push(mod);
    }
    const pi=headWords.indexOf('패딩');
    const li=headWords.indexOf('경량');
    if(pi>=0&&li>pi){
      headWords[pi]='경량';
      headWords[li]='패딩';
    }
  }
  for(const w of headWords)tokens.push(w);
  if(primaryKind&&!hasAlready(primaryKind))tokens.push(primaryKind);

  // A안 2안(실전 확장 조합안): 소분류 일치 검증 통과한 세부 조합어 1개 추가
  if(extraComboWord&&!hasAlready(extraComboWord)){
    const candidateLen=[...([...tokens,extraComboWord,style].filter(Boolean).join(' '))].length;
    if(candidateLen<=SMARTSTORE_TITLE_MAX){
      tokens.push(extraComboWord);
    }
  }

  // 나머지 원본 토큰 보강
  for(const w of rawTokens){
    if(hasAlready(w))continue;
    const preview=[...([...tokens,w,style].filter(Boolean).join(' '))].length;
    if(preview<=SMARTSTORE_TITLE_MAX)tokens.push(w);
  }

  // 1차 보강: 카테고리 100% 일치 실측 검증 단어 + 실제 스펙으로만 31~39자 자연 완성
  for(const f of fillers){
    const currentLen=[...([...tokens,style].filter(Boolean).join(' '))].length;
    if(currentLen>=31)break;
    if(hasAlready(f))continue;
    const nextLen=[...([...tokens,f,style].filter(Boolean).join(' '))].length;
    if(nextLen<=SMARTSTORE_TITLE_MAX)tokens.push(f);
  }

  // 2차 최소 길이(27자) 안전망: 1차 보강 후에도 27자 미만인 짧은 상품(벨트·머플러·코트 등)만
  // 해당 카테고리에서 실제 검색되는 검증 조합어로 보충 (무검증 '가을·기본·베이직' 사용 안 함)
  for(const bf of minLenBackfill){
    const currentLen=[...([...tokens,style].filter(Boolean).join(' '))].length;
    if(currentLen>=SMARTSTORE_TITLE_MIN)break;
    if(hasAlready(bf))continue;
    const nextLen=[...([...tokens,bf,style].filter(Boolean).join(' '))].length;
    if(nextLen<=SMARTSTORE_TITLE_MAX)tokens.push(bf);
  }

  // 39자 초과 시 뒤쪽 보조 토큰 정리
  while([...([...tokens,style].filter(Boolean).join(' '))].length>SMARTSTORE_TITLE_MAX&&tokens.length>3){
    tokens.pop();
  }

  return [...tokens,style].filter(Boolean).join(' ').trim();
}

export async function optimizeSmartstoreTitleSeo(product,{
  naverCredentials,
  searchAdCredentials,
  searchAdClient=defaultSearchAdClient,
  shoppingClient=defaultShoppingClient,
  storeConversionMap=null,
}={}){
  const sex=resolveEffectiveGender(product);
  const baseProduct={...product,gender:sex||product?.gender};
  const style=String(baseProduct?.style||'').trim();
  const kind=detectKind(baseProduct);
  if(!kind){
    throw Error('상품 종류를 확인할 수 없습니다. 공식 상품명을 확인해 주세요.');
  }
  const factProfile=extractProductFactProfile(baseProduct,kind);
  const categoryInfo=resolveShoppingCategory(baseProduct,kind);

  const sexPair=sex==='남성'?['남자','남성']:sex==='여성'?['여자','여성']:[];
  const baseKindConf=KIND_PRIMARY_VARIANTS[kind]||{primary:[kind],expand:[]};
  const kindConf=kind==='티셔츠'
    ?(factProfile.hasSleeveless
      ?{primary:['나시','민소매'],expand:['슬리브리스','나시티','골지나시','여름나시','이너나시']}
      :(factProfile.hasShortSleeve
        ?{primary:['반팔티','티셔츠'],expand:['반팔티셔츠','면반팔티','무지반팔티','기본반팔티','쿨반팔티','냉감반팔티']}
        :{primary:['티셔츠','긴팔티'],expand:['긴팔티셔츠','봄긴팔티','가을긴팔티','이너티셔츠','라운드티','기본티']}))
    :(kind==='후드티'&&factProfile.hasZip
      ?{primary:['후드집업','후드티'],expand:['집업후드','봄후드티','가을후드티','기모후드','후드티셔츠','후디']}
      :baseKindConf);

  // 1) 소분류 승자 판별 후보 구성 (예: 남자청바지 vs 남성청바지, 남자데님팬츠 vs 남성데님팬츠)
  const probeSet=new Set();
  for(const s of (sexPair.length?sexPair:[''])){
    for(const pk of kindConf.primary){
      probeSet.add(s+pk);
    }
  }
  const factualExpand=kindConf.expand.filter(kw=>isSearchAdRelatedStrict(kw,baseProduct,kind,factProfile.hasDown,factProfile));
  for(const ex of factualExpand.slice(0,4))probeSet.add(ex);

  // 2) 검색광고 API: 초대형 메인어 2개 + 상품 고유 특징 세부 조합어 2개로 저경쟁 1등 선점어까지 발굴
  let usedSearchAdApi=false;
  const searchAdMap=new Map();
  const adRelatedFiltered=[];
  if(hasSearchAdCredentials(searchAdCredentials)){
    try{
      const mainHints=[...probeSet].slice(0,2);
      const nicheHints=[];
      const pk0=kindConf.primary[0]||kind;
      const nicheSeeds=[
        ...factualExpand,
        factProfile.hasLight?`경량${pk0}`:'',
        factProfile.hasQuilting?`퀼팅${pk0}`:'',
        factProfile.hasGimo?`기모${pk0}`:'',
        factProfile.hasWide?`와이드${pk0}`:'',
        factProfile.hasCorduroy?`코듀로이${pk0}`:'',
        factProfile.hasFleece?`플리스${pk0}`:'',
        factProfile.hasLinen?`린넨${pk0}`:'',
        factProfile.hasCrewneck&&!['바지','슬랙스','청바지','반바지','셔츠','블라우스','벨트','머플러'].includes(kind)?`라운드${pk0}`:'',
      ].filter(Boolean);
      for(const seed of nicheSeeds){
        if(nicheHints.length>=2)break;
        if(!mainHints.includes(seed)&&!nicheHints.includes(seed)&&isSearchAdRelatedStrict(seed,baseProduct,kind,factProfile.hasDown,factProfile)){
          nicheHints.push(seed);
        }
      }
      const hints=[...new Set([...mainHints,...nicheHints,...probeSet])].slice(0,4);
      const related=await searchAdClient.queryRelated(hints,searchAdCredentials);
      if(related.length){
        usedSearchAdApi=true;
        for(const r of related){
          const nk=normalizeShoppingKeyword(r.keyword);
          if(nk)searchAdMap.set(nk,r);
        }
        const strict=related
          .filter(r=>r.total>=30&&isSearchAdRelatedStrict(r.keyword,baseProduct,kind,factProfile.hasDown,factProfile))
          .sort((a,b)=>b.total-a.total);
        for(const r of strict)adRelatedFiltered.push(r);
        // 대형 메인 상위 4개 + 저경쟁·저광고밀도 알짜 선점어 상위 4개를 함께 소분류 100% 검증 대상에 투입
        for(const r of strict.slice(0,4))probeSet.add(r.keyword);
        const lowCompPool=strict
          .filter(r=>r.total>=500&&r.total<=18000&&(r.compIdx==='낮음'||r.compIdx==='중간'||(Number.isFinite(r.plAvgDepth)&&r.plAvgDepth<=7)))
          .sort((a,b)=>scoreKeywordOpportunity(b,null).opportunityScore-scoreKeywordOpportunity(a,null).opportunityScore||b.total-a.total);
        for(const r of lowCompPool.slice(0,4))probeSet.add(r.keyword);
      }
    }catch{}
  }

  // 3) 쇼핑 인사이트 소분류 API: 실제 소분류 클릭력 + 최근 2주 상승률
  let usedShoppingApi=false;
  let shopAuditMap=new Map();
  const probeList=[...probeSet].slice(0,12);
  const anchor=sexPair[0]?sexPair[0]+kindConf.primary[0]:kindConf.primary[0];
  if(shoppingClient&&probeList.length){
    try{
      const audit=await shoppingClient.auditKeywords(probeList,baseProduct,kind,naverCredentials,{
        anchorKeyword:anchor,
        maxLiveQueries:12,
      });
      usedShoppingApi=audit.usedLiveApi;
      shopAuditMap=audit.map;
    }catch{}
  }

  // 4) 소분류 클릭 승자 표기 판정 (남자 vs 남성 / 여자 vs 여성, 대표 품목명 + 우리 매장 판매·유입 가중치)
  const storeMatchedList=[];
  if(storeConversionMap&&storeConversionMap.size){
    for(const entry of storeConversionMap.values()){
      const kw=normalizeShoppingKeyword(entry?.keyword||'');
      if(!kw||!isSearchAdRelatedStrict(kw,baseProduct,kind,factProfile.hasDown,factProfile))continue;
      const st=computeStoreKeywordBoost(entry);
      if(st.boost>0){
        storeMatchedList.push({keyword:kw,st});
        probeSet.add(kw);
      }
    }
    storeMatchedList.sort((a,b)=>b.st.boost-a.st.boost||b.st.orders-a.st.orders);
  }
  const scoreOf=(kw)=>{
    const nk=normalizeShoppingKeyword(kw);
    const sh=shopAuditMap.get(nk);
    const ad=searchAdMap.get(nk);
    const stEntry=storeConversionMap?.get(normalizeStoreKeyword(kw))||null;
    const stBoost=stEntry?computeStoreKeywordBoost(stEntry).boost*15:0;
    if(sh?.status==='excluded')return -1000+stBoost;
    // 소분류 클릭비율(포화 로그) + 월간 검색량(로그) 균형 반영 + 우리 매장 판매검증 가중치
    const shopScore=sh?Math.log1p(Math.max(0,sh.relativeScore||0))*120:0;
    const adScore=ad&&ad.total>0?Math.log10(ad.total+10)*65:0;
    return shopScore+stBoost+adScore;
  };

  let bestSexWord=sex||'';
  if(sexPair.length===2){
    const s0=Math.max(...kindConf.primary.map(pk=>scoreOf(sexPair[0]+pk)));
    const s1=Math.max(...kindConf.primary.map(pk=>scoreOf(sexPair[1]+pk)));
    bestSexWord=s1>s0?sexPair[1]:sexPair[0];
  }

  const bestPrimaryKind=[...kindConf.primary].sort((a,b)=>{
    const sa=scoreOf((bestSexWord||'')+a);
    const sb=scoreOf((bestSexWord||'')+b);
    return sb-sa;
  })[0]||kind;

  // 5) 3단 균형 포트폴리오로 소분류 검증된 확장어/상승어/저경쟁 선점어 선별 (+ 매장 판매 검증 최우선)
  const allCandidates=[
    ...storeMatchedList.map(x=>x.keyword),
    ...adRelatedFiltered.map(r=>r.keyword),
    ...factualExpand,
    ...probeList,
  ];
  const portfolio=buildKeywordPortfolio({
    candidates:allCandidates,
    searchAdMap,
    shopAuditMap,
    storeConversionMap,
  });

  const rawTokensBase=cleanRawTokens(baseProduct,sex,style,kind,bestPrimaryKind,factProfile);
  const rankedRaw=rankTitleTokensByMarketData(rawTokensBase,adRelatedFiltered,shopAuditMap);
  const rawTokens=rankedRaw.ordered;
  const rawHeadNorms=rawTokens
    .filter(w=>!SECONDARY_KIND_WORDS.has(w)&&!SECONDARY_KIND_WORDS.has(normalizeToken(w)))
    .slice(0,2)
    .map(normalizeToken);

  // 2안(실전 확장) · 3안(메인 + 서브 1등 선점)용 소분류 일치 보조 조합어 선택
  // (중간 성별 중복·~코디 블로그어·동일 단어·어순 역순·복합 품목 조각 중복 차단)
  const primaryParts=(()=>{
    const p=normalizeToken(bestPrimaryKind);
    const known=['패딩','점퍼','자켓','재킷','코트','조끼','베스트','후드','집업','니트','스웨터','가디건','카디건','바지','팬츠','슬랙스','청바지','반바지','셔츠','남방','티셔츠','맨투맨','원피스','스커트','치마'];
    return known.filter(k=>k.length>=2&&p.includes(k));
  })();
  const pickExtraComboInfo=(pool,excludeWords=[],{allowHeadOverlap=true,minMonthlySearch=0}={})=>{
    const pNorm=normalizeToken(bestPrimaryKind);
    const pBag=canonicalBag(pNorm);
    const exNorms=excludeWords.map(normalizeToken).filter(Boolean);
    const cleanMatches=[];
    const fallbackMatches=[];
    for(const rawKw of pool){
      const stripped=rawKw.replace(/^(?:남성용|여성용|남성|여성|남자|여자)/,'');
      const ns=normalizeToken(stripped);
      if(!ns||ns.length<2||ns.length>7)continue;
      if(FORBIDDEN_TITLE_ADJECTIVES_RE.test(ns))continue;
      // 중간 성별어('겨울여성팬츠' 등) 및 블로그성 '~코디' 표현 상품명 서브어 차단
      if(/남성|여성|남자|여자|남녀/.test(ns))continue;
      if(/코디$/.test(ns))continue;
      if(ns===pNorm||ns.includes(pNorm)||pNorm.includes(ns))continue;
      // 복합 대표품목(예: '패딩점퍼')의 구성 품목('패딩','점퍼')이 서브어에 중복되는 경우 차단
      if(primaryParts.length>=2&&primaryParts.some(part=>ns.includes(part)))continue;
      if(ns.length>=4&&pNorm.length===ns.length&&canonicalBag(ns)===pBag)continue;
      if(exNorms.some(ex=>ex===ns||(ns.length>=4&&ex.length===ns.length&&canonicalBag(ex)===canonicalBag(ns))))continue;
      const nk=normalizeShoppingKeyword(rawKw);
      const sh=shopAuditMap.get(nk);
      if(sh?.status==='excluded')continue;
      const ad=searchAdMap.get(nk)||null;
      // 3안 1등선점 최소 월간 검색량 기준 (사용자 설정: 월 500건 이상)
      if(minMonthlySearch>0&&usedSearchAdApi&&(!ad||(ad.total||0)<minMonthlySearch))continue;
      const info={word:stripped,rawKeyword:rawKw,ad,shop:sh||null};
      // 3안(allowHeadOverlap=false)에서는 원본 핵심어·대표품목 구성어(긴팔/가죽 등)·동의어 그룹(목폴라/터틀넥 등)과 겹치는 조합어 차단
      const baseOverlapTokens=[...rawHeadNorms,...rawTokens.map(normalizeToken),pNorm].filter(t=>t.length>=2);
      const overlapsRawHead=baseOverlapTokens.some(rn=>ns.includes(rn)||rn.includes(ns))
        ||SMARTSTORE_TITLE_SYNONYM_GROUPS.some(grp=>grp.some(v=>ns.includes(normalizeToken(v)))&&baseOverlapTokens.some(rn=>grp.some(v=>rn.includes(normalizeToken(v)))));
      if(!overlapsRawHead)cleanMatches.push(info);
      else if(allowHeadOverlap)fallbackMatches.push(info);
    }
    return cleanMatches[0]||fallbackMatches[0]||null;
  };

  // 서브 1등 선점어 후보 풀: 월 500건 이상 + 소분류 미탈락 저경쟁/저광고밀도/급상승 알짜 세부어
  const MIN_SUB_NICHE_SEARCH=500;
  const extraNicheCandidates=adRelatedFiltered
    .filter(r=>{
      const sh=shopAuditMap.get(normalizeShoppingKeyword(r.keyword));
      if(sh?.status==='excluded')return false;
      const lowComp=r.compIdx==='낮음'||r.compIdx==='중간'||(Number.isFinite(r.plAvgDepth)&&r.plAvgDepth<=8);
      return lowComp&&r.total>=MIN_SUB_NICHE_SEARCH&&r.total<=20000;
    })
    .sort((a,b)=>scoreKeywordOpportunity(b,shopAuditMap.get(normalizeShoppingKeyword(b.keyword))).opportunityScore-scoreKeywordOpportunity(a,shopAuditMap.get(normalizeShoppingKeyword(a.keyword))).opportunityScore||b.total-a.total)
    .map(r=>r.keyword);

  const expandInfo=pickExtraComboInfo([...portfolio.main,...factualExpand],[],{allowHeadOverlap:true});
  const expandWord=expandInfo?.word||'';
  const nicheOrRisingInfo=pickExtraComboInfo(
    [...portfolio.rising,...portfolio.niche,...extraNicheCandidates],
    expandWord?[expandWord]:[],
    {allowHeadOverlap:false,minMonthlySearch:MIN_SUB_NICHE_SEARCH}
  );
  const nicheOrRisingWord=nicheOrRisingInfo?.word||'';

  const verifiedMarketMods=extractVerifiedMarketModifiers(baseProduct,factProfile,adRelatedFiltered,shopAuditMap,kind);
  const categoryVerifiedTokens=extractCategoryVerifiedTitleTokens(baseProduct,factProfile,adRelatedFiltered,shopAuditMap,kind);
  const genericStyleMods=new Set(['데일리','캐주얼','베이직','기본']);
  const rawTokenNorms=new Set(rawTokens.map(normalizeToken));
  const priorityModifiers=verifiedMarketMods
    .filter(m=>{
      const nm=normalizeToken(m.modifier);
      if(!nm||genericStyleMods.has(m.modifier)||genericStyleMods.has(nm))return false;
      if(SEASON_ONLY_MODIFIERS.has(m.modifier)||SEASON_ONLY_MODIFIERS.has(nm))return false;
      if(rawTokenNorms.has(nm))return false;
      return m.opportunityScore>=55||(m.total>=3000&&m.opportunityScore>=42);
    })
    .map(m=>m.modifier)
    .slice(0,1);
  const baseFillers=buildFactualTitleFillers(baseProduct,kind,factProfile);
  // 100% 카테고리·검색 실측 우선 보강: [카테고리 실측 검증 단어 랭킹] -> [실측 고효율 수식어] -> [실제 확인된 상품 스펙]
  const fillers=[...new Set([
    ...categoryVerifiedTokens.map(t=>t.token),
    ...verifiedMarketMods.map(m=>m.modifier),
    ...baseFillers,
  ])];
  // 27자 미만 짧은 상품 전용 카테고리 실측 백필 (무검증 '가을·기본·베이직' 대신 실제 카테고리 검색 조합어만 사용)
  const kindBackfill={
    코트:['아우터','정장'],
    자켓:['아우터','포멀'],
    패딩:['아우터','방한'],
    점퍼:['아우터','방한'],
    벨트:['비즈니스','정장'],
    머플러:['방한','겨울'],
    내의:['보온','이너웨어'],
    우산:['접이식','자동','휴대용'],
    모자:['캡모자','면'],
    장갑:['방한','겨울'],
    양말:['크루삭스','면'],
    가방:['에코백','수납'],
    바지:['하의'],
  };
  const categorySearchBackfill=[...new Set([
    ...adRelatedFiltered
      .filter(r=>shopAuditMap.get(normalizeShoppingKeyword(r.keyword))?.status!=='excluded')
      .map(r=>r.keyword.replace(/^(?:남성용|여성용|남성|여성|남자|여자)/,''))
      .filter(w=>w.length>=2&&w.length<=7&&!FORBIDDEN_TITLE_ADJECTIVES_RE.test(w)&&!/남성|여성|남자|여자|코디$/.test(w)),
    ...factualExpand.filter(w=>w.length>=2&&w.length<=7&&!FORBIDDEN_TITLE_ADJECTIVES_RE.test(w)),
    ...(kindBackfill[kind]||[]),
  ])];

  // 1안: 정석 · 소분류 클릭 최대안 (동의어 중복 0개)
  const title1=assembleSmartstoreTitle({
    sexWord:bestSexWord,
    primaryKind:bestPrimaryKind,
    priorityModifiers,
    rawTokens,
    fillers,
    minLenBackfill:categorySearchBackfill,
    style,
    allowSynonyms:false,
  });

  // 2안: 실전 확장 조합안 (A안 허용 · 소분류 일치 세부 조합어 1개 추가)
  const title2=expandWord?assembleSmartstoreTitle({
    sexWord:bestSexWord,
    primaryKind:bestPrimaryKind,
    extraComboWord:expandWord,
    priorityModifiers,
    rawTokens,
    fillers,
    minLenBackfill:categorySearchBackfill,
    style,
    allowSynonyms:true,
  }):'';

  // 3안: 상승·저경쟁 선점안 (최근 2주 상승 또는 저경쟁 검증어 전진 배치)
  const title3=nicheOrRisingWord?assembleSmartstoreTitle({
    sexWord:bestSexWord,
    primaryKind:bestPrimaryKind,
    extraComboWord:nicheOrRisingWord,
    priorityModifiers,
    rawTokens,
    fillers,
    minLenBackfill:categorySearchBackfill,
    style,
    allowSynonyms:true,
  }):'';

  const proposals=[];
  const seenTitles=new Set();
  const addProposal=(id,label,badge,title,reason)=>{
    const clean=String(title||'').trim();
    if(!clean||seenTitles.has(clean))return;
    seenTitles.add(clean);
    proposals.push({id,label,badge,title:clean,length:[...clean].length,reason});
  };

  addProposal(
    'standard',
    '1안 · 정석 (소분류 클릭 최대)',
    '정석',
    title1,
    `${categoryInfo.label} 소분류 클릭 승자(${bestSexWord}${bestPrimaryKind}) · 동의어 0중복`
  );
  if(title2&&title2!==title1){
    addProposal(
      'expanded',
      '2안 · 실전 확장 조합 (A안)',
      '실전확장',
      title2,
      `${categoryInfo.label} 소분류 일치 세부어(${expandWord}) 조합으로 검색 유입 확장`
    );
  }
  if(title3&&!seenTitles.has(title3)){
    const metaParts=[];
    if(nicheOrRisingInfo?.ad?.total)metaParts.push(`월 ${nicheOrRisingInfo.ad.total.toLocaleString()}건`);
    if(nicheOrRisingInfo?.ad?.compIdx)metaParts.push(`경쟁 ${nicheOrRisingInfo.ad.compIdx}`);
    if(Number.isFinite(nicheOrRisingInfo?.ad?.plAvgDepth))metaParts.push(`광고밀도 ${nicheOrRisingInfo.ad.plAvgDepth}/15`);
    const metaSuffix=metaParts.length?` · ${metaParts.join(' · ')}`:'';
    addProposal(
      'momentum',
      '3안 · 메인 + 서브 1등 선점안',
      '1등선점',
      title3,
      `메인 대형어 + 소분류 일치 저경쟁/상승 서브어(${nicheOrRisingWord}${metaSuffix}) 결합`
    );
  }

  // 기존 UI 호환용 후보 랭킹 리스트 + 실측 경쟁밀도(plAvgDepth)·CTR·기회지수·매장 판매검증
  const candidates=[...new Set([...storeMatchedList.slice(0,6).map(x=>x.keyword),...probeList])]
    .map(kw=>{
      const nk=normalizeShoppingKeyword(kw);
      const sh=shopAuditMap.get(nk);
      const ad=searchAdMap.get(nk);
      const opp=ad?scoreKeywordOpportunity(ad,sh):null;
      const stEntry=storeConversionMap?.get(normalizeStoreKeyword(kw))||null;
      const st=computeStoreKeywordBoost(stEntry);
      const oppScore=Math.min(100,(opp?.opportunityScore||0)+st.boost);
      return {
        keyword:kw,
        score:sh?sh.relativeScore:(ad?Math.min(1,ad.total/20000):0),
        monthlySearch:ad?.total||0,
        compIdx:ad?.compIdx||'',
        plAvgDepth:opp?.plAvgDepth??null,
        aveCtr:opp?.aveCtr||0,
        opportunityScore:oppScore,
        tier:st.tier==='converted'?'golden':(opp?.tier||'main'),
        tierLabel:st.tier==='converted'?st.label:(opp?.tierLabel||'메인 유입'),
        storeOrders:st.orders,
        storeClicks:st.clicks,
        storeLabel:st.label,
        shopStatus:sh?.status||'unverified',
        momentum:sh?.momentum||1,
        isRising:!!sh?.isRising,
      };
    })
    .filter(c=>c.shopStatus!=='excluded'||c.storeOrders>0)
    .sort((a,b)=>(b.storeOrders||0)-(a.storeOrders||0)||b.score-a.score||b.opportunityScore-a.opportunityScore||b.monthlySearch-a.monthlySearch)
    .slice(0,12);

  const period=insightPeriod();
  let originalTitle='';
  try{originalTitle=smartstoreTitle({...baseProduct,smartstoreName:'',smartstoreNameUserEdited:false});}
  catch{originalTitle=baseProduct.name||baseProduct.rawName||'';}

  const sourceParts=[];
  if(storeMatchedList.length)sourceParts.push(`매장 판매·유입 학습(${storeMatchedList.length}건)`);
  if(usedShoppingApi||shopAuditMap.size)sourceParts.push(`소분류 쇼핑인사이트(${categoryInfo.label})`);
  if(usedSearchAdApi)sourceParts.push('검색광고 월간검색량');
  if(!sourceParts.length)sourceParts.push('상세페이지 팩트 규칙');

  return {
    title:proposals[0].title,
    length:proposals[0].length,
    originalTitle,
    proposals,
    categoryInfo,
    period,
    source:sourceParts.join(' + '),
    hasData:usedShoppingApi||usedSearchAdApi||shopAuditMap.size>0,
    researchUsed:true,
    expanded:true,
    usedShoppingApi,
    usedSearchAdApi,
    candidates,
    note:'네이버 쇼핑 소분류 실제 클릭·검색광고 월간검색량·상세페이지 팩트 기반으로 27~39자 추천안을 생성했습니다.',
  };
}

// 스마트스토어 황금 태그 10개 자동 선별 (3,099개 네이버 공식 사전 ID 보존 + 소분류 일치 + 메인4/상승3/선점3)
export async function optimizeSmartstoreTagsSeo(product,{
  title='',
  naverCredentials,
  searchAdCredentials,
  searchAdClient=defaultSearchAdClient,
  shoppingClient=defaultShoppingClient,
  storeConversionMap=null,
  tagIndex=loadTagResearch(),
  excludeNames=[],
  allowSearchAdSupplement=false,
}={}){
  const sex=resolveEffectiveGender(product);
  const baseProduct={...product,gender:sex||product?.gender};
  const kind=detectKind(baseProduct);
  const factProfile=extractProductFactProfile(baseProduct,kind);
  const categoryInfo=resolveShoppingCategory(baseProduct,kind);

  // 1) 3,099개 네이버 공식 사전에서 1차 매칭 태그 확보
  const matched=tagIndex?matchResearchTags(baseProduct,tagIndex,{limit:80}):[];
  const poolMap=new Map();
  for(const t of matched){
    if(t?.id&&t?.name)poolMap.set(t.id,{id:t.id,name:t.name,baseScore:t.score||10});
  }

  // 후보가 적으면 공식 사전 전체(include & !conflict)에서 팩트 화이트리스트 통과 태그 안전 보강
  if(tagIndex&&poolMap.size<35&&kind){
    const kindAnchor=SEARCHAD_KIND_ANCHORS[kind]||null;
    const scanTags=getPrecomputedTags(tagIndex);
    for(let i=0;i<scanTags.length;i++){
      const t=scanTags[i];
      if(t.decision!=='include'||t.conflict||poolMap.has(t.id))continue;
      if(!t.numId&&!/^\d+$/.test(t.id))continue;
      // 품목 앵커 선필터로 무관 품목 98%를 O(1)에 즉시 스킵 (무거운 팩트 검증 50배 절감)
      if(t.kind!==kind&&kindAnchor&&!kindAnchor.test(t.name))continue;
      if(isKeywordConsistentWithFacts(t.name,baseProduct,kind,factProfile.hasDown,factProfile)){
        const rel=t.kind===kind||isSearchAdRelatedStrict(t.name,baseProduct,kind,factProfile.hasDown,factProfile);
        if(rel)poolMap.set(t.id,{id:t.id,name:t.name,baseScore:5});
      }
      if(poolMap.size>=70)break;
    }
  }

  // 2) 상세페이지 팩트 화이트리스트로 거짓 속성 태그 차단 (공식 사전 태그 ID 유지)
  const cleanPool=[];
  for(const tag of poolMap.values()){
    if(!kind||isKeywordConsistentWithFacts(tag.name,baseProduct,kind,factProfile.hasDown,factProfile)){
      cleanPool.push(tag);
    }
  }
  const activePool=cleanPool.length>=5?cleanPool:[...poolMap.values()];

  // 3) 검색광고 API 월간 검색량·경쟁도 매칭
  const searchAdMap=new Map();
  let usedSearchAdApi=false;
  if(hasSearchAdCredentials(searchAdCredentials)&&activePool.length){
    try{
      const sexAlias=sex==='남성'?'남자':sex==='여성'?'여자':'';
      const hints=[sexAlias+kind,sex+kind,activePool[0]?.name].filter(Boolean).slice(0,3);
      const related=await searchAdClient.queryRelated(hints,searchAdCredentials);
      if(related.length){
        usedSearchAdApi=true;
        for(const r of related){
          const nk=normalizeShoppingKeyword(r.keyword);
          if(nk)searchAdMap.set(nk,r);
        }
      }
    }catch{}
  }

  // 4) 소분류 쇼핑 인사이트 검증 (상위 20개 후보 검증)
  let usedShoppingApi=false;
  let shopAuditMap=new Map();
  const auditNames=activePool.slice(0,20).map(t=>t.name);
  if(shoppingClient&&kind&&auditNames.length){
    try{
      const sexAlias=sex==='남성'?'남자':sex==='여성'?'여자':'';
      const anchor=sexAlias?sexAlias+kind:auditNames[0];
      const audit=await shoppingClient.auditKeywords(auditNames,baseProduct,kind,naverCredentials,{
        anchorKeyword:anchor,
        maxLiveQueries:16,
      });
      usedShoppingApi=audit.usedLiveApi;
      shopAuditMap=audit.map;
    }catch{}
  }

  // 5) 상품명 비중복 + 제외 목록(기존 태그 등) 회피 우선 + 메인4 / 상승3 / 선점3 균형 10개 선별
  const titleNorm=normalizeToken(title||baseProduct.smartstoreName||baseProduct.name||'');
  const titlePieces=new Set((title||baseProduct.smartstoreName||baseProduct.name||'').split(/\s+/).map(normalizeToken).filter(Boolean));
  const excludeSet=new Set((Array.isArray(excludeNames)?excludeNames:[]).map(normalizeShoppingKeyword).filter(Boolean));
  const isInTitle=name=>{
    const n=normalizeToken(name);
    return titlePieces.has(n)||titleNorm.includes(n);
  };
  const isExcludedName=name=>excludeSet.has(normalizeShoppingKeyword(name));

  // excluded 탈락 + 비중복 우선 정렬
  const eligible=activePool.filter(t=>shopAuditMap.get(normalizeShoppingKeyword(t.name))?.status!=='excluded');
  const byName=new Map(eligible.map(t=>[normalizeShoppingKeyword(t.name),t]));

  const freshNames=eligible.filter(t=>!isInTitle(t.name)&&!isExcludedName(t.name)).map(t=>t.name);
  const nonDupNames=eligible.filter(t=>!isInTitle(t.name)&&isExcludedName(t.name)).map(t=>t.name);
  const dupNames=eligible.filter(t=>isInTitle(t.name)).map(t=>t.name);

  const portfolio=buildKeywordPortfolio({
    candidates:[...freshNames,...nonDupNames,...dupNames],
    searchAdMap,
    shopAuditMap,
    storeConversionMap,
  });

  // 10개 균형 슬롯: 메인 4 + 상승 3 + 저경쟁 선점 3 + 동일 어근(여성/여자 중복 변형) 최대 2개 다양성 가드
  const picked=[];
  const pickedSet=new Set();
  const stemCounts=new Map();
  const stemKey=name=>{
    const stripped=normalizeShoppingKeyword(name).replace(/^(?:남성용|남자용|여성용|여자용|남성|남자|여성|여자)/,'');
    return stripped||normalizeShoppingKeyword(name);
  };
  const pickFrom=(list,role,limit,{enforceDiversity=true}={})=>{
    let count=0;
    for(const name of list){
      if(count>=limit||picked.length>=10)break;
      const nk=normalizeShoppingKeyword(name);
      if(pickedSet.has(nk))continue;
      const tag=byName.get(nk);
      if(!tag)continue;
      const st=stemKey(tag.name);
      if(enforceDiversity&&(stemCounts.get(st)||0)>=2)continue;
      pickedSet.add(nk);
      stemCounts.set(st,(stemCounts.get(st)||0)+1);
      const ad=searchAdMap.get(nk);
      const sh=shopAuditMap.get(nk);
      const storeEntry=storeConversionMap?.get(normalizeStoreKeyword(tag.name))||null;
      picked.push({
        id:tag.id,
        name:tag.name,
        role,
        roleLabel:role==='rising'?'상승':role==='niche'?'선점':'메인',
        monthlySearch:ad?.total||0,
        compIdx:ad?.compIdx||'',
        shopStatus:sh?.status||'unverified',
        momentum:sh?.momentum||1,
        isRising:!!sh?.isRising,
        storeOrders:storeEntry?.orders||0,
        inTitle:isInTitle(tag.name),
        fresh:!isExcludedName(tag.name),
      });
      count++;
    }
  };

  // 비중복 + 기존 태그 제외 우선 풀에서 메인4 -> 상승3 -> 선점3 (다양성 가드 적용)
  const onlyFresh=list=>list.filter(n=>!isInTitle(n)&&!isExcludedName(n));
  const onlyNonDup=list=>list.filter(n=>!isInTitle(n));
  pickFrom(onlyFresh(portfolio.main),'main',4,{enforceDiversity:true});
  pickFrom(onlyFresh(portfolio.rising),'rising',3,{enforceDiversity:true});
  pickFrom(onlyFresh(portfolio.niche),'niche',3,{enforceDiversity:true});
  pickFrom(onlyFresh(portfolio.ordered),'main',10-picked.length,{enforceDiversity:true});

  // 선택 옵션: 기존 태그와 완전히 다른 실측 검색광고 연관어로 부족분 보강 (팩트·품목 엄격 검문 통과어만)
  if(allowSearchAdSupplement&&picked.length<10&&searchAdMap.size){
    const adCandidates=[...searchAdMap.values()]
      .filter(r=>{
        const kw=String(r?.keyword||'').trim();
        const nk=normalizeShoppingKeyword(kw);
        if(!nk||nk.length<2||nk.length>12||!/^[가-힣a-zA-Z0-9]+$/.test(nk))return false;
        if(pickedSet.has(nk)||isInTitle(kw)||isExcludedName(kw))return false;
        if((r.total||0)<100)return false;
        if(kind&&!isKeywordConsistentWithFacts(kw,baseProduct,kind,factProfile.hasDown,factProfile))return false;
        if(kind&&!isSearchAdRelatedStrict(kw,baseProduct,kind,factProfile.hasDown,factProfile))return false;
        return true;
      })
      .sort((a,b)=>(b.total||0)-(a.total||0));
    for(const ad of adCandidates){
      if(picked.length>=10)break;
      const nk=normalizeShoppingKeyword(ad.keyword);
      if(pickedSet.has(nk))continue;
      pickedSet.add(nk);
      picked.push({
        id:'',
        name:ad.keyword,
        role:'niche',
        roleLabel:'실측확장',
        monthlySearch:ad.total||0,
        compIdx:ad.compIdx||'',
        shopStatus:'searchad',
        momentum:1,
        isRising:false,
        inTitle:false,
        fresh:true,
      });
    }
  }

  // 10개 미만이면 남은 공식 후보(다양성 우선 -> 비중복 -> 전체)에서 보충
  pickFrom(onlyNonDup(portfolio.ordered),'main',10-picked.length,{enforceDiversity:true});
  pickFrom(onlyFresh(portfolio.ordered),'main',10-picked.length,{enforceDiversity:false});
  pickFrom(onlyNonDup(portfolio.ordered),'main',10-picked.length,{enforceDiversity:false});
  pickFrom(portfolio.ordered,'main',10-picked.length,{enforceDiversity:false});

  const roleCounts={main:0,rising:0,niche:0};
  let storeMatchedCount=0;
  for(const t of picked){
    if(Object.hasOwn(roleCounts,t.role))roleCounts[t.role]++;
    if((t.storeOrders||0)>0)storeMatchedCount++;
  }

  return {
    style:baseProduct.style,
    categoryInfo,
    tags:picked,
    count:picked.length,
    roleCounts,
    storeMatchedCount,
    usedShoppingApi,
    usedSearchAdApi,
    excludedCount:portfolio.excluded.length,
    source:(storeMatchedCount>0?`매장 판매·유입 학습(${storeMatchedCount}개) + `:'')
      +(usedShoppingApi||shopAuditMap.size?`소분류 쇼핑인사이트(${categoryInfo.label})`:'공식 사전+팩트 규칙')
      +(usedSearchAdApi?' + 검색광고 월간검색량':''),
  };
}
