// 스마트스토어 템플릿 전면 개편용 사전 일괄 렌더 큐 & 판매자 상품코드 품번 자동감지 모듈
import path from 'node:path';
import { access, mkdir, readdir, readFile, rename, rmdir, stat, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolveDetailTemplate } from './smartstore-template-choice.mjs';

export const MAX_BATCH_DETAIL_ITEMS = 100;
const STORE_CODES_TO_IGNORE = new Set(['241142']);

/**
 * 스마트스토어 판매자 상품코드(#seller-code1)에서 지오다노 6자리 품번을 안전하게 추출한다.
 * - 독립 6자리 숫자 토큰(예: "375908", "GD-375908", "375908_겨울")을 우선 매칭한다.
 * - 매장 코드(241142)가 함께 들어있는 경우 실제 상품 품번을 우선 선택한다.
 */
export function extractStyleFromSellerCode(sellerCode) {
  const raw = String(sellerCode ?? '').trim();
  if (!raw) return null;
  const matches = [...raw.matchAll(/(?<!\d)(\d{6})(?!\d)/g)].map(m => m[1]);
  if (!matches.length) return null;
  const preferred = matches.find(code => !STORE_CODES_TO_IGNORE.has(code));
  return preferred || matches[0];
}

/**
 * 판매자 상품코드가 비어 있거나 5자리/복사 잔재로 꼬인 경우,
 * 로컬 자료(smartstore-details, product-edits, 수집폴더, SALES 매칭표)에서
 * 6자리 후보 품번을 읽기 전용으로 추천한다. (자동 적용하지 않고 사용자 선택용으로만 제공)
 */
export async function suggestStyleCandidatesFromEdit({ sellerCode = '', productName = '', dataRoot = '' } = {}) {
  const candidates = [];
  const seen = new Set();
  const push = (style, reason) => {
    const clean = String(style || '').replace(/\D/g, '');
    if (clean.length !== 6 || STORE_CODES_TO_IGNORE.has(clean) || seen.has(clean)) return;
    seen.add(clean);
    candidates.push({ style: clean, reason });
  };

  const fromSeller = extractStyleFromSellerCode(sellerCode);
  if (fromSeller) push(fromSeller, '판매자 상품코드 6자리');

  for (const m of String(productName || '').matchAll(/(?<!\d)(\d{6})(?!\d)/g)) {
    push(m[1], '상품명 6자리');
  }

  // 5자리 축약 품번(예: 26980 → 026980, 75908 → 375908) 수집
  const tails5 = new Set();
  for (const src of [sellerCode, productName]) {
    for (const m of String(src || '').matchAll(/(?<!\d)(\d{5})(?!\d)/g)) {
      tails5.add(m[1]);
    }
  }

  if (tails5.size && dataRoot) {
    const knownStyles = new Set();
    const scanDirs = [
      path.join(dataRoot, 'smartstore-details'),
      path.join(dataRoot, 'product-edits'),
    ];
    for (const dir of scanDirs) {
      try {
        const list = await readdir(dir);
        for (const name of list) {
          const m = name.match(/^(\d{6})(?:\.json)?$/);
          if (m) knownStyles.add(m[1]);
        }
      } catch {}
    }
    try {
      const rootEntries = await readdir(dataRoot);
      for (const name of rootEntries) {
        const m = name.match(/^(\d{6})-/);
        if (m) knownStyles.add(m[1]);
      }
    } catch {}
    try {
      const aliases = JSON.parse(await readFile(path.join(dataRoot, 'sales-style-aliases.json'), 'utf8'));
      const vals = aliases && typeof aliases === 'object' ? Object.values(aliases) : [];
      for (const v of vals) {
        const code = String(typeof v === 'string' ? v : (v?.styleCode || v?.style || '')).replace(/\D/g, '');
        if (code.length === 6) knownStyles.add(code);
      }
    } catch {}

    for (const tail of tails5) {
      const matched = [...knownStyles].filter(code => code.endsWith(tail)).sort();
      for (const code of matched) {
        push(code, `5자리(${tail}) · 로컬 자료 일치`);
      }
    }
  }

  return candidates.slice(0, 5);
}

/**
 * 여러 6자리 품번 입력(공백·쉼표·줄바꿈·탭 등)을 중복 없이 최대 maxItems개까지 파싱한다.
 */
