// 네이버 스마트스토어 공식 태그 사전 확장 학습·누적 저장소 (봄·여름·가을·겨울·잡화 4계절 지원)
// 전용 크롬의 판매자센터 공식 태그 자동완성 드롭다운에서 확인된 실제 네이버 사전 ID·명칭만 수집·저장합니다.
import { readFileSync, statSync } from 'node:fs';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEARNED_TAGS_FILENAME = 'learned-naver-tags.json';
const DEFAULT_DATA_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');

export const SEASONAL_TAG_SEEDS = {
  spring: [
    '봄자켓', '봄가디건', '봄니트', '봄맨투맨', '봄셔츠', '봄슬랙스', '봄바지',
    '간절기아우터', '트렌치코트', '맥코트', '발마칸코트', '바람막이', '윈드브레이커',
    '트러커자켓', '데님자켓', '블루종', '셔켓', '옥스포드셔츠', '포플린셔츠',
    '스트라이프셔츠', '쭈리맨투맨', '면니트', '치노팬츠', '면바지', '배럴핏',
    '세미와이드', '와이드데님', '출근룩', '오피스룩', '레이어드',
  ],
  summer: [
    '여름바지', '냉감바지', '냉감슬랙스', '쿨팬츠', '쿨티셔츠', '냉감티셔츠',
    '린넨셔츠', '린넨반팔셔츠', '린넨바지', '린넨원피스', '린넨스커트', '시어서커셔츠',
    '반팔카라티', '피케티셔츠', '폴로티', '반팔니트', '반팔가디건', '무지반팔티',
    '오버핏반팔티', '5부반바지', '버뮤다팬츠', '치노반바지', '면반바지', '린넨반바지',
    '나시', '탱크탑', '슬리브리스', '여름바람막이', '여름슬랙스', '여름청바지',
    '여름원피스', '7부바지', '7부티셔츠',
  ],
  fall: [
    '가을자켓', '가을가디건', '가을니트', '가을맨투맨', '가을후드집업', '가을셔츠',
    '가을슬랙스', '가을바지', '코듀로이팬츠', '골덴바지', '스웨이드자켓', '레더자켓',
    '가죽자켓', '트위드자켓', '체크셔츠', '플란넬셔츠', '케이블니트', '아가일니트',
    '모크넥', '모크넥니트', '헨리넥', '헨리넥티셔츠', '와플티셔츠', '하프집업',
    '반집업맨투맨', '반집업니트',
  ],
  winter: [
    '겨울패딩', '경량패딩', '퀼팅패딩', '어니언패딩', '숏패딩', '롱패딩',
    '구스다운', '덕다운', '오리털패딩', '패딩조끼', '경량조끼', '방한점퍼',
    '방한조끼', '하이넥패딩', '후리스', '플리스집업', '기모맨투맨', '기모후드티',
    '기모후드집업', '기모바지', '기모슬랙스', '기모치노팬츠', '기모청바지', '기모조거팬츠',
    '기모티셔츠', '발열내의', '보온내의', '메리노울', '울니트', '캐시미어니트',
    '울코트', '목폴라', '터틀넥',
  ],
  acc: [
    '남자벨트', '여자벨트', '가죽벨트', '양면벨트', '리버시블벨트', '정장벨트',
    '캐주얼벨트', '허리띠', '머플러', '목도리', '울머플러', '캐시미어머플러',
    '패딩머플러', '정장양말', '면양말', '장목양말', '볼캡', '니트모자',
    '비니', '면장갑', '장갑', '자동우산', '장우산', '드로즈', '트렁크',
    '남자속옷', '무지티셔츠', '이너티셔츠',
  ],
};

// 비의류·홍보어·브랜드 혼입 차단 필터
const EXCLUDE_LEARNED_TAG_RE = /최저가|특가|할인|세일|무료배송|당일발송|사은품|증정|1\+1|정리함|기저귀|스타킹|신발|구두|운동화|스니커즈|부츠|샌들|슬리퍼|로퍼|가방|백팩|크로스백|토트백|지갑|시계|팔찌|목걸이|귀걸이|반지|선글라스|안경|화장품|향수|유아|아기|키즈|아동|주니어|임부|애견|강아지|고양이|골프화|등산화|수선|리폼|제작|코디$|스타일링|브랜드$|추천$|쇼핑몰$|선물$|파는곳$|사이트$|매장$/i;

