import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, rm, mkdir, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  buildSmartstoreDetail,
  prepareSmartstoreNativeUploadBundle,
} from '../smartstore-template-three-native.mjs';
import { renderPreparedSmartstoreDetail } from '../smartstore-detail-files.mjs';
import { smartstoreUploadParts } from '../smartstore-detail-upload.mjs';
import { exportSmartstoreManualPackage } from '../smartstore-manual-package.mjs';
import { BRAND_VIDEO_HASH, WOMEN_VIDEO_HASH } from '../smartstore-brand-video.mjs';
import { findEnteAuthExecutable } from '../ente-auth-split.mjs';

const appRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function sampleProduct(overrides = {}) {
  return {
    style: '375908',
    name: '지오다노 여성 경량 패딩 자켓 375908',
    smartstoreName: '지오다노 여성 경량 패딩 자켓 375908',
    rawName: '여성 CLOUD LIGHT 경량 패딩 자켓',
    gender: '여성',
    consumerPrice: 79800,
    colors: ['09 블랙', '11 아이보리'],
    sizes: ['S', 'M', 'L'],
    material: '겉감: 나일론 100%, 충전재: 폴리에스터 100%',
    washing: '찬물 단독 손세탁',
    country: '베트남',
    sourceUrl: 'https://www.giordano.co.kr/shop/goodsView/0000375908',
    images: {
      main: 'https://img.example/main.jpg',
      detail: 'https://img.example/detail.jpg',
    },
    smartstoreDetail: {
      style: '375908',
      sourceUrl: 'https://www.giordano.co.kr/shop/goodsView/0000375908',
      includeBrandVideo: false,
      heroImage: '/smartstore-photo/hero01',
      photoFiles: {
        '/smartstore-photo/hero01': 'smartstore-photo-hero01.jpg',
        '/smartstore-photo/c01': 'smartstore-photo-c01.jpg',
        '/smartstore-photo/c02': 'smartstore-photo-c02.jpg',
      },
      colorImages: {
        '09 블랙': ['/smartstore-photo/hero01', '/smartstore-photo/c01'],
        '11 아이보리': ['/smartstore-photo/c02'],
      },
      colorSources: {
        '09 블랙': 'store-mannequin',
        '11 아이보리': 'store-mannequin',
      },
      sellingPoints: [
        { title: '가벼운 착용감', description: '하루 종일 부담 없이 걸칠 수 있는 경량 충전재를 사용했습니다.', evidence: '경량 충전재' },
        { title: '안정적인 보온성', description: '찬바람을 막아주는 촘촘한 겉감으로 겨울철 아우터로 활용하기 좋습니다.', evidence: '보온성' },
      ],
      photoCount: 3,
      displayColors: ['09 블랙', '11 아이보리'],
    },
    ...overrides,
  };
}

async function makeDummyJpeg(filePath, width, height, color) {
  await sharp({
    create: { width, height, channels: 3, background: color },
  })
    .jpeg({ quality: 85 })
    .toFile(filePath);
}

test('템플릿 3 HTML은 수동 저장 마커 3종을 포함하고 includeNavigation:false 시 미리보기 바를 제외한다', () => {
  const p = sampleProduct();
  const preview = buildSmartstoreDetail(p);
  assert.match(preview.html, /class="native-meta-bar"/);
  assert.match(preview.html, /lotte-department-official\.png[\s\S]*giordano-official\.png/);
  assert.match(preview.html, /data-top-shipping-strip="1"/);
  assert.match(preview.html, /data-shipping-compare-card="1"/);
  assert.match(preview.html, /font-size:24px[^>]*><strong>09 블랙<\/strong>/);
  assert.match(preview.html, /data-official-detail="1"/);
  assert.match(preview.html, /data-store-banner="1"/);
  assert.match(preview.html, /data-store-footer="1"/);

  const exportDoc = buildSmartstoreDetail(p, { includeNavigation: false });
  assert.doesNotMatch(exportDoc.html, /class="native-meta-bar"/);
  assert.doesNotMatch(exportDoc.html, /nativeCrawlerToggle/);
  assert.match(exportDoc.html, /data-official-detail="1"/);
  assert.match(exportDoc.html, /data-store-banner="1"/);
  assert.match(exportDoc.html, /data-store-footer="1"/);

  const noOfficial = buildSmartstoreDetail(sampleProduct({ images: { main: 'https://img.example/main.jpg' } }), { includeNavigation: false });
  assert.match(noOfficial.html, /data-official-detail="1"/);
});

