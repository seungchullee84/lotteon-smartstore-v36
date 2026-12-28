import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { load } from 'cheerio';
import {
  defaultSizeGuide,
  resolveSizeGuide,
  saveSizeGuideConfig,
  readStaffProfiles,
  saveStaffProfiles,
  sizeGuideSection,
  isApparelSizeGuideEligible,
  STAFF_FIT_NOTES_BY_FIT,
  STAFF_FIT_NOTES_BY_KIND,
  STAFF_SEASON_NOTES_BY_KIND,
} from '../smartstore-size-guide.mjs';
import { buildSmartstoreDetail } from '../smartstore-detail.mjs';

test('의류 성별·품목·보유 사이즈에 맞춰 A안 체형별 추천 가이드를 자동 생성하고 잡화·단일사이즈는 자동 숨김한다', () => {
  const menTop = {
    style: '026980',
    sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=1',
    gender: '남성',
    rawName: '남성 기모 테리 맨투맨',
    sizes: ['S', 'M', 'L', 'XL'],
    images: { detail: 'https://www.giordano.co.kr/detail.jpg' },
    colors: ['20블랙'],
  };
  const g1 = defaultSizeGuide(menTop);
  assert.equal(g1.eligible, true);
  assert.equal(g1.enabled, true);
  assert.equal(g1.fitFeel, 'regular');
  assert.deepEqual(g1.rows.map(r => r.size), ['S', 'M', 'L', 'XL']);
  assert.match(g1.rows[2].usual, /100~105/);
  assert.match(g1.rows[2].body, /cm.*kg/);

  const womenOuter = {
    style: '375908',
    gender: '여성',
    rawName: '여성 오버핏 경량 패딩 자켓',
    sizes: ['XS', 'S', 'M', 'L'],
  };
  const g2 = defaultSizeGuide(womenOuter);
  assert.equal(g2.fitFeel, 'loose');
  assert.match(g2.rows[1].usual, /55/);

  const menPants = {
    style: '115915',
    gender: '남성',
    rawName: '남성 슬림핏 테이퍼드 슬랙스',
    sizes: ['28', '30', '32', '34'],
  };
  const g3 = defaultSizeGuide(menPants);
  assert.equal(g3.kind, 'bottom');
  assert.equal(g3.fitFeel, 'slim');
  assert.equal(g3.usualHeader, '평소 허리');
  assert.match(g3.rows[2].usual, /32인치/);

  const belt = { style: '991234', gender: '남성', rawName: '남성 소가죽 벨트', sizes: ['S', 'M', 'L'] };
  assert.equal(isApparelSizeGuideEligible(belt), false);
  assert.equal(defaultSizeGuide(belt).enabled, false);
  assert.equal(sizeGuideSection(belt), '');

  const freeSize = { style: '991235', gender: '여성', rawName: '여성 니트 스웨터', sizes: ['FREE'] };
  assert.equal(isApparelSizeGuideEligible(freeSize), false);
  assert.equal(defaultSizeGuide(freeSize).enabled, false);
});

