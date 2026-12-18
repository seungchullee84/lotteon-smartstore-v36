// 네이버 스마트스토어 데이터 테이블(SALES) 일자별·상품별 실적 4분면 SEO 진단 및 순판매 키워드 학습 모듈
// 모든 실적 결과는 로컬 data/store-sales-diagnostics.json 에만 저장되며 GitHub·Google Drive 배포에서 제외됩니다.
import { readFile, writeFile, mkdir, rename, unlink, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { resolvePhotoParents } from './photo-root.mjs';
import {
  parseSpreadsheetBuffer,
  parseMetricNumber,
  isLearnableStoreKeyword,
  normalizeStoreKeyword,
  cleanDisplayKeyword,
} from './store-conversion-learning.mjs';

export const STORE_SALES_DIAGNOSTICS_FILENAME = 'store-sales-diagnostics.json';
export const STORE_STYLE_ALIASES_FILENAME = 'sales-style-aliases.json';
export const STORE_REVISION_DONE_FILENAME = 'sales-revision-done.json';

const SALES_HEADER_PATTERNS = {
  date: /^(?:날짜|일자|기간|date)$/i,
  productName: /^(?:채널\s*상품명|상품명|product\s*name)$/i,
  productId: /^(?:채널\s*상품번호|상품번호|채널상품ID|product\s*id)$/i,
  catMid: /^(?:중\s*카테고리)$/i,
  catSmall: /^(?:소\s*카테고리)$/i,
  catDetail: /^(?:세부\s*카테고리)$/i,
  orders: /^(?:상품\s*결제\s*건수|결제\s*건수|결제수|주문\s*건수|orders?)$/i,
  refunds: /^(?:환불\s*건수|취소\s*건수|refunds?)$/i,
  grossSales: /^(?:판매\s*금액\s*\(총\)|총\s*판매\s*금액|결제\s*금액|매출액)$/i,
  netSales: /^(?:판매\s*금액\s*\(순\)|순\s*판매\s*금액|순매출)$/i,
  refundAmount: /^(?:환불\s*금액)$/i,
  visits: /^(?:방문수|방문자수|유입수|조회수|클릭수|visits?)$/i,
  cvr: /^(?:구매\s*전환율|전환율)$/i,
};

const CORE_KIND_WORDS = new Set([
  '맨투맨', '스웨트셔츠', '스웻셔츠', '후드티', '후드집업', '후디', '가디건', '카디건',
  '니트', '스웨터', '티셔츠', '반팔티', '긴팔티', '카라티', '폴로티', '셔츠', '남방', '블라우스',
  '패딩', '경량패딩', '롱패딩', '숏패딩', '점퍼', '블루종', '바람막이', '윈드브레이커', '자켓', '재킷', '코트', '조끼', '베스트', '패딩조끼', '후리스', '플리스',
  '바지', '팬츠', '면바지', '치노팬츠', '슬랙스', '청바지', '데님팬츠', '데님', '반바지', '쇼츠', '조거팬츠', '카고팬츠', '와이드팬츠', '트레이닝바지', '트레이닝팬츠', '레깅스', '내의', '발열내의', '히트텍',
  '원피스', '스커트', '치마', '벨트', '머플러', '목도리', '양말', '모자', '속옷', '드로즈', '트렁크', '런닝', '나시', '탱크탑', '슬리브리스',
]);

const GENDER_WORDS = new Set(['남자', '남성', '여자', '여성']);

const FEATURE_WORDS = new Set([
  '기모', '경량', '와이드', '오버핏', '슬림핏', '슬림', '테이퍼드', '스트레이트', '세미와이드', '루즈핏',
  '코듀로이', '골덴', '플리스', '후리스', '린넨', '냉감', '쿨', '옥스포드', '포플린', '시어서커', '치노', '데님', '울', '캐시미어', '면',
  '구스다운', '덕다운', '오리털', '거위털', '다운', '발열', '보온', '스판', '밴딩', '허리밴딩', '히든밴딩',
  '반팔', '긴팔', '7부', '5부', '버뮤다', '크롭', '롱', '숏', '미디', '반집업', '집업', '풀집업', '후드', '라운드', '브이넥', '목폴라', '터틀넥', '모크넥', '폴라', '헨리넥', '카라', '오픈카라',
  '케이블', '꽈배기', '골지', '와플', '쭈리', '헤비웨이트', '피케', '트러커', '트위드', '퀼팅', '누빔', '카고', '조거', '파라슈트', '코튼', '스트라이프', '체크', '겨울', '가을', '봄', '여름', '간절기',
]);

const IGNORE_TITLE_TOKENS = new Set([
  '지오다노', 'giordano', '무지', '기본', '데일리', '베이직', '캐주얼', '심플', '정품', '공식', '매장',
  '남녀공용', '공용', '커플', '유니섹스', '스탠다드', '레귤러', '레귤러핏', '빅사이즈', '신상', '인기', '추천', '세트',
]);

function stripBom(text) {
  return String(text || '').replace(/^\uFEFF/, '');
}

function round1(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

function parseIsoDate(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (!m) return '';
  const y = m[1];
  const mo = m[2].padStart(2, '0');
  const d = m[3].padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

function dateToUtcMs(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function msToIsoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

export function detectSalesHeaderRow(rows) {
  const scanLimit = Math.min(Array.isArray(rows) ? rows.length : 0, 15);
  for (let r = 0; r < scanLimit; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const cells = row.map(c => String(c || '').replace(/\s+/g, ' ').trim());
    const map = {
      date: -1,
      productName: -1,
      productId: -1,
      catMid: -1,
      catSmall: -1,
      catDetail: -1,
      orders: -1,
      refunds: -1,
      grossSales: -1,
      netSales: -1,
      refundAmount: -1,
      visits: -1,
      cvr: -1,
    };
    for (let c = 0; c < cells.length; c++) {
      const h = cells[c];
      if (!h) continue;
      if (map.date < 0 && SALES_HEADER_PATTERNS.date.test(h)) map.date = c;
      else if (map.productName < 0 && SALES_HEADER_PATTERNS.productName.test(h)) map.productName = c;
      else if (map.productId < 0 && SALES_HEADER_PATTERNS.productId.test(h)) map.productId = c;
      else if (map.catMid < 0 && SALES_HEADER_PATTERNS.catMid.test(h)) map.catMid = c;
      else if (map.catSmall < 0 && SALES_HEADER_PATTERNS.catSmall.test(h)) map.catSmall = c;
      else if (map.catDetail < 0 && SALES_HEADER_PATTERNS.catDetail.test(h)) map.catDetail = c;
      else if (map.orders < 0 && SALES_HEADER_PATTERNS.orders.test(h)) map.orders = c;
      else if (map.refunds < 0 && SALES_HEADER_PATTERNS.refunds.test(h)) map.refunds = c;
      else if (map.grossSales < 0 && SALES_HEADER_PATTERNS.grossSales.test(h)) map.grossSales = c;
      else if (map.netSales < 0 && SALES_HEADER_PATTERNS.netSales.test(h)) map.netSales = c;
      else if (map.refundAmount < 0 && SALES_HEADER_PATTERNS.refundAmount.test(h)) map.refundAmount = c;
      else if (map.visits < 0 && SALES_HEADER_PATTERNS.visits.test(h)) map.visits = c;
      else if (map.cvr < 0 && SALES_HEADER_PATTERNS.cvr.test(h)) map.cvr = c;
    }
    if (map.productName >= 0 && (map.visits >= 0 || map.orders >= 0)) {
      return { headerIndex: r, columns: map };
    }
  }
  return null;
}

export function extractStyleFromProductName(productName) {
  const text = String(productName || '').trim();
  if (!text) return { style: '', styleExact: false, styleHint: '', inferredStyle: '' };

  const sixMatches = [...text.matchAll(/(?:^|[\s([\-_/])(\d{6})(?=$|[\s)\-_/,])/g)].map(m => m[1]);
  if (sixMatches.length) {
    const code = sixMatches[sixMatches.length - 1];
    return { style: code, styleExact: true, styleHint: code, inferredStyle: code };
  }

  const fiveMatches = [...text.matchAll(/(?:^|[\s([\-_/])(\d{5})(?=$|[\s)\-_/,])/g)].map(m => m[1]);
  if (fiveMatches.length) {
    const code = fiveMatches[fiveMatches.length - 1];
    // 지오다노 품번: 남성은 0xxxxx(예: 026980→26980), 여성은 3xxxxx(예: 375908→75908) 앞자리 생략 패턴이 흔함
    const isWomen = /여성|여자|우먼/.test(text) && !/남성|남자/.test(text);
    const prefix = isWomen && /^[123456789]/.test(code) ? '3' : '0';
    return { style: '', styleExact: false, styleHint: code, inferredStyle: prefix + code };
  }

  const fourMatches = [...text.matchAll(/(?:^|[\s([\-_/])(\d{4})(?=$|[\s)\-_/,])/g)].map(m => m[1]);
  if (fourMatches.length) {
    const code = fourMatches[fourMatches.length - 1];
    // 연도(2020~2029) 단독은 품번으로 오인하지 않음
    if (!/^202\d$/.test(code)) {
      return { style: '', styleExact: false, styleHint: code, inferredStyle: '' };
    }
  }

  return { style: '', styleExact: false, styleHint: '', inferredStyle: '' };
}

export async function collectKnownSixDigitStyles({ dataRoot = '', photoParents = null } = {}) {
  const styles = new Set();
  const addSix = value => {
    const text = String(value || '');
    for (const m of text.matchAll(/(?:^|[^\d])(\d{6})(?=$|[^\d])/g)) {
      if (!/^202\d{3}$/.test(m[1])) styles.add(m[1]);
    }
  };

  if (dataRoot) {
    // 1) data/ 하위 수집 스냅샷 폴더 (예: 375908-2026-...) 및 smartstore-details/375908
    try {
      const entries = await readdir(dataRoot, { withFileTypes: true });
      for (const ent of entries) {
        if (!ent.isDirectory()) continue;
        const m = ent.name.match(/^(\d{6})(?:[-_]|$)/);
        if (m) styles.add(m[1]);
      }
    } catch {}
    try {
      const detailEntries = await readdir(path.join(dataRoot, 'smartstore-details'), { withFileTypes: true });
      for (const ent of detailEntries) {
        if (ent.isDirectory() && /^\d{6}$/.test(ent.name)) styles.add(ent.name);
      }
    } catch {}

    // 2) data/ 내 품번 키 기반 JSON 파일들
    for (const file of ['product-edits.json', 'smartstore-tag-selections.json', 'smartstore-photo-mappings.json']) {
      try {
        const raw = stripBom(await readFile(path.join(dataRoot, file), 'utf8'));
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          for (const k of Object.keys(parsed)) {
            if (/^\d{6}$/.test(k)) styles.add(k);
          }
        }
      } catch {}
    }
  }

  // 3) 상품등록기사진폴더 (Google Drive / 바탕화면) 내 6자리 품번 폴더명
  let dirs = Array.isArray(photoParents) ? photoParents : [];
  if (photoParents === null) {
    dirs = await resolvePhotoParents().catch(() => []);
  }
  for (const dir of dirs) {
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      for (const ent of entries) {
        addSix(ent.name);
      }
    } catch {}
  }

  return styles;
}

function detectGenderTag(name = '', category = '') {
  const text = `${name} ${category}`;
  const hasW = /여성|여자|우먼/.test(text);
  const hasM = /남성|남자/.test(text);
  if (hasW && !hasM) return 'women';
  if (hasM && !hasW) return 'men';
  return 'unisex';
}

function extractCategoryGroup(name = '', category = '') {
  const cat = String(category || '');
  const parts = cat.split('>').map(s => s.trim()).filter(Boolean);
  const leaf = parts[parts.length - 1] || '';
  const pool = `${leaf} ${cat} ${name}`;
  if (/벨트|허리띠/.test(pool)) return 'belt';
  if (/바지|팬츠|슬랙스|청바지|데님|조거|카고|반바지|쇼츠|트레이닝복/.test(pool)) return 'pants';
  if (/패딩|점퍼|아우터|자켓|재킷|코트|바람막이|블루종|베스트|조끼|후리스|플리스/.test(pool)) return 'outer';
  if (/셔츠|남방|블라우스/.test(pool)) return 'shirt';
  if (/니트|스웨터|가디건|카디건/.test(pool)) return 'knit';
  if (/맨투맨|후드|티셔츠|반팔|긴팔|나시|탱크탑|내의|레깅스/.test(pool)) return 'top';
  if (/원피스|스커트|치마/.test(pool)) return 'dress';
  if (/양말|모자|머플러|목도리|우산|장갑|속옷|드로즈|트렁크/.test(pool)) return 'acc';
  return leaf || 'other';
}

function buildHintAliasKey(hint, name = '', category = '') {
  const cleanHint = String(hint || '').replace(/\D/g, '');
  if (!cleanHint) return '';
  return `${detectGenderTag(name, category)}|${extractCategoryGroup(name, category)}|${cleanHint}`;
}

export function resolveStyleWithKnownCatalog(styleInfo, productName, knownStyles, opts = {}) {
  const {
    category = '',
    channelProductId = '',
    excelCatalog = null,
    userAliases = null,
  } = opts || {};

  const base = {
    style: styleInfo?.style || '',
    styleExact: Boolean(styleInfo?.styleExact),
    styleHint: styleInfo?.styleHint || '',
    inferredStyle: styleInfo?.inferredStyle || '',
    styleMatchSource: styleInfo?.styleExact ? 'exact' : (styleInfo?.inferredStyle ? 'guess' : 'none'),
  };
  if (base.styleExact && /^\d{6}$/.test(base.style)) return base;

  const hint = base.styleHint;

  // 1) 사용자가 직접 연결 저장한 원번호(channelProductId 또는 성별+카테고리+축약코드) 최우선
  if (userAliases && typeof userAliases === 'object') {
    const byPid = channelProductId && userAliases.byProductId?.[channelProductId];
    const hintKey = buildHintAliasKey(hint, productName, category);
    const byHint = hintKey && userAliases.byHint?.[hintKey];
    const aliased = /^\d{6}$/.test(String(byPid || ''))
      ? String(byPid)
      : (/^\d{6}$/.test(String(byHint || '')) ? String(byHint) : '');
    if (aliased) {
      return {
        style: aliased,
        styleExact: true,
        styleHint: hint,
        inferredStyle: aliased,
        styleMatchSource: 'user-alias',
      };
    }
  }

  if (!hint || (hint.length !== 5 && hint.length !== 4)) {
    return base;
  }

  const genderTag = detectGenderTag(productName, category);
  const catGroup = extractCategoryGroup(productName, category);

  // 2) 로컬 수집·사진 기록 카탈로그 대조 (남성 상품에 여성 전용 3/4번대 오매칭 차단)
  if (knownStyles && knownStyles.size) {
    const matches = [];
    for (const code of knownStyles) {
      if (typeof code === 'string' && code.length === 6 && code.endsWith(hint)) {
        if (genderTag === 'men' && /^[34]/.test(code)) continue;
        matches.push(code);
      }
    }
    matches.sort();

    if (matches.length === 1) {
      return {
        style: matches[0],
        styleExact: true,
        styleHint: hint,
        inferredStyle: matches[0],
        styleMatchSource: 'local-catalog',
      };
    }
    if (matches.length > 1) {
      let filtered = matches;
      if (genderTag === 'women') {
        const w = matches.filter(c => /^[34]/.test(c));
        if (w.length) filtered = w;
      } else if (genderTag === 'men') {
        const m = matches.filter(c => /^[0125]/.test(c));
        if (m.length) filtered = m;
      }
      if (filtered.length === 1) {
        return {
          style: filtered[0],
          styleExact: true,
          styleHint: hint,
          inferredStyle: filtered[0],
          styleMatchSource: 'local-catalog',
        };
      }
      return {
        style: '',
        styleExact: false,
        styleHint: hint,
        inferredStyle: filtered[0],
        candidateStyles: filtered.slice(0, 4),
        styleMatchSource: 'catalog-ambiguous',
      };
    }
  }

  // 3) 같은 SALES 엑셀 내부의 6자리 상품과 성별+카테고리 일치 안전 대조 (예: 4600 벨트 ↔ 134600 벨트)
  if (Array.isArray(excelCatalog) && excelCatalog.length) {
    const safeMatches = [];
    const seenCodes = new Set();
    for (const ref of excelCatalog) {
      if (!ref?.style || !ref.style.endsWith(hint) || seenCodes.has(ref.style)) continue;
      if (genderTag === 'men' && (ref.gender === 'women' || /^[34]/.test(ref.style))) continue;
      if (genderTag === 'women' && ref.gender === 'men') continue;
      if (catGroup !== 'other' && ref.categoryGroup && ref.categoryGroup !== 'other' && ref.categoryGroup !== catGroup) continue;
      seenCodes.add(ref.style);
      safeMatches.push(ref.style);
    }
    safeMatches.sort();
    if (safeMatches.length === 1) {
      return {
        style: safeMatches[0],
        styleExact: true,
        styleHint: hint,
        inferredStyle: safeMatches[0],
        styleMatchSource: 'excel-catalog',
      };
    }
  }

  return base;
}

function buildExcelCatalogFromDiagnostics(diag) {
  if (Array.isArray(diag?.excelSixCatalog) && diag.excelSixCatalog.length) {
    return diag.excelSixCatalog;
  }
  const map = new Map();
  for (const list of Object.values(diag?.buckets || {})) {
    for (const item of (Array.isArray(list) ? list : [])) {
      const info = extractStyleFromProductName(item?.name || '');
      if (info.styleExact && info.style && !map.has(info.style)) {
        map.set(info.style, {
          style: info.style,
          gender: detectGenderTag(item.name, item.category),
          categoryGroup: extractCategoryGroup(item.name, item.category),
        });
      }
    }
  }
  return [...map.values()];
}

function applyKnownStylesToDiagnostics(diag, knownStyles, userAliases = null) {
  if (!diag || !diag.buckets) return diag;
  const excelCatalog = buildExcelCatalogFromDiagnostics(diag);
  let catalogMatchedCount = 0;
  const seen = new Set();
  const nextBuckets = {};
  for (const [key, list] of Object.entries(diag.buckets)) {
    nextBuckets[key] = (Array.isArray(list) ? list : []).map(item => {
      if (item.styleExact && item.styleMatchSource === 'exact') return item;
      const baseInfo = extractStyleFromProductName(item.name);
      const resolved = resolveStyleWithKnownCatalog(baseInfo, item.name, knownStyles, {
        category: item.category,
        channelProductId: item.channelProductId,
        excelCatalog,
        userAliases,
      });
      if (['local-catalog', 'excel-catalog', 'user-alias'].includes(resolved.styleMatchSource)) {
        const uniqKey = item.channelProductId || item.name;
        if (!seen.has(uniqKey)) {
          seen.add(uniqKey);
          catalogMatchedCount++;
        }
      }
      return { ...item, ...resolved };
    });
  }
  return {
    ...diag,
    summary: {
      ...(diag.summary || {}),
      catalogMatchedCount,
    },
    buckets: nextBuckets,
  };
}

function buildProductHints(item, { avgCvr, endMonth }) {
  const hints = [];
  const name = item.name || '';
  const nameLen = name.length;

  // 1) 계절 불일치 힌트
  if ([11, 12, 1, 2].includes(endMonth)) {
    const offSeason = [];
    if (/(?:^|\s)가을(?:\s|$)/.test(name) && !/겨울|기모|패딩|후리스|발열/.test(name)) offSeason.push('가을');
    if (/여름|반팔|냉감|린넨|썸머|나시/.test(name)) offSeason.push('여름/반팔');
    if (offSeason.length) {
      hints.push(`겨울철 상품명에 비시즌어(${offSeason.join(', ')}) 포함 — 시즌 키워드 점검 권장`);
    }
  } else if ([6, 7, 8].includes(endMonth)) {
    if (/겨울|기모|패딩|후리스|발열|한겨울/.test(name)) {
      hints.push('여름철 상품명에 겨울 키워드 포함 — 시즌 재고/키워드 점검 권장');
    }
  }

  // 2) 환불율 경고
  if (item.orders >= 5 && item.refundRate >= 25) {
    hints.push(`환불율 ${item.refundRate}% 높음 — 실측 사이즈표·색상명·핏 안내 보강 권장`);
  }

  // 3) 4분면별 액션 제안
  if (item.quadrant === 'expand') {
    hints.push(`전환율 ${item.cvr}%로 매장 평균(${avgCvr}%) 이상이지만 유입 ${item.visits.toLocaleString()}회 — 상품명·태그·상세 SEO 확장 추천`);
  } else if (item.quadrant === 'inspect' && item.cvr < avgCvr * 0.7 && item.visits > 0) {
    hints.push(`유입 ${item.visits.toLocaleString()}회 대비 전환율 ${item.cvr}% 저조 — 대표컷·상품명 앞 22자·가격·옵션 점검`);
  } else if (item.quadrant === 'protect') {
    hints.push(`핵심 효자 상품(전환 ${item.cvr}%) — 기존 상품명 핵심어·구성을 함부로 변경하지 마세요`);
  }

  // 4) 최근 14일 급락
  if (item.isDropping) {
    hints.push(`최근 14일 일평균 방문 ${item.recentVisitsPerDay}회로 직전(${item.prevVisitsPerDay}회) 대비 -${item.dropPct}% 하락`);
  }

  // 5) 상품명 길이 체크
  if (nameLen > 0 && nameLen < 22 && item.quadrant === 'expand') {
    hints.push(`상품명 짧음(${nameLen}자) — 보조 검색어 1~2개 추가 여지`);
  } else if (nameLen > 45 && item.quadrant !== 'protect') {
    hints.push(`상품명 과다(${nameLen}자) — 앞 22자 핵심어 집중 권장`);
  }

  return hints.slice(0, 3);
}

export function extractVerifiedKeywordsFromSales(products = []) {
  const agg = new Map();
  const addKw = (display, { visits, orders, revenue }) => {
    const clean = cleanDisplayKeyword(display);
    if (!isLearnableStoreKeyword(clean)) return;
    const key = normalizeStoreKeyword(clean);
    if (IGNORE_TITLE_TOKENS.has(key)) return;
    const prev = agg.get(key);
    if (prev) {
      prev.clicks += visits;
      prev.orders += orders;
      prev.revenue += revenue;
      prev.productCount += 1;
    } else {
      agg.set(key, {
        keyword: key,
        display: clean,
        impressions: 0,
        clicks: visits,
        orders,
        revenue,
        productCount: 1,
      });
    }
  };

  for (const p of products) {
    const netOrders = Math.max(0, Number(p.netOrders) || 0);
    const refundRate = Number(p.refundRate) || 0;
    const visits = Math.max(0, Number(p.visits) || 0);
    const netSales = Math.max(0, Number(p.netSales) || 0);
    if (netOrders < 2 || refundRate >= 30) continue;

    // 상품명 정제 토큰화
    const tokens = String(p.name || '')
      .normalize('NFKC')
      .replace(/[[\](){},./|·+~!?@#%^&*_=:;'"]/g, ' ')
      .split(/\s+/)
      .map(t => t.trim())
      .filter(t => t.length >= 2 && !/^\d+$/.test(t) && !IGNORE_TITLE_TOKENS.has(t.toLowerCase()));

    const genders = tokens.filter(t => GENDER_WORDS.has(t));
    const kinds = tokens.filter(t => CORE_KIND_WORDS.has(t));
    const features = tokens.filter(t => FEATURE_WORDS.has(t) && !CORE_KIND_WORDS.has(t));

    const candidates = new Set();

    // 1) 핵심 품목 단일어 (명확한 의류 품목만)
    for (const k of kinds.slice(0, 2)) {
      candidates.add(k);
    }
    // 2) 성별 + 핵심 품목
    const primaryGender = genders[0] || '';
    const primaryKind = kinds[0] || '';
    if (primaryGender && primaryKind) {
      candidates.add(`${primaryGender} ${primaryKind}`);
    }
    // 3) 핵심 특징/소재 + 핵심 품목 (최대 3개 조합)
    if (primaryKind) {
      for (const f of features.slice(0, 3)) {
        if (!primaryKind.includes(f)) {
          candidates.add(`${f} ${primaryKind}`);
          if (primaryGender && (`${primaryGender}${f}${primaryKind}`).length <= 12) {
            candidates.add(`${primaryGender} ${f} ${primaryKind}`);
          }
        }
      }
    }
    // 4) 인접한 특징+품목 자연 어절 조합 (품목 사전에 없는 복합 품목 보완)
    for (let i = 0; i < tokens.length - 1; i++) {
      const a = tokens[i];
      const b = tokens[i + 1];
      if ((GENDER_WORDS.has(a) || FEATURE_WORDS.has(a)) && CORE_KIND_WORDS.has(b)) {
        candidates.add(`${a} ${b}`);
      }
    }

    // 한 상품의 순판매 가중치가 후보 수에 따라 과도하게 복제되지 않도록 보수적으로 캡 적용
    const weightDiv = Math.max(1, Math.min(4, Math.ceil(candidates.size / 2)));
    const scaledVisits = Math.max(1, Math.round(visits / weightDiv));
    const scaledOrders = Math.max(1, Math.round(netOrders / weightDiv));
    const scaledRev = Math.max(0, Math.round(netSales / weightDiv));

    for (const cand of candidates) {
      addKw(cand, { visits: scaledVisits, orders: scaledOrders, revenue: scaledRev });
    }
  }

  return [...agg.values()]
    .sort((a, b) => b.orders - a.orders || b.revenue - a.revenue || b.clicks - a.clicks)
    .slice(0, 300);
}

export function analyzeSalesRows(rows, { filename = '', knownStyles = null, userAliases = null } = {}) {
  const detected = detectSalesHeaderRow(rows);
  if (!detected) {
    throw Error('스마트스토어 SALES 엑셀 헤더([채널상품명], [방문수]/[상품결제건수])를 찾지 못했습니다.');
  }
  const { headerIndex, columns } = detected;

  const productMap = new Map();
  const allDates = new Set();
  let summaryRow = null;
  let rawProductRowCount = 0;

  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const rawDate = columns.date >= 0 ? String(row[columns.date] || '').trim() : '';
    const name = String(row[columns.productName] || '').replace(/\s+/g, ' ').trim();
    const pid = columns.productId >= 0 ? String(row[columns.productId] || '').trim() : '';

    if (!name) continue;

    // 합계 행 처리 (채널상품명 === '전체' 또는 채널상품번호 === '전체')
    if (name === '전체' || pid === '전체') {
      if (!summaryRow && (rawDate.includes('~') || !parseIsoDate(rawDate))) {
        summaryRow = {
          periodText: rawDate,
          visits: columns.visits >= 0 ? Math.round(parseMetricNumber(row[columns.visits])) : 0,
          orders: columns.orders >= 0 ? Math.round(parseMetricNumber(row[columns.orders])) : 0,
          refunds: columns.refunds >= 0 ? Math.round(parseMetricNumber(row[columns.refunds])) : 0,
          grossSales: columns.grossSales >= 0 ? Math.round(parseMetricNumber(row[columns.grossSales])) : 0,
          netSales: columns.netSales >= 0 ? Math.round(parseMetricNumber(row[columns.netSales])) : 0,
        };
      }
      continue;
    }

    const isoDate = parseIsoDate(rawDate);
    if (isoDate) allDates.add(isoDate);

    const visits = columns.visits >= 0 ? parseMetricNumber(row[columns.visits]) : 0;
    const orders = columns.orders >= 0 ? parseMetricNumber(row[columns.orders]) : 0;
    const refunds = columns.refunds >= 0 ? parseMetricNumber(row[columns.refunds]) : 0;
    const grossSales = columns.grossSales >= 0 ? parseMetricNumber(row[columns.grossSales]) : 0;
    const netSales = columns.netSales >= 0 ? parseMetricNumber(row[columns.netSales]) : Math.max(0, grossSales - (columns.refundAmount >= 0 ? parseMetricNumber(row[columns.refundAmount]) : 0));
    const refundAmount = columns.refundAmount >= 0 ? parseMetricNumber(row[columns.refundAmount]) : Math.max(0, grossSales - netSales);

    const key = pid && pid !== '-' ? pid : normalizeStoreKeyword(name);
    if (!key) continue;

    const catParts = [
      columns.catMid >= 0 ? String(row[columns.catMid] || '').trim() : '',
      columns.catSmall >= 0 ? String(row[columns.catSmall] || '').trim() : '',
      columns.catDetail >= 0 ? String(row[columns.catDetail] || '').trim() : '',
    ].filter(v => v && v !== '-' && v !== '전체');

    rawProductRowCount++;
    let entry = productMap.get(key);
    if (!entry) {
      entry = {
        channelProductId: pid && pid !== '-' ? pid : '',
        name,
        category: catParts.join(' > '),
        visits: 0,
        orders: 0,
        refunds: 0,
        grossSales: 0,
        netSales: 0,
        refundAmount: 0,
        activeDays: 0,
        lastDate: isoDate,
        daily: new Map(),
      };
      productMap.set(key, entry);
    }

    // 최신 날짜의 상품명·카테고리 유지
    if (isoDate && (!entry.lastDate || isoDate >= entry.lastDate)) {
      entry.name = name;
      if (catParts.length) entry.category = catParts.join(' > ');
      entry.lastDate = isoDate;
    }

    entry.visits += visits;
    entry.orders += orders;
    entry.refunds += refunds;
    entry.grossSales += grossSales;
    entry.netSales += netSales;
    entry.refundAmount += refundAmount;

    if (isoDate) {
      const dPrev = entry.daily.get(isoDate) || { visits: 0, orders: 0, netSales: 0 };
      dPrev.visits += visits;
      dPrev.orders += orders;
      dPrev.netSales += netSales;
      entry.daily.set(isoDate, dPrev);
    }
  }

  if (!productMap.size) {
    throw Error('SALES 엑셀에서 상품별 실적 행을 찾지 못했습니다.');
  }

  const sortedDates = [...allDates].sort();
  const startDate = sortedDates[0] || '';
  const endDate = sortedDates[sortedDates.length - 1] || '';
  const startMs = dateToUtcMs(startDate);
  const endMs = dateToUtcMs(endDate);
  const totalDays = Number.isFinite(startMs) && Number.isFinite(endMs)
    ? Math.max(1, Math.round((endMs - startMs) / 86400000) + 1)
    : sortedDates.length || 1;
  const endMonth = endDate ? Number(endDate.slice(5, 7)) : (new Date().getMonth() + 1);

  // 최근 14일 vs 직전 구간(최대 28일) 경계 계산
  const canComputeTrend = totalDays >= 21 && Number.isFinite(endMs);
  const recentWindowDays = 14;
  const recentStartIso = canComputeTrend ? msToIsoDate(endMs - (recentWindowDays - 1) * 86400000) : '';
  const prevWindowDays = canComputeTrend ? Math.min(28, totalDays - recentWindowDays) : 0;
  const prevStartIso = canComputeTrend ? msToIsoDate(endMs - (recentWindowDays + prevWindowDays - 1) * 86400000) : '';

  // 상품 목록 1차 정제
  let sumVisits = 0;
  let sumOrders = 0;
  let sumRefunds = 0;
  let sumGrossSales = 0;
  let sumNetSales = 0;

  // 같은 엑셀 안의 6자리 확정 품번 카탈로그 사전 수집 (성별+카테고리 일치 안전 상호매칭용)
  const excelCatalogMap = new Map();
  for (const entry of productMap.values()) {
    const rawInfo = extractStyleFromProductName(entry.name);
    if (rawInfo.styleExact && rawInfo.style && !excelCatalogMap.has(rawInfo.style)) {
      excelCatalogMap.set(rawInfo.style, {
        style: rawInfo.style,
        gender: detectGenderTag(entry.name, entry.category),
        categoryGroup: extractCategoryGroup(entry.name, entry.category),
      });
    }
  }
  const excelSixCatalog = [...excelCatalogMap.values()];

  const products = [];
  for (const entry of productMap.values()) {
    const visits = Math.round(entry.visits);
    const orders = Math.round(entry.orders);
    const refunds = Math.round(entry.refunds);
    const netOrders = Math.max(0, orders - refunds);
    const grossSales = Math.round(entry.grossSales);
    const netSales = Math.round(entry.netSales);
    const refundAmount = Math.round(entry.refundAmount);

    sumVisits += visits;
    sumOrders += orders;
    sumRefunds += refunds;
    sumGrossSales += grossSales;
    sumNetSales += netSales;

    const cvr = visits > 0 ? round1((orders / visits) * 100) : 0;
    const netCvr = visits > 0 ? round1((netOrders / visits) * 100) : 0;
    const refundRate = orders > 0 ? round1((refunds / orders) * 100) : 0;

    let recentVisits = 0;
    let prevVisits = 0;
    let recentOrders = 0;
    let prevOrders = 0;
    if (canComputeTrend) {
      for (const [d, vals] of entry.daily.entries()) {
        if (d >= recentStartIso) {
          recentVisits += vals.visits;
          recentOrders += vals.orders;
        } else if (d >= prevStartIso && d < recentStartIso) {
          prevVisits += vals.visits;
          prevOrders += vals.orders;
        }
      }
    }
    const recentVisitsPerDay = canComputeTrend ? round1(recentVisits / recentWindowDays) : 0;
    const prevVisitsPerDay = canComputeTrend && prevWindowDays > 0 ? round1(prevVisits / prevWindowDays) : 0;
    const dropPct = (canComputeTrend && prevVisitsPerDay > 0)
      ? Math.round((1 - (recentVisitsPerDay / prevVisitsPerDay)) * 100)
      : 0;
    const isDropping = Boolean(
      canComputeTrend
      && prevVisits >= 70
      && prevVisitsPerDay >= 5
      && dropPct >= 40,
    );

    const styleInfo = resolveStyleWithKnownCatalog(
      extractStyleFromProductName(entry.name),
      entry.name,
      knownStyles,
      {
        category: entry.category,
        channelProductId: entry.channelProductId,
        excelCatalog: excelSixCatalog,
        userAliases,
      },
    );

    products.push({
      channelProductId: entry.channelProductId,
      name: entry.name,
      category: entry.category,
      style: styleInfo.style,
      styleExact: styleInfo.styleExact,
      styleHint: styleInfo.styleHint,
      inferredStyle: styleInfo.inferredStyle,
      styleMatchSource: styleInfo.styleMatchSource,
      ...(styleInfo.candidateStyles ? { candidateStyles: styleInfo.candidateStyles } : {}),
      visits,
      orders,
      refunds,
      netOrders,
      grossSales,
      netSales,
      refundAmount,
      cvr,
      netCvr,
      refundRate,
      activeDays: entry.daily.size,
      recentVisits: Math.round(recentVisits),
      prevVisits: Math.round(prevVisits),
      recentOrders: Math.round(recentOrders),
      prevOrders: Math.round(prevOrders),
      recentVisitsPerDay,
      prevVisitsPerDay,
      dropPct,
      isDropping,
      quadrant: 'normal',
      hints: [],
    });
  }

  // 전체 요약 (전체 합계 행이 있으면 공식 수치 우선, 없으면 집계 합계)
  const totalVisits = summaryRow?.visits || sumVisits;
  const totalOrders = summaryRow?.orders || sumOrders;
  const totalRefunds = summaryRow?.refunds || sumRefunds;
  const totalGrossSales = summaryRow?.grossSales || sumGrossSales;
  const totalNetSales = summaryRow?.netSales || sumNetSales;
  const avgCvr = totalVisits > 0 ? round1((totalOrders / totalVisits) * 100) : 0;
  const avgRefundRate = totalOrders > 0 ? round1((totalRefunds / totalOrders) * 100) : 0;

  // 방문수 기준선 계산 (최소 표본 이상 상품의 중위 방문수, 150~800 범위 클램프)
  const minVisitsForDiag = Math.max(20, Math.min(50, Math.round(totalDays * 0.5)));
  const eligibleVisits = products
    .filter(p => p.visits >= minVisitsForDiag)
    .map(p => p.visits)
    .sort((a, b) => a - b);
  const medianVisits = eligibleVisits.length
    ? eligibleVisits[Math.floor(eligibleVisits.length / 2)]
    : 200;
  const visitThreshold = eligibleVisits.length >= 6
    ? Math.max(150, Math.min(800, medianVisits))
    : Math.max(60, medianVisits);

  // 4분면 분류 및 힌트 부착
  const counts = { expand: 0, inspect: 0, protect: 0, normal: 0, dropping: 0 };
  for (const item of products) {
    const highRefund = item.orders >= 5 && item.refundRate >= 25;
    const expandRefundOk = item.refundRate < 25 && (item.orders >= 4 || item.refunds === 0);
    if (item.visits >= visitThreshold && item.cvr >= avgCvr && !highRefund) {
      item.quadrant = 'protect';
      counts.protect++;
    } else if (highRefund || (item.visits >= visitThreshold && item.cvr < avgCvr * 0.7)) {
      item.quadrant = 'inspect';
      counts.inspect++;
    } else if (item.visits >= minVisitsForDiag && item.visits < visitThreshold && item.cvr >= avgCvr && item.netOrders >= 3 && expandRefundOk) {
      item.quadrant = 'expand';
      counts.expand++;
    } else {
      item.quadrant = 'normal';
      counts.normal++;
    }
    if (item.isDropping) counts.dropping++;
    item.hints = buildProductHints(item, { avgCvr, endMonth });
  }

  // 정렬 우선순위 목록 구성
  const expandList = products
    .filter(p => p.quadrant === 'expand')
    .sort((a, b) => (b.cvr - a.cvr) || (b.netOrders - a.netOrders) || (b.visits - a.visits));
  const inspectList = products
    .filter(p => p.quadrant === 'inspect')
    .sort((a, b) => (b.visits - a.visits) || (b.refundRate - a.refundRate));
  const protectList = products
    .filter(p => p.quadrant === 'protect')
    .sort((a, b) => (b.netSales - a.netSales) || (b.netOrders - a.netOrders));
  const droppingList = products
    .filter(p => p.isDropping)
    .sort((a, b) => (b.prevVisits - a.prevVisits) || (b.dropPct - a.dropPct));

  const verifiedKeywords = extractVerifiedKeywordsFromSales(products);

  return {
    schema: 'store-sales-diagnostics/1',
    filename: String(filename || 'sales.xlsx').slice(0, 140),
    period: {
      startDate,
      endDate,
      label: summaryRow?.periodText || (startDate && endDate ? `${startDate}~${endDate}` : ''),
      totalDays,
      canComputeTrend,
      recentWindowDays,
      prevWindowDays,
    },
    summary: {
      productCount: products.length,
      rawRowCount: rawProductRowCount,
      totalVisits,
      totalOrders,
      totalRefunds,
      netOrders: Math.max(0, totalOrders - totalRefunds),
      totalGrossSales,
      totalNetSales,
      avgCvr,
      avgRefundRate,
      visitThreshold,
      minVisitsForDiag,
      counts,
    },
    buckets: {
      expand: expandList.slice(0, 60),
      inspect: inspectList.slice(0, 60),
      protect: protectList.slice(0, 60),
      dropping: droppingList.slice(0, 60),
    },
    excelSixCatalog,
    verifiedKeywords,
  };
}

function buildDoneItemKey({ channelProductId = '', style = '', name = '' } = {}) {
  const pid = String(channelProductId || '').trim();
  if (pid && pid !== '-') return 'pid:' + pid;
  const st = String(style || '').replace(/\D/g, '').slice(0, 6);
  if (st.length === 6) return 'style:' + st;
  const norm = normalizeStoreKeyword(name);
  return norm ? 'name:' + norm : '';
}

function findDoneRecord(item, doneItems) {
  if (!doneItems || typeof doneItems !== 'object') return null;
  const pid = String(item?.channelProductId || '').trim();
  if (pid && pid !== '-' && doneItems['pid:' + pid]) return doneItems['pid:' + pid];
  const st = String(item?.style || '').replace(/\D/g, '').slice(0, 6);
  if (st.length === 6) {
    if (doneItems['style:' + st]) return doneItems['style:' + st];
    for (const rec of Object.values(doneItems)) {
      if (rec?.style === st && (!pid || !rec.channelProductId || rec.channelProductId === pid)) return rec;
    }
  }
  const norm = normalizeStoreKeyword(item?.name || '');
  if (norm && doneItems['name:' + norm]) return doneItems['name:' + norm];
  return null;
}

function buildRevisionCompare(currentItem, doneRec, currentPeriodLabel) {
  const base = doneRec?.baseline;
  if (!base || !currentItem) return null;
  const basePeriod = String(base.periodLabel || '').trim();
  const curPeriod = String(currentPeriodLabel || '').trim();
  // 같은 엑셀 기간이면 전후 비교를 띄우지 않고, 새로운 기간 엑셀이 올라왔을 때만 자동 비교
  if (!curPeriod || !basePeriod || curPeriod === basePeriod) return null;
  const curCvr = Number(currentItem.cvr || 0);
  const baseCvr = Number(base.cvr || 0);
  const curRefund = Number(currentItem.refundRate || 0);
  const baseRefund = Number(base.refundRate || 0);
  const curVisits = Number(currentItem.visits || 0);
  const baseVisits = Number(base.visits || 0);
  return {
    beforePeriod: basePeriod,
    afterPeriod: curPeriod,
    beforeCvr: baseCvr,
    afterCvr: curCvr,
    cvrDelta: round1(curCvr - baseCvr),
    beforeRefundRate: baseRefund,
    afterRefundRate: curRefund,
    refundDelta: round1(curRefund - baseRefund),
    beforeVisits: baseVisits,
    afterVisits: curVisits,
    visitsDelta: curVisits - baseVisits,
  };
}

function applyDoneStatusToDiagnostics(diag, doneItems) {
  if (!diag || !diag.buckets) return diag;
  const itemsMap = doneItems && typeof doneItems === 'object' ? doneItems : {};
  const currentPeriodLabel = diag.period?.label || '';
  const pendingCounts = {};
  const currentByDoneKey = new Map();
  const nextBuckets = {};

  for (const [key, list] of Object.entries(diag.buckets)) {
    let pending = 0;
    nextBuckets[key] = (Array.isArray(list) ? list : []).map(item => {
      const doneRec = findDoneRecord(item, itemsMap);
      if (doneRec) {
        const compare = buildRevisionCompare(item, doneRec, currentPeriodLabel);
        const enriched = {
          ...item,
          revisionDone: true,
          revisionDoneKey: doneRec.key,
          revisionDoneAt: doneRec.completedAt || '',
          revisionUpdatedTitle: doneRec.updatedTitle || '',
          revisionBaseline: doneRec.baseline || null,
          revisionCompare: compare,
        };
        if (!currentByDoneKey.has(doneRec.key)) currentByDoneKey.set(doneRec.key, enriched);
        return enriched;
      }
      pending++;
      return { ...item, revisionDone: false };
    });
    pendingCounts[key] = pending;
  }

  // 수정완료 전용 목록 구성 (현재 엑셀에 있으면 최신 수치+전후비교 포함, 점검에서 벗어났으면 완료 스냅샷 유지)
  const doneList = Object.values(itemsMap)
    .filter(rec => rec && rec.key)
    .map(rec => {
      const live = currentByDoneKey.get(rec.key);
      if (live) return live;
      const base = rec.baseline || {};
      return {
        channelProductId: rec.channelProductId || '',
        name: rec.name || '',
        category: rec.category || '',
        style: rec.style || '',
        styleExact: /^\d{6}$/.test(rec.style || ''),
        styleHint: rec.style || '',
        inferredStyle: rec.style || '',
        styleMatchSource: /^\d{6}$/.test(rec.style || '') ? 'exact' : 'none',
        visits: Number(base.visits || 0),
        orders: Number(base.orders || 0),
        netOrders: Number(base.netOrders || 0),
        cvr: Number(base.cvr || 0),
        refundRate: Number(base.refundRate || 0),
        netSales: Number(base.netSales || 0),
        quadrant: 'done',
        hints: [],
        revisionDone: true,
        revisionDoneKey: rec.key,
        revisionDoneAt: rec.completedAt || '',
        revisionUpdatedTitle: rec.updatedTitle || '',
        revisionBaseline: base,
        revisionCompare: null,
        resolvedOutOfAlerts: Boolean(currentPeriodLabel && base.periodLabel && currentPeriodLabel !== base.periodLabel),
      };
    })
    .sort((a, b) => String(b.revisionDoneAt || '').localeCompare(String(a.revisionDoneAt || '')));

  return {
    ...diag,
    summary: {
      ...(diag.summary || {}),
      pendingCounts,
      doneCount: doneList.length,
    },
    buckets: {
      ...nextBuckets,
      done: doneList,
    },
  };
}

export function createStoreSalesDiagnostics({ dataRoot = '', storeConversionStore = null, photoParents = null, clock = () => Date.now() } = {}) {
  const dbFile = dataRoot ? path.join(dataRoot, STORE_SALES_DIAGNOSTICS_FILENAME) : '';
  const aliasFile = dataRoot ? path.join(dataRoot, STORE_STYLE_ALIASES_FILENAME) : '';
  const doneFile = dataRoot ? path.join(dataRoot, STORE_REVISION_DONE_FILENAME) : '';
  let state = null;
  let aliases = { schema: 'sales-style-aliases/1', updatedAt: '', byProductId: {}, byHint: {} };
  let doneStore = { schema: 'sales-revision-done/1', updatedAt: '', items: {} };
  let dbStamp = '';
  let aliasStamp = '';
  let doneStamp = '';

  async function fileStamp(filePath) {
    if (!filePath) return '';
    try {
      const s = await stat(filePath);
      return `${s.mtimeMs}:${s.size}`;
    } catch {
      return 'enoent';
    }
  }

  async function ensureLoaded() {
    // 다른 PC에서 Google Drive 공유작업상태로 Pull된 최신 JSON을 서버 재기동 없이 즉시 반영
    if (dbFile) {
      const st = await fileStamp(dbFile);
      if (st !== dbStamp) {
        dbStamp = st;
        if (st === 'enoent') {
          state = null;
        } else {
          try {
            const raw = stripBom(await readFile(dbFile, 'utf8'));
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.schema === 'store-sales-diagnostics/1') {
              state = parsed;
            }
          } catch {}
        }
      }
    }
    if (aliasFile) {
      const st = await fileStamp(aliasFile);
      if (st !== aliasStamp) {
        aliasStamp = st;
        if (st === 'enoent') {
          aliases = { schema: 'sales-style-aliases/1', updatedAt: '', byProductId: {}, byHint: {} };
        } else {
          try {
            const raw = stripBom(await readFile(aliasFile, 'utf8'));
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
              aliases = {
                schema: 'sales-style-aliases/1',
                updatedAt: String(parsed.updatedAt || ''),
                byProductId: parsed.byProductId && typeof parsed.byProductId === 'object' ? parsed.byProductId : {},
                byHint: parsed.byHint && typeof parsed.byHint === 'object' ? parsed.byHint : {},
              };
            }
          } catch {}
        }
      }
    }
    if (doneFile) {
      const st = await fileStamp(doneFile);
      if (st !== doneStamp) {
        doneStamp = st;
        if (st === 'enoent') {
          doneStore = { schema: 'sales-revision-done/1', updatedAt: '', items: {} };
        } else {
          try {
            const raw = stripBom(await readFile(doneFile, 'utf8'));
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && parsed.items && typeof parsed.items === 'object') {
              doneStore = {
                schema: 'sales-revision-done/1',
                updatedAt: String(parsed.updatedAt || ''),
                items: parsed.items,
              };
            }
          } catch {}
        }
      }
    }
  }

  async function persistAliases() {
    if (!aliasFile) return;
    aliases.updatedAt = new Date(clock()).toISOString();
    await mkdir(path.dirname(aliasFile), { recursive: true });
    const tmp = aliasFile + '.tmp';
    await writeFile(tmp, JSON.stringify(aliases, null, 2), 'utf8');
    await rename(tmp, aliasFile);
    aliasStamp = await fileStamp(aliasFile);
  }

  async function persistDone() {
    if (!doneFile) return;
    doneStore.updatedAt = new Date(clock()).toISOString();
    await mkdir(path.dirname(doneFile), { recursive: true });
    const tmp = doneFile + '.tmp';
    await writeFile(tmp, JSON.stringify(doneStore, null, 2), 'utf8');
    await rename(tmp, doneFile);
    doneStamp = await fileStamp(doneFile);
  }

  async function persist() {
    if (!dbFile || !state) return;
    await mkdir(path.dirname(dbFile), { recursive: true });
    const tmp = dbFile + '.tmp';
    await writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
    await rename(tmp, dbFile);
    dbStamp = await fileStamp(dbFile);
  }

  async function importFileBuffer(buf, { filename = '', channel = 'smartstore', force = false } = {}) {
    await ensureLoaded();
    if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf);
    const hash = createHash('sha256').update(buf).digest('hex');
    const { format, rows } = parseSpreadsheetBuffer(buf, filename);

    // 1) 스마트스토어 SALES 데이터 테이블인지 우선 판별
    const salesHeader = detectSalesHeaderRow(rows);
    if (salesHeader) {
      const knownStyles = await collectKnownSixDigitStyles({ dataRoot, photoParents });
      const analyzed = analyzeSalesRows(rows, { filename, knownStyles, userAliases: aliases });
      const nowIso = new Date(clock()).toISOString();

      let learningResult = null;
      if (storeConversionStore && typeof storeConversionStore.importKeywordRows === 'function') {
        learningResult = await storeConversionStore.importKeywordRows(analyzed.verifiedKeywords, {
          hash,
          filename,
          format,
          channel,
          sourceType: 'sales-title',
          force,
        });
      }

      const savedRecord = {
        ...analyzed,
        hash,
        format,
        uploadedAt: nowIso,
        learnedKeywordCount: analyzed.verifiedKeywords.length,
        learningDuplicate: Boolean(learningResult?.duplicate),
      };
      // 디스크 저장 시 대용량 중복 배열(verifiedKeywords)은 상위 40개 미리보기만 남김
      savedRecord.verifiedKeywordsPreview = analyzed.verifiedKeywords.slice(0, 40);
      delete savedRecord.verifiedKeywords;

      state = savedRecord;
      await persist();

      const view = applyDoneStatusToDiagnostics(
        applyKnownStylesToDiagnostics(state, knownStyles, aliases),
        doneStore.items,
      );

      return {
        kind: 'sales-diagnostics',
        duplicate: Boolean(learningResult?.duplicate),
        diagnostics: view,
        learning: learningResult,
        storeLearningSummary: storeConversionStore ? await storeConversionStore.getSummary() : null,
      };
    }

    // 2) 유입 검색어 엑셀이면 기존 storeConversionStore로 자동 라우팅
    if (storeConversionStore && typeof storeConversionStore.importFileBuffer === 'function') {
      const kwRes = await storeConversionStore.importFileBuffer(buf, { filename, channel, force });
      return {
        kind: 'search-keywords',
        duplicate: Boolean(kwRes.duplicate),
        diagnostics: state,
        learning: kwRes,
        storeLearningSummary: kwRes.summary,
      };
    }

    throw Error('스마트스토어 SALES 엑셀([채널상품명]/[방문수]) 또는 검색어 통계 엑셀([유입검색어]/[유입수])을 업로드해 주세요.');
  }

  async function getState() {
    await ensureLoaded();
    let diagnosticsView = state;
    if (state) {
      const knownStyles = await collectKnownSixDigitStyles({ dataRoot, photoParents });
      diagnosticsView = applyDoneStatusToDiagnostics(
        applyKnownStylesToDiagnostics(state, knownStyles, aliases),
        doneStore.items,
      );
    }
    return {
      hasData: Boolean(diagnosticsView),
      diagnostics: diagnosticsView,
      storeLearningSummary: storeConversionStore ? await storeConversionStore.getSummary() : null,
    };
  }

  async function setRevisionDone({
    done = true,
    key = '',
    channelProductId = '',
    style = '',
    name = '',
    category = '',
    updatedTitle = '',
    metrics = {},
    periodLabel = '',
  } = {}) {
    await ensureLoaded();
    const cleanStyle = String(style || '').replace(/\D/g, '').slice(0, 6);
    const resolvedKey = String(key || '').trim() || buildDoneItemKey({ channelProductId, style: cleanStyle, name });
    if (!resolvedKey) {
      throw Error('완료 처리할 상품 식별 정보가 없습니다.');
    }
    if (!done) {
      delete doneStore.items[resolvedKey];
      // 동일 품번/상품번호 보조 키도 정리
      const pid = String(channelProductId || '').trim();
      if (pid) delete doneStore.items['pid:' + pid];
      if (cleanStyle.length === 6) delete doneStore.items['style:' + cleanStyle];
      await persistDone();
      return getState();
    }

    const nowIso = new Date(clock()).toISOString();
    doneStore.items[resolvedKey] = {
      key: resolvedKey,
      channelProductId: String(channelProductId || '').trim(),
      style: cleanStyle,
      name: String(name || '').trim(),
      category: String(category || '').trim(),
      updatedTitle: String(updatedTitle || '').trim(),
      completedAt: nowIso,
      baseline: {
        periodLabel: String(periodLabel || state?.period?.label || '').trim(),
        visits: Number(metrics?.visits || 0),
        orders: Number(metrics?.orders || 0),
        netOrders: Number(metrics?.netOrders || 0),
        cvr: Number(metrics?.cvr || 0),
        refundRate: Number(metrics?.refundRate || 0),
        netSales: Number(metrics?.netSales || 0),
      },
    };
    await persistDone();
    return getState();
  }

  async function setStyleAlias({ channelProductId = '', styleHint = '', name = '', category = '', style = '' } = {}) {
    await ensureLoaded();
    const cleanStyle = String(style || '').replace(/\D/g, '').slice(0, 6);
    if (cleanStyle.length !== 6) {
      throw Error('연결할 6자리 원품번을 정확히 입력해 주세요. (예: 134600)');
    }
    const cleanPid = String(channelProductId || '').trim();
    if (cleanPid) {
      aliases.byProductId[cleanPid] = cleanStyle;
    }
    const hintKey = buildHintAliasKey(styleHint, name, category);
    if (hintKey) {
      aliases.byHint[hintKey] = cleanStyle;
    }
    await persistAliases();
    return getState();
  }

  async function clear({ clearKeywords = false, clearDone = false } = {}) {
    await ensureLoaded();
    state = null;
    if (dbFile) await unlink(dbFile).catch(() => {});
    if (clearDone) {
      doneStore = { schema: 'sales-revision-done/1', items: {} };
      if (doneFile) await unlink(doneFile).catch(() => {});
    }
    let storeLearningSummary = null;
    if (clearKeywords && storeConversionStore) {
      storeLearningSummary = await storeConversionStore.clear();
    } else if (storeConversionStore) {
      storeLearningSummary = await storeConversionStore.getSummary();
    }
    return { ok: true, hasData: false, diagnostics: null, storeLearningSummary };
  }

  return { importFileBuffer, getState, setStyleAlias, setRevisionDone, clear };
}

function splitTitle22(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const chars = [...clean];
  return {
    text: clean,
    head22: chars.slice(0, 22).join(''),
    tail22: chars.slice(22).join(''),
    length: chars.length,
  };
}

function inspectBeforeTitleIssues(currentName, style) {
  const clean = String(currentName || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const issues = [];
  const { head22, length } = splitTitle22(clean);
  if (!/남자|남성|여자|여성|남녀공용|공용/.test(head22)) {
    issues.push('앞 22자 내 성별 표기 없음');
  }
  const month = new Date().getMonth() + 1;
  if ([11, 12, 1, 2].includes(month)) {
    if (/(?:^|\s)가을(?:\s|$)/.test(clean) && !/겨울|기모|패딩|후리스|발열/.test(clean)) {
      issues.push("겨울철 단독 '가을' 비시즌어 포함");
    }
    if (/여름|반팔|냉감|린넨|썸머/.test(clean)) {
      issues.push('겨울철 여름 비시즌어 포함');
    }
  } else if ([6, 7, 8].includes(month)) {
    if (/겨울|기모|패딩|후리스|발열/.test(clean)) {
      issues.push('여름철 겨울 비시즌어 포함');
    }
  }
  if (length < 25) issues.push(`상품명 짧음 (${length}자)`);
  else if (length > 42) issues.push(`상품명 과다 (${length}자)`);
  if (style && !clean.includes(style)) {
    issues.push(`품번 6자리(${style}) 미포함/축약 표기`);
  }
  return issues;
}

export function buildSalesRevisionPackage(product, {
  currentName = '',
  quadrant = 'normal',
  hints = [],
  metrics = {},
  titleResult = null,
  tagsResult = null,
  topText = '',
  bottomText = '',
  dataSource = 'cache',
} = {}) {
  const style = String(product?.style || '').trim();
  const before = splitTitle22(currentName || product?.smartstoreName || product?.name || '');
  const beforeIssues = inspectBeforeTitleIssues(before.text, style);

  const rawProposals = Array.isArray(titleResult?.proposals) && titleResult.proposals.length
    ? titleResult.proposals
    : (titleResult?.title
      ? [{ id: 'recommended', label: '추천 수정안', title: titleResult.title, reason: titleResult.source || '스마트스토어 SEO 기준' }]
      : []);

  const proposals = rawProposals.slice(0, 3).map((p, idx) => {
    const split = splitTitle22(p.title || '');
    return {
      id: p.id || `plan-${idx + 1}`,
      label: p.label || `${idx + 1}안`,
      title: split.text,
      head22: split.head22,
      tail22: split.tail22,
      length: split.length,
      reason: p.reason || p.summary || '',
    };
  });

  const primaryTitle = proposals[0]?.title || String(titleResult?.title || product?.smartstoreName || product?.name || '').trim();

  const rawTags = Array.isArray(tagsResult?.tags) ? tagsResult.tags : [];
  const tags = rawTags
    .map(t => (typeof t === 'string' ? { id: '', name: t } : { id: String(t?.id || ''), name: String(t?.name || '').trim() }))
    .filter(t => t.name)
    .slice(0, 10);

  const cleanTop = String(topText || '').trim();
  const cleanBottom = String(bottomText || '').trim();
  const totalSeoChars = [...(cleanTop + cleanBottom).replace(/\s+/g, '')].length;

  const visits = Number(metrics?.visits || 0);
  const orders = Number(metrics?.orders || 0);
  const netOrders = Number(metrics?.netOrders || 0);
  const cvr = Number(metrics?.cvr || 0);
  const refundRate = Number(metrics?.refundRate || 0);
  const dropPct = Number(metrics?.dropPct || 0);
  const isDropping = Boolean(metrics?.isDropping);

  const checklist = [];
  if (quadrant === 'protect') {
    checklist.push('핵심 효자 상품: 현재 상위 노출 중인 상품명 핵심어는 유지하고, 태그·상세 하단 SEO 위주로 보강');
  } else if (quadrant === 'expand') {
    checklist.push('SEO 확장 1순위: 추천 수정안 중 검색량·앞 22자 핵심어가 뚜렷한 안을 선택해 상품명·태그·상세 SEO 반영');
  } else if (quadrant === 'inspect') {
    checklist.push('전환/환불 점검: 대표 썸네일(3:4 크롭 시 인물·밑단 잘림), 판매가·할인가, 상품명 앞 22자 핵심어를 우선 점검');
  }
  if (beforeIssues.some(i => i.includes('비시즌어'))) {
    checklist.push('상품명에서 계절 불일치 단어를 제거하고 현재 시즌 키워드로 교체');
  }
  if (refundRate >= 25 && orders >= 5) {
    checklist.push(`환불율 ${refundRate}% 높음 — 상세페이지 실측 사이즈표, 핏 설명, 실제 색상 안내 문구 보강`);
  }
  if (isDropping) {
    checklist.push(`최근 14일 유입 -${dropPct}% 하락 — 주요 사이즈/색상 품절 여부 및 경쟁가 점검`);
  }
  if (tags.length) {
    checklist.push(`황금 태그 ${tags.length}개 반영 (상품명과 겹치지 않는 연관 검색어 보강)`);
  }
  if (cleanTop || cleanBottom) {
    checklist.push(`상세 네이티브 SEO(상단 2줄 + 최하단 포인트·스펙·Q&A, 공백 제외 ${totalSeoChars}자) 적용 후 최종 저장`);
  }

  return {
    style,
    rawName: String(product?.rawName || '').trim(),
    gender: String(product?.gender || '').trim(),
    consumerPrice: Number(product?.consumerPrice || 0),
    dataSource,
    quadrant,
    protectTitleWarning: quadrant === 'protect'
      ? '핵심 효자 보호 상품입니다. 기존 상품명의 상위 노출 키워드는 가급적 유지하고, 태그 10개와 상세 하단 SEO 보강 위주로 적용하는 것이 안전합니다.'
      : '',
    metrics: {
      visits,
      orders,
      netOrders,
      cvr,
      refundRate,
      netSales: Number(metrics?.netSales || 0),
      isDropping,
      dropPct,
    },
    hints: Array.isArray(hints) ? hints : [],
    before: {
      ...before,
      issues: beforeIssues,
    },
    titleRecommendation: {
      primaryTitle,
      source: String(titleResult?.source || ''),
      proposals,
    },
    tagsRecommendation: {
      tags,
      copyText: tags.map(t => t.name).join(', '),
      source: String(tagsResult?.source || ''),
    },
    seoTextRecommendation: {
      topText: cleanTop,
      bottomText: cleanBottom,
      totalChars: totalSeoChars,
    },
    checklist: checklist.slice(0, 6),
  };
}
