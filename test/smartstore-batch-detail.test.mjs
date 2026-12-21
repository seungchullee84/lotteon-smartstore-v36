import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {
  extractStyleFromSellerCode,
  suggestStyleCandidatesFromEdit,
  parseBatchDetailStyles,
  createSmartstoreBatchDetailQueue,
  findReusableLocalFolder,
} from '../smartstore-batch-detail.mjs';
import { requireChannel } from '../channel-routing.mjs';
import { publishable } from '../github-sync.mjs';
import { updatePath } from '../mybox-apply-update.mjs';
import { importSmartstoreColorPhotos } from '../smartstore-color-recovery.mjs';
import { prepareSmartstoreDetail } from '../smartstore-detail-files.mjs';
import { isSmartstoreDetailEditUrl } from '../smartstore-detail-only.mjs';
import { isSmartstoreInputUrl } from '../smartstore-form.mjs';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';

test('Smartstore edit/copy URLs match both legacy hash (#/) and modern history paths', () => {
  assert.equal(isSmartstoreDetailEditUrl('https://sell.smartstore.naver.com/#/products/edit/123456'), true);
  assert.equal(isSmartstoreDetailEditUrl('https://sell.smartstore.naver.com/products/edit/123456'), true);
  assert.equal(isSmartstoreDetailEditUrl('https://sell.smartstore.naver.com/products/origin-list'), false);
  assert.equal(isSmartstoreInputUrl('https://sell.smartstore.naver.com/#/products/copy/123456'), true);
  assert.equal(isSmartstoreInputUrl('https://sell.smartstore.naver.com/products/copy/123456'), true);
  assert.equal(isSmartstoreInputUrl('https://sell.smartstore.naver.com/products/edit/123456'), true);
  assert.equal(isSmartstoreInputUrl('https://sell.smartstore.naver.com/products/create'), true);
});

test('extractStyleFromSellerCode extracts 6-digit style codes safely', () => {
  assert.equal(extractStyleFromSellerCode('375908'), '375908');
  assert.equal(extractStyleFromSellerCode('GD-026982_겨울'), '026982');
  assert.equal(extractStyleFromSellerCode('241142-416972'), '416972');
  assert.equal(extractStyleFromSellerCode('241142'), '241142');
  assert.equal(extractStyleFromSellerCode('1234567890'), null);
  assert.equal(extractStyleFromSellerCode(''), null);
});

test('suggestStyleCandidatesFromEdit resolves 5-digit suffix via local data without modifying seller code', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'ss-batch-cand-'));
  try {
    await mkdir(path.join(root, 'smartstore-details', '026980'), { recursive: true });
    const list = await suggestStyleCandidatesFromEdit({
      sellerCode: '',
      productName: '지오다노 맨투맨 남자 긴팔 기모 티셔츠 26980',
      dataRoot: root,
    });
    assert.equal(list.length, 1);
    assert.equal(list[0].style, '026980');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('parseBatchDetailStyles deduplicates and enforces maxItems', () => {
  const res = parseBatchDetailStyles('375908, 026982\n375908  abc #416972 12345', { maxItems: 2 });
  assert.deepEqual(res.styles, ['375908', '026982']);
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.truncatedCount, 1);
  assert.deepEqual(res.invalid, ['abc', '12345']);
});

