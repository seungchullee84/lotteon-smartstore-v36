import test from 'node:test';
import assert from 'node:assert/strict';
import { koreanTitle, repairCategoryFields, productClassification } from '../product.mjs';
import { bridgeLotteCategory } from '../lotte-category-bridge.mjs';
import { detectKind, isKeywordConsistentWithFacts, extractProductFactProfile, stripOfficialChartBlocks, optimizeLotteSeo } from '../lotte-seo.mjs';
import { officialSellingPoints, displaySellingPoints, friendlyBenefitDescription } from '../smartstore-selling-points.mjs';
import { optimizeSmartstoreTitleSeo, optimizeSmartstoreTagsSeo, SMARTSTORE_TITLE_MIN, SMARTSTORE_TITLE_MAX } from '../smartstore-seo.mjs';
import { loadTagResearch, matchResearchTags } from '../apparel-tag-research.mjs';
import { smartstoreDetailDocument } from '../smartstore-template-three-native.mjs';
import { buildComplementaryDetailTitle, buildSmartstoreSeoBottomText } from '../smartstore-seo-text.mjs';
import { buildDetailContent } from '../detail-html.mjs';
import { parseWashing } from '../notice.mjs';
import { learnedFields } from '../smartstore-learned.mjs';
import { buildSmartstoreStyleLine } from '../smartstore-seo-text.mjs';

const offlineSearchAd = { queryRelated: async () => [] };
const offlineShopping = { auditKeywords: async () => ({ usedLiveApi: false, map: new Map() }) };

test('100스타일 안정점검 회귀: 맨투맨은 sourceCategory에 맨투맨/후드가 있어도 후드로 오매핑되지 않는다', () => {
  const men = {
    style: '026958',
    gender: '남성',
    rawName: '[변우석] 테리 맨투맨',
    sourceCategory: ['MEN', 'TOP', '맨투맨/후드'],
    category: { commonMiddle: 'M0204 : 남성의류상의', commonSmall: '00681 : 남성스웨트셔츠/후드/집업', channelMiddle: '긴팔티셔츠/맨투맨', channelSmall: '후드티셔츠' },
  };
  repairCategoryFields(men);
  const resMen = bridgeLotteCategory(men);
  assert.equal(resMen.category.channelSmall, '맨투맨티셔츠');
  assert.equal(resMen.category.channelCodes?.small, 'BC31030200');

  const women = {
    style: '326930',
    gender: '여성',
    rawName: '[박현지] 기모 테리 맨투맨',
    sourceCategory: ['WOMEN', 'TOP', '맨투맨/후드'],
    category: { commonMiddle: 'M0210 : 여성의류상의', commonSmall: '00843 : 여성티셔츠/탑', channelMiddle: '티셔츠/맨투맨', channelSmall: '후드티/후드집업' },
  };
  repairCategoryFields(women);
  const resWomen = bridgeLotteCategory(women);
  assert.equal(resWomen.category.channelSmall, '맨투맨');
  assert.equal(resWomen.category.channelCodes?.small, 'BC34150200');
});

test('100스타일 안정점검 회귀: koreanTitle은 G-MOTION·(2-WAY) 제거 시 고아 하이픈이나 깨진 괄호를 남기지 않는다', () => {
  const t1 = koreanTitle('G-MOTION 소로나 윈드브레이커 자켓', '남성', '074014');
  assert.equal(t1, '남성 소로나 윈드브레이커 자켓 074014');
  assert.doesNotMatch(t1, /-/);

  const t2 = koreanTitle('[박현지] CLOUD LIGHT 경량 패딩 자켓 (2-WAY)', '여성', '375913');
  assert.equal(t2, '여성 경량 패딩 자켓 375913');
  assert.doesNotMatch(t2, /[-()]/);
});