test('품번별 사이즈 가이드 수정·OFF·초기화가 저장되고 다른 출처에는 재사용되지 않는다', async () => {
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'size-guide-'));
  try {
    const product = {
      style: '026980',
      sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=a',
      gender: '남성',
      rawName: '남성 테리 맨투맨',
      sizes: ['S', 'M', 'L', 'XL'],
    };
    const saved = await saveSizeGuideConfig(product, dataRoot, {
      enabled: true,
      season: 'summer',
      fitFeel: 'loose',
      usualHeader: '추천 호수',
      mannequinNote: '남성 상의 · XL 사이즈 착용',
      rows: [{ size: 'L', usual: '105 추천', body: '176~184cm · 78~88kg' }],
      managerTip: '여유 있게 입기 좋은 핏입니다.',
    });
    assert.equal(saved.customized, true);
    assert.equal(saved.season, 'summer');
    assert.equal(saved.fitFeel, 'loose');
    assert.equal(saved.usualHeader, '추천 호수');
    assert.equal(saved.mannequinNote, '남성 상의 · XL 사이즈 착용');

    const loaded = await resolveSizeGuide(product, dataRoot);
    assert.equal(loaded.customized, true);
    assert.equal(loaded.season, 'summer');
    assert.equal(loaded.fitFeel, 'loose');
    assert.equal(loaded.usualHeader, '추천 호수');
    assert.equal(loaded.mannequinNote, '남성 상의 · XL 사이즈 착용');
    assert.equal(loaded.rows[0].usual, '105 추천');
    assert.equal(loaded.managerTip, '여유 있게 입기 좋은 핏입니다.');
    const rendered = sizeGuideSection({ ...product, smartstoreDetail: { sizeGuide: loaded } }, { mannequinNote: '기본값' });
    assert.match(rendered, /남성 상의 · XL 사이즈 착용/);
    assert.match(rendered, /추천 호수/);

    const noMannequin = await saveSizeGuideConfig(product, dataRoot, { enabled: true, mannequinNote: '' });
    assert.doesNotMatch(sizeGuideSection({ ...product, smartstoreDetail: { sizeGuide: noMannequin } }, { mannequinNote: '기본값' }), /data-size-guide-mannequin/);

    const otherUrl = await resolveSizeGuide({ ...product, sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=b' }, dataRoot);
    assert.equal(otherUrl.customized, false);

    const hidden = await saveSizeGuideConfig(product, dataRoot, { enabled: false });
    assert.equal(hidden.enabled, false);
    assert.equal(sizeGuideSection({ ...product, smartstoreDetail: { sizeGuide: hidden } }), '');

    const reset = await saveSizeGuideConfig(product, dataRoot, { reset: true });
    assert.equal(reset.customized, false);
    assert.equal(reset.enabled, true);
  } finally {
    await rm(dataRoot, { recursive: true, force: true });
  }
});

test('템플릿 1·2 모두 색상별 사진 아래, 당일출고 바 바로 위에 사이즈 추천 가이드가 표시된다', () => {
  const base = {
    style: '026980',
    sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=1',
    gender: '남성',
    name: '남성 테리 맨투맨 026980',
    rawName: '남성 테리 맨투맨',
    colors: ['20블랙'],
    sizes: ['S', 'M', 'L', 'XL'],
    images: { detail: 'https://www.giordano.co.kr/detail.jpg' },
    colorImages: { '20블랙': ['https://www.giordano.co.kr/b.jpg'] },
    smartstoreDetail: {
      style: '026980',
      colorImages: { '20블랙': ['https://www.giordano.co.kr/b.jpg'] },
      sellingPoints: [{ title: '부드러운 면 원단', description: '부드러운 면 원단을 사용했어요.', evidence: '부드러운 면 원단을 사용했습니다.' }],
    },
  };
  for (const detailTemplate of [1, 2]) {
    const html = buildSmartstoreDetail({ ...base, detailTemplate }).html;
    const $ = load(html);
    assert.equal($('[data-size-guide]').length, 1);
    assert.equal($('[data-size-guide] tbody tr').length, 4);
    assert.match($('[data-size-guide]').text(), /체형별 사이즈 추천/);
    assert.equal($('[data-size-guide-tip]').length, 0, '기본 상태에서는 매니저 한마디 박스를 크게 표시하지 않아야 합니다');
    assert.ok(html.indexOf('id="smartstore-color-0"') < html.indexOf('data-size-guide'));
    assert.ok(html.indexOf('data-size-guide') < html.indexOf('data-official-detail'));
    assert.ok(html.indexOf('data-official-detail') < html.indexOf('<section data-shipping-promo'), '주 7일 당일출고 안내는 공식 상세(INFORMATION) 아래에 배치되어야 합니다');
  }
  for (const kind of ['top', 'outer', 'bottom', 'bottom_straight', 'bottom_wide', 'bottom_slim']) {
    for (const fit of ['slim', 'regular', 'loose']) {
      assert.ok(STAFF_FIT_NOTES_BY_KIND[kind][fit].length >= 8, `${kind}/${fit} 멘트는 8종 이상이어야 합니다`);
    }
  }
  const bottomAll = ['bottom_straight', 'bottom_wide', 'bottom_slim']
    .flatMap(k => Object.values(STAFF_FIT_NOTES_BY_KIND[k]).flat())
    .map(x => x.text).join('\n');
  assert.equal(/어깨|소매|암홀/.test(bottomAll), false, '하의·바지 멘트에는 상의 표현(어깨·소매·암홀)이 없어야 합니다');
  assert.match(bottomAll, /허리|허벅지|밑단/);
  const wideAll = Object.values(STAFF_FIT_NOTES_BY_KIND.bottom_wide).flat().map(x => x.text).join('\n');
  assert.match(wideAll, /와이드/);
  assert.equal(/종아리 라인이 슬림하게/.test(wideAll), false, '와이드 바지 멘트에 슬림 종아리 표현이 없어야 합니다');
});

