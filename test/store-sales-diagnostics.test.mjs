import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import {
  extractStyleFromProductName,
  resolveStyleWithKnownCatalog,
  collectKnownSixDigitStyles,
  analyzeSalesRows,
  createStoreSalesDiagnostics,
  buildSalesRevisionPackage,
} from '../store-sales-diagnostics.mjs';
import { createStoreConversionStore, parseMetricNumber } from '../store-conversion-learning.mjs';
import { publishable } from '../github-sync.mjs';
import { updatePath } from '../mybox-apply-update.mjs';

test('지수 표기 숫자(2.8356632E8) 파싱 및 품번 추출(6자리/남성5자리/여성5자리/4자리/연도차단)', () => {
  assert.equal(parseMetricNumber('2.8356632E8'), 283566320);
  assert.equal(parseMetricNumber('4.642312E7'), 46423120);
  assert.equal(parseMetricNumber('-'), 0);

  assert.deepEqual(extractStyleFromProductName('지오다노 여성조끼 오리털 경량 베스트 374912'), {
    style: '374912',
    styleExact: true,
    styleHint: '374912',
    inferredStyle: '374912',
  });
  assert.deepEqual(extractStyleFromProductName('지오다노 맨투맨 남자 긴팔 기모 티셔츠 26980'), {
    style: '',
    styleExact: false,
    styleHint: '26980',
    inferredStyle: '026980',
  });
  assert.deepEqual(extractStyleFromProductName('지오다노 경량패딩 여성 퀼팅 어니언 점퍼 75908'), {
    style: '',
    styleExact: false,
    styleHint: '75908',
    inferredStyle: '375908',
  });
  assert.deepEqual(extractStyleFromProductName('지오다노 남자 벨트 소가죽 허리띠 4600'), {
    style: '',
    styleExact: false,
    styleHint: '4600',
    inferredStyle: '',
  });
  assert.deepEqual(extractStyleFromProductName('지오다노 2026 신상 남자 반팔 티셔츠'), {
    style: '',
    styleExact: false,
    styleHint: '',
    inferredStyle: '',
  });
});

