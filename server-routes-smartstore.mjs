// 스마트스토어 전용 GET/POST 라우터 및 업로드 파이프라인
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir, mkdtemp, unlink, rmdir, rm } from 'node:fs/promises';
import { pointPicker, savePointSelection } from './smartstore-point-picker.mjs';
import { photoReview, savePhotoReview, photoReviewThumbnail, savePhotoReviewDraft } from './smartstore-photo-review.mjs';
import { listTwoChoicePackages, readTwoChoicePackage, saveTwoChoicePackage, twoChoiceUploadParts } from './smartstore-two-choice-store.mjs';
import { prepareCareLabelImages } from './smartstore-care-label.mjs';
import { applyImportedPhotos, assertImportedPhotoCoverage } from './smartstore-photo-import.mjs';
import { prepareSmartstoreDetail, localSmartstorePreview, saveSmartstoreDetail, renderPreparedSmartstoreDetail } from './smartstore-detail-files.mjs';
import { findPhotos } from './smartstore-photo-files.mjs';
import {
  createSmartstoreBatchDetailQueue,
  findReusableLocalFolder,
  cleanupTempRenderOutput,
  suggestStyleCandidatesFromEdit,
} from './smartstore-batch-detail.mjs';
import { loadSmartstoreLinkedComparison, prependSmartstoreLinkedComparison, linkedComparisonPreview } from './smartstore-linked-comparison.mjs';
import { TEMPLATE_ASSET_NAMES } from './smartstore-detail.mjs';
import { resolveDetailTemplate } from './smartstore-template-choice.mjs';
import { serveBrandVideo } from './smartstore-brand-video.mjs';
import { runSmartstoreAuto } from './smartstore-auto.mjs';
import { smartstoreAssetStamp, smartstoreSourceStamp } from './smartstore-upload-recovery.mjs';
import { advanceSmartstoreProgress } from './smartstore-job-progress.mjs';
import { runSmartstoreDetailOnly } from './smartstore-detail-only.mjs';
import { prepareSmartstoreAuto } from './smartstore-auto-prepare.mjs';
import { readSmartstorePhoto } from './smartstore-photo-response.mjs';
import { prepareSmartstoreWithColorRecovery, importSmartstoreColorPhotos } from './smartstore-color-recovery.mjs';
import { saveSmartstoreAIKey } from './smartstore-ai-settings.mjs';
import { smartstoreUploadParts } from './smartstore-detail-upload.mjs';
import {
  buildSmartstoreSeoTopText,
  buildSmartstoreSeoMiddleText,
  buildSmartstoreSeoBottomText,
  buildComplementaryDetailTitle,
  buildSmartstoreSeoBottomTextFromKeywords,
  applyKeywordsToSeoTopText,
  sanitizeCustomSeoTopText,
  sanitizeCustomSeoBottomText,
  resolveSmartstoreSeoText,
  injectSmartstorePreviewSeoBlocks,
  pickDistinctTopKeywords,
  loadCachedProductForSeoText,
} from './smartstore-seo-text.mjs';
import { parsePrequeueStyles } from './prequeue-batch.mjs';
import { listingPreview, originalListingMain, prepareListingImages } from './smartstore-listing-images.mjs';
import { smartstorePreparationStatus } from './smartstore-preparation-status.mjs';
import { reusableSmartstoreCollection } from './smartstore-resume-collection.mjs';
import { smartstorePlan } from './smartstore-form.mjs';
import { hasDuplicateTitleMeaning } from './naver-smart-title.mjs';
import { smartstoreTitle, applySelectedSmartstoreTitle, assertSmartstoreInputTitle } from './smartstore-title.mjs';
import { validateTemplateHeadline, templateHeadlineEdits } from './smartstore-template-headline.mjs';
import { searchProductTags, saveSelectedProductTags, selectedProductTagResearch, removeProductTag } from './smartstore-tag-selection.mjs';
import { getLearnedTagSummary, SEASONAL_TAG_SEEDS } from './smartstore-tag-harvester.mjs';
import { loadTagResearch } from './apparel-tag-research.mjs';
import { optimizeSmartstoreTitleSeo, optimizeSmartstoreTagsSeo } from './smartstore-seo.mjs';
import { collect, parseProductInput, buildKeywords } from './product.mjs';
import { prepareMainImage } from './main-image.mjs';
import { desktopDirectory } from './desktop-downloads.mjs';

export function extractSmartstoreEdits(source, currentTemplate, { sliceStrings = false } = {}) {
  const edits = {};
  const detailTemplate = resolveDetailTemplate(source?.detailTemplate ?? currentTemplate);
  if (source && Object.hasOwn(source, 'templateHeadline')) {
    edits['templateHeadline' + detailTemplate] = validateTemplateHeadline(source.templateHeadline);
  }
  for (const key of ['name', 'gender', 'material']) {
    if (typeof source?.[key] === 'string') {
      if (sliceStrings) edits[key] = source[key].slice(0, 500);
      else if (source[key].length < 500) edits[key] = source[key];
    }
  }
  for (const key of ['colors', 'sizes']) {
    if (Array.isArray(source?.[key]) && source[key].length <= 100 && source[key].every(v => typeof v === 'string' && v.length < 100)) {
      edits[key] = source[key];
    }
  }
  return { edits, detailTemplate };
}