const STANDALONE_ATTR_RE = /^(?:와이드핏|테이퍼드핏|오버핏|루즈핏|슬림핏|레귤러핏|스탠다드핏|배럴핏|세미와이드|부츠컷|스키니핏|스트레이트핏|크롭핏|기모|양기모|경량|발열|냉감|코듀로이|골덴|캐시미어|메리노울|린넨|리넨|시어서커|옥스포드|포플린|스웨이드|트위드|플리스|후리스|오리털|구스다운|덕다운|스판|면|코튼|울|모직|데님|스트라이프|단가라|체크|꽈배기|케이블|골지|와플|아가일|무지|하이넥|모크넥|헨리넥|라운드넥|브이넥|터틀넥|목폴라|반집업|풀집업|리버시블|양면|출근룩|오피스룩|데일리룩|캐주얼룩|미니멀룩|레이어드|방한|방풍|발수)$/;

let cachedPath = '';
let cachedStamp = '';
let cachedTags = [];

export function learnedTagsFilePath(dataRoot = DEFAULT_DATA_ROOT) {
  return path.join(dataRoot || DEFAULT_DATA_ROOT, LEARNED_TAGS_FILENAME);
}

export function cleanLearnedTagName(raw) {
  return String(raw || '').normalize('NFKC').replace(/^#\s*/, '').replace(/\s+/g, '').trim();
}

export function isValidLearnedTag(id, name) {
  const cleanId = String(id || '').replace(/\D/g, '');
  const cleanName = cleanLearnedTagName(name);
  if (!/^\d{1,12}$/.test(cleanId)) return false;
  if (cleanName.length < 2 || cleanName.length > 20) return false;
  if (!/^[가-힣a-zA-Z0-9]+$/.test(cleanName)) return false;
  if (/^\d+$/.test(cleanName)) return false;
  if (EXCLUDE_LEARNED_TAG_RE.test(cleanName)) return false;
  return true;
}

export function inferLearnedTagKind(name) {
  const cleanName = cleanLearnedTagName(name);
  return STANDALONE_ATTR_RE.test(cleanName) ? 'conditional_attribute' : 'garment';
}

export function loadLearnedNaverTagsSync(dataRoot = DEFAULT_DATA_ROOT) {
  const file = learnedTagsFilePath(dataRoot);
  try {
    const st = statSync(file);
    const stamp = `${st.mtimeMs}:${st.size}`;
    if (cachedPath === file && cachedStamp === stamp) return cachedTags;
    const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.tags) ? parsed.tags : [];
    cachedPath = file;
    cachedStamp = stamp;
    cachedTags = list.filter(t => isValidLearnedTag(t?.id, t?.name)).map(t => ({
      id: String(t.id),
      name: cleanLearnedTagName(t.name),
      decision: 'include',
      kind: t.kind === 'conditional_attribute' ? 'conditional_attribute' : inferLearnedTagKind(t.name),
      reason: 'learned_naver_autocomplete',
      conflict: false,
      learned: true,
      seed: t.seed || '',
      observedAt: t.observedAt || '',
    }));
    return cachedTags;
  } catch (e) {
    if (e.code === 'ENOENT') {
      cachedPath = file;
      cachedStamp = 'enoent';
      cachedTags = [];
      return cachedTags;
    }
    return [];
  }
}

export function clearLearnedTagCache() {
  cachedPath = '';
  cachedStamp = '';
  cachedTags = [];
}

export async function getLearnedTagSummary(dataRoot = DEFAULT_DATA_ROOT) {
  const file = learnedTagsFilePath(dataRoot);
  try {
    const raw = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    const tags = Array.isArray(parsed?.tags) ? parsed.tags : [];
    return {
      learnedCount: tags.length,
      updatedAt: parsed?.updatedAt || '',
      harvestedSeedsCount: Array.isArray(parsed?.harvestedSeeds) ? parsed.harvestedSeeds.length : 0,
      seasonSeedCounts: Object.fromEntries(Object.entries(SEASONAL_TAG_SEEDS).map(([k, v]) => [k, v.length])),
      totalDefaultSeeds: Object.values(SEASONAL_TAG_SEEDS).reduce((a, b) => a + b.length, 0),
    };
  } catch {
    return {
      learnedCount: 0,
      updatedAt: '',
      harvestedSeedsCount: 0,
      seasonSeedCounts: Object.fromEntries(Object.entries(SEASONAL_TAG_SEEDS).map(([k, v]) => [k, v.length])),
      totalDefaultSeeds: Object.values(SEASONAL_TAG_SEEDS).reduce((a, b) => a + b.length, 0),
    };
  }
}

