import { readFile, writeFile, mkdir, access, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { mannequinWearingNote, productSellingPoints, darkShippingPromoSection, TEMPLATE_ASSET_BASE } from './smartstore-template-one.mjs';
import { STORE_BANNER_URL, STORE_BANNER_ASSET_NAMES, storeBannerAsset } from './smartstore-store-banner.mjs';
import { templateMainHeadline } from './smartstore-template-headline.mjs';
import { displaySellingPoints } from './smartstore-selling-points.mjs';
import { defaultSizeGuide, SIZE_GUIDE_FITS, sizeGuideSection, STAFF_AVATAR_ASSET_NAMES } from './smartstore-size-guide.mjs';
import { acquireSharedHeadlessBrowser, releaseSharedHeadlessBrowser } from './browser-connection.mjs';
import {
  buildComplementaryDetailTitle,
  buildSmartstoreStyleLine,
  buildSmartstoreSeoBottomText,
  buildSmartstoreSeoRichHtml,
  sanitizeCustomSeoTopText,
  sanitizeCustomSeoBottomText,
  isLegacyAutoSeoBottomFormat,
} from './smartstore-seo-text.mjs';
import { requireBrandVideo, productVideoOptions } from './smartstore-brand-video.mjs';
import { sanitizeNaverWashingText } from './notice.mjs';

export const TOP_SHIPPING_MOTION_ASSET = 'shipping-top-strip-motion.gif';
export const SHIPPING_COMPARE_MOTION_ASSET = 'shipping-compare-motion.gif';

export const TEMPLATE_ASSET_NAMES = Object.freeze([
  'lotte-department-official.png',
  'giordano-official.png',
  'store.jpg',
  TOP_SHIPPING_MOTION_ASSET,
  SHIPPING_COMPARE_MOTION_ASSET,
  ...STORE_BANNER_ASSET_NAMES,
  ...STAFF_AVATAR_ASSET_NAMES,
]);

export const SMARTSTORE_NATIVE_TEMPLATE_VERSION = 'native-blocks-v2';

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function cleanInline(v) {
  return String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function sanitizeFileSlug(text, fallback = 'item') {
  const s = String(text ?? '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  return s || fallback;
}

/**
 * 사용자 지정 색상별 사진 배치 규칙:
 * - 1컷: [ [0] ]
 * - 2컷: [ [0, 1] ]
 * - 3컷: [ [0], [1, 2] ] (상단 1컷 먼저 크게 + 하단 2컷 나란히)
 * - 4컷: [ [0, 1], [2, 3] ] (상단 2컷 + 하단 2컷 나란히)
 */
export function buildColorPhotoRows(files) {
  const list = Array.isArray(files) ? files.filter(Boolean).slice(0, 4) : [];
  if (list.length === 0) return [];
  if (list.length === 1) return [[list[0]]];
  if (list.length === 2) return [[list[0], list[1]]];
  if (list.length === 3) return [[list[0]], [list[1], list[2]]];
  return [[list[0], list[1]], [list[2], list[3]]];
}

function resolveFitLabel(fitKey) {
  return SIZE_GUIDE_FITS.find(f => f.key === fitKey)?.label || '정사이즈';
}

function cleanColorDisplay(color) {
  const raw = cleanInline(color);
  const m = raw.match(/^(\d{2})\s*(.+)$/);
  return m ? `${m[1]} ${m[2]}` : raw;
}

function resolveSellingPointsList(p) {
  const raw = Array.isArray(p?.smartstoreDetail?.sellingPoints) && p.smartstoreDetail.sellingPoints.length
    ? p.smartstoreDetail.sellingPoints
    : productSellingPoints(p);
  const out = [];
  for (const pt of raw) {
    if (!pt) continue;
    if (pt.manual === true) {
      const title = cleanInline(pt.title);
      if (title) out.push({ title, description: cleanInline(pt.description), manual: true });
      continue;
    }
    const [norm] = displaySellingPoints([pt]);
    const pick = norm || pt;
    const title = cleanInline(pick?.title);
    if (title) out.push({ title, description: cleanInline(pick?.description) });
  }
  return out;
}

function resolveColorGroups(p) {
  const detail = p?.smartstoreDetail || {};
  const colorImages = detail.colorImages || p?.colorImages || {};
  const ordered = [];
  const seen = new Set();
  const displayColors = Array.isArray(detail.displayColors) && detail.displayColors.length
    ? detail.displayColors
    : (Array.isArray(p?.colors) ? p.colors : Object.keys(colorImages));

  for (const color of [...displayColors, ...Object.keys(colorImages)]) {
    if (!color || seen.has(color)) continue;
    const files = [...new Set((Array.isArray(colorImages[color]) ? colorImages[color] : []).filter(Boolean))];
    if (!files.length) continue;
    seen.add(color);
    ordered.push({
      color,
      label: cleanColorDisplay(color),
      source: detail.colorSources?.[color] || 'store-mannequin',
      files: files.slice(0, 4),
      rows: buildColorPhotoRows(files),
    });
  }
  return ordered;
}

function resolveOfficialKeys(p) {
  const images = p?.images || {};
  const hasDetail = Boolean(images.detail);
  const embedded = p?.smartstoreDetail?.embeddedOfficialSections;
  const isIncluded = key =>
    hasDetail && (
      (Array.isArray(embedded) && embedded.includes(key)) ||
      embedded?.[key] === true ||
      embedded?.matches?.[key]?.included === true ||
      (Array.isArray(embedded?.included) && embedded.included.includes(key))
    );
  const keys = [];
  if (images.detail) keys.push('detail');
  if (images.size && images.size !== images.detail && !isIncluded('size')) keys.push('size');
  if (images.check && images.check !== images.detail && !isIncluded('check')) keys.push('check');
  if (images.info && images.info !== images.detail && !isIncluded('info')) keys.push('info');
  return keys;
}

function buildHeaderRichHtml(p, keywords = []) {
  const style = cleanInline(p?.style);
  const toGimo = (s) => String(s || '').replace(/브러[시쉬]드|\bBRUSHED\b/gi, '기모');
  const customHeadline = toGimo(templateMainHeadline(p, '', 3).trim());
  const fallbackTitle = toGimo(cleanInline(p?.smartstoreName || p?.name || p?.rawName || ''));
  const mainTitle = customHeadline || fallbackTitle;
  const displayTitle = customHeadline
    ? customHeadline
    : (style && !mainTitle.includes(style) ? `${mainTitle} ${style}` : mainTitle);
  const displayTitleHtml = displayTitle.split('\n').map(esc).join('<br>');
  const normMain = mainTitle.replace(/\s*\d{6}\s*/g, '').replace(/\s+/g, '');
  const titleHasStyle = Boolean(style && displayTitle.includes(style));
  const stripDuplicateStyle = text => {
    let out = cleanInline(text);
    if (!out) return '';
    if (style && titleHasStyle) {
      const escapedStyle = style.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out
        .replace(new RegExp(`\\s*\\(\\s*${escapedStyle}\\s*\\)`, 'g'), '')
        .replace(new RegExp(`(?:^|\\s)${escapedStyle}(?=\\s|$)`, 'g'), ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    return out;
  };

  const customSeoTop = sanitizeCustomSeoTopText(p?.seoTopText || '');
  const subLines = [];
  if (customSeoTop) {
    // 사용자가 등록기/키워드조회기에서 직접 저장한 상단 SEO 문구를 최우선 반영 (메인 제목과 품번 중복 제거)
    for (const line of customSeoTop.split('\n')) {
      const cleaned = stripDuplicateStyle(line);
      if (!cleaned) continue;
      if (cleaned.replace(/\s*\(\d{5,8}\)\s*/g, '').replace(/\s*\d{6}\s*/g, '').replace(/\s+/g, '') === normMain) continue;
      subLines.push(cleaned);
    }
  } else {
    // 상품명과 유의어를 교차 보완(예: 목폴라↔터틀넥, 여성↔여자, 겨울) + 차별화 키워드 스타일 문장 결합
    const compLine = stripDuplicateStyle(buildComplementaryDetailTitle(p).replace(/\s*\(\d{5,8}\)\s*$/, '').trim());
    const styleLine = stripDuplicateStyle(buildSmartstoreStyleLine(p, keywords, { maxKeywords: 4 }));
    if (compLine && compLine.replace(/\s+/g, '') !== normMain) {
      subLines.push(compLine);
    }
    if (styleLine) {
      subLines.push(styleLine);
    }
  }

  const plainLines = [
    '롯데백화점 동탄점 · 지오다노 공식 매장',
    '',
    displayTitle,
    ...(subLines.length ? ['', ...subLines] : []),
  ];

  const html = [
    `<p style="margin:0;text-align:center;font-size:13px;line-height:1.5;color:#9b1c24;font-weight:700;"><span style="color:#9b1c24;font-size:13px;"><strong>롯데백화점 동탄점 · 지오다노 공식 매장</strong></span></p>`,
    `<p style="margin:0;line-height:1.2;"><br></p>`,
    `<p data-template-main-title="1" data-inline-edit="headline" style="margin:0;text-align:center;font-size:24px;line-height:1.42;color:#111111;font-weight:800;letter-spacing:-0.4px;"><span style="color:#111111;font-size:24px;"><strong>${displayTitleHtml}</strong></span></p>`,
    ...(subLines.length
      ? [
          `<p style="margin:0;line-height:1.2;"><br></p>`,
          `<p data-inline-edit="seoTop" style="margin:0 0 8px;text-align:center;font-size:14px;line-height:1.62;color:#555555;text-wrap:balance;"><span style="color:#555555;font-size:14px;">${subLines.map(esc).join('<br>')}</span></p>`,
        ]
      : []),
  ].join('');

  return { plainText: plainLines.join('\n'), richHtml: html };
}

function buildSellingPointsRichHtml(points) {
  if (!points.length) return null;
  const plainLines = ['[이 상품을 추천하는 핵심 포인트]'];
  const htmlParts = [
    `<p style="margin:0 0 6px;font-size:13px;line-height:1.4;color:#9b1c24;font-weight:700;"><span style="color:#9b1c24;font-size:13px;"><strong>WHY THIS ITEM</strong></span></p>`,
    `<p style="margin:0 0 14px;font-size:20px;line-height:1.4;color:#111111;font-weight:800;"><span style="color:#111111;font-size:20px;"><strong>핵심 포인트 ${points.length}가지</strong></span></p>`,
    `<p style="margin:0;"><br></p>`,
  ];
  points.forEach((pt, idx) => {
    const num = String(idx + 1).padStart(2, '0');
    plainLines.push(`${num}. ${pt.title}${pt.description ? '\n' + pt.description : ''}`);
    htmlParts.push(
      `<p style="margin:0 0 6px;font-size:17px;line-height:1.5;color:#111111;">`
      + `<span style="color:#9b1c24;font-size:17px;"><strong>${num}.</strong></span> `
      + `<span style="color:#111111;font-size:17px;"><strong>${esc(pt.title)}</strong></span>`
      + `</p>`
    );
    if (pt.description) {
      htmlParts.push(
        `<p style="margin:0 0 12px;font-size:15px;line-height:1.72;color:#555555;">`
        + `<span style="color:#555555;font-size:15px;">${esc(pt.description)}</span>`
        + `</p>`
      );
    }
    if (idx < points.length - 1) {
      htmlParts.push(`<p style="margin:0;"><br></p>`);
    }
  });
  return { plainText: plainLines.join('\n'), richHtml: htmlParts.join('') };
}

function buildColorSectionHeaderRichHtml(p, groups) {
  const wearing = cleanInline(mannequinWearingNote(p));
  const hasStoreMannequin = groups.some(g => g.source !== 'official');
  const title = hasStoreMannequin ? '매장 마네킹 실제 착용사진' : '색상별 착용사진';
  const line1 = wearing ? `${wearing} 기준` : '';
  const line2 = '조명에 따라 실제 색감과 다소 차이가 있을 수 있습니다.';

  const plainLines = [title, ...(line1 ? [line1, line2] : [])];
  const html = [
    `<p style="margin:0 0 6px;text-align:center;font-size:13px;line-height:1.4;color:#9b1c24;font-weight:700;"><span style="color:#9b1c24;font-size:13px;"><strong>${hasStoreMannequin ? 'STORE REAL FIT' : 'COLOR GALLERY'}</strong></span></p>`,
    `<p style="margin:0 0 10px;text-align:center;font-size:20px;line-height:1.4;color:#111111;font-weight:800;"><span style="color:#111111;font-size:20px;"><strong>${esc(title)}</strong></span></p>`,
    ...(line1
      ? [
          `<p style="margin:0 0 4px;text-align:center;font-size:15px;line-height:1.6;color:#222222;"><span style="color:#222222;font-size:15px;"><strong>${esc(line1)}</strong></span></p>`,
          `<p style="margin:0 0 12px;text-align:center;font-size:13px;line-height:1.6;color:#777777;"><span style="color:#777777;font-size:13px;">${esc(line2)}</span></p>`,
        ]
      : []),
  ].join('');
  return { plainText: plainLines.join('\n'), richHtml: html };
}

function buildColorTitleRichHtml(group) {
  const html = `<p style="margin:14px 0 6px;font-size:24px;line-height:1.4;color:#141414;font-weight:800;letter-spacing:-0.2px;"><span style="color:#9b1c24;font-size:20px;">▪</span> <span style="color:#141414;font-size:24px;"><strong>${esc(group.label)}</strong></span></p>`;
  return { plainText: group.label, richHtml: html };
}

function buildSizeGuideBlock(p) {
  const rawGuide = p?.smartstoreDetail?.sizeGuide || defaultSizeGuide(p);
  if (!rawGuide || rawGuide.enabled !== true) return null;
  const fitLabel = resolveFitLabel(rawGuide.fitFeel);
  const rows = Array.isArray(rawGuide.rows) ? rawGuide.rows.filter(r => r && (r.size || r.usual || r.body)) : [];
  const staffReviews = (Array.isArray(rawGuide.staffReviews) ? rawGuide.staffReviews : [])
    .filter(s => s?.enabled === true && cleanInline(s?.wornSize));
  const managerTip = cleanInline(rawGuide.managerTip || '');
  if (!rows.length && !staffReviews.length && !managerTip) return null;

  const usualHeader = cleanInline(rawGuide.usualHeader || '평소 호수');
  const plainLines = [
    '[동탄롯데 매장 사이즈 추천 및 스태프 실착 가이드]',
    `전체 핏감: ${fitLabel}${managerTip ? ' · ' + managerTip : ''}`,
  ];
  for (const r of rows) {
    plainLines.push(`- ${cleanInline(r.size)} (${cleanInline(r.usual)}): ${cleanInline(r.body)}`);
  }
  for (const s of staffReviews) {
    const specs = [s.height ? `${s.height}cm` : '', s.weight ? `${s.weight}kg` : '', s.usual ? `평소 ${s.usual}` : ''].filter(Boolean).join(' · ');
    const worn = /착용$/.test(String(s.wornSize)) ? cleanInline(s.wornSize) : `${cleanInline(s.wornSize)} 착용`;
    plainLines.push(`- ${cleanInline(s.label)} (${specs}) → ${worn}${s.note ? ': ' + cleanInline(s.note) : ''}`);
  }

  const tableHtml = rows.length
    ? `<table style="width:100%;border-collapse:collapse;margin:10px 0 14px;font-size:15px;">`
      + `<thead><tr>`
      + `<th style="border:1px solid #d4d4d8;background:#f5f5f4;padding:8px 10px;text-align:center;color:#111111;">사이즈</th>`
      + `<th style="border:1px solid #d4d4d8;background:#f5f5f4;padding:8px 10px;text-align:center;color:#111111;">${esc(usualHeader)}</th>`
      + `<th style="border:1px solid #d4d4d8;background:#f5f5f4;padding:8px 10px;text-align:center;color:#111111;">추천 체형</th>`
      + `</tr></thead><tbody>`
      + rows.map(r =>
          `<tr>`
          + `<td style="border:1px solid #d4d4d8;padding:8px 10px;text-align:center;color:#111111;"><strong>${esc(cleanInline(r.size))}</strong></td>`
          + `<td style="border:1px solid #d4d4d8;padding:8px 10px;text-align:center;color:#333333;">${esc(cleanInline(r.usual))}</td>`
          + `<td style="border:1px solid #d4d4d8;padding:8px 10px;text-align:center;color:#555555;">${esc(cleanInline(r.body))}</td>`
          + `</tr>`
        ).join('')
      + `</tbody></table>`
    : '';

  const staffHtml = staffReviews.map(s => {
    const specs = [s.height ? `${s.height}cm` : '', s.weight ? `${s.weight}kg` : '', s.usual ? `평소 ${s.usual}` : ''].filter(Boolean).join(' · ');
    const worn = /착용$/.test(String(s.wornSize)) ? cleanInline(s.wornSize) : `${cleanInline(s.wornSize)} 착용`;
    return `<p style="margin:0 0 10px;font-size:15px;line-height:1.65;color:#555555;">`
      + `<span style="color:#111111;font-size:15px;"><strong>${esc(cleanInline(s.label))} (${esc(specs)}) → </strong></span>`
      + `<span style="color:#9b1c24;font-size:15px;"><strong>${esc(worn)}</strong></span>`
      + (s.note ? `<br><span style="color:#555555;font-size:15px;">"${esc(cleanInline(s.note))}"</span>` : '')
      + `</p>`;
  }).join('');

  const headHtml = [
    `<p style="margin:0 0 6px;font-size:13px;line-height:1.4;color:#9b1c24;font-weight:700;"><span style="color:#9b1c24;font-size:13px;"><strong>SIZE GUIDE · 동탄롯데 매장 기준</strong></span></p>`,
    `<p style="margin:0 0 8px;font-size:19px;line-height:1.4;color:#111111;font-weight:800;"><span style="color:#111111;font-size:19px;"><strong>사이즈 추천 및 매장 스태프 실착 가이드</strong></span></p>`,
    `<p style="margin:0 0 10px;font-size:15px;line-height:1.6;color:#555555;"><span style="color:#555555;font-size:15px;">전체 핏감: </span><span style="color:#9b1c24;font-size:15px;"><strong>${esc(fitLabel)}</strong></span>`
    + (managerTip ? `<span style="color:#555555;font-size:15px;"> · ${esc(managerTip)}</span>` : '')
    + `</p>`,
  ].join('');

  return {
    plainText: plainLines.join('\n'),
    richHtml: headHtml + tableHtml + staffHtml,
    fallbackTextHtml: headHtml
      + rows.map(r => `<p style="margin:0 0 6px;font-size:15px;color:#333333;"><strong>${esc(cleanInline(r.size))}</strong> (${esc(cleanInline(r.usual))}) · ${esc(cleanInline(r.body))}</p>`).join('')
      + staffHtml,
    rows,
    staffReviews,
    fitLabel,
    usualHeader,
    managerTip,
  };
}

function buildOfficialHeadingRichHtml() {
  const plainText = '디테일까지, 차근차근 살펴보세요.\n공식 실측 사이즈 · 체크포인트 · 상품정보고시';
  const richHtml = [
    `<p style="margin:0 0 6px;text-align:center;font-size:13px;line-height:1.4;color:#9b1c24;font-weight:700;"><span style="color:#9b1c24;font-size:13px;"><strong>OFFICIAL DETAIL</strong></span></p>`,
    `<p style="margin:0 0 8px;text-align:center;font-size:20px;line-height:1.4;color:#111111;font-weight:800;"><span style="color:#111111;font-size:20px;"><strong>디테일까지, 차근차근 살펴보세요.</strong></span></p>`,
    `<p style="margin:0 0 12px;text-align:center;font-size:14px;line-height:1.6;color:#666666;"><span style="color:#666666;font-size:14px;">공식 실측 사이즈 · 체크포인트 · 상품정보고시</span></p>`,
  ].join('');
  return { plainText, richHtml };
}

function formatMobileFaqText(rawFaqText) {
  return String(rawFaqText || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => {
      if (!/^A\.\s*/.test(line)) return line;
      // 모바일에서 긴 답변 문장이 한 덩어리로 뭉치지 않도록 문장 끝(. )마다 자연스럽게 줄바꿈
      return line.replace(/\.\s+(?=[가-힣A-Za-z0-9(])/g, '.\n');
    })
    .join('\n');
}

function buildSpecAndFaqBlocks(p, keywords = []) {
  const style = cleanInline(p?.style);
  const material = cleanInline(p?.material || '');
  const colors = (Array.isArray(p?.colors) ? p.colors : []).map(cleanColorDisplay).filter(Boolean);
  const sizes = (Array.isArray(p?.sizes) ? p.sizes : []).map(cleanInline).filter(Boolean);
  const country = cleanInline(p?.country || p?.origin || '');
  const manufactured = cleanInline(p?.manufactured || p?.manufactureDate || '');
  const washing = sanitizeNaverWashingText(cleanInline(p?.washing || p?.care || ''));

  // 모바일 360px에서 왼쪽 열이 2줄로 꺾이지 않도록 짧은 항목명 사용
  const specRows = [
    ['품번', `${style ? style + ' · ' : ''}지오다노 백화점 정품`],
    ...(material ? [['소재', material]] : []),
    ...(colors.length ? [['색상', `${colors.join(', ')} (총 ${colors.length}종)`]] : []),
    ...(sizes.length ? [['사이즈', sizes.join(', ')]] : []),
    ...(country || manufactured ? [['제조', [country, manufactured].filter(Boolean).join(' · ')]] : []),
    ...(washing ? [['세탁', washing]] : []),
  ];

  const specPlain = ['[상품 공식 스펙 및 관리 안내]', ...specRows.map(([k, v]) => `${k}: ${v}`)].join('\n');
  const specHead = `<p style="margin:0 0 6px;font-size:13px;color:#9b1c24;font-weight:700;"><span style="color:#9b1c24;font-size:13px;"><strong>SPECIFICATION</strong></span></p>`
    + `<p style="margin:0 0 12px;font-size:20px;color:#111111;font-weight:800;"><span style="color:#111111;font-size:20px;"><strong>상품 공식 스펙 · 관리 안내</strong></span></p>`;
  const specTableHtml = specHead
    + `<table style="width:100%;border-collapse:collapse;margin:8px 0 16px;font-size:15px;"><tbody>`
    + specRows.map(([k, v]) =>
        `<tr><th style="width:24%;border:1px solid #d4d4d8;background:#f5f5f4;padding:10px 8px;text-align:left;color:#111111;white-space:nowrap;">${esc(k)}</th>`
        + `<td style="border:1px solid #d4d4d8;padding:10px 10px;text-align:left;color:#444444;line-height:1.6;">${esc(v)}</td></tr>`
      ).join('')
    + `</tbody></table>`;
  const specFallbackHtml = specHead
    + specRows.map(([k, v]) => `<p style="margin:0 0 8px;font-size:15px;line-height:1.65;color:#444444;"><strong>${esc(k)}</strong> · ${esc(v)}</p>`).join('');

  // 최하단 AEO Q&A + 동탄롯데 구매혜택/출고/교환 안내 (사용자 수동 저장 seoBottomText 우선 반영 · 구버전 '■' 자동 저장본은 최신 AEO/GEO 본문으로 자동 업그레이드)
  const rawCustomSeoBottom = sanitizeCustomSeoBottomText(p?.seoBottomText || '');
  const customSeoBottom = isLegacyAutoSeoBottomFormat(rawCustomSeoBottom) ? '' : rawCustomSeoBottom;
  const fullBottom = customSeoBottom || buildSmartstoreSeoBottomText(p, keywords, { includePoints: false });
  const faqStart = fullBottom.indexOf('[자주 묻는 질문]');
  const faqSource = faqStart >= 0 ? fullBottom.slice(faqStart).trim() : fullBottom;
  const faqText = formatMobileFaqText(faqSource);
  const faqRichHtml = buildSmartstoreSeoRichHtml(faqText, { fontSize: 16 });

  return {
    specRows,
    specPlain,
    specTableHtml,
    specFallbackHtml,
    faqText,
    faqRichHtml,
  };
}

function buildStoreTrustInfoRichHtml() {
  // 위 당일 출고 카드와 중복되는 정품·11:30 출고 문구를 줄이고 오프라인 매장 고유 정보에 집중
  const plainLines = [
    '[지오다노 롯데백화점 동탄점 오프라인 공식 매장]',
    '매장 위치: 경기도 화성시 동탄역로 160 · 롯데백화점 동탄점 지하 1층 지오다노',
    '상담 전화: 031-8036-3539 (평일 10:30~20:00 · 주말 10:30~20:30)',
    '※ 매장 응대로 통화가 지연될 수 있어 상품 문의·Q&A 이용을 권장합니다.',
  ];
  const richHtml = [
    `<p style="margin:0 0 6px;font-size:13px;line-height:1.4;color:#9b1c24;font-weight:700;"><span style="color:#9b1c24;font-size:13px;"><strong>OFFICIAL OFFLINE STORE</strong></span></p>`,
    `<p style="margin:0 0 12px;font-size:20px;line-height:1.38;color:#111111;font-weight:800;"><span style="color:#111111;font-size:20px;"><strong>지오다노 롯데백화점 동탄점</strong></span></p>`,
    `<p style="margin:0 0 10px;font-size:15px;line-height:1.7;color:#444444;">`
    + `<span style="color:#111111;font-size:15px;"><strong>매장 위치</strong></span><br>`
    + `경기도 화성시 동탄역로 160<br>`
    + `롯데백화점 동탄점 지하 1층 지오다노</p>`,
    `<p style="margin:0 0 8px;font-size:15px;line-height:1.7;color:#444444;">`
    + `<span style="color:#111111;font-size:15px;"><strong>상담 전화 · 영업시간</strong></span><br>`
    + `<span style="color:#111111;font-size:18px;"><strong>031-8036-3539</strong></span><br>`
    + `평일 10:30~20:00 · 주말 10:30~20:30<br>`
    + `<span style="color:#777777;font-size:13px;">※ 매장 응대로 통화가 지연될 수 있어 상품 문의·Q&amp;A 권장</span></p>`,
  ].join('');
  return { plainText: plainLines.join('\n'), richHtml };
}

function buildTopShippingStripHtml() {
  return `<div data-top-shipping-strip="1" style="width:100%;background:#141414;border-left:6px solid #9b1c24;padding:24px 28px;display:flex;align-items:center;justify-content:center;gap:16px;box-sizing:border-box;">`
    + `<span data-strip-badge="1" style="display:inline-block;padding:8px 16px;background:#9b1c24;color:#ffffff;font-size:22px;font-weight:800;letter-spacing:-0.3px;white-space:nowrap;flex-shrink:0;">동탄점 단독 · 주 7일 출고</span>`
    + `<span data-strip-copy="1" style="font-size:26px;font-weight:700;color:#ffffff;letter-spacing:-0.5px;line-height:1.3;white-space:nowrap;">토·일·공휴일도 11:30 전 결제 당일 직출고</span>`
    + `</div>`;
}

function buildShippingCompareCardHtml() {
  const weekdays = ['월', '화', '수', '목', '금']
    .map(d => `<span style="width:42px;height:42px;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid #ddd7cc;background:#ffffff;font-size:20px;font-weight:800;color:#3d3a35;">${d}</span>`)
    .join('');
  const weekend = ['토', '일']
    .map(d => `<span style="width:42px;height:42px;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid #9b1c24;background:#9b1c24;font-size:20px;font-weight:800;color:#ffffff;">${d}</span>`)
    .join('');
  return `<section data-shipping-promo="1" data-shipping-compare-card="1" style="width:100%;background:#ffffff;border-top:4px solid #141414;border-bottom:1px solid #ddd7cc;padding:48px 44px 40px;color:#141414;box-sizing:border-box;">`
    + `<div data-ship-head="1" style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:28px;">`
    + `<h2 style="margin:0;font-size:45px;font-weight:800;line-height:1.2;letter-spacing:-1.3px;color:#141414;">주말에도 쉬지 않고 출고합니다</h2>`
    + `<span style="flex-shrink:0;font-size:22px;font-weight:800;color:#9b1c24;white-space:nowrap;">오전 11:30 마감</span>`
    + `</div>`
    + `<div data-ship-compare="1" style="border-top:2px solid #141414;border-bottom:1.5px solid #ddd7cc;margin-bottom:24px;">`
    + `<div data-compare-row="other" style="display:grid;grid-template-columns:166px minmax(0,1fr) auto;align-items:center;gap:14px;padding:23px 20px;background:#f7f5f0;color:#6e6961;">`
    + `<div style="font-size:21px;font-weight:700;white-space:nowrap;">일반 매장</div>`
    + `<div>`
    + `<div data-compare-title="1" style="font-size:25px;font-weight:800;letter-spacing:-0.6px;line-height:1.3;white-space:nowrap;">주말 주문 → 월요일 출고</div>`
    + `<div data-compare-desc="1" style="margin-top:6px;font-size:20px;font-weight:600;color:#6e6961;line-height:1.3;">평균 화~수요일 수령</div>`
    + `</div>`
    + `<span style="padding:9px 16px;background:#e2dcd1;color:#6e6961;font-size:19px;font-weight:800;white-space:nowrap;">주말 휴무</span>`
    + `</div>`
    + `<div data-compare-row="ours" style="display:grid;grid-template-columns:166px minmax(0,1fr) auto;align-items:center;gap:14px;padding:23px 20px 23px 15px;background:#141414;color:#ffffff;border-top:1px solid #ddd7cc;border-left:5px solid #9b1c24;">`
    + `<div style="font-size:21px;font-weight:800;color:#ff9fa4;white-space:nowrap;">동탄롯데 지오다노</div>`
    + `<div>`
    + `<div data-compare-title="1" style="font-size:25px;font-weight:800;letter-spacing:-0.6px;line-height:1.3;white-space:nowrap;color:#ffffff;">토·일·공휴일 11:30 전 → <strong style="color:#ff9fa4;">당일 출고</strong></div>`
    + `<div data-compare-desc="1" style="margin-top:6px;font-size:20px;font-weight:600;color:#c9c4bc;line-height:1.3;">빠르면 <strong style="color:#ffffff;font-weight:800;">익일 또는 월요일 수령 가능</strong></div>`
    + `</div>`
    + `<span style="padding:9px 16px;background:#9b1c24;color:#ffffff;font-size:19px;font-weight:800;white-space:nowrap;">주 7일 출고</span>`
    + `</div>`
    + `</div>`
    + `<div data-cal-foot="1" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">`
    + `<div data-cal-grid="1" style="display:flex;gap:5px;flex-shrink:0;">${weekdays}${weekend}</div>`
    + `<p data-ship-note="1" style="margin:0;font-size:17px;font-weight:600;color:#6e6961;text-align:right;line-height:1.4;white-space:nowrap;">정기휴무일 제외 · 재고 소진 시 2~3일 · 택배사별 상이</p>`
    + `</div>`
    + `</section>`;
}

function buildStoreBannerCardHtml() {
  return `<section data-store-banner-card="1" style="width:100%;background:#141414;border-top:4px solid #9b1c24;padding:52px 52px 50px;position:relative;overflow:hidden;box-sizing:border-box;">`
    + `<div data-banner-head="1" style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:22px;border-bottom:1px solid rgba(255,255,255,0.14);margin-bottom:32px;">`
    + `<span class="ss1-en" style="font-size:20px;font-weight:700;letter-spacing:1.8px;color:#e5a9ac;">LOTTE DEPARTMENT STORE × GIORDANO</span>`
    + `<span style="font-size:20px;font-weight:600;color:#b8b3aa;">관심고객 5만+ 공식관</span>`
    + `</div>`
    + `<div data-banner-body="1" style="display:flex;align-items:flex-end;justify-content:space-between;gap:32px;">`
    + `<div>`
    + `<h2 style="margin:0 0 16px;font-size:46px;font-weight:800;line-height:1.25;letter-spacing:-1.1px;color:#ffffff;">동탄롯데 지오다노<br>신상 · 인기템 전체 보기</h2>`
    + `<p style="margin:0;font-size:22px;font-weight:500;line-height:1.55;color:#c7c3bc;">지금 보신 상품과 어울리는 아우터 · 이너 · 팬츠를<br>백화점 공식 스토어에서 바로 확인해 보세요.</p>`
    + `</div>`
    + `<div data-banner-cta="1" style="flex-shrink:0;display:inline-flex;align-items:center;gap:18px;padding:22px 34px;background:#9b1c24;color:#ffffff;font-size:26px;font-weight:800;letter-spacing:-0.4px;white-space:nowrap;">`
    + `<span>스토어 바로가기</span>`
    + `<span style="font-size:28px;line-height:1;">→</span>`
    + `</div>`
    + `</div>`
    + `</section>`;
}

export function buildSmartstoreDetail(p, options = {}) {
  if (p?.smartstoreDetail?.style && String(p.smartstoreDetail.style) !== String(p?.style || '')) {
    throw Error('다른 품번의 스마트스토어 상세 자료는 사용할 수 없습니다.');
  }
  const assetBase = options.assetBase || TEMPLATE_ASSET_BASE;
  const imageUrl = options.imageUrl || (src => src);
  const points = resolveSellingPointsList(p);
  const colorGroups = resolveColorGroups(p);
  const officialKeys = resolveOfficialKeys(p);
  const wearing = cleanInline(mannequinWearingNote(p));
  const bannerFile = storeBannerAsset(p);
  const header = buildHeaderRichHtml(p, options.keywords || []);
  const sizeGuide = buildSizeGuideBlock(p);
  const specFaq = buildSpecAndFaqBlocks(p, options.keywords || []);

  const heroSrc = p?.smartstoreDetail?.heroImage
    || colorGroups[0]?.files?.[0]
    || p?.images?.main
    || null;

  const totalColorImages = colorGroups.reduce((sum, g) => sum + g.rows.length, 0);
  const summaryText = `템플릿 3 · 네이티브 블록형 (SEO·GEO·AEO) · 텍스트·표 네이티브 + 색상별 사진 ${totalColorImages}행 (2컷 / 3컷=1+2) + 공식상세 + 배너`;
  const showPreviewBar = options.includeNavigation !== false;

  let body = '';
  if (showPreviewBar) {
    // 미리보기 전용 상단 안내 + 순수 CSS 크롤러 시선 토글 (CSP script-src 'none' 100% 호환)
    body += `<input type="checkbox" id="nativeCrawlerToggle" class="native-crawler-chk" />`;
    body += `<div class="native-meta-bar">`
      + `<span>${esc(summaryText)}</span>`
      + `<label for="nativeCrawlerToggle" class="native-crawler-btn">SEO·GEO·AEO 크롤러 시선 전환</label>`
      + `</div>`;
  }

  body += `<div data-smartstore-template="3" class="se-native-root">`;

  // 1. 로고(좌 롯데백화점 · 우 지오다노) + 최상단 SEO/GEO 헤더
  body += `<div class="se-logo">`
    + `<img class="se-logo-lotte" src="${esc(imageUrl(assetBase + 'lotte-department-official.png'))}" alt="롯데백화점 공식 로고" />`
    + `<img class="se-logo-giordano" src="${esc(imageUrl(assetBase + 'giordano-official.png'))}" alt="지오다노 공식 로고" />`
    + `</div>`;
  body += `<section class="se-block se-pad" data-crawl="readable"><span class="crawl-tag">SEO · GEO 최상단 헤더 (네이티브 텍스트)</span>${header.richHtml}</section>`;

  const altProductBase = cleanInline(
    String(p?.smartstoreName || p?.name || p?.rawName || '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/브러[시쉬]드|\bBRUSHED\b/gi, '기모')
  );
  const altPrefix = altProductBase
    ? (altProductBase.includes('지오다노') ? altProductBase : `지오다노 ${altProductBase}`)
    : '지오다노 상품';

  // 2. 대표 히어로 사진 1장 + ① 상단 1초 각인 주 7일 출고 바 (미리보기·업로드는 모션 GIF, 수동 저장 PNG는 정적 HTML)
  if (heroSrc) {
    const heroCap = wearing ? `동탄롯데 매장 실물 촬영 · ${wearing}` : '동탄롯데 매장 실물 촬영';
    const heroAlt = `${altPrefix} ${heroCap}`;
    body += `<figure class="se-media" data-crawl="readable" data-inline-edit="heroPhoto" data-photo-src="${esc(heroSrc)}"><img src="${esc(imageUrl(heroSrc))}" alt="${esc(heroAlt)}" />`
      + `<figcaption class="se-cap">${esc(heroCap)}</figcaption></figure>`;
  }
  body += `<div class="se-top-shipping-strip" data-crawl="readable">`
    + `<span class="crawl-tag" style="margin:8px 36px 4px;">동탄점 단독 주 7일 출고 · 상단 1초 각인 모션 GIF</span>`
    + (showPreviewBar
      ? `<div data-top-shipping-strip="1"><img src="${esc(imageUrl(assetBase + TOP_SHIPPING_MOTION_ASSET))}" alt="동탄점 단독 주 7일 출고 · 토·일·공휴일도 11:30 전 결제 당일 직출고" style="display:block;width:100%;height:auto;" /></div>`
      : buildTopShippingStripHtml())
    + `</div>`;

  // 3. 핵심 소구점 (네이티브 텍스트/인용구)
  if (points.length) {
    body += `<hr class="se-hr" />`;
    body += `<section class="se-block se-pad" data-crawl="readable" data-inline-section="sellingPoints"><span class="crawl-tag">GEO · AEO 핵심 소구점 (네이티브 텍스트)</span>`
      + `<p class="se-kicker">WHY THIS ITEM</p><h2 class="se-h2">핵심 포인트 ${points.length}가지</h2>`
      + points.map((pt, idx) =>
          `<blockquote class="se-quote" data-inline-edit="sellingPoint" data-point-index="${idx}"><strong>${String(idx + 1).padStart(2, '0')}. ${esc(pt.title)}</strong>`
          + (pt.description ? `<br/><span>${esc(pt.description)}</span>` : '')
          + `</blockquote>`
        ).join('')
      + `</section><hr class="se-hr" />`;
  }

  // 4. 색상별 착용사진 (2컷 나란히 / 3컷 = 상단 1컷 + 하단 2컷)
  if (colorGroups.length) {
    const secHead = buildColorSectionHeaderRichHtml(p, colorGroups);
    body += `<section class="se-block se-pad" data-crawl="readable"><span class="crawl-tag">SEO · 색상별 실착 섹션 (품절 시 ONE에서 바로 수정/삭제 가능)</span>${secHead.richHtml}</section>`;
    for (const g of colorGroups) {
      const titleBlock = buildColorTitleRichHtml(g);
      body += `<section class="se-block se-pad" data-crawl="readable" data-inline-edit="colorGroup" data-color="${esc(g.color)}" data-color-label="${esc(g.label)}" data-photo-count="${g.files.length}">${titleBlock.richHtml}</section>`;
      const photoKindLabel = g.source === 'official' ? '공식 상품 사진' : '착용사진';
      let photoIdx = 0;
      for (const row of g.rows) {
        if (row.length === 1) {
          const i0 = photoIdx++;
          body += `<figure class="se-media" data-crawl="readable" data-inline-edit="colorPhoto" data-color="${esc(g.color)}" data-photo-index="${i0}" data-photo-src="${esc(row[0])}"><img src="${esc(imageUrl(row[0]))}" alt="${esc(altPrefix)} ${esc(g.label)} ${photoKindLabel}" /></figure>`;
        } else {
          const i0 = photoIdx++;
          const i1 = photoIdx++;
          body += `<div class="se-row-2" data-crawl="readable">`
            + `<img data-inline-edit="colorPhoto" data-color="${esc(g.color)}" data-photo-index="${i0}" data-photo-src="${esc(row[0])}" src="${esc(imageUrl(row[0]))}" alt="${esc(altPrefix)} ${esc(g.label)} ${photoKindLabel} 1" />`
            + `<img data-inline-edit="colorPhoto" data-color="${esc(g.color)}" data-photo-index="${i1}" data-photo-src="${esc(row[1])}" src="${esc(imageUrl(row[1]))}" alt="${esc(altPrefix)} ${esc(g.label)} ${photoKindLabel} 2" />`
            + `</div>`;
        }
      }
    }
    body += `<hr class="se-hr" />`;
  }

  // 5. 동탄점 사이즈 가이드 + 스태프 실착 (독립 디자인 카드 이미지화)
  const sizeGuideCardHtml = sizeGuideSection(p, {
    mannequinNote: wearing,
    assetBase,
    imageUrl,
    usePhotoAvatars: true,
  });
  if (sizeGuideCardHtml) {
    body += `<div class="se-size-guide-card" data-crawl="readable">`
      + `<span class="crawl-tag" style="margin:12px 36px 0;">동탄점 사이즈 추천 가이드 (독립 카드 JPEG 1장)</span>`
      + sizeGuideCardHtml
      + `</div>`;
    body += `<hr class="se-hr" />`;
  }

  // 6. 본사 공식 상세 원본
  if (officialKeys.length) {
    const offHead = buildOfficialHeadingRichHtml();
    const officialKeyLabel = { detail: '공식 상세 안내', size: '공식 실측 사이즈표', check: '공식 체크포인트', info: '공식 상품정보고시' };
    body += `<section data-official-detail="1" class="se-block" data-crawl="readable">`
      + `<div class="se-pad"><span class="crawl-tag">본사 공식 원본 (업로드 시 6500px 기준 2등분 JPEG)</span>${offHead.richHtml}</div>`;
    for (const key of officialKeys) {
      const keyDesc = officialKeyLabel[key] || '공식 상세 이미지';
      body += `<figure class="se-media"><img src="${esc(imageUrl(p.images[key]))}" alt="${esc(altPrefix)} ${esc(keyDesc)}" /></figure>`;
    }
    body += `</section><hr class="se-hr" />`;
  } else {
    body += `<div data-official-detail="1"></div>`;
  }

  // 6-2. 주 7일 당일 출고 차별점 비교 카드 (②-A안 모션 GIF, 수동 저장 PNG는 정적 HTML)
  body += `<div class="se-shipping-card" data-crawl="readable">`
    + `<span class="crawl-tag" style="margin:12px 36px 0;">동탄점 주 7일 당일 출고 차별점 비교 카드 (모션 GIF 1장)</span>`
    + (showPreviewBar
      ? `<section data-shipping-promo="1" data-shipping-compare-card="1"><img src="${esc(imageUrl(assetBase + SHIPPING_COMPARE_MOTION_ASSET))}" alt="주말에도 쉬지 않고 출고합니다 · 토·일·공휴일 11:30 전 당일 출고 · 빠르면 익일 또는 월요일 수령 가능" style="display:block;width:100%;height:auto;" /></section>`
      : buildShippingCompareCardHtml())
    + `</div><hr class="se-hr" />`;

  // 7. 스토어 링크 배너 1장(2안 딥 차콜 풀폭 백화점 배너) + 동탄롯데백화점 매장 실사 신뢰 섹션
  const storeTrust = buildStoreTrustInfoRichHtml();
  body += `<div data-store-banner="1" class="se-store-banner-card" data-crawl="readable"><span class="crawl-tag" style="margin:12px 36px 0;">스토어 링크 배너 (자동 링크 연결 · 사계절 공용)</span>`
    + buildStoreBannerCardHtml()
    + `<p class="se-cap">배너 클릭 시 롯데백화점 동탄점 지오다노 공식 스토어로 이동합니다.</p></div><hr class="se-hr" />`;
  body += `<figure data-store-footer="1" class="se-media se-fit" data-crawl="readable"><span class="crawl-tag">동탄롯데백화점 오프라인 매장 실사 (store.jpg)</span>`
    + `<img src="${esc(imageUrl(assetBase + 'store.jpg'))}" alt="지오다노 롯데백화점 동탄점 지하 1층 오프라인 공식 매장 전경" />`
    + `</figure>`
    + `<section class="se-block se-pad" data-crawl="readable"><span class="crawl-tag">SEO · GEO · AEO 오프라인 공식 매장 정보 (주소·전화·영업시간·당일출고)</span>${storeTrust.richHtml}</section><hr class="se-hr" />`;

  // 8. 공식 스펙표 + 동탄롯데 구매혜택/출고/교환 안내 + AEO FAQ
  body += `<section class="se-block se-pad" data-crawl="readable"><span class="crawl-tag">SEO · GEO 공식 스펙표 (네이티브 표)</span>${specFaq.specTableHtml}</section>`;
  body += `<section class="se-block se-pad" data-crawl="readable" data-inline-edit="seoBottom"><span class="crawl-tag">AEO 자주 묻는 질문 · 구매혜택 · 출고 · 교환 안내 (네이티브 통합)</span>${specFaq.faqRichHtml}</section>`;

  body += `</div>`;

  const pf = options.pretendardFonts || {};
  const fontFaceCss = [
    pf.pretSemi ? `@font-face{font-family:'Pretendard';src:url('${pf.pretSemi}') format('woff2');font-weight:500 600;font-style:normal;}` : '',
    pf.pretBold ? `@font-face{font-family:'Pretendard';src:url('${pf.pretBold}') format('woff2');font-weight:700;font-style:normal;}` : '',
    pf.pretExtra ? `@font-face{font-family:'Pretendard';src:url('${pf.pretExtra}') format('woff2');font-weight:800;font-style:normal;}` : '',
    pf.pop500 ? `@font-face{font-family:'Poppins';src:url('${pf.pop500}') format('woff2');font-weight:500;font-style:normal;}` : '',
    pf.pop700 ? `@font-face{font-family:'Poppins';src:url('${pf.pop700}') format('woff2');font-weight:700;font-style:normal;}` : '',
  ].filter(Boolean).join('\n');

  const styleCss = `
    ${fontFaceCss}
    * { box-sizing: border-box; }
    body { margin: 0; background: #ffffff; color: #222222; font-family: 'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif; font-size: 16px; line-height: 1.7; word-break: keep-all; }
    .native-crawler-chk { display: none; }
    .native-meta-bar { position: sticky; top: 0; z-index: 20; background: #111827; color: #f9fafb; padding: 10px 18px; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 13px; }
    .native-crawler-btn { cursor: pointer; background: #374151; color: #f9fafb; padding: 5px 11px; border-radius: 6px; font-weight: 700; white-space: nowrap; }
    .native-crawler-chk:checked + .native-meta-bar .native-crawler-btn { background: #10b981; color: #052e16; }
    .se-native-root { max-width: 860px; margin: 0 auto; background: #ffffff; padding-bottom: 40px; }
    .se-logo { padding: 26px 36px 28px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    .se-logo img { height: 36px; width: auto; display: block; }
    .se-logo img.se-logo-giordano { height: 20px; }
    .se-pad { padding: 12px 36px; }
    .se-block { position: relative; }
    .se-kicker { margin: 0 0 6px; font-size: 13px; font-weight: 700; color: #9b1c24; letter-spacing: 0.4px; }
    .se-h2 { margin: 0 0 12px; font-size: 20px; font-weight: 800; color: #111111; line-height: 1.4; }
    .se-quote { margin: 10px 0; padding: 6px 0 6px 16px; border-left: 3px solid #9b1c24; color: #555555; }
    .se-quote strong { color: #111111; }
    .se-hr { margin: 18px 0; border: 0; border-top: 1px solid #d4d4d8; width: 100%; }
    .se-media { margin: 0 0 8px; }
    .se-media img { display: block; width: 100%; height: auto; }
    .se-media.se-fit { padding: 8px 36px; }
    .se-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 8px; }
    .se-row-2 img { display: block; width: 100%; height: auto; object-fit: cover; }
    .se-cap { margin: 0 0 14px; padding: 6px 20px; text-align: center; font-size: 14px; color: #666666; }
    .crawl-tag { display: none; font-size: 12px; font-weight: 700; color: #047857; background: #ecfdf5; border: 1px solid #6ee7b7; border-radius: 4px; padding: 2px 8px; margin-bottom: 8px; }
    .native-crawler-chk:checked ~ .se-native-root [data-crawl="readable"] { outline: 2px dashed #10b981; outline-offset: -2px; background-color: rgba(16, 185, 129, 0.04); }
    .native-crawler-chk:checked ~ .se-native-root .crawl-tag { display: inline-block; }
    @media (max-width: 520px) {
      .se-native-root { overflow-x: hidden; }
      .se-logo { padding: 20px 18px 20px; }
      .se-logo img { height: 28px; }
      .se-logo img.se-logo-giordano { height: 15px; }
      .se-pad { padding: 10px 18px; }
      .se-media.se-fit { padding: 8px 18px; }
      .se-size-guide-card section[data-size-guide],
      .se-shipping-card section[data-shipping-promo],
      .se-shipping-card section[data-shipping-compare-card] { padding: 24px 16px !important; }
      .se-top-shipping-strip [data-top-shipping-strip] { padding: 14px 16px !important; flex-direction: column !important; align-items: flex-start !important; gap: 8px !important; }
      .se-top-shipping-strip [data-strip-badge] { font-size: 13px !important; padding: 5px 10px !important; }
      .se-top-shipping-strip [data-strip-copy] { font-size: 14px !important; }
      .se-shipping-card section[data-shipping-compare-card] h2 { font-size: 24px !important; }
      .se-shipping-card [data-ship-head] span,
      .se-shipping-card [data-cal-head] span { font-size: 12px !important; }
      .se-shipping-card [data-ship-sub] { font-size: 14px !important; margin-bottom: 18px !important; }
      .se-shipping-card [data-cal-grid] { gap: 4px !important; }
      .se-shipping-card [data-cal-day] { padding: 8px 2px !important; }
      .se-shipping-card [data-cal-day] > div:first-child { font-size: 14px !important; }
      .se-shipping-card [data-cal-day] > div:last-child { font-size: 10px !important; }
      .se-shipping-card [data-ship-compare] { margin-bottom: 16px !important; }
      .se-shipping-card [data-compare-row] { grid-template-columns: 1fr !important; gap: 6px !important; padding: 14px 14px !important; }
      .se-shipping-card [data-compare-title] { font-size: 16px !important; white-space: normal !important; }
      .se-shipping-card [data-cal-grid] span { width: 32px !important; height: 32px !important; font-size: 14px !important; }
      .se-shipping-card [data-compare-desc],
      .se-shipping-card [data-ship-note] { font-size: 13px !important; text-align: left !important; }
      .se-store-banner-card section[data-store-banner-card] { padding: 28px 20px !important; }
      .se-store-banner-card [data-banner-head] span { font-size: 13px !important; letter-spacing: 0.8px !important; }
      .se-store-banner-card [data-banner-body] { flex-direction: column !important; align-items: flex-start !important; gap: 18px !important; }
      .se-store-banner-card [data-banner-body] h2 { font-size: 26px !important; }
      .se-store-banner-card [data-banner-body] p { font-size: 14px !important; }
      .se-store-banner-card [data-banner-cta] { font-size: 16px !important; padding: 13px 20px !important; }
      .se-shipping-card [data-shipping-rows] > div { grid-template-columns: 1fr !important; gap: 6px !important; }
      .se-size-guide-card table th, .se-size-guide-card table td { padding: 10px 6px !important; font-size: 14px !important; width: auto !important; }
    }
  `;

  return {
    html: body,
    style: styleCss,
    points,
    template: SMARTSTORE_NATIVE_TEMPLATE_VERSION,
    templateVariant: 3,
    templateLabel: '템플릿 3 (네이티브)',
  };
}

export function smartstoreDetailDocument(p, options = {}) {
  const built = buildSmartstoreDetail(p, options);
  const title = cleanInline(p?.smartstoreName || p?.name || p?.style || '스마트스토어 상세');
  return {
    ...built,
    html: `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${built.style}</style></head><body>${built.html}</body></html>`,
  };
}

async function splitImageVerticallyJpeg(inputBuffer, destDir, prefix, { maxHeight = 2200, quality = 90 } = {}) {
  const normalized = await sharp(inputBuffer, { limitInputPixels: false })
    .rotate()
    .resize({ width: 860, withoutEnlargement: true })
    .png()
    .toBuffer();
  const meta = await sharp(normalized, { limitInputPixels: false }).metadata();
  const width = meta.width || 860;
  const height = meta.height || 0;
  if (!height) return [];

  const splitYs = [0];
  if (height > maxHeight) {
    const sampleW = Math.min(215, width);
    const raw = await sharp(normalized, { limitInputPixels: false })
      .resize({ width: sampleW, height, fit: 'fill', kernel: 'nearest' })
      .greyscale()
      .raw()
      .toBuffer();
    const isSafe = new Uint8Array(height);
    const spread = new Uint8Array(height);
    for (let y = 0; y < height; y++) {
      const off = y * sampleW;
      let min = 255, max = 0, sum = 0;
      for (let x = 0; x < sampleW; x++) {
        const v = raw[off + x];
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
      }
      const sp = max - min;
      spread[y] = sp;
      if ((sp <= 8 && sum / sampleW >= 235) || sp <= 3) isSafe[y] = 1;
    }
    const bands = [];
    let y = 0;
    while (y < height) {
      if (!isSafe[y]) { y++; continue; }
      const s = y;
      while (y < height && isSafe[y]) y++;
      if (y - s >= 8) bands.push({ mid: Math.floor((s + y) / 2), len: y - s });
    }
    let cursor = 0;
    while (height - cursor > maxHeight) {
      const minCut = cursor + Math.floor(maxHeight * 0.45);
      const maxCut = Math.min(cursor + maxHeight, height - 450);
      if (maxCut <= minCut) break;
      const inRange = bands.filter(b => b.mid >= minCut && b.mid <= maxCut);
      const thick = inRange.filter(b => b.len >= 18);
      let chosen = thick.length ? thick[thick.length - 1].mid : (inRange.length ? inRange[inRange.length - 1].mid : null);
      if (!chosen) {
        let bestY = maxCut, bestSp = 999;
        for (let sy = maxCut; sy >= Math.max(minCut, maxCut - 600); sy--) {
          if (spread[sy] < bestSp) { bestSp = spread[sy]; bestY = sy; if (bestSp <= 2) break; }
        }
        chosen = bestY;
      }
      if (!chosen || chosen <= cursor) break;
      splitYs.push(chosen);
      cursor = chosen;
    }
  }
  splitYs.push(height);

  const outFiles = [];
  for (let i = 0; i < splitYs.length - 1; i++) {
    const top = splitYs[i];
    const h = splitYs[i + 1] - top;
    if (h < 20) continue;
    const outPath = path.join(destDir, `${prefix}-${String(i + 1).padStart(2, '0')}.jpg`);
    const buf = await sharp(normalized, { limitInputPixels: false })
      .extract({ left: 0, top, width, height: h })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
    await writeFile(outPath, buf);
    outFiles.push(outPath);
  }
  return outFiles;
}

async function readFileWithRetry(filePath) {
  let lastErr;
  for (let i = 0; i < 5; i++) {
    try { return await readFile(filePath); } catch (err) {
      lastErr = err;
      if (!['UNKNOWN', 'EBUSY', 'EPERM', 'EACCES'].includes(err?.code)) throw err;
      await new Promise(r => setTimeout(r, 80 * (i + 1)));
    }
  }
  throw lastErr;
}

async function composeTwoUpRowJpeg(fileA, fileB, outPath, { quality = 90 } = {}) {
  const colW = 426;
  const gap = 8;
  const totalW = colW * 2 + gap; // 860
  const [rawA, rawB] = await Promise.all([readFileWithRetry(fileA), readFileWithRetry(fileB)]);
  const bufA = await sharp(rawA, { limitInputPixels: false }).rotate().resize({ width: colW }).toBuffer();
  const bufB = await sharp(rawB, { limitInputPixels: false }).rotate().resize({ width: colW }).toBuffer();
  const mA = await sharp(bufA).metadata();
  const mB = await sharp(bufB).metadata();
  const targetH = Math.max(240, Math.min(mA.height || 560, mB.height || 560));

  const fittedA = await sharp(bufA).resize({ width: colW, height: targetH, fit: 'cover', position: 'attention' }).toBuffer();
  const fittedB = await sharp(bufB).resize({ width: colW, height: targetH, fit: 'cover', position: 'attention' }).toBuffer();

  const out = await sharp({
    create: { width: totalW, height: targetH, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .composite([
      { input: fittedA, left: 0, top: 0 },
      { input: fittedB, left: colW + gap, top: 0 },
    ])
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();

  await writeFile(outPath, out);
  return outPath;
}

async function renderSinglePhotoJpeg(filePath, outPath, { width = 860, quality = 90 } = {}) {
  const raw = await readFileWithRetry(filePath);
  const out = await sharp(raw, { limitInputPixels: false })
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
  await writeFile(outPath, out);
  return outPath;
}

async function renderTopLogoJpeg(lotteLogoPath, giordanoLogoPath, outPath, { canvasWidth = 860, canvasHeight = 104, padX = 36, padTop = 24, lotteHeight = 38, giordanoHeight = 20, quality = 94 } = {}) {
  const composites = [];
  const bandHeight = Math.max(lotteHeight, giordanoHeight);
  if (lotteLogoPath) {
    try {
      const lotteRaw = await readFileWithRetry(lotteLogoPath);
      const lotteBuf = await sharp(lotteRaw, { limitInputPixels: false })
        .resize({ height: lotteHeight, withoutEnlargement: true })
        .png()
        .toBuffer();
      const lm = await sharp(lotteBuf).metadata();
      composites.push({
        input: lotteBuf,
        left: padX,
        top: Math.max(0, Math.round(padTop + (bandHeight - (lm.height || 0)) / 2)),
      });
    } catch {}
  }
  if (giordanoLogoPath) {
    try {
      const gioRaw = await readFileWithRetry(giordanoLogoPath);
      const gioBuf = await sharp(gioRaw, { limitInputPixels: false })
        .resize({ height: giordanoHeight, withoutEnlargement: true })
        .png()
        .toBuffer();
      const gm = await sharp(gioBuf).metadata();
      composites.push({
        input: gioBuf,
        left: Math.max(padX, canvasWidth - padX - (gm.width || 0)),
        top: Math.max(0, Math.round(padTop + (bandHeight - (gm.height || 0)) / 2)),
      });
    } catch {}
  }
  if (!composites.length) return null;
  const out = await sharp({
    create: { width: canvasWidth, height: canvasHeight, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .composite(composites)
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
  await writeFile(outPath, out);
  return outPath;
}

let cachedCardFontCssPromise = null;
async function loadCardFontCss(rootDir) {
  if (!rootDir) return '';
  if (!cachedCardFontCssPromise) {
    cachedCardFontCssPromise = (async () => {
      const fontsDir = path.join(rootDir, 'public', 'fonts');
      const load = async (fname) => {
        try {
          return 'data:font/woff2;base64,' + (await readFile(path.join(fontsDir, fname))).toString('base64');
        } catch {
          return '';
        }
      };
      const [pretMed, pretSemi, pretBold, pretExtra, pop500, pop700] = await Promise.all([
        load('Pretendard-Medium.woff2'),
        load('Pretendard-SemiBold.woff2'),
        load('Pretendard-Bold.woff2'),
        load('Pretendard-ExtraBold.woff2'),
        load('Poppins-500.woff2'),
        load('Poppins-700.woff2'),
      ]);
      return [
        pretMed ? `@font-face{font-family:'Pretendard';src:url('${pretMed}') format('woff2');font-weight:500;}` : '',
        pretSemi ? `@font-face{font-family:'Pretendard';src:url('${pretSemi}') format('woff2');font-weight:600;}` : '',
        pretBold ? `@font-face{font-family:'Pretendard';src:url('${pretBold}') format('woff2');font-weight:700;}` : '',
        pretExtra ? `@font-face{font-family:'Pretendard';src:url('${pretExtra}') format('woff2');font-weight:800;}` : '',
        pop500 ? `@font-face{font-family:'Poppins';src:url('${pop500}') format('woff2');font-weight:500;}` : '',
        pop700 ? `@font-face{font-family:'Poppins';src:url('${pop700}') format('woff2');font-weight:700;}` : '',
      ].filter(Boolean).join('\n');
    })().catch(() => {
      cachedCardFontCssPromise = null;
      return '';
    });
  }
  return cachedCardFontCssPromise;
}

async function renderCardSectionJpeg(sectionHtml, selector, outPath, { rootDir, signal } = {}) {
  signal?.throwIfAborted();
  if (!sectionHtml) return null;
  const fontCss = await loadCardFontCss(rootDir);
  const docHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
    ${fontCss}
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: 860px; background: #ffffff; font-family: 'Pretendard', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif; word-break: keep-all; overflow-wrap: break-word; -webkit-font-smoothing: antialiased; }
    .ss1-en { font-family: 'Poppins', 'Pretendard', 'Segoe UI', Arial, sans-serif; }
    /* 모바일 360px 축소(0.42x) 시에도 확대 없이 또렷하게 읽히도록 카드 내부 폰트·스택 보강 */
    section[data-shipping-promo]:not([data-shipping-compare-card]) { padding: 52px 38px !important; }
    section[data-shipping-promo]:not([data-shipping-compare-card]) > div:first-child span { font-size: 25px !important; }
    section[data-shipping-promo]:not([data-shipping-compare-card]) h2 { font-size: 40px !important; letter-spacing: -1.1px !important; line-height: 1.38 !important; margin-bottom: 34px !important; }
    [data-shipping-rows] > div { grid-template-columns: 1fr !important; gap: 10px !important; padding: 26px 0 !important; }
    [data-shipping-rows] > div > div:first-child > div:first-child { font-size: 24px !important; margin-bottom: 6px !important; }
    [data-shipping-rows] > div > div:first-child > div:last-child { font-size: 33px !important; }
    [data-shipping-rows] > div > div:last-child { font-size: 28px !important; line-height: 1.5 !important; }
    section[data-size-guide] { padding: 52px 34px !important; }
    section[data-size-guide] h2 { font-size: 46px !important; }
    section[data-size-guide] table thead th { font-size: 25px !important; padding: 18px 14px !important; }
    section[data-size-guide] table tbody th { font-size: 33px !important; padding: 22px 14px !important; }
    section[data-size-guide] table tbody td { font-size: 28px !important; padding: 22px 14px !important; line-height: 1.42 !important; }
    section[data-size-guide] [data-fit-step] { font-size: 26px !important; padding: 18px 10px !important; }
    section[data-size-guide] [data-staff-review] { padding: 24px 24px !important; }
    section[data-size-guide] [data-staff-review] strong { font-size: 30px !important; }
    section[data-size-guide] [data-staff-review] span { font-size: 26px !important; }
    section[data-size-guide] [data-staff-review] p { padding-left: 0 !important; margin-top: 12px !important; font-size: 28px !important; line-height: 1.55 !important; }
    section[data-size-guide] [data-size-guide-tip] span { font-size: 25px !important; line-height: 1.55 !important; }
    section[data-size-guide] > p:last-child { font-size: 23px !important; line-height: 1.6 !important; }
  </style></head><body>${sectionHtml}</body></html>`;

  const browser = await acquireSharedHeadlessBrowser();
  let page;
  try {
    signal?.throwIfAborted();
    page = await browser.newPage({ viewport: { width: 860, height: 1200 }, deviceScaleFactor: 1 });
    await page.setContent(docHtml, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    const locator = page.locator(selector).first();
    await locator.waitFor({ state: 'visible', timeout: 5000 });
    const buf = await locator.screenshot({ type: 'jpeg', quality: 94 });
    await writeFile(outPath, buf);
    return outPath;
  } finally {
    if (page) await page.close().catch(() => {});
    releaseSharedHeadlessBrowser(browser);
  }
}

async function renderSizeGuideCardJpeg(p, outPath, { rootDir, wearing = '', signal } = {}) {
  signal?.throwIfAborted();
  const templateDir = path.join(rootDir, 'public', 'smartstore-template');
  const avatarDataMap = new Map();
  for (const name of STAFF_AVATAR_ASSET_NAMES) {
    try {
      const buf = await readFile(path.join(templateDir, name));
      avatarDataMap.set('/smartstore-template/' + name, 'data:image/jpeg;base64,' + buf.toString('base64'));
    } catch {}
  }
  const sectionHtml = sizeGuideSection(p, {
    mannequinNote: wearing,
    assetBase: '/smartstore-template/',
    imageUrl: src => avatarDataMap.get(src) || src,
    usePhotoAvatars: avatarDataMap.size > 0,
  });
  return renderCardSectionJpeg(sectionHtml, 'section[data-size-guide]', outPath, { rootDir, signal });
}

async function renderCachedStaticCardJpeg(cacheName, sectionHtml, selector, outPath, { rootDir, dataRoot, signal } = {}) {
  signal?.throwIfAborted();
  if (!sectionHtml) return null;
  if (dataRoot) {
    const hash = createHash('sha256').update(sectionHtml).digest('hex').slice(0, 12);
    const cacheDir = path.join(dataRoot, 'smartstore-card-cache');
    const cachedFile = path.join(cacheDir, `${cacheName}-${hash}.jpg`);
    try {
      await access(cachedFile);
      await copyFile(cachedFile, outPath);
      return outPath;
    } catch {}
    await mkdir(cacheDir, { recursive: true });
    const rendered = await renderCardSectionJpeg(sectionHtml, selector, cachedFile, { rootDir, signal });
    if (rendered) {
      await copyFile(cachedFile, outPath);
      return outPath;
    }
    return null;
  }
  return renderCardSectionJpeg(sectionHtml, selector, outPath, { rootDir, signal });
}

async function copyStaticMotionGifOrFallback(gifSrcPath, gifOutPath, fallbackFn) {
  try {
    await access(gifSrcPath);
    await copyFile(gifSrcPath, gifOutPath);
    return gifOutPath;
  } catch {
    return fallbackFn();
  }
}

async function renderTopShippingStripJpeg(outPath, { rootDir, dataRoot, signal } = {}) {
  return renderCachedStaticCardJpeg('top-shipping-strip', buildTopShippingStripHtml(), 'div[data-top-shipping-strip]', outPath, { rootDir, dataRoot, signal });
}

async function renderShippingPromoCardJpeg(outPath, { rootDir, dataRoot, signal } = {}) {
  return renderCachedStaticCardJpeg('shipping-compare-card', buildShippingCompareCardHtml(), 'section[data-shipping-compare-card]', outPath, { rootDir, dataRoot, signal });
}

async function renderStoreBannerCardJpeg(outPath, { rootDir, dataRoot, signal } = {}) {
  return renderCachedStaticCardJpeg('store-banner-card', buildStoreBannerCardHtml(), 'section[data-store-banner-card]', outPath, { rootDir, dataRoot, signal });
}

/**
 * 템플릿 3(네이티브 블록형) 실제 SmartEditor ONE 업로드 번들 생성.
 * 통짜 PNG 렌더링 없이 경량 JPEG 파일(SEO 파일명) + 네이티브 텍스트/표 블록 배열을 즉시 조립한다.
 */
export async function prepareSmartstoreNativeUploadBundle(p, folder, workRoot, { rootDir, dataRoot, log = () => {}, signal, keywords = [], includeVideo, videoOptions: customVideoOptions } = {}) {
  signal?.throwIfAborted();
  const style = cleanInline(p?.style || 'item');
  const slug = sanitizeFileSlug(`giordano-${style}`, `giordano-${style}`);
  const detail = p?.smartstoreDetail || {};
  const photoFiles = detail.photoFiles || {};
  const templateDir = path.join(rootDir, 'public', 'smartstore-template');

  const resolveLocalPhoto = src => {
    if (!src) return null;
    if (photoFiles[src]) return path.join(folder, photoFiles[src]);
    for (const [k, url] of Object.entries(p?.images || {})) {
      if (url === src) return path.join(folder, `${k}.jpg`);
    }
    return null;
  };

  const bundleHash = createHash('sha256')
    .update(JSON.stringify({
      v: SMARTSTORE_NATIVE_TEMPLATE_VERSION,
      style,
      colors: p?.colors,
      displayColors: detail.displayColors || null,
      heroImage: detail.heroImage || null,
      colorImages: detail.colorImages || null,
      photoKeys: Object.values(photoFiles),
      officialDetail: p?.images?.detail,
      sizeGuide: detail.sizeGuide || null,
      sellingPoints: detail.sellingPoints || null,
      templateHeadline: p?.templateHeadline || '',
      templateHeadline3: p?.templateHeadline3 || '',
      seoTopText: p?.seoTopText || '',
      seoBottomText: p?.seoBottomText || '',
      shippingCompareAsset: 'proposal-b2-gif-v2',
    }))
    .digest('hex')
    .slice(0, 12);

  const destDir = path.join(workRoot || path.join(folder, 'smartstore-upload'), 'native-parts', `${style}-${bundleHash}`);
  await mkdir(destDir, { recursive: true });

  const blocks = [];
  const files = [];
  let bannerLink = null;
  let video = null;
  let videoAfterIndex = null;

  const pushImageBlock = (filePath, { layout = 'extend', caption = '', isBanner = false } = {}) => {
    const imageIndex = files.length;
    files.push(filePath);
    if (isBanner) {
      bannerLink = { index: imageIndex, file: filePath, url: STORE_BANNER_URL };
    }
    blocks.push({ type: 'image', index: imageIndex, file: filePath, layout, caption, isBanner });
    return imageIndex;
  };

  // 공통 브랜드 MP4는 기본 제외(12/21 확정)하며, includeBrandVideo:false 상품 예외를 항상 존중한다.
  // 명시적으로 includeVideo:true 또는 p.smartstoreDetail.includeBrandVideo:true인 경우에만 성별 맞춤 MP4를 포함한다.
  const shouldIncludeVideo = includeVideo === true || (includeVideo !== false && detail.includeBrandVideo === true);
  const videoOptions = { ...productVideoOptions(p), ...(customVideoOptions || {}) };
  if (shouldIncludeVideo) {
    try {
      const v = await requireBrandVideo(dataRoot, videoOptions);
      if (v?.file) video = { file: v.file, sha256: v.sha256 };
    } catch {
      video = null;
    }
  }

  const colorGroups = resolveColorGroups(p);
  const wearing = cleanInline(mannequinWearingNote(p));
  const heroSrc = detail.heroImage || colorGroups[0]?.files?.[0] || p?.images?.main || null;
  const heroLocal = resolveLocalPhoto(heroSrc);
  const sizeGuide = buildSizeGuideBlock(p);
  const officialKeys = resolveOfficialKeys(p);

  // 독립적인 이미지·카드 생성을 병렬 선행 준비 (고정 카드 3장은 공용 캐시로 즉시 재사용)
  const lotteLogoSrc = path.join(templateDir, 'lotte-department-official.png');
  const giordanoLogoSrc = path.join(templateDir, 'giordano-official.png');
  const logoOut = path.join(destDir, `${slug}-00-롯데지오다노로고.jpg`);
  const heroOut = path.join(destDir, `${slug}-00-대표.jpg`);
  const stripGifSrc = path.join(templateDir, TOP_SHIPPING_MOTION_ASSET);
  const stripGifOut = path.join(destDir, `${slug}-00-shipping-strip.gif`);
  const stripFallbackOut = path.join(destDir, `${slug}-00-주7일출고띠.jpg`);
  const sizeCardOut = path.join(destDir, `${slug}-동탄점-사이즈가이드.jpg`);
  const shippingGifSrc = path.join(templateDir, SHIPPING_COMPARE_MOTION_ASSET);
  const shippingGifOut = path.join(destDir, `${slug}-dongtan-shipping-7days.gif`);
  const shippingFallbackOut = path.join(destDir, `${slug}-동탄점-주7일당일출고.jpg`);
  const bannerOut = path.join(destDir, `${slug}-동탄롯데-스토어배너.jpg`);
  const storePhotoSrc = path.join(templateDir, 'store.jpg');
  const storePhotoOut = path.join(destDir, `${slug}-동탄롯데-매장실사.jpg`);

  const [
    renderedLogo,
    renderedHero,
    renderedStrip,
    renderedSizeCard,
    renderedShipping,
    renderedBanner,
    renderedStorePhoto,
    renderedColorRowsMap,
    renderedOfficialMap,
  ] = await Promise.all([
    renderTopLogoJpeg(lotteLogoSrc, giordanoLogoSrc, logoOut).catch(() => null),
    heroLocal ? renderSinglePhotoJpeg(heroLocal, heroOut).catch(() => null) : Promise.resolve(null),
    copyStaticMotionGifOrFallback(stripGifSrc, stripGifOut, () => renderTopShippingStripJpeg(stripFallbackOut, { rootDir, dataRoot, signal })).catch(() => null),
    sizeGuide ? renderSizeGuideCardJpeg(p, sizeCardOut, { rootDir, wearing, signal }).catch(() => null) : Promise.resolve(null),
    copyStaticMotionGifOrFallback(shippingGifSrc, shippingGifOut, () => renderShippingPromoCardJpeg(shippingFallbackOut, { rootDir, dataRoot, signal })).catch(() => null),
    renderStoreBannerCardJpeg(bannerOut, { rootDir, dataRoot, signal }).catch(() => null),
    access(storePhotoSrc).then(() => renderSinglePhotoJpeg(storePhotoSrc, storePhotoOut, { width: 860, quality: 90 })).catch(() => null),
    Promise.all(colorGroups.map(async g => {
      const colorSlug = sanitizeFileSlug(g.color, 'color');
      const rowFiles = await Promise.all(g.rows.map(async (row, idx) => {
        signal?.throwIfAborted();
        const locals = row.map(resolveLocalPhoto).filter(Boolean);
        if (!locals.length) return null;
        const rowNum = String(idx + 1).padStart(2, '0');
        if (locals.length === 1) {
          const outFile = path.join(destDir, `${slug}-${colorSlug}-${rowNum}-단독.jpg`);
          return renderSinglePhotoJpeg(locals[0], outFile);
        }
        const outFile = path.join(destDir, `${slug}-${colorSlug}-${rowNum}-2컷.jpg`);
        return composeTwoUpRowJpeg(locals[0], locals[1], outFile);
      }));
      return [g.color, rowFiles.filter(Boolean)];
    })).then(entries => new Map(entries)),
    Promise.all(officialKeys.map(async key => {
      signal?.throwIfAborted();
      const srcPath = path.join(folder, `${key}.jpg`);
      try { await access(srcPath); } catch { return [key, []]; }
      const rawBuf = await readFile(srcPath);
      const splitFiles = await splitImageVerticallyJpeg(rawBuf, destDir, `${slug}-공식-${key}`, { maxHeight: 6500, quality: 90 });
      return [key, splitFiles];
    })).then(entries => new Map(entries)),
  ]);

  // 1. 최상단 공식 로고 헤더(좌 롯데백화점 · 우 지오다노) + SEO/GEO 헤더
  if (renderedLogo) {
    pushImageBlock(renderedLogo, { layout: 'extend' });
    blocks.push({ type: 'spacer', lines: 1 });
  }
  const header = buildHeaderRichHtml(p, keywords);
  blocks.push({ type: 'richText', label: '최상단 SEO·GEO 헤더', plainText: header.plainText, richHtml: header.richHtml });

  // 2. 히어로 대표 사진 1장 + ① 상단 1초 각인 주 7일 출고 바 + (선택) 공통 MP4 영상
  if (renderedHero) {
    const heroIdx = pushImageBlock(renderedHero, {
      layout: 'extend',
      caption: wearing ? `동탄롯데 매장 실물 촬영 · ${wearing}` : '동탄롯데 매장 실물 촬영',
    });
    if (video) {
      videoAfterIndex = heroIdx;
      blocks.push({ type: 'video', label: '공통 브랜드 영상' });
    }
  } else if (video) {
    blocks.push({ type: 'video', label: '공통 브랜드 영상' });
  }
  if (renderedStrip) {
    pushImageBlock(renderedStrip, { layout: 'extend' });
  }

  // 3. 핵심 소구점 (네이티브 텍스트)
  const points = resolveSellingPointsList(p);
  const pointsBlock = buildSellingPointsRichHtml(points);
  if (pointsBlock) {
    blocks.push({ type: 'divider' });
    blocks.push({ type: 'richText', label: '핵심 소구점', plainText: pointsBlock.plainText, richHtml: pointsBlock.richHtml });
  }

  // 4. 색상별 실착 섹션 (2컷 나란히 / 3컷 = 1컷 크게 + 하단 2컷)
  if (colorGroups.length) {
    blocks.push({ type: 'divider' });
    const secHead = buildColorSectionHeaderRichHtml(p, colorGroups);
    blocks.push({ type: 'richText', label: '색상별 실착 안내', plainText: secHead.plainText, richHtml: secHead.richHtml });

    for (const g of colorGroups) {
      blocks.push({ type: 'spacer', lines: 1 });
      const titleBlock = buildColorTitleRichHtml(g);
      blocks.push({ type: 'richText', label: `${g.label} 소제목`, plainText: titleBlock.plainText, richHtml: titleBlock.richHtml });
      const rowFiles = renderedColorRowsMap.get(g.color) || [];
      for (const outFile of rowFiles) {
        pushImageBlock(outFile, { layout: 'extend' });
      }
    }
  }

  // 5. 동탄점 사이즈 가이드 + 스태프 실착 (독립 카드 JPEG 1장 · 텍스트 색인은 하단 Q&A에 통합)
  if (sizeGuide) {
    blocks.push({ type: 'divider' });
    if (renderedSizeCard) {
      pushImageBlock(renderedSizeCard, { layout: 'extend' });
    } else {
      blocks.push({
        type: 'table',
        label: '동탄점 사이즈 가이드 · 스태프 실착',
        plainText: sizeGuide.plainText,
        richHtml: sizeGuide.richHtml,
        fallbackTextHtml: sizeGuide.fallbackTextHtml,
      });
    }
  }

  // 6. 본사 공식 상세 원본 (6500px 기준 2등분 JPEG)
  if (officialKeys.length) {
    blocks.push({ type: 'divider' });
    const offHead = buildOfficialHeadingRichHtml();
    blocks.push({ type: 'richText', label: '공식 상세 표제', plainText: offHead.plainText, richHtml: offHead.richHtml });
    for (const key of officialKeys) {
      const splitFiles = renderedOfficialMap.get(key) || [];
      for (const sf of splitFiles) {
        pushImageBlock(sf, { layout: 'extend' });
      }
    }
  }

  // 6-2. 주 7일 당일 출고 차별점 비교 카드 (②-A안 웜 스톤 7일 캘린더 + 좌우 비교)
  if (renderedShipping) {
    blocks.push({ type: 'divider' });
    pushImageBlock(renderedShipping, { layout: 'extend' });
  }

  // 7. 스토어 링크 배너 1장(2안 딥 차콜 풀폭 백화점 배너) + 동탄롯데백화점 매장 실사(store.jpg) 및 공식 매장 안내
  if (renderedBanner) {
    blocks.push({ type: 'spacer', lines: 1 });
    pushImageBlock(renderedBanner, { layout: 'extend', isBanner: true });
  }

  if (renderedStorePhoto) {
    blocks.push({ type: 'divider' });
    pushImageBlock(renderedStorePhoto, { layout: 'extend' });
  }
  const storeTrust = buildStoreTrustInfoRichHtml();
  blocks.push({ type: 'spacer', lines: 1 });
  blocks.push({
    type: 'richText',
    label: '동탄롯데 오프라인 공식 매장 안내',
    plainText: storeTrust.plainText,
    richHtml: storeTrust.richHtml,
  });

  // 8. 공식 스펙표 + 동탄롯데 구매혜택/출고/교환 안내 + AEO FAQ (네이티브 통합)
  blocks.push({ type: 'divider' });
  const specFaq = buildSpecAndFaqBlocks(p, keywords);
  blocks.push({
    type: 'table',
    label: '공식 스펙표',
    plainText: specFaq.specPlain,
    richHtml: specFaq.specTableHtml,
    fallbackTextHtml: specFaq.specFallbackHtml,
  });
  if (specFaq.faqText) {
    blocks.push({ type: 'spacer', lines: 1 });
    blocks.push({
      type: 'richText',
      label: '자주 묻는 질문 · 구매혜택 · 출고/교환 안내',
      plainText: specFaq.faqText,
      richHtml: specFaq.faqRichHtml,
    });
  }

  const totalBytes = (await Promise.all(files.map(f => readFile(f).then(b => b.length).catch(() => 0)))).reduce((a, b) => a + b, 0);
  log(`템플릿 3 네이티브 번들 준비 완료 · 사진 ${files.length}장 (${(totalBytes / 1024 / 1024).toFixed(2)} MB) · 텍스트/표 ${blocks.filter(b => b.type === 'richText' || b.type === 'table').length}블록`);

  return {
    mode: 'native-blocks',
    templateVariant: 3,
    blocks,
    files,
    bannerLink,
    includeVideo: Boolean(video),
    video,
    videoOptions,
    videoAfterIndex,
    dataRoot,
    hash: bundleHash,
    totalBytes,
  };
}
