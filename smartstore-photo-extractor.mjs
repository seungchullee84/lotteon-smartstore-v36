// 기존 상세페이지(열린 크롬 탭 또는 이미지 파일)에서 개별·통이미지 사진을 자동 분리해
// 사용자가 눈으로 체크한 뒤 품번 사진 폴더에 영구 저장하는 독립 1단계 추출 엔진
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { resolvePrimaryPhotoParent } from './photo-root.mjs';
import { resolveStylePhotoFolders } from './smartstore-photo-files.mjs';

const SESSION_DIR_NAME = 'photo-extract-sessions';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12시간 후 임시 세션 자동 정리
const MAX_EXTRACT_CANDIDATES = 80;
const MAX_SOURCE_IMAGE_BYTES = 35 * 1024 * 1024;
const MIN_PHOTO_DIM = 180;
const LONG_IMAGE_RATIO = 2.15;

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function sessionsRoot(dataRoot) {
  return path.join(dataRoot, SESSION_DIR_NAME);
}

function assertSafeSessionId(sessionId) {
  if (!/^[a-f0-9]{16,32}$/.test(String(sessionId || ''))) {
    throw Error('추출 세션 정보가 올바르지 않습니다. 사진을 다시 추출해 주세요.');
  }
}

function assertSafeStyle(style) {
  const clean = String(style || '').trim();
  if (!/^\d{6}$/.test(clean)) {
    throw Error('저장할 품번 6자리를 정확히 입력해 주세요. (예: 375908)');
  }
  return clean;
}

export async function cleanupOldExtractSessions(dataRoot) {
  const root = sessionsRoot(dataRoot);
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return 0;
  }
  const now = Date.now();
  let removed = 0;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(root, entry.name);
    try {
      const info = await stat(dir);
      if (now - info.mtimeMs > SESSION_TTL_MS) {
        await rm(dir, { recursive: true, force: true });
        removed++;
      }
    } catch {}
  }
  return removed;
}

// ---------------------------------------------------------------------------
// 1. 순수 픽셀 분석 기반 긴 통이미지 자동 컷 분리 (OCR 의존성 0%)
// ---------------------------------------------------------------------------

function findRuns(flags, minLen, maxGap = 0) {
  const raw = [];
  let start = -1;
  let last = -1;
  for (let i = 0; i < flags.length; i++) {
    if (flags[i]) {
      if (start < 0) start = i;
      last = i;
    } else if (start >= 0 && i - last > maxGap) {
      if (last - start + 1 >= minLen) raw.push([start, last + 1]);
      start = -1;
    }
  }
  if (start >= 0 && last - start + 1 >= minLen) raw.push([start, last + 1]);
  return raw;
}

function isRowContent(data, width, y, left, right) {
  const span = right - left;
  if (span <= 0) return false;
  // 좌·우 끝 픽셀의 평균을 해당 행의 배경 기준색으로 삼는다 (흰색·오트·아이보리·차콜 모두 대응)
  const iL = (y * width + left) * 3;
  const iR = (y * width + (right - 1)) * 3;
  const edgeDiff = Math.max(
    Math.abs(data[iL] - data[iR]),
    Math.abs(data[iL + 1] - data[iR + 1]),
    Math.abs(data[iL + 2] - data[iR + 2])
  );
  const bgR = edgeDiff <= 22 ? (data[iL] + data[iR]) >> 1 : 255;
  const bgG = edgeDiff <= 22 ? (data[iL + 1] + data[iR + 1]) >> 1 : 255;
  const bgB = edgeDiff <= 22 ? (data[iL + 2] + data[iR + 2]) >> 1 : 255;

  let diffCount = 0;
  let edgeTransitions = 0;
  let prevR = data[iL], prevG = data[iL + 1], prevB = data[iL + 2];

  for (let x = left; x < right; x++) {
    const idx = (y * width + x) * 3;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    const d = Math.max(Math.abs(r - bgR), Math.abs(g - bgG), Math.abs(b - bgB));
    if (d > 16) diffCount++;
    const step = Math.max(Math.abs(r - prevR), Math.abs(g - prevG), Math.abs(b - prevB));
    if (step > 14) edgeTransitions++;
    prevR = r; prevG = g; prevB = b;
  }
  const diffRatio = diffCount / span;
  // 단색 배경 줄이나 1px 가로 헤어라인(색 변화가 거의 없는 단색 줄)은 구분선으로 처리
  if (diffRatio <= 0.035) return false;
  if (edgeTransitions <= 2 && diffRatio < 0.92 && edgeDiff <= 22) return false;
  return true;
}

