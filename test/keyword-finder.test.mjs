import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import os from 'node:os';
import path from 'node:path';
import { readFile, mkdtemp } from 'node:fs/promises';
import {
  parseInputKeywords,
  analyzeTrendPoints,
  classifyGenderRatio,
  resolveKeywordMainCategory,
  saveUserVerifiedCategory,
  scoreOrganicExposure,
  buildEstimatedMonthlySearchSeries,
  buildProductCompareSets,
  lookupKeywords,
  fetchKeywordShoppingInsightDetail,
  parseCategoryDistributionText,
  parseItemscoutKeywordMetrics,
  aggregateShopCategoryPaths,
  detectNaverShopBlockReason,
} from '../keyword-finder.mjs';

test('buildProductCompareSets: 품번 상품 정보에서 유사 단어 vs 비교 세트 6~8개 축 자동 생성 (셀럽명 제외)', () => {
  const knit = buildProductCompareSets({ style: '056120', gender: '남성', rawName: '[변우석] 울 블렌드 크루넥 니트', material: '울 80%' });
  assert.equal(knit.category, '50000169');
  assert.ok(knit.sets.length >= 6 && knit.sets.length <= 8, JSON.stringify(knit.sets));
  assert.ok(knit.sets.some((s) => s.keywords.includes('크루넥니트') && s.keywords.includes('라운드니트')), JSON.stringify(knit.sets));
  assert.ok(knit.sets.some((s) => s.keywords.includes('울니트')), JSON.stringify(knit.sets));
  assert.ok(knit.sets.every((s) => s.keywords.every((k) => !/변우석|한소희/.test(k))), '셀럽명이 비교 키워드에 포함되면 안 됨');

  const vest = buildProductCompareSets({ style: '375912', gender: '여성', rawName: '[한소희] 경량 크루넥 패딩 베스트', material: '폴리에스터 100%' });
  assert.equal(vest.category, '50000167');
  assert.ok(vest.sets.length >= 6 && vest.sets.length <= 8, JSON.stringify(vest.sets));
  assert.ok(vest.sets.some((s) => s.keywords.includes('경량베스트') && s.keywords.includes('경량조끼')), JSON.stringify(vest.sets));
  assert.ok(vest.sets.every((s) => s.keywords.every((k) => !/변우석|한소희/.test(k))), '셀럽명이 비교 키워드에 포함되면 안 됨');

  const mtm = buildProductCompareSets({ style: '026980', gender: '남성', rawName: '[변우석] 기모 테리 맨투맨', material: '면 65% 폴리에스터 35%' });
  assert.ok(mtm.sets.length >= 6 && mtm.sets.length <= 8, JSON.stringify(mtm.sets));
  assert.ok(mtm.sets.some((s) => s.topic === '핏·실루엣' && s.keywords.length === 5), JSON.stringify(mtm.sets));
  assert.ok(mtm.sets.some((s) => s.topic === '실전 롱테일'), JSON.stringify(mtm.sets));
});

test('buildEstimatedMonthlySearchSeries: 진행 중 이번 달 제외 · 직전 완성월 기준 12개월 검색량 역산', () => {
  const res = buildEstimatedMonthlySearchSeries([
    { period: '2026-04-01', ratio: 100 },
    { period: '2026-05-01', ratio: 80 },
    { period: '2026-06-01', ratio: 60 },
    { period: '2026-07-01', ratio: 50 },
    { period: '2026-08-01', ratio: 55 },
    { period: '2026-09-01', ratio: 70 },
    { period: '2026-10-01', ratio: 90 },
    { period: '2026-11-01', ratio: 50 },
    { period: '2026-12-01', ratio: 20 }, // 진행 중 월 -> 제외
  ], 8000, { now: new Date('2026-12-15T00:00:00Z') });

  assert.equal(res.anchorPeriod, '2026-11');
  assert.ok(!res.series.some((p) => p.period === '2026-12'));
  assert.equal(res.peakMonth.period, '2026-04');
  assert.equal(res.peakMonth.estVolume, 16000);
});

