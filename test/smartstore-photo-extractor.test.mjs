import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import sharp from 'sharp';
import {
  extractPhotosFromImageBytes,
  extractPhotosFromUploadedFiles,
  saveExtractedPhotosToStyleFolder,
  readExtractSessionImage,
} from '../smartstore-photo-extractor.mjs';

// 자연스러운 사진 질감(그라데이션 + 텍스처)을 가진 테스트용 사진 블록 생성
async function makeRealisticPhotoTile(width, height, seed = 1) {
  const buf = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      const gx = x / width;
      const gy = y / height;
      const wave = Math.sin((x * 0.05) + seed * 1.7) * 28 + Math.cos((y * 0.04) + seed) * 24;
      buf[i] = Math.max(15, Math.min(240, Math.round(70 + gx * 120 + wave + (seed * 25) % 60)));
      buf[i + 1] = Math.max(15, Math.min(240, Math.round(60 + gy * 110 - wave * 0.6 + (seed * 40) % 50)));
      buf[i + 2] = Math.max(15, Math.min(240, Math.round(90 + (1 - gx) * 100 + wave * 0.4)));
    }
  }
  return sharp(buf, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
}

test('단일 상품 사진은 원본 해상도를 유지하며 사진 추천으로 추출된다', async () => {
  const photo = await makeRealisticPhotoTile(600, 800, 1);
  const res = await extractPhotosFromImageBytes(photo, { sourceLabel: '단일컷' });
  assert.equal(res.length, 1);
  assert.equal(res[0].width, 600);
  assert.equal(res[0].height, 800);
  assert.equal(res[0].fromLongImage, false);
  assert.equal(res[0].recommended, true);
});

test('860px 긴 통이미지에서 2열 사진 + 풀폭 사진을 자동 컷 분리하고 텍스트 배너는 비추천 구분한다', async () => {
  const leftTile = await makeRealisticPhotoTile(360, 480, 2);
  const rightTile = await makeRealisticPhotoTile(360, 480, 3);
  const wideTile = await makeRealisticPhotoTile(740, 920, 4);
  // 얇은 가로 텍스트/배너 띠 (800x120 — 단색 바)
  const banner = await sharp({
    create: { width: 760, height: 110, channels: 3, background: { r: 244, g: 240, b: 234 } },
  }).png().toBuffer();

  const longCanvas = await sharp({
    create: { width: 860, height: 2200, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .composite([
      { input: banner, left: 50, top: 40 },
      { input: leftTile, left: 50, top: 240 },
      { input: rightTile, left: 450, top: 240 },
      { input: wideTile, left: 60, top: 820 },
      { input: banner, left: 50, top: 1880 },
    ])
    .png()
    .toBuffer();

  const pieces = await extractPhotosFromImageBytes(longCanvas, { sourceLabel: '통이미지' });
  const recommended = pieces.filter(p => p.recommended);
  assert.equal(recommended.length, 3, `사진 3장 분리 기대, 실제 ${recommended.length}장 (전체 ${pieces.length}장)`);
  assert.ok(recommended.every(p => p.fromLongImage));
  // 2열 좌·우 사진과 하단 풀폭 사진 크기 검증
  assert.ok(recommended[0].width >= 340 && recommended[0].width <= 380);
  assert.ok(recommended[1].width >= 340 && recommended[1].width <= 380);
  assert.ok(recommended[2].width >= 720 && recommended[2].height >= 900);
});

test('업로드 추출 세션 생성 → 썸네일 읽기 → 품번 폴더 영구 저장 및 중복 스킵 검증', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'photo-extract-test-'));
  const dataRoot = path.join(tmp, 'data');
  const desktop = path.join(tmp, 'desktop');
  try {
    const p1 = await makeRealisticPhotoTile(500, 660, 5);
    const p2 = await makeRealisticPhotoTile(500, 660, 6);

    const manifest = await extractPhotosFromUploadedFiles(dataRoot, [
      { name: '375908_cut1.jpg', bytes: p1 },
      { name: '375908_cut2.jpg', bytes: p2 },
      { name: '375908_dup.jpg', bytes: p1 }, // 동일 사진 중복 자동 제거
    ]);

    assert.equal(manifest.detectedStyle, '375908');
    assert.equal(manifest.totalCount, 2);
    assert.equal(manifest.recommendedCount, 2);

    const thumbBytes = await readExtractSessionImage(dataRoot, manifest.sessionId, manifest.items[0].id);
    assert.ok(thumbBytes.length > 1000);

    // 1차 저장
    const save1 = await saveExtractedPhotosToStyleFolder(dataRoot, {
      sessionId: manifest.sessionId,
      itemIds: manifest.items.map(x => x.id),
      style: '375908',
      desktop,
    });
    assert.equal(save1.savedCount, 2);
    assert.equal(save1.skippedDuplicateCount, 0);
    const folderFiles = await readdir(save1.targetFolder);
    assert.equal(folderFiles.length, 2);
    assert.ok(folderFiles.every(f => f.startsWith('상세추출_') && f.endsWith('.jpg')));

    // 2차 동일 저장 시 중복 자동 스킵 (덮어쓰기 없음)
    const save2 = await saveExtractedPhotosToStyleFolder(dataRoot, {
      sessionId: manifest.sessionId,
      itemIds: manifest.items.map(x => x.id),
      style: '375908',
      desktop,
    });
    assert.equal(save2.savedCount, 0);
    assert.equal(save2.skippedDuplicateCount, 2);

    // 잘못된 품번 방어
    await assert.rejects(
      () => saveExtractedPhotosToStyleFolder(dataRoot, {
        sessionId: manifest.sessionId,
        itemIds: [manifest.items[0].id],
        style: '12345',
        desktop,
      }),
      /6자리/
    );
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