test('바지 상품은 스트레이트·와이드·슬림 핏 스타일을 구별해 자동 교정하고 수기 멘트는 보존된다', async () => {
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'bottom-note-align-'));
  try {
    const straightPants = {
      style: '416965',
      sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=416965',
      gender: '여성',
      name: '여성 스트레이트 코듀로이 팬츠 416965',
      sizes: ['25', '26', '27', '28'],
    };
    const saved = await saveSizeGuideConfig(straightPants, dataRoot, {
      enabled: true,
      fitFeel: 'slim',
      staffReviews: [
        { id: 'male-manager', label: '남매니저', gender: 'men', height: '175', weight: '77', usual: '32인치', wornSize: '28', note: '어깨와 품이 정사이즈로 깔끔하게 떨어져 평소 호수 그대로 추천드려요.', enabled: true },
        { id: 'female-staff-1', label: '여직원 1', gender: 'women', height: '162', weight: '51', usual: '26인치', wornSize: '26', note: '허벅지와 종아리 라인이 슬림하게 잡히는 핏이라 여유 있게 입으시려면 한 치수 업 추천드려요.', enabled: true },
        { id: 'female-staff-2', label: '여직원 2', gender: 'women', height: '165', weight: '58', usual: '27인치', wornSize: '27', note: '발목까지 딱 떨어지는 기장이라 단화랑 잘 어울려요.', enabled: true },
      ],
    });
    assert.equal(saved.kind, 'bottom');
    assert.equal(saved.bottomStyle, 'straight');
    assert.deepEqual(saved.staffReviews.map((s) => s.label), ['여직원 1', '여직원 2'], '여성 바지에는 남자 스태프가 자동 제외되어야 합니다');
    assert.ok(STAFF_FIT_NOTES_BY_KIND.bottom_straight.slim.some((p) => p.text === saved.staffReviews[0].note), '스트레이트 바지에 저장된 슬림·테이퍼드 프리셋도 스트레이트 전용으로 교정되어야 합니다');
    assert.equal(saved.staffReviews[1].note, '발목까지 딱 떨어지는 기장이라 단화랑 잘 어울려요.');

    const menTop = {
      style: '026980',
      sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=026980',
      gender: '남성',
      name: '남성 테리 맨투맨 026980',
      sizes: ['S', 'M', 'L', 'XL'],
    };
    const menSaved = await saveSizeGuideConfig(menTop, dataRoot, {
      enabled: true,
      fitFeel: 'regular',
      staffReviews: [
        { id: 'male-manager', label: '남매니저', gender: 'men', height: '175', weight: '77', usual: '100', wornSize: 'L', note: '어깨와 품이 정사이즈로 깔끔하게 떨어져 평소 호수 그대로 추천드려요.', enabled: true },
        { id: 'female-staff-1', label: '여직원 1', gender: 'women', height: '162', weight: '51', usual: '55', wornSize: 'S', note: '부담 없는 스탠다드 핏이라 평소 입으시는 사이즈 선택 시 딱 보기 좋아요.', enabled: true },
      ],
    });
    assert.deepEqual(menSaved.staffReviews.map((s) => s.label), ['남매니저'], '남성 상의에는 여자 스태프가 자동 제외되어야 합니다');

  const widePants = {
    style: '416999',
    sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=416999',
    gender: '여성',
    name: '여성 세미와이드 코튼 팬츠 416999',
    sizes: ['25', '26', '27', '28'],
  };
  const wideGuide = defaultSizeGuide(widePants);
  assert.equal(wideGuide.kind, 'bottom');
  assert.equal(wideGuide.bottomStyle, 'wide');
  assert.equal(wideGuide.season, 'spring_fall');

  const summerLinen = defaultSizeGuide({ style: '041111', gender: '남성', name: '남성 린넨 반팔 셔츠 041111', sizes: ['S', 'M', 'L'] });
  assert.equal(summerLinen.season, 'summer');
  const winterPuffer = defaultSizeGuide({ style: '375908', gender: '여성', name: '여성 경량 패딩 점퍼 375908', sizes: ['S', 'M', 'L'] });
  assert.equal(winterPuffer.season, 'winter');

  for (const season of ['spring_fall', 'summer', 'winter']) {
    for (const kind of ['top', 'outer', 'bottom_straight', 'bottom_wide', 'bottom_slim']) {
      for (const fit of ['slim', 'regular', 'loose']) {
        const list = STAFF_SEASON_NOTES_BY_KIND[season][kind][fit];
        assert.ok(list.length >= 3, `${season}/${kind}/${fit} 계절 멘트는 3종 이상이어야 합니다`);
        if (kind.startsWith('bottom_')) {
          const joined = list.map(x => x.text).join('\n');
          assert.equal(/어깨|소매|암홀/.test(joined), false, `${season}/${kind}/${fit} 바지 멘트에 상의 표현이 없어야 합니다`);
        }
      }
    }
  }
  } finally {
    await rm(dataRoot, { recursive: true, force: true });
  }
});