test('batch detail queue pre-renders, verifies artifacts, handles template change and replacement', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'ss-batch-detail-'));
  try {
    const renderedCalls = [];
    let shouldFail = false;

    const queue = createSmartstoreBatchDetailQueue({
      dataRoot: root,
      isBusy: () => false,
      idleDelayMs: 20,
      busyRetryMs: 30,
      renderItem: async (style, template, opts) => {
        renderedCalls.push({ style, template, recoverFromSmartstore: opts?.recoverFromSmartstore });
        if (shouldFail && style === '026982') throw Error('임시 렌더 오류');
        const folder = path.join(root, `batch-detail-${style}-1`);
        await mkdir(folder, { recursive: true });
        const partFile = path.join(folder, `part-${template}.png`);
        await writeFile(partFile, Buffer.from([137, 80, 78, 71]));
        await writeFile(path.join(folder, 'product.json'), JSON.stringify({
          style,
          sourceUrl: `https://www.giordano.co.kr/product/${style}`,
          name: `테스트 상품 ${style}`,
          detailTemplate: template,
        }));
        return {
          title: `테스트 상품 ${style}`,
          sourceUrl: `https://www.giordano.co.kr/product/${style}`,
          folder,
          recoveredPhotoCount: style === '375908' ? 6 : 0,
          parts: {
            files: [partFile],
            hash: `hash-${style}-${template}`,
            seoTopText: '상단 SEO 2줄',
            seoBottomText: '하단 SEO 본문',
          },
          renderCacheHit: false,
        };
      },
    });

    shouldFail = true;
    await queue.enqueue({ text: '375908 026982', template: 2 });
    // 백그라운드 워커가 두 항목을 처리할 때까지 대기
    for (let i = 0; i < 40; i++) {
      const st = await queue.status();
      if (st.queuedCount === 0 && !st.runningStyle) break;
      await new Promise(r => setTimeout(r, 30));
    }

    const st1 = await queue.status();
    assert.equal(st1.readyCount, 1);
    assert.equal(st1.failedCount, 1);
    assert.equal(st1.template, 2);
    assert.equal(st1.recoverFromSmartstore, true);
    assert.equal(st1.items.find(i => i.style === '375908')?.recoveredPhotoCount, 6);
    assert.equal(renderedCalls[0].recoverFromSmartstore, true);

    const optState = await queue.setOptions({ recoverFromSmartstore: false });
    assert.equal(optState.recoverFromSmartstore, false);

    // 템플릿 2로 검증 시 준비본 반환, 템플릿 1로 요청 시 null
    const preparedT2 = await queue.getPrepared('375908', 2);
    assert.ok(preparedT2);
    assert.equal(preparedT2.product.style, '375908');
    assert.equal(preparedT2.parts.seoTopText, '상단 SEO 2줄');
    assert.equal(await queue.getPrepared('375908', 1), null);

    // 실패 항목 재시도 성공
    shouldFail = false;
    await queue.retry('026982');
    for (let i = 0; i < 40; i++) {
      const st = await queue.status();
      if (st.queuedCount === 0 && !st.runningStyle) break;
      await new Promise(r => setTimeout(r, 30));
    }
    const st2 = await queue.status();
    assert.equal(st2.readyCount, 2);
    assert.equal(st2.failedCount, 0);

    // 교체 완료 마킹 및 교체완료 정리
    await queue.markReplaced('375908', { template: 2, durationSec: 18.4 });
    const st3 = await queue.status();
    assert.equal(st3.replacedCount, 1);
    assert.equal(st3.readyCount, 1);

    // 템플릿 1로 재예약 시 자동 requeued
    const reEnq = await queue.enqueue({ styles: ['026982'], template: 1 });
    assert.deepEqual(reEnq.requeued, ['026982']);
    for (let i = 0; i < 40; i++) {
      const st = await queue.status();
      if (st.queuedCount === 0 && !st.runningStyle) break;
      await new Promise(r => setTimeout(r, 30));
    }
    assert.ok(await queue.getPrepared('026982', 1));

    await queue.clear('replaced');
    const st4 = await queue.status();
    assert.equal(st4.replacedCount, 0);
    assert.equal(st4.totalCount, 1);
    queue.stop();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('findReusableLocalFolder selects latest valid snapshot with official html', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'ss-batch-reuse-'));
  try {
    const dir = path.join(root, '375908-2026-12-22');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'product.json'), JSON.stringify({
      style: '375908',
      sourceUrl: 'https://www.giordano.co.kr/product/375908',
      images: { main: 'https://www.giordano.co.kr/main.jpg' },
    }));
    await writeFile(path.join(dir, 'smartstore-official.html'), '<html>ok</html>');
    await writeFile(path.join(dir, 'main.jpg'), Buffer.from([1, 2, 3]));

    const found = await findReusableLocalFolder(root, '375908');
    assert.ok(found);
    assert.equal(found.folder, dir);
    assert.equal(found.product.style, '375908');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('channel routing and portable deployment whitelist allow new batch detail files', () => {
  assert.equal(requireChannel('smartstore-batch-detail/replace-active', 'smartstore'), 'smartstore');
  assert.equal(requireChannel('smartstore-batch-detail/options', 'smartstore'), 'smartstore');
  assert.throws(() => requireChannel('smartstore-batch-detail/replace-active', 'lotte'));
  assert.throws(() => requireChannel('smartstore-batch-detail/options', 'lotte'));
  assert.equal(publishable('smartstore-batch-detail.mjs'), true);
  assert.equal(publishable('public/smartstore-batch-detail.js'), true);
  assert.equal(publishable('data/smartstore-batch-detail.json'), false);
  assert.equal(updatePath('smartstore-batch-detail.mjs'), true);
  assert.equal(updatePath('public/smartstore-batch-detail.js'), true);
  assert.equal(updatePath('data/smartstore-batch-detail.json'), false);
});