test('SALES 일자별 집계 · 4분면 분류 · 최근 14일 급락 · 비시즌 힌트 · 순판매 키워드 학습', async () => {
  const header = [
    '날짜', '채널상품명', '채널상품번호', '대 카테고리', '중 카테고리', '소 카테고리', '세부 카테고리',
    '상품결제건수', '환불건수', '판매금액(총)', '판매금액(순)', '환불금액', '방문수', '구매전환율',
  ];
  const rows = [
    header,
    // 전체 합계 행 (지수 표기 포함) — 상품 집계에서 제외되고 공식 요약에 반영됨
    ['2026-11-01~2026-12-15', '전체', '전체', '전체', '전체', '전체', '전체', '500', '50', '1.5E7', '1.35E7', '1.5E6', '10000', '5.0'],
    ['2026-12-15', '전체', '전체', '전체', '전체', '전체', '전체', '20', '2', '600000', '540000', '60000', '400', '5.0'],
  ];

  // 45일치 시계열 생성 (2026-11-01 ~ 2026-12-15)
  const start = Date.UTC(2026, 10, 1);
  for (let d = 0; d < 45; d++) {
    const iso = new Date(start + d * 86400000).toISOString().slice(0, 10);
    const isRecent14 = d >= 31;

    // 1) 효자 보호 상품 (고방문 + 고전환 + 저환불, 단 최근 14일 급락!)
    const p1Visits = isRecent14 ? 15 : 40;
    const p1Orders = isRecent14 ? 2 : 5;
    rows.push([iso, '지오다노 맨투맨 남자 긴팔 기모 티셔츠 26980', '1001', '패션의류', '남성의류', '티셔츠', '-', String(p1Orders), '0', String(p1Orders * 20000), String(p1Orders * 20000), '0', String(p1Visits), '12.5']);

    // 2) 상세·환불 점검 상품 (고방문 + 저전환 + 겨울철 '가을' 비시즌어)
    rows.push([iso, '지오다노 남자 가디건 가을 풀 집업니트 5507', '1002', '패션의류', '남성의류', '카디건', '-', d % 5 === 0 ? '1' : '0', '0', d % 5 === 0 ? '30000' : '0', d % 5 === 0 ? '30000' : '0', '0', '20', '1.0']);

    // 3) SEO 확장 1순위 (저방문 + 고전환 + 저환불)
    if (d < 10) {
      rows.push([iso, '지오다노 남자 겨울 트레이닝 조거 기모바지 016956', '1003', '패션의류', '남성의류', '바지', '-', '1', '0', '35000', '35000', '0', '10', '10.0']);
    }

    // 4) 환불율 높은 점검 상품 (환불 40%)
    if (d < 10) {
      rows.push([iso, '지오다노 여성 슬랙스 와이드 팬츠 351234', '1004', '패션의류', '여성의류', '바지', '-', '1', d < 4 ? '1' : '0', '40000', d < 4 ? '0' : '40000', d < 4 ? '40000' : '0', '15', '6.7']);
    }
  }

  const analyzed = analyzeSalesRows(rows, { filename: 'sales_test.xlsx' });
  assert.equal(analyzed.summary.productCount, 4);
  assert.equal(analyzed.summary.totalGrossSales, 15000000);
  assert.equal(analyzed.summary.totalNetSales, 13500000);
  assert.equal(analyzed.summary.avgCvr, 5);
  assert.equal(analyzed.period.totalDays, 45);
  assert.equal(analyzed.period.canComputeTrend, true);

  assert.ok(analyzed.buckets.protect.some(p => p.channelProductId === '1001'), '효자 보호 분류');
  assert.ok(analyzed.buckets.dropping.some(p => p.channelProductId === '1001' && p.dropPct >= 50), '최근 14일 급락 감지');
  assert.ok(analyzed.buckets.expand.some(p => p.channelProductId === '1003' && p.style === '016956'), 'SEO 확장 1순위 분류');

  const inspectFall = analyzed.buckets.inspect.find(p => p.channelProductId === '1002');
  assert.ok(inspectFall, '저전환 상품 점검 분류');
  assert.ok(inspectFall.hints.some(h => h.includes('비시즌어(가을)')), JSON.stringify(inspectFall.hints));

  const inspectRefund = analyzed.buckets.inspect.find(p => p.channelProductId === '1004');
  assert.ok(inspectRefund, '고환불 상품 점검 분류');
  assert.ok(inspectRefund.hints.some(h => h.includes('환불율 40%')), JSON.stringify(inspectRefund.hints));

  // 순판매 키워드 학습 연동 + 파일 영속화 + 중복 방지 + 검색어 CSV 자동 라우팅
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'sales-diag-'));
  try {
    const kwStore = createStoreConversionStore({ dataRoot: tmpRoot });
    const diagStore = createStoreSalesDiagnostics({ dataRoot: tmpRoot, storeConversionStore: kwStore });

    const csvText = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const res1 = await diagStore.importFileBuffer(Buffer.from(csvText, 'utf8'), { filename: 'sales_test.csv' });
    assert.equal(res1.kind, 'sales-diagnostics');
    assert.equal(res1.duplicate, false);
    assert.ok(res1.storeLearningSummary.totalKeywords >= 3, '순판매 키워드 자동 학습');

    // 동일 파일 재업로드 시 키워드 중복 누적 방지
    const kwCountBefore = res1.storeLearningSummary.totalKeywords;
    const res2 = await diagStore.importFileBuffer(Buffer.from(csvText, 'utf8'), { filename: 'sales_test.csv' });
    assert.equal(res2.duplicate, true);
    assert.equal(res2.storeLearningSummary.totalKeywords, kwCountBefore);

    // 검색어 엑셀을 업로드하면 자동으로 검색어 학습기로 라우팅
    const searchCsv = Buffer.from('유입검색어,유입수,결제수,결제금액\n남자 린넨 반팔 셔츠,150,10,490000\n', 'utf8');
    const resKw = await diagStore.importFileBuffer(searchCsv, { filename: 'keywords.csv' });
    assert.equal(resKw.kind, 'search-keywords');
    assert.equal(resKw.duplicate, false);
    assert.ok(resKw.storeLearningSummary.totalKeywords > kwCountBefore);

    // 영속화 복원 확인
    const diagStore2 = createStoreSalesDiagnostics({ dataRoot: tmpRoot, storeConversionStore: kwStore });
    const loaded = await diagStore2.getState();
    assert.equal(loaded.hasData, true);
    assert.equal(loaded.diagnostics.summary.productCount, 4);

    // 초기화 검증
    const cleared = await diagStore2.clear({ clearKeywords: true });
    assert.equal(cleared.hasData, false);
    assert.equal(cleared.storeLearningSummary.totalKeywords, 0);
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
});

