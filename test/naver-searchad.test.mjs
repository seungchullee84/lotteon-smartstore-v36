import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {
  signSearchAd,
  parseSearchCount,
  hasSearchAdCredentials,
  loadSearchAdCredentials,
  saveSearchAdCredentials,
  maskCustomerId,
  createSearchAdClient,
} from '../naver-searchad.mjs';

test('네이버 검색광고 HMAC-SHA256 서명 및 검색량 파싱 (< 10 처리 포함)',()=>{
  const sig=signSearchAd({timestamp:'1700000000000',method:'GET',uri:'/keywordstool',secretKey:'test-secret'});
  assert.equal(typeof sig,'string');
  assert.ok(sig.length>20);
  // 동일 입력은 항상 동일 서명
  assert.equal(sig,signSearchAd({timestamp:'1700000000000',method:'get',uri:'/keywordstool',secretKey:'test-secret'}));

  assert.equal(parseSearchCount('< 10'),5);
  assert.equal(parseSearchCount('<10'),5);
  assert.equal(parseSearchCount('12,340'),12340);
  assert.equal(parseSearchCount(450),450);
  assert.equal(parseSearchCount(''),0);
  assert.equal(maskCustomerId('1234567'),'12****67');
  assert.equal(maskCustomerId('123'),'****');
});

test('네이버 검색광고 설정 저장·불러오기·삭제 및 유효성 검증',async()=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'searchad-test-'));
  try{
    const initial=await loadSearchAdCredentials(tmp);
    assert.equal(hasSearchAdCredentials(initial),false);

    await assert.rejects(()=>saveSearchAdCredentials(tmp,{customerId:'abc',apiLicense:'1234567890',secretKey:'1234567890'}),/숫자/);
    await assert.rejects(()=>saveSearchAdCredentials(tmp,{customerId:'123456',apiLicense:'short',secretKey:'short'}),/확인/);

    const saved=await saveSearchAdCredentials(tmp,{
      customerId:'1234567',
      apiLicense:'0100000000abcdef1234',
      secretKey:'AQAAAA1234567890secret',
    });
    assert.equal(hasSearchAdCredentials(saved),true);

    const loaded=await loadSearchAdCredentials(tmp);
    assert.deepEqual(loaded,saved);

    const cleared=await saveSearchAdCredentials(tmp,{clear:true});
    assert.equal(hasSearchAdCredentials(cleared),false);
    assert.equal(hasSearchAdCredentials(await loadSearchAdCredentials(tmp)),false);
  }finally{
    await rm(tmp,{recursive:true,force:true});
  }
});

test('네이버 검색광고 클라이언트: 월간 검색량 조회·캐시·인증 오류 처리',async()=>{
  let calls=0;
  let now=1700000000000;
  const creds={
    customerId:'1234567',
    apiLicense:'0100000000abcdef1234',
    secretKey:'AQAAAA1234567890secret',
  };
  const client=createSearchAdClient({
    clock:()=>now,
    fetchImpl:async(url,opts)=>{
      calls++;
      assert.ok(url.includes('/keywordstool?'));
      assert.ok(url.includes('showDetail=1'));
      assert.equal(opts.headers['X-Customer'],creds.customerId);
      assert.equal(opts.headers['X-API-KEY'],creds.apiLicense);
      assert.ok(opts.headers['X-Signature']);
      return {
        ok:true,
        status:200,
        json:async()=>({
          keywordList:[
            {relKeyword:'여자경량조끼',monthlyPcQcCnt:'1,200',monthlyMobileQcCnt:'9,800',compIdx:'높음'},
            {relKeyword:'패딩조끼',monthlyPcQcCnt:'< 10',monthlyMobileQcCnt:'320',compIdx:'중간'},
          ],
        }),
      };
    },
  });

  const rows=await client.queryRelated(['여성 베스트','여성베스트'],creds);
  assert.equal(calls,1);
  assert.equal(rows.length,2);
  assert.equal(rows[0].keyword,'여자경량조끼');
  assert.equal(rows[0].total,11000);
  assert.equal(rows[1].total,325);

  // 1시간 이내 캐시 히트
  now+=60000;
  const cached=await client.queryRelated(['여성베스트'],creds);
  assert.equal(calls,1);
  assert.equal(cached[0].total,11000);

  // 인증 실패 401 안내 메시지
  const failClient=createSearchAdClient({
    fetchImpl:async()=>({ok:false,status:401}),
  });
  await assert.rejects(()=>failClient.verify(creds),/인증 실패/);
});