test('100스타일 안정점검 회귀: 템플릿 3 메인 제목의 브러시드/브러쉬드는 기모로 치환된다', () => {
  const doc = smartstoreDetailDocument({
    style: '326930',
    gender: '여성',
    rawName: '[박현지] 기모 테리 맨투맨',
    name: '여성 기모 맨투맨 326930',
    templateHeadline: '브러시드 테리풀오버',
    colors: ['09 블랙'],
    sizes: ['S', 'M'],
    material: '면 60%, 폴리에스터 40%',
  });
  const html = doc.html || '';
  const m = html.match(/data-template-main-title="1"[^>]*>([\s\S]*?)<\/p>/i);
  assert.ok(m, '메인 제목 영역 존재');
  const titleText = m[1].replace(/<[^>]+>/g, '');
  assert.doesNotMatch(titleText, /브러[시쉬]드|brushed/i);
  assert.match(titleText, /기모/);
});

test('100스타일 안정점검 회귀: 내의·잡화 6종과 짧은 상품명(울 자켓·덕다운 숏 패딩)도 크래시 없이 27~39자 상품명을 생성한다', async () => {
  const cases = [
    { style: '076913', gender: '남성', rawName: '[변우석] 울 자켓', officialDescription: '울·캐시미어 혼방 소재로 가볍고 따뜻한 겨울 자켓입니다.' },
    { style: '910024', gender: '여성', rawName: '[문가영] 브러쉬드 덕다운 숏 패딩', material: '겉감: 폴리에스터 100% / 충전재: 오리솜털 80%, 오리깃털 20%' },
    { style: '910025', gender: '남성', rawName: '지오웜 발열 내의 상하의 세트', material: '아크릴 45%, 레이온 30%' },
    { style: '910030', gender: '남성', rawName: '경량 3단 자동 접이식 우산', material: '폴리에스터 100%' },
    { style: '910032', gender: '남성', rawName: '코튼 트윌 베이직 볼캡 모자', material: '면 100%' },
    { style: '910034', gender: '남성', rawName: '코튼 골지 크루 양말 3팩', material: '면 75%' },
    { style: '910035', gender: '여성', rawName: '헤비 캔버스 데일리 토트백 가방', material: '면 100%' },
  ];
  for (const p of cases) {
    assert.ok(detectKind(p), `detectKind(${p.style}) 인식`);
    const res = await optimizeSmartstoreTitleSeo(p, {
      naverCredentials: null,
      searchAdCredentials: null,
      searchAdClient: offlineSearchAd,
      shoppingClient: offlineShopping,
    });
    assert.ok(res.title.length >= SMARTSTORE_TITLE_MIN && res.title.length <= SMARTSTORE_TITLE_MAX, `${p.style} 길이(${res.title.length}): ${res.title}`);
  }
});

