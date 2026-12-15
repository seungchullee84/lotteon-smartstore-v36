import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {optimizeSmartstoreTitleSeo,optimizeSmartstoreTagsSeo,SMARTSTORE_TITLE_MIN,SMARTSTORE_TITLE_MAX} from '../smartstore-seo.mjs';

test('스마트스토어 상품명 SEO (A안): 소분류 클릭 승자 표기 + 1안 정석 / 2안 실전 확장 / 3안 상승·선점 (27~39자)',async()=>{
  const product={
    style:'416533',
    gender:'여성',
    rawName:'와이드 데님',
    name:'여성 와이드 데님 416533',
    material:'면 100%',
    officialDescription:'여유로운 와이드 실루엣의 데일리 코튼 데님 팬츠',
  };
  const mockSearchAdClient={
    queryRelated:async()=>[
      {keyword:'여자청바지',pc:1500,mobile:7430,total:8930,compIdx:'높음'},
      {keyword:'여성청바지',pc:1200,mobile:5950,total:7150,compIdx:'높음'},
      {keyword:'데님팬츠',pc:600,mobile:3590,total:4190,compIdx:'높음'},
      {keyword:'와이드데님',pc:120,mobile:630,total:750,compIdx:'중간'},
      {keyword:'스판청바지',pc:500,mobile:3000,total:3500,compIdx:'높음'}, // 면100% -> 차단 대상
    ],
  };
  const mockShoppingClient={
    auditKeywords:async()=>({
      map:new Map([
        ['여자청바지',{status:'verified',clickSum:350,relativeScore:1.0,momentum:1.0,isRising:false}],
        ['여성청바지',{status:'verified',clickSum:400,relativeScore:1.144,momentum:1.05,isRising:false}], // 클릭 승자!
        ['데님팬츠',{status:'verified',clickSum:120,relativeScore:0.34,momentum:1.1,isRising:false}],
        ['와이드데님',{status:'verified',clickSum:95,relativeScore:0.27,momentum:1.55,isRising:true}], // 급상승!
      ]),
      categoryCode:'50000809',
      categoryLabel:'여성의류 > 청바지',
      usedLiveApi:true,
      usedCacheCount:0,
      verifiedCount:4,
      excludedCount:0,
      cachedTotal:10,
    }),
  };

  const result=await optimizeSmartstoreTitleSeo(product,{
    naverCredentials:{clientId:'id',clientSecret:'sec'},
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:mockSearchAdClient,
    shoppingClient:mockShoppingClient,
  });

  assert.equal(result.categoryInfo.code,'50000809');
  assert.ok(result.proposals.length>=2,JSON.stringify(result.proposals));
  // 1안: 소분류 클릭 승자인 '여성' + '청바지' 사용 + 27~39자 준수 + 허위 '스판' 0개
  assert.ok(result.proposals[0].title.startsWith('지오다노 여성 '),result.proposals[0].title);
  assert.ok(result.proposals[0].length>=SMARTSTORE_TITLE_MIN&&result.proposals[0].length<=SMARTSTORE_TITLE_MAX,result.proposals[0].title);
  assert.ok(!/스판/.test(result.proposals[0].title),result.proposals[0].title);
  // 2안(실전 확장): 소분류 일치 세부어(데님팬츠) 조합 포함
  assert.equal(result.proposals[1].id,'expanded');
  assert.ok(result.proposals[1].length>=SMARTSTORE_TITLE_MIN&&result.proposals[1].length<=SMARTSTORE_TITLE_MAX,result.proposals[1].title);
});

