// SEO·검색광고·쇼핑인사이트·키워드 파인더·매장학습·다중 품번 보관함 라우터
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { auditLotteSeo, optimizeLotteSeo } from './lotte-seo.mjs';
import { hasSearchAdCredentials, saveSearchAdCredentials, maskCustomerId } from './naver-searchad.mjs';
import {
  INSIGHT_CATEGORY_OPTIONS,
  COMMON_APPAREL_CATEGORIES,
  lookupKeywords,
  fetchKeywordShoppingInsightDetail,
  fetchKeywordGenderSummary,
  resolveKeywordMainCategory,
  saveUserVerifiedCategory,
  parseCategoryDistributionText,
  inspectItemscoutCategoryViaChrome,
  inspectNaverShopCategoryViaChrome,
  detectItemscoutExtensionInProfile,
  buildProductCompareSets,
  resolveProductByStyle,
} from './keyword-finder.mjs';
import { hasShoppingInsightCredentials } from './naver-shopping.mjs';
import { parsePrequeueStyles } from './prequeue-batch.mjs';
import { verifyNaver } from './naver-keywords.mjs';
import { createExpandedTitleOptimizer as createNaverTitleOptimizer } from './naver-smart-title.mjs';
import { assertAdultProduct } from './product.mjs';
import { applyExtraExclusions } from './main-image.mjs';
import { optimizeSmartstoreTitleSeo, optimizeSmartstoreTagsSeo } from './smartstore-seo.mjs';
import {
  buildSmartstoreSeoTopText,
  buildSmartstoreSeoBottomText,
  resolveSmartstoreSeoText,
  pickDistinctTopKeywords,
  loadCachedProductForSeoText,
} from './smartstore-seo-text.mjs';
import { buildSalesRevisionPackage } from './store-sales-diagnostics.mjs';

export function setLotteSeoInsights(state, style, seo) {
  if (!seo) {
    state.lotteSeoInsights = null;
    return;
  }
  state.lotteSeoInsights = {
    style,
    titleInsights: seo.titleInsights,
    searchAdTop: seo.searchAdTop,
    notes: seo.notes,
    usedSearchAdApi: seo.usedSearchAdApi,
    usedShoppingApi: seo.usedShoppingApi,
    storeMatchedCount: seo.storeMatchedCount || 0,
    updatedAt: Date.now(),
  };
}

