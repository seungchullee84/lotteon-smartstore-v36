import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import {
  SEASONAL_TAG_SEEDS,
  resolveHarvestSeeds,
  mergeLearnedNaverTags,
  loadLearnedNaverTagsSync,
  clearLearnedTagCache,
  isValidLearnedTag,
} from '../smartstore-tag-harvester.mjs';
import { matchResearchTags, loadTagResearch } from '../apparel-tag-research.mjs';
import { optimizeSmartstoreTagsSeo } from '../smartstore-seo.mjs';
import { publishable } from '../github-sync.mjs';
import { updatePath } from '../mybox-apply-update.mjs';

test('4계절+잡화 씨앗어 구성 및 비의류·홍보어 자동 차단', async () => {
  const allSeeds = resolveHarvestSeeds({ seasons: ['all'] });
  assert.ok(allSeeds.length >= 130, `씨앗어 부족: ${allSeeds.length}`);
  assert.ok(SEASONAL_TAG_SEEDS.spring.includes('트렌치코트'));
  assert.ok(SEASONAL_TAG_SEEDS.summer.includes('냉감바지'));
  assert.ok(SEASONAL_TAG_SEEDS.fall.includes('코듀로이팬츠'));
  assert.ok(SEASONAL_TAG_SEEDS.winter.includes('경량패딩'));
  assert.ok(SEASONAL_TAG_SEEDS.acc.includes('가죽벨트'));

  assert.equal(isValidLearnedTag('12345', '남자벨트'), true);
  assert.equal(isValidLearnedTag('12346', '무료배송'), false);
  assert.equal(isValidLearnedTag('12347', '정장구두'), false);
  assert.equal(isValidLearnedTag('12348', '기모슬랙스코디'), false);

  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'tag-harvest-'));
  try {
    const res1 = await mergeLearnedNaverTags([
      { id: '90001', name: '남자벨트', seed: '남자벨트' },
      { id: '90002', name: '가죽벨트', seed: '가죽벨트' },
      { id: '90003', name: '리버시블벨트', seed: '리버시블벨트' },
      { id: '90004', name: '무료배송', seed: '남자벨트' }, // 차단
      { id: '90001', name: '남자벨트', seed: '남자벨트' }, // 중복
    ], { dataRoot: tmpRoot, seeds: ['남자벨트', '가죽벨트'] });
    assert.equal(res1.added, 3);
    assert.equal(res1.totalLearned, 3);

    clearLearnedTagCache();
    const loaded = loadLearnedNaverTagsSync(tmpRoot);
    assert.equal(loaded.length, 3);
    assert.ok(loaded.some(t => t.id === '90003' && t.name === '리버시블벨트'));
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
    clearLearnedTagCache();
  }
});