function isColContent(data, width, x, top, bottom) {
  const span = bottom - top;
  if (span <= 0) return false;
  const iT = (top * width + x) * 3;
  const iB = ((bottom - 1) * width + x) * 3;
  const edgeDiff = Math.max(
    Math.abs(data[iT] - data[iB]),
    Math.abs(data[iT + 1] - data[iB + 1]),
    Math.abs(data[iT + 2] - data[iB + 2])
  );
  const bgR = edgeDiff <= 22 ? (data[iT] + data[iB]) >> 1 : 255;
  const bgG = edgeDiff <= 22 ? (data[iT + 1] + data[iB + 1]) >> 1 : 255;
  const bgB = edgeDiff <= 22 ? (data[iT + 2] + data[iB + 2]) >> 1 : 255;

  let diffCount = 0;
  for (let y = top; y < bottom; y++) {
    const idx = (y * width + x) * 3;
    const d = Math.max(
      Math.abs(data[idx] - bgR),
      Math.abs(data[idx + 1] - bgG),
      Math.abs(data[idx + 2] - bgB)
    );
    if (d > 16) diffCount++;
  }
  return diffCount / span > 0.04;
}

function trimRectWhitespace(data, width, rect) {
  let { left, top, right, bottom } = rect;
  while (top < bottom - 4 && !isRowContent(data, width, top, left, right)) top++;
  while (bottom > top + 4 && !isRowContent(data, width, bottom - 1, left, right)) bottom--;
  while (left < right - 4 && !isColContent(data, width, left, top, bottom)) left++;
  while (right > left + 4 && !isColContent(data, width, right - 1, top, bottom)) right--;
  return { left, top, right, bottom };
}

function splitRectRecursive(data, width, rect, minW, minH, depth = 0) {
  const trimmed = trimRectWhitespace(data, width, rect);
  const rw = trimmed.right - trimmed.left;
  const rh = trimmed.bottom - trimmed.top;
  if (rw < minW || rh < minH) return [];
  if (depth >= 4) return [trimmed];

  // 1) 수평 여백 띠로 세로 분할 시도
  const rowFlags = new Array(rh);
  for (let dy = 0; dy < rh; dy++) {
    rowFlags[dy] = isRowContent(data, width, trimmed.top + dy, trimmed.left, trimmed.right);
  }
  const hGap = Math.max(1, Math.round(width * 0.004));
  const hBands = findRuns(rowFlags, Math.max(10, Math.round(minH * 0.35)), hGap);
  if (hBands.length > 1) {
    const out = [];
    for (const [y0, y1] of hBands) {
      const sub = {
        left: trimmed.left,
        top: trimmed.top + y0,
        right: trimmed.right,
        bottom: trimmed.top + y1,
      };
      if (sub.bottom - sub.top < minH) continue;
      out.push(...splitRectRecursive(data, width, sub, minW, minH, depth + 1));
    }
    if (out.length) return out;
  }

  // 2) 세로 여백 띠(gutter)로 2열·3열 사진 분할 시도 (6~12px 좁은 사진 간격도 정확히 분리하도록 gap=0)
  const colFlags = new Array(rw);
  for (let dx = 0; dx < rw; dx++) {
    colFlags[dx] = isColContent(data, width, trimmed.left + dx, trimmed.top, trimmed.bottom);
  }
  const vBands = findRuns(colFlags, minW, 0);
  if (vBands.length > 1) {
    const out = [];
    for (const [x0, x1] of vBands) {
      const sub = {
        left: trimmed.left + x0,
        top: trimmed.top,
        right: trimmed.left + x1,
        bottom: trimmed.bottom,
      };
      out.push(...splitRectRecursive(data, width, sub, minW, minH, depth + 1));
    }
    if (out.length) return out;
  }

  // 3) 아주 긴 사진 블록이 배경색 변화 없이 이어져 있는 경우(경계선 미세)
  //    강한 수평 균일 줄(행 내부 표준편차가 극도로 낮은 경계)을 한 번 더 탐색
  if (rh > rw * 2.4 && depth < 2) {
    const uniformFlags = new Array(rh);
    for (let dy = 0; dy < rh; dy++) {
      const y = trimmed.top + dy;
      let sumR = 0, sumG = 0, sumB = 0;
      for (let x = trimmed.left; x < trimmed.right; x++) {
        const idx = (y * width + x) * 3;
        sumR += data[idx]; sumG += data[idx + 1]; sumB += data[idx + 2];
      }
      const mR = sumR / rw, mG = sumG / rw, mB = sumB / rw;
      let varCount = 0;
      for (let x = trimmed.left; x < trimmed.right; x++) {
        const idx = (y * width + x) * 3;
        if (Math.max(Math.abs(data[idx] - mR), Math.abs(data[idx + 1] - mG), Math.abs(data[idx + 2] - mB)) > 12) {
          varCount++;
        }
      }
      uniformFlags[dy] = varCount / rw > 0.04;
    }
    const tightBands = findRuns(uniformFlags, minH, Math.max(2, Math.round(width * 0.006)));
    if (tightBands.length > 1) {
      const out = [];
      for (const [y0, y1] of tightBands) {
        const sub = {
          left: trimmed.left,
          top: trimmed.top + y0,
          right: trimmed.right,
          bottom: trimmed.top + y1,
        };
        out.push(...splitRectRecursive(data, width, sub, minW, minH, depth + 1));
      }
      if (out.length) return out;
    }
  }

  return [trimmed];
}

