import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {
  hasShoppingCredentials,
  loadShoppingCredentials,
  saveShoppingCredentials,
  maskClientId,
  analyzeShoppingPayload,
  evaluateShoppingEntry,
  createShoppingClient,
} from '../naver-shopping.mjs';

test('네이버 쇼핑 검색 API 설정 저장·불러오기·BOM 호환·삭제 및 마스킹',async()=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'shopping-api-test-'));
  try{
    assert.equal(hasShoppingCredentials(await loadShoppingCredentials(tmp)),false);
    assert.equal(maskClientId('AbCdEf12345'),'AbC****45');
    assert.equal(maskClientId('short'),'****');

    await assert.rejects(()=>saveShoppingCredentials(tmp,{clientId:'123',clientSecret:'456'}),/확인/);

    const saved=await saveShoppingCredentials(tmp,{
      clientId:'NaverDevClientId123',
      clientSecret:'NaverDevSecret987',
    });
    assert.equal(hasShoppingCredentials(saved),true);
    assert.deepEqual(await loadShoppingCredentials(tmp),saved);

    // UTF-8 BOM 포함 파일도 안전 파싱
    await writeFile(
      path.join(tmp,'naver-shopping-settings.json'),
      '\uFEFF'+JSON.stringify({clientId:'BomClientId123',clientSecret:'BomSecret987'}),
      'utf8'
    );
    const bomLoaded=await loadShoppingCredentials(tmp);
    assert.equal(bomLoaded.clientId,'BomClientId123');

    const cleared=await saveShoppingCredentials(tmp,{clear:true});
    assert.equal(hasShoppingCredentials(cleared),false);
    assert.equal(hasShoppingCredentials(await loadShoppingCredentials(tmp)),false);
  }finally{
    await rm(tmp,{recursive:true,force:true});
  }
});

test('쇼핑 카테고리 분포 분석 및 verified / mixed / excluded / unverified 판정',()=>{
  const product={gender:'여성',rawName:'CLOUD LIGHT 경량 베스트'};
  const makeItems=(list)=>({
    total:15200,
    items:list.map(([category1,category2,category3,category4=''])=>({category1,category2,category3,category4})),
  });

  // 1) 여성 베스트 90% 일치 -> verified
  const verifiedPayload=makeItems([
    ...Array.from({length:9},()=>['패션의류','여성의류','베스트']),
    ['패션의류','남성의류','베스트'],
  ]);
  const vAnalyzed=analyzeShoppingPayload('여자패딩조끼',verifiedPayload,1700000000000);
  assert.equal(vAnalyzed.totalProducts,15200);
  assert.equal(vAnalyzed.topCategory,'패션의류 > 여성의류 > 베스트');
  assert.equal(vAnalyzed.topPercent,90);
  const vEval=evaluateShoppingEntry(vAnalyzed,product,'베스트');
  assert.equal(vEval.status,'verified');
  assert.equal(vEval.matchPercent,90);

  // 2) 등산의류 90% -> excluded
  const excludedPayload=makeItems([
    ...Array.from({length:9},()=>['스포츠/레저','등산','등산의류','조끼']),
    ['패션의류','여성의류','베스트'],
  ]);
  const eEval=evaluateShoppingEntry(analyzeShoppingPayload('방한조끼',excludedPayload),product,'베스트');
  assert.equal(eEval.status,'excluded');
  assert.equal(eEval.matchPercent,10);

  // 3) 남녀 50:50 혼재 -> mixed
  const mixedPayload=makeItems([
    ...Array.from({length:5},()=>['패션의류','여성의류','베스트']),
    ...Array.from({length:5},()=>['패션의류','남성의류','베스트']),
  ]);
  const mEval=evaluateShoppingEntry(analyzeShoppingPayload('패딩조끼',mixedPayload),product,'베스트');
  assert.equal(mEval.status,'mixed');
  assert.equal(mEval.matchPercent,50);

  // 4) 표본 2개 미만 -> unverified
  const smallPayload=makeItems([['패션의류','여성의류','베스트']]);
  assert.equal(evaluateShoppingEntry(analyzeShoppingPayload('희귀조끼',smallPayload),product,'베스트').status,'unverified');
});

test('자동 누적 디스크 캐시: 실시간 조회 저장 · 재시작 후 재사용 · 오프라인 폴백 · 인증 오류 처리',async()=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'shopping-cache-test-'));
  try{
    let calls=0;
    let now=1700000000000;
    const creds={clientId:'ClientId12345',clientSecret:'ClientSecret12345'};
    const product={gender:'여성',rawName:'CLOUD LIGHT 경량 베스트'};

    const fetchImpl=async(url,opts)=>{
      calls++;
      assert.equal(opts.headers['X-Naver-Client-Id'],creds.clientId);
      assert.equal(opts.headers['X-Naver-Client-Secret'],creds.clientSecret);
      const q=new URL(url).searchParams.get('query');
      if(q==='여자패딩조끼'){
        return {
          ok:true,
          status:200,
          json:async()=>({
            total:32400,
            items:Array.from({length:10},()=>({category1:'패션의류',category2:'여성의류',category3:'베스트'})),
          }),
        };
      }
      return {
        ok:true,
        status:200,
        json:async()=>({
          total:8900,
          items:Array.from({length:10},()=>({category1:'스포츠/레저',category2:'등산',category3:'등산의류'})),
        }),
      };
    };

    const client1=createShoppingClient({dataRoot:tmp,fetchImpl,clock:()=>now});
    const audit1=await client1.auditKeywords(['여자패딩조끼','방한조끼'],product,'베스트',creds);
    assert.equal(calls,2);
    assert.equal(audit1.usedLiveApi,true);
    assert.equal(audit1.verifiedCount,1);
    assert.equal(audit1.excludedCount,1);
    assert.equal(audit1.cachedTotal,2);
    assert.equal(audit1.map.get('여자패딩조끼').status,'verified');
    assert.equal(audit1.map.get('방한조끼').status,'excluded');

    // 재시작을 가정한 새 클라이언트: 디스크 캐시에서 로드해 API 추가 호출 0회
    const client2=createShoppingClient({dataRoot:tmp,fetchImpl,clock:()=>now+3600000});
    const audit2=await client2.auditKeywords(['여자패딩조끼','방한조끼'],product,'베스트',creds);
    assert.equal(calls,2);
    assert.equal(audit2.usedLiveApi,false);
    assert.equal(audit2.usedCacheCount,2);
    assert.equal(audit2.verifiedCount,1);
    assert.equal(audit2.excludedCount,1);

    // 키 없이 오프라인 상태에서도 누적 캐시는 정상 활용
    const auditOffline=await client2.auditKeywords(['여자패딩조끼'],product,'베스트',{clientId:'',clientSecret:''});
    assert.equal(auditOffline.map.get('여자패딩조끼').status,'verified');

    const stats=await client2.getStats();
    assert.equal(stats.cachedCount,2);
    assert.equal(stats.freshCount,2);

    // 401 인증 오류 안내 메시지
    const failClient=createShoppingClient({fetchImpl:async()=>({ok:false,status:401})});
    await assert.rejects(()=>failClient.verify(creds),/인증 실패/);
  }finally{
    await rm(tmp,{recursive:true,force:true});
  }
});