test('스마트스토어 황금 태그 10개: 네이버 공식 사전 ID 보존 · 소분류 불일치 차단 · 상품명 비중복 우선',async()=>{
  const product={
    style:'026982',
    gender:'남성',
    rawName:'[변우석] 기모 테리 패치 후드티',
    name:'남성 기모 테리 패치 후드티 026982',
    material:'면 60%, 폴리에스터 40%',
    officialDescription:'베이직한 후드 디자인과 캥거루 포켓, 기모 테리 소재로 겨울철 데일리 착용',
  };
  const mockTagIndex={
    tags:[
      {id:'1001',name:'남자후드티',decision:'include',conflict:false,kind:'후드티'},
      {id:'1002',name:'기모후드티',decision:'include',conflict:false,kind:'후드티'},
      {id:'1003',name:'기모후드',decision:'include',conflict:false,kind:'후드티'},
      {id:'1004',name:'후드티셔츠',decision:'include',conflict:false,kind:'후드티'},
      {id:'1005',name:'두꺼운후드티',decision:'include',conflict:false,kind:'후드티'},
      {id:'1006',name:'오버핏후드티',decision:'include',conflict:false,kind:'후드티'}, // 팩트 불일치 차단
      {id:'1007',name:'여름후드티',decision:'include',conflict:false,kind:'후드티'},   // 겨울 기모 -> 차단
      {id:'1008',name:'후드집업',decision:'include',conflict:false,kind:'후드티'},     // 지퍼 없음 -> 차단
      {id:'1009',name:'겨울후드티',decision:'include',conflict:false,kind:'후드티'},
      {id:'1010',name:'남성후드',decision:'include',conflict:false,kind:'후드티'},
      {id:'1011',name:'남자후디',decision:'include',conflict:false,kind:'후드티'},
      {id:'1012',name:'기모후디',decision:'include',conflict:false,kind:'후드티'},
      {id:'1013',name:'데일리후드티',decision:'include',conflict:false,kind:'후드티'},
      {id:'1014',name:'캐주얼후드티',decision:'include',conflict:false,kind:'후드티'},
    ],
  };
  const mockShoppingClient={
    auditKeywords:async(names)=>({
      map:new Map(names.map((n,i)=>[n,{
        status:n==='남자후디'?'excluded':'verified',
        clickSum:200-i*10,
        relativeScore:0.8,
        momentum:i%3===1?1.5:1.0,
        isRising:i%3===1,
      }])),
      categoryCode:'50000830',
      categoryLabel:'남성의류 > 티셔츠',
      usedLiveApi:true,
      usedCacheCount:0,
      verifiedCount:names.length-1,
      excludedCount:1,
      cachedTotal:20,
    }),
  };

  const result=await optimizeSmartstoreTagsSeo(product,{
    title:'지오다노 남자 기모 테리 패치 후드티 겨울 026982',
    naverCredentials:{clientId:'id',clientSecret:'sec'},
    shoppingClient:mockShoppingClient,
    tagIndex:mockTagIndex,
  });

  assert.equal(result.categoryInfo.code,'50000830');
  assert.ok(result.tags.length>=8&&result.tags.length<=10,JSON.stringify(result.tags));
  // 모든 태그가 네이버 공식 사전 숫자 ID 보유
  assert.ok(result.tags.every(t=>/^\d+$/.test(t.id)));
  // 허위 속성·소분류 excluded 태그 0개
  const names=result.tags.map(t=>t.name);
  assert.ok(!names.includes('오버핏후드티'),names.join(','));
  assert.ok(!names.includes('여름후드티'),names.join(','));
  assert.ok(!names.includes('후드집업'),names.join(','));
  assert.ok(!names.includes('남자후디'),names.join(','));
});

