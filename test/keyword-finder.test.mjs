import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { parseInputKeywords, lookupKeywords, analyzeNaverShopTop40 } from '../keyword-finder.mjs';
import { optimizeSmartstoreTitleSeo } from '../smartstore-seo.mjs';

test('parseInputKeywords: 쉼표·줄바꿈·중복 제거 및 최대 5개 제한', () => {
  const parsed = parseInputKeywords('크루넥 니트, 라운드니트\n크루넥니트 / 반집업니트, 가디건, 패딩, 코트');
  assert.deepEqual(parsed, ['크루넥니트', '라운드니트', '반집업니트', '가디건', '패딩']);
});

test('lookupKeywords: 입력 키워드 비교 승자 판정 · 연관어 정렬 · 쇼핑 상품수/경쟁강도 계산', async () => {
  const mockSearchAd = {
    queryRelated: async () => [
      { keyword: '크루넥니트', pc: 110, mobile: 500, total: 610, compIdx: '높음', plAvgDepth: 10, aveMobileCtr: 1.5, avePcCtr: 0.8, aveTotalClicks: 20 },
      { keyword: '라운드니트', pc: 600, mobile: 4000, total: 4600, compIdx: '높음', plAvgDepth: 10, aveMobileCtr: 2.1, avePcCtr: 1.2, aveTotalClicks: 110 },
      { keyword: '남자라운드니트', pc: 400, mobile: 2100, total: 2500, compIdx: '중간', plAvgDepth: 5, aveMobileCtr: 2.5, avePcCtr: 1.4, aveTotalClicks: 65 },
      { keyword: '겨울라운드니트', pc: 150, mobile: 900, total: 1050, compIdx: '낮음', plAvgDepth: 3, aveMobileCtr: 2.8, avePcCtr: 1.6, aveTotalClicks: 40 },
    ],
  };
  const mockFetch = async (url) => ({
    ok: true,
    status: 200,
    json: async () => ({ total: url.includes(encodeURIComponent('라운드니트')) ? 23000 : 1220 }),
  });

  const res = await lookupKeywords({
    keywords: '크루넥니트, 라운드니트',
    searchAdCredentials: { customerId: '123456', apiLicense: '0100000000abcdef1234', secretKey: 'secret1234567890' },
    searchAdClient: mockSearchAd,
    shopOpenApiCredentials: { clientId: 'naverClientId123', clientSecret: 'naverSecret123' },
    fetchImpl: mockFetch,
  });

  assert.equal(res.exact.length, 2);
  assert.equal(res.exact[0].keyword, '크루넥니트');
  assert.equal(res.exact[0].isTopVolume, undefined);
  assert.equal(res.exact[1].keyword, '라운드니트');
  assert.equal(res.exact[1].isTopVolume, true);
  assert.equal(res.exact[1].productCount, 23000);
  assert.equal(res.exact[1].competitionRatio, 5);
  assert.equal(res.usedShopOpenApi, true);
  assert.equal(res.related.length, 2);
  assert.equal(res.related[0].keyword, '남자라운드니트');
  assert.equal(res.related[1].tier, 'golden');
});

test('analyzeNaverShopTop40: 1순위 카테고리 점유율 · 빈출 키워드 · 가격대 · 경쟁강도 계산', async () => {
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      total: 4600,
      items: [
        { title: '지오다노 남자 <b>라운드니트</b> 겨울 캐시미어 긴팔', lprice: '29900', mallName: '동탄롯데', brand: '지오다노', category1: '패션의류', category2: '남성의류', category3: '니트/스웨터', link: 'https://example.com/1' },
        { title: '남성 겨울 <b>라운드니트</b> 울 긴팔 데일리', lprice: '39900', mallName: 'A몰', brand: '브랜드A', category1: '패션의류', category2: '남성의류', category3: '니트/스웨터', link: 'https://example.com/2' },
        { title: '남자 <b>라운드니트</b> 겨울 울 오피스룩', lprice: '49900', mallName: 'B몰', brand: '브랜드B', category1: '패션의류', category2: '남성의류', category3: '니트/스웨터', link: 'https://example.com/3' },
        { title: '남성 <b>라운드니트</b> 간절기 티셔츠', lprice: '19900', mallName: 'C몰', brand: '브랜드C', category1: '패션의류', category2: '남성의류', category3: '티셔츠', link: 'https://example.com/4' },
      ],
    }),
  });
  const res = await analyzeNaverShopTop40('라운드니트', { clientId: 'id123456', clientSecret: 'sec123456' }, { monthlySearch: 2300, fetchImpl: mockFetch });
  assert.equal(res.totalProducts, 4600);
  assert.equal(res.competitionRatio, 2);
  assert.equal(res.competitionGrade, '저경쟁');
  assert.equal(res.primaryCategory.path, '패션의류 > 남성의류 > 니트/스웨터');
  assert.equal(res.primaryCategory.ratioPct, 75);
  assert.ok(res.topKeywords.some((k) => k.word === '겨울' && k.count === 3));
  assert.equal(res.priceStats.min, 19900);
  assert.equal(res.priceStats.max, 49900);
});