test('scoreOrganicExposure: 무광고 100점 환산 및 빈집 여유도 판정', () => {
  const niche = scoreOrganicExposure({ total: 1200, compIdx: '낮음', plAvgDepth: 2, aveCtr: 2.4 }, { hasClicks: true, changePct: 25 });
  assert.equal(niche.spaceLevel, 'open');
  assert.equal(niche.tier, 'golden');
  assert.equal(niche.tierLabel, '무광고 추천');
  assert.ok(niche.organicScore >= 70 && niche.organicScore <= 100, niche.breakdown);

  const crowded = scoreOrganicExposure({ total: 8310, compIdx: '높음', plAvgDepth: 10, aveCtr: 0.84 }, { hasClicks: true, changePct: 7 });
  assert.equal(crowded.spaceLevel, 'tight');
  assert.equal(crowded.tierLabel, '필수 메인어');
  assert.ok(crowded.organicScore >= 50 && crowded.organicScore < niche.organicScore, crowded.breakdown);
});

test('resolveKeywordMainCategory: 90일 검증/재확인 자동 만료 · 사용자 저장 우선 · 불일치 경고', async () => {
  const freshNow = new Date('2026-12-15T00:00:00Z');
  const staleNow = new Date('2027-03-01T00:00:00Z');

  const dbHit = resolveKeywordMainCategory('바지', null, { now: freshNow });
  assert.equal(dbHit.source, 'itemscout');
  assert.equal(dbHit.badge, '검증');
  assert.equal(dbHit.stale, false);
  assert.equal(dbHit.percent, 57);

  // 90일 경과 시 자동 [재확인] 전환
  const staleHit = resolveKeywordMainCategory('바지', null, { now: staleNow });
  assert.equal(staleHit.badge, '재확인');
  assert.equal(staleHit.stale, true);

  // 단일 100% 대표는 오해 방지 위해 percent=null + 성별/카테고리 불일치 경고
  const mismatch = resolveKeywordMainCategory('면바지', { dominant: 'male', malePct: 71.9, femalePct: 28.1, source: 'api' }, { now: freshNow });
  assert.equal(mismatch.percent, null);
  assert.equal(mismatch.badge, '검증');
  assert.ok(mismatch.mismatchWarning.includes('남자 면바지'), mismatch.mismatchWarning);

  // 사용자 직접 저장 최우선 + 초기화 복원
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'kf-cat-'));
  const tmpFile = path.join(tmpDir, 'category-user-verified.json');
  const saved = await saveUserVerifiedCategory({
    keyword: '면바지',
    primary: '남성의류 > 바지',
    percent: 68,
    secondary: '여성의류 > 바지 32%',
    filePath: tmpFile,
    now: freshNow,
  });
  const userMap = new Map([['면바지', saved]]);
  const overrideRes = resolveKeywordMainCategory('면바지', { dominant: 'male', malePct: 71.9, femalePct: 28.1, source: 'api' }, { now: freshNow, userMap });
  assert.equal(overrideRes.source, 'user');
  assert.equal(overrideRes.primary, '남성의류 > 바지');
  assert.equal(overrideRes.percent, 68);
  assert.equal(overrideRes.badge, '검증');
  assert.equal(overrideRes.mismatchWarning, '');

  const inferredF = resolveKeywordMainCategory('라운드니트', { dominant: 'female', source: 'api' }, { now: freshNow });
  assert.equal(inferredF.source, 'inferred');
  assert.equal(inferredF.badge, '추정');
  assert.equal(inferredF.primary, '여성의류 > 니트/스웨터');

  const unknown = resolveKeywordMainCategory('오버핏', { dominant: 'unisex', source: 'api' }, { now: freshNow });
  assert.equal(unknown.source, 'none');
});