test('스마트스토어 상품명 SEO: 상세에 글자 없어도 충전재 경량 베스트에 실측 인기어 패딩을 앞단(모바일 25자 이내) 배치',async()=>{
  const product={
    style:'375912',
    gender:'여성',
    rawName:'CLOUD LIGHT 경량 베스트',
    name:'여성 경량 베스트 375912',
    material:'겉감: 나일론 100% / 안감: 나일론 100% / 충전재: 폴리에스터 100%',
    officialDescription:'클래식한 일자 퀼팅의 크루넥 경량 베스트입니다.',
  };
  const mockSearchAdClient={
    queryRelated:async()=>[
      {keyword:'여성패딩조끼',pc:4780,mobile:16700,total:21480,compIdx:'높음',plAvgDepth:10,aveMobileCtr:2.35,avePcCtr:0.57,aveTotalClicks:388.3},
      {keyword:'여성경량패딩조끼',pc:830,mobile:5370,total:6200,compIdx:'높음',plAvgDepth:10,aveMobileCtr:1.8,avePcCtr:1.42,aveTotalClicks:102.1},
    ],
  };
  const mockShoppingClient={
    auditKeywords:async()=>({
      map:new Map([
        ['여성패딩조끼',{status:'verified',clickSum:367.8,relativeScore:1.0,momentum:1.21,isRising:true}],
        ['여성경량패딩조끼',{status:'verified',clickSum:399.9,relativeScore:0.8,momentum:1.21,isRising:true}],
      ]),
      categoryCode:'50000816',
      categoryLabel:'여성의류 > 베스트',
      usedLiveApi:true,
      usedCacheCount:0,
      verifiedCount:2,
      excludedCount:0,
      cachedTotal:12,
    }),
  };
  const result=await optimizeSmartstoreTitleSeo(product,{
    naverCredentials:{clientId:'id',clientSecret:'sec'},
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:mockSearchAdClient,
    shoppingClient:mockShoppingClient,
  });
  assert.ok(result.proposals.length>=1);
  const t1=result.proposals[0].title;
  assert.ok(t1.includes('패딩'),t1);
  // 앞단 핵심 자리(20자 이내 · 품목 앞)에 배치 확인
  assert.ok(t1.indexOf('패딩')<20,t1);
  const kindPos=Math.min(...['조끼','베스트'].map(k=>t1.indexOf(k)).filter(i=>i>=0));
  assert.ok(t1.indexOf('패딩')<kindPos,t1);
  assert.ok(result.proposals[0].length>=SMARTSTORE_TITLE_MIN&&result.proposals[0].length<=SMARTSTORE_TITLE_MAX,t1);
  // 2안(실전확장)에 extraComboWord('패딩조끼')가 포함될 때 '패딩'이 2회 반복되지 않음
  const t2=result.proposals.find(p=>p.id==='expanded')?.title||'';
  if(t2)assert.ok((t2.match(/패딩/g)||[]).length<=1,t2);

  // 원본명이 길어(33자 이상) fillers가 건너뛰어질 수 있는 상품에서도 실측 핵심 인기어('출근룩')가 앞단에 반영
  const longSlacks={
    style:'416888',
    gender:'여성',
    rawName:'하이웨이스트 투턱 세미와이드 롱 테일러드 슬랙스',
    name:'여성 하이웨이스트 투턱 세미와이드 롱 테일러드 슬랙스 416888',
    material:'폴리에스터 95%, 폴리우레탄 5%',
    officialDescription:'깔끔한 실루엣의 팬츠입니다.',
  };
  const resLong=await optimizeSmartstoreTitleSeo(longSlacks,{
    naverCredentials:{clientId:'id',clientSecret:'sec'},
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{
      queryRelated:async()=>[
        {keyword:'여자출근룩슬랙스',pc:900,mobile:6400,total:7300,compIdx:'중간',plAvgDepth:5,aveMobileCtr:2.1,avePcCtr:1.2,aveTotalClicks:95},
        {keyword:'여성슬랙스',pc:2000,mobile:12000,total:14000,compIdx:'높음',plAvgDepth:9,aveMobileCtr:1.6,avePcCtr:0.9,aveTotalClicks:140},
      ],
    },
    shoppingClient:{
      auditKeywords:async()=>({
        map:new Map([
          ['여자출근룩슬랙스',{status:'verified',clickSum:210,relativeScore:0.85,momentum:1.3,isRising:true}],
          ['여성슬랙스',{status:'verified',clickSum:350,relativeScore:1.0,momentum:1.0,isRising:false}],
        ]),
        categoryCode:'50000810',
        categoryLabel:'여성의류 > 바지',
        usedLiveApi:true,
        usedCacheCount:0,
        verifiedCount:2,
        excludedCount:0,
        cachedTotal:12,
      }),
    },
  });
  const longTitle=resLong.proposals[0].title;
  assert.ok(longTitle.includes('출근룩'),longTitle);
  assert.ok(longTitle.indexOf('출근룩')<longTitle.indexOf('슬랙스'),longTitle);
  assert.ok(resLong.proposals[0].length>=SMARTSTORE_TITLE_MIN&&resLong.proposals[0].length<=SMARTSTORE_TITLE_MAX,longTitle);
});