test('배포 화이트리스트 및 로컬 매출 데이터 제외 보안 확인', () => {
  assert.equal(publishable('store-sales-diagnostics.mjs'), true);
  assert.equal(publishable('public/sales-diagnostics.js'), true);
  assert.equal(updatePath('store-sales-diagnostics.mjs'), true);
  assert.equal(updatePath('public/sales-diagnostics.js'), true);

  // 내부 매출/실적 JSON은 GitHub 및 Google Drive 배포에서 절대 제외
  assert.equal(publishable('data/store-sales-diagnostics.json'), false);
  assert.equal(publishable('data/store-conversion-keywords.json'), false);
  assert.equal(updatePath('data/store-sales-diagnostics.json'), false);
  assert.equal(updatePath('data/store-conversion-keywords.json'), false);
});

test('로컬 6자리 품번 카탈로그 매칭: 앞 1~2자리 축약 품번 자동 확정 및 성별 분기', async () => {
  const known = new Set(['375908', '416972', '026980', '016926', '316926', '134600']);

  // 1) 여성 5자리(41xxxx) 단일 매칭 — 성별 추정(3xxxx) 대신 실제 로컬 기록(416972)으로 정확 확정
  const r41 = resolveStyleWithKnownCatalog(
    extractStyleFromProductName('지오다노 여성 와이드 슬랙스 16972'),
    '지오다노 여성 와이드 슬랙스 16972',
    known,
  );
  assert.equal(r41.style, '416972');
  assert.equal(r41.styleExact, true);
  assert.equal(r41.styleMatchSource, 'local-catalog');

  // 2) 4자리 단축(4600) 단일 매칭 → 134600 확정
  const r4600 = resolveStyleWithKnownCatalog(
    extractStyleFromProductName('지오다노 남자 양면 벨트 허리띠 4600'),
    '지오다노 남자 양면 벨트 허리띠 4600',
    known,
  );
  assert.equal(r4600.style, '134600');
  assert.equal(r4600.styleExact, true);
  assert.equal(r4600.styleMatchSource, 'local-catalog');

  // 3) 4자리 복수 후보(016926 vs 316926) — 상품명 성별 단서로 1개 확정
  const rMen = resolveStyleWithKnownCatalog(
    extractStyleFromProductName('지오다노 남자바지 기모 치노팬츠 6926'),
    '지오다노 남자바지 기모 치노팬츠 6926',
    known,
  );
  assert.equal(rMen.style, '016926');
  assert.equal(rMen.styleExact, true);
  assert.equal(rMen.styleMatchSource, 'local-catalog');

  // 4) 실제 dataRoot + 사진 폴더에서 6자리 품번 자동 수집
  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'sales-known-'));
  const photoDir = path.join(tmpRoot, 'photos');
  try {
    await mkdir(path.join(tmpRoot, '375908-2026-12-18'), { recursive: true });
    await mkdir(path.join(tmpRoot, 'smartstore-details', '416972'), { recursive: true });
    await writeFile(path.join(tmpRoot, 'product-edits.json'), JSON.stringify({ '026980': { name: 'x' } }), 'utf8');
    await mkdir(path.join(photoDir, '016956 기모조거'), { recursive: true });

    const collected = await collectKnownSixDigitStyles({ dataRoot: tmpRoot, photoParents: [photoDir] });
    assert.ok(collected.has('375908'));
    assert.ok(collected.has('416972'));
    assert.ok(collected.has('026980'));
    assert.ok(collected.has('016956'));
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
});