test('스마트스토어 SEO 3안(1등선점): 실제 쇼핑 등록 상품수 기반 경쟁강도 낮은 빈집어 최우선 승격', async () => {
  const res = await optimizeSmartstoreTitleSeo({
    style: '056120',
    gender: '남성',
    rawName: '울 크루넥 니트',
    name: '남성 울 크루넥 니트 056120',
    material: '울 80%, 나일론 20%',
    officialDescription: '겨울 데일리 울 라운드 니트입니다.',
  }, {
    searchAdCredentials: { customerId: '123456', apiLicense: '0100000000abcdef1234', secretKey: 'secret1234567890' },
    searchAdClient: {
      queryRelated: async () => [
        { keyword: '남자니트', pc: 5000, mobile: 35000, total: 40000, compIdx: '높음', plAvgDepth: 10, aveMobileCtr: 1.8, avePcCtr: 1.0, aveTotalClicks: 500 },
        { keyword: '울니트', pc: 800, mobile: 4200, total: 5000, compIdx: '높음', plAvgDepth: 9, aveMobileCtr: 2.0, avePcCtr: 1.1, aveTotalClicks: 100 },
        { keyword: '겨울스웨터', pc: 400, mobile: 1600, total: 2000, compIdx: '중간', plAvgDepth: 6, aveMobileCtr: 1.9, avePcCtr: 1.0, aveTotalClicks: 40 },
        { keyword: '이너스웨터', pc: 200, mobile: 1300, total: 1500, compIdx: '중간', plAvgDepth: 6, aveMobileCtr: 1.9, avePcCtr: 1.0, aveTotalClicks: 35 },
      ],
    },
    shoppingClient: {
      auditKeywords: async () => ({
        map: new Map([
          ['남자니트', { status: 'verified', clickSum: 500, relativeScore: 1.0, momentum: 1.0, isRising: false }],
          ['울니트', { status: 'verified', clickSum: 200, relativeScore: 0.6, momentum: 1.0, isRising: false }],
          ['겨울스웨터', { status: 'verified', clickSum: 100, relativeScore: 0.3, momentum: 1.0, isRising: false }],
          ['이너스웨터', { status: 'verified', clickSum: 90, relativeScore: 0.25, momentum: 1.0, isRising: false }],
        ]),
        categoryCode: '50000831',
        categoryLabel: '남성의류 > 니트/스웨터',
        usedLiveApi: true,
        usedCacheCount: 0,
        verifiedCount: 4,
        excludedCount: 0,
        cachedTotal: 10,
      }),
    },
    shopOpenApiCredentials: { clientId: 'id123456', clientSecret: 'sec123456' },
    shopCountFetcher: async () => ({
      map: new Map([
        ['겨울스웨터', 220000], // 경쟁강도 110 (치열)
        ['이너스웨터', 1800],   // 경쟁강도 1.2 (저경쟁 빈집!)
      ]),
      error: '',
    }),
  });
  assert.equal(res.usedShopOpenApi, true);
  const p3 = res.proposals.find((p) => p.id === 'momentum');
  assert.ok(p3, JSON.stringify(res.proposals));
  assert.ok(p3.title.includes('이너스웨터'), p3.title);
  assert.ok(p3.reason.includes('상품수 1,800개') && p3.reason.includes('경쟁강도 1.2'), p3.reason);
});

test('public/keyword-finder.js 프론트엔드 구문 오류 없음', async () => {
  const js = await readFile(new URL('../public/keyword-finder.js', import.meta.url), 'utf8');
  assert.doesNotThrow(() => new vm.Script(js));
});