export function parseBatchDetailStyles(input, { maxItems = MAX_BATCH_DETAIL_ITEMS } = {}) {
  const rawTokens = Array.isArray(input)
    ? input.map(x => String(x ?? '').trim()).filter(Boolean)
    : String(input ?? '').split(/[\s,;|/]+/).map(x => x.trim()).filter(Boolean);

  const seen = new Set();
  const valid = [];
  const invalid = [];
  let duplicateCount = 0;

  for (const token of rawTokens) {
    const cleaned = token.replace(/^["'()[\]#]+|["'()[\]#]+$/g, '');
    if (/^\d{6}$/.test(cleaned)) {
      if (seen.has(cleaned)) { duplicateCount++; continue; }
      seen.add(cleaned);
      valid.push(cleaned);
      continue;
    }
    const digits = token.replace(/[^0-9]/g, '');
    if (/^\d{6}$/.test(digits) && !/[a-zA-Z]/.test(token)) {
      if (seen.has(digits)) { duplicateCount++; continue; }
      seen.add(digits);
      valid.push(digits);
      continue;
    }
    invalid.push(token.slice(0, 32));
  }

  const truncatedCount = Math.max(0, valid.length - maxItems);
  const styles = valid.slice(0, maxItems);
  return { styles, invalid, duplicateCount, truncatedCount };
}

async function fileExists(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function writeJsonAtomic(filePath, value) {
  await mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await rename(tmp, filePath);
}

/**
 * 로컬 dataRoot 안에서 해당 품번의 재사용 가능한 최신 수집 폴더를 찾는다.
 * - product.json의 품번/공식 URL이 일치하고 공식 상세 원본(smartstore-official.html)과
 *   주요 이미지가 남아 있는 가장 최근 폴더를 우선 반환한다.
 */
export async function findReusableLocalFolder(dataRoot, style) {
  if (!dataRoot || !/^\d{6}$/.test(String(style || ''))) return null;
  let entries;
  try {
    entries = await readdir(dataRoot, { withFileTypes: true });
  } catch {
    return null;
  }
  const candidates = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const name = entry.name;
    if (!name.startsWith(`${style}-`) && !name.startsWith('smartstore-auto-') && !name.startsWith('batch-detail-')) continue;
    const dir = path.join(dataRoot, name);
    try {
      const info = await stat(path.join(dir, 'product.json'));
      candidates.push({ dir, mtimeMs: info.mtimeMs });
    } catch {}
  }
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const { dir } of candidates.slice(0, 12)) {
    try {
      const product = JSON.parse(await readFile(path.join(dir, 'product.json'), 'utf8'));
      if (product?.style !== style || !product?.sourceUrl) continue;
      if (!await fileExists(path.join(dir, 'smartstore-official.html'))) continue;
      if (product.images?.detail && !await fileExists(path.join(dir, 'detail.jpg'))) continue;
      if (product.images?.main && !await fileExists(path.join(dir, 'main.jpg'))) continue;
      return { folder: dir, product };
    } catch {}
  }
  return null;
}

/**
 * 사전 렌더 완료 항목의 실제 파일·상품 무결성을 검증한다.
 */
export async function verifyPreparedBatchItem(item, expectedTemplate) {
  if (!item || !['ready', 'replaced'].includes(item.status)) return null;
  if (expectedTemplate !== undefined && item.template !== expectedTemplate) return null;
  if (!item.folder || !Array.isArray(item.partsFiles) || !item.partsFiles.length) return null;
  try {
    const product = JSON.parse(await readFile(path.join(item.folder, 'product.json'), 'utf8'));
    if (product?.style !== item.style || !product?.sourceUrl) return null;
    if (item.sourceUrl && product.sourceUrl !== item.sourceUrl) return null;
    for (const file of item.partsFiles) {
      if (!await fileExists(file)) return null;
    }
    if (item.video?.file && !await fileExists(item.video.file)) return null;
    product.detailTemplate = item.template;
    const parts = {
      files: [...item.partsFiles],
      reusedCount: item.partsFiles.length,
      bannerLink: item.bannerLink || null,
      footerIndex: item.footerIndex ?? undefined,
      officialIndex: item.officialIndex ?? -1,
      videoAfterIndex: item.videoAfterIndex ?? null,
      video: item.video || null,
      includeVideo: item.includeVideo === true,
      hash: item.partsHash || '',
      ...(item.seoTopText ? { seoTopText: item.seoTopText } : {}),
      ...(item.seoMiddleText ? { seoMiddleText: item.seoMiddleText } : {}),
      ...(item.seoBottomText ? { seoBottomText: item.seoBottomText } : {}),
    };
    return { product, folder: item.folder, parts };
  } catch {
    return null;
  }
}

export function createSmartstoreBatchDetailQueue({
  dataRoot,
  isBusy = () => false,
  renderItem,
  log = () => {},
  idleDelayMs = 1200,
  busyRetryMs = 3000,
} = {}) {
  const storePath = path.join(dataRoot, 'smartstore-batch-detail.json');
  let loaded = false;
  let stopped = false;
  let timer = null;
  let runningAbort = null;
  let activePromise = null;

  let store = {
    template: 2,
    enabled: true,
    recoverFromSmartstore: true,
    items: [],
  };

  async function ensureLoaded() {
    if (loaded) return;
    loaded = true;
    try {
      const raw = JSON.parse(await readFile(storePath, 'utf8'));
      if (raw && typeof raw === 'object') {
        store.template = raw.template === 1 ? 1 : 2;
        store.enabled = raw.enabled !== false;
        store.recoverFromSmartstore = raw.recoverFromSmartstore !== false;
        store.items = Array.isArray(raw.items)
          ? raw.items
            .filter(item => item && /^\d{6}$/.test(String(item.style || '')))
            .map(item => ({
              ...item,
              template: item.template === 1 ? 1 : 2,
              // 서버 재시작 시 이전 rendering 상태는 queued로 안전 복구
              status: item.status === 'rendering' ? 'queued' : item.status,
            }))
          : [];
      }
    } catch {}
  }

  async function persist() {
    await writeJsonAtomic(storePath, store).catch(() => {});
  }

  function summarizeItem(item) {
    return {
      style: item.style,
      template: item.template,
      status: item.status,
      title: item.title || '',
      partsCount: Number(item.partsCount || 0),
      recoveredPhotoCount: Number(item.recoveredPhotoCount || 0),
      renderCacheHit: item.renderCacheHit === true,
      durationSec: Number(item.durationSec || 0),
      error: item.error || '',
      renderedAt: item.renderedAt || null,
      replacedAt: item.replacedAt || null,
      updatedAt: item.updatedAt || null,
    };
  }

  async function status() {
    await ensureLoaded();
    const items = store.items.map(summarizeItem);
    const readyCount = items.filter(x => x.status === 'ready').length;
    const replacedCount = items.filter(x => x.status === 'replaced').length;
    const queuedCount = items.filter(x => x.status === 'queued').length;
    const failedCount = items.filter(x => x.status === 'failed').length;
    const renderingItem = items.find(x => x.status === 'rendering') || null;
    const doneTotal = readyCount + replacedCount;
    const totalCount = items.length;
    return {
      template: store.template,
      enabled: store.enabled,
      recoverFromSmartstore: store.recoverFromSmartstore !== false,
      runningStyle: renderingItem?.style || null,
      totalCount,
      readyCount,
      replacedCount,
      queuedCount,
      failedCount,
      progressPercent: totalCount ? Math.round((doneTotal / totalCount) * 100) : 0,
      items,
    };
  }

  function schedule(delay = idleDelayMs) {
    if (stopped || !store.enabled) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void pump();
    }, delay);
    timer.unref?.();
  }

  async function pump() {
    await ensureLoaded();
    if (stopped || !store.enabled || activePromise) return;
    const next = store.items.find(item => item.status === 'queued');
    if (!next) return;
    if (isBusy()) {
      schedule(busyRetryMs);
      return;
    }
    if (typeof renderItem !== 'function') return;

    const controller = new AbortController();
    runningAbort = controller;
    next.status = 'rendering';
    next.error = '';
    next.updatedAt = new Date().toISOString();
    await persist();

    const started = Date.now();
    activePromise = (async () => {
      try {
        const result = await renderItem(next.style, next.template, {
          signal: controller.signal,
          recoverFromSmartstore: store.recoverFromSmartstore !== false,
        });
        if (controller.signal.aborted || stopped) {
          next.status = 'queued';
          next.updatedAt = new Date().toISOString();
          return;
        }
        next.status = 'ready';
        next.title = result.title || next.title || '';
        next.sourceUrl = result.sourceUrl || '';
        next.folder = result.folder || '';
        next.partsFiles = Array.isArray(result.parts?.files) ? [...result.parts.files] : [];
        next.partsCount = next.partsFiles.length;
        next.recoveredPhotoCount = Number(result.recoveredPhotoCount || 0);
        next.partsHash = result.parts?.hash || '';
        next.bannerLink = result.parts?.bannerLink || null;
        next.footerIndex = result.parts?.footerIndex ?? null;
        next.officialIndex = result.parts?.officialIndex ?? -1;
        next.videoAfterIndex = result.parts?.videoAfterIndex ?? null;
        next.video = result.parts?.video || null;
        next.includeVideo = result.parts?.includeVideo === true;
        next.seoTopText = result.parts?.seoTopText || '';
        next.seoMiddleText = result.parts?.seoMiddleText || '';
        next.seoBottomText = result.parts?.seoBottomText || '';
        next.renderCacheHit = result.renderCacheHit === true;
        next.durationSec = Number(((Date.now() - started) / 1000).toFixed(1));
        next.error = '';
        next.renderedAt = new Date().toISOString();
        next.updatedAt = next.renderedAt;
        const recoverNote = next.recoveredPhotoCount > 0 ? ` · 기존사진 ${next.recoveredPhotoCount}장 회수` : '';
        log(`사전 일괄 렌더 완료 · ${next.style} (템플릿 ${next.template} · ${next.partsCount}장${recoverNote} · ${next.durationSec}초)`);
      } catch (err) {
        if (controller.signal.aborted || stopped) {
          next.status = 'queued';
          next.updatedAt = new Date().toISOString();
        } else {
          next.status = 'failed';
          next.error = String(err?.message || '사전 렌더 중 오류가 발생했습니다.').slice(0, 260);
          next.durationSec = Number(((Date.now() - started) / 1000).toFixed(1));
          next.updatedAt = new Date().toISOString();
          log(`사전 일괄 렌더 확인 필요 · ${next.style} · ${next.error}`);
        }
      } finally {
        await persist();
        if (runningAbort === controller) runningAbort = null;
        activePromise = null;
        if (!stopped && store.enabled && store.items.some(item => item.status === 'queued')) {
          schedule(idleDelayMs);
        }
      }
    })();

    await activePromise;
  }

  async function enqueue({ text = '', styles = null, template, recoverFromSmartstore, force = false } = {}) {
    await ensureLoaded();
    const resolvedTemplate = resolveDetailTemplate(template ?? store.template);
    store.template = resolvedTemplate;
    if (recoverFromSmartstore !== undefined) {
      store.recoverFromSmartstore = Boolean(recoverFromSmartstore);
    }
    const parsed = parseBatchDetailStyles(styles ?? text, { maxItems: MAX_BATCH_DETAIL_ITEMS });
    if (!parsed.styles.length) {
      throw Error('유효한 6자리 품번을 한 개 이상 입력해 주세요.');
    }

    const added = [];
    const requeued = [];
    const skipped = [];
    const now = new Date().toISOString();

    for (const style of parsed.styles) {
      const existing = store.items.find(item => item.style === style);
      if (existing) {
        const needsRerender = force || existing.template !== resolvedTemplate || existing.status === 'failed';
        if (needsRerender && existing.status !== 'rendering') {
          existing.template = resolvedTemplate;
          existing.status = 'queued';
          existing.error = '';
          existing.updatedAt = now;
          requeued.push(style);
        } else {
          skipped.push(style);
        }
      } else {
        store.items.push({
          style,
          template: resolvedTemplate,
          status: 'queued',
          title: '',
          sourceUrl: '',
          folder: '',
          partsFiles: [],
          partsCount: 0,
          partsHash: '',
          bannerLink: null,
          footerIndex: null,
          officialIndex: -1,
          videoAfterIndex: null,
          video: null,
          includeVideo: false,
          seoTopText: '',
          seoMiddleText: '',
          seoBottomText: '',
          renderCacheHit: false,
          durationSec: 0,
          error: '',
          renderedAt: null,
          replacedAt: null,
          updatedAt: now,
        });
        added.push(style);
      }
    }

    if (store.items.length > MAX_BATCH_DETAIL_ITEMS) {
      store.items = store.items.slice(-MAX_BATCH_DETAIL_ITEMS);
    }

    store.enabled = true;
    await persist();
    schedule(120);

    return {
      ok: true,
      template: resolvedTemplate,
      added,
      requeued,
      skipped,
      invalid: parsed.invalid,
      duplicateCount: parsed.duplicateCount,
      truncatedCount: parsed.truncatedCount,
      state: await status(),
    };
  }

  async function toggle(enabled) {
    await ensureLoaded();
    store.enabled = enabled !== undefined ? Boolean(enabled) : !store.enabled;
    if (!store.enabled) {
      if (timer) { clearTimeout(timer); timer = null; }
      runningAbort?.abort();
    } else {
      schedule(120);
    }
    await persist();
    return status();
  }

  async function setTemplate(template) {
    await ensureLoaded();
    store.template = resolveDetailTemplate(template);
    await persist();
    return status();
  }

  async function setOptions({ template, recoverFromSmartstore } = {}) {
    await ensureLoaded();
    if (template !== undefined) store.template = resolveDetailTemplate(template);
    if (recoverFromSmartstore !== undefined) store.recoverFromSmartstore = Boolean(recoverFromSmartstore);
    await persist();
    return status();
  }

  async function retry(style = null) {
    await ensureLoaded();
    const now = new Date().toISOString();
    let count = 0;
    for (const item of store.items) {
      if (style && item.style !== style) continue;
      if (item.status === 'failed' || (style && item.status !== 'rendering')) {
        item.status = 'queued';
        item.template = store.template;
        item.error = '';
        item.updatedAt = now;
        count++;
      }
    }
    if (count > 0) {
      store.enabled = true;
      await persist();
      schedule(120);
    }
    return { ok: true, retriedCount: count, state: await status() };
  }

  async function remove(style) {
    await ensureLoaded();
    const target = store.items.find(item => item.style === style);
    if (target?.status === 'rendering') runningAbort?.abort();
    store.items = store.items.filter(item => item.style !== style);
    await persist();
    return status();
  }

  async function clear(mode = 'all') {
    await ensureLoaded();
    if (mode === 'replaced') {
      store.items = store.items.filter(item => item.status !== 'replaced');
    } else {
      if (timer) { clearTimeout(timer); timer = null; }
      runningAbort?.abort();
      store.items = [];
    }
    await persist();
    return status();
  }

  async function getPrepared(style, expectedTemplate) {
    await ensureLoaded();
    const item = store.items.find(entry => entry.style === style);
    if (!item) return null;
    const tpl = expectedTemplate !== undefined ? resolveDetailTemplate(expectedTemplate) : store.template;
    return verifyPreparedBatchItem(item, tpl);
  }

  async function getItem(style) {
    await ensureLoaded();
    const item = store.items.find(entry => entry.style === style);
    return item ? summarizeItem(item) : null;
  }

  async function markReplaced(style, { title, template, durationSec, recoveredPhotoCount } = {}) {
    await ensureLoaded();
    const now = new Date().toISOString();
    const resolvedTemplate = resolveDetailTemplate(template ?? store.template);
    let item = store.items.find(entry => entry.style === style);
    if (!item) {
      item = {
        style,
        template: resolvedTemplate,
        status: 'replaced',
        title: title || '',
        sourceUrl: '',
        folder: '',
        partsFiles: [],
        partsCount: 0,
        recoveredPhotoCount: Number(recoveredPhotoCount || 0),
        partsHash: '',
        bannerLink: null,
        footerIndex: null,
        officialIndex: -1,
        videoAfterIndex: null,
        video: null,
        includeVideo: false,
        seoTopText: '',
        seoMiddleText: '',
        seoBottomText: '',
        renderCacheHit: false,
        durationSec: Number(durationSec || 0),
        error: '',
        renderedAt: null,
        replacedAt: now,
        updatedAt: now,
      };
      store.items.push(item);
    } else {
      item.status = 'replaced';
      item.template = resolvedTemplate;
      if (title) item.title = title;
      if (durationSec !== undefined) item.durationSec = Number(durationSec || 0);
      if (recoveredPhotoCount !== undefined) item.recoveredPhotoCount = Number(recoveredPhotoCount || 0);
      item.error = '';
      item.replacedAt = now;
      item.updatedAt = now;
    }
    await persist();
    return status();
  }

  function pause() {
    if (timer) { clearTimeout(timer); timer = null; }
    runningAbort?.abort();
    if (!stopped && store.enabled && store.items.some(item => item.status === 'queued' || item.status === 'rendering')) {
      schedule(busyRetryMs);
    }
  }

  function stop() {
    stopped = true;
    pause();
  }

  function start() {
    stopped = false;
    void ensureLoaded().then(() => {
      if (!stopped && store.enabled && store.items.some(item => item.status === 'queued')) {
        schedule(1500);
      }
    });
  }

  return {
    start,
    pause,
    stop,
    status,
    enqueue,
    toggle,
    setTemplate,
    setOptions,
    retry,
    remove,
    clear,
    getPrepared,
    getItem,
    markReplaced,
  };
}

/**
 * 사전 렌더 중 생성된 임시 단일 PNG/폴더를 조용히 정리한다.
 */
export async function cleanupTempRenderOutput(outputFile, tempDir) {
  if (outputFile) await unlink(outputFile).catch(() => {});
  if (tempDir) await rmdir(tempDir).catch(() => {});
}