/**
 * 잘라낸 후보 이미지가 실제 마네킹·상품 사진인지, 아니면 텍스트/배너/안내표인지 추정한다.
 * (절대 삭제하지 않고 recommended: true/false 로 기본 체크 여부만 결정해 사용자가 1클릭 복구 가능)
 */
export async function classifyPhotoCandidate(bytes, { width, height }) {
  const aspect = width / Math.max(1, height);
  // 너무 납작한 가로 배너나 극단적 세로 띠는 안내/배너로 분류
  if (width < 220 || height < 220) {
    return { recommended: false, kind: 'small', reason: '크기 작음' };
  }
  if (aspect > 1.85) {
    return { recommended: false, kind: 'banner', reason: '가로 배너·안내 추정' };
  }
  if (aspect < 0.34) {
    return { recommended: false, kind: 'strip', reason: '긴 세로 구간' };
  }

  const sample = await sharp(bytes, { limitInputPixels: false })
    .flatten({ background: '#ffffff' })
    .resize(72, 72, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer();

  const total = 72 * 72;
  // 네 모서리 색상의 최빈값에 가까운 배경색 비율과 색상 다양성 계산
  const cornerIdx = [0, 71, 71 * 72, 71 * 72 + 71].map(p => p * 3);
  const buckets = new Map();
  let nearWhite = 0;
  let nearUniformCorner = 0;
  let midToneGrad = 0;

  for (let i = 0; i < total; i++) {
    const idx = i * 3;
    const r = sample[idx], g = sample[idx + 1], b = sample[idx + 2];
    if (r > 238 && g > 238 && b > 238) nearWhite++;
    for (const c of cornerIdx) {
      if (Math.max(Math.abs(r - sample[c]), Math.abs(g - sample[c + 1]), Math.abs(b - sample[c + 2])) <= 14) {
        nearUniformCorner++;
        break;
      }
    }
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    buckets.set(key, (buckets.get(key) || 0) + 1);
    if (i % 72 < 71) {
      const nIdx = idx + 3;
      const d = Math.max(Math.abs(r - sample[nIdx]), Math.abs(g - sample[nIdx + 1]), Math.abs(b - sample[nIdx + 2]));
      if (d >= 3 && d <= 28) midToneGrad++;
    }
  }

  const whiteRatio = nearWhite / total;
  const cornerRatio = nearUniformCorner / total;
  const gradRatio = midToneGrad / total;
  const uniqueColors = buckets.size;

  // 텍스트 박스·표·아이콘 안내는 배경(흰색/단색)이 80% 이상이고 부드러운 그라데이션이 매우 적음
  if ((whiteRatio > 0.82 && gradRatio < 0.14) || (cornerRatio > 0.88 && uniqueColors < 28)) {
    return { recommended: false, kind: 'text-card', reason: '안내문·텍스트 표 추정' };
  }
  if (uniqueColors < 18 && gradRatio < 0.08) {
    return { recommended: false, kind: 'graphic', reason: '단순 그래픽·배너 추정' };
  }
  return { recommended: true, kind: 'photo', reason: '착용·상품 사진' };
}

/**
 * 이미지 1장(개별 사진 또는 긴 통이미지)에서 낱장 사진 후보 목록을 추출한다.
 */
export async function extractPhotosFromImageBytes(bytes, { sourceLabel = '이미지', sourceUrl = '' } = {}) {
  const rotated = await sharp(bytes, { limitInputPixels: false }).rotate().toBuffer();
  const meta = await sharp(rotated, { limitInputPixels: false }).metadata();
  if (!meta.width || !meta.height || meta.width < MIN_PHOTO_DIM || meta.height < MIN_PHOTO_DIM) {
    return [];
  }

  const isLong = meta.height > meta.width * LONG_IMAGE_RATIO;
  if (!isLong) {
    const outBytes = await sharp(rotated, { limitInputPixels: false })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 94, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toBuffer();
    const cls = await classifyPhotoCandidate(outBytes, { width: meta.width, height: meta.height });
    return [{
      bytes: outBytes,
      hash: sha256(outBytes),
      width: meta.width,
      height: meta.height,
      fromLongImage: false,
      sourceLabel,
      sourceUrl,
      ...cls,
    }];
  }

  // 긴 통이미지: 폭 430px 이하로 다운샘플해 초고속 구간 탐지 → 원본 해상도에서 무손실 크롭
  const workWidth = Math.min(meta.width, 430);
  const scale = meta.width / workWidth;
  const workHeight = Math.max(1, Math.round(meta.height / scale));
  const raw = await sharp(rotated, { limitInputPixels: false })
    .flatten({ background: '#ffffff' })
    .resize(workWidth, workHeight, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer();

  const minW = Math.max(24, Math.round(MIN_PHOTO_DIM / scale));
  const minH = Math.max(24, Math.round(MIN_PHOTO_DIM / scale));
  const rects = splitRectRecursive(
    raw,
    workWidth,
    { left: 0, top: 0, right: workWidth, bottom: workHeight },
    minW,
    minH,
    0
  );

  // 위→아래, 같은 줄이면 좌→우 순 정렬
  rects.sort((a, b) => (Math.abs(a.top - b.top) < workWidth * 0.04 ? a.left - b.left : a.top - b.top));

  const out = [];
  for (const r of rects) {
    const left = Math.max(0, Math.min(meta.width - 1, Math.round(r.left * scale)));
    const top = Math.max(0, Math.min(meta.height - 1, Math.round(r.top * scale)));
    const width = Math.min(meta.width - left, Math.round((r.right - r.left) * scale));
    const height = Math.min(meta.height - top, Math.round((r.bottom - r.top) * scale));
    if (width < MIN_PHOTO_DIM || height < MIN_PHOTO_DIM) continue;

    // 1차 분할 후에도 지나치게 긴 세로 덩어리가 남았으면(예: 4000px짜리 공식 상세 통째로) 배너/구간으로만 두고 억지 절단하지 않음
    const cropBytes = await sharp(rotated, { limitInputPixels: false })
      .extract({ left, top, width, height })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 94, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toBuffer();
    const cls = await classifyPhotoCandidate(cropBytes, { width, height });
    out.push({
      bytes: cropBytes,
      hash: sha256(cropBytes),
      width,
      height,
      fromLongImage: true,
      sourceLabel,
      sourceUrl,
      ...cls,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. 전용 크롬 열린 탭 조회 & 모든 프레임(iframe 포함) 이미지 수집
// ---------------------------------------------------------------------------

async function connectExistingRegistrarChrome(dataRoot) {
  const candidates = [
    path.join(dataRoot, 'browser-profile-chrome-v2'),
    path.join(path.dirname(dataRoot), 'data', 'browser-profile-chrome-v2'),
  ];
  let port;
  for (const profile of candidates) {
    try {
      const text = await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8');
      const parsed = Number(text.split('\n')[0]);
      if (Number.isInteger(parsed) && parsed >= 1024 && parsed <= 65535) {
        port = parsed;
        break;
      }
    } catch {}
  }
  if (!port) {
    throw Error('전용 크롬이 열려 있지 않습니다. 먼저 [1. 스마트스토어 열기] 또는 [🖥️ 전용 크롬 열기]로 크롬을 열고 추출할 상품 페이지를 띄워 주세요.');
  }
  let browser;
  try {
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 2500 });
  } catch {
    throw Error('전용 크롬이 닫혀 있거나 연결할 수 없습니다. 전용 크롬을 연 뒤 다시 시도해 주세요.');
  }
  const context = browser.contexts()[0];
  if (!context) {
    await browser.close().catch(() => {});
    throw Error('전용 크롬에 열린 탭이 없습니다.');
  }
  return { browser, context };
}

function classifyTabKind(url) {
  const u = String(url || '');
  if (/^https?:\/\/(?:smartstore|brand)\.naver\.com\/.*\/products\/\d+/i.test(u) ||
      /^https?:\/\/shopping\.naver\.com\/window\/.*\/products\/\d+/i.test(u)) {
    return { kind: 'store-product', label: '스토어 상품', priority: 1 };
  }
  if (/sell\.smartstore\.naver\.com\/.*editor/i.test(u)) {
    return { kind: 'seller-editor', label: '상세 편집기', priority: 2 };
  }
  if (/sell\.smartstore\.naver\.com\/.*products\/(?:edit|copy|origin-list)/i.test(u)) {
    return { kind: 'seller-edit', label: '판매자 수정창', priority: 3 };
  }
  if (/giordano\.co\.kr/i.test(u)) {
    return { kind: 'giordano', label: '지오다노 공식몰', priority: 4 };
  }
  if (/lotteon\.com/i.test(u)) {
    return { kind: 'lotteon', label: '롯데ON', priority: 5 };
  }
  return { kind: 'other', label: '웹 탭', priority: 9 };
}

function detectStyleFromText(...texts) {
  for (const raw of texts) {
    const s = String(raw || '');
    for (const m of s.matchAll(/(?<!\d)(\d{6})(?!\d)/g)) {
      if (m[1] !== '241142') return m[1];
    }
  }
  return '';
}

export async function listOpenChromeTabs(root) {
  const { browser, context } = await connectExistingRegistrarChrome(root);
  try {
    const pages = context.pages().filter(p => !p.isClosed());
    const tabs = [];
    for (let index = 0; index < pages.length; index++) {
      const p = pages[index];
      const url = p.url();
      if (!/^https?:\/\//i.test(url)) continue;
      if (/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//i.test(url)) continue;
      const title = await p.title().catch(() => '');
      const meta = classifyTabKind(url);
      tabs.push({
        index,
        url,
        title: title || url,
        kind: meta.kind,
        kindLabel: meta.label,
        priority: meta.priority,
        detectedStyle: detectStyleFromText(title, url),
      });
    }
    tabs.sort((a, b) => a.priority - b.priority || b.index - a.index);
    return tabs;
  } finally {
    await browser.close().catch(() => {});
  }
}

const SKIP_IMAGE_URL_RE = /(?:favicon|sprite|spacer|blank\.gif|transparent\.png|ico_|_icon|\/icons?\/|logo[_-]|sns_|btn_|arrow|star_|rating|review_badge|naverpay|npay)/i;

async function scrollFrameToLoadImages(frame) {
  await frame.evaluate(async () => {
    const el = document.scrollingElement || document.documentElement || document.body;
    if (!el) return;
    // 스마트스토어 상품 페이지의 '상세정보 펼쳐보기' 버튼이 닫혀 있으면 펼치기 시도 (실패해도 무시)
    for (const btn of document.querySelectorAll('button, a')) {
      const t = (btn.textContent || '').replace(/\s+/g, '');
      if (/상세정보펼쳐보기|상품정보더보기/.test(t) && btn.offsetParent !== null) {
        try { btn.click(); } catch {}
        break;
      }
    }
    const maxH = Math.min(el.scrollHeight || 0, 28000);
    const step = Math.max(700, Math.floor((window.innerHeight || 800) * 0.85));
    const originalY = el.scrollTop || 0;
    for (let y = 0; y <= maxH; y += step) {
      el.scrollTop = y;
      window.scrollTo?.(0, y);
      await new Promise(r => setTimeout(r, 90));
    }
    el.scrollTop = originalY;
    window.scrollTo?.(0, originalY);
  }).catch(() => {});
}

async function collectImagesFromAllFrames(page) {
  const frames = page.frames();
  // 1) Lazy-load 이미지 강제 로드 (각 프레임 빠르게 1회 스크롤)
  for (const frame of frames) {
    const fUrl = frame.url();
    if (!fUrl || fUrl === 'about:blank') continue;
    await scrollFrameToLoadImages(frame);
  }
  await new Promise(r => setTimeout(r, 350));

  // 2) 모든 프레임의 <img> 수집 (iframe 깊이·이름 무관!)
  const collected = [];
  const seenUrl = new Set();

  for (const frame of page.frames()) {
    const frameUrl = frame.url();
    if (!frameUrl || frameUrl === 'about:blank') continue;
    const items = await frame.evaluate(() => {
      const out = [];
      const imgs = [...document.querySelectorAll('img')];
      for (const img of imgs) {
        const src = img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || img.getAttribute('data-lazy-src') || '';
        if (!src || src.startsWith('data:image/svg')) continue;
        const rect = img.getBoundingClientRect();
        const nw = img.naturalWidth || Math.round(rect.width) || 0;
        const nh = img.naturalHeight || Math.round(rect.height) || 0;
        if (nw < 200 || nh < 200) continue;
        // 화면에 숨겨진 헤더·메뉴 아이콘 제외 (단, 상세 영역은 스크롤 밖이라도 offsetWidth > 0)
        const inHeaderOrFooter = Boolean(img.closest('header, nav, [role="navigation"]'));
        if (inHeaderOrFooter && nh < 400) continue;
        out.push({
          src,
          width: nw,
          height: nh,
          alt: (img.getAttribute('alt') || '').slice(0, 80),
          top: Math.round((rect.top || 0) + (window.scrollY || 0)),
        });
      }
      return out;
    }).catch(() => []);

    for (const item of items) {
      if (SKIP_IMAGE_URL_RE.test(item.src)) continue;
      if (seenUrl.has(item.src)) continue;
      seenUrl.add(item.src);
      collected.push({ ...item, frameUrl });
    }
  }

  return collected;
}

async function fetchImageBytesInContext(context, page, item) {
  const src = item.src;
  if (src.startsWith('data:image/')) {
    const comma = src.indexOf(',');
    if (comma > 0) {
      return Buffer.from(src.slice(comma + 1), 'base64');
    }
  }
  // 1순위: 현재 크롬 컨텍스트 쿠키·리퍼러로 안전 다운로드 (네이버 핫링크 403 방지)
  if (/^https?:\/\//i.test(src)) {
    try {
      const resp = await context.request.get(src, {
        headers: { Referer: item.frameUrl || page.url() || 'https://smartstore.naver.com/' },
        timeout: 15000,
      });
      if (resp.ok()) {
        const ct = resp.headers()['content-type'] || '';
        if (/image\/(jpeg|jpg|png|webp)/i.test(ct) || /\.(jpe?g|png|webp)(?:$|\?)/i.test(src)) {
          const buf = await resp.body();
          if (buf.length > 0 && buf.length <= MAX_SOURCE_IMAGE_BYTES) return buf;
        }
      }
    } catch {}
  }
  // 2순위: 브라우저 내부 fetch (blob: URL 등 대응)
  try {
    const b64 = await page.evaluate(async url => {
      const r = await fetch(url);
      if (!r.ok) return null;
      const blob = await r.blob();
      return await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    }, src);
    if (b64) {
      const buf = Buffer.from(b64, 'base64');
      if (buf.length > 0 && buf.length <= MAX_SOURCE_IMAGE_BYTES) return buf;
    }
  } catch {}
  return null;
}

async function createExtractSession(dataRoot, { sourceKind, sourceTitle, sourceUrl, detectedStyle, rawCandidates }) {
  await cleanupOldExtractSessions(dataRoot);
  const sessionId = randomBytes(12).toString('hex');
  const dir = path.join(sessionsRoot(dataRoot), sessionId);
  await mkdir(dir, { recursive: true });

  const dedup = new Set();
  const items = [];
  for (const cand of rawCandidates) {
    if (items.length >= MAX_EXTRACT_CANDIDATES) break;
    if (dedup.has(cand.hash)) continue;
    dedup.add(cand.hash);
    const id = String(items.length + 1).padStart(2, '0') + '_' + cand.hash.slice(0, 10);
    const file = `cand_${id}.jpg`;
    await writeFile(path.join(dir, file), cand.bytes);
    items.push({
      id,
      file,
      hash: cand.hash,
      width: cand.width,
      height: cand.height,
      fromLongImage: cand.fromLongImage === true,
      recommended: cand.recommended === true,
      kind: cand.kind || 'photo',
      reason: cand.reason || '',
      sourceLabel: cand.sourceLabel || '',
      sourceUrl: cand.sourceUrl || '',
    });
  }

  const manifest = {
    sessionId,
    createdAt: new Date().toISOString(),
    sourceKind,
    sourceTitle: sourceTitle || '',
    sourceUrl: sourceUrl || '',
    detectedStyle: detectedStyle || '',
    totalCount: items.length,
    recommendedCount: items.filter(x => x.recommended).length,
    items,
  };
  await writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
}

export async function extractPhotosFromChromeTab(root, dataRoot, { tabIndex, tabUrl, log = () => {} } = {}) {
  const { browser, context } = await connectExistingRegistrarChrome(root);
  try {
    const pages = context.pages().filter(p => !p.isClosed());
    let target = null;
    if (Number.isInteger(tabIndex) && pages[tabIndex]) {
      target = pages[tabIndex];
    } else if (tabUrl) {
      target = pages.find(p => p.url() === tabUrl) || null;
    }
    if (!target) {
      // 등록기 localhost 탭을 제외한 탭 중 네이버 상품/에디터/수정창 우선 선택
      const candidates = pages
        .map((p, i) => ({ p, i, url: p.url(), meta: classifyTabKind(p.url()) }))
        .filter(x => /^https?:\/\//i.test(x.url) && !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//i.test(x.url))
        .sort((a, b) => a.meta.priority - b.meta.priority || b.i - a.i);
      target = candidates[0]?.p || null;
    }
    if (!target) {
      throw Error('추출할 상품 페이지 탭을 찾지 못했습니다. 전용 크롬에서 네이버 스토어 상품 페이지나 수정/편집 화면을 열어 주세요.');
    }

    const pageUrl = target.url();
    const pageTitle = await target.title().catch(() => '');
    const detectedStyle = detectStyleFromText(pageTitle, pageUrl);
    log(`열린 탭에서 상세 이미지 수집 시작 · ${pageTitle || pageUrl}`);

    const foundImgs = await collectImagesFromAllFrames(target);
    if (!foundImgs.length) {
      throw Error('열린 탭에서 추출할 만한 상품 이미지를 찾지 못했습니다. 상품 상세 이미지가 화면에 보이는 탭인지 확인해 주세요.');
    }

    const rawCandidates = [];
    let downloaded = 0;
    let longCount = 0;

    for (const img of foundImgs) {
      if (rawCandidates.length >= MAX_EXTRACT_CANDIDATES) break;
      const bytes = await fetchImageBytesInContext(context, target, img);
      if (!bytes) continue;
      downloaded++;
      try {
        const pieces = await extractPhotosFromImageBytes(bytes, {
          sourceLabel: img.alt || `이미지 ${downloaded}`,
          sourceUrl: img.src,
        });
        if (pieces.some(p => p.fromLongImage)) longCount++;
        rawCandidates.push(...pieces);
      } catch {}
    }

    if (!rawCandidates.length) {
      throw Error('이미지를 읽었지만 저장 가능한 상품 사진 컷을 찾지 못했습니다. 다른 탭을 선택하거나 상세 이미지를 직접 드래그해 주세요.');
    }

    const manifest = await createExtractSession(dataRoot, {
      sourceKind: 'chrome-tab',
      sourceTitle: pageTitle || pageUrl,
      sourceUrl: pageUrl,
      detectedStyle,
      rawCandidates,
    });
    log(`사진 추출 완료 · 원본 ${downloaded}개(긴 통이미지 ${longCount}개) → 낱장 ${manifest.totalCount}장 (사진 추천 ${manifest.recommendedCount}장)`);
    return manifest;
  } finally {
    // 작업 직후 반드시 CDP 연결만 해제 (전용 크롬 창·로그인 상태는 100% 유지)
    await browser.close().catch(() => {});
  }
}

export async function extractPhotosFromUploadedFiles(dataRoot, files, { detectedStyle = '', log = () => {} } = {}) {
  if (!Array.isArray(files) || !files.length) {
    throw Error('추출할 이미지 파일을 1개 이상 선택해 주세요.');
  }
  const rawCandidates = [];
  let longCount = 0;
  for (const f of files) {
    if (!f?.bytes?.length) continue;
    if (f.bytes.length > MAX_SOURCE_IMAGE_BYTES) {
      throw Error(`${f.name || '이미지'} 용량이 35MB를 초과합니다.`);
    }
    const pieces = await extractPhotosFromImageBytes(f.bytes, {
      sourceLabel: f.name || '업로드 이미지',
    });
    if (pieces.some(p => p.fromLongImage)) longCount++;
    rawCandidates.push(...pieces);
  }
  if (!rawCandidates.length) {
    throw Error('올린 이미지에서 저장 가능한 사진 컷(180px 이상)을 찾지 못했습니다.');
  }
  const firstStyle = detectedStyle || detectStyleFromText(...files.map(f => f.name || ''));
  const manifest = await createExtractSession(dataRoot, {
    sourceKind: 'upload',
    sourceTitle: files.length === 1 ? (files[0].name || '업로드 파일') : `${files[0].name || '이미지'} 외 ${files.length - 1}개`,
    sourceUrl: '',
    detectedStyle: firstStyle,
    rawCandidates,
  });
  log(`파일 사진 추출 완료 · 입력 ${files.length}개(긴 통이미지 ${longCount}개) → 낱장 ${manifest.totalCount}장 (사진 추천 ${manifest.recommendedCount}장)`);
  return manifest;
}

export async function readExtractSessionImage(dataRoot, sessionId, itemId) {
  assertSafeSessionId(sessionId);
  if (!/^[a-z0-9_]{6,40}$/i.test(String(itemId || ''))) {
    throw Error('이미지 식별자가 올바르지 않습니다.');
  }
  const dir = path.join(sessionsRoot(dataRoot), sessionId);
  const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
  const item = manifest.items.find(x => x.id === itemId);
  if (!item) throw Error('해당 추출 이미지를 찾지 못했습니다.');
  return readFile(path.join(dir, item.file));
}

export async function saveExtractedPhotosToStyleFolder(
  dataRoot,
  { sessionId, itemIds, style, desktop, driveRoots, envDir, log = () => {} }
) {
  assertSafeSessionId(sessionId);
  const cleanStyle = assertSafeStyle(style);
  if (!Array.isArray(itemIds) || !itemIds.length) {
    throw Error('품번 폴더에 저장할 사진을 1장 이상 선택해 주세요.');
  }

  const dir = path.join(sessionsRoot(dataRoot), sessionId);
  const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
  const uniqueIds = [...new Set(itemIds.map(x => String(x || '').trim()))];
  const selected = [];
  for (const id of uniqueIds) {
    const item = manifest.items.find(x => x.id === id);
    if (item) selected.push(item);
  }
  if (!selected.length) {
    throw Error('선택한 사진 정보를 찾지 못했습니다. 다시 추출해 주세요.');
  }

  const parent = await resolvePrimaryPhotoParent({ desktop, driveRoots, envDir });
  const existingFolders = await resolveStylePhotoFolders(parent, cleanStyle);
  const targetFolder = existingFolders[0] || path.join(parent, cleanStyle);
  await mkdir(targetFolder, { recursive: true });

  // 기존 폴더 내 사진의 SHA-256을 계산해 완전히 같은 사진 중복 저장 방지 (절대 덮어쓰기 금지)
  const existingHashes = new Set();
  try {
    const entries = await readdir(targetFolder, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isFile() || !/\.(jpe?g|png|webp)$/i.test(e.name)) continue;
      try {
        const b = await readFile(path.join(targetFolder, e.name));
        existingHashes.add(sha256(b));
      } catch {}
    }
  } catch {}

  const savedFiles = [];
  let skippedDuplicateCount = 0;
  let seq = 1;

  for (const item of selected) {
    const bytes = await readFile(path.join(dir, item.file));
    const digest = sha256(bytes);
    if (existingHashes.has(digest)) {
      skippedDuplicateCount++;
      continue;
    }
    let filename;
    while (true) {
      filename = `상세추출_${String(seq).padStart(2, '0')}_${digest.slice(0, 8)}.jpg`;
      seq++;
      try {
        await writeFile(path.join(targetFolder, filename), bytes, { flag: 'wx' });
        break;
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
    }
    existingHashes.add(digest);
    savedFiles.push(filename);
  }

  log(
    `기존 상세 사진 저장 완료 · 품번 ${cleanStyle} · 신규 ${savedFiles.length}장` +
    (skippedDuplicateCount ? ` (중복 ${skippedDuplicateCount}장 건너뜀)` : '') +
    ` · 폴더: ${targetFolder}`
  );

  return {
    ok: true,
    style: cleanStyle,
    targetFolder,
    savedCount: savedFiles.length,
    skippedDuplicateCount,
    savedFiles,
  };
}