test('375908 회귀: 역순 중복(패딩점퍼 점퍼패딩) · 미싱바늘 얇은 오탐 · 겨울 앞단 침투 차단 및 대세 품목어(패딩) 선정',async()=>{
  const product={
    style:'375908',
    gender:'여성',
    rawName:'[문가영] CLOUD LIGHT 경량 패딩 자켓',
    name:'여성 경량 패딩 자켓 375908',
    material:'겉감: 나일론 100% / 안감: 나일론 100% / 충전재: 폴리에스터 100%',
    officialDescription:'어니언 퀼팅의 크루넥 경량 자켓입니다. 얇은 7호 미싱 바늘을 2시간마다 교체하며 생산했습니다. (얇은 원단일 경우 11호 바늘 사용) 늦가을부터 겨울까지 보온성이 뛰어납니다.',
  };
  const result=await optimizeSmartstoreTitleSeo(product,{
    naverCredentials:{clientId:'id',clientSecret:'sec'},
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'여성패딩점퍼',pc:800,mobile:3460,total:4260,compIdx:'높음',plAvgDepth:10,aveMobileCtr:3.06,avePcCtr:1.2,aveTotalClicks:80},
      {keyword:'여성패딩',pc:12000,mobile:72000,total:84000,compIdx:'높음',plAvgDepth:10,aveMobileCtr:1.94,avePcCtr:1.1,aveTotalClicks:900},
      {keyword:'경량패딩',pc:40000,mobile:210700,total:250700,compIdx:'중간',plAvgDepth:8,aveMobileCtr:2.22,avePcCtr:1.4,aveTotalClicks:2200},
      {keyword:'점퍼패딩',pc:300,mobile:1200,total:1500,compIdx:'낮음',plAvgDepth:4,aveMobileCtr:1.8,avePcCtr:1.0,aveTotalClicks:25},
      {keyword:'겨울아우터',pc:900,mobile:3560,total:4460,compIdx:'높음',plAvgDepth:10,aveMobileCtr:1.24,avePcCtr:0.7,aveTotalClicks:50},
    ]},
    shoppingClient:{auditKeywords:async()=>({
      map:new Map([
        ['여성패딩점퍼',{status:'verified',clickSum:500,relativeScore:5.692,momentum:1.18,isRising:false}],
        ['여성패딩',{status:'verified',clickSum:480,relativeScore:4.891,momentum:1.51,isRising:true}],
        ['경량패딩',{status:'verified',clickSum:350,relativeScore:3.319,momentum:1.12,isRising:false}],
        ['점퍼패딩',{status:'verified',clickSum:80,relativeScore:0.5,momentum:1.6,isRising:true}],
        ['겨울아우터',{status:'verified',clickSum:60,relativeScore:0.354,momentum:0.66,isRising:false}],
      ]),
      categoryCode:'50000814',
      categoryLabel:'여성의류 > 점퍼',
      usedLiveApi:true,
      usedCacheCount:0,
      verifiedCount:5,
      excludedCount:0,
      cachedTotal:20,
    })},
  });
  const t1=result.proposals[0].title;
  assert.ok(t1.startsWith('지오다노 여성 경량 패딩 '),t1);
  assert.ok(!t1.includes('얇은'),t1);
  assert.ok(t1.indexOf('경량')<t1.indexOf('겨울'),t1);
  assert.ok(result.proposals.some(p=>p.id==='expanded'),JSON.stringify(result.proposals));
  for(const p of result.proposals){
    assert.ok(!p.title.includes('점퍼패딩'),p.title);
    assert.ok(!/두꺼운|얇은|도톰한|가벼운|따뜻한|편한|시원한/.test(p.title),p.title);
    assert.ok(p.length>=SMARTSTORE_TITLE_MIN&&p.length<=SMARTSTORE_TITLE_MAX,p.title);
  }

  // 여름 린넨 가디건에 검색광고 '얇은가디건'이 1위로 들어와도 상품명에는 '얇은'·'두꺼운' 절대 미사용
  const summerCardigan=await optimizeSmartstoreTitleSeo({
    style:'356701',
    gender:'여성',
    rawName:'린넨 브이넥 여름 가디건',
    name:'여성 린넨 브이넥 여름 가디건 356701',
    material:'린넨 100%',
    officialDescription:'시원하고 얇은 통기성 좋은 여름 린넨 가디건입니다.',
  },{
    naverCredentials:{clientId:'id',clientSecret:'sec'},
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'얇은가디건',pc:3000,mobile:20000,total:23000,compIdx:'높음',plAvgDepth:8,aveMobileCtr:2.2,avePcCtr:1.1,aveTotalClicks:220},
      {keyword:'여름가디건',pc:2000,mobile:15000,total:17000,compIdx:'높음',plAvgDepth:8,aveMobileCtr:2.0,avePcCtr:1.0,aveTotalClicks:180},
    ]},
    shoppingClient:{auditKeywords:async()=>({
      map:new Map([
        ['얇은가디건',{status:'verified',clickSum:320,relativeScore:1.0,momentum:1.2,isRising:true}],
        ['여름가디건',{status:'verified',clickSum:300,relativeScore:0.9,momentum:1.1,isRising:false}],
      ]),
      categoryCode:'50000806',
      categoryLabel:'여성의류 > 카디건',
      usedLiveApi:true,
      usedCacheCount:0,
      verifiedCount:2,
      excludedCount:0,
      cachedTotal:10,
    })},
  });
  assert.ok(summerCardigan.proposals.length>=1);
  for(const p of summerCardigan.proposals){
    assert.ok(!/두꺼운|얇은|도톰한/.test(p.title),p.title);
  }
});