export function createSeoRoutes({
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
  collectProductForRevision,
  productEdits,
  startNoticeMaterialReview,
  startPhotoColorDraft,
}) {
  async function handleEarly(req, res, url) {
    // 네이버 검색광고 공식 API 설정
    if (req.method === 'GET' && url.pathname === '/api/naver-searchad-status') {
      json(res, 200, {
        configured: hasSearchAdCredentials(searchAdState.credentials),
        customerIdMasked: maskCustomerId(searchAdState.credentials.customerId),
      });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/naver-searchad-settings') {
      if (state.busy) {
        json(res, 409, { error: '진행 중인 작업이 끝난 뒤 설정을 변경해 주세요.' });
        return true;
      }
      const b = await body(req);
      if (b.clear) {
        searchAdState.credentials = await saveSearchAdCredentials(dataRoot, { clear: true });
        json(res, 200, { configured: false, customerIdMasked: '', message: '네이버 검색광고 API 저장 정보를 삭제했습니다.' });
        return true;
      }
      const candidate = {
        customerId: String(b.customerId || '').trim(),
        apiLicense: String(b.apiLicense || '').trim(),
        secretKey: String(b.secretKey || '').trim(),
      };
      if (!/^\d{3,20}$/.test(candidate.customerId)) {
        json(res, 400, { error: 'Customer ID는 숫자로 입력해 주세요.' });
        return true;
      }
      if (!/^\S{10,200}$/.test(candidate.apiLicense) || !/^\S{10,200}$/.test(candidate.secretKey)) {
        json(res, 400, { error: '액세스 라이선스(API Key)와 비밀키(Secret Key)를 확인해 주세요.' });
        return true;
      }
      const verified = await searchAdClient.verify(candidate);
      searchAdState.credentials = await saveSearchAdCredentials(dataRoot, candidate);
      json(res, 200, {
        configured: true,
        customerIdMasked: maskCustomerId(searchAdState.credentials.customerId),
        ...verified,
        message: '네이버 검색광고 공식 API 연결을 확인하고 저장했습니다.',
      });
      return true;
    }

    // 키워드 파인더
    if (req.method === 'GET' && url.pathname === '/api/keyword-finder/status') {
      const extInfo = await detectItemscoutExtensionInProfile(dataRoot);
      json(res, 200, {
        searchAdConfigured: hasSearchAdCredentials(searchAdState.credentials),
        searchAdCustomerIdMasked: maskCustomerId(searchAdState.credentials.customerId),
        shoppingInsightConfigured: hasShoppingInsightCredentials(naverState.credentials),
        itemscoutExtensionInstalled: !!extInfo.installed,
        categories: INSIGHT_CATEGORY_OPTIONS,
        apparelCategories: COMMON_APPAREL_CATEGORIES,
      });
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/keyword-finder/active-product') {
      const p = state.product;
      if (!p) {
        json(res, 200, { hasProduct: false, sets: [], keywords: [], category: '50000000', label: '' });
        return true;
      }
      const built = buildProductCompareSets(p);
      json(res, 200, { hasProduct: built.sets.length > 0, ...built });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/keyword-finder/style') {
      const b = await body(req);
      const product = await resolveProductByStyle(b.style, { activeProduct: state.product, dataRoot });
      const built = buildProductCompareSets(product);
      json(res, 200, { hasProduct: built.sets.length > 0, ...built });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/keyword-finder/lookup') {
      const b = await body(req);
      const result = await lookupKeywords({
        keywords: b.keywords,
        category: b.category,
        searchAdCredentials: searchAdState.credentials,
        searchAdClient,
        naverCredentials: naverState.credentials,
      });
      json(res, 200, result);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/keyword-finder/insight') {
      const b = await body(req);
      const result = await fetchKeywordShoppingInsightDetail(b.keyword, {
        category: b.category,
        monthlySearch: Number(b.monthlySearch) || 0,
        naverCredentials: naverState.credentials,
      });
      json(res, 200, result);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/keyword-finder/gender') {
      const b = await body(req);
      const result = await fetchKeywordGenderSummary(b.keyword, {
        category: b.category,
        naverCredentials: naverState.credentials,
      });
      const mainCategory = resolveKeywordMainCategory(b.keyword, result);
      json(res, 200, { keyword: b.keyword, gender: result, mainCategory });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/keyword-finder/category') {
      const b = await body(req);
      await saveUserVerifiedCategory({
        keyword: b.keyword,
        primary: b.primary,
        percent: b.percent,
        secondary: b.secondary,
        clear: Boolean(b.clear),
      });
      const genderSummary = b.gender || await fetchKeywordGenderSummary(b.keyword, {
        category: b.category,
        naverCredentials: naverState.credentials,
      });
      const mainCategory = resolveKeywordMainCategory(b.keyword, genderSummary);
      json(res, 200, { ok: true, keyword: b.keyword, mainCategory });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/keyword-finder/category/parse-paste') {
      const b = await body(req);
      const parsed = parseCategoryDistributionText(b.text || '');
      json(res, 200, parsed);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/keyword-finder/category/live-check') {
      const b = await body(req);
      const kw = String(b.keyword || '').trim();
      if (!kw) {
        json(res, 400, { ok: false, error: '확인할 키워드를 입력해 주세요.' });
        return true;
      }
      const checked = await inspectItemscoutCategoryViaChrome({ keyword: kw, dataRoot, log });
      if (!checked.ok) {
        json(res, 200, { ...checked, keyword: kw });
        return true;
      }
      await saveUserVerifiedCategory({
        keyword: kw,
        primary: checked.primary,
        percent: checked.percent,
        secondary: checked.secondary,
      });
      const genderSummary = b.gender || await fetchKeywordGenderSummary(kw, {
        category: b.category,
        naverCredentials: naverState.credentials,
      });
      const mainCategory = resolveKeywordMainCategory(kw, genderSummary);
      json(res, 200, {
        ok: true,
        keyword: kw,
        sourceType: checked.sourceType,
        sourceUrl: checked.sourceUrl || '',
        itemCount: checked.itemCount ?? null,
        competitionRatio: checked.competitionRatio ?? null,
        sampleCount: checked.sampleCount || null,
        note: checked.note || '',
        parsed: {
          primary: checked.primary,
          percent: checked.percent,
          secondary: checked.secondary,
          items: checked.items || [],
        },
        mainCategory,
      });
      return true;
    }

    // 쇼핑 인사이트 상태/검증
    if (req.method === 'GET' && url.pathname === '/api/naver-shopping-status') {
      const stats = await shoppingClient.getStats();
      json(res, 200, {
        configured: hasShoppingInsightCredentials(naverState.credentials),
        source: 'NAVER API HUB (기존 키 자동 공유)',
        ...stats,
      });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/naver-shopping-verify') {
      const verified = await shoppingClient.verify(naverState.credentials);
      const stats = await shoppingClient.getStats();
      json(res, 200, {
        configured: true,
        ...verified,
        ...stats,
        message: '기존 NAVER API HUB 키로 쇼핑 인사이트 연동이 정상 확인되었습니다.',
      });
      return true;
    }

    // 신상품 보관함 · 다중 품번 미리 준비
    if (req.method === 'GET' && url.pathname === '/api/prequeue/status') {
      await newProductPrequeue.ready;
      json(res, 200, newProductPrequeue.state);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/prequeue/toggle') {
      const b = await body(req);
      json(res, 200, await newProductPrequeue.setEnabled(b.enabled !== false));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/prequeue/enqueue') {
      const b = await body(req);
      const resEnq = await newProductPrequeue.enqueueOne({ style: b.style, rawName: b.rawName || '', sourceUrl: b.sourceUrl || '' });
      json(res, 200, { ...resEnq, state: newProductPrequeue.state });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/prequeue/enqueue-batch') {
      const b = await body(req);
      const parsed = parsePrequeueStyles(b.styles ?? b.text ?? '');
      if (!parsed.styles.length) {
        json(res, 400, { error: '유효한 6자리 품번을 한 개 이상 입력해 주세요.', invalid: parsed.invalid });
        return true;
      }
      const added = [], skipped = [];
      for (const style of parsed.styles) {
        const r = await newProductPrequeue.enqueueOne({ style });
        if (r?.queued || r?.ok) added.push(style);
        else skipped.push({ style, reason: r?.reason || 'already' });
      }
      json(res, 200, {
        ok: true,
        added,
        skipped,
        invalid: parsed.invalid,
        duplicateCount: parsed.duplicateCount,
        truncatedCount: parsed.truncatedCount,
        state: newProductPrequeue.state,
      });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/prequeue/dismiss') {
      const b = await body(req);
      const resDis = await newProductPrequeue.dismiss(b.style);
      json(res, 200, { ...resDis, state: newProductPrequeue.state });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/prequeue/load') {
      if (state.busy) {
        json(res, 409, { error: '현재 진행 중인 작업이 끝난 뒤 불러와 주세요.' });
        return true;
      }
      const b = await body(req);
      const cleanStyle = String(b.style || '').replace(/\D/g, '').slice(0, 6);
      const folder = path.join(dataRoot, `${cleanStyle || 'archive'}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
      const loaded = await newProductPrequeue.loadFromArchive(cleanStyle, folder);
      if (!loaded) {
        json(res, 404, { error: '드라이브 보관함에 해당 품번의 준비본이 없습니다.' });
        return true;
      }
      const { payload } = loaded;
      const loadedProduct = await productEdits.apply({ ...payload.product });
      assertAdultProduct(loadedProduct);
      await applyExtraExclusions(folder, loadedProduct);
      state.product = loadedProduct;
      state.folder = folder;
      state.photoPreparation = null;
      state.error = null;
      state.phase = 'done';
      setLotteSeoInsights(state, loadedProduct.style, payload.lotteSeo || null);
      state.revision++;
      startNoticeMaterialReview(loadedProduct, folder);
      if (b.channel === 'smartstore') {
        loadedProduct.photoSelectionPending = true;
        delete loadedProduct.smartstoreDetail;
        state.photoPreparation = {
          style: loadedProduct.style,
          status: 'selecting',
          message: '사전 준비된 매장 사진 색상 초안을 불러오고 있습니다. 확인 후 반영하면 템플릿을 만듭니다.',
        };
        await writeFile(path.join(folder, 'product.json'), JSON.stringify(loadedProduct, null, 2)).catch(() => {});
        startPhotoColorDraft(loadedProduct, folder);
      }
      log(`드라이브 보관본 불러오기 완료 · ${loadedProduct.style} (${loadedProduct.name})${b.channel === 'smartstore' ? ' · 스마트스토어 사진 초안 연동' : ''}`);
      json(res, 200, {
        ok: true,
        style: loadedProduct.style,
        name: loadedProduct.name,
        archive: loaded.archive,
        smartstoreSeo: payload.smartstoreSeo || null,
        state: newProductPrequeue.state,
      });
      return true;
    }

    // 매장 판매 학습 및 SALES 4분면 SEO 진단
    if (req.method === 'GET' && url.pathname === '/api/store-learning/status') {
      json(res, 200, await storeConversionStore.getSummary());
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/store-learning/upload') {
      const b = await body(req, 15000000);
      if (!b.contentBase64 || typeof b.contentBase64 !== 'string') {
        json(res, 400, { error: '업로드할 엑셀/CSV 파일 내용이 없습니다.' });
        return true;
      }
      const buf = Buffer.from(b.contentBase64, 'base64');
      const result = storeSalesDiagnostics
        ? await storeSalesDiagnostics.importFileBuffer(buf, {
          filename: b.filename || '',
          channel: b.channel || 'all',
          force: b.force === true,
        })
        : await storeConversionStore.importFileBuffer(buf, {
          filename: b.filename || '',
          channel: b.channel || 'all',
          force: b.force === true,
        });
      json(res, 200, result);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/store-learning/clear') {
      json(res, 200, { ok: true, summary: await storeConversionStore.clear() });
      return true;
    }
    if (req.method === 'GET' && url.pathname === '/api/store-sales-diagnostics') {
      if (!storeSalesDiagnostics) {
        json(res, 200, { hasData: false, diagnostics: null, storeLearningSummary: await storeConversionStore.getSummary() });
        return true;
      }
      json(res, 200, await storeSalesDiagnostics.getState());
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/store-sales-diagnostics/upload') {
      const b = await body(req, 16000000);
      if (!b.contentBase64 || typeof b.contentBase64 !== 'string') {
        json(res, 400, { error: '업로드할 엑셀(.xlsx/.csv/.xls) 파일 내용이 없습니다.' });
        return true;
      }
      if (!storeSalesDiagnostics) {
        json(res, 503, { error: '매장 SALES 진단 모듈이 초기화되지 않았습니다.' });
        return true;
      }
      const buf = Buffer.from(b.contentBase64, 'base64');
      const result = await storeSalesDiagnostics.importFileBuffer(buf, {
        filename: b.filename || '',
        channel: b.channel || 'smartstore',
        force: b.force === true,
      });
      if (result.kind === 'sales-diagnostics') {
        const s = result.diagnostics?.summary || {};
        log(`매장 SALES 4분면 진단 완료 · ${s.productCount || 0}개 상품 (확장 ${s.counts?.expand || 0} · 점검 ${s.counts?.inspect || 0} · 보호 ${s.counts?.protect || 0} · 급락 ${s.counts?.dropping || 0}) · 학습 키워드 ${result.storeLearningSummary?.totalKeywords || 0}개`);
      } else {
        log(`매장 검색어 학습 완료 · 누적 키워드 ${result.storeLearningSummary?.totalKeywords || 0}개`);
      }
      json(res, 200, result);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/store-sales-diagnostics/clear') {
      const b = await body(req);
      if (!storeSalesDiagnostics) {
        json(res, 200, { ok: true, hasData: false, diagnostics: null });
        return true;
      }
      json(res, 200, await storeSalesDiagnostics.clear({ clearKeywords: b.clearKeywords === true }));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/store-sales-diagnostics/alias') {
      const b = await body(req);
      if (!storeSalesDiagnostics) {
        json(res, 503, { error: '매장 SALES 진단 모듈이 초기화되지 않았습니다.' });
        return true;
      }
      const nextState = await storeSalesDiagnostics.setStyleAlias({
        channelProductId: b.channelProductId || '',
        styleHint: b.styleHint || '',
        name: b.name || '',
        category: b.category || '',
        style: b.style || '',
      });
      log(`매장 SALES 원번호 연결 저장 · ${b.styleHint || b.channelProductId || '상품'} → ${String(b.style || '').replace(/\D/g, '').slice(0, 6)}`);
      json(res, 200, nextState);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/store-sales-diagnostics/done') {
      const b = await body(req);
      if (!storeSalesDiagnostics) {
        json(res, 503, { error: '매장 SALES 진단 모듈이 초기화되지 않았습니다.' });
        return true;
      }
      const nextState = await storeSalesDiagnostics.setRevisionDone({
        done: b.done !== false,
        key: b.key || '',
        channelProductId: b.channelProductId || '',
        style: b.style || '',
        name: b.name || '',
        category: b.category || '',
        updatedTitle: b.updatedTitle || '',
        metrics: b.metrics && typeof b.metrics === 'object' ? b.metrics : {},
        periodLabel: b.periodLabel || '',
      });
      log(`매장 SALES ${b.done === false ? '미완료 복원' : '수정 완료 처리'} · ${b.style || b.name || b.channelProductId || '상품'}`);
      json(res, 200, nextState);
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/store-sales-diagnostics/revision') {
      const b = await body(req);
      const cleanStyle = String(b.style || '').replace(/\D/g, '').slice(0, 6);
      if (cleanStyle.length !== 6) {
        json(res, 400, { error: '수정본 생성을 위해 6자리 품번을 확인해 주세요.' });
        return true;
      }
      let product = null;
      let dataSource = 'cache';
      if (state.product && String(state.product.style) === cleanStyle) {
        product = state.product;
        dataSource = 'active';
      } else {
        product = await loadCachedProductForSeoText(dataRoot, cleanStyle, { productEdits });
        dataSource = 'cache';
      }
      if (!product && typeof collectProductForRevision === 'function') {
        if (state.busy) {
          json(res, 409, { error: '현재 다른 작업이 진행 중입니다. 완료 후 수정본을 생성해 주세요.' });
          return true;
        }
        product = await collectProductForRevision(cleanStyle);
        dataSource = 'collected';
      }
      if (!product) {
        json(res, 404, { error: `품번 ${cleanStyle}의 상품 정보를 찾지 못했습니다. 품번 앞자리를 확인해 주세요.` });
        return true;
      }
      const storeConversionMap = await storeConversionStore.getEntriesMap();
      const titleResult = await optimizeSmartstoreTitleSeo(product, {
        naverCredentials: naverState.credentials,
        searchAdCredentials: searchAdState.credentials,
        searchAdClient,
        shoppingClient,
        storeConversionMap,
      });
      const recommendedTitle = titleResult?.title || product.smartstoreName || product.name || '';
      const productWithTitle = { ...product, smartstoreName: recommendedTitle };
      const tagsResult = await optimizeSmartstoreTagsSeo(productWithTitle, {
        title: recommendedTitle,
        naverCredentials: naverState.credentials,
        searchAdCredentials: searchAdState.credentials,
        searchAdClient,
        shoppingClient,
        storeConversionMap,
      });
      const topKeywords = pickDistinctTopKeywords(
        [
          ...(tagsResult?.tags || []).map(t => t?.name || t),
          ...(titleResult?.candidates || []).map(c => c?.keyword || ''),
        ],
        { title: recommendedTitle, product: productWithTitle, max: 4 },
      );
      const autoTop = buildSmartstoreSeoTopText(productWithTitle, topKeywords);
      const autoBottom = buildSmartstoreSeoBottomText(productWithTitle, topKeywords);
      const resolvedSeo = resolveSmartstoreSeoText(productWithTitle, { text: autoTop, bottomText: autoBottom });

      const pkg = buildSalesRevisionPackage(productWithTitle, {
        currentName: String(b.currentName || ''),
        quadrant: String(b.quadrant || 'normal'),
        hints: Array.isArray(b.hints) ? b.hints : [],
        metrics: b.metrics && typeof b.metrics === 'object' ? b.metrics : {},
        titleResult,
        tagsResult,
        topText: resolvedSeo.text,
        bottomText: resolvedSeo.bottomText,
        dataSource,
      });
      log(`매장 SALES 수정본 생성 완료 · ${cleanStyle} (${dataSource === 'collected' ? '공식몰 신규 수집' : '로컬 캐시'}) · 태그 ${pkg.tagsRecommendation.tags.length}개 · 상세 SEO ${pkg.seoTextRecommendation.totalChars}자`);
      json(res, 200, pkg);
      return true;
    }

    // 롯데ON SEO 분석·최적화
    if (req.method === 'GET' && url.pathname === '/api/lotte-seo-insights') {
      const curStyle = state.product?.style || '';
      const ins = state.lotteSeoInsights && state.lotteSeoInsights.style === curStyle ? state.lotteSeoInsights : null;
      json(res, 200, { style: curStyle, insights: ins });
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/lotte-seo-audit') {
      const b = await body(req);
      json(res, 200, auditLotteSeo({ name: b.name, keywords: b.keywords, product: state.product }));
      return true;
    }
    if (req.method === 'POST' && url.pathname === '/api/lotte-seo-optimize') {
      if (!state.product) {
        json(res, 400, { error: '먼저 상품을 수집해 주세요.' });
        return true;
      }
      const b = await body(req);
      if (b.style && b.style !== state.product.style) {
        json(res, 409, { error: '현재 수집한 상품의 품번을 확인해 주세요.' });
        return true;
      }
      const storeConversionMap = await storeConversionStore.getEntriesMap();
      const result = await optimizeLotteSeo(state.product, {
        currentTitle: b.name,
        naverCredentials: naverState.credentials,
        searchAdCredentials: searchAdState.credentials,
        searchAdClient,
        shoppingClient,
        storeConversionMap,
      });
      setLotteSeoInsights(state, state.product.style, result);
      if (b.apply === true) {
        await productEdits.clearFields(state.product.style, ['name', 'keywords']);
        state.product.name = result.title;
        state.product.keywords = result.keywords;
        if (state.product.userEditedFields) {
          delete state.product.userEditedFields.name;
          delete state.product.userEditedFields.keywords;
        }
        state.revision++;
      }
      json(res, 200, result);
      return true;
    }

    return false;
  }

  async function handleChannelPost(req, res, url, b) {
    if (url.pathname === '/api/naver-verify') {
      json(res, 200, await naverState.ensureConnection());
      return true;
    }
    if (url.pathname === '/api/naver-keywords') {
      if (state.busy || !state.product || b.style !== state.product.style) throw Error('수집 완료 후 현재 상품으로 다시 조회해 주세요.');
      const current = state.product;
      const storeConversionMap = await storeConversionStore.getEntriesMap();
      const seo = await optimizeLotteSeo(current, {
        currentTitle: current.name,
        naverCredentials: naverState.credentials,
        searchAdCredentials: searchAdState.credentials,
        searchAdClient,
        shoppingClient,
        storeConversionMap,
      });
      if (state.busy || state.product !== current) throw Error('상품이 변경되어 키워드를 적용하지 않았습니다.');
      const period = {
        startDate: new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
      };
      const shopSuffix = seo.usedShoppingApi
        ? ' + 쇼핑인사이트 실시간 검증'
        : (seo.shoppingVerifiedCount > 0 ? ' + 누적 쇼핑인사이트 검증' : '');
      json(res, 200, {
        keywords: seo.keywords,
        length: seo.keywords.length,
        period,
        source: (seo.usedSearchAdApi
          ? '롯데ON SEO · 네이버 검색광고 월간검색량'
          : (seo.usedNaverApi ? '롯데ON SEO · 네이버 데이터랩 검색 상대지수' : '롯데ON SEO · 팩트+ItemScout 조합 규칙')) + shopSuffix,
        needsMoreKeywords: seo.keywords.length < 35,
        audit: seo.audit,
      });
      return true;
    }
    if (url.pathname === '/api/naver-settings') {
      if (state.busy) throw Error('진행 중인 작업이 끝난 뒤 연결해 주세요.');
      if (typeof b.clientId !== 'string' || typeof b.clientSecret !== 'string' || !/^\S{5,200}$/.test(b.clientId.trim()) || !/^\S{5,200}$/.test(b.clientSecret.trim())) {
        throw Error('네이버 Client ID와 Client Secret을 확인해 주세요.');
      }
      const settings = { clientId: b.clientId.trim(), clientSecret: b.clientSecret.trim() };
      naverState.lastAttempt = {
        attemptedAt: new Date().toISOString(),
        provider: 'NAVER API HUB',
        clientIdLength: settings.clientId.length,
        clientSecretLength: settings.clientSecret.length,
        verified: false,
      };
      let verified;
      try {
        verified = await verifyNaver(settings);
        naverState.lastAttempt.verified = true;
      } catch (e) {
        naverState.lastAttempt.httpStatus = e.httpStatus;
        naverState.lastAttempt.errorCode = e.apiCode;
        naverState.lastAttempt.error = e.message;
        throw e;
      }
      await writeFile(path.join(dataRoot, 'naver-api-settings.json'), JSON.stringify(settings), { mode: 0o600 });
      naverState.credentials = settings;
      naverState.verification = verified;
      naverState.optimizeNaverTitle = createNaverTitleOptimizer();
      json(res, 200, { configured: true, ...verified });
      return true;
    }
    return false;
  }

  return { handleEarly, handleChannelPost };
}
