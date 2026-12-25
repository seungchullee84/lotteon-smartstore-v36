import http from 'node:http';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir, readdir, stat, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFile, spawn } from 'node:child_process';
import sharp from 'sharp';

import { startNewListingMonitor } from './homepage-new-list.mjs';
import { createGdriveDeployment } from './mybox-deploy.mjs';
import { createSharedStateSync } from './shared-state-sync.mjs';
import { createDataCleanup } from './data-cleanup.mjs';
import { registerCookieName, validRegisterCookie } from './register-session.mjs';
import { isAllowedRequestHost, isAllowedPostOrigin, detectNetworkEndpoints } from './network-access.mjs';
import { createRemoteBrowserController } from './remote-browser.mjs';
import { createAssistantQueueStore } from './assistant-queue.mjs';
import { optimizeLotteSeo } from './lotte-seo.mjs';
import { createSearchAdClient, loadSearchAdCredentials } from './naver-searchad.mjs';
import { createShoppingInsightClient } from './naver-shopping.mjs';
import { createStoreConversionStore } from './store-conversion-learning.mjs';
import { createStoreSalesDiagnostics } from './store-sales-diagnostics.mjs';
import { optimizeSmartstoreTitleSeo } from './smartstore-seo.mjs';
import { createPriceChangerLauncher } from './price-changer-launcher.mjs';
import { createShortsStudioLauncher } from './shorts-studio-launcher.mjs';
import { startNewProductResearch } from './new-product-research.mjs';
import { createNewProductPrequeue } from './new-product-prequeue.mjs';
import { prefillPhotoColors } from './smartstore-photo-color-draft.mjs';
import { findPhotos } from './smartstore-photo-files.mjs';
import { saveSmartstoreDetail, prefetchSmartstoreSellingPoints } from './smartstore-detail-files.mjs';
import { reviewNoticeMaterial, applyNoticeMaterialReview, materialAlreadySet } from './openmaus-notice-review.mjs';
import { recoverUnmarkedNoticeMaterial } from './notice.mjs';
import { analyzeNoticeCached } from './notice-cache.mjs';
import { rapidOcrInstallRoot, readRapidOcrMaterial } from './rapidocr-material.mjs';
import { readNoticeRegion } from './notice-region-copy.mjs';
import { openMausCli, openMausInstallRoot, stopOpenMausReview } from './openmaus-research.mjs';
import { serveBrandVideo, WOMEN_VIDEO_HASH } from './smartstore-brand-video.mjs';
import { startSmartstoreProgress, finishSmartstoreProgress } from './smartstore-job-progress.mjs';
import { loadSmartstoreAIKey } from './smartstore-ai-settings.mjs';
import { listingPreview, prepareListingImages } from './smartstore-listing-images.mjs';
import { validateProduct } from './product-validation.mjs';
import { requireChannel } from './channel-routing.mjs';
import { verifyNaver } from './naver-keywords.mjs';
import { createBackgroundWorkflow } from './background-workflow.mjs';
import { createBackgroundRunner } from './background-runner.mjs';
import { backgroundActionKind } from './background-action-policy.mjs';
import { createPendingBackgroundApply } from './background-pending-apply.mjs';
import { createReleaseTracker } from './app-release.mjs';
import { startGithubSync } from './github-sync.mjs';
import { benefitResearchView } from './ui-state.mjs';
import { brandingLock } from './branding-lock.mjs';
import { SmartstoreAutomation } from './smartstore-automation.mjs';
import { researchForProduct } from './apparel-tag-research.mjs';
import { createExpandedTitleOptimizer as createNaverTitleOptimizer } from './naver-smart-title.mjs';
import { saveLongDetailImage } from './long-detail-image.mjs';
import { imageDownloadFolder } from './desktop-downloads.mjs';
import { officialDetailKeys } from './detail-html.mjs';
import { embeddedOfficialSections } from './smartstore-official-sections.mjs';
import { createProductEditStore } from './product-edits.mjs';
import { suggestMissingLotteCategory } from './lotte-category-suggest.mjs';
import { validateLotteCategory } from './lotte-category-validation.mjs';
import { bridgeLotteCategory, requireLotteCategoryBridge } from './lotte-category-bridge.mjs';
import { lotteCategoryChoices, createManualLotteCategory, saveManualLotteCategory } from './lotte-category-choice.mjs';
import { selectedProductTagResearch } from './smartstore-tag-selection.mjs';
import { applyCollectedMaterial, assertAdultProduct, collect, parseProductInput, buildKeywords, repairCategoryFields, koreanTitle } from './product.mjs';
import { LotteAutomation } from './automation.mjs';
import { createBrowserLoginStore } from './browser-login-store.mjs';
import { LOTTE_SESSION_EXPIRED } from './browser-login.mjs';
import { enableSharedHeadlessPool, closeSharedHeadlessBrowser } from './browser-connection.mjs';
import { prepareMainImage, backgroundImageStatus, backgroundSelection, applyExtraExclusions, excludeExtraImage } from './main-image.mjs';
import { saveIconMeaning, iconWashingResult } from './washing-icons.mjs';

import { createOpsRoutes } from './server-routes-ops.mjs';
import { createSeoRoutes, setLotteSeoInsights } from './server-routes-seo.mjs';
import { createBackgroundRoutes } from './server-routes-background.mjs';
import { createSmartstoreRoutes, extractSmartstoreEdits } from './server-routes-smartstore.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
enableSharedHeadlessPool(true);
const releases = createReleaseTracker(root, { portable: process.env.REGISTER_PORTABLE === '1' });
await releases.get();

const state = {
  busy: false,
  phase: 'idle',
  logs: [],
  product: null,
  folder: null,
  error: null,
  paused: null,
  revision: Date.now(),
  collectionInput: null,
  detailFallbackRequest: null,
  photoPreparation: null,
};

const myboxDeploy = await createGdriveDeployment(root, { isBusy: () => state.busy });
const githubSync = process.env.REGISTER_PORTABLE === '1'
  ? { state: { status: 'portable', message: '배포 실행판' }, stop() {} }
  : startGithubSync(root, { beforeSync: () => releases.get(), onSynced: sha => myboxDeploy.schedule(sha) });

const dataRoot = path.join(root, 'data');
await mkdir(dataRoot, { recursive: true });

const sharedStateSync = createSharedStateSync({ dataRoot });
sharedStateSync.start();
const dataCleanup = createDataCleanup({ dataRoot, isBusy: () => state.busy, getActiveFolder: () => state.folder });
dataCleanup.start();
const assistantQueue = createAssistantQueueStore(dataRoot);

const smartstoreCollectionOptions = {
  saveSmartstoreSource: true,
  noticeCacheRoot: path.join(dataRoot, 'smartstore-notice-cache'),
  recognizeMaterial: readRapidOcrMaterial,
  prepareMain: false,
};

const productEdits = createProductEditStore(dataRoot);
const bundledPriceChanger = process.env.REGISTER_BUNDLED_PRICE_CHANGER === '1';
const priceChanger = createPriceChangerLauncher({
  registrarRoot: root,
  ...(bundledPriceChanger ? {
    appDir: path.join(root, 'price-changer'),
    port: 0,
    bundledPython: path.join(root, '..', 'python', 'python.exe'),
  } : {}),
});
const shortsStudio = createShortsStudioLauncher({ registrarRoot: root });

const browserLogins = {
  lotte: createBrowserLoginStore(dataRoot),
  smartstore: createBrowserLoginStore(dataRoot, { channel: 'smartstore' }),
};
function browserLoginFor(channel = 'lotte') {
  if (!Object.hasOwn(browserLogins, channel)) throw Error('자동 로그인 판매채널을 확인해 주세요.');
  return browserLogins[channel];
}