test('실제 5785 사전 잠금해제·규칙 확장: 치노/면바지/옥스포드/5부버뮤다/트렌치/벨트 디테일 매칭', () => {
  const realIndex = loadTagResearch(undefined, { includeLearned: false });
  assert.ok(realIndex && realIndex.tags.length >= 5000);

  // 1) 남성 치노 면바지 (기존 누락되던 치노팬츠·면바지·테이퍼드핏 매칭)
  const chino = matchResearchTags({
    style: '114501',
    gender: '남성',
    rawName: '테이퍼드핏 치노 면바지',
    material: '면 98%, 폴리우레탄 2%',
    noticeVerified: true,
  }, realIndex).map(t => t.name);
  assert.ok(chino.includes('치노팬츠') || chino.includes('남자치노팬츠'), JSON.stringify(chino.slice(0, 15)));
  assert.ok(chino.includes('면바지') || chino.includes('남자면바지'), JSON.stringify(chino.slice(0, 15)));
  assert.ok(chino.includes('테이퍼드핏'), JSON.stringify(chino.slice(0, 20)));

  // 2) 봄/가을 옥스포드 셔츠
  const oxford = matchResearchTags({
    style: '045501',
    gender: '남성',
    rawName: '옥스포드 긴팔 셔츠',
    material: '면 100%',
    noticeVerified: true,
  }, realIndex).map(t => t.name);
  assert.ok(oxford.includes('옥스포드셔츠'), JSON.stringify(oxford.slice(0, 15)));

  // 3) 여름 5부 버뮤다 반바지
  const bermuda = matchResearchTags({
    style: '115505',
    gender: '남성',
    rawName: '코튼 5부 버뮤다 반바지',
    officialDescription: '여름 시즌 시원한 버뮤다 팬츠',
  }, realIndex).map(t => t.name);
  assert.ok(bermuda.includes('버뮤다팬츠') || bermuda.includes('5부반바지'), JSON.stringify(bermuda.slice(0, 15)));

  // 4) 남성 가죽 양면 벨트 (기존 0건 → 잡화 예외 + 학습 태그 매칭)
  const beltWithLearned = {
    ...realIndex,
    tags: [
      ...realIndex.tags,
      { id: '990001', name: '가죽벨트', decision: 'include', kind: 'garment', conflict: false },
      { id: '990002', name: '남자벨트', decision: 'include', kind: 'garment', conflict: false },
    ],
  };
  const belt = matchResearchTags({
    style: '134600',
    gender: '남성',
    rawName: '소가죽 양면 리버시블 핀버클 캐주얼 벨트',
  }, beltWithLearned).map(t => t.name);
  assert.ok(belt.includes('캐주얼벨트'), JSON.stringify(belt));
  assert.ok(belt.includes('가죽벨트'), JSON.stringify(belt));
  assert.ok(!belt.some(n => /구두|신발|가방/.test(n)));
});

test('황금 태그 10개 다양성 가드(성별 변형 과밀 방지) 및 매장 SALES 가중치 반영', async () => {
  const realIndex = loadTagResearch(undefined, { includeLearned: false });
  const storeMap = new Map([
    ['여성경량패딩', { keyword: '여성경량패딩', display: '여성 경량패딩', orders: 120, clicks: 3000, revenue: 5000000 }],
    ['누빔패딩', { keyword: '누빔패딩', display: '누빔 패딩', orders: 45, clicks: 900, revenue: 2100000 }],
  ]);
  const res = await optimizeSmartstoreTagsSeo({
    style: '375908',
    gender: '여성',
    rawName: 'CLOUD LIGHT 경량 퀼팅 패딩 자켓',
    name: '지오다노 여성 경량 퀼팅 패딩 자켓 겨울 무지 375908',
    officialDescription: '가벼운 퀼팅 누빔 겨울 아우터 하이넥 패딩',
  }, {
    tagIndex: realIndex,
    storeConversionMap: storeMap,
  });
  assert.equal(res.tags.length, 10);
  // 동일 어근(성별 제거) 3개 이상 중복이 없어야 함 (충분한 후보가 있을 때)
  const stems = new Map();
  for (const t of res.tags) {
    const st = t.name.replace(/^(?:남성용|남자용|여성용|여자용|남성|남자|여성|여자)/, '');
    stems.set(st, (stems.get(st) || 0) + 1);
  }
  const maxSameStem = Math.max(...stems.values());
  assert.ok(maxSameStem <= 2, `중복 어근 과다: ${JSON.stringify([...stems.entries()])}`);
  assert.ok(res.tags.some(t => t.name === '누빔패딩' || t.name === '여성경량패딩'));
});

test('태그 확장 학습 모듈 배포 화이트리스트 및 로컬 학습 파일 제외 확인', () => {
  assert.equal(publishable('smartstore-tag-harvester.mjs'), true);
  assert.equal(publishable('public/smartstore-tag-harvest.js'), true);
  assert.equal(updatePath('smartstore-tag-harvester.mjs'), true);
  assert.equal(updatePath('public/smartstore-tag-harvest.js'), true);
  assert.equal(publishable('data/learned-naver-tags.json'), false);
  assert.equal(updatePath('data/learned-naver-tags.json'), false);
});