export async function mergeLearnedNaverTags(entries = [], { dataRoot = DEFAULT_DATA_ROOT, seeds = [] } = {}) {
  const file = learnedTagsFilePath(dataRoot);
  let state = { schema: 'learned-naver-tags/1', updatedAt: '', harvestedSeeds: [], tags: [] };
  try {
    const raw = (await readFile(file, 'utf8')).replace(/^\uFEFF/, '');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      state = {
        schema: 'learned-naver-tags/1',
        updatedAt: String(parsed.updatedAt || ''),
        harvestedSeeds: Array.isArray(parsed.harvestedSeeds) ? parsed.harvestedSeeds : [],
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      };
    }
  } catch {}

  const byId = new Map();
  const byName = new Map();
  for (const t of state.tags) {
    if (!isValidLearnedTag(t?.id, t?.name)) continue;
    const cleanId = String(t.id);
    const cleanName = cleanLearnedTagName(t.name);
    const item = {
      id: cleanId,
      name: cleanName,
      kind: t.kind === 'conditional_attribute' ? 'conditional_attribute' : inferLearnedTagKind(cleanName),
      seed: String(t.seed || ''),
      observedAt: String(t.observedAt || ''),
    };
    byId.set(cleanId, item);
    byName.set(cleanName.toLowerCase(), cleanId);
  }

  const nowIso = new Date().toISOString();
  let added = 0;
  let skipped = 0;

  for (const rawEntry of (Array.isArray(entries) ? entries : [])) {
    const cleanId = String(rawEntry?.id || '').replace(/\D/g, '');
    const cleanName = cleanLearnedTagName(rawEntry?.name || '');
    if (!isValidLearnedTag(cleanId, cleanName)) {
      skipped++;
      continue;
    }
    const lowerName = cleanName.toLowerCase();
    if (byId.has(cleanId) || byName.has(lowerName)) continue;
    const item = {
      id: cleanId,
      name: cleanName,
      kind: inferLearnedTagKind(cleanName),
      seed: String(rawEntry?.seed || '').slice(0, 40),
      observedAt: nowIso,
    };
    byId.set(cleanId, item);
    byName.set(lowerName, cleanId);
    added++;
  }

  const seedSet = new Set(state.harvestedSeeds);
  for (const s of (Array.isArray(seeds) ? seeds : [])) {
    const clean = cleanLearnedTagName(s);
    if (clean) seedSet.add(clean);
  }

  if (added > 0 || seedSet.size !== state.harvestedSeeds.length) {
    state.updatedAt = nowIso;
    state.harvestedSeeds = [...seedSet];
    state.tags = [...byId.values()].sort((a, b) => Number(a.id) - Number(b.id));
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    await writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
    await rename(tmp, file);
    clearLearnedTagCache();
  }

  return {
    added,
    skipped,
    totalLearned: byId.size,
    harvestedSeedsCount: seedSet.size,
    updatedAt: state.updatedAt,
  };
}

export function resolveHarvestSeeds({ seasons = ['all'], extraSeeds = [] } = {}) {
  const cleanExtra = (Array.isArray(extraSeeds) ? extraSeeds : []).map(cleanLearnedTagName).filter(Boolean);
  const req = Array.isArray(seasons)
    ? (seasons.length ? seasons : (cleanExtra.length ? [] : ['all']))
    : ['all'];
  const list = [];
  const push = w => {
    const clean = cleanLearnedTagName(w);
    if (clean && !list.includes(clean)) list.push(clean);
  };
  if (req.includes('all')) {
    for (const arr of Object.values(SEASONAL_TAG_SEEDS)) {
      for (const w of arr) push(w);
    }
  } else {
    for (const s of req) {
      for (const w of (SEASONAL_TAG_SEEDS[s] || [])) push(w);
    }
  }
  for (const w of cleanExtra) push(w);
  return list;
}