test('100스타일 안정점검 회귀: 플리스 목넥 집업 매칭 · 기모 후드 집업 10개 만충 · 볼캡/우산/단품 오매칭 차단', async () => {
  const tagIndex = loadTagResearch();

  // 1) 플리스 목넥 집업 매칭 복구
  const fleece = { style: '026992', gender: '남성', rawName: 'NEW 플리스 목넥 집업', material: '폴리에스터 100%' };
  const fleeceMatched = matchResearchTags(fleece, tagIndex, { limit: 60 });
  assert.ok(fleeceMatched.length > 0, '플리스 목넥 집업 매칭 성공');

  // 2) 기모 테리 후드 집업 10개 만충 (후드티 구분 유지 + 후드점퍼/집업점퍼 허용)
  const hoodZip = { style: '326933', gender: '여성', rawName: '[박현지] 기모 테리 후드 집업', material: '면 60%, 폴리에스터 40%' };
  const hzRes = await optimizeSmartstoreTagsSeo(hoodZip, {
    title: '지오다노 여자 기모 후드집업 테리 겨울 아우터 326933',
    naverCredentials: null,
    searchAdCredentials: null,
    searchAdClient: offlineSearchAd,
    shoppingClient: offlineShopping,
    tagIndex,
  });
  assert.equal(hzRes.tags.length, 10, '기모 후드 집업 황금 태그 10개 만충');

  // 3) 볼캡에 비니 오매칭 차단
  const cap = { style: '910032', gender: '남성', rawName: '코튼 트윌 베이직 볼캡 모자', material: '면 100%' };
  const capRes = await optimizeSmartstoreTagsSeo(cap, {
    title: '지오다노 남자 볼캡 모자 코튼 트윌 910032',
    naverCredentials: null,
    searchAdCredentials: null,
    searchAdClient: offlineSearchAd,
    shoppingClient: offlineShopping,
    tagIndex,
  });
  assert.equal(capRes.tags.some((t) => /비니/.test(t.name)), false, '볼캡에 비니 금지');

  // 4) 단품 벨트/머플러에 세트 차단 & 접이식 우산에 장우산 차단
  const belt = { style: '910029', gender: '남성', rawName: '소가죽 클래식 자동 벨트', material: '천연가죽(소가죽) 100%' };
  const beltProfile = extractProductFactProfile(belt, '벨트');
  assert.equal(isKeywordConsistentWithFacts('정장벨트세트', belt, '벨트', false, beltProfile), false);

  const umbrella = { style: '910030', gender: '남성', rawName: '경량 3단 자동 접이식 우산', material: '폴리에스터 100%' };
  const umbProfile = extractProductFactProfile(umbrella, '우산');
  assert.equal(isKeywordConsistentWithFacts('장우산', umbrella, '우산', false, umbProfile), false);
  assert.equal(isKeywordConsistentWithFacts('자동우산', umbrella, '우산', false, umbProfile), true);

  // 5) 자켓 폴백 분류 정상 연결
  const cls = productClassification('<div class="navi"><a>Home</a><a class="prdpath1">MEN</a><a>아우터</a><a>자켓</a><a>스웨이드 트러커 자켓</a></div>');
  assert.equal(cls.category.commonMiddle, '남성의류아우터');
  assert.equal(cls.category.channelSmall, '캐주얼자켓');
});