test('매장 스태프 기본 프로필 저장 및 착용 사이즈 선택 직원만 상세에 노출된다', async () => {
  const dataRoot = await mkdtemp(path.join(os.tmpdir(), 'staff-profiles-'));
  try {
    const defaults = await readStaffProfiles(dataRoot);
    assert.deepEqual(defaults.map(p => p.label), ['남매니저', '여직원 1', '여직원 2']);

    const savedProfiles = await saveStaffProfiles(dataRoot, [
      { id: 'male-manager', label: '남매니저', gender: 'men', height: '178', weight: '76', usualTop: '100~105', usualBottom: '32인치' },
      { id: 'female-staff-1', label: '여직원 1', gender: 'women', height: '162', weight: '52', usualTop: '55', usualBottom: '26인치' },
      { id: 'female-staff-2', label: '여직원 2', gender: 'women', height: '167', weight: '58', usualTop: '66', usualBottom: '28인치' },
    ]);
    assert.equal(savedProfiles[0].height, '178');
    const reloaded = await readStaffProfiles(dataRoot);
    assert.equal(reloaded[1].usualTop, '55');

    const product = {
      style: '026980',
      sourceUrl: 'https://www.giordano.co.kr/shop/detail.php?pno=s1',
      gender: '공용',
      rawName: '공용 기모 맨투맨',
      sizes: ['S', 'M', 'L', 'XL'],
    };
    const guide = await saveSizeGuideConfig(product, dataRoot, {
      enabled: true,
      fitFeel: 'loose',
      staffReviews: [
        { id: 'male-manager', label: '남매니저', gender: 'men', height: '178', weight: '76', usual: '100~105', wornSize: 'L', note: '어깨와 품이 적당히 여유롭게 맞아요.', enabled: true },
        { id: 'female-staff-1', label: '여직원 1', gender: 'women', height: '162', weight: '52', usual: '55', wornSize: '', note: '소매 기장이 깔끔하게 떨어져요.', enabled: true },
        { id: 'female-staff-2', label: '여직원 2', gender: 'women', height: '167', weight: '58', usual: '66', wornSize: 'M', note: '미선택 직원', enabled: false },
      ],
    });
    const html = sizeGuideSection({ ...product, smartstoreDetail: { sizeGuide: guide } });
    const $ = load(html);
    assert.equal($('[data-size-guide-staff]').length, 1);
    assert.equal($('[data-staff-review]').length, 2);
    assert.match(html, /남매니저/);
    assert.match(html, /178cm · 76kg · 평소 100~105/);
    assert.match(html, /L 착용/);
    assert.match(html, /여직원 1/);
    assert.doesNotMatch(html, /여직원 2/);
  } finally {
    await rm(dataRoot, { recursive: true, force: true });
  }
});

test('상품 계절감 버튼(.size-guide-season-btn) 선택 시 검정색 활성 스타일과 즉시 전환이 정의되어 있다', async () => {
  const css = await readFile(path.resolve('public/mollie-editorial.css'), 'utf8');
  assert.match(css, /\.size-guide-season-btn[\s\S]*?transition:\s*none\s*!important/);
  assert.match(css, /\.size-guide-season-btn\.is-active[\s\S]*?background:\s*#171717\s*!important/);
});
