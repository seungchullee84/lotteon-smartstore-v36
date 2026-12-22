// 스마트스토어 수동 업로드용 패키지(분할 PNG 3~4장 + 상·중·하단 SEO 텍스트 파일 + 배너 링크) 생성 모듈
import path from 'node:path';
import { copyFile, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { STORE_BANNER_URL } from './smartstore-store-banner.mjs';

export function manualPartFilename(index, parts) {
  const num = String(index + 1).padStart(2, '0');
  if (index === 0) return `${num}_상단_색상갤러리.png`;
  if (parts?.officialIndex === index) return `${num}_공식상세_소재.png`;
  if (parts?.bannerLink?.index === index) return `${num}_스토어배너_링크연결.png`;
  if (parts?.footerIndex === index) return `${num}_하단_매장안내.png`;
  return `${num}_상세구간.png`;
}

export function buildManualSeoTextDocument({
  style = '',
  title = '',
  template = 1,
  topText = '',
  middleText = '',
  bottomText = '',
  bannerUrl = STORE_BANNER_URL,
  partNames = [],
} = {}) {
  const cleanTop = String(topText || '').trim();
  const cleanMid = String(middleText || '').trim();
  const cleanBot = String(bottomText || '').trim();
  const cleanBanner = String(bannerUrl || STORE_BANNER_URL).trim();

  const hasMiddle = Boolean(cleanMid);
  const lines = [
    `[지오다노 동탄롯데점 · 스마트스토어 수동 업로드 패키지]`,
    `품번: ${style || '-'} | 템플릿 ${template}` + (title ? ` | ${title}` : ''),
    ``,
    hasMiddle
      ? `▶ 편집기 업로드 권장 순서 (모든 이미지: 옆트임 적용 · 상/중/하단 텍스트: 글자 크기 16 고정)`
      : `▶ 편집기 업로드 권장 순서 (모든 이미지: 옆트임 적용 · 상단/최하단 2단 텍스트: 글자 크기 16 고정)`,
    `  1) [최상단 SEO 텍스트] 붙여넣기`,
    ...(partNames.length
      ? partNames.map((name, i) => {
          const note = /공식상세/.test(name) && hasMiddle
            ? '  ← 이 이미지 바로 위에 [중단 핵심 포인트] 붙여넣기'
            : /스토어배너/.test(name)
              ? '  ← 클릭 후 스토어 배너 링크 연결'
              : '';
          return `  ${i + 2}) 이미지 첨부: ${name}${note}`;
        })
      : [`  2) 분할 PNG 이미지 순서대로 드래그 & 드롭`]),
    `  마지막) [최하단 핵심 포인트 · 스펙 · Q&A 텍스트] 붙여넣기`,
    ``,
    `============================================================`,
    `1. 최상단 SEO 텍스트 (상세 맨 위에 붙여넣기)`,
    `============================================================`,
    cleanTop || '(상단 텍스트 없음)',
    ``,
    ...(hasMiddle
      ? [
          `============================================================`,
          `2. 중단 핵심 포인트 · 착용 기준 (01 이미지와 02 공식상세 사이)`,
          `============================================================`,
          cleanMid,
          ``,
          `============================================================`,
          `3. 최하단 소재·세탁 스펙 & AEO Q&A (상세 맨 아래에 붙여넣기)`,
          `============================================================`,
          cleanBot || '(하단 텍스트 없음)',
          ``,
          `============================================================`,
          `4. 스토어 배너 클릭 링크 (배너 이미지 클릭 → 링크 아이콘에 붙여넣기)`,
          `============================================================`,
        ]
      : [
          `============================================================`,
          `2. 최하단 핵심 포인트 · 소재·세탁 스펙 & AEO Q&A (상세 맨 아래에 붙여넣기)`,
          `============================================================`,
          cleanBot || '(하단 텍스트 없음)',
          ``,
          `============================================================`,
          `3. 스토어 배너 클릭 링크 (배너 이미지 클릭 → 링크 아이콘에 붙여넣기)`,
          `============================================================`,
        ]),
    cleanBanner,
    ``,
  ];
  return lines.join('\r\n');
}

export async function exportSmartstoreManualPackage({
  product,
  parts,
  seoTexts = {},
  saveFolder,
} = {}) {
  if (!product?.style || !/^\d{6}$/.test(String(product.style))) {
    throw Error('수동 업로드 패키지를 만들 품번 6자리를 확인해 주세요.');
  }
  if (!Array.isArray(parts?.files) || !parts.files.length) {
    throw Error('분할된 상세이미지 파일이 없습니다.');
  }
  const template = product.detailTemplate === 2 ? 2 : 1;
  const packageDir = path.join(saveFolder, `${product.style}_템플릿${template}_수동업로드`);
  await mkdir(packageDir, { recursive: true });

  // 같은 품번·템플릿을 다시 저장할 때 예전 분할 PNG가 섞이지 않도록 기존 번호 PNG만 정리
  try {
    const existing = await readdir(packageDir);
    for (const name of existing) {
      if (/^\d{2}_.+\.png$/i.test(name)) {
        await unlink(path.join(packageDir, name)).catch(() => {});
      }
    }
  } catch {}

  const partFiles = [];
  const partNames = [];
  for (let i = 0; i < parts.files.length; i++) {
    const destName = manualPartFilename(i, parts);
    const destPath = path.join(packageDir, destName);
    await copyFile(parts.files[i], destPath);
    partNames.push(destName);
    partFiles.push(destPath);
  }

  const bannerUrl = parts?.bannerLink?.url || STORE_BANNER_URL;
  const textContent = buildManualSeoTextDocument({
    style: product.style,
    title: product.smartstoreName || product.name || '',
    template,
    topText: seoTexts.topText || '',
    middleText: seoTexts.middleText || '',
    bottomText: seoTexts.bottomText || '',
    bannerUrl,
    partNames,
  });
  const textFile = path.join(packageDir, 'SEO_텍스트_상중하단_전체.txt');
  await writeFile(textFile, textContent, 'utf8');

  return {
    packageDir,
    partNames,
    partFiles,
    textFile,
    seoTexts: {
      topText: String(seoTexts.topText || '').trim(),
      middleText: String(seoTexts.middleText || '').trim(),
      bottomText: String(seoTexts.bottomText || '').trim(),
      bannerUrl,
    },
  };
}