test('SEO·AEO·GEO 최적화 회귀: 버튼다운·비기모 오판 차단 · 구버전 seoBottomText 자동 업그레이드 · alt 한국어화 · 롯데ON GEO/AEO 통일', () => {
  // 1) 버튼다운 셔츠가 겨울 패딩 아우터로 오판되지 않음
  const btnShirt = {
    style: '910004',
    gender: '남성',
    rawName: '[변우석] 옥스포드 버튼다운 긴팔 셔츠',
    smartstoreName: '지오다노 남자 옥스포드 버튼다운 긴팔 셔츠 910004',
    material: '면 100%',
    washing: '찬물 단독 손세탁',
    colors: ['01 화이트'],
    sizes: ['M', 'L'],
  };
  const btnTop = buildComplementaryDetailTitle(btnShirt);
  assert.doesNotMatch(btnTop, /패딩|겨울|아우터|긴팔티|반팔티/);
  assert.match(btnTop, /셔츠|남방/);

  // 2) 비기모 맨투맨이 기모·겨울로 오판되지 않음
  const noGimo = {
    style: '910006',
    gender: '남성',
    rawName: '프렌치테리 비기모 쭈리 맨투맨',
    smartstoreName: '지오다노 남자 프렌치테리 비기모 쭈리 맨투맨 910006',
    material: '면 80%, 폴리에스터 20%',
    washing: '찬물 세탁, 건조기 금지',
    colors: ['09 블랙'],
    sizes: ['M', 'L'],
  };
  const noGimoTop = buildComplementaryDetailTitle(noGimo);
  const noGimoBot = buildSmartstoreSeoBottomText(noGimo);
  assert.doesNotMatch(noGimoTop, /기모|겨울/);
  assert.doesNotMatch(noGimoBot, /기모 가공|겨울철/);
  assert.match(noGimoBot, /Q\. 세탁 및 관리는 어떻게 하나요\?/);
  assert.match(noGimoBot, /031-8036-3539/);

  // 3) 구버전 '■' seoBottomText가 템플릿 3에서 최신 GEO·AEO로 자동 업그레이드되고, 이미지 alt가 한국어 상품명 포함
  const legacyT3 = smartstoreDetailDocument({
    style: '026982',
    gender: '남성',
    rawName: '[변우석] 기모 테리 패치 후드티',
    smartstoreName: '지오다노 남자 기모 후드티 026982',
    material: '면 60%, 폴리에스터 40%',
    washing: '찬물 단독 손세탁',
    colors: ['09 블랙'],
    sizes: ['M', 'L'],
    images: { main: 'https://example.com/m.jpg', detail: 'https://example.com/d.jpg', info: 'https://example.com/i.jpg' },
    seoBottomText: '■ 자주 묻는 질문 (Q&A)\nQ. 정품인가요?\nA. 정품입니다.',
  }).html;
  assert.match(legacyT3, /오전 11시 30분/);
  assert.match(legacyT3, /031-8036-3539/);
  assert.doesNotMatch(legacyT3, /alt="공식 상세 detail"/);
  assert.match(legacyT3, /공식 상세 안내/);
  assert.match(legacyT3, /공식 상품정보고시/);

  // 4) 롯데ON 상세 HTML에도 브러쉬드→기모 치환 + 주 7일 11시 30분 출고 + 동탄점 NAP + 세탁 Q&A 반영 (품번 미노출 유지)
  const lotteOut = buildDetailContent(
    { detail: 'https://example.com/d.jpg', info: 'https://example.com/i.jpg' },
    ['01 아이보리'],
    {},
    'https://example.com/d.jpg',
    [],
    {
      style: '910024',
      name: '여성 브러쉬드 덕다운 숏 패딩 910024',
      rawName: '[문가영] 브러쉬드 덕다운 숏 패딩',
      material: '겉감: 폴리에스터 100% / 충전재: 오리솜털 80%, 오리깃털 20%',
      washing: '석유계 드라이클리닝 권장',
      colors: ['01 아이보리'],
      sizes: ['S', 'M'],
    },
  ).html;
  assert.doesNotMatch(lotteOut, /브러[시쉬]드|brushed/i);
  assert.match(lotteOut, /주 7일/);
  assert.match(lotteOut, /11시 30분/);
  assert.match(lotteOut, /동탄역로 160/);
  assert.match(lotteOut, /031-8036-3539/);
  assert.match(lotteOut, /Q\. 세탁 및 관리는 어떻게 하나요\?/);
  assert.equal(lotteOut.split('자주 묻는 질문')[1].includes('910024'), false);
});