export function createSmartstoreRoutes({
  root,
  dataRoot,
  state,
  json,
  log,
  job,
  getActiveAbort,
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
  storeSalesDiagnostics,
  backgroundApiKeyState,
}) {
  let pendingSmartstoreRun = null;
  let uploadWorkRoot;
  let uploadWarmup;

  function releaseSmartstoreRun(run) {
    run?.formBinding?.dispose();
    run?.editor?.binding?.dispose();
    if (pendingSmartstoreRun === run) pendingSmartstoreRun = null;
  }

  const changedSmartstoreSource = () => Object.assign(
    Error('품번·입력값·사진 또는 상세 원본이 바뀌었습니다. 기존 입력 화면은 그대로 두었습니다. 자료를 확인한 뒤 새로 연 수정·복사등록 화면에서 시작해 주세요.'),
    { code: 'SMARTSTORE_RESUME_SOURCE_CHANGED' }
  );

  function colorRecoveryOptions(signal, apiKey) {
    return {
      dataRoot,
      signal,
      apiKey,
      log,
      readSource: (product, options) => smartBot.importExistingPhotos(product, options),
      assertCurrent: (product, folder) => {
        if (state.product?.style !== product.style || state.product?.sourceUrl !== product.sourceUrl || state.folder !== folder) {
          throw Error('현재 상품이 변경되어 수집 사진을 적용하지 않았습니다.');
        }
      },
      onRecovery: product => {
        state.photoPreparation = {
          style: product.style,
          status: 'preparing',
          pendingPhotoCount: product.smartstoreDetail.pendingPhotoCount,
          message: '기존 상품의 색상 구간을 자동으로 대조하고 있습니다.',
        };
      },
      onImported: ({ product, stage, result }) => {
        state.photoImport = {
          ...stage,
          status: 'applied',
          selectedCount: result.selectedCount,
          detailReady: (product.smartstoreDetail?.sellingPoints?.length || 0) >= 2 && product.smartstoreDetail?.sellingPointReview?.status !== 'needs-review',
        };
      },
    };
  }

  function smartstoreUploadWorkRoot() {
    return uploadWorkRoot ||= desktopDirectory()
      .then(desktop => path.join(desktop, '..', '상품등록기 작업자료', '스마트스토어'))
      .catch(() => path.join(dataRoot, 'smartstore-upload-work'));
  }

  async function prepareSmartstoreParts(output, folder, detail, workRoot, { signal, log: logger, style } = {}) {
    const comparison = await loadSmartstoreLinkedComparison(dataRoot, style);
    const parts = await smartstoreUploadParts(output, folder, path.join(root, 'public/smartstore-template/brand-intro.jpg'), {
      ...detail,
      dataRoot,
      signal,
      log: logger,
      partsCacheRoot: path.join(workRoot, 'parts'),
    });
    return prependSmartstoreLinkedComparison(parts, comparison);
  }

  function warmSmartstoreUpload(product, folder) {
    const previous = uploadWarmup;
    previous?.controller.abort();
    if (
      product.photoSelectionPending ||
      !product.smartstoreDetail?.photoFiles ||
      product.smartstoreDetail.pendingPhotoCount ||
      (!state.photoPreparation?.templateReady && !product.smartstoreDetail.omitSellingPoints)
    ) return;
    const snapshot = structuredClone(product);
    const controller = new AbortController();
    const { signal } = controller;
    const warmup = { folder, controller, task: null };
    uploadWarmup = warmup;
    warmup.task = (async () => {
      await previous?.task;
      signal.throwIfAborted();
      const workRoot = await smartstoreUploadWorkRoot();
      await mkdir(workRoot, { recursive: true });
      const temp = await mkdtemp(path.join(workRoot, 'prepare-'));
      const output = path.join(temp, 'detail.png');
      try {
        const detail = await renderPreparedSmartstoreDetail(snapshot, folder, output, {
          signal,
          dataRoot,
          cacheOnly: true,
          renderCacheBase: path.join(workRoot, 'render'),
        });
        const parts = await prepareSmartstoreParts(output, folder, detail, workRoot, { signal, style: snapshot.style });
        if (!signal.aborted && state.product?.style === snapshot.style && state.folder === folder && !state.busy) {
          log('스마트스토어 상세 첨부 ' + parts.files.length + '장 미리 준비 완료');
        }
      } finally {
        await unlink(output).catch(() => {});
        await rmdir(temp).catch(() => {});
      }
    })().catch(() => {}).finally(() => {
      if (uploadWarmup === warmup) uploadWarmup = null;
    });
  }

  async function renderSmartstoreUpload(product, folder, output, { signal, prepared = false } = {}) {
    const warming = uploadWarmup;
    if (warming) {
      if (warming.folder !== folder) warming.controller.abort();
      await warming.task;
    }
    signal?.throwIfAborted();
    const workRoot = await smartstoreUploadWorkRoot();
    const render = prepared ? renderPreparedSmartstoreDetail : saveSmartstoreDetail;
    const detail = await render(product, folder, output, {
      signal,
      log,
      dataRoot,
      uploadOnly: true,
      renderCacheBase: path.join(workRoot, 'render'),
    });
    const parts = await prepareSmartstoreParts(output, folder, detail, workRoot, { signal, log, style: product.style });
    try {
      const { text: seoTopText, middleText: seoMiddleText, bottomText: seoBottomText } = await buildSeoTextAndKeywords(product);
      if (seoTopText) parts.seoTopText = seoTopText;
      if (seoMiddleText) parts.seoMiddleText = seoMiddleText;
      if (seoBottomText) parts.seoBottomText = seoBottomText;
    } catch {
      const resolved = resolveSmartstoreSeoText(product, {
        text: buildSmartstoreSeoTopText(product),
        bottomText: buildSmartstoreSeoBottomText(product, []),
      });
      const middleText = buildSmartstoreSeoMiddleText(product);
      if (resolved.text) parts.seoTopText = resolved.text;
      if (middleText) parts.seoMiddleText = middleText;
      if (resolved.bottomText) parts.seoBottomText = resolved.bottomText;
    }
    return { detail, parts };
  }

  async function publishPhotoPreview(product, folder) {
    const listing = await prepareListingImages(product, folder, { dataRoot });
    if (!product.smartstoreDetail?.photoCount && !product.images?.detail && !product.detailFallbackApproved) {
      throw Error('상세사진 또는 공식 상세 원본을 확인해 주세요.');
    }
    state.product = product;
    state.folder = folder;
    state.photoPreparation = smartstorePreparationStatus(product, listing);
    state.revision++;
    log('미리보기 갱신 · 대표 1장 · 추가 ' + listing.extras.length + '장 · 상세사진 ' + state.photoPreparation.detailCount + '장 · ' + (state.photoPreparation.templateReady ? '사진·템플릿 준비 완료' : state.photoPreparation.message));
    if (state.phase !== 'smartstore-auto') warmSmartstoreUpload(product, folder);
    return listing;
  }

  function abortWarmup() {
    uploadWarmup?.controller.abort();
  }

  async function prepareAndRenderStyleForBatch(style, detailTemplate, { signal, photoRecoveryMode = 'none', allowStyleOverride = false, verboseLog = null } = {}) {
    signal?.throwIfAborted();
    const stepLog = verboseLog || (() => {});
    const resolvedTemplate = resolveDetailTemplate(detailTemplate);
    let reusable = await findReusableLocalFolder(dataRoot, style);
    let folder = reusable?.folder;
    let product = reusable?.product;

    if (!folder || !product) {
      folder = path.join(dataRoot, `batch-detail-${style}-${Date.now()}`);
      await mkdir(folder, { recursive: true });
      product = await collect(style, folder, () => {}, () => Boolean(signal?.aborted), signal, {
        ...smartstoreCollectionOptions,
        allowMissingDetail: true,
      });
    }
    signal?.throwIfAborted();

    product = await productEdits.apply({ ...product });
    product.detailTemplate = resolvedTemplate;
    if (!product.smartstoreName) {
      try { product.smartstoreName = smartstoreTitle(product); } catch {}
    }

    // 상세설명만 교체할 때는 대표이미지(main-selection)가 없어도 저장된 photoMapping으로
    // 회수/로컬 사진을 100% 색상별 상세에 연결할 수 있게 draft.acceptAllFolderPhotos를 활성화한다.
    const prepareDetailWithoutMainRequirement = async (p, f, opts) => {
      const draftFile = path.join(dataRoot, 'smartstore-details', p.style, 'draft.json');
      try {
        const draft = JSON.parse(await readFile(draftFile, 'utf8'));
        if (draft?.style === p.style && draft.sourceUrl === p.sourceUrl && draft.photoMapping?.files?.length && !draft.acceptAllFolderPhotos) {
          draft.acceptAllFolderPhotos = true;
          await writeFile(draftFile, JSON.stringify(draft, null, 2));
        }
      } catch (e) {
        if (e.code !== 'ENOENT') throw e;
      }
      return prepareSmartstoreDetail(p, f, opts);
    };

    const recoverPhotosFromSeller = async reason => {
      if (photoRecoveryMode === 'none') {
        throw Error('품번 폴더에 사진이 없습니다. [기존 상세에서 사진 자동 회수]를 켜거나 열린 수정 화면에서 즉시 교체를 사용해 주세요.');
      }
      const isolated = photoRecoveryMode === 'isolated';
      const preferOpenEdit = photoRecoveryMode === 'open-edit';
      stepLog(
        preferOpenEdit
          ? `${reason} · 현재 열린 수정 화면에서 기존 마네킹 사진을 직접 추출합니다…`
          : `${reason} · 스마트스토어 기존 상품에서 사진을 자동 회수합니다…`
      );
      try {
        const imported = await importSmartstoreColorPhotos(product, folder, {
          dataRoot,
          signal,
          apiKey: backgroundApiKeyState.value,
          log: stepLog,
          isolatedSource: isolated,
          allowStyleOverride,
          prepare: prepareDetailWithoutMainRequirement,
          readSource: (p, opts) => smartBot.importExistingPhotos(p, {
            ...opts,
            isolated,
            preferOpenEdit,
            allowStyleOverride,
          }),
        });
        stepLog(`기존 상세 사진 ${imported.result.selectedCount}장 자동 회수·품번 폴더 보존 완료 · 새 템플릿 ${resolvedTemplate}로 재조립합니다.`);
        return {
          product: imported.product,
          recoveredPhotoCount: imported.result.selectedCount || 0,
        };
      } finally {
        if (isolated) {
          await smartBot.releaseConnection?.().catch(() => {});
        }
      }
    };

    let preparedProduct;
    let recoveredPhotoCount = 0;
    try {
      preparedProduct = await prepareSmartstoreAuto(product, folder, {
        dataRoot,
        apiKey: backgroundApiKeyState.value,
        signal,
        log: () => {},
      });
      if (preparedProduct.smartstoreDetail?.pendingPhotoCount > 0 && photoRecoveryMode !== 'none') {
        const recovered = await recoverPhotosFromSeller(`미연결 사진 ${preparedProduct.smartstoreDetail.pendingPhotoCount}장 확인`);
        preparedProduct = recovered.product;
        recoveredPhotoCount = recovered.recoveredPhotoCount;
      }
    } catch (err) {
      if (err?.code === 'MAIN_PHOTO_SELECTION_REQUIRED') {
        // 상세설명만 교체는 대표이미지를 건드리지 않으므로, 기존 저장된 색상 매핑으로 상세만 조립 시도
        preparedProduct = await prepareDetailWithoutMainRequirement(product, folder, {
          dataRoot,
          signal,
          log: () => {},
        });
        const hasStorePhotos = Object.values(preparedProduct.smartstoreDetail?.storeColorPhotoCounts || {}).some(n => n > 0);
        if ((!hasStorePhotos || preparedProduct.smartstoreDetail?.pendingPhotoCount > 0) && photoRecoveryMode !== 'none') {
          const recovered = await recoverPhotosFromSeller('로컬 색상 연결 정보 미확정');
          preparedProduct = recovered.product;
          recoveredPhotoCount = recovered.recoveredPhotoCount;
        }
      } else if (err?.code === 'PHOTO_FOLDER_EMPTY') {
        const recovered = await recoverPhotosFromSeller('로컬 품번 폴더에 사진 없음');
        preparedProduct = recovered.product;
        recoveredPhotoCount = recovered.recoveredPhotoCount;
      } else {
        throw err;
      }
    }
    signal?.throwIfAborted();

    preparedProduct.detailTemplate = resolvedTemplate;
    preparedProduct.photoSelectionPending = false;
    await writeFile(path.join(folder, 'product.json'), JSON.stringify(preparedProduct, null, 2));

    const workRoot = await smartstoreUploadWorkRoot();
    await mkdir(workRoot, { recursive: true });
    const tempDir = await mkdtemp(path.join(workRoot, 'batch-render-'));
    const output = path.join(tempDir, `${style}_batch_detail.png`);
    try {
      const detail = await renderPreparedSmartstoreDetail(preparedProduct, folder, output, {
        signal,
        dataRoot,
        uploadOnly: true,
        renderCacheBase: path.join(workRoot, 'render'),
      });
      const parts = await prepareSmartstoreParts(output, folder, detail, workRoot, {
        signal,
        log: () => {},
        style: preparedProduct.style,
      });
      try {
        const { text: seoTopText, middleText: seoMiddleText, bottomText: seoBottomText } = await buildSeoTextAndKeywords(preparedProduct);
        if (seoTopText) parts.seoTopText = seoTopText;
        if (seoMiddleText) parts.seoMiddleText = seoMiddleText;
        if (seoBottomText) parts.seoBottomText = seoBottomText;
      } catch {
        const resolved = resolveSmartstoreSeoText(preparedProduct, {
          text: buildSmartstoreSeoTopText(preparedProduct),
          bottomText: buildSmartstoreSeoBottomText(preparedProduct, []),
        });
        const middleText = buildSmartstoreSeoMiddleText(preparedProduct);
        if (resolved.text) parts.seoTopText = resolved.text;
        if (middleText) parts.seoMiddleText = middleText;
        if (resolved.bottomText) parts.seoBottomText = resolved.bottomText;
      }
      return {
        product: preparedProduct,
        folder,
        parts,
        recoveredPhotoCount,
        title: preparedProduct.smartstoreName || preparedProduct.name || preparedProduct.rawName || style,
        sourceUrl: preparedProduct.sourceUrl || '',
        renderCacheHit: detail.renderCacheHit === true,
      };
    } finally {
      await cleanupTempRenderOutput(output, tempDir);
    }
  }

  const batchDetailQueue = createSmartstoreBatchDetailQueue({
    dataRoot,
    isBusy: () => state.busy,
    renderItem: (style, tpl, { signal, recoverFromSmartstore }) => prepareAndRenderStyleForBatch(style, tpl, {
      signal,
      photoRecoveryMode: recoverFromSmartstore ? 'isolated' : 'none',
    }),
    log,
  });
  batchDetailQueue.start();

  function pauseBatchDetail() {
    batchDetailQueue.pause();
  }

  function stopBatchDetail() {
    batchDetailQueue.stop();
  }

  async function readExistingTagNames(style) {
    const cleanStyle = String(style || '').replace(/\D/g, '').slice(0, 6);
    if (cleanStyle.length !== 6) return [];
    try {
      const saved = JSON.parse(await readFile(path.join(dataRoot, 'smartstore-tag-selections', `${cleanStyle}.json`), 'utf8'));
      return Array.isArray(saved?.tags) ? saved.tags.map(t => String(t?.name || t || '').trim()).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  async function buildSeoTextAndKeywords(product) {
    const topLine = buildComplementaryDetailTitle(product);
    let existingTags = await readExistingTagNames(product?.style);
    let keywords = [];
    let keywordSource = '';
    try {
      const storeConversionMap = storeConversionStore ? await storeConversionStore.getEntriesMap() : null;
      // 저장된 태그가 아직 없으면 예정 황금 태그 10개를 먼저 계산해 상세 키워드와의 중복을 차단 (3단 역할 분담)
      if (!existingTags.length) {
        try {
          const plannedTags = await optimizeSmartstoreTagsSeo(product, {
            title: product.smartstoreName || product.name || '',
            naverCredentials: naverState.credentials,
            searchAdCredentials: searchAdState.credentials,
            searchAdClient,
            shoppingClient,
            storeConversionMap,
          });
          if (Array.isArray(plannedTags?.tags) && plannedTags.tags.length) {
            existingTags = plannedTags.tags.map(t => String(t?.name || '').trim()).filter(Boolean);
          }
        } catch {}
      }
      const tagRes = await optimizeSmartstoreTagsSeo(product, {
        title: `${product.smartstoreName || product.name || ''} ${topLine}`.trim(),
        naverCredentials: naverState.credentials,
        searchAdCredentials: searchAdState.credentials,
        searchAdClient,
        shoppingClient,
        storeConversionMap,
        excludeNames: existingTags,
        allowSearchAdSupplement: true,
      });
      keywords = pickDistinctTopKeywords(product, (tagRes?.tags || []).map(t => ({
        name: t.name,
        roleLabel: t.roleLabel || '메인',
        monthlySearch: t.monthlySearch || 0,
        fresh: t.fresh !== false,
      })), { maxCount: 4 });
      keywordSource = tagRes?.source || '';
    } catch {}
    const autoText = buildSmartstoreSeoTopText(product, keywords);
    const middleText = buildSmartstoreSeoMiddleText(product);
    const autoBottomText = buildSmartstoreSeoBottomText(product, keywords);
    const resolved = resolveSmartstoreSeoText(product, { text: autoText, bottomText: autoBottomText });
    return {
      text: resolved.text,
      middleText,
      bottomText: resolved.bottomText,
      autoText: resolved.autoText,
      autoBottomText: resolved.autoBottomText,
      isCustomTop: resolved.isCustomTop,
      isCustomBottom: resolved.isCustomBottom,
      keywords,
      existingTags,
      keywordSource,
    };
  }

  async function enrichCurrentProductForSeo(product) {
    const enriched = await loadCachedProductForSeoText(dataRoot, product.style, { productEdits }).catch(() => null);
    if (!enriched) return product;
    const merged = {
      ...enriched,
      ...product,
      userEditedFields: { ...(enriched.userEditedFields || {}), ...(product.userEditedFields || {}) },
      smartstoreDetail: product.smartstoreDetail?.sellingPoints?.length
        ? product.smartstoreDetail
        : (enriched.smartstoreDetail || product.smartstoreDetail),
    };
    return merged;
  }

  async function handleGet(req, res, url) {
    if (req.method === 'GET' && url.pathname === '/api/smartstore-seo-text') {
      const product = state.product;
      if (!product) {
        json(res, 200, {
          ok: true,
          style: null,
          sourceUrl: '',
          title: '',
          text: '',
          bottomText: '',
          autoText: '',
          autoBottomText: '',
          isCustomTop: false,
          isCustomBottom: false,
          keywords: [],
          existingTags: [],
        });
        return true;
      }
      const merged = await enrichCurrentProductForSeo(product);
      const { text, bottomText, autoText, autoBottomText, isCustomTop, isCustomBottom, keywords, existingTags, keywordSource } = await buildSeoTextAndKeywords(merged);
      json(res, 200, {
        ok: true,
        style: merged.style,
        sourceUrl: merged.sourceUrl || '',
        title: merged.smartstoreName || merged.name || merged.rawName || '',
        text,
        bottomText,
        autoText,
        autoBottomText,
        isCustomTop,
        isCustomBottom,
        keywords,
        existingTags,
        keywordSource,
      });
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/smartstore-tags/harvest-status') {
      const idx = loadTagResearch();
      const learnedSummary = await getLearnedTagSummary(dataRoot);
      const baseTotal = idx?.baseCount ?? idx?.tags?.length ?? 0;
      const includeBase = (idx?.tags || []).filter(t => !t.learned && t.decision === 'include').length;
      json(res, 200, {
        baseTotal,
        includeBase,
        mergedTotal: idx?.tags?.length || 0,
        ...learnedSummary,
        running: state.phase === 'smartstore-tag-harvest' && state.busy,
        progress: state.tagHarvestProgress || null,
        seasons: Object.entries(SEASONAL_TAG_SEEDS).map(([key, arr]) => ({ key, count: arr.length })),
      });
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/smartstore-batch-detail/status') {
      json(res, 200, await batchDetailQueue.status());
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/smartstore-batch-detail/sales-styles') {
      const diagState = storeSalesDiagnostics ? await storeSalesDiagnostics.getState() : null;
      const groups = diagState?.diagnostics?.groups || {};
      const order = [
        { key: 'inspect', label: '🚨 상세·환불 점검' },
        { key: 'expand', label: '🔥 SEO 확장 1순위' },
        { key: 'dropping', label: '📉 최근 14일 급락' },
        { key: 'protect', label: '🏆 효자 보호' },
      ];
      const seen = new Set();
      const styles = [];
      const breakdown = {};
      for (const { key, label } of order) {
        const list = Array.isArray(groups[key]) ? groups[key] : [];
        let count = 0;
        for (const item of list) {
          const code = String(item?.styleCode || item?.matchedStyleCode || '').replace(/\D/g, '');
          if (code.length !== 6 || seen.has(code)) continue;
          seen.add(code);
          styles.push({ style: code, group: key, groupLabel: label, name: item?.productName || '' });
          count++;
        }
        breakdown[key] = count;
      }
      json(res, 200, { ok: true, styles, count: styles.length, breakdown });
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/smartstore-batch-detail/detect') {
      if (state.busy) {
        json(res, 200, { ok: false, reason: 'busy', message: '다른 작업이 진행 중입니다. 완료 후 다시 감지해 주세요.' });
        return true;
      }
      const overrideRaw = String(url.searchParams.get('overrideStyle') || '').trim();
      const overrideStyle = /^\d{6}$/.test(overrideRaw) ? overrideRaw : null;
      try {
        const detected = await smartBot.detectDetailEditPage();
        if (!detected.ok) {
          json(res, 200, detected);
          return true;
        }
        const candidates = await suggestStyleCandidatesFromEdit({
          sellerCode: detected.sellerCode,
          productName: detected.productName,
          dataRoot,
        });
        const effectiveStyle = overrideStyle || detected.style || null;
        const qStatus = await batchDetailQueue.status();
        const prepared = effectiveStyle ? await batchDetailQueue.getPrepared(effectiveStyle, qStatus.template) : null;
        const queueItem = effectiveStyle ? await batchDetailQueue.getItem(effectiveStyle) : null;
        const localPhotos = effectiveStyle ? await findPhotos({ style: effectiveStyle }, { dataRoot }).catch(() => []) : [];
        json(res, 200, {
          ...detected,
          effectiveStyle,
          overrideStyle,
          candidates,
          template: qStatus.template,
          preparedReady: Boolean(prepared),
          preparedPartsCount: prepared?.parts?.files?.length || 0,
          localPhotoCount: localPhotos.length,
          willRecoverFromEdit: Boolean(effectiveStyle) && !prepared && localPhotos.length === 0,
          queueItem,
        });
        return true;
      } finally {
        await smartBot.releaseConnection?.().catch(() => {});
      }
    }
    if (req.method !== 'GET') return false;

    if (url.pathname === '/api/smartstore-point-picker') {
      if (url.searchParams.get('channel') !== 'smartstore' || !state.product || url.searchParams.get('style') !== state.product.style) {
        throw Error('현재 스마트스토어 상품을 확인해 주세요.');
      }
      const product = state.product, folder = state.folder;
      const result = await pointPicker(product, folder, { dataRoot });
      if (state.product?.style !== product.style || state.folder !== folder) throw Error('상품이 변경됐습니다.');
      json(res, 200, result);
      return true;
    }

    if (url.pathname === '/api/smartstore-photo-review' || url.pathname.startsWith('/smartstore-review-photo/')) {
      if (url.searchParams.get('channel') !== 'smartstore' || !state.product || url.searchParams.get('style') !== state.product.style) {
        throw Error('스마트스토어의 현재 품번을 확인해 주세요.');
      }
      if (state.busy) throw Error('사진 작업이 끝난 뒤 열어 주세요.');
      if (url.pathname === '/api/smartstore-photo-review') {
        json(res, 200, await photoReview(state.product, { dataRoot, officialFolder: state.folder }));
        return true;
      }
      const id = url.pathname.split('/').at(-1);
      if (!/^[a-f0-9]{20}$/.test(id)) {
        json(res, 404, {});
        return true;
      }
      const thumbnail = await photoReviewThumbnail(state.product, id, { dataRoot });
      if (!thumbnail) {
        json(res, 404, {});
        return true;
      }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' });
      res.end(thumbnail);
      return true;
    }

    if (/^\/smartstore-listing\/(?:main|extra-\d+)$/.test(url.pathname)) {
      if (!state.product || url.searchParams.get('style') !== state.product.style) throw Error('현재 품번을 확인해 주세요.');
      const key = url.pathname.split('/').at(-1);
      const file = key === 'main'
        ? await originalListingMain(state.product, { dataRoot })
        : (await prepareListingImages(state.product, state.folder, { dataRoot })).extras[Number(key.slice(6))];
      if (!file) {
        json(res, 404, {});
        return true;
      }
      res.writeHead(200, {
        'Content-Type': ({ '.png': 'image/png', '.webp': 'image/webp' })[path.extname(file).toLowerCase()] || 'image/jpeg',
        'Cache-Control': 'no-store',
      });
      res.end(await readFile(file));
      return true;
    }

    if (/^\/smartstore-import-photo\/[a-f0-9]{24}$/.test(url.pathname)) {
      if (!state.folder || !state.product || state.photoImport?.style !== state.product.style) {
        json(res, 404, {});
        return true;
      }
      const item = state.photoImport.candidates.find(c => c.id === url.pathname.split('/').at(-1));
      if (!item || !(/^[a-f0-9]{24}\.(jpg|png|webp)$/.test(item.file))) {
        json(res, 404, {});
        return true;
      }
      res.writeHead(200, {
        'Content-Type': ({ '.png': 'image/png', '.webp': 'image/webp' })[path.extname(item.file)] || 'image/jpeg',
        'Cache-Control': 'no-store',
      });
      res.end(await readFile(path.join(state.folder, 'smartstore-photo-import', item.file)));
      return true;
    }

    if (url.pathname.startsWith('/smartstore-template/')) {
      const name = url.pathname.slice('/smartstore-template/'.length);
      if (!TEMPLATE_ASSET_NAMES.includes(name)) {
        json(res, 404, { error: '없는 템플릿 파일' });
        return true;
      }
      res.writeHead(200, {
        'Content-Type': name.endsWith('.ttf') ? 'font/ttf' : name.endsWith('.png') ? 'image/png' : 'image/jpeg',
        'Cache-Control': 'no-store',
      });
      res.end(await readFile(path.join(root, 'public', 'smartstore-template', name)));
      return true;
    }

    if (/^\/smartstore-photo\/[a-f0-9]{24}$/.test(url.pathname)) {
      if (!state.folder) {
        json(res, 404, {});
        return true;
      }
      const photoId = url.pathname.split('/').at(-1);
      const photo = await readSmartstorePhoto(state.folder, photoId, state.product?.smartstoreDetail?.photoFiles);
      if (!photo) {
        json(res, 404, {});
        return true;
      }
      res.writeHead(200, { 'Content-Type': photo.mime, 'Cache-Control': 'no-store' });
      res.end(photo.bytes);
      return true;
    }

    if (url.pathname === '/api/smartstore-two-choice') {
      json(res, 200, { packages: await listTwoChoicePackages(dataRoot) });
      return true;
    }

    const twoChoiceFile = url.pathname.match(/^\/smartstore-two-choice\/([a-z0-9-]+)\/(preview\.html|[a-zA-Z0-9_-]+\.png|brand\.mp4)$/);
    if (twoChoiceFile) {
      const [, id, name] = twoChoiceFile;
      const bundle = await readTwoChoicePackage(dataRoot, id);
      if (!bundle.files[name]) {
        json(res, 404, { error: '없는 두 상품 상세 파일' });
        return true;
      }
      if (name === 'brand.mp4') {
        await serveBrandVideo(req, res, dataRoot);
        return true;
      }
      const bytes = await readFile(bundle.files[name]);
      res.writeHead(200, {
        'Content-Type': name.endsWith('.html') ? 'text/html; charset=utf-8' : 'image/png',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; media-src 'self'; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'",
      });
      res.end(bytes);
      return true;
    }

    if (url.pathname === '/smartstore-detail-preview.html') {
      const current = state.product;
      if (!current || !state.folder) {
        json(res, 400, { error: '먼저 상품을 수집해 주세요.' });
        return true;
      }
      if (url.searchParams.get('style') !== current.style) {
        json(res, 409, { error: '상품이 변경되었습니다. 상세 미리보기를 다시 열어 주세요.' });
        return true;
      }
      if (current.photoSelectionPending) {
        json(res, 409, { error: '사진 선택·반영 후 템플릿을 표시합니다.' });
        return true;
      }
      const fields = JSON.parse(url.searchParams.get('fields') || '{}');
      const { edits, detailTemplate } = extractSmartstoreEdits(fields, current.detailTemplate);
      const p = await prepareSmartstoreDetail({ ...current, ...edits, detailTemplate }, state.folder);
      const comparison = await loadSmartstoreLinkedComparison(dataRoot, current.style, { preview: true });
      if (state.product !== current) {
        json(res, 409, { error: '상품이 변경되었습니다.' });
        return true;
      }
      const imageSources = comparison ? "'self' data:" : "'self'";
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; img-src " + imageSources + "; media-src 'self'; font-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'",
      });
      let preview = localSmartstorePreview(p).html;
      try {
        const showAllSeo = url.searchParams.get('seoAll') === '1';
        const middleText = buildSmartstoreSeoMiddleText(p);
        if (showAllSeo) {
          const resolvedSeo = resolveSmartstoreSeoText(p, {
            text: buildSmartstoreSeoTopText(p),
            bottomText: buildSmartstoreSeoBottomText(p, []),
          });
          preview = injectSmartstorePreviewSeoBlocks(preview, {
            topText: resolvedSeo.text,
            middleText,
            bottomText: resolvedSeo.bottomText,
          });
        } else {
          // 웹 UI 미리보기(#detailPreview) 위·아래에 직접 편집 가능한 상·하단 SEO 박스가 표시되므로 iframe 내부에는 중단 텍스트만 중복 없이 표시
          preview = injectSmartstorePreviewSeoBlocks(preview, { middleText });
        }
      } catch {}
      res.end(comparison ? preview.replace('<body>', () => '<body>' + linkedComparisonPreview(comparison)) : preview);
      return true;
    }

    return false;
  }

  async function handlePost(_req, res, url, b) {
    if (url.pathname === '/api/smartstore-seo-text') {
      const current = state.product;
      const folder = state.folder;
      if (!current || !current.style) {
        json(res, 400, { error: '현재 조회된 상품이 없습니다. 품번을 먼저 조회해 주세요.' });
        return true;
      }
      if (b.style && String(b.style).trim() !== current.style) {
        json(res, 409, { error: `현재 작업 중인 품번(${current.style})과 요청 품번(${b.style})이 다릅니다.` });
        return true;
      }
      if (b.sourceUrl && current.sourceUrl && String(b.sourceUrl) !== String(current.sourceUrl)) {
        json(res, 409, { error: '현재 상품의 공식 URL이 변경되었습니다. 새로고침 후 다시 저장해 주세요.' });
        return true;
      }

      const style = current.style;
      let added = [];

      if (b.reset === true) {
        const dropKeys = b.target === 'top'
          ? ['seoTopText']
          : b.target === 'bottom'
            ? ['seoBottomText']
            : ['seoTopText', 'seoBottomText'];
        await productEdits.clearFields(style, dropKeys);
        if (state.product !== current || state.folder !== folder) throw Error('저장 중 상품이 변경되었습니다.');
        const nextUserEdits = { ...(current.userEditedFields || {}) };
        for (const k of dropKeys) {
          delete current[k];
          delete nextUserEdits[k];
        }
        current.userEditedFields = nextUserEdits;
      } else {
        const merged = await enrichCurrentProductForSeo(current);
        const autoTop = buildSmartstoreSeoTopText(merged);
        const autoBottom = buildSmartstoreSeoBottomText(merged, []);
        const existingResolved = resolveSmartstoreSeoText(merged, { text: autoTop, bottomText: autoBottom });

        const fieldsToSave = {};
        const fieldsToClear = [];

        if (b.appendKeywords !== undefined) {
          const target = ['top', 'bottom', 'both'].includes(b.target) ? b.target : 'bottom';
          const mode = b.mode === 'replace' ? 'replace' : 'append';
          const baseTop = typeof b.topText === 'string' && b.topText.trim()
            ? sanitizeCustomSeoTopText(b.topText)
            : existingResolved.text;
          const baseBottom = typeof b.bottomText === 'string'
            ? sanitizeCustomSeoBottomText(b.bottomText)
            : existingResolved.bottomText;

          if (target === 'top' || target === 'both') {
            const topRes = applyKeywordsToSeoTopText(baseTop, merged, b.appendKeywords);
            if (topRes.text) fieldsToSave.seoTopText = topRes.text;
            added = [...added, ...topRes.added];
          }
          if (target === 'bottom' || target === 'both') {
            const bottomRes = buildSmartstoreSeoBottomTextFromKeywords(merged, b.appendKeywords, {
              currentBottomText: baseBottom,
              mode,
              maxKeywords: 6,
            });
            if (bottomRes.bottomText) fieldsToSave.seoBottomText = bottomRes.bottomText;
            added = [...added, ...bottomRes.added];
          }
        } else {
          if (Object.hasOwn(b, 'topText') || Object.hasOwn(b, 'text')) {
            const cleanTop = sanitizeCustomSeoTopText(b.topText ?? b.text ?? '');
            if (cleanTop) fieldsToSave.seoTopText = cleanTop;
            else fieldsToClear.push('seoTopText');
          }
          if (Object.hasOwn(b, 'bottomText')) {
            const cleanBottom = sanitizeCustomSeoBottomText(b.bottomText ?? '');
            if (cleanBottom) fieldsToSave.seoBottomText = cleanBottom;
            else fieldsToClear.push('seoBottomText');
          }
        }

        if (Object.keys(fieldsToSave).length) {
          await productEdits.save({ style, fields: fieldsToSave }, style);
        }
        if (fieldsToClear.length) {
          await productEdits.clearFields(style, fieldsToClear);
        }
        if (state.product !== current || state.folder !== folder) throw Error('저장 중 상품이 변경되었습니다.');

        const nextUserEdits = { ...(current.userEditedFields || {}), ...fieldsToSave };
        for (const [k, v] of Object.entries(fieldsToSave)) current[k] = v;
        for (const k of fieldsToClear) {
          delete current[k];
          delete nextUserEdits[k];
        }
        current.userEditedFields = nextUserEdits;
      }

      if (folder) {
        await writeFile(path.join(folder, 'product.json'), JSON.stringify(current, null, 2)).catch(() => {});
        if (state.phase !== 'smartstore-auto') warmSmartstoreUpload(current, folder);
      }
      state.revision++;

      const refreshed = await enrichCurrentProductForSeo(current);
      const result = await buildSeoTextAndKeywords(refreshed);
      json(res, 200, {
        ok: true,
        style: refreshed.style,
        sourceUrl: refreshed.sourceUrl || '',
        title: refreshed.smartstoreName || refreshed.name || refreshed.rawName || '',
        ...result,
        added: [...new Set(added)],
      });
      return true;
    }

    if (url.pathname === '/api/smartstore-seo-text/batch') {
      const parsed = parsePrequeueStyles(b.styles ?? b.text ?? '', { maxItems: 30 });
      if (!parsed.styles.length) {
        json(res, 400, { error: '유효한 6자리 품번을 한 개 이상 입력해 주세요.', invalid: parsed.invalid });
        return true;
      }
      const results = [];
      for (const style of parsed.styles) {
        try {
          let product = null;
          let source = 'cache';
          if (state.product?.style === style) {
            const cached = await loadCachedProductForSeoText(dataRoot, style, { productEdits }).catch(() => null);
            product = cached
              ? {
                  ...cached,
                  ...state.product,
                  smartstoreDetail: state.product.smartstoreDetail?.sellingPoints?.length
                    ? state.product.smartstoreDetail
                    : (cached.smartstoreDetail || state.product.smartstoreDetail),
                }
              : state.product;
            source = 'current';
          } else {
            product = await loadCachedProductForSeoText(dataRoot, style, { productEdits });
          }

          if (!product) {
            const tmpDir = await mkdtemp(path.join(dataRoot, `seo-text-${style}-`));
            try {
              product = await collect(style, tmpDir, () => {}, () => false, undefined, {
                saveSmartstoreSource: true,
                noticeCacheRoot: smartstoreCollectionOptions.noticeCacheRoot,
                allowMissingDetail: true,
              });
              try {
                const seo = await optimizeSmartstoreTitleSeo(product, {
                  naverCredentials: naverState.credentials,
                  searchAdCredentials: searchAdState.credentials,
                  searchAdClient,
                  shoppingClient,
                  storeConversionMap: await storeConversionStore.getEntriesMap(),
                });
                if (seo?.title) product.smartstoreName = seo.title;
              } catch {}
              if (productEdits?.apply) {
                try { product = await productEdits.apply(product); } catch {}
              }
              source = 'collected';
            } finally {
              await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
            }
          }

          const { text, middleText, bottomText, keywords, existingTags, keywordSource } = await buildSeoTextAndKeywords(product);
          if (!text) throw Error('요약 텍스트를 만들 상품 정보가 부족합니다.');
          results.push({
            style,
            ok: true,
            title: product.smartstoreName || product.name || product.rawName || style,
            text,
            middleText,
            bottomText,
            keywords,
            existingTags,
            keywordSource,
            source,
          });
        } catch (err) {
          results.push({
            style,
            ok: false,
            title: '',
            text: '',
            error: err?.message || '품번 정보 조회 실패',
          });
        }
      }
      json(res, 200, {
        ok: true,
        results,
        invalid: parsed.invalid,
        duplicateCount: parsed.duplicateCount,
        truncatedCount: parsed.truncatedCount,
      });
      return true;
    }
    if (url.pathname === '/api/smartstore-template-headline') {
      if (state.busy || b.channel !== 'smartstore' || !state.product || b.style !== state.product.style || b.sourceUrl !== state.product.sourceUrl) {
        throw Error('현재 스마트스토어 상품과 작업 상태를 확인해 주세요.');
      }
      const current = state.product, folder = state.folder;
      const title = validateTemplateHeadline(b.title);
      const detailTemplate = resolveDetailTemplate(b.detailTemplate ?? current.detailTemplate);
      const fields = templateHeadlineEdits(current, title, detailTemplate);
      await productEdits.save({ style: current.style, fields }, current.style);
      if (state.product !== current || state.folder !== folder) throw Error('상품이 변경되었습니다.');
      Object.assign(current, fields);
      current.userEditedFields = { ...current.userEditedFields, ...fields };
      await writeFile(path.join(folder, 'product.json'), JSON.stringify(current, null, 2));
      warmSmartstoreUpload(current, folder);
      json(res, 200, { ok: true, title });
      return true;
    }

    if (url.pathname === '/api/smartstore-point-selection') {
      if (state.busy || b.channel !== 'smartstore' || !state.product || b.style !== state.product.style) {
        throw Error('현재 스마트스토어 상품과 작업 상태를 확인해 주세요.');
      }
      const product = state.product, folder = state.folder;
      const selection = await savePointSelection(product, folder, b, { dataRoot });
      if (state.product?.style !== product.style || state.folder !== folder) throw Error('상품이 변경됐습니다.');
      if (product.smartstoreDetail) {
        product.smartstoreDetail.sellingPoints = selection.points;
        product.smartstoreDetail.omitSellingPoints = selection.omit === true;
        product.smartstoreDetail.sellingPointReview = { status: 'ready', message: '선택한 소구점 적용' };
        const listing = await listingPreview(product, { dataRoot });
        if (listing) state.photoPreparation = smartstorePreparationStatus(product, listing);
      }
      state.revision++;
      await writeFile(path.join(folder, 'product.json'), JSON.stringify(product, null, 2));
      warmSmartstoreUpload(product, folder);
      json(res, 200, {
        ok: true,
        count: selection.points.length,
        omitted: selection.omit === true,
        previewReady: !!product.smartstoreDetail && !product.photoSelectionPending,
      });
      return true;
    }

    if (url.pathname === '/api/smartstore-photo-review-draft') {
      if (state.busy) throw Error('현재 작업이 끝난 뒤 선택을 저장해 주세요.');
      if (b.channel !== 'smartstore' || !state.product || b.style !== state.product.style || b.sourceUrl !== state.product.sourceUrl) {
        throw Error('현재 스마트스토어 상품을 확인해 주세요.');
      }
      json(res, 200, { ok: true, ...await savePhotoReviewDraft(state.product, b, { dataRoot }) });
      return true;
    }

    if (state.product?.photoSelectionPending && ['/api/smartstore-detail-only', '/api/smartstore-two-choice-upload'].includes(url.pathname)) {
      throw Error('사진을 먼저 선택하고 템플릿·추가이미지에 반영해 주세요.');
    }

    if (url.pathname === '/api/smartstore-photo-review') {
      if (b.channel !== 'smartstore' || !state.product || b.style !== state.product.style || b.sourceUrl !== state.product.sourceUrl) {
        throw Error('스마트스토어의 현재 상품을 확인해 주세요.');
      }
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 적용해 주세요.');
      const product = state.product, folder = state.folder;
      job('smartstore-combine-photos', async () => {
        await savePhotoReview(product, b, { dataRoot });
        state.photoPreparation = { style: product.style, status: 'preparing' };
        const prepared = await prepareSmartstoreAuto(product, folder, { dataRoot, signal: getActiveAbort().signal, log });
        prepared.photoSelectionPending = false;
        if (state.product?.style !== product.style || state.folder !== folder) throw Error('사진 적용 중 상품이 변경됐습니다.');
        await writeFile(path.join(folder, 'product.json'), JSON.stringify(prepared, null, 2));
        await publishPhotoPreview(prepared, folder);
        log('직접 선택한 사진 연결 저장 · 템플릿·추가이미지 갱신 · 판매처 입력·업로드 안 함');
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-combine-photos') {
      if (state.product?.photoSelectionPending) throw Error('사진 색상·구도 수정에서 사용할 사진을 먼저 선택하고 반영해 주세요.');
      if (!state.product || b.style !== state.product.style) throw Error('현재 수집된 상품의 품번을 확인해 주세요.');
      const product = state.product, folder = state.folder;
      job('smartstore-combine-photos', async () => {
        state.photoPreparation = { style: product.style, status: 'preparing' };
        const prepared = await prepareSmartstoreAuto(product, folder, {
          dataRoot,
          apiKey: backgroundApiKeyState.value,
          signal: getActiveAbort().signal,
          log,
        });
        if (state.product?.style !== product.style || state.folder !== folder) throw Error('조합 중 상품이 변경되었습니다.');
        await writeFile(path.join(folder, 'product.json'), JSON.stringify(prepared, null, 2));
        await publishPhotoPreview(prepared, folder);
        log('마네킨샷+공홈 조합 준비 · 폴더 원본 전체 보존 · 판매처 입력·업로드 실행 안 함');
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-template') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 템플릿을 선택해 주세요.');
      if (!state.product || b.style !== state.product.style) throw Error('현재 상품의 품번을 확인해 주세요.');
      const detailTemplate = resolveDetailTemplate(b.detailTemplate);
      if (b.edits) await productEdits.save(b.edits, state.product.style);
      state.product = await productEdits.apply({ ...state.product, detailTemplate });
      state.revision++;
      warmSmartstoreUpload(state.product, state.folder);
      json(res, 200, { ok: true, detailTemplate });
      return true;
    }

    if (url.pathname === '/api/smartstore-optimize-title') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 조회해 주세요.');
      if (!state.product || b.product?.style !== state.product.style) throw Error('현재 수집한 상품을 다시 확인해 주세요.');
      const p = { ...state.product, name: b.product.name, gender: b.product.gender, smartstoreName: b.product.smartstoreName };
      try {
        const storeConversionMap = await storeConversionStore.getEntriesMap();
        const seo = await optimizeSmartstoreTitleSeo(p, {
          naverCredentials: naverState.credentials,
          searchAdCredentials: searchAdState.credentials,
          searchAdClient,
          shoppingClient,
          storeConversionMap,
        });
        json(res, 200, seo);
        return true;
      } catch {
        json(res, 200, await naverState.optimizeNaverTitle(p, naverState.credentials));
        return true;
      }
    }

    if (url.pathname === '/api/smartstore-tags-optimize') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 실행해 주세요.');
      if (!state.product || b.style !== state.product.style) throw Error('현재 상품 품번을 확인해 주세요.');
      const current = state.product;
      const storeConversionMap = storeConversionStore ? await storeConversionStore.getEntriesMap() : null;
      const result = await optimizeSmartstoreTagsSeo(current, {
        title: typeof b.title === 'string' ? b.title : current.smartstoreName || current.name,
        naverCredentials: naverState.credentials,
        searchAdCredentials: searchAdState.credentials,
        searchAdClient,
        shoppingClient,
        storeConversionMap,
      });
      if (b.apply !== false && result.tags.length) {
        await saveSelectedProductTags(current, result.tags.map(({ id, name }) => ({ id, name })), { dataRoot });
        state.tagResult = null;
        state.tagValidation = null;
        state.revision++;
      }
      json(res, 200, result);
      return true;
    }

    if (url.pathname === '/api/smartstore-tags/harvest') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 태그 사전 학습을 시작해 주세요.');
      const extraSeeds = Array.isArray(b.extraSeeds)
        ? b.extraSeeds
        : String(b.extraSeeds || '').split(/[\s,/#\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 40);
      const seasons = Array.isArray(b.seasons)
        ? (b.seasons.length ? b.seasons : (extraSeeds.length ? [] : ['all']))
        : ['all'];
      state.tagHarvestProgress = { status: 'running', current: 0, total: 0, observedCount: 0, message: '전용 크롬 연결 중…' };
      job('smartstore-tag-harvest', async () => {
        try {
          const report = await smartBot.harvestTagDictionary({
            seasons,
            extraSeeds,
            onProgress: p => {
              state.tagHarvestProgress = {
                status: 'running',
                ...p,
                message: `네이버 공식 태그 수집 중 (${p.current}/${p.total} · ${p.seed} · 관측 ${p.observedCount}건)`,
              };
            },
          });
          state.tagHarvestProgress = {
            status: 'done',
            ...report,
            message: `완료 · 씨앗어 ${report.seedsQueried}개 조회 · 신규 ${report.added}개 추가 (누적 추가 학습 ${report.totalLearned}개)`,
          };
          state.revision++;
        } catch (err) {
          state.tagHarvestProgress = {
            status: 'error',
            message: err?.message || '태그 사전 학습 중 오류가 발생했습니다.',
          };
          throw err;
        }
      });
      json(res, 202, { ok: true, progress: state.tagHarvestProgress });
      return true;
    }

    if (['/api/smartstore-tags', '/api/smartstore-tags-validate'].includes(url.pathname)) {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 실행해 주세요.');
      if (!state.product || b.style !== state.product.style) throw Error('현재 상품 품번을 확인해 주세요.');
      const current = state.product, folder = state.folder, validateOnly = url.pathname.endsWith('-validate');
      if (b.selectedTags !== undefined) await saveSelectedProductTags(current, b.selectedTags, { dataRoot });
      job('smartstore-tags', async () => {
        let research = selectedProductTagResearch(current, { dataRoot });
        // 수동 저장된 태그 선택이 없으면 실측 황금 태그 10개 SEO 최적화를 자동 1회 선행 적용
        if (!validateOnly && b.selectedTags === undefined && !research.manual) {
          try {
            const storeConversionMap = storeConversionStore ? await storeConversionStore.getEntriesMap() : null;
            const optimized = await optimizeSmartstoreTagsSeo(current, {
              title: current.smartstoreName || current.name || '',
              naverCredentials: naverState.credentials,
              searchAdCredentials: searchAdState.credentials,
              searchAdClient,
              shoppingClient,
              storeConversionMap,
            });
            if (Array.isArray(optimized?.tags) && optimized.tags.length) {
              await saveSelectedProductTags(current, optimized.tags.map(({ id, name }) => ({ id, name })), { dataRoot });
              research = selectedProductTagResearch(current, { dataRoot });
              log(`황금 태그 ${optimized.tags.length}개 자동 SEO 선별 적용 (${optimized.source || '실측·매장학습'})`);
            }
          } catch {}
        }
        const report = await smartBot.runTags(current, { validateOnly, folder, research });
        if (state.product !== current) throw Error('작업 중 상품이 변경되었습니다.');
        if (validateOnly) state.tagValidation = report;
        else state.tagResult = report;
        await writeFile(path.join(folder, 'smartstore-tags-result.json'), JSON.stringify(report, null, 2));
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-ai-settings') {
      if (state.busy) throw Error('작업이 끝난 뒤 연결 설정을 변경해 주세요.');
      backgroundApiKeyState.value = await saveSmartstoreAIKey(dataRoot, b.apiKey);
      json(res, 200, { ok: true, configured: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-tags-search') {
      if (state.busy || !state.product || b.style !== state.product.style) throw Error('수집 완료 후 현재 품번으로 태그를 찾아 주세요.');
      json(res, 200, searchProductTags(state.product, b.query));
      return true;
    }

    if (url.pathname === '/api/smartstore-tags-remove') {
      if (state.busy || !state.product || b.style !== state.product.style) throw Error('현재 품번을 확인하고 작업 종료 후 태그를 삭제해 주세요.');
      const record = await removeProductTag(state.product, b.tag, { dataRoot });
      state.tagResult = null;
      state.tagValidation = null;
      json(res, 200, { ok: true, tags: record.tags });
      return true;
    }

    if (url.pathname === '/api/smartstore-tags-selection') {
      if (state.busy || !state.product || b.style !== state.product.style) throw Error('현재 품번의 태그 선택을 확인해 주세요.');
      const record = await saveSelectedProductTags(state.product, b.tags, { dataRoot });
      state.tagResult = null;
      state.tagValidation = null;
      json(res, 200, { ok: true, tags: record.tags, saved: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-tags-selected') {
      if (state.busy || !state.product || b.style !== state.product.style) throw Error('현재 품번의 태그 선택을 확인해 주세요.');
      const current = state.product, folder = state.folder;
      await saveSelectedProductTags(current, b.tags, { dataRoot });
      job('smartstore-tags', async () => {
        const report = await smartBot.runTags(current, { folder, research: selectedProductTagResearch(current, { dataRoot }) });
        state.tagResult = report;
        await writeFile(path.join(folder, 'smartstore-tags-result.json'), JSON.stringify(report, null, 2));
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-auto') {
      if (state.busy) throw Error('진행 중인 작업이 있습니다.');
      if (state.product?.photoSelectionPending) throw Error('사진을 먼저 선택하고 템플릿·추가이미지에 반영해 주세요.');
      const input = b.style, parsedInput = parseProductInput(input), key = backgroundApiKeyState.value;
      const previous = state.product, previousFolder = state.folder;
      const detailTemplate = resolveDetailTemplate(b.detailTemplate ?? previous?.detailTemplate);
      const selectedTitle = b.selectedTitle;
      const last = pendingSmartstoreRun;
      const retry = b.resumeId !== undefined;
      if (retry) {
        const ready = last?.checkpoint.ready;
        if (!ready || b.resumeId !== last.id) throw Error('이어서 진행할 이전 작업을 찾지 못했습니다. 현재 판매자 화면부터 확인해 주세요.');
        const p = ready.prepared;
        const sameInput = parsedInput.url ? parsedInput.url === p.sourceUrl : parsedInput.style === p.style;
        if (
          !sameInput || previous?.style !== p.style || previous?.sourceUrl !== p.sourceUrl || previousFolder !== ready.folder ||
          last.revision !== state.revision || detailTemplate !== p.detailTemplate ||
          (selectedTitle && (selectedTitle.style !== p.style || String(selectedTitle.title ?? '').trim() !== p.smartstoreName)) ||
          Object.entries(b.edits?.fields || {}).some(([name, value]) => name === 'smartstoreName' ? String(value).trim() !== p.smartstoreName : p.userEditedFields?.[name] !== value)
        ) {
          if (state.autoProgress?.retry?.id === last.id) state.autoProgress.retry = null;
          throw changedSmartstoreSource();
        }
      } else {
        if (last?.form && await last.formBinding?.verify().then(() => true, () => false)) {
          throw Error('이전 상품 입력이 이 화면에 남아 있습니다. 이어서 진행하거나 판매자센터에서 새 수정·복사등록 화면을 열어 주세요.');
        }
        releaseSmartstoreRun(last);
        if (b.edits) await productEdits.save(b.edits, previous?.style);
      }
      const run = retry ? last : { id: randomBytes(8).toString('hex'), checkpoint: {}, history: [], folder: null };
      const sourceUrlHint = previous && (parsedInput.style === previous.style || parsedInput.url === previous.sourceUrl) ? previous.sourceUrl : null;
      job('smartstore-auto', async () => {
        const signal = getActiveAbort().signal, progress = state.autoProgress, timings = {};
        progress.timings = timings;
        const checkCurrent = () => {
          signal.throwIfAborted();
          if (run.revision !== state.revision || state.product?.style !== run.style || state.folder !== run.folder) throw changedSmartstoreSource();
        };
        const verifySources = async (p, folder) => {
          checkCurrent();
          if (run.sourceStamp !== await smartstoreSourceStamp(p, folder, { dataRoot })) throw changedSmartstoreSource();
          checkCurrent();
        };
        let status = 'error';
        try {
          const result = await runSmartstoreAuto({
            input,
            apiKey: key,
            signal,
            log,
            checkpoint: run.checkpoint,
            verifyResume: async ready => {
              await run.formBinding?.verify();
              await run.editor?.binding?.verify();
              await verifySources(ready.prepared, ready.folder);
            },
            step: (name, label) => {
              state.autoStep = name;
              advanceSmartstoreProgress(progress, name);
              progress.stepLabel = label;
            },
            onTiming: (name, timing) => { timings[name] = timing; },
            preflight: p => smartBot.preflight(p, { run }),
            collect: async value => {
              const reused = previous?.gender === '남성' ? null : await reusableSmartstoreCollection(parsedInput, previous, previousFolder, { dataRoot });
              const folder = reused?.folder || path.join(dataRoot, 'smartstore-auto-' + Date.now());
              run.folder = folder;
              if (reused) log('현재 수집 자료 이어서 사용 · 공식몰 중복 수집 생략');
              let product = reused?.product || await collect(value, folder, log, () => signal.aborted, signal, { ...smartstoreCollectionOptions, sourceUrlHint });
              if (reused) await recoverCollectedSmartstoreMaterial(product, folder, signal);
              product.keywords = buildKeywords(product);
              product = await productEdits.apply(product);
              product.detailTemplate = detailTemplate;
              if (selectedTitle?.style === product.style) {
                Object.assign(product, applySelectedSmartstoreTitle(product, selectedTitle));
                log('현재 전용 상품명 그대로 사용');
              } else {
                product.smartstoreName = smartstoreTitle(product);
              }
              smartstorePlan(product, product.consumerPrice);
              return { product, folder };
            },
            onProduct: async (product, folder) => {
              run.style = product.style;
              state.product = product;
              state.folder = folder;
              state.photoPreparation = { style: product.style, status: 'preparing' };
              state.revision++;
            },
            onPrepared: async (product, folder) => {
              const listing = await publishPhotoPreview(product, folder);
              run.revision = state.revision;
              run.sourceStamp = await smartstoreSourceStamp(product, folder, { dataRoot });
              return listing;
            },
            prepare: (p, folder) => prepareSmartstoreWithColorRecovery(p, folder, colorRecoveryOptions(signal, key)),
            includeMain: false,
            render: async (p, folder) => {
              const output = path.join(folder, p.style + '_스마트스토어자동상세_' + Date.now() + '.png');
              const { detail, parts } = await renderSmartstoreUpload(p, folder, output, { signal, prepared: true });
              return { ...detail, path: output, parts };
            },
            upload: async (p, folder, { detail, preview, measure }) => {
              const uploadFiles = careLabels => [
                preview.main,
                ...preview.extras,
                ...careLabels,
                ...detail.parts.files,
                ...(detail.parts.video ? [detail.parts.video.file] : []),
              ];
              const assets = await measure('uploadFiles', async () => {
                if (!retry) await verifySources(p, folder);
                const careLabels = run.assets?.careLabels ?? await prepareCareLabelImages(p, folder, { dataRoot });
                const assetStamp = await smartstoreAssetStamp(uploadFiles(careLabels));
                if (run.assetStamp && run.assetStamp !== assetStamp) throw changedSmartstoreSource();
                run.assetStamp = assetStamp;
                return (run.assets = { main: preview.main, extras: preview.extras, careLabels });
              });
              return smartBot.uploadPrepared(p, folder, {
                ...assets,
                detailParts: detail.parts,
                preserveTags: true,
                measure,
                run,
                checkCurrent,
                verifyRetry: async () => {
                  await verifySources(p, folder);
                  if (run.assetStamp !== await smartstoreAssetStamp(uploadFiles(assets.careLabels))) throw changedSmartstoreSource();
                },
              });
            },
          });
          checkCurrent();
          await writeFile(path.join(result.folder, 'smartstore-auto-completed.json'), JSON.stringify(result, null, 2));
          state.autoStep = 'done';
          status = 'done';
          releaseSmartstoreRun(run);
        } catch (error) {
          status = signal.aborted ? 'stopped' : 'error';
          const changed = /^SMARTSTORE_RESUME_.*CHANGED$/.test(error.code || '');
          if (run.checkpoint.ready && (!signal.aborted || run.form)) {
            pendingSmartstoreRun = run;
            if (!signal.aborted && !changed) {
              progress.retry = { id: run.id, style: run.style, sourceUrl: run.checkpoint.ready.prepared.sourceUrl };
            }
          } else {
            releaseSmartstoreRun(run);
          }
          throw error;
        } finally {
          if (run.folder && run.style) {
            run.history.push({ startedAt: progress.startedAt, finishedAt: Date.now(), status, step: progress.step, timings });
            await writeFile(
              path.join(run.folder, 'smartstore-auto-timings.json'),
              JSON.stringify({ style: run.style, unit: 'ms', attempts: run.history }, null, 2)
            ).catch(() => log('구간 시간은 화면에서 확인할 수 있습니다. 기록 파일을 쓰지 못했습니다.'));
          }
        }
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-extra-only') {
      if (state.busy) throw Error('현재 작업이 끝난 뒤 추가사진을 첨부해 주세요.');
      const product = state.product, folder = state.folder, revision = state.revision;
      if (b.channel !== 'smartstore' || !product || !folder || b.style !== product.style || b.sourceUrl !== product.sourceUrl) {
        throw Error('현재 스마트스토어 상품을 확인해 주세요.');
      }
      if (product.photoSelectionPending) throw Error('사진을 먼저 선택하고 추가이미지에 반영해 주세요.');
      job('smartstore-extra-only', async () => {
        const signal = getActiveAbort().signal;
        const checkCurrent = () => {
          signal.throwIfAborted();
          if (state.product !== product || state.folder !== folder || state.revision !== revision) throw changedSmartstoreSource();
        };
        const { extras } = await prepareListingImages(product, folder, { dataRoot });
        checkCurrent();
        const previousRun = pendingSmartstoreRun;
        const run = previousRun?.revision === revision && previousRun.style === product.style && previousRun.folder === folder &&
          previousRun.checkpoint.ready?.prepared.sourceUrl === product.sourceUrl ? previousRun : undefined;
        const count = await smartBot.uploadExtraPhotos(product, extras, { checkCurrent, run });
        log('추가사진 ' + count + '장 첨부 확인 · 상품 저장 안 함');
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-import-photos') {
      if (state.busy) throw Error('현재 작업이 끝난 뒤 사진을 가져와 주세요.');
      if (!/^\d{6}$/.test(b.style || '')) throw Error('사진을 가져올 품번 6자리를 입력해 주세요.');
      if (b.edits && state.product) await productEdits.save(b.edits, state.product.style);
      const style = b.style;
      job('smartstore-import-photos', async () => {
        const signal = getActiveAbort().signal;
        log('기존 상품 착용사진 수집 · 판매자 상품코드로 조회');
        let product = state.product, folder = state.folder;
        if (!product || product.style !== style || !folder) {
          folder = path.join(dataRoot, style + '-photo-import-' + Date.now());
          product = await collect(style, folder, log, () => signal.aborted, signal, smartstoreCollectionOptions);
          signal.throwIfAborted();
          if (product.style !== style) throw Error('공식몰에서 수집한 품번이 다릅니다.');
        }
        product = await productEdits.apply(product);
        state.product = product;
        state.folder = folder;
        state.photoImport = null;
        state.revision++;
        const { product: prepared, stage, result } = await importSmartstoreColorPhotos(product, folder, colorRecoveryOptions(signal));
        await publishPhotoPreview(prepared, folder);
        state.photoImport = {
          ...stage,
          status: 'applied',
          selectedCount: result.selectedCount,
          detailReady: (prepared.smartstoreDetail?.sellingPoints?.length || 0) >= 2 && prepared.smartstoreDetail?.sellingPointReview?.status !== 'needs-review',
        };
        if (!state.photoImport.detailReady) log('사진 수집·연결 완료 · 템플릿 준비 상태를 확인해 주세요.');
        log('색상별 사진 전체 ' + result.selectedCount + '장 자동 반영 완료 · 상세 템플릿 업데이트 · 상품 저장 안 함');
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-import-photos-apply') {
      if (state.busy) throw Error('현재 작업이 끝난 뒤 사진을 적용해 주세요.');
      if (!state.product || !state.folder || b.style !== state.product.style || state.photoImport?.style !== b.style) {
        throw Error('사진을 가져온 현재 품번을 확인해 주세요.');
      }
      const product = await productEdits.apply(state.product), folder = state.folder;
      job('smartstore-import-photos', async () => {
        const signal = getActiveAbort().signal;
        const result = await applyImportedPhotos(product, folder, b.photos, { dataRoot, signal });
        signal.throwIfAborted();
        const prepared = await prepareSmartstoreAuto(product, folder, { dataRoot, signal, log });
        signal.throwIfAborted();
        assertImportedPhotoCoverage(state.photoImport, prepared, b.photos, { requireSellingPoints: false });
        await writeFile(path.join(folder, 'product.json'), JSON.stringify(prepared, null, 2));
        await publishPhotoPreview(prepared, folder);
        state.photoImport = { ...state.photoImport, status: 'applied', selectedCount: result.selectedCount };
        log('착용사진 ' + result.selectedCount + '장 적용 · 품번 폴더 보관 · 추가이미지와 색상별 상세 템플릿 반영 · 판매자센터 저장 안 함');
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-two-choice-save') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 저장해 주세요.');
      json(res, 200, await saveTwoChoicePackage(dataRoot, b.id, b.revision, b.kind));
      return true;
    }

    if (url.pathname === '/api/smartstore-two-choice-upload') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 상세를 준비해 주세요.');
      const bundle = await twoChoiceUploadParts(dataRoot, b.id, b.revision);
      job('smartstore-detail-only', async () => {
        const signal = getActiveAbort().signal;
        log('두 상품 선택형 상세 준비 · ' + bundle.manifest.label);
        const result = await smartBot.uploadTwoChoiceDetail(bundle, { signal });
        if (!result.editorPrepared) throw Error('두 상품 상세 편집기 준비 확인이 끝나지 않았습니다.');
        log('두 상품 상세 첨부 준비 완료 · 편집기 등록·상품 저장 안 함');
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-batch-detail/enqueue') {
      const result = await batchDetailQueue.enqueue({
        text: b.text,
        styles: b.styles,
        template: b.template,
        recoverFromSmartstore: b.recoverFromSmartstore,
        force: b.force === true,
      });
      json(res, 200, result);
      return true;
    }
    if (url.pathname === '/api/smartstore-batch-detail/toggle') {
      json(res, 200, await batchDetailQueue.toggle(b.enabled));
      return true;
    }
    if (url.pathname === '/api/smartstore-batch-detail/template') {
      json(res, 200, await batchDetailQueue.setTemplate(b.template));
      return true;
    }
    if (url.pathname === '/api/smartstore-batch-detail/options') {
      json(res, 200, await batchDetailQueue.setOptions({
        template: b.template,
        recoverFromSmartstore: b.recoverFromSmartstore,
      }));
      return true;
    }
    if (url.pathname === '/api/smartstore-batch-detail/retry') {
      json(res, 200, await batchDetailQueue.retry(b.style || null));
      return true;
    }
    if (url.pathname === '/api/smartstore-batch-detail/remove') {
      json(res, 200, await batchDetailQueue.remove(String(b.style || '').trim()));
      return true;
    }
    if (url.pathname === '/api/smartstore-batch-detail/clear') {
      json(res, 200, await batchDetailQueue.clear(b.mode === 'replaced' ? 'replaced' : 'all'));
      return true;
    }
    if (url.pathname === '/api/smartstore-batch-detail/replace-active') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 실행해 주세요.');
      const qStatus = await batchDetailQueue.status();
      const targetTemplate = b.template !== undefined ? resolveDetailTemplate(b.template) : qStatus.template;
      const rawOverride = String(b.overrideStyle ?? '').trim();
      if (rawOverride && !/^\d{6}$/.test(rawOverride)) {
        throw Error('직접 지정할 품번은 숫자 6자리로 입력해 주세요.');
      }
      const overrideStyle = rawOverride || null;
      const allowStyleOverride = Boolean(overrideStyle);
      smartBot.stopped = false;
      job('smartstore-detail-only', async () => {
        const signal = getActiveAbort().signal;
        const started = Date.now();
        log(`열린 스마트스토어 조회/수정 화면 확인 시작 · 적용 템플릿 ${targetTemplate}${overrideStyle ? ` · 사용자 지정 품번 ${overrideStyle} (판매자코드 미변경)` : ''}`);
        const detected = await smartBot.detectDetailEditPage();
        signal.throwIfAborted();
        if (!detected.ok) throw Error(detected.message || '조회/수정 화면을 확인하지 못했습니다.');
        const style = overrideStyle || detected.style;
        if (!style) {
          throw Error('열린 화면의 판매자 상품코드에서 6자리 품번을 찾지 못했습니다. [🔍 열린 화면 품번·사진 확인] 후 추천 후보를 선택하거나 [직접 품번 지정] 칸에 6자리 품번을 입력해 주세요.');
        }
        log(overrideStyle
          ? `사용자 직접 지정 품번 사용 · ${style} (열린 화면 판매자코드: ${detected.sellerCode || '없음'} · 판매자코드 미변경)`
          : `품번 자동감지 완료 · ${style} (판매자코드: ${detected.sellerCode})`);

        let prepared = await batchDetailQueue.getPrepared(style, targetTemplate);
        let recoveredPhotoCount = 0;
        if (prepared) {
          log(`사전 일괄 렌더본 즉시 재사용 · ${style} (템플릿 ${targetTemplate} · ${prepared.parts.files.length}장 · 수집/렌더 대기 0초)`);
        } else {
          log(`사전 렌더본 없음 · ${style} 사진 확인(없으면 열린 수정 화면에서 기존 사진 자동 추출) 후 템플릿 ${targetTemplate}로 재조립합니다…`);
          prepared = await prepareAndRenderStyleForBatch(style, targetTemplate, {
            signal,
            photoRecoveryMode: 'open-edit',
            allowStyleOverride,
            verboseLog: log,
          });
          recoveredPhotoCount = Number(prepared.recoveredPhotoCount || 0);
          signal.throwIfAborted();
          log(`새 템플릿 재조립·렌더 완료 · ${style} (${prepared.parts.files.length}장${recoveredPhotoCount > 0 ? ` · 기존사진 ${recoveredPhotoCount}장 회수 보존` : ''})`);
        }

        state.product = prepared.product;
        state.folder = prepared.folder;
        state.revision++;

        await runSmartstoreDetailOnly({
          product: prepared.product,
          folder: prepared.folder,
          signal,
          log,
          connect: p => smartBot.preflightDetailOnly(p, { allowStyleOverride }),
          render: async () => prepared.parts,
          upload: (p, folder, parts) => smartBot.updateDetailOnly(p, folder, parts, { allowStyleOverride }),
        });

        const durationSec = Number(((Date.now() - started) / 1000).toFixed(1));
        await batchDetailQueue.markReplaced(style, {
          title: prepared.product.smartstoreName || prepared.product.name || detected.productName || style,
          template: targetTemplate,
          durationSec,
          recoveredPhotoCount,
        });
        log(`상세 이식 완료 · ${style} (${durationSec}초${recoveredPhotoCount > 0 ? ` · 기존사진 ${recoveredPhotoCount}장 회수·품번 폴더 보존` : ''}) · 판매자센터에서 확인 후 [저장하기]를 누르세요.`);
      });
      json(res, 202, { ok: true, template: targetTemplate, overrideStyle });
      return true;
    }

    if (url.pathname === '/api/smartstore-detail-only') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 상세설명만 교체해 주세요.');
      if (!state.product || !state.folder) throw Error('먼저 현재 상품 정보와 상세 미리보기를 준비해 주세요.');
      if (b.product?.style !== state.product.style) throw Error('현재 상품의 품번을 다시 확인해 주세요.');
      const { edits, detailTemplate } = extractSmartstoreEdits(b.product, state.product.detailTemplate, { sliceStrings: true });
      const product = { ...state.product, ...edits, detailTemplate };
      const folder = state.folder;
      smartBot.stopped = false;
      job('smartstore-detail-only', async () => {
        const signal = getActiveAbort().signal;
        await runSmartstoreDetailOnly({
          product,
          folder,
          signal,
          log,
          connect: p => smartBot.preflightDetailOnly(p),
          render: async (p, folder) => {
            const output = path.join(folder, p.style + '_상세설명만수정_' + Date.now() + '.png');
            const started = Date.now();
            const { detail, parts } = await renderSmartstoreUpload(p, folder, output, { signal });
            log('상세이미지·첨부 파일 준비 완료 · ' + ((Date.now() - started) / 1000).toFixed(1) + '초' + (detail.renderCacheHit ? ' · 기존 이미지 재사용' : ''));
            return parts;
          },
          upload: (p, folder, parts) => smartBot.updateDetailOnly(p, folder, parts),
        });
      });
      json(res, 202, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-open') {
      if (state.busy) throw Error('진행 중인 작업이 있습니다.');
      try {
        await smartBot.open();
      } finally {
        await smartBot.releaseConnection?.().catch(() => {});
      }
      json(res, 200, { ok: true });
      return true;
    }

    if (url.pathname === '/api/smartstore-plan' || url.pathname === '/api/smartstore-test') {
      assertSmartstoreInputTitle(smartstoreTitle(b.product), b.product?.smartstoreNameUserEdited);
      if (!b.product?.smartstoreNameUserEdited && hasDuplicateTitleMeaning(b.product, smartstoreTitle(b.product))) {
        throw Error('스마트스토어 상품명에 같은 의미의 단어가 반복됩니다. 중복 표현을 제거해 주세요.');
      }
      if (state.busy) throw Error('진행 중인 작업이 있습니다.');
      if (!state.product || b.product?.style !== state.product.style) throw Error('먼저 해당 상품을 수집해 주세요.');
      if (b.finalize || b.save) throw Error('스마트스토어 연결은 저장 없는 입력 테스트만 지원합니다.');
      const p = {
        ...state.product,
        ...b.product,
        images: state.product.images,
        originalDetailUrl: state.product.originalDetailUrl,
        colorImages: state.product.colorImages,
        sourceCategory: state.product.sourceCategory,
      };
      const plan = smartstorePlan(p, b.salePrice);
      if (url.pathname === '/api/smartstore-plan') {
        const assets = { main: await prepareMainImage(state.folder), extras: [] };
        for (const key of ['extra1', 'extra2']) {
          if (p.images[key]) assets.extras.push(await prepareMainImage(state.folder, key));
        }
        json(res, 200, { plan, assets });
        return true;
      }
      bot.stopped = false;
      smartBot.stopped = false;
      job('smartstore', () => smartBot.run(p, state.folder, plan.salePrice, b.includeImages === true));
      json(res, 202, { ok: true });
      return true;
    }

    return false;
  }

  return { handleGet, handlePost, abortWarmup, pauseBatchDetail, stopBatchDetail };
}