// 네이버 API / 검색광고 / 쇼핑인사이트 / 매장학습 상태
const naverState = {
  credentials: {
    clientId: process.env.NAVER_CLIENT_ID?.trim() || '',
    clientSecret: process.env.NAVER_CLIENT_SECRET?.trim() || '',
  },
  verification: { verified: false },
  lastAttempt: null,
  optimizeNaverTitle: createNaverTitleOptimizer(),
  connectionPending: null,
  ensureConnection() {
    if (this.connectionPending) return this.connectionPending;
    if (!this.credentials.clientId || !this.credentials.clientSecret) return Promise.resolve({ verified: false });
    this.connectionPending = verifyNaver(this.credentials)
      .then(result => { this.verification = result; return result; })
      .catch(error => { this.verification = { verified: false }; throw error; })
      .finally(() => { this.connectionPending = null; });
    return this.connectionPending;
  },
};
if (!naverState.credentials.clientId || !naverState.credentials.clientSecret) {
  try {
    const saved = JSON.parse(await readFile(path.join(dataRoot, 'naver-api-settings.json'), 'utf8'));
    naverState.credentials = { clientId: saved.clientId || '', clientSecret: saved.clientSecret || '' };
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}
void naverState.ensureConnection().catch(() => {});
const naverConnectionRetry = setInterval(() => {
  if (!naverState.verification.verified) void naverState.ensureConnection().catch(() => {});
}, 15000);
naverConnectionRetry.unref();

const searchAdState = { credentials: await loadSearchAdCredentials(dataRoot) };
const searchAdClient = createSearchAdClient();
const shoppingClient = createShoppingInsightClient({ dataRoot });
const storeConversionStore = createStoreConversionStore({ dataRoot });
const storeSalesDiagnostics = createStoreSalesDiagnostics({ dataRoot, storeConversionStore });

const desktopSession = process.env.REGISTER_DESKTOP === '1'
  ? JSON.parse(await readFile(path.join(dataRoot, 'desktop-session.json'), 'utf8'))
  : null;
const token = desktopSession?.token || randomBytes(24).toString('hex');
const backgroundApiKeyState = { value: await loadSmartstoreAIKey(dataRoot) };
const protectedBranding = brandingLock(dataRoot);

function log(message) {
  if (state.phase === 'smartstore-auto' && state.autoProgress?.status === 'running') {
    state.autoProgress.message = message;
  }
  state.logs.push({ time: new Date().toLocaleTimeString('ko-KR'), message });
  state.logs = state.logs.slice(-300);
  console.log(message);
}

// 배경 합성 워크플로 및 백그라운드 신상품 조사·보관함
let backgroundMutations = 0;
let backgroundRunner, backgroundPendingApply;
const backgroundRunnerSettings = await readFile(path.join(dataRoot, 'background-runner-settings.json'), 'utf8')
  .then(JSON.parse)
  .catch(error => { if (error.code === 'ENOENT') return {}; throw error; });

const backgroundWorkflow = createBackgroundWorkflow({
  getState: () => ({ ...state, busy: state.busy || backgroundMutations > 0 }),
  cacheRoot: path.join(dataRoot, 'background-cache'),
  onInvalidate: ({ jobId } = {}) => {
    backgroundPendingApply?.cancel();
    void backgroundRunner?.cancel().catch(() => {});
    if (jobId) void assistantQueue.cancelBackgroundJob(jobId).catch(() => {});
  },
});
backgroundPendingApply = createPendingBackgroundApply({
  workflow: backgroundWorkflow,
  onComplete: result => log(result.message),
  onFailure: failure => log(failure.message),
});
backgroundRunner = createBackgroundRunner({
  root,
  nodePath: process.execPath,
  sandboxMode: backgroundRunnerSettings.sandboxMode || 'workspace-write',
  onFailure: failure => {
    if (!backgroundPendingApply.has(failure.jobId)) backgroundWorkflow.fail(failure);
  },
  onExit: ({ jobId, phase }) => {
    if (phase === 'exited' && !backgroundPendingApply.has(jobId)) {
      backgroundWorkflow.fail({ jobId, message: '합성 작업 연결이 완료 전에 종료되었습니다. 현재 대표이미지는 유지했습니다. 다시 시도해 주세요.' });
    }
  },
});

const newProductResearch = startNewProductResearch(root, {
  isBusy: () => state.busy || state.photoPreparation?.status === 'preparing',
});
const newProductPrequeue = createNewProductPrequeue({
  dataRoot,
  isBusy: () => state.busy || state.photoPreparation?.status === 'preparing' || newProductResearch.state.status === 'running',
  collectProduct: async (style, folder, signal) => collect(style, folder, () => {}, () => signal?.aborted, signal, {
    saveSmartstoreSource: true,
    noticeCacheRoot: smartstoreCollectionOptions.noticeCacheRoot,
    recognizeMaterial: readRapidOcrMaterial,
    allowMissingDetail: false,
  }),
  optimizeLotte: async product => optimizeLotteSeo(product, {
    currentTitle: product.name,
    naverCredentials: naverState.credentials,
    searchAdCredentials: searchAdState.credentials,
    searchAdClient,
    shoppingClient,
    storeConversionMap: await storeConversionStore.getEntriesMap(),
  }),
  optimizeSmartstore: async product => optimizeSmartstoreTitleSeo(product, {
    naverCredentials: naverState.credentials,
    searchAdCredentials: searchAdState.credentials,
    searchAdClient,
    shoppingClient,
    storeConversionMap: await storeConversionStore.getEntriesMap(),
  }),
  warmSmartstore: async (product, folder, signal) => {
    await prefetchSmartstoreSellingPoints(product, folder, { dataRoot, signal, log: () => {} }).catch(() => {});
    if (signal?.aborted) return null;
    const photos = await findPhotos(product, { dataRoot, includeExcluded: true }).catch(() => []);
    if (!photos.length) return { photoCount: 0, filled: 0, remaining: 0, warmedAt: new Date().toISOString() };
    const draft = await prefillPhotoColors(product, folder, { dataRoot, signal, log: () => {} }).catch(() => null);
    return {
      photoCount: photos.length,
      filled: draft?.filled || 0,
      remaining: draft?.remaining ?? photos.length,
      warmedAt: new Date().toISOString(),
    };
  },
});
const benefitResearch = startNewListingMonitor(root, {
  onSnapshot: website => {
    void newProductResearch.observe(website);
    void newProductPrequeue.observe(website);
  },
});
benefitResearch.state.folderResearch = newProductResearch.state;

// 시작 시 복원 데이터 처리
if (process.env.REGISTER_RESTORE) {
  const restored = path.resolve(process.env.REGISTER_RESTORE);
  if (restored.startsWith(dataRoot + path.sep)) {
    state.product = JSON.parse(await readFile(restored, 'utf8'));
    repairCategoryFields(state.product);
    if (state.product.categoryMatch) {
      state.product.fieldStatus ||= {};
      state.product.fieldStatus.category = state.product.categoryMatch.status;
    }
    state.product.keywords ??= buildKeywords(state.product);
    state.folder = path.dirname(restored);
    state.phase = 'done';
    state.revision++;
  }
}
if (state.product) {
  try {
    assertAdultProduct(state.product);
  } catch (error) {
    if (error.code !== 'JUNIOR_PRODUCT') throw error;
    state.product = null;
    state.folder = null;
    state.phase = 'error';
    state.error = error.message;
    state.revision++;
  }
}
if (state.product) {
  state.product = await productEdits.apply(state.product);
  await applyExtraExclusions(state.folder, state.product);
  await backgroundWorkflow.restoreReview();
}
if (state.product && !materialAlreadySet(state.product) && recoverUnmarkedNoticeMaterial(state.product.noticeAnalysis)) {
  const product = state.product;
  product.material = product.noticeAnalysis.material;
  product.fieldStatus = { ...product.fieldStatus, material: product.noticeAnalysis.fieldStatus.material };
  product.warnings = product.warnings?.filter(w => !w.startsWith('소재 혼용률')) || [];
}
if (state.product && state.folder) {
  try {
    const previous = JSON.parse(await readFile(path.join(state.folder, 'smartstore-tags-result.json'), 'utf8'));
    if (previous.style === state.product.style) {
      if (previous.validationOnly) state.tagValidation = previous;
      else state.tagResult = previous;
    }
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

let extraImageEdits = Promise.resolve();
const bot = new LotteAutomation(dataRoot, log);
bot.onPause = message => { state.paused = message; };
const smartBot = new SmartstoreAutomation(dataRoot, log);
const remoteBrowser = createRemoteBrowserController({ dataRoot, getAutomations: () => [bot, smartBot] });

// HTTP 응답·요청 본문·백그라운드 보조 작업 헬퍼
function json(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(data));
}

async function body(req, maxBytes = 1600000) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > maxBytes) throw Error('요청이 너무 큽니다.');
  }
  return JSON.parse(text || '{}');
}

