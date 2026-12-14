import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {createNewProductPrequeue,extractNewAdultEvents} from '../new-product-prequeue.mjs';

test('25분 감시 이벤트에서 성인 신상품만 추출하고 주니어·과거 이벤트는 제외한다',()=>{
  const enabledAt='2026-12-14T00:00:00.000Z';
  const website={
    batches:[
      {
        events:[
          {type:'new',style:'045501',name:'린넨 반팔 셔츠',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=1111',firstCheckedAt:'2026-12-14T01:00:00.000Z'},
          {type:'new',style:'991234',name:'주니어 반팔티',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=2222',firstCheckedAt:'2026-12-14T01:00:00.000Z'},
          {type:'changed',style:'026982',name:'기모 후드티',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=3333',firstCheckedAt:'2026-12-14T01:00:00.000Z'},
          {type:'new',style:'011111',name:'이전 상품',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=4444',firstCheckedAt:'2026-12-13T01:00:00.000Z'},
        ],
      },
    ],
  };
  const found=extractNewAdultEvents(website,enabledAt);
  assert.equal(found.length,1);
  assert.equal(found[0].style,'045501');
});

test('신상품 사전 준비 대기열: busy 시 양보 · 여유 시 자동 수집+SEO 완성 · loadReady 즉시 불러오기 · dismiss 정리',async()=>{
  const tmpRoot=await mkdtemp(path.join(os.tmpdir(),'prequeue-'));
  let busy=true;
  let now=Date.parse('2026-12-14T05:00:00.000Z');
  try{
    const pq=createNewProductPrequeue({
      dataRoot:tmpRoot,
      isBusy:()=>busy,
      sample:()=>({cpuPercent:15,freeBytes:8*1024**3,totalBytes:16*1024**3}),
      clock:()=>now,
      interval:60000,
      cooldownMs:0,
      collectProduct:async(style)=>({
        style,
        gender:'남성',
        rawName:'린넨 반팔 오픈카라 셔츠',
        name:`남성 린넨 반팔 오픈카라 셔츠 ${style}`,
        consumerPrice:49800,
        material:'린넨 55%, 면 45%',
      }),
      optimizeLotte:async(p)=>({
        title:`남성 셔츠 린넨 반팔 여름 오픈카라 ${p.style}`,
        keywords:'지오다노,남자셔츠,리넨셔츠,반팔남방',
        audit:{ok:true,score:100},
        titleInsights:{reordered:true,promoted:['린넨'],demoted:[],benchmarkKeywords:[],suggestedModifiers:[]},
        searchAdTop:[],
        notes:[],
        usedSearchAdApi:true,
        usedShoppingApi:true,
      }),
      optimizeSmartstore:async(p)=>({
        title:`지오다노 남자 린넨 반팔 셔츠 오픈카라 여름 ${p.style}`,
        proposals:[{id:'standard',title:`지오다노 남자 린넨 반팔 셔츠 오픈카라 여름 ${p.style}`,length:34}],
        candidates:[],
        source:'소분류 쇼핑인사이트',
      }),
    });
    await pq.ready;

    // 1) 25분 신상품 감시 이벤트 투입 → busy 상태라 대기(queued) 유지
    const obs=await pq.observe({
      batches:[{events:[{type:'new',style:'045501',name:'린넨 반팔 오픈카라 셔츠',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=abcd',firstCheckedAt:'2026-12-14T05:01:00.000Z'}]}],
    });
    assert.equal(obs.added,1);
    assert.equal(pq.state.queued,1);
    assert.equal(pq.state.readyCount,0);

    // 2) 작업 종료(busy=false) → tick 실행 → 자동 수집 + 롯데ON/스마트스토어 SEO 완료(ready)
    busy=false;
    await pq.tick();
    assert.equal(pq.state.readyCount,1);
    assert.equal(pq.state.items[0].status,'ready');
    assert.equal(pq.state.items[0].lotteScore,100);
    assert.ok(pq.state.items[0].lotteTitle.includes('린넨'));

    // 3) 원클릭 불러오기(loadReady) → 즉시 완성 데이터 반환
    const loaded=await pq.loadReady('045501');
    assert.equal(loaded.payload.product.style,'045501');
    assert.equal(loaded.payload.lotteSeo.audit.score,100);
    assert.equal(pq.state.items[0].status,'loaded');

    // 4) 제외(dismiss) → 목록에서 제거
    await pq.dismiss('045501');
    assert.equal(pq.state.items.length,0);

    pq.stop();
  }finally{
    await rm(tmpRoot,{recursive:true,force:true});
  }
});