test('classifyGenderRatio: 여성 중심(>=65%) · 남성 중심(>=65%) · 남녀공용 판정', () => {
  assert.equal(classifyGenderRatio(86.3, 13.7).dominant, 'female');
  assert.equal(classifyGenderRatio(18.2, 81.8).dominant, 'male');
  assert.equal(classifyGenderRatio(52, 48).dominant, 'unisex');
  assert.equal(classifyGenderRatio(0, 0, '남자맨투맨').dominant, 'male');
});

test('parseInputKeywords: 쉼표·줄바꿈·중복 제거 및 최대 5개 제한', () => {
  const parsed = parseInputKeywords('크루넥 니트, 라운드니트\n크루넥니트 / 반집업니트, 가디건, 패딩, 코트');
  assert.deepEqual(parsed, ['크루넥니트', '라운드니트', '반집업니트', '가디건', '패딩']);
});

test('analyzeTrendPoints: 최근 2주 vs 이전 2주 상승·하락·유지 판정', () => {
  const rising = analyzeTrendPoints([
    { ratio: 20 }, { ratio: 22 }, { ratio: 24 }, { ratio: 25 },
    { ratio: 40 }, { ratio: 45 }, { ratio: 50 }, { ratio: 55 },
  ]);
  assert.equal(rising.hasClicks, true);
  assert.equal(rising.trendLabel, '급상승');
  assert.ok(rising.changePct >= 20);

  const empty = analyzeTrendPoints([]);
  assert.equal(empty.hasClicks, false);
});

test('lookupKeywords: 검색광고 조회수 + 쇼핑인사이트 2주 클릭 추세 통합 반환', async () => {
  const mockSearchAd = {
    queryRelated: async () => [
      { keyword: '크루넥니트', pc: 110, mobile: 500, total: 610, compIdx: '높음', plAvgDepth: 10, aveMobileCtr: 1.5, avePcCtr: 0.8, aveTotalClicks: 20 },
      { keyword: '라운드니트', pc: 600, mobile: 4000, total: 4600, compIdx: '높음', plAvgDepth: 10, aveMobileCtr: 2.1, avePcCtr: 1.2, aveTotalClicks: 110 },
      { keyword: '겨울라운드니트', pc: 150, mobile: 900, total: 1050, compIdx: '낮음', plAvgDepth: 3, aveMobileCtr: 2.8, avePcCtr: 1.6, aveTotalClicks: 40 },
    ],
  };
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      results: [
        { title: '크루넥니트', data: [{ ratio: 20 }, { ratio: 20 }, { ratio: 18 }, { ratio: 18 }] },
        { title: '라운드니트', data: [{ ratio: 30 }, { ratio: 30 }, { ratio: 50 }, { ratio: 55 }] },
      ],
    }),
  });

  const res = await lookupKeywords({
    keywords: '크루넥니트, 라운드니트',
    category: '50000169',
    searchAdCredentials: { customerId: '123456', apiLicense: '0100000000abcdef1234', secretKey: 'secret1234567890' },
    searchAdClient: mockSearchAd,
    naverCredentials: { clientId: 'hubId123', clientSecret: 'hubSec123' },
    fetchImpl: mockFetch,
  });

  assert.equal(res.usedShoppingInsight, true);
  assert.equal(res.exact[1].isTopVolume, true);
  assert.equal(res.exact[1].shopTrend.trendLabel, '급상승');
  assert.equal(res.related.length, 1);
  assert.equal(res.related[0].tier, 'golden');
});