test('A안: 원본 크루넥 상품명 자동 라운드 치환 (베스트 대표품목 예외 유지 + 크루넥·라운드 중복 차단)',async()=>{
  const knitRes=await optimizeSmartstoreTitleSeo({
    style:'056120',
    gender:'남성',
    rawName:'울 크루넥 니트',
    name:'남성 울 크루넥 니트 056120',
    material:'울 80%, 나일론 20%',
    officialDescription:'베이직한 크루넥 디자인의 가을 겨울 울 니트입니다.',
  },{
    searchAdCredentials:{customerId:'',apiLicense:'',secretKey:''},
    shoppingClient:{auditKeywords:async()=>({map:new Map(),categoryCode:'50000831',categoryLabel:'남성의류 > 니트/스웨터',usedLiveApi:false,usedCacheCount:0,verifiedCount:0,excludedCount:0,cachedTotal:0})},
  });
  for(const p of knitRes.proposals){
    assert.ok(p.title.includes('라운드'),p.title);
    assert.ok(!p.title.includes('크루넥'),p.title);
  }

  const vestRes=await optimizeSmartstoreTitleSeo({
    style:'375912',
    gender:'여성',
    rawName:'경량 크루넥 베스트',
    name:'여성 경량 크루넥 베스트 375912',
    material:'겉감: 나일론 100% / 충전재: 폴리에스터 100%',
    officialDescription:'클래식한 일자 퀼팅의 크루넥 경량 베스트입니다.',
  },{
    searchAdCredentials:{customerId:'',apiLicense:'',secretKey:''},
    shoppingClient:{auditKeywords:async()=>({map:new Map(),categoryCode:'50000816',categoryLabel:'여성의류 > 조끼',usedLiveApi:false,usedCacheCount:0,verifiedCount:0,excludedCount:0,cachedTotal:0})},
  });
  for(const p of vestRes.proposals){
    // 베스트 대표품목은 크루넥 유지, 동시에 라운드 중복 삽입 차단
    assert.ok(!(p.title.includes('크루넥')&&p.title.includes('라운드')),p.title);
  }
});

