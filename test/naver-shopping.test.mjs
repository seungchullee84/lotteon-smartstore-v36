import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {
  SHOPPING_CATEGORY_CODES,
  SHOPPING_LEAF_CATEGORY_CODES,
  hasShoppingInsightCredentials,
  resolveShoppingCategory,
  insightPeriod,
  evaluateInsightScore,
  createShoppingInsightClient,
} from '../naver-shopping.mjs';

test('쇼핑 인사이트 카테고리 코드 매핑 (소분류 실측 코드 + 중분류 폴백) 및 기간 계산',()=>{
  assert.equal(resolveShoppingCategory({gender:'여성'},'베스트').code,SHOPPING_CATEGORY_CODES.WOMEN);
  assert.equal(resolveShoppingCategory({gender:'남성'},'바지').code,SHOPPING_LEAF_CATEGORY_CODES.남성.바지.code);
  assert.equal(resolveShoppingCategory({gender:'여성'},'청바지').code,SHOPPING_LEAF_CATEGORY_CODES.여성.청바지.code);
  assert.equal(resolveShoppingCategory({gender:'남성'},'벨트').code,SHOPPING_CATEGORY_CODES.ACCESSORY);
  assert.equal(resolveShoppingCategory({gender:'공용'},'티셔츠').code,SHOPPING_CATEGORY_CODES.APPAREL);
  assert.equal(hasShoppingInsightCredentials({clientId:'id',clientSecret:'sec'}),true);
  assert.equal(hasShoppingInsightCredentials({clientId:'',clientSecret:''}),false);

  const p=insightPeriod(new Date('2026-12-07T06:00:00Z'));
  assert.equal(p.endDate,'2026-12-06');
  assert.equal(p.startDate,'2026-11-08');
  assert.equal(p.timeUnit,'week');
});

test('쇼핑 인사이트 점수 판정: verified / mixed / excluded / unverified',()=>{
  const v=evaluateInsightScore({sum:373.3,anchorSum:373.3,category:'50000167',categoryLabel:'여성의류'});
  assert.equal(v.status,'verified');
  assert.equal(v.relativeScore,1);

  const m=evaluateInsightScore({sum:30,anchorSum:373.3,category:'50000167',categoryLabel:'여성의류'});
  assert.equal(m.status,'mixed');

  const e=evaluateInsightScore({sum:0.1,anchorSum:373.3,category:'50000167',categoryLabel:'여성의류'});
  assert.equal(e.status,'excluded');

  const eZero=evaluateInsightScore({sum:0,anchorSum:200,category:'50000167',categoryLabel:'여성의류'});
  assert.equal(eZero.status,'excluded');

  const u=evaluateInsightScore({sum:0,anchorSum:0,category:'50000167',categoryLabel:'여성의류'});
  assert.equal(u.status,'unverified');
});

test('쇼핑 인사이트 클라이언트: 배치 조회 · 14일 자동 누적 캐시 · 재시작 재사용 · 오프라인 폴백 · 403 안내',async()=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'shopping-insight-test-'));
  try{
    let calls=0;
    let now=new Date('2026-12-07T06:00:00Z').getTime();
    const creds={clientId:'ncp-client-id',clientSecret:'ncp-client-secret'};
    const product={gender:'여성',rawName:'CLOUD LIGHT 경량 베스트'};

    const fetchImpl=async(url,opts)=>{
      calls++;
      assert.ok(url.includes('/shopping/v1/category/keywords'));
      assert.equal(opts.headers['X-NCP-APIGW-API-KEY-ID'],creds.clientId);
      assert.equal(opts.headers['X-NCP-APIGW-API-KEY'],creds.clientSecret);
      const body=JSON.parse(opts.body);
      assert.equal(body.category,SHOPPING_CATEGORY_CODES.WOMEN);
      const scores={
        여성베스트:[{period:'2026-11-09',ratio:80},{period:'2026-11-16',ratio:85},{period:'2026-11-23',ratio:90},{period:'2026-11-30',ratio:95}],
        여자패딩조끼:[{period:'2026-11-09',ratio:30},{period:'2026-11-16',ratio:35},{period:'2026-11-23',ratio:80},{period:'2026-11-30',ratio:100}],
        등산조끼:[{period:'2026-11-09',ratio:0.1}],
      };
      return {
        ok:true,
        status:200,
        json:async()=>({
          results:body.keyword.map(k=>({title:k.name,keyword:k.param,data:scores[k.name]||[]})),
        }),
      };
    };

    const client1=createShoppingInsightClient({dataRoot:tmp,fetchImpl,clock:()=>now});
    const audit1=await client1.auditKeywords(['여자패딩조끼','등산조끼'],product,'베스트',creds,{anchorKeyword:'여성베스트'});
    assert.equal(calls,1);
    assert.equal(audit1.usedLiveApi,true);
    assert.equal(audit1.verifiedCount,1);
    assert.equal(audit1.excludedCount,1);
    assert.equal(audit1.cachedTotal,2);
    assert.equal(audit1.map.get('여자패딩조끼').status,'verified');
    assert.equal(audit1.map.get('여자패딩조끼').isRising,true);
    assert.ok(audit1.map.get('여자패딩조끼').momentum>=2);
    assert.equal(audit1.map.get('등산조끼').status,'excluded');

    // 새 클라이언트 인스턴스: 디스크 캐시에서 로드해 추가 호출 0회
    const client2=createShoppingInsightClient({dataRoot:tmp,fetchImpl,clock:()=>now+3600000});
    const audit2=await client2.auditKeywords(['여자패딩조끼','등산조끼'],product,'베스트',creds,{anchorKeyword:'여성베스트'});
    assert.equal(calls,1);
    assert.equal(audit2.usedLiveApi,false);
    assert.equal(audit2.usedCacheCount,2);
    assert.equal(audit2.verifiedCount,1);
    assert.equal(audit2.excludedCount,1);

    // 오프라인/키 미설정 상태에서도 누적 캐시 정상 활용
    const offline=await client2.auditKeywords(['여자패딩조끼'],product,'베스트',{clientId:'',clientSecret:''});
    assert.equal(offline.map.get('여자패딩조끼').status,'verified');

    const stats=await client2.getStats();
    assert.equal(stats.cachedCount,2);
    assert.equal(stats.freshCount,2);

    // 403 권한 오류 안내
    const failClient=createShoppingInsightClient({fetchImpl:async()=>({ok:false,status:403})});
    await assert.rejects(()=>failClient.verify(creds),/쇼핑 인사이트/);
  }finally{
    await rm(tmp,{recursive:true,force:true});
  }
});