test('수정본 패키지 생성: Before/After 22자 비교 · 태그 · 상세 SEO · 효자 보호 경고 · 체크리스트', () => {
  const pkg = buildSalesRevisionPackage(
    { style: '375908', rawName: 'CLOUD LIGHT 경량 패딩 자켓', gender: '여성', consumerPrice: 59800 },
    {
      currentName: '지오다노 경량패딩 여성 퀼팅 어니언 점퍼 75908',
      quadrant: 'inspect',
      metrics: { visits: 19708, orders: 295, netOrders: 231, cvr: 1.5, refundRate: 26.2, netSales: 12330000, isDropping: true, dropPct: 45 },
      titleResult: {
        title: '지오다노 여자 경량패딩 퀼팅 어니언 점퍼 겨울 375908',
        source: '네이버 실측 + 매장 학습',
        proposals: [
          { id: 'p1', label: '1안 정석', title: '지오다노 여자 경량패딩 퀼팅 어니언 점퍼 겨울 375908', reason: '핵심어 집중' },
          { id: 'p2', label: '2안 실전확장', title: '지오다노 여성 경량 패딩 퀼팅 겨울 점퍼 아우터 375908', reason: '보조어 확장' },
        ],
      },
      tagsResult: {
        tags: [{ id: '1', name: '여자경량패딩' }, { id: '2', name: '퀼팅점퍼' }],
        source: '공식 사전',
      },
      topText: '지오다노 여성 경량패딩 누빔 아우터\n겨울철 다양하게 매치하기 좋은 패딩입니다.',
      bottomText: '■ 상품 핵심 포인트\n가볍고 보온성이 우수한 퀼팅 패딩',
      dataSource: 'cache',
    },
  );
  assert.equal(pkg.style, '375908');
  assert.equal(pkg.protectTitleWarning, '');
  assert.ok(pkg.before.issues.some(i => i.includes('375908')), JSON.stringify(pkg.before.issues));
  assert.equal(pkg.titleRecommendation.proposals.length, 2);
  assert.equal([...pkg.titleRecommendation.proposals[0].head22].length, 22);
  assert.equal(pkg.tagsRecommendation.copyText, '여자경량패딩, 퀼팅점퍼');
  assert.ok(pkg.seoTextRecommendation.totalChars > 30);
  assert.ok(pkg.checklist.some(c => c.includes('환불율 26.2%')));
  assert.ok(pkg.checklist.some(c => c.includes('-45%')));

  const protectPkg = buildSalesRevisionPackage(
    { style: '026980', rawName: '기모 맨투맨', gender: '남성' },
    { currentName: '지오다노 맨투맨 남자 긴팔 기모 티셔츠 26980', quadrant: 'protect' },
  );
  assert.ok(protectPkg.protectTitleWarning.includes('효자 보호'));
});

test('엑셀 내부 성별·카테고리 안전 상호매칭 및 수동 원번호 연결(영속 저장·오매칭 차단)', async () => {
  const excelCatalog = [
    { style: '134600', gender: 'men', categoryGroup: 'belt' },
    { style: '345902', gender: 'women', categoryGroup: 'shirt' },
    { style: '075915', gender: 'men', categoryGroup: 'outer' },
  ];

  // 1) 같은 성별 + 같은 카테고리(벨트): 4600 → 134600 안전 확정 매칭
  const belt = resolveStyleWithKnownCatalog(
    extractStyleFromProductName('지오다노 남자 리버시블 양면 벨트 소가죽 핀버클 남성 허리띠 4600'),
    '지오다노 남자 리버시블 양면 벨트 소가죽 핀버클 남성 허리띠 4600',
    null,
    { category: '벨트 > 남성벨트 > 정장벨트', excelCatalog },
  );
  assert.equal(belt.style, '134600');
  assert.equal(belt.styleExact, true);
  assert.equal(belt.styleMatchSource, 'excel-catalog');

  // 2) 다른 성별(남자 45902 vs 여자 345902): 오매칭 차단
  const shirt = resolveStyleWithKnownCatalog(
    extractStyleFromProductName('지오다노 셔츠 옥스포드 남자 긴팔 남방 45902'),
    '지오다노 셔츠 옥스포드 남자 긴팔 남방 45902',
    new Set(['345902']),
    { category: '남성의류 > 셔츠', excelCatalog },
  );
  assert.equal(shirt.styleExact, false);
  assert.notEqual(shirt.style, '345902');

  // 3) 다른 카테고리(바지 5915 vs 아우터 075915): 오매칭 차단
  const pants = resolveStyleWithKnownCatalog(
    extractStyleFromProductName('지오다노 슬랙스 겨울 기모 남자바지 5915'),
    '지오다노 슬랙스 겨울 기모 남자바지 5915',
    null,
    { category: '남성의류 > 바지', excelCatalog },
  );
  assert.equal(pants.styleExact, false);
  assert.notEqual(pants.style, '075915');

  // 4) 수동 원번호 연결 영속 저장 및 보안 제외 확인
  assert.equal(publishable('data/sales-style-aliases.json'), false);
  assert.equal(updatePath('data/sales-style-aliases.json'), false);

  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'sales-alias-'));
  try {
    const store = createStoreSalesDiagnostics({ dataRoot: tmpRoot, photoParents: [] });
    const csv = Buffer.from(
      '날짜,채널상품명,채널상품번호,중 카테고리,소 카테고리,상품결제건수,환불건수,판매금액(총),판매금액(순),방문수\n'
      + '2026-12-10,지오다노 남자 양면 벨트 4600,9991,벨트,남성벨트,10,0,200000,200000,100\n',
      'utf8',
    );
    await store.importFileBuffer(csv, { filename: 'alias.csv' });
    const updated = await store.setStyleAlias({
      channelProductId: '9991',
      styleHint: '4600',
      name: '지오다노 남자 양면 벨트 4600',
      category: '벨트 > 남성벨트',
      style: '134600',
    });
    const allItems = Object.values(updated.diagnostics.buckets).flat();
    assert.ok(allItems.some(p => p.channelProductId === '9991' && p.style === '134600' && p.styleMatchSource === 'user-alias'));

    // 재인스턴스화 후에도 연결 유지
    const store2 = createStoreSalesDiagnostics({ dataRoot: tmpRoot, photoParents: [] });
    const reloaded = await store2.getState();
    const all2 = Object.values(reloaded.diagnostics.buckets).flat();
    assert.ok(all2.some(p => p.channelProductId === '9991' && p.style === '134600' && p.styleMatchSource === 'user-alias'));
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
});