test('전 카테고리 실측 치환·무효 내부어 차단·고검색 보석어 보존 통합 회귀 (스마트스토어 + 롯데ON 공용)',async()=>{
  const {optimizeLotteSeo}=await import('../lotte-seo.mjs');
  const emptyShop={auditKeywords:async()=>({map:new Map(),categoryCode:'50000831',categoryLabel:'의류',usedLiveApi:false,usedCacheCount:0,verifiedCount:0,excludedCount:0,cachedTotal:0})};
  const noAd={customerId:'',apiLicense:'',secretKey:''};

  // 1) 목넥: 아우터(패딩) -> 하이넥, 상의(니트) -> 모크넥
  const padLotte=await optimizeLotteSeo({style:'076910',gender:'남성',rawName:'CLOUD LIGHT G-MOTION 목넥 심리스 경량 패딩',material:'겉감 나일론 100%, 충전재 폴리에스터 100%'},{searchAdCredentials:noAd});
  const padNaver=await optimizeSmartstoreTitleSeo({style:'076910',gender:'남성',rawName:'CLOUD LIGHT G-MOTION 목넥 심리스 경량 패딩',material:'겉감 나일론 100%, 충전재 폴리에스터 100%'},{searchAdCredentials:noAd,shoppingClient:emptyShop});
  assert.ok(padLotte.title.includes('하이넥')&&!padLotte.title.includes('목넥'),padLotte.title);
  assert.ok(padNaver.proposals[0].title.includes('하이넥')&&!padNaver.proposals[0].title.includes('목넥'),padNaver.proposals[0].title);

  const mockLotte=await optimizeLotteSeo({style:'056210',gender:'남성',rawName:'메리노울 목넥 스웨터',material:'울 100%'},{searchAdCredentials:noAd});
  const mockNaver=await optimizeSmartstoreTitleSeo({style:'056210',gender:'남성',rawName:'메리노울 목넥 스웨터',material:'울 100%'},{searchAdCredentials:noAd,shoppingClient:emptyShop});
  assert.ok(mockLotte.title.includes('모크넥')&&mockLotte.title.includes('메리노울'),mockLotte.title);
  assert.ok(mockNaver.proposals[0].title.includes('모크넥')&&mockNaver.proposals[0].title.includes('메리노울'),mockNaver.proposals[0].title);

  // 2) 하프집 -> 반집업, 코튼(전 품목 공통) -> 면/면100% + 코튼·데일리·간절기·커플·캐주얼·오피스룩 및 계절 2개 동시 금지
  const halfNaver=await optimizeSmartstoreTitleSeo({style:'056330',gender:'남성',rawName:'코튼 하프집 니트',material:'면 100%'},{searchAdCredentials:noAd,shoppingClient:emptyShop});
  assert.ok(halfNaver.proposals[0].title.includes('반집업')&&!halfNaver.proposals[0].title.includes('하프집'),halfNaver.proposals[0].title);
  assert.ok(!(halfNaver.proposals[0].title.includes(' 면 ')&&halfNaver.proposals[0].title.includes('면100%')),halfNaver.proposals[0].title);
  assert.ok(!/코튼|데일리|간절기|커플|캐주얼|오피스룩/.test(halfNaver.proposals[0].title),halfNaver.proposals[0].title);
  const halfSeasons=halfNaver.proposals[0].title.split(/\s+/).filter(w=>/초겨울|한겨울|봄가을|겨울|가을|여름|봄/.test(w));
  assert.ok(halfSeasons.length<=1,halfNaver.proposals[0].title);

  const teeNaver=await optimizeSmartstoreTitleSeo({style:'026111',gender:'남성',rawName:'퍼펙트 에센셜 솔리드 코튼 반팔 티셔츠',material:'면 100%'},{searchAdCredentials:noAd,shoppingClient:emptyShop});
  assert.ok(teeNaver.proposals[0].title.includes('무지')&&teeNaver.proposals[0].title.includes('면')&&!teeNaver.proposals[0].title.includes('코튼'),teeNaver.proposals[0].title);
  assert.ok(!/퍼펙트|에센셜|솔리드|코튼|데일리|간절기|커플|캐주얼|오피스룩/.test(teeNaver.proposals[0].title),teeNaver.proposals[0].title);

  // 3) 신세틱 제거 + 레더 유지(가죽 중복 차단), 푸퍼 보존, 발마칸·스웨이드·아가일·배럴·스웻(바지) 보존
  const leatherLotte=await optimizeLotteSeo({style:'376105',gender:'여성',rawName:'신세틱 레더 블루종 자켓',material:'합성가죽 100%'},{searchAdCredentials:noAd});
  assert.ok(leatherLotte.title.includes('레더')&&!leatherLotte.title.includes('신세틱')&&!leatherLotte.title.includes('가죽'),leatherLotte.title);

  const pufferLotte=await optimizeLotteSeo({style:'076890',gender:'남성',rawName:'CLOUD PUFF 20D 푸퍼 다운 점퍼',material:'덕다운 80%'},{searchAdCredentials:noAd});
  const pufferNaver=await optimizeSmartstoreTitleSeo({style:'076890',gender:'남성',rawName:'CLOUD PUFF 20D 푸퍼 다운 점퍼',material:'덕다운 80%'},{searchAdCredentials:noAd,shoppingClient:emptyShop});
  assert.ok(pufferLotte.title.includes('푸퍼')&&!pufferLotte.title.includes('20D'),pufferLotte.title);
  assert.ok(pufferNaver.proposals[0].title.includes('푸퍼')&&!pufferNaver.proposals[0].title.includes('20D'),pufferNaver.proposals[0].title);

  const sweatPantsNaver=await optimizeSmartstoreTitleSeo({style:'316902',gender:'여성',rawName:'배럴 스웻 팬츠',material:'면 80%, 폴리에스터 20%'},{searchAdCredentials:noAd,shoppingClient:emptyShop});
  assert.ok(sweatPantsNaver.proposals[0].title.includes('배럴')&&sweatPantsNaver.proposals[0].title.includes('스웻'),sweatPantsNaver.proposals[0].title);

  // 4) 프렌치 테리: 비기모 맨투맨 -> 쭈리, 기모 후드티 -> 테리/러버/패치 삭제
  const jjuriNaver=await optimizeSmartstoreTitleSeo({style:'025108',gender:'남성',rawName:'프렌치 테리 크루넥 풀오버 맨투맨',material:'면 100%',officialDescription:'비기모 봄 가을 맨투맨'},{searchAdCredentials:noAd,shoppingClient:emptyShop});
  assert.ok(jjuriNaver.proposals[0].title.includes('쭈리')&&jjuriNaver.proposals[0].title.includes('라운드'),jjuriNaver.proposals[0].title);
  assert.ok(!/프렌치|테리|풀오버|크루넥/.test(jjuriNaver.proposals[0].title),jjuriNaver.proposals[0].title);
});

test('public/app.js 프론트엔드 구문 오류 없음',async()=>{
  const js=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.doesNotThrow(()=>new vm.Script(js));
});