test('detail-only photo recovery imports seller photos and attaches all colors without main-selection', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'ss-batch-recover-'));
  const desktop = path.join(root, 'desktop');
  const dataRoot = path.join(root, 'data');
  const folder = path.join(dataRoot, '375908-run');
  try {
    await mkdir(path.join(desktop, '상품등록기사진폴더'), { recursive: true });
    await mkdir(folder, { recursive: true });
    const img1 = await sharp({ create: { width: 420, height: 560, channels: 3, background: { r: 220, g: 220, b: 220 } } }).jpeg().toBuffer();
    const img2 = await sharp({ create: { width: 420, height: 560, channels: 3, background: { r: 30, g: 30, b: 35 } } }).jpeg().toBuffer();
    await writeFile(path.join(folder, 'main.jpg'), img1);
    await writeFile(path.join(folder, 'detail.jpg'), img2);
    await writeFile(
      path.join(folder, 'smartstore-official.html'),
      '<html><body><img src="https://www.giordano.co.kr/img/375908_info.jpg"><div class="prd_detail_content_gio">품번 375908 가벼운 경량 패딩으로 보온성이 뛰어나고 일상 코디에 활용하기 좋습니다.</div></body></html>',
      'utf8'
    );
    const product = {
      style: '375908',
      name: '지오다노 경량 패딩',
      rawName: '경량 패딩',
      gender: '여성',
      colors: ['01 화이트', '09 블랙'],
      sizes: ['S', 'M'],
      material: '겉감 나일론 100%',
      sourceUrl: 'https://www.giordano.co.kr/product/375908',
      images: { main: 'https://www.giordano.co.kr/main.jpg', detail: 'https://www.giordano.co.kr/detail.jpg' },
    };
    const fakePhotos = {
      'https://shop-phinf.pstatic.net/p1.jpg': img1,
      'https://shop-phinf.pstatic.net/p2.jpg': img2,
    };
    const imported = await importSmartstoreColorPhotos(product, folder, {
      dataRoot,
      desktop,
      recognizePhoto: async () => '',
      fetchImpl: async url => new Response(fakePhotos[url], { status: 200, headers: { 'content-type': 'image/jpeg' } }),
      readSource: async () => ({
        style: '375908',
        colors: product.colors,
        sourceUrl: product.sourceUrl,
        formUrl: 'https://sell.smartstore.naver.com/#/products/edit/999',
        sellerCode: '375908',
        candidates: [
          { index: 0, colorHint: '01 화이트', width: 420, height: 560, url: 'https://shop-phinf.pstatic.net/p1.jpg' },
          { index: 1, colorHint: '09 블랙', width: 420, height: 560, url: 'https://shop-phinf.pstatic.net/p2.jpg' },
        ],
      }),
      prepare: async (p, f, opts) => {
        const draftFile = path.join(dataRoot, 'smartstore-details', p.style, 'draft.json');
        const draft = JSON.parse(await readFile(draftFile, 'utf8'));
        draft.acceptAllFolderPhotos = true;
        await writeFile(draftFile, JSON.stringify(draft, null, 2));
        return prepareSmartstoreDetail(p, f, { ...opts, desktop, officialPaletteOptions: { enabled: false } });
      },
    });
    assert.equal(imported.result.selectedCount, 2);
    assert.equal(imported.product.smartstoreDetail.storeColorPhotoCounts['01 화이트'], 1);
    assert.equal(imported.product.smartstoreDetail.storeColorPhotoCounts['09 블랙'], 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