test('공홈 실수집 6종 발견 P0 회귀: 세탁불가·햇빛건조 · 코디문구 속성오염 차단 · 핀버클 자동 차단 · 면반 절단 방지 · 볼캡 1차분류 · 19mm 보존', () => {
  // 1) 세탁불가 & 햇빛건조
  const noWash = parseWashing('세탁 방법 세탁불가');
  assert.equal(noWash.value, '세탁 불가');
  assert.equal(noWash.complete, true);
  const sunDry = parseWashing('손세탁, 표백제 금지, 옷걸이에 걸어서 햇빛건조');
  assert.match(sunDry.value, /옷걸이에 걸어서 햇빛건조/);

  // 2) 코디 문구로 인한 속성 오염 차단 + 천연가죽 인식
  const shirtAttr = learnedFields({
    style: '346502',
    gender: '여성',
    rawName: '옥스포드 클래식 셔츠',
    name: '여성 옥스포드 셔츠 346502',
    material: '면 60%, 폴리에스터 40%',
    officialDescription: '데님, 슬랙스, 코튼 팬츠 등 다양한 하의와 매치하기 좋습니다.',
  });
  assert.equal(shirtAttr.materials.includes('데님'), false);

  const shortsAttr = learnedFields({
    style: '406575',
    gender: '여성',
    rawName: '쿨 나일론 쇼츠',
    name: '여성 쿨 나일론 반바지 406575',
    material: '나일론 77%, 면 19%, 폴리우레탄 4%',
    officialDescription: '슬리브리스 톱, 아노락 등 다양한 상의와 매치하기 좋습니다.',
  });
  assert.equal(shortsAttr.sleeve, null);
  assert.equal(shortsAttr.attributes['소매기장'], undefined);

  const beltAttr = learnedFields({
    style: '436503',
    gender: '여성',
    rawName: '19mm 웨스턴 가죽 벨트',
    name: '여성 가죽 19mm 벨트 436503',
    material: '소가죽 100%',
  });
  assert.ok(beltAttr.materials.includes('천연가죽'));

  // 3) 핀 버클 가죽 벨트에 근거 없는 자동/자동벨트 차단 & 19mm 단위 보존
  const beltProd = { style: '436503', gender: '여성', rawName: '19mm 웨스턴 가죽 벨트', material: '소가죽 100%' };
  const beltProf = extractProductFactProfile(beltProd, '벨트');
  assert.equal(isKeywordConsistentWithFacts('자동벨트', beltProd, '벨트', false, beltProf), false);
  assert.match(koreanTitle('19mm 웨스턴 가죽 벨트', '여성', '436503'), /19mm/);

  // 4) 어근 절단 '면반' 괴어 방지
  const styleLine = buildSmartstoreStyleLine(
    { style: '406575', gender: '여성', smartstoreName: '지오다노 여성 쿨 나일론 반바지 406575', rawName: '쿨 나일론 쇼츠' },
    [{ name: '면바지' }, { name: '면반바지' }, { name: '여자캐주얼바지' }],
  );
  assert.equal(/(?:^|[,\s])면반(?:[,\s]|$)/.test(styleLine), false, `면반 괴어 금지: ${styleLine}`);

  // 5) 볼캡 모자 1차 분류 자동 매핑
  const capCls = productClassification('<div class="navi"><a>Home</a><a class="prdpath1">MEN</a><a>ACC</a><a>[변우석] 뉴욕 코튼 볼캡 (남녀공용)</a></div>');
  assert.equal(capCls.category.commonSmall, '모자');
});

test('116522 회귀: 상세 OCR 체크포인트 표(안감 기모·착용시기 겨울·상의핏 루즈핏)로 비기모 치노팬츠가 기모·겨울로 오판되지 않고 소구점 4개를 추출한다', async () => {
  const ocrDesc = [
    '착용시기 ° °',
    '= 여름 가을 겨울',
    '신축성 [ ]',
    '전혀없음 보통 좋음 아주좋음',
    '안 감 [',
    '없음 있음(신축성) 기모',
    '상 의 핏',
    '슬림핏 레귤러핏 루즈핏',
    '•',
    '힙과 허벅지의 자연스러운 여유로 편안하고 안정적인 착용감을 제공하며, 밑단의 균형 잡힌 라인으로 다양한 체형에 자연스럽게 어울리는 핏입니다. 20수 코튼 트윌 원단으로, 레귤러 실루엣을 안정적으로 받쳐줍니다. 워싱 가공으로 부드러운 터치감을 더했으며, 탄탄한 조직감이 돋보입니다. 클래식한 컬러 톤을 사용해 트렌드에 크게 영향받지 않고 폭넓은 스타일에 활용할 수 있습니다.',
  ].join('\n');

  const stripped = stripOfficialChartBlocks(ocrDesc);
  assert.doesNotMatch(stripped, /기모|겨울|루즈핏|슬림핏/);
  assert.match(stripped, /20수 코튼 트윌 원단/);

  const prod = {
    style: '116522',
    gender: '남성',
    rawName: '[변우석] 테이퍼드 치노 팬츠',
    name: '남성 테이퍼드 치노 바지 116522',
    material: '면 100%',
    officialDescription: ocrDesc,
    sourceCategory: ['MEN', 'PANTS', '캐주얼팬츠'],
  };
  const fp = extractProductFactProfile(prod, '바지');
  assert.equal(fp.hasGimo, false);
  assert.equal(fp.isWinter, false);

  const lf = learnedFields(prod);
  assert.deepEqual(lf.materialFinishes, []);
  assert.equal(lf.attributes['핏'], undefined);

  const tagIndex = loadTagResearch();
  const tagRes = await optimizeSmartstoreTagsSeo(prod, {
    title: '지오다노 남자 테이퍼드 치노 바지 면100% 116522',
    naverCredentials: null,
    searchAdCredentials: null,
    searchAdClient: offlineSearchAd,
    shoppingClient: offlineShopping,
    tagIndex,
  });
  assert.equal(tagRes.tags.some((t) => /기모|겨울|슬림/.test(t.name)), false, JSON.stringify(tagRes.tags.map((t) => t.name)));

  const lotteRes = await optimizeLotteSeo(prod, { source: 'default', searchAdClient: offlineSearchAd, shoppingClient: offlineShopping });
  assert.doesNotMatch(lotteRes.title, /기모|겨울/, lotteRes.title);
  assert.doesNotMatch(lotteRes.keywords, /기모|겨울/, lotteRes.keywords);
  assert.doesNotMatch(lotteRes.fallbackKeywords || '', /기모|겨울/, lotteRes.fallbackKeywords);

  const ssTitleRes = await optimizeSmartstoreTitleSeo(prod, { naverCredentials: null, searchAdCredentials: null, searchAdClient: offlineSearchAd, shoppingClient: offlineShopping });
  assert.doesNotMatch(ssTitleRes.title, /기모|겨울/, ssTitleRes.title);

  const pts = displaySellingPoints(officialSellingPoints(ocrDesc));
  assert.equal(pts.length, 4, JSON.stringify(pts.map((p) => p.title)));
  assert.equal(pts.some((p) => /기모|겨울/.test(p.title + ' ' + p.description)), false);
});