test('수정 완료 숨김 · 완료 탭 이동 · 다음 기간 엑셀 업로드 시 수정 전/후 전환율 자동 비교', async () => {
  assert.equal(publishable('data/sales-revision-done.json'), false);
  assert.equal(updatePath('data/sales-revision-done.json'), false);

  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'sales-done-'));
  try {
    const store = createStoreSalesDiagnostics({ dataRoot: tmpRoot, photoParents: [] });
    const csv1 = Buffer.from(
      '날짜,채널상품명,채널상품번호,중 카테고리,소 카테고리,상품결제건수,환불건수,판매금액(총),판매금액(순),방문수\n'
      + '2026-11-01~2026-11-30,전체,전체,전체,전체,100,10,3000000,2700000,2000\n'
      + '2026-11-15,지오다노 경량패딩 여성 퀼팅 점퍼 375908,5001,여성의류,아우터,10,3,500000,350000,500\n',
      'utf8',
    );
    await store.importFileBuffer(csv1, { filename: 'nov.csv' });

    // 1) 수정 완료 처리 → 미완료 건수 0, 완료 탭 1건
    const afterDone = await store.setRevisionDone({
      done: true,
      channelProductId: '5001',
      style: '375908',
      name: '지오다노 경량패딩 여성 퀼팅 점퍼 375908',
      updatedTitle: '지오다노 여성 경량 퀼팅 패딩 자켓 겨울 무지 375908',
      metrics: { visits: 500, orders: 10, netOrders: 7, cvr: 2.0, refundRate: 30.0, netSales: 350000 },
      periodLabel: '2026-11-01~2026-11-30',
    });
    assert.equal(afterDone.diagnostics.summary.doneCount, 1);
    assert.equal(afterDone.diagnostics.summary.pendingCounts.inspect, 0);
    assert.equal(afterDone.diagnostics.buckets.done.length, 1);
    assert.equal(afterDone.diagnostics.buckets.done[0].revisionCompare, null);

    // 2) 다음 기간(12월) 새 엑셀 업로드 → 전환율 2.0% → 4.0% (+2.0%p), 환불율 30% → 10% (-20%p) 자동 비교
    const csv2 = Buffer.from(
      '날짜,채널상품명,채널상품번호,중 카테고리,소 카테고리,상품결제건수,환불건수,판매금액(총),판매금액(순),방문수\n'
      + '2026-12-01~2026-12-30,전체,전체,전체,전체,150,15,4500000,4050000,2000\n'
      + '2026-12-15,지오다노 여성 경량 퀼팅 패딩 자켓 겨울 무지 375908,5001,여성의류,아우터,20,2,1000000,900000,500\n',
      'utf8',
    );
    const afterNewExcel = await store.importFileBuffer(csv2, { filename: 'dec.csv' });
    const doneEntry = afterNewExcel.diagnostics.buckets.done.find(p => p.channelProductId === '5001');
    assert.ok(doneEntry);
    assert.ok(doneEntry.revisionCompare, '새 기간 엑셀에서 전/후 비교 자동 생성');
    assert.equal(doneEntry.revisionCompare.beforeCvr, 2);
    assert.equal(doneEntry.revisionCompare.afterCvr, 4);
    assert.equal(doneEntry.revisionCompare.cvrDelta, 2);
    assert.equal(doneEntry.revisionCompare.refundDelta, -20);

    // 3) 미완료로 되돌리기
    const undone = await store.setRevisionDone({ done: false, channelProductId: '5001', style: '375908' });
    assert.equal(undone.diagnostics.summary.doneCount, 0);
  } finally {
    await rm(tmpRoot, { recursive: true, force: true });
  }
});
