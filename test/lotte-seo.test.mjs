import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {auditLotteSeo,optimizeLotteSeo} from '../lotte-seo.mjs';

test('롯데ON SEO 심사기: 금칙어·브랜드 중복·동의어 중복·40자 초과 정확히 감지',()=>{
  const bad=auditLotteSeo({
    name:'지오다노 ★특가★ 무료배송 26FW 줄무늬 스트라이프 바지 팬츠',
    keywords:'지오다노,바지,팬츠,남성바지,기모바지,와이드바지,겨울바지,데일리룩,캐주얼바지',
    product:{style:'416966'},
  });
  assert.equal(bad.ok,false);
  assert.ok(bad.issues.some(m=>m.includes('금칙어')));
  assert.ok(bad.issues.some(m=>m.includes('특수기호')));
  assert.ok(bad.issues.some(m=>m.includes('40자 제한')));
  assert.ok(bad.warnings.some(m=>m.includes('브랜드명')));
  assert.ok(bad.warnings.some(m=>m.includes('동의어 중복')));
  assert.ok(bad.warnings.some(m=>m.includes('영문 시즌')));

  const good=auditLotteSeo({
    name:'남성 코듀로이 기모 와이드 바지 416966',
    keywords:'지오다노,남자팬츠,골덴바지,통바지,겨울바지,데일리룩',
    product:{style:'416966'},
  });
  assert.equal(good.ok,true);
  assert.ok(good.score>=90);
  assert.ok(good.expandedKeywordCount>=4);
});

test('롯데ON SEO 최적화: 1-B(지오다노 유지)·2-B(영문 시즌 제외)·비중복 40자 확장',async()=>{
  const product={
    style:'416966',
    gender:'남성',
    rawName:'[26FW] NEW 기모 와이드 코듀로이 팬츠',
    name:'남성 기모 와이드 코듀로이 바지 416966',
    material:'면 98%, 폴리우레탄 2%',
    sourceCategory:['MEN','PANTS'],
  };
  const result=await optimizeLotteSeo(product);
  assert.equal(result.policy.keepBrandKeyword,true);
  assert.equal(result.policy.includeSeasonInTitle,false);
  assert.ok(!/26FW|NEW|지오다노/i.test(result.title),result.title);
  assert.ok(result.title.includes('416966'),result.title);
  assert.ok(result.title.length<=40,result.title);

  assert.ok(result.keywords.startsWith('지오다노,'),result.keywords);
  assert.ok(result.keywords.length<=40,result.keywords);
  assert.equal(result.audit.ok,true);
  assert.ok(result.audit.expandedKeywordCount>=2,result.keywords);
});

test('롯데ON SEO 최적화: 검증된 면 100% 고시 근거 자동 보강 및 금칙어 제거',async()=>{
  const product={
    style:'026989',
    gender:'남성',
    rawName:'[특가] 변우석 스누피 기모 테리 후드티',
    name:'남성 스누피 기모 테리 후드티 026989',
    material:'면 100%',
    noticeVerified:true,
    sourceCategory:['MEN','TOP','맨투맨/후드'],
  };
  const result=await optimizeLotteSeo(product);
  assert.ok(!/특가|변우석/.test(result.title),result.title);
  assert.ok(result.title.includes('면100%'),result.title);
  assert.ok(result.keywords.startsWith('지오다노,'),result.keywords);
  assert.ok(result.keywords.length<=40,result.keywords);
  assert.equal(result.audit.ok,true);
});

test('076910 회귀: 영문-하이픈(G-MOTION) 제거 시 하이픈(-)이 상품명에 절대 남지 않음',async()=>{
  const product={
    style:'076910',
    gender:'남성',
    rawName:'CLOUD LIGHT G-MOTION 목넥 심리스 경량 패딩',
    name:'남성 목넥 심리스 경량 패딩 076910',
    material:'겉감표면: 폴리에스터 100% / 겉감이면: 폴리에스터 100% / 충전재: 폴리에스터 100%',
    sourceCategory:['MEN','OUTER'],
  };
  const result=await optimizeLotteSeo(product);
  assert.ok(!/[-–—]/.test(result.title),result.title);
  assert.equal(result.title,'남성 목넥 심리스 경량 패딩 076910');
  assert.ok(!result.keywords.includes('다운점퍼'),result.keywords);
  assert.equal(result.audit.ok,true);

  const hyphenAudit=auditLotteSeo({name:'남성 - 목넥 경량 패딩 076910',keywords:result.keywords,product});
  assert.equal(hyphenAudit.ok,false);
  assert.ok(hyphenAudit.issues.some(m=>m.includes('하이픈')));
});

test('375912 회귀: 경량 베스트(조끼)에 자켓·재킷 키워드가 절대 섞이지 않음',async()=>{
  const product={
    style:'375912',
    gender:'여성',
    rawName:'CLOUD LIGHT 경량 베스트',
    name:'여성 경량 베스트 375912',
    material:'겉감: 나일론 100% / 안감: 나일론 100% / 충전재: 폴리에스터 100%',
    sourceCategory:['WOMEN','OUTER','캐주얼자켓'],
  };
  const result=await optimizeLotteSeo(product);
  assert.equal(result.title,'여성 경량 베스트 375912');
  assert.ok(!/자켓|재킷|점퍼|다운/.test(result.keywords),result.keywords);
  assert.ok(/조끼|베스트/.test(result.keywords),result.keywords);
  assert.equal(result.audit.ok,true);
});

test('lotte-seo.js 프론트엔드 스크립트 구문 오류 없음',async()=>{
  const js=await readFile(new URL('../public/lotte-seo.js',import.meta.url),'utf8');
  assert.doesNotThrow(()=>new vm.Script(js));
});