let activeAbort = null;
let colorDraftAbort = null, noticeReviewAbort = null;

function startNoticeMaterialReview(product, folder) {
  noticeReviewAbort?.abort();
  const controller = new AbortController();
  noticeReviewAbort = controller;
  if (materialAlreadySet(product)) return;
  const current = () => !controller.signal.aborted && state.product === product && state.folder === folder;
  void reviewNoticeMaterial(product, folder, { dataRoot, signal: controller.signal }).then(async review => {
    if (!review || !current()) return;
    while (state.busy && current()) await new Promise(resolve => setTimeout(resolve, 100));
    backgroundMutations++;
    try {
      if (await applyNoticeMaterialReview(product, folder, review, { signal: controller.signal, isCurrent: () => current() && !state.busy })) {
        state.revision++;
        log('공식 고시 소재 자동 재판독 반영: ' + product.material);
      }
    } finally {
      backgroundMutations--;
    }
  }).catch(error => {
    if (current()) log('소재 자동 재판독 확인 필요: ' + error.message);
  });
}

async function recoverCollectedSmartstoreMaterial(product, folder, signal) {
  if (materialAlreadySet(product)) return;
  try {
    const notice = await analyzeNoticeCached(path.join(folder, 'info.jpg'), {
      cacheRoot: smartstoreCollectionOptions.noticeCacheRoot,
      recognizeMaterial: readRapidOcrMaterial,
      log,
      signal,
    });
    applyCollectedMaterial(product, notice);
    product.noticeAnalysis = notice;
  } catch (error) {
    signal.throwIfAborted();
    log('기존 공식 고시의 제품 소재를 다시 읽지 못했습니다. 고시 원본을 확인해 주세요.');
  }
}

function startPhotoColorDraft(product, folder) {
  colorDraftAbort?.abort();
  const controller = new AbortController();
  colorDraftAbort = controller;
  const current = () => state.product?.style === product.style && state.product?.sourceUrl === product.sourceUrl && state.folder === folder;
  void prefetchSmartstoreSellingPoints(product, folder, { dataRoot, signal: controller.signal, log: message => { if (current()) log(message); } }).catch(() => {});
  state.photoColorDraft = { style: product.style, status: 'running', message: '사진 색상 빠른 추정·케어라벨 자동 구분 중 · 수동 선택 가능' };
  void prefillPhotoColors(product, folder, {
    dataRoot,
    signal: controller.signal,
    log: message => {
      if (current()) {
        log(message);
        if (message.startsWith('사진 대조 ')) state.photoColorDraft.message = message + ' · 색상 초안 판별 중';
      }
    },
  }).then(result => {
    if (!current() || controller.signal.aborted) return;
    state.photoColorDraft = {
      style: product.style,
      status: 'ready',
      ...result,
      message: '색상 초안 ' + result.filled + '장 · 미지정 ' + result.remaining + '장 · 자동 추정이므로 색상을 확인해 주세요.',
    };
    state.photoPreparation = {
      style: product.style,
      status: 'selecting',
      message: state.photoColorDraft.message + ' 구도 확인 후 반영하면 템플릿을 만듭니다.',
    };
    log(state.photoColorDraft.message);
  }).catch(e => {
    if (current() && !controller.signal.aborted) {
      state.photoColorDraft = { style: product.style, status: 'needs-review', message: '색상 자동 추정 확인 필요: ' + e.message };
      state.photoPreparation = { style: product.style, status: 'selecting', message: state.photoColorDraft.message };
      log(state.photoColorDraft.message);
    }
  });
}

function job(phase, fn) {
  if (state.busy) throw Error('진행 중인 작업이 있습니다.');
  newProductResearch.pause();
  newProductPrequeue.pause();
  const controller = new AbortController();
  activeAbort = controller;
  state.busy = true;
  state.phase = phase;
  state.error = null;
  state.completedJob = null;
  if (phase === 'smartstore-auto') {
    state.autoStep = 'collect';
    state.autoProgress = startSmartstoreProgress();
  }
  Promise.resolve().then(fn).then(() => {
    state.phase = controller.signal.aborted ? 'stopped' : 'done';
    if (!controller.signal.aborted) {
      state.completedJob = phase;
      if (phase === 'smartstore-detail-only') log('상세설명 교체 완료 · 편집기에서 확인해 주세요. 상품 저장·등록은 하지 않았습니다.');
    }
  }).catch(e => {
    state.error = controller.signal.aborted ? null : e.message;
    if (state.photoPreparation?.status === 'preparing') {
      state.photoPreparation = {
        ...state.photoPreparation,
        status: controller.signal.aborted ? 'stopped' : 'needs-review',
        message: controller.signal.aborted ? '사진 준비를 중단했습니다.' : e.message,
      };
    }
    if (['PHOTO_ANALYSIS_REQUIRED', 'PHOTO_FOLDER_EMPTY'].includes(e.code) && !controller.signal.aborted) {
      state.photoPreparation = {
        style: state.product?.style,
        status: e.code === 'PHOTO_ANALYSIS_REQUIRED' ? 'needs-analysis' : 'missing',
        photoCount: e.photoCount || 0,
        unknownCount: e.unknownCount || 0,
        message: e.message,
      };
    }
    if (e.code === 'DETAIL_SOURCE_MISSING' && !controller.signal.aborted) {
      state.detailFallbackRequest = { input: state.collectionInput };
    }
    state.phase = controller.signal.aborted ? 'stopped' : 'error';
    log(controller.signal.aborted ? '작업을 중단했습니다.' : e.message);
  }).finally(() => {
    if (phase === 'smartstore-auto') finishSmartstoreProgress(state.autoProgress, state.phase, state.error);
    state.busy = false;
    state.paused = null;
    activeAbort = null;
    void Promise.all([bot.releaseConnection?.(), smartBot.releaseConnection?.()]).catch(() => {});
  });
}

function scheduleServerRestart(res) {
  const restartPort = server.address()?.port || Number(process.env.REGISTER_PORT || 58080);
  stopAllBackgroundServices();
  res.once('finish', () => {
    let launched = false;
    const launchNext = () => {
      if (launched) return;
      launched = true;
      const child = spawn(process.execPath, [path.join(root, 'server.mjs')], {
        cwd: root,
        detached: true,
        windowsHide: true,
        stdio: 'ignore',
        env: { ...process.env, NO_AUTO_OPEN: '1', REGISTER_PORT: String(restartPort) },
      });
      child.unref();
      process.exit(0);
    };
    server.close(launchNext);
    server.closeIdleConnections?.();
    server.closeAllConnections?.();
    setTimeout(launchNext, 1200).unref();
  });
}

// 기능별 라우터 초기화
const opsRoutes = createOpsRoutes({
  state,
  json,
  body,
  myboxDeploy,
  githubSync,
  sharedStateSync,
  dataCleanup,
  remoteBrowser,
  bot,
  smartBot,
  browserLogins,
  assistantQueue,
  scheduleServerRestart,
});