// 전용 크롬의 스마트스토어 상품등록/수정 화면에서 네이버 공식 태그 자동완성 목록만 읽기 전용으로 수집 (클릭·저장 0회)
export async function harvestSmartstoreTagsFromPage(page, {
  dataRoot = DEFAULT_DATA_ROOT,
  seasons = ['all'],
  extraSeeds = [],
  log = () => {},
  check = () => {},
  onProgress = () => {},
} = {}) {
  const seeds = resolveHarvestSeeds({ seasons, extraSeeds });
  if (!seeds.length) throw Error('수집할 태그 씨앗어가 없습니다.');

  check();
  const scope = (typeof page.frames === 'function'
    ? page.frames().find(fr => /\/ncp\//.test(fr.url()))
    : null) || page;
  const waitMs = ms => new Promise(resolve => setTimeout(resolve, ms));

  const field = scope.locator('.input-tag .selectize-input input').first();
  if (!await field.isVisible().catch(() => false)) {
    const titleLabel = scope.locator('.title-line').filter({ hasText: '검색설정' }).first().locator('label').first();
    if (await titleLabel.count().catch(() => 0)) {
      await titleLabel.scrollIntoViewIfNeeded().catch(() => {});
      await titleLabel.click();
      await field.waitFor({ state: 'visible', timeout: 6000 }).catch(() => {});
    } else {
      const legacyBtn = scope.getByRole('button', { name: /^검색설정 도움말/ });
      if (await legacyBtn.count().catch(() => 0)) {
        await legacyBtn.click();
        await field.waitFor({ state: 'visible', timeout: 6000 }).catch(() => {});
      }
    }
  }
  if (!await field.isVisible().catch(() => false)) {
    throw Error('스마트스토어 상품 등록/수정 화면의 [검색설정 > 태그 입력칸]을 찾지 못했습니다. 전용 크롬에서 상품 등록 또는 수정 화면을 연 뒤 다시 시도해 주세요.');
  }

  const control = field.locator('../..');
  const dropdownOptions = control.locator('.selectize-dropdown-content [data-selectable][data-value]');
  const observed = [];
  const seenIds = new Set();

  await field.scrollIntoViewIfNeeded().catch(() => {});
  await field.click().catch(() => {});

  for (let i = 0; i < seeds.length; i++) {
    check();
    const seed = seeds[i];
    await field.fill('');
    await field.pressSequentially(seed, { delay: 0 });
    await field.press('End');
    try {
      await dropdownOptions.first().waitFor({ state: 'visible', timeout: 1200 });
      await waitMs(160);
      const items = await dropdownOptions.evaluateAll(els => els.map(el => ({
        id: el.getAttribute('data-value') || '',
        name: (el.textContent || '').trim(),
      })));
      for (const item of items) {
        const cleanId = String(item.id || '').replace(/\D/g, '');
        const cleanName = cleanLearnedTagName(item.name);
        if (cleanId && cleanName && !seenIds.has(cleanId)) {
          seenIds.add(cleanId);
          observed.push({ id: cleanId, name: cleanName, seed });
        }
      }
    } catch {
      // 해당 씨앗어 자동완성 결과 없음 — 안전하게 다음으로
    }
    if ((i + 1) % 10 === 0 || i === seeds.length - 1) {
      onProgress({ current: i + 1, total: seeds.length, observedCount: observed.length, seed });
    }
  }

  // 입력창 깨끗하게 복원 (선택·저장 절대 안 함)
  await field.fill('');
  await field.press('Escape').catch(() => {});
  await field.press('Tab').catch(() => {});

  const merged = await mergeLearnedNaverTags(observed, { dataRoot, seeds });
  log(`네이버 공식 태그 사전 확장 학습 완료 · 씨앗어 ${seeds.length}개 조회 · 관측 ${observed.length}건 · 신규 ${merged.added}개 추가 (누적 학습 ${merged.totalLearned}개)`);

  return {
    seedsQueried: seeds.length,
    observedCount: observed.length,
    ...merged,
  };
}