test('템플릿 3 수동 저장(renderPreparedSmartstoreDetail + exportSmartstoreManualPackage)이 타임아웃 없이 완주된다', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ss-t3-manual-'));
  try {
    const folder = path.join(tmp, 'product');
    const dataRoot = path.join(tmp, 'data');
    const workRoot = path.join(tmp, 'work');
    const saveFolder = path.join(tmp, 'save');
    await Promise.all([
      mkdir(folder, { recursive: true }),
      mkdir(dataRoot, { recursive: true }),
      mkdir(workRoot, { recursive: true }),
      mkdir(saveFolder, { recursive: true }),
    ]);

    await Promise.all([
      makeDummyJpeg(path.join(folder, 'main.jpg'), 750, 1000, { r: 230, g: 225, b: 220 }),
      makeDummyJpeg(path.join(folder, 'detail.jpg'), 860, 1400, { r: 245, g: 245, b: 245 }),
      makeDummyJpeg(path.join(folder, 'smartstore-photo-hero01.jpg'), 750, 1000, { r: 40, g: 40, b: 45 }),
      makeDummyJpeg(path.join(folder, 'smartstore-photo-c01.jpg'), 750, 1000, { r: 60, g: 60, b: 68 }),
      makeDummyJpeg(path.join(folder, 'smartstore-photo-c02.jpg'), 750, 1000, { r: 238, g: 234, b: 226 }),
    ]);

    const p = sampleProduct();
    const output = path.join(saveFolder, '375908_detail.png');
    const rendered = await renderPreparedSmartstoreDetail(p, folder, output, { dataRoot });

    assert.equal(rendered.width, 860);
    assert.ok(rendered.height > 2000, '전체 높이가 정상 측정되어야 함');
    assert.ok(rendered.officialTop > 0, 'officialTop > 0');
    assert.ok(rendered.bannerTop > rendered.officialTop, 'bannerTop > officialTop');
    assert.ok(rendered.footerTop > rendered.bannerTop, 'footerTop > bannerTop');
    assert.ok(rendered.height > rendered.footerTop, 'height > footerTop');

    const parts = await smartstoreUploadParts(output, folder, path.join(appRoot, 'public/smartstore-template/brand-intro.jpg'), {
      ...rendered,
      dataRoot,
      maxPartHeight: 5500,
      partsCacheRoot: path.join(workRoot, 'parts'),
    });
    assert.ok(parts.files.length >= 3, '분할 PNG가 3장 이상 생성되어야 함');

    const pkg = await exportSmartstoreManualPackage({
      product: p,
      parts,
      seoTexts: { topText: '상단 SEO 테스트', bottomText: '하단 SEO 테스트' },
      saveFolder,
    });
    assert.ok(pkg.partFiles.length >= 3);
    assert.ok((await stat(pkg.textFile)).size > 0);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('템플릿 3 네이티브 업로드 번들은 기본/includeBrandVideo:false에서 영상을 제외하고, 여성 includeVideo:true일 때 women.mp4 옵션을 선택한다', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ss-t3-video-'));
  try {
    const folder = path.join(tmp, 'product');
    const dataRoot = path.join(tmp, 'data');
    const workRoot = path.join(tmp, 'work');
    await Promise.all([
      mkdir(folder, { recursive: true }),
      mkdir(path.join(dataRoot, 'brand-video'), { recursive: true }),
      mkdir(workRoot, { recursive: true }),
    ]);

    await Promise.all([
      makeDummyJpeg(path.join(folder, 'main.jpg'), 750, 1000, { r: 230, g: 225, b: 220 }),
      makeDummyJpeg(path.join(folder, 'detail.jpg'), 860, 1200, { r: 245, g: 245, b: 245 }),
      makeDummyJpeg(path.join(folder, 'smartstore-photo-hero01.jpg'), 750, 1000, { r: 40, g: 40, b: 45 }),
      makeDummyJpeg(path.join(folder, 'smartstore-photo-c01.jpg'), 750, 1000, { r: 60, g: 60, b: 68 }),
      makeDummyJpeg(path.join(folder, 'smartstore-photo-c02.jpg'), 750, 1000, { r: 238, g: 234, b: 226 }),
    ]);

    // 가짜 mp4 배치 (해시 검증은 productVideoOptions 확인용으로 mock 없이 경로만 확인)
    await writeFile(path.join(dataRoot, 'brand-video', 'common.mp4'), Buffer.from('00000018667479706d703432', 'hex'));

    const p243801 = sampleProduct({
      style: '243801',
      gender: '남녀공용',
      smartstoreDetail: { ...sampleProduct().smartstoreDetail, style: '243801', includeBrandVideo: false },
    });
    const bDefault = await prepareSmartstoreNativeUploadBundle(p243801, folder, workRoot, { rootDir: appRoot, dataRoot });
    assert.equal(bDefault.includeVideo, false);
    assert.equal(bDefault.video, null);
    assert.equal(bDefault.blocks.some(b => b.type === 'video'), false);

    // 최상단 공식 로고(좌 롯데백화점·우 지오다노)가 첫 번째 이미지 블록(index 0, 860×104 JPEG)으로 포함되고 여백 spacer 뒤 헤더가 오는지 검증
    assert.equal(bDefault.blocks[0].type, 'image');
    assert.equal(bDefault.blocks[0].index, 0);
    assert.match(path.basename(bDefault.files[0]), /롯데지오다노로고\.jpg$/);
    const logoMeta = await sharp(bDefault.files[0]).metadata();
    assert.equal(logoMeta.width, 860);
    assert.equal(logoMeta.height, 104);
    assert.equal(bDefault.blocks[1].type, 'spacer');
    assert.equal(bDefault.blocks[2].type, 'richText');
    assert.ok(bDefault.files.some(f => /shipping-strip\.gif$/.test(f)), '상단 주7일 출고 띠는 모션 GIF로 포함');
    assert.ok(bDefault.files.some(f => /shipping-7days\.gif$/.test(f)), '하단 A안 주7일 비교 카드는 모션 GIF로 포함');
    assert.match(bDefault.bannerLink.file, /스토어배너\.jpg$/, '하단 스토어 배너는 안정적인 정지 JPEG 유지');
    assert.ok(bDefault.bannerLink && bDefault.files[bDefault.bannerLink.index] === bDefault.bannerLink.file);

    // 여성 상품 + 명시적 includeVideo:true 일 때 videoOptions가 women.mp4로 설정되는지 검증
    const pWomen = sampleProduct({ gender: '여성' });
    const bWomen = await prepareSmartstoreNativeUploadBundle(pWomen, folder, workRoot, {
      rootDir: appRoot,
      dataRoot,
      includeVideo: true,
    });
    assert.equal(bWomen.videoOptions.filename, 'women.mp4');
    assert.equal(bWomen.videoOptions.expectedHash, WOMEN_VIDEO_HASH);
    // 실제 해시 일치 파일이 없으므로 안전하게 건너뜀
    assert.equal(bWomen.includeVideo, false);

    // 남성 상품 + includeVideo:true 일 때 기본(common.mp4) 해시 유지 확인
    const pMen = sampleProduct({ gender: '남성' });
    const bMen = await prepareSmartstoreNativeUploadBundle(pMen, folder, workRoot, {
      rootDir: appRoot,
      dataRoot,
      includeVideo: true,
    });
    assert.equal(bMen.videoOptions.filename, undefined);
    assert.notEqual(bMen.videoOptions.expectedHash, WOMEN_VIDEO_HASH);
    assert.ok(BRAND_VIDEO_HASH.length === 64);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('findEnteAuthExecutable은 G: 이외의 Google Drive 루트와 portable-auth-path.txt 힌트에서 auth.exe를 찾는다', async () => {
  if (process.platform !== 'win32') return;
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'ente-drive-'));
  try {
    const driveA = path.join(tmp, 'H_MyDrive');
    const directExe = path.join(driveA, 'Ente_Auth', 'app', 'auth.exe');
    await mkdir(path.dirname(directExe), { recursive: true });
    await writeFile(directExe, 'stub');

    const foundDirect = await findEnteAuthExecutable(tmp, { driveRoots: [driveA], ignoreSystemPaths: true });
    assert.equal(foundDirect, directExe);

    const driveB = path.join(tmp, 'E_Drive');
    const hintTarget = path.join(tmp, 'portable', 'auth.exe');
    await mkdir(path.join(driveB, 'Ente_Auth', 'launcher'), { recursive: true });
    await mkdir(path.dirname(hintTarget), { recursive: true });
    await writeFile(hintTarget, 'stub');
    await writeFile(path.join(driveB, 'Ente_Auth', 'launcher', 'portable-auth-path.txt'), hintTarget, 'utf8');

    const foundHint = await findEnteAuthExecutable(tmp, { driveRoots: [driveB], ignoreSystemPaths: true });
    assert.equal(foundHint, hintTarget);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('템플릿 3은 최상단 유의어 교차·수동 SEO 저장값(seoTopText/seoBottomText)·하단 주7일 차별점과 사이즈 호수를 반영한다', () => {
  const p = sampleProduct({
    style: '326921',
    name: '여성 웜 립 터틀넥 긴팔티 326921',
    smartstoreName: '지오다노 여성 긴팔 목폴라 스판 티셔츠 326921',
    rawName: '웜 립 터틀넥 긴팔티',
    gender: '여성',
    material: '레이온 94% 폴리우레탄 6%',
    sizes: ['S', 'M', 'L'],
    smartstoreDetail: { ...sampleProduct().smartstoreDetail, style: '326921' },
  });

  const autoHtml = buildSmartstoreDetail(p, { keywords: ['이너티셔츠', '여성긴팔티'] }).html;
  // 1) 최상단 유의어 교차(여자·겨울·터틀넥) + 스타일 문장(이너 티셔츠) 동시 포함
  assert.match(autoHtml, /여자 겨울/);
  assert.match(autoHtml, /이너 티셔츠/);
  // 3) 하단 Q&A에 사이즈 호수 기준 + 일반 매장 대비 주 7일 직출고 차별 문구 포함
  assert.match(autoHtml, /추천 호수 기준:/);
  assert.match(autoHtml, /일반 매장과 달리/);
  assert.match(autoHtml, /주 7일/);

  // 2) 수동 저장 seoTopText / seoBottomText 우선 반영 + 메인 제목과 중복되는 (품번) 제거
  const customHtml = buildSmartstoreDetail({
    ...p,
    seoTopText: '지오다노 여자 겨울 터틀넥 긴팔티 (326921)\n수동 추가 여성 이너 목폴라티 추천 문구',
    seoBottomText: '[자주 묻는 질문]\n\nQ. 수동 저장 질문인가요?\nA. 네, 사용자가 저장한 하단 문구가 우선 반영됩니다.',
  }).html;
  assert.doesNotMatch(customHtml, /\(326921\)/);
  assert.match(customHtml, /수동 추가 여성 이너 목폴라티 추천 문구/);
  assert.match(customHtml, /사용자가 저장한 하단 문구가 우선 반영됩니다/);
});