const seoRoutes = createSeoRoutes({
  dataRoot,
  state,
  json,
  body,
  log,
  naverState,
  searchAdState,
  searchAdClient,
  shoppingClient,
  newProductPrequeue,
  storeConversionStore,
  storeSalesDiagnostics,
  collectProductForRevision: async style => {
    const clean = String(style || '').replace(/\D/g, '').slice(0, 6);
    const folder = path.join(dataRoot, `${clean}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    await mkdir(folder, { recursive: true });
    const collected = await collect(clean, folder, () => {}, () => false, undefined, {
      saveSmartstoreSource: true,
      noticeCacheRoot: smartstoreCollectionOptions.noticeCacheRoot,
      recognizeMaterial: readRapidOcrMaterial,
      prepareMain: false,
      allowMissingDetail: true,
    });
    const edited = await productEdits.apply({ ...collected });
    await writeFile(path.join(folder, 'product.json'), JSON.stringify(edited, null, 2)).catch(() => {});
    return edited;
  },
  productEdits,
  startNoticeMaterialReview,
  startPhotoColorDraft,
});

const backgroundRoutes = createBackgroundRoutes({
  root,
  dataRoot,
  state,
  json,
  log,
  backgroundWorkflow,
  backgroundRunner,
  backgroundPendingApply,
  assistantQueue,
  backgroundApiKeyState,
});

const smartstoreRoutes = createSmartstoreRoutes({
  root,
  dataRoot,
  state,
  json,
  log,
  job,
  getActiveAbort: () => activeAbort,
  bot,
  smartBot,
  productEdits,
  smartstoreCollectionOptions,
  recoverCollectedSmartstoreMaterial,
  naverState,
  searchAdState,
  searchAdClient,
  shoppingClient,
  storeConversionStore,
  backgroundApiKeyState,
});

function stopAllBackgroundServices() {
  clearInterval(naverConnectionRetry);
  myboxDeploy.stop();
  githubSync.stop?.();
  sharedStateSync.stop?.();
  dataCleanup.stop?.();
  smartstoreRoutes.abortWarmup();
  colorDraftAbort?.abort();
  noticeReviewAbort?.abort();
  stopOpenMausReview();
  void closeSharedHeadlessBrowser().catch(() => {});
  newProductResearch.stop();
  newProductPrequeue.stop();
  benefitResearch.stop();
  void remoteBrowser.close().catch(() => {});
}

// 정적 파일 화이트리스트 (단일 관리)
const STATIC_PUBLIC_FILES = {
  'index.html': 'text/html',
  'keyword-finder.html': 'text/html',
  'keyword-finder.js': 'text/javascript',
  'keyword-finder.css': 'text/css',
  'app.js': 'text/javascript',
  'mybox-deploy.js': 'text/javascript',
  'prequeue-panel.js': 'text/javascript',
  'sales-diagnostics.js': 'text/javascript',
  'smartstore-tag-harvest.js': 'text/javascript',
  'seo-text-extractor.js': 'text/javascript',
  'smartstore-ctr-preview.js': 'text/javascript',
  'smartstore-size-guide.js': 'text/javascript',
  'remote-browser.js': 'text/javascript',
  'assistant-chat.js': 'text/javascript',
  'lotte-seo.js': 'text/javascript',
  'smartstore-progress.js': 'text/javascript',
  'smartstore-template-headline.js': 'text/javascript',
  'website-daily.js': 'text/javascript',
  'detail-preview.js': 'text/javascript',
  'two-choice.js': 'text/javascript',
  'smartstore-photo-review.js': 'text/javascript',
  'smartstore-photo-review.css': 'text/css',
  'lotte-category-picker.js': 'text/javascript',
  'style.css': 'text/css',
  'mobile-remote.css': 'text/css',
  'mollie-editorial.css': 'text/css',
};

const server = http.createServer(async (req, res) => {
  let backgroundMutation = false, backgroundSourceChange = false;
  try {
    const url = new URL(req.url, 'http://localhost');
    const port = server.address().port;

    // 1) 보안·호스트·데스크톱 세션 가드
    if (!isAllowedRequestHost(req.headers.host, port)) { res.writeHead(403); return res.end(); }
    if (req.method === 'POST' && !isAllowedPostOrigin(req.headers.origin, req.headers.host)) return json(res, 403, { error: '잘못된 요청 출처' });
    if (url.pathname === '/' && url.searchParams.has('key')) {
      const headers = { Location: '/' };
      if (url.searchParams.get('key') === token) {
        headers['Set-Cookie'] = `${registerCookieName(port)}=${token}; HttpOnly; SameSite=Strict; Path=/`;
      }
      res.writeHead(302, headers);
      return res.end();
    }
    if (desktopSession && !validRegisterCookie(req.headers.cookie, token, port)) {
      return json(res, 403, { error: '시작 화면의 전용 링크로 접속해 주세요.' });
    }

    // 2) 비차단 미디어·브랜딩·네트워크·운영·SEO·재시작 라우트
    if (['GET', 'HEAD'].includes(req.method) && url.pathname === '/smartstore-brand-video.mp4') {
      return await serveBrandVideo(req, res, dataRoot, url.searchParams.get('variant') === 'women' ? { filename: 'women.mp4', expectedHash: WOMEN_VIDEO_HASH } : undefined);
    }
    if (req.method === 'GET' && url.pathname === '/api/branding') return json(res, 200, await protectedBranding.get());
    if (req.method === 'GET' && url.pathname === '/api/network-info') return json(res, 200, detectNetworkEndpoints(port));
    if (await opsRoutes.handle(req, res, url)) return;
    if (await seoRoutes.handleEarly(req, res, url)) return;

    if (req.method === 'POST' && url.pathname === '/api/server-restart') {
      if (state.busy) return json(res, 409, { error: '작업 중에는 재시작할 수 없습니다. 작업 완료 후 눌러 주세요.' });
      scheduleServerRestart(res);
      return json(res, 200, { ok: true, restarting: true, port });
    }

    // 3) 공용 상태·이미지·스마트스토어 GET 라우트
    if (req.method === 'GET' && url.pathname === '/api/lotte-category-choices') return json(res, 200, lotteCategoryChoices());
    if (backgroundRoutes.handleGet(req, res, url)) return;
    if (req.method === 'GET' && url.pathname === '/api/browser-login-status') {
      return json(res, 200, await browserLoginFor(url.searchParams.get('channel') || 'lotte').status());
    }
    if (req.method === 'GET' && url.pathname === '/api/naver-status') {
      return json(res, 200, {
        configured: !!(naverState.credentials.clientId && naverState.credentials.clientSecret),
        ...naverState.verification,
        researchConfigured: state.product ? researchForProduct(state.product).configured : false,
        lastAttempt: naverState.lastAttempt,
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      const includeSmartstore = url.searchParams.get('channel') !== 'lotte';
      const folder = state.folder, product = state.product;
      const [imageStates, colorChipStatus, selected, listing] = await Promise.all([
        Promise.all(['main', 'extra1', 'extra2'].map(async key => [key, folder ? (await backgroundImageStatus(folder, key)).version || null : null])),
        folder ? readFile(path.join(folder, 'colorchip-status.json'), 'utf8').then(JSON.parse).catch(e => { if (e.code !== 'ENOENT') throw e; return null; }) : null,
        folder ? backgroundSelection(folder) : 'main',
        includeSmartstore && product && !product.photoSelectionPending ? listingPreview(product, { dataRoot }) : null,
      ]);
      const versions = Object.fromEntries(imageStates);
      if (colorChipStatus) versions.main = (versions.main || 'original') + ':' + colorChipStatus.hash;
      return json(res, 200, {
        ...state,
        folder: undefined,
        capabilities: { manualTags: true, photoAnalysisSettings: true, lotteCategoryPicker: 1 },
        tagResearch: includeSmartstore && state.product ? selectedProductTagResearch(state.product, { dataRoot }) : null,
        smartstoreListing: listing ? {
          previewOnly: !!listing.previewOnly,
          photoReview: listing.photoReview,
          detailRevision: listing.detailRevision,
          mainColor: listing.main.color || '품번 폴더 사진',
          extraColors: listing.extras.map(p => p.color || '제공한 상품사진'),
          extraRoles: listing.extras.map(p => p.role),
          sourceNames: [listing.main, ...listing.extras].map(p => p.sourceName),
        } : null,
        mainImageVersion: versions.main,
        imageVersions: versions,
        colorChipStatus,
        backgroundSelection: selected,
        backgroundWork: backgroundWorkflow.status(),
        backgroundConfigured: !!backgroundApiKeyState.value,
        release: await releases.get(),
        githubSync: githubSync.state,
        benefitResearch: benefitResearchView(benefitResearch.state),
      });
    }

    if (await smartstoreRoutes.handleGet(req, res, url)) return;

    if (req.method === 'GET' && url.pathname === '/api/lotte-detail-preview') {
      const { product, folder } = state;
      if (!product || !folder || url.searchParams.get('style') !== product.style) {
        return json(res, 409, { error: '상품이 변경되었습니다. 상세 미리보기를 다시 열어 주세요.' });
      }
      const embedded = await embeddedOfficialSections(product, folder);
      if (state.product !== product || state.folder !== folder) return json(res, 409, { error: '상품이 변경되었습니다.' });
      return json(res, 200, { keys: officialDetailKeys(product.images, embedded) });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/image/')) {
      if (url.pathname === '/image/info' && url.searchParams.has('revision') && url.searchParams.get('revision') !== String(state.revision)) {
        return json(res, 409, { error: '원본 이미지가 바뀌었어요.' });
      }
      if (/^\/image\/wash-icon-[1-9]\d*$/.test(url.pathname) && state.folder) {
        const key = url.pathname.slice(7);
        if (!state.product?.noticeAnalysis?.washingIcons?.some(i => i.key === key)) return json(res, 404, {});
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
        return res.end(await readFile(path.join(state.folder, key + '.png')));
      }
      if (/^\/image\/(main|extra1|extra2)-original$/.test(url.pathname) && state.folder) {
        const key = url.pathname.slice(7).replace('-original', '');
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
        return res.end(await readFile(path.join(state.folder, key + '.jpg')));
      }
      if (url.pathname === '/image/main' && state.folder) {
        const file = await prepareMainImage(state.folder);
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
        return res.end(await readFile(file));
      }
      if (/^\/image\/extra[12]$/.test(url.pathname) && state.folder) {
        const composite = await backgroundImageStatus(state.folder, url.pathname.slice(7));
        if (composite.ready) {
          res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' });
          return res.end(await readFile(composite.file));
        }
      }
      const name = url.pathname.slice(7);
      if ((!['info', 'main', 'extra1', 'extra2', 'detail', 'size', 'check', 'ready', 'completed', 'stopped'].includes(name) && !/^color[1-9]\d*_[12]$/.test(name)) || !state.folder) {
        return json(res, 404, {});
      }
      const png = ['ready', 'completed', 'stopped'].includes(name);
      const bytes = await readFile(path.join(state.folder, name + (png ? '.png' : '.jpg')));
      res.writeHead(200, { 'Content-Type': png ? 'image/png' : 'image/jpeg', 'Cache-Control': 'no-store' });
      return res.end(bytes);
    }

    // 4) 배경 합성 보호·채널 검증 대상 POST 라우트
    if (req.method === 'POST') {
      const backgroundAction = backgroundActionKind(url.pathname);
      if (backgroundAction !== 'workflow') {
        backgroundMutation = true;
        backgroundMutations++;
        backgroundSourceChange = backgroundAction === 'source-change';
        if (backgroundSourceChange) {
          backgroundWorkflow.invalidate('품번 또는 사진을 변경하는 작업이 시작되어 이전 합성을 취소했습니다.');
        }
      }
      const b = await body(req, url.pathname === '/api/smartstore-inline-photo' ? 12 * 1024 * 1024 : 1600000);

      if (await backgroundRoutes.handleWorkflowPost(req, res, url, b)) return;

      requireChannel(url.pathname.slice(5), b.channel);

      if (url.pathname === '/api/notice-region-text') {
        const { folder, revision } = state;
        if (!folder || b.revision !== revision) return json(res, 409, { error: '원본 이미지가 바뀌었어요. 다시 드래그해 주세요.' });
        const controller = new AbortController();
        const cancel = () => controller.abort();
        res.once('close', cancel);
        try {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
          const text = await readNoticeRegion(path.join(folder, 'info.jpg'), b.region, signal);
          if (res.destroyed) return;
          if (state.folder !== folder || state.revision !== revision) return json(res, 409, { error: '원본 이미지가 바뀌었어요. 다시 드래그해 주세요.' });
          return json(res, 200, { text });
        } catch (error) {
          if (!res.destroyed) {
            return json(res, 400, { error: error.name === 'TimeoutError' ? '글자를 읽는 데 시간이 걸리고 있어요. 범위를 줄여 다시 드래그해 주세요.' : '글자를 읽지 못했어요. 다시 드래그해 주세요.' });
          }
        } finally {
          res.off('close', cancel);
        }
        return;
      }
      if (url.pathname === '/api/price-changer/open') return json(res, 200, await priceChanger.open());
      if (url.pathname === '/api/shorts-studio/open') return json(res, 200, await shortsStudio.open());

      if (await smartstoreRoutes.handlePost(req, res, url, b)) return;
      if (await seoRoutes.handleChannelPost(req, res, url, b)) return;
      if (backgroundRoutes.handleChannelPost(req, res, url, b)) return;

      if (url.pathname === '/api/browser-login-settings') {
        if (state.busy) throw Error('현재 작업이 끝난 뒤 자동 로그인 설정을 변경해 주세요.');
        return json(res, 200, await browserLoginFor(b.channel).update(b));
      }
      if (url.pathname === '/api/exclude-extra-image') {
        const edit = extraImageEdits.then(async () => {
          if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 사진을 제외해 주세요.');
          if (!state.product || !state.folder || b.style !== state.product.style) throw Error('현재 상품을 다시 확인해 주세요.');
          await excludeExtraImage(state.folder, state.product, b.key);
          return { ...state.product.images };
        });
        extraImageEdits = edit.catch(() => {});
        return json(res, 200, { ok: true, images: await edit });
      }
      if (url.pathname === '/api/learn-washing-icon') {
        if (state.busy) return json(res, 409, { error: '진행 중인 작업이 끝난 뒤 아이콘을 확인해 주세요.' });
        const icons = state.product?.noticeAnalysis?.washingIcons;
        const icon = icons?.find(i => i.key === b.key);
        if (!icon || !state.folder) throw Error('현재 상품의 아이콘을 확인해 주세요.');
        const saved = await saveIconMeaning(await readFile(path.join(state.folder, icon.key + '.png')), b.meaning);
        Object.assign(icon, saved, { known: true });
        const matched = iconWashingResult(icons);
        state.product.fieldStatus ||= {};
        if (matched.complete) {
          state.product.washing = matched.value;
          state.product.noticeAnalysis.washing = matched.value;
        }
        state.product.fieldStatus.washing = matched.complete
          ? '확인된 아이콘 저장자료 일치 · 설명 OCR 병행'
          : '설명 OCR 유지 · 미학습 아이콘 ' + icons.filter(i => !i.known).length + '개 확인 필요';
        await writeFile(path.join(state.folder, 'product.json'), JSON.stringify(state.product, null, 2));
        return json(res, 200, { ok: true, icons, washing: state.product.washing, status: state.product.fieldStatus.washing });
      }
      if (url.pathname === '/api/save-detail-images') {
        if (state.busy) return json(res, 409, { error: '작업이 끝난 뒤 상세이미지를 저장해 주세요.' });
        if (!state.product || !state.folder) return json(res, 400, { error: '먼저 상품 정보를 수집해 주세요.' });
        const current = state.product;
        if (b.channel === 'smartstore') {
          if (b.product?.style !== current.style) throw Error('현재 상품을 다시 확인해 주세요.');
          const { edits, detailTemplate } = extractSmartstoreEdits(b.product, current.detailTemplate, { sliceStrings: true });
          const p = { ...current, ...edits, detailTemplate };
          const saveFolder = await imageDownloadFolder({ manual: true });
          const savedPath = path.join(saveFolder, p.style + '_템플릿' + p.detailTemplate + '_스마트스토어상세_' + Date.now() + '.png');
          newProductResearch.pause();
          newProductPrequeue.pause();
          const controller = new AbortController();
          activeAbort = controller;
          state.busy = true;
          state.phase = 'smartstore-detail';
          state.error = null;
          try {
            const dimensions = await saveSmartstoreDetail(p, state.folder, savedPath, { signal: controller.signal });
            const manualPkg = await smartstoreRoutes.exportManualPackageForSavedDetail(
              p,
              state.folder,
              savedPath,
              dimensions,
              saveFolder,
              controller.signal
            );
            if (b.openFolder !== false && process.platform === 'win32') {
              const child = spawn('explorer.exe', [manualPkg.packageDir], { detached: true, stdio: 'ignore', windowsHide: true });
              child.on('error', () => {});
              child.unref();
            }
            state.phase = 'done';
            log(`스마트스토어 수동 업로드 패키지 저장 완료 · 품번 ${p.style} (분할 PNG ${manualPkg.partNames.length}장 + SEO 텍스트 파일) · ${manualPkg.packageDir}`);
            return json(res, 200, {
              ok: true,
              path: savedPath,
              ...dimensions,
              packageDir: manualPkg.packageDir,
              partNames: manualPkg.partNames,
              textFile: manualPkg.textFile,
              seoTexts: manualPkg.seoTexts,
            });
          } catch (e) {
            state.phase = controller.signal.aborted ? 'stopped' : 'error';
            state.error = controller.signal.aborted ? null : e.message;
            throw e;
          } finally {
            state.busy = false;
            activeAbort = null;
          }
        }
        const saveFolder = await imageDownloadFolder({ manual: true });
        const filename = String(current.style).replace(/[^a-zA-Z0-9_-]/g, '') + '_상세전체_' + Date.now() + '.png';
        const savedPath = path.join(saveFolder, filename);
        const dimensions = await saveLongDetailImage(current, state.folder, savedPath);
        return json(res, 200, { ok: true, path: savedPath, ...dimensions });
      }
      if (url.pathname === '/api/branding') {
        if (b.logo !== undefined && b.logo !== null) {
          if (typeof b.logo !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(b.logo) || b.logo.length > 1400000) {
            throw Error('로고는 1MB 이하 PNG/JPG/WebP를 선택해 주세요.');
          }
          const bytes = Buffer.from(b.logo.split(',')[1], 'base64');
          const meta = await sharp(bytes, { limitInputPixels: 16000000 }).metadata();
          if (!['png', 'jpeg', 'webp'].includes(meta.format)) throw Error('지원하지 않는 이미지입니다.');
          b.logo = 'data:image/png;base64,' + (await sharp(bytes).resize({ width: 600, height: 300, fit: 'inside', withoutEnlargement: true }).png().toBuffer()).toString('base64');
        }
        return json(res, 200, await protectedBranding.update(b));
      }
      if (url.pathname === '/api/save-main-image') {
        if (state.busy) return json(res, 409, { error: '작업이 끝난 뒤 대표이미지를 저장해 주세요.' });
        if (!state.product || !state.folder) return json(res, 400, { error: '먼저 상품 정보를 수집해 주세요.' });
        const saveFolder = await imageDownloadFolder({ manual: true });
        const key = b.image || 'main';
        if (b.channel === 'smartstore') {
          const files = await prepareListingImages(state.product, state.folder, { dataRoot });
          const file = key === 'main' ? files.main : /^extra-\d+$/.test(key) ? files.extras[Number(key.slice(6))] : null;
          if (!file) throw Error('저장할 스마트스토어 사진을 확인해 주세요.');
          const savedPath = path.join(saveFolder, state.product.style + '_스마트스토어_' + key + '_' + Date.now() + path.extname(file).toLowerCase());
          await writeFile(savedPath, await readFile(file));
          return json(res, 200, { ok: true, path: savedPath });
        }
        if (!['main', 'extra1', 'extra2'].includes(key) || !state.product.images[key]) return json(res, 400, { error: '저장할 이미지를 확인해 주세요.' });
        const filename = String(state.product.style).replace(/[^a-zA-Z0-9_-]/g, '') + '_' + key + '_1500x1500_' + Date.now() + '.jpg';
        const savedPath = path.join(saveFolder, filename);
        await writeFile(savedPath, await readFile(await prepareMainImage(state.folder, key)));
        return json(res, 200, { ok: true, path: savedPath });
      }
      if (url.pathname === '/api/shutdown') {
        if (state.busy) return json(res, 409, { error: '작업 중에는 종료할 수 없습니다. 중단 후 작업이 멈추면 다시 눌러 주세요.' });
        if (state.folder && state.product) {
          await writeFile(path.join(state.folder, 'shutdown-draft.json'), JSON.stringify({ product: state.product, form: b.form || null, savedAt: new Date().toISOString() }, null, 2));
        }
        stopAllBackgroundServices();
        res.once('finish', () => {
          server.close(() => process.exit(0));
          setTimeout(() => process.exit(0), 1500).unref();
        });
        return json(res, 200, { ok: true });
      }
      if (url.pathname === '/api/open') {
        if (state.busy) throw Error('작업 중에는 브라우저를 다시 열 수 없습니다.');
        const previousPhase = state.phase;
        state.busy = true;
        state.phase = 'lotte-open';
        try {
          const { status } = await bot.openRegistration();
          if (status === 'expired') return json(res, 409, { error: LOTTE_SESSION_EXPIRED });
          const registrationReady = status === 'registration-ready';
          const message = registrationReady
            ? '롯데ON 상품등록 화면을 열었습니다.'
            : ['unconfigured', 'unavailable'].includes(status)
              ? '롯데 자동 로그인 설정을 확인하거나 전용 크롬에서 로그인해 주세요.'
              : '전용 크롬에서 로그인이나 추가 인증을 완료한 뒤 상품등록 화면 열기를 다시 눌러 주세요.';
          state.error = null;
          return json(res, 200, { ok: true, registrationReady, message });
        } finally {
          state.busy = false;
          state.phase = previousPhase;
          await bot.releaseConnection?.().catch(() => {});
        }
      }
      if (url.pathname === '/api/collect') {
        if (state.busy) return json(res, 409, { error: '진행 중인 작업이 있습니다.' });
        if (b.allowMissingDetail === true && state.detailFallbackRequest?.input !== b.style) {
          return json(res, 400, { error: '먼저 일반 수집으로 해당 상품의 상세 원본 누락을 확인해 주세요.' });
        }
        const input = parseProductInput(b.style);
        const style = input.style || 'url';
        bot.stopped = false;
        state.collectionInput = b.style;
        state.detailFallbackRequest = null;
        state.photoImport = null;
        if (b.edits) await productEdits.save(b.edits, state.product?.style);
        job('collect', async () => {
          const folder = path.join(dataRoot, style + '-' + new Date().toISOString().replace(/[:.]/g, '-'));
          const options = b.channel === 'smartstore' ? smartstoreCollectionOptions : {};
          const canUseArchive = b.forceRefresh !== true && b.allowMissingDetail !== true && /^\d{6}$/.test(style);
          const archived = canUseArchive ? await newProductPrequeue.loadFromArchive(style, folder).catch(() => null) : null;
          let localSnapshot = null;
          if (!archived?.payload?.product && canUseArchive) {
            // 최근 12시간 이내 로컬 data/<style>-* 정상 스냅샷이 있으면 즉시 복사 재사용 (0.15초)
            try {
              const entries = await readdir(dataRoot, { withFileTypes: true });
              const dirs = entries
                .filter(e => e.isDirectory() && e.name.startsWith(style + '-'))
                .map(e => e.name)
                .sort((a, b) => b.localeCompare(a));
              const maxAgeMs = 12 * 3600 * 1000;
              for (const dirName of dirs) {
                const srcDir = path.join(dataRoot, dirName);
                const pjPath = path.join(srcDir, 'product.json');
                const pjStat = await stat(pjPath).catch(() => null);
                if (!pjStat || Date.now() - pjStat.mtimeMs > maxAgeMs) continue;
                const mainOk = await stat(path.join(srcDir, 'main.jpg')).catch(() => null);
                const infoOk = await stat(path.join(srcDir, 'info.jpg')).catch(() => null);
                if (!mainOk || !infoOk) continue;
                if (b.channel === 'smartstore') {
                  const htmlOk = await stat(path.join(srcDir, 'smartstore-official.html')).catch(() => null);
                  if (!htmlOk) continue;
                }
                const loaded = JSON.parse(await readFile(pjPath, 'utf8'));
                if (!loaded || String(loaded.style) !== style) continue;
                // 이전 채널·편집 상태 오염을 막기 위해 파생 필드를 정리하고 공식 원본명으로 복원
                delete loaded.prequeuedArchive;
                delete loaded.photoSelectionPending;
                delete loaded.userEditedFields;
                delete loaded.smartstoreDetail;
                if (loaded.rawName) loaded.name = koreanTitle(loaded.rawName, loaded.gender, loaded.style);
                loaded.prequeuedArchive = { preparedAt: new Date(pjStat.mtimeMs).toISOString(), storage: 'local-cache', stale: false };
                await mkdir(folder, { recursive: true });
                const files = await readdir(srcDir, { withFileTypes: true });
                await Promise.all(files.filter(f => f.isFile()).map(f => copyFile(path.join(srcDir, f.name), path.join(folder, f.name))));
                localSnapshot = { product: loaded, savedAt: pjStat.mtimeMs };
                break;
              }
            } catch {}
          }
          let product;
          let latestLotteSeo = null;

          if (archived?.payload?.product || localSnapshot?.product) {
            product = archived?.payload?.product || localSnapshot.product;
            assertAdultProduct(product);
            const savedAtMs = archived?.archive?.preparedAt ? Date.parse(archived.archive.preparedAt) : localSnapshot.savedAt;
            const safeSavedAt = Number.isFinite(savedAtMs) ? savedAtMs : Date.now();
            const savedLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(safeSavedAt));
            const storageLabel = archived
              ? (archived.archive.storage === 'google-drive' ? 'Google Drive 신상품 보관함' : '신상품 보관함')
              : '최근 로컬 수집본(12시간 이내)';
            log('공식몰 품번 검색');
            log(`${storageLabel}에서 즉시 불러옴 · ${product.style} (${savedLabel} 저장${archived?.archive?.stale ? ' · 48시간 경과, 가격·품절 변동 확인 권장' : ''})`);
            if (b.channel !== 'smartstore') {
              const savedSeo = archived?.payload?.lotteSeo;
              if (savedSeo?.title) {
                product.name = savedSeo.title;
                product.keywords = savedSeo.keywords || product.keywords;
                setLotteSeoInsights(state, product.style, savedSeo);
                log(`롯데ON SEO 보관본 적용 · 상품명 ${savedSeo.title.length}자 · 키워드 ${(product.keywords || '').length}자/${Buffer.byteLength(product.keywords || '', 'utf8')}B (${savedSeo.audit?.score ?? '-'}점)`);
              } else {
                const storeConversionMap = await storeConversionStore.getEntriesMap();
                const seo = await optimizeLotteSeo(product, {
                  currentTitle: product.name,
                  naverCredentials: naverState.credentials,
                  searchAdCredentials: searchAdState.credentials,
                  searchAdClient,
                  shoppingClient,
                  storeConversionMap,
                });
                latestLotteSeo = seo;
                product.name = seo.title;
                product.keywords = seo.keywords;
                setLotteSeoInsights(state, product.style, seo);
              }
            } else {
              setLotteSeoInsights(state, product.style, null);
              product.keywords = buildKeywords(product);
            }
          } else {
            product = await collect(b.style, folder, log, () => bot.stopped, activeAbort.signal, { ...options, allowMissingDetail: b.allowMissingDetail === true });
            if (b.channel !== 'smartstore') {
              const storeConversionMap = await storeConversionStore.getEntriesMap();
              const seo = await optimizeLotteSeo(product, {
                currentTitle: product.name,
                naverCredentials: naverState.credentials,
                searchAdCredentials: searchAdState.credentials,
                searchAdClient,
                shoppingClient,
                storeConversionMap,
              });
              latestLotteSeo = seo;
              product.name = seo.title;
              product.keywords = seo.keywords;
              setLotteSeoInsights(state, product.style, seo);
              const adTag = seo.usedSearchAdApi ? ' · 검색광고 월간검색량 연동' : '';
              const storeTag = seo.storeMatchedCount ? ` · 매장판매학습 ${seo.storeMatchedCount}건` : '';
              const roles = seo.portfolio?.pickedRoles;
              const roleTag = roles && (roles.rising || roles.niche) ? ` [메인${roles.main}·상승${roles.rising}·선점${roles.niche}]` : '';
              const shopTag = seo.usedShoppingApi
                ? ` · 쇼핑인사이트 검증(통과 ${seo.shoppingVerifiedCount}·차단 ${seo.shoppingExcludedCount}·누적 ${seo.shoppingCachedTotal})${roleTag}`
                : (seo.shoppingVerifiedCount > 0 ? ` · 누적 쇼핑인사이트 검증(${seo.shoppingVerifiedCount})${roleTag}` : roleTag);
              log(`롯데ON SEO 자동 적용 · 상품명 ${seo.title.length}자 · 키워드 ${seo.keywords.length}자/${Buffer.byteLength(seo.keywords || '', 'utf8')}B (${seo.audit.score}점${adTag}${storeTag}${shopTag})`);
            } else {
              setLotteSeoInsights(state, product.style, null);
              product.keywords = buildKeywords(product);
            }
            if (b.forceRefresh === true && /^\d{6}$/.test(product.style || '')) {
              void newProductPrequeue.refreshArchiveFromCollect({ style: product.style, sourceFolder: folder, product, lotteSeo: latestLotteSeo }).catch(() => {});
            }
          }
          product = await productEdits.apply(product);
          state.product = product;
          state.folder = folder;
          state.photoPreparation = null;
          state.revision++;
          startNoticeMaterialReview(product, folder);
          if (b.channel === 'smartstore') {
            product.photoSelectionPending = true;
            delete product.smartstoreDetail;
            state.photoPreparation = {
              style: product.style,
              status: 'selecting',
              message: '색상을 자동 추정한 뒤 직접 수정할 수 있습니다. 템플릿·추가이미지는 선택 반영 후에 만듭니다.',
            };
            await writeFile(path.join(folder, 'product.json'), JSON.stringify(product, null, 2));
            log(state.photoPreparation.message);
            startPhotoColorDraft(product, folder);
          }
          log('수집 완료. 고시 이미지와 입력값을 검토해 주세요.' + (Object.keys(product.userEditedFields || {}).length ? ' · 직접 수정한 항목 유지' : ''));
        });
        return json(res, 202, { ok: true });
      }
      // NOTE: test/lotte-category-choice.test.mjs reads this route block directly.
      if(url.pathname==='/api/lotte-category-suggest'||url.pathname==='/api/lotte-category-selection'){
        if(!state.product||b.style!==state.product.style)throw Error('현재 수집한 상품의 분류만 확인할 수 있습니다.');
        if(b.sourceUrl!==undefined&&b.sourceUrl!==state.product.sourceUrl)throw Error('공식 상품 주소가 변경됐습니다. 현재 상품에서 분류를 다시 열어 주세요.');
        const category={...state.product.category};for(const key of ['commonMajor','commonMiddle','commonSmall','channelMajor','channelMiddle','channelSmall','channelDetail'])if(typeof b.category?.[key]==='string')category[key]=b.category[key].slice(0,200);
        if(b.category&&Object.hasOwn(b.category,'channelCodes'))category.channelCodes=b.category.channelCodes&&typeof b.category.channelCodes==='object'?Object.fromEntries(['major','middle','small','detail'].map(key=>[key,String(b.category.channelCodes[key]||'').slice(0,40)])):undefined;
        if(b.category&&Object.hasOwn(b.category,'manualSelection'))category.manualSelection=b.category.manualSelection;
        const current={...state.product,category,...(typeof b.gender==='string'?{gender:b.gender.slice(0,20)}:{}),...(typeof b.name==='string'?{name:b.name.slice(0,300)}:{})};
        if(b.manualChoice){if(b.sourceUrl!==state.product.sourceUrl)throw Error('현재 상품의 공식 주소를 확인해 주세요.');current.category=createManualLotteCategory(current,b.manualChoice);}
        const result=b.manualChoice||b.validateOnly===true?{category:current.category,filled:[],missing:[],message:'현재 입력한 분류를 확인했습니다.'}:suggestMissingLotteCategory(current);
        const bridge=bridgeLotteCategory({...current,category:result.category});
        result.category=bridge.category;
        const validation=validateLotteCategory({...current,category:result.category});
        const saveSelection=url.pathname==='/api/lotte-category-selection';
        if(saveSelection){
          if(!b.manualChoice||!bridge.complete||!bridge.manual)throw Error('선택한 전체 분류를 다시 확인해 주세요.');
          state.product=await saveManualLotteCategory({getState:()=>({...state}),editStore:productEdits,product:current,category:result.category});state.revision++;
        }
        return json(res,200,{...result,validation,bridge,manualSupported:true,selectionSaved:saveSelection});
      }
      if(url.pathname==='/api/lotte-current-brushed-category'){
        if (state.busy || !state.product || b.style !== state.product.style) throw Error('현재 상품과 작업 상태를 확인해 주세요.');
        const current = state.product;
        job('register', async () => {
          const result = await bot.applyCurrentBrushedCategory(current);
          state.product = { ...current, category: result.category };
          await productEdits.save({ style: current.style, fields: { channelMiddle: result.category.channelMiddle, channelSmall: result.category.channelSmall } }, current.style);
          state.revision++;
        });
        return json(res, 202, { ok: true });
      }
      if (url.pathname === '/api/run') {
        if (state.busy) return json(res, 409, { error: '진행 중인 작업이 있습니다.' });
        if (!state.product || b.product?.style !== state.product.style) throw Error('먼저 해당 품번 정보를 수집해 주세요.');
        const p = {
          ...b.product,
          images: state.product.images,
          colorImages: state.product.colorImages,
          originalDetailUrl: state.product.originalDetailUrl,
          sourceCategory: state.product.sourceCategory,
          sourceUrl: state.product.sourceUrl,
          missingOriginalDetailUrl: state.product.missingOriginalDetailUrl,
          detailFallbackApproved: state.product.detailFallbackApproved,
        };
        p.category = requireLotteCategoryBridge({ ...p, category: { ...state.product.category, ...p.category } });
        validateProduct(p, { preserveCategory: true });
        await writeFile(path.join(state.folder, 'reviewed.json'), JSON.stringify(p, null, 2));
        state.product = p;
        job('register', () => bot.run(p, state.folder, b.finalize === true));
        return json(res, 202, { ok: true });
      }
      if (url.pathname === '/api/continue') { state.paused = null; bot.resume(); return json(res, 200, { ok: true }); }
      if (url.pathname === '/api/stop') {
        if (state.busy) {
          const phase = state.phase;
          state.phase = 'stopping';
          state.paused = null;
          activeAbort?.abort();
          if (phase === 'register' || phase === 'lotte-open') await bot.stop();
          if (['smartstore', 'smartstore-auto', 'smartstore-detail-only', 'smartstore-extra-only'].includes(phase)) await smartBot.stop();
        }
        return json(res, 200, { ok: true });
      }
    }

    // 5) 정적 자산·HTML 서빙
    if (req.method === 'GET' && url.pathname === '/detail-preview.html') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; img-src https://www.giordano.co.kr; style-src 'unsafe-inline'; frame-ancestors 'none'",
      });
      return res.end(await readFile(path.join(root, 'public', 'detail-preview.html')));
    }
    if (req.method === 'GET' && url.pathname === '/giordano-official-logo.png') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      return res.end(await readFile(path.join(root, 'public', 'giordano-official-logo.png')));
    }
    if (req.method === 'GET' && url.pathname === '/smartstore-title.mjs') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(await readFile(path.join(root, 'smartstore-title.mjs')));
    }
    if (req.method === 'GET' && /^\/fonts\/(?:Poppins-(?:300|400|500|700)|Pretendard-(?:SemiBold|Bold|ExtraBold))\.woff2$/.test(url.pathname)) {
      const font = await readFile(path.join(root, 'public', 'fonts', path.basename(url.pathname)));
      res.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=86400' });
      return res.end(font);
    }
    if (req.method === 'GET') {
      const staticName = url.pathname === '/'
        ? 'index.html'
        : (url.pathname === '/keyword-finder' ? 'keyword-finder.html' : url.pathname.slice(1));
      if (Object.hasOwn(STATIC_PUBLIC_FILES, staticName)) {
        res.writeHead(200, {
          'Content-Type': STATIC_PUBLIC_FILES[staticName] + '; charset=utf-8',
          'Cache-Control': 'no-store',
          'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'",
        });
        return res.end(await readFile(path.join(root, 'public', staticName)));
      }
    }

    json(res, 404, { error: '없는 경로' });
  } catch (e) {
    if (res.headersSent) { res.destroy(); return; }
    json(res, 400, { error: e.message });
  } finally {
    if (backgroundMutation) {
      backgroundMutations--;
      if (backgroundSourceChange) backgroundWorkflow.invalidate();
    }
  }
});

function prepareStartupTools() {
  if (process.platform !== 'win32' || process.env.REGISTER_NO_TOOL_DOWNLOADS === '1') return;
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(?:REGISTER_|NAVER_|LOTTE_|SMARTSTORE_|OMB_|OPENMAUSBOT_|NPM_CONFIG_|NODE_AUTH_TOKEN$|NPM_TOKEN$|OPENAI_API_KEY$|NODE_OPTIONS$)/i.test(name))
  );
  const messages = {
    'OpenMausBot:installed': 'OpenMausBot 설치 완료',
    'RapidOCR:installed': '스마트스토어 소재용 RapidOCR 한글 모델 설치 완료',
    'RapidOCR:python': 'RapidOCR에는 Python 3.11 이상이 필요합니다. 기존 소재 OCR을 사용합니다.',
    'FFmpeg:installed': 'FFmpeg 설치 완료',
    'HyperFrames:installed': 'HyperFrames 플러그인 설치 완료 · Antigravity에서 새 채팅을 열어 사용하세요.',
    'OpenMausBot:node': 'OpenMausBot 설치에는 Node.js 24 이상이 필요합니다.',
    'HyperFrames:codex': 'HyperFrames 환경 확인이 필요합니다.',
    'HyperFrames:login': '로그인 후 등록기를 다시 열면 HyperFrames 설치를 재시도합니다.',
  };
  const report = message => (state.busy ? console.log(message) : log(message));
  execFile(powershell, [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'tools-setup.ps1'),
    '-NodeExe', process.execPath, '-OpenMausCli', openMausCli(dataRoot), '-OpenMausInstallRoot', openMausInstallRoot, '-RapidOcrInstallRoot', rapidOcrInstallRoot,
  ], { cwd: root, env, windowsHide: true, timeout: 8 * 60 * 1000 }, (error, stdout) => {
    for (const line of stdout.split(/\r?\n/)) {
      if (line.startsWith('Path:')) {
        const entry = line.slice(5);
        const inherited = process.env.Path || '';
        if (path.isAbsolute(entry) && !entry.includes(';') && !inherited.split(';').some(dir => dir.toLowerCase() === entry.toLowerCase())) {
          process.env.Path = [inherited, entry].filter(Boolean).join(';');
        }
        continue;
      }
      if (Object.hasOwn(messages, line)) report(messages[line]);
      else if (/^(OpenMausBot|RapidOCR|FFmpeg|HyperFrames):failed$/.test(line)) {
        report(line.split(':')[0] + ' 설치를 마치지 못했습니다. 다음 실행 때 다시 확인합니다.');
      }
    }
    if (error) report('도구 설치 확인을 마치지 못했습니다. 다음 실행 때 다시 확인합니다.');
  });
}

const listenPort = desktopSession?.port ?? Number(process.env.REGISTER_PORT || 58080);
const listenHost = desktopSession ? '127.0.0.1' : (process.env.REGISTER_HOST || '0.0.0.0');
let listenRetries = 0;
server.on('error', err => {
  if (err.code === 'EADDRINUSE' && !desktopSession && listenPort !== 0) {
    if (listenRetries < 15) {
      listenRetries += 1;
      setTimeout(() => server.listen(listenPort, listenHost), 200).unref();
      return;
    }
    console.warn(`포트 ${listenPort}가 이미 사용 중입니다. 임시 포트로 다시 시도합니다...`);
    server.listen(0, listenHost);
    return;
  }
  console.error('서버 시작 실패:', err);
  process.exit(1);
});
server.listen(listenPort, listenHost, async () => {
  if (state.product?.photoSelectionPending && state.folder) startPhotoColorDraft(state.product, state.folder);
  const actualPort = server.address().port;
  const netInfo = detectNetworkEndpoints(actualPort);
  const url = desktopSession ? `http://127.0.0.1:${actualPort}/?key=${token}` : `http://127.0.0.1:${actualPort}/`;
  await writeFile(path.join(dataRoot, 'active-register-session.json'), JSON.stringify({
    port: actualPort,
    token,
    pid: process.pid,
    mobileUrl: netInfo.primaryMobileUrl,
    endpoints: netInfo.endpoints,
    startedAt: new Date().toISOString(),
  })).catch(() => {});
  const mobileLines = netInfo.endpoints.map(ep => `  - ${ep.label}: ${ep.url}`).join('\n');
  console.log('\n지오다노 등록 도우미 (PC): ' + url + (mobileLines ? '\n모바일 접속 주소:\n' + mobileLines : '') + '\n이 창을 닫으면 프로그램이 종료됩니다.');
  if (!desktopSession && !process.env.NO_AUTO_OPEN) {
    const child = spawn('cmd.exe', ['/c', 'start', '', url], { windowsHide: true, stdio: 'ignore' });
    child.on('error', () => {});
  }
  prepareStartupTools();
});