test('fetchKeywordShoppingInsightDetail: 12개월 피크 월 · 성별 · 연령대 · 기기 비중 계산', async () => {
  const mockFetch = async (url) => {
    if (url.endsWith('/category/keywords')) {
      return {
        ok: true, status: 200,
        json: async () => ({
          results: [{
            data: [
              { period: '2026-01-01', ratio: 40 },
              { period: '2026-10-01', ratio: 100 },
              { period: '2026-11-01', ratio: 85 },
            ],
          }],
        }),
      };
    }
    if (url.endsWith('/keyword/gender')) {
      return {
        ok: true, status: 200,
        json: async () => ({ results: [{ data: [{ group: 'f', ratio: 70 }, { group: 'm', ratio: 30 }] }] }),
      };
    }
    if (url.endsWith('/keyword/age')) {
      return {
        ok: true, status: 200,
        json: async () => ({
          results: [{
            data: [
              { group: '20', ratio: 25 },
              { group: '30', ratio: 45 },
              { group: '40', ratio: 30 },
            ],
          }],
        }),
      };
    }
    return {
      ok: true, status: 200,
      json: async () => ({ results: [{ data: [{ group: 'mo', ratio: 82 }, { group: 'pc', ratio: 18 }] }] }),
    };
  };

  const detail = await fetchKeywordShoppingInsightDetail('라운드니트', {
    category: '50000167',
    naverCredentials: { clientId: 'hubId123', clientSecret: 'hubSec123' },
    fetchImpl: mockFetch,
  });
  assert.equal(detail.peakMonth.period, '2026-10');
  assert.equal(detail.gender.femalePct, 70);
  assert.equal(detail.topAge.code, '30');
  assert.equal(detail.device.mobilePct, 82);
});

test('parseCategoryDistributionText: 아이템스카우트·네이버 쇼핑 복사 텍스트에서 대표/2순위 카테고리·비율 자동 추출', () => {
  const inline = parseCategoryDistributionText('대표 카테고리\n패션의류 > 남성의류 > 니트/스웨터 (74.2%)\n패션의류 > 여성의류 > 니트/스웨터 (25.8%)');
  assert.equal(inline.ok, true);
  assert.equal(inline.primary, '남성의류 > 니트/스웨터');
  assert.equal(inline.percent, 74);
  assert.equal(inline.secondary, '여성의류 > 니트/스웨터 26%');

  const multiline = parseCategoryDistributionText('패션의류 > 여성의류 > 바지\n62%\n패션의류 > 남성의류 > 바지\n38%');
  assert.equal(multiline.ok, true);
  assert.equal(multiline.primary, '여성의류 > 바지');
  assert.equal(multiline.percent, 62);
  assert.equal(multiline.secondary, '남성의류 > 바지 38%');

  const unrelated = parseCategoryDistributionText('홈 > 마이페이지 > 주문내역 100%');
  assert.equal(unrelated.ok, false);
});

test('aggregateShopCategoryPaths & detectNaverShopBlockReason: 상위 상품 집계 및 보안문자/로그인 차단 감지', () => {
  const agg = aggregateShopCategoryPaths([
    '패션의류 > 남성의류 > 점퍼',
    '패션의류 > 남성의류 > 점퍼',
    '패션의류 > 남성의류 > 점퍼',
    '패션의류 > 여성의류 > 점퍼',
  ]);
  assert.equal(agg.ok, true);
  assert.equal(agg.primary, '남성의류 > 점퍼');
  assert.equal(agg.percent, 75);
  assert.equal(agg.secondary, '여성의류 > 점퍼 25%');

  assert.equal(detectNaverShopBlockReason('https://nid.naver.com/nidlogin.login', '로그인'), 'login');
  assert.equal(detectNaverShopBlockReason('https://search.shopping.naver.com/search/all?query=니트', '비정상적인 접근이 감지되어 자동입력 방지 문자를 입력해 주세요'), 'captcha');
  assert.equal(detectNaverShopBlockReason('https://search.shopping.naver.com/search/all?query=니트', '패션의류 > 남성의류 > 니트/스웨터'), '');

  const m = parseItemscoutKeywordMetrics('키워드\n크루넥니트\n총 상품수\n12,340\n경쟁강도\n20.23');
  assert.equal(m.itemCount, 12340);
  assert.equal(m.competitionRatio, 20.23);
});

test('public/keyword-finder.js 프론트엔드 구문 오류 없음', async () => {
  const js = await readFile(new URL('../public/keyword-finder.js', import.meta.url), 'utf8');
  assert.doesNotThrow(() => new vm.Script(js));
});
