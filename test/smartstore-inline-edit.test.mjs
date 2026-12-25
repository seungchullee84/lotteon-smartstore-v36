import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { buildSmartstoreDetail } from '../smartstore-template-three-native.mjs';

test('템플릿 3 HTML은 직접 클릭 편집 마커를 포함하고 수동 수정 소구점을 원문 그대로 유지한다', () => {
  const sample = {
    style: '026980',
    name: '지오다노 남성 기모 맨투맨',
    smartstoreName: '지오다노 남자 기모 맨투맨 026980',
    colors: ['01블랙', '02네이비'],
    images: { main: '/image/main' },
    seoTopText: '오타있는 상단 문구',
    seoBottomText: 'Q. 배송은 언제 되나요?\nA. 오전 11:30 전 결제 시 당일 출고됩니다.',
    smartstoreDetail: {
      style: '026980',
      heroImage: '/smartstore-photo/aaaaaaaaaaaaaaaaaaaaaaaa',
      colorImages: {
        '01블랙': ['/smartstore-photo/aaaaaaaaaaaaaaaaaaaaaaaa', '/smartstore-photo/bbbbbbbbbbbbbbbbbbbbbbbb'],
      },
      sellingPoints: [
        { title: '직접 고친 포인트', description: '원하는 그대로 출력되는 문장', evidence: '직접 입력', manual: true },
      ],
    },
  };
  const built = buildSmartstoreDetail(sample);
  assert.match(built.html, /data-inline-edit="headline"/);
  assert.match(built.html, /data-inline-edit="seoTop"/);
  assert.match(built.html, /data-inline-edit="heroPhoto"/);
  assert.match(built.html, /data-inline-edit="sellingPoint"/);
  assert.match(built.html, /data-inline-edit="colorGroup"/);
  assert.match(built.html, /data-inline-edit="colorPhoto"/);
  assert.match(built.html, /data-inline-edit="seoBottom"/);
  assert.match(built.html, /직접 고친 포인트/);
  assert.match(built.html, /원하는 그대로 출력되는 문장/);
});