test('소구점 66종 전수조사 회귀: 자가 탈락·명사 종결·1)/2) 번호 분리·대괄호 머리말을 정상 추출한다', () => {
  assert.equal(friendlyBenefitDescription('안쪽에 기모 처리로 보온성 높임.'), '안쪽에 기모 처리로 보온성을 높였어요.');
  assert.equal(friendlyBenefitDescription('단독 착용은 물론 레이어드 용으로 적합.'), '단독 착용은 물론 레이어드 용으로 적합해요.');
  assert.equal(friendlyBenefitDescription('편리하게 사용하는 캥거루 포켓.'), '편리하게 사용하는 캥거루 포켓이에요.');
  assert.equal(friendlyBenefitDescription('깔끔한 마감.'), '깔끔한 마감이에요.');

  const desc026980 = '베이직한 크루넥 디자인과 여유로운 레귤러 핏으로 편안한 착용감 제공 안정적인 기장감과 밑단 시보리로 깔끔하고 안정적인 실루엣 연출 260GSM 기모 테리 소재에 안쪽 기모 가공을 더해 부드럽고 포근한 착용감 제공';
  const pts026980 = displaySellingPoints(officialSellingPoints(desc026980));
  assert.ok(pts026980.length >= 2, JSON.stringify(pts026980));

  const desc356957 = 'POINT 01 (핏/실루엣) 1) 약간 여유 있게 떨어지는 레귤러 핏 2) 적당한 기장감으로 데님, 슬랙스, 코듀로이 팬츠 등 다양한 하의와 매치 가능 POINT 02(디테일) 3) 밑단에 탄탄한 1*1 립 조직을 적용하여 형태 변형을 줄이고 깔끔한 마감';
  const pts356957 = displaySellingPoints(officialSellingPoints(desc356957));
  assert.ok(pts356957.length >= 2, JSON.stringify(pts356957));
  assert.equal(pts356957.some((p) => /데님\.|어깨\./.test(p.description)), false);

  const desc376923 = '[후드 덕다운 푸퍼] 적당한 볼륨감으로 가볍고 따뜻한 착용감을 갖춘 중 경량 덕다운 푸퍼입니다. 허리·밑단 스트링을 적용해 실루엣 조절이 가능하며, YKK 지퍼와 지퍼 덮개 디자인으로 프런트를 깔끔하게 정돈했습니다.';
  const pts376923 = displaySellingPoints(officialSellingPoints(desc376923));
  assert.ok(pts376923.length >= 2, JSON.stringify(pts376923));
});
