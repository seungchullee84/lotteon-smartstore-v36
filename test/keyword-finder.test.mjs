import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { parseInputKeywords, lookupKeywords } from '../keyword-finder.mjs';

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

test('public/keyword-finder.js 프론트엔드 구문 오류 없음', async () => {
  const js = await readFile(new URL('../public/keyword-finder.js', import.meta.url), 'utf8');
  assert.doesNotThrow(() => new vm.Script(js));
});
