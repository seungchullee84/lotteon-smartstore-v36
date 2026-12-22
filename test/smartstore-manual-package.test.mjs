import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import {
  manualPartFilename,
  buildManualSeoTextDocument,
  exportSmartstoreManualPackage,
} from '../smartstore-manual-package.mjs';

test('분할 PNG 파일명이 편집기 드래그 순서대로 직관적으로 매겨진다', () => {
  const parts = {
    files: ['a.png', 'b.png', 'c.png', 'd.png'],
    officialIndex: 1,
    bannerLink: { index: 2, url: 'https://shopping.naver.com/window/department/store/101731950' },
    footerIndex: 3,
  };
  assert.equal(manualPartFilename(0, parts), '01_상단_색상갤러리.png');
  assert.equal(manualPartFilename(1, parts), '02_공식상세_소재.png');
  assert.equal(manualPartFilename(2, parts), '03_스토어배너_링크연결.png');
  assert.equal(manualPartFilename(3, parts), '04_하단_매장안내.png');
});

test('수동 업로드 패키지가 분할 PNG와 상·중·하단 SEO 텍스트 파일 전체를 생성하고 재저장 시 이전 분할 파일을 정리한다', async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'manual-pkg-test-'));
  const srcDir = path.join(tmp, 'src');
  const saveDir = path.join(tmp, 'save');
  try {
    await writeFile(path.join(tmp, 'p0.png'), Buffer.from('PNG0'));
    await writeFile(path.join(tmp, 'p1.png'), Buffer.from('PNG1'));
    await writeFile(path.join(tmp, 'p2.png'), Buffer.from('PNG2'));
    await writeFile(path.join(tmp, 'p3.png'), Buffer.from('PNG3'));

    const product = { style: '026982', name: '남성 기모 후드티', detailTemplate: 1 };
    const parts = {
      files: [0, 1, 2, 3].map(i => path.join(tmp, `p${i}.png`)),
      officialIndex: 1,
      bannerLink: { index: 2, url: 'https://shopping.naver.com/window/department/store/101731950' },
      footerIndex: 3,
    };
    const seoTexts = {
      topText: '지오다노 남자 겨울 기모 후드티셔츠 (026982)\n부드러운 기모 안감 후드티입니다.',
      middleText: '핵심 포인트\n· 탄탄한 면 혼방 기모\n마네킹 착용 기준: 남성 상의 L',
      bottomText: '제품 주요 사양\n· 소재: 면 65%, 폴리에스터 35%\n\nQ. 세탁은 어떻게 하나요?\nA. 찬물 단독 세탁을 권장합니다.',
    };

    const pkg = await exportSmartstoreManualPackage({ product, parts, seoTexts, saveFolder: saveDir });
    assert.equal(pkg.partNames.length, 4);
    const files = (await readdir(pkg.packageDir)).sort();
    assert.deepEqual(files, [
      '01_상단_색상갤러리.png',
      '02_공식상세_소재.png',
      '03_스토어배너_링크연결.png',
      '04_하단_매장안내.png',
      'SEO_텍스트_상중하단_전체.txt',
    ]);

    const txt = await readFile(pkg.textFile, 'utf8');
    assert.match(txt, /1\. 최상단 SEO 텍스트/);
    assert.match(txt, /지오다노 남자 겨울 기모 후드티셔츠 \(026982\)/);
    assert.match(txt, /2\. 중단 핵심 포인트/);
    assert.match(txt, /마네킹 착용 기준: 남성 상의 L/);
    assert.match(txt, /3\. 최하단 소재·세탁 스펙/);
    assert.match(txt, /찬물 단독 세탁을 권장합니다/);
    assert.match(txt, /https:\/\/shopping\.naver\.com\/window\/department\/store\/101731950/);

    // 예전 5번 파일이 남아 있어도 재저장 시 깔끔하게 정리됨
    await writeFile(path.join(pkg.packageDir, '05_구버전.png'), Buffer.from('OLD'));
    await exportSmartstoreManualPackage({ product, parts, seoTexts, saveFolder: saveDir });
    const filesAfter = (await readdir(pkg.packageDir)).sort();
    assert.ok(!filesAfter.includes('05_구버전.png'));
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('buildManualSeoTextDocument는 빈 텍스트 구간도 깨지지 않고 2단 안내를 출력한다', () => {
  const doc = buildManualSeoTextDocument({ style: '375908', template: 2, topText: '상단 2줄', bottomText: '[상품 핵심 포인트]\n- 가벼운 착용감' });
  assert.match(doc, /품번: 375908 \| 템플릿 2/);
  assert.match(doc, /상단\/최하단 2단 텍스트/);
  assert.match(doc, /2\. 최하단 핵심 포인트 · 소재·세탁 스펙 & AEO Q&A/);
  assert.match(doc, /3\. 스토어 배너 클릭 링크/);
  assert.equal(/중단 핵심 포인트/.test(doc), false, '2단 모드에서는 중단 안내가 나오지 않아야 합니다');
  assert.match(doc, /https:\/\/shopping\.naver\.com\/window\/department\/store\/101731950/);
});
