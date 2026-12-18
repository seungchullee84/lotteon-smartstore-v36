import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { publishable } from '../github-sync.mjs';
import { updatePath } from '../mybox-apply-update.mjs';

async function loadCtrAudit() {
  const code = await readFile(new URL('../public/smartstore-ctr-preview.js', import.meta.url), 'utf8');
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox);
  return sandbox.__smartstoreCtrAudit;
}

test('네이버 모바일 검색카드 CTR 검수: 정상 상품명 4/4 통과 및 앞 22자 경계 분할', async () => {
  const audit = await loadCtrAudit();
  const res = audit({
    title: '지오다노 여자 경량패딩 퀼팅 어니언 점퍼 겨울 375908',
    gender: '여성',
    price: 59800,
    hasImage: true,
    month: 12,
  });
  assert.equal(res.status, 'good');
  assert.equal(res.passCount, 4);
  assert.equal([...res.head].length, 22);
  assert.ok(res.tail.length > 0);
  assert.equal(res.price, 59800);
});

test('앞 22자 핵심 품목/성별 누락 · 금지어 · 중복어 · 비시즌어 · 길이 초과 감지', async () => {
  const audit = await loadCtrAudit();

  // 앞 22자 밖으로 성별·품목어가 밀려난 경우
  const pushedOut = audit({
    title: '지오다노 2026 신상 데일리 베이직 퀼팅 경량 여자 패딩 375908',
    gender: '여성',
    price: 49800,
    hasImage: true,
    month: 12,
  });
  assert.equal(pushedOut.checks[0].ok, false);
  assert.ok(pushedOut.checks[0].detail.includes('앞 22자 내'));

  // 금지어 + 중복 단어 + 겨울철 비시즌어(반팔) + 39자 초과
  const bad = audit({
    title: '지오다노 남자 반팔 티셔츠 티셔츠 무료배송 특가 여름 데일리 베이직 긴 상품명 026980',
    gender: '남성',
    price: 19800,
    hasImage: false,
    month: 12,
  });
  assert.equal(bad.status, 'error');
  assert.equal(bad.checks[1].level, 'error');
  assert.equal(bad.checks[2].level, 'error');
  assert.ok(bad.checks[2].detail.includes('금지·홍보어'));
  assert.ok(bad.checks[2].detail.includes('중복 단어(티셔츠)'));
  assert.ok(bad.checks[2].detail.includes('비시즌어'));
  assert.equal(bad.checks[3].ok, false);
});

test('A안 프론트엔드 파일 배포 화이트리스트 호환 확인', () => {
  assert.equal(publishable('public/smartstore-ctr-preview.js'), true);
  assert.equal(updatePath('public/smartstore-ctr-preview.js'), true);
});