test('크게 보기 미리보기에서 제목·소구점·사진을 클릭해 바로 수정하고 API로 저장한다', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const savedCalls = [];
    const state = {
      style: '026980',
      sourceUrl: 'https://www.giordano.co.kr/test',
      headline: '지오다노 오타제목',
      defaultHeadline: '지오다노 남자 기모 맨투맨 026980',
      seoTopText: '부제 원문입니다',
      seoBottomText: 'Q. 정품인가요?\nA. 동탄롯데백화점 정품입니다.',
      sellingPoints: [
        { title: '포근한 기모', description: '오타있는 설명입니다', evidence: '원문', manual: true },
      ],
      colors: ['01블랙'],
      heroImage: '/smartstore-photo/aaaaaaaaaaaaaaaaaaaaaaaa',
      colorImages: {
        '01블랙': ['/smartstore-photo/aaaaaaaaaaaaaaaaaaaaaaaa', '/smartstore-photo/bbbbbbbbbbbbbbbbbbbbbbbb'],
      },
    };
    const svgImg = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240"><rect width="200" height="240" fill="#ddd"/></svg>');

    await page.route('https://inline.test/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/smartstore-inline-data') {
        return route.fulfill({ contentType: 'application/json; charset=utf-8', body: JSON.stringify({ ok: true, ...state }) });
      }
      if (url.pathname === '/api/smartstore-inline-edit') {
        const body = JSON.parse(route.request().postData() || '{}');
        savedCalls.push({ endpoint: url.pathname, body });
        if (body.kind === 'headline') state.headline = body.value;
        if (body.kind === 'seoTop') state.seoTopText = body.value;
        if (body.kind === 'seoBottom') state.seoBottomText = body.value;
        if (body.kind === 'sellingPoints') state.sellingPoints = body.points;
        return route.fulfill({ contentType: 'application/json; charset=utf-8', body: JSON.stringify({ ok: true, kind: body.kind, revision: 2 }) });
      }
      if (url.pathname === '/api/smartstore-inline-photo') {
        const body = JSON.parse(route.request().postData() || '{}');
        savedCalls.push({ endpoint: url.pathname, body });
        if (body.action === 'move-color-photo') {
          const arr = state.colorImages[body.color];
          const [a, b] = [arr[body.index], arr[body.index + body.delta]];
          arr[body.index] = b;
          arr[body.index + body.delta] = a;
        }
        return route.fulfill({ contentType: 'application/json; charset=utf-8', body: JSON.stringify({ ok: true, action: body.action, revision: 3 }) });
      }
      if (url.pathname === '/smartstore-detail-preview.html') {
        const built = buildSmartstoreDetail({
          style: state.style,
          name: state.defaultHeadline,
          smartstoreName: state.defaultHeadline,
          templateHeadline: state.headline,
          templateHeadline3: state.headline,
          seoTopText: state.seoTopText,
          seoBottomText: state.seoBottomText,
          colors: state.colors,
          images: { main: svgImg },
          smartstoreDetail: {
            style: state.style,
            heroImage: state.heroImage,
            colorImages: state.colorImages,
            sellingPoints: state.sellingPoints,
          },
        }, { imageUrl: () => svgImg });
        return route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html lang="ko"><head><meta charset="utf-8"></head><body>${built.html}</body></html>`,
        });
      }
      return route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: `<!doctype html><html lang="ko"><head><meta charset="utf-8"></head><body><input id="templateHeadline" value="${state.headline}"><div id="detailPreview" tabindex="0"><iframe src="https://inline.test/smartstore-detail-preview.html?style=026980"></iframe></div></body></html>`,
      });
    });

    await page.goto('https://inline.test/');
    await page.addStyleTag({ content: await readFile(new URL('../public/style.css', import.meta.url), 'utf8') });
    await page.addScriptTag({ content: await readFile(new URL('../public/detail-preview.js', import.meta.url), 'utf8') });

    await page.locator('#openLargeDetailPreview').click();
    await page.waitForFunction(() => document.getElementById('largeDetailPreview').open);
    await page.locator('.inline-edit-toggle').waitFor({ state: 'visible' });

    const frame = page.frameLocator('#largeDetailPreview iframe');

    // 1. 제목 클릭 수정
    await frame.locator('[data-inline-edit="headline"]').click();
    await page.locator('.inline-editor-sheet textarea').fill('지오다노 깔끔하게 수정된 제목');
    await page.getByRole('button', { name: '저장 후 바로 반영' }).click();
    await page.waitForFunction(() => document.getElementById('templateHeadline').value === '지오다노 깔끔하게 수정된 제목');
    await frame.locator('[data-inline-edit="headline"]').filter({ hasText: '지오다노 깔끔하게 수정된 제목' }).waitFor({ state: 'visible' });

    // 2. 핵심 소구점 클릭 수정
    await frame.locator('[data-inline-edit="sellingPoint"]').first().click();
    await page.locator('.inline-editor-sheet input[type="text"]').fill('따뜻한 기모 안감');
    await page.locator('.inline-editor-sheet textarea').fill('오타를 깔끔하게 고쳤습니다.');
    await page.getByRole('button', { name: '저장 후 바로 반영' }).click();
    await frame.locator('[data-inline-edit="sellingPoint"]').filter({ hasText: '따뜻한 기모 안감' }).waitFor({ state: 'visible' });

    // 3. 색상 사진 클릭 -> 순서 이동
    await frame.locator('[data-inline-edit="colorPhoto"]').first().click();
    await page.getByRole('button', { name: '→ 뒤로' }).click();
    await page.waitForFunction(() => document.querySelector('.inline-editor-backdrop').hidden);

    assert.equal(savedCalls.length, 3);
    assert.equal(savedCalls[0].body.kind, 'headline');
    assert.equal(savedCalls[0].body.value, '지오다노 깔끔하게 수정된 제목');
    assert.equal(savedCalls[1].body.kind, 'sellingPoints');
    assert.equal(savedCalls[1].body.points[0].title, '따뜻한 기모 안감');
    assert.equal(savedCalls[2].body.action, 'move-color-photo');
  } finally {
    await browser.close();
  }
});
