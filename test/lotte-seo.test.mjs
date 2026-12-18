import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {auditLotteSeo,optimizeLotteSeo,packDistinctKeywords,buildKeywordPortfolio,rankTitleTokensByMarketData,extractVerifiedMarketModifiers} from '../lotte-seo.mjs';
import {scoreKeywordOpportunity} from '../naver-searchad.mjs';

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
    name:'남성 바지 코듀로이 기모 와이드 겨울 416966',
    keywords:'지오다노,남자바지,골덴바지,통바지,데일리팬츠',
    product:{style:'416966'},
  });
  assert.equal(good.ok,true);
  assert.ok(good.score>=90);
  assert.ok(good.expandedKeywordCount>=4);
});

test('부분문자열 중복 제거 팩커: 여자경량조끼 선택 시 경량조끼·조끼 중복 원천 차단',()=>{
  const packed=packDistinctKeywords([
    '여자경량조끼',
    '경량조끼',
    '조끼',
    '패딩조끼',
    '이너조끼',
    '간절기조끼',
    '데일리룩',
  ],40);
  assert.ok(packed.startsWith('지오다노,'),packed);
  assert.ok(packed.length<=40,packed);
  const items=packed.split(',').slice(1);
  assert.ok(items.includes('여자경량조끼'),packed);
  assert.ok(!items.includes('경량조끼'),packed);
  assert.ok(!items.includes('조끼'),packed);
  // 모든 선택된 키워드 쌍 사이에 부분문자열 중복 0개
  for(let i=0;i<items.length;i++){
    for(let j=i+1;j<items.length;j++){
      assert.equal(items[i].includes(items[j])||items[j].includes(items[i]),false,`${items[i]} <-> ${items[j]}`);
    }
  }
  const packed2=packDistinctKeywords(['여자경량패딩','여자패딩','패딩점퍼','겨울점퍼','아우터'],40);
  assert.ok(packed2.includes('여자경량패딩'),packed2);
  assert.ok(!packed2.split(',').includes('여자패딩'),packed2);
});

test('롯데ON SEO 최적화: 상품명 앞 [성별+품목] 조합 키워드 · 1-B(지오다노 유지) · 2-B(영문 시즌 제외)',async()=>{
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
  assert.equal(result.policy.comboTitleHead,true);
  assert.ok(result.title.startsWith('남성 바지 '),result.title);
  assert.ok(!/26FW|NEW|지오다노/i.test(result.title),result.title);
  assert.ok(result.title.includes('416966'),result.title);
  assert.ok(result.title.length<=35,result.title);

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
  assert.ok(result.title.startsWith('남성 후드티 '),result.title);
  assert.ok(!/특가|변우석/.test(result.title),result.title);
  assert.ok(result.title.includes('면100%'),result.title);
  assert.ok(result.keywords.startsWith('지오다노,'),result.keywords);
  assert.ok(result.keywords.length<=40,result.keywords);
  assert.equal(result.audit.ok,true);
});

test('076910 회귀: 남성패딩 조합 키워드 · 하이픈(-) 0개 · 폴리에스터에 다운점퍼 절대 미혼입',async()=>{
  const product={
    style:'076910',
    gender:'남성',
    rawName:'CLOUD LIGHT G-MOTION 목넥 심리스 경량 패딩',
    name:'남성 목넥 심리스 경량 패딩 076910',
    material:'겉감표면: 폴리에스터 100% / 겉감이면: 폴리에스터 100% / 충전재: 폴리에스터 100%',
    sourceCategory:['MEN','OUTER'],
  };
  const result=await optimizeLotteSeo(product);
  assert.ok(result.title.startsWith('남성 패딩 '),result.title);
  assert.ok(!/[-–—]/.test(result.title),result.title);
  assert.ok(!/다운|오리털|거위털/.test(result.title),result.title);
  assert.ok(!/다운|오리털|거위털/.test(result.keywords),result.keywords);
  assert.equal(result.audit.ok,true);

  const hyphenAudit=auditLotteSeo({name:'남성 - 목넥 경량 패딩 076910',keywords:result.keywords,product});
  assert.equal(hyphenAudit.ok,false);
  assert.ok(hyphenAudit.issues.some(m=>m.includes('하이픈')));
});

test('375912 회귀: 공식몰 메뉴 경량자켓·코디/부정 문구(코트/다운백 없는) 배제 · 여성베스트 조합 완성',async()=>{
  const product={
    style:'375912',
    gender:'여성',
    rawName:'CLOUD LIGHT 경량 베스트',
    name:'여성 경량 베스트 375912',
    material:'겉감: 나일론 100% / 안감: 나일론 100% / 충전재: 폴리에스터 100%',
    officialDescription:'부드러운 퀼팅 라운드 넥 디자인으로 겨울 코트나 점퍼 안에 이너로 활용하기 좋으며, 다운백이 없는 가벼운 착용감',
    sourceCategory:['WOMEN','OUTER','경량자켓'],
    category:{commonSmall:'조끼/베스트',channelSmall:'조끼/베스트'},
  };
  const result=await optimizeLotteSeo(product);
  assert.ok(result.title.startsWith('여성 베스트 '),result.title);
  assert.ok(result.title.includes('경량')&&result.title.includes('퀼팅')&&result.title.includes('375912'),result.title);
  assert.ok(!/자켓|재킷|점퍼|코트|다운/.test(result.title),result.title);
  assert.ok(!/자켓|재킷|점퍼|코트|다운|니트|스웨터/.test(result.keywords),result.keywords);
  assert.ok(/조끼|베스트/.test(result.keywords),result.keywords);
  assert.equal(result.audit.ok,true);
});

test('네이버 검색광고 API 연동: 실제 월간 검색량 우선 정렬 및 타 브랜드·타 품목 자동 차단',async()=>{
  const product={
    style:'375912',
    gender:'여성',
    rawName:'CLOUD LIGHT 경량 베스트',
    name:'여성 경량 베스트 375912',
    material:'겉감: 나일론 100% / 충전재: 폴리에스터 100%',
    category:{commonSmall:'조끼/베스트',channelSmall:'조끼/베스트'},
  };
  const mockSearchAdClient={
    queryRelated:async()=>[
      {keyword:'유니클로조끼',pc:5000,mobile:20000,total:25000,compIdx:'높음'}, // 타 브랜드 차단
      {keyword:'헨리코튼',pc:10000,mobile:50000,total:60000,compIdx:'높음'}, // 미등록 타 브랜드 차단
      {keyword:'롱패딩',pc:20000,mobile:100000,total:120000,compIdx:'높음'}, // 품목·기장 충돌 차단
      {keyword:'목도리',pc:15000,mobile:60000,total:75000,compIdx:'높음'}, // 비품목 차단
      {keyword:'아기조끼',pc:5000,mobile:20000,total:25000,compIdx:'높음'}, // 유아동 차단
      {keyword:'남자경량조끼',pc:3000,mobile:12000,total:15000,compIdx:'높음'}, // 성별 충돌 차단
      {keyword:'구스다운조끼',pc:2000,mobile:10000,total:12000,compIdx:'높음'}, // 허위 소재 차단
      {keyword:'여성자켓',pc:2000,mobile:9000,total:11000,compIdx:'높음'}, // 품목 충돌 차단
      {keyword:'여자패딩조끼',pc:2100,mobile:14500,total:16600,compIdx:'높음'}, // 통과 1순위
      {keyword:'경량패딩조끼',pc:1800,mobile:9200,total:11000,compIdx:'높음'}, // 통과 (부분중복 여부에 따라 배치)
      {keyword:'간절기조끼',pc:900,mobile:6100,total:7000,compIdx:'중간'}, // 통과
      {keyword:'이너조끼',pc:700,mobile:4800,total:5500,compIdx:'중간'}, // 통과
    ],
  };
  const result=await optimizeLotteSeo(product,{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:mockSearchAdClient,
  });
  assert.equal(result.usedSearchAdApi,true);
  assert.ok(result.keywords.startsWith('지오다노,여자패딩조끼,'),result.keywords);
  assert.ok(!/유니클로|남자|구스다운|자켓/.test(result.keywords),result.keywords);
  assert.ok(result.keywords.length<=40,result.keywords);
  assert.equal(result.audit.ok,true);
});

test('검색광고 + 쇼핑 인사이트 결합: 월간검색량 높아도 쇼핑 클릭 0인 키워드는 자동 탈락 · 검증 키워드 우선 배치',async()=>{
  const product={
    style:'375912',
    gender:'여성',
    rawName:'CLOUD LIGHT 경량 베스트',
    name:'여성 경량 베스트 375912',
    material:'겉감: 나일론 100% / 충전재: 폴리에스터 100%',
    category:{commonSmall:'조끼/베스트',channelSmall:'조끼/베스트'},
  };
  const mockSearchAdClient={
    queryRelated:async()=>[
      {keyword:'방한조끼',pc:5000,mobile:35000,total:40000,compIdx:'높음'}, // 검색량 1위지만 여성의류 쇼핑 클릭 거의 없음(excluded)
      {keyword:'여자패딩조끼',pc:2100,mobile:14500,total:16600,compIdx:'높음'}, // 여성의류 쇼핑 클릭 높음(verified)
      {keyword:'간절기조끼',pc:900,mobile:6100,total:7000,compIdx:'중간'}, // 여성의류 쇼핑 클릭 양호(verified)
      {keyword:'이너조끼',pc:700,mobile:4800,total:5500,compIdx:'중간'}, // 소량(mixed)
    ],
  };
  const mockShoppingClient={
    auditKeywords:async()=>({
      map:new Map([
        ['방한조끼',{status:'excluded',clickSum:0.1,relativeScore:0.001,category:'50000167',categoryLabel:'여성의류'}],
        ['여자패딩조끼',{status:'verified',clickSum:373.3,relativeScore:1.0,category:'50000167',categoryLabel:'여성의류'}],
        ['간절기조끼',{status:'verified',clickSum:190.2,relativeScore:0.51,category:'50000167',categoryLabel:'여성의류'}],
        ['이너조끼',{status:'mixed',clickSum:32.0,relativeScore:0.086,category:'50000167',categoryLabel:'여성의류'}],
      ]),
      categoryCode:'50000167',
      categoryLabel:'여성의류',
      usedLiveApi:true,
      usedCacheCount:0,
      verifiedCount:2,
      excludedCount:1,
      cachedTotal:42,
    }),
  };
  const result=await optimizeLotteSeo(product,{
    naverCredentials:{clientId:'ncp-id',clientSecret:'ncp-secret'},
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:mockSearchAdClient,
    shoppingClient:mockShoppingClient,
  });
  assert.equal(result.usedSearchAdApi,true);
  assert.equal(result.usedShoppingApi,true);
  assert.equal(result.shoppingVerifiedCount,2);
  assert.equal(result.shoppingExcludedCount,1);
  assert.equal(result.shoppingCachedTotal,42);
  assert.ok(!result.keywords.includes('방한조끼'),result.keywords);
  assert.ok(result.keywords.startsWith('지오다노,여자패딩조끼,'),result.keywords);
  assert.equal(result.audit.ok,true);
});

test('3단 균형 포트폴리오: 메인 검증 + 최근 2주 상승(뜨는) + 저경쟁 선점 롱테일을 균형 배치',()=>{
  const candidates=['여자패딩조끼','여성경량조끼','여자겨울조끼','여자퀼팅조끼','간절기조끼','등산조끼'];
  const searchAdMap=new Map([
    ['여자패딩조끼',{keyword:'여자패딩조끼',total:30000,compIdx:'높음'}],
    ['여성경량조끼',{keyword:'여성경량조끼',total:24000,compIdx:'높음'}],
    ['여자겨울조끼',{keyword:'여자겨울조끼',total:15000,compIdx:'높음'}],
    ['여자퀼팅조끼',{keyword:'여자퀼팅조끼',total:3200,compIdx:'중간'}], // 최근 급상승 + 중소형
    ['간절기조끼',{keyword:'간절기조끼',total:1400,compIdx:'낮음'}], // 저경쟁 선점 알짜
    ['등산조끼',{keyword:'등산조끼',total:18000,compIdx:'높음'}], // excluded
  ]);
  const shopAuditMap=new Map([
    ['여자패딩조끼',{status:'verified',clickSum:350,relativeScore:1.0,momentum:1.02,isRising:false}],
    ['여성경량조끼',{status:'verified',clickSum:290,relativeScore:0.83,momentum:0.95,isRising:false}],
    ['여자겨울조끼',{status:'verified',clickSum:220,relativeScore:0.63,momentum:1.05,isRising:false}],
    ['여자퀼팅조끼',{status:'verified',clickSum:140,relativeScore:0.40,momentum:1.65,isRising:true}],
    ['간절기조끼',{status:'verified',clickSum:95,relativeScore:0.27,momentum:1.08,isRising:false}],
    ['등산조끼',{status:'excluded',clickSum:0.1,relativeScore:0.0003,momentum:1.0,isRising:false}],
  ]);

  const p=buildKeywordPortfolio({candidates,searchAdMap,shopAuditMap});
  assert.ok(!p.ordered.includes('등산조끼'));
  // 1위: 메인 검증, 2위: 뜨는 상승, 3위: 저경쟁 선점
  assert.equal(p.ordered[0],'여자패딩조끼');
  assert.equal(p.ordered[1],'여자퀼팅조끼');
  assert.equal(p.ordered[2],'간절기조끼');
  assert.equal(p.roleByKeyword.get('여자패딩조끼'),'main');
  assert.equal(p.roleByKeyword.get('여자퀼팅조끼'),'rising');
  assert.equal(p.roleByKeyword.get('간절기조끼'),'niche');
});

test('026980 회귀: 상세페이지(레귤러핏 크루넥 기모 맨투맨) 팩트 프로필로 오버핏·반집업·니트·가을·단독 티셔츠 100% 차단',async()=>{
  const product={
    style:'026980',
    gender:'남성',
    rawName:'[변우석] 기모 테리 맨투맨',
    name:'남성 기모 테리 맨투맨 026980',
    material:'면 60%, 폴리에스터 40%',
    officialDescription:'베이직한 크루넥 디자인과 여유로운 레귤러 핏으로 편안한 착용감 제공 260GSM 기모 테리 소재에 안쪽 기모 가공을 더해 부드럽고 포근한 착용감 제공',
    category:{commonSmall:'00681 : 남성스웨트셔츠/후드/집업',channelSmall:'긴팔티셔츠/맨투맨'},
  };
  const mockSearchAdClient={
    queryRelated:async()=>[
      {keyword:'남자맨투맨',pc:3000,mobile:25000,total:28000,compIdx:'높음'},
      {keyword:'오버핏맨투맨',pc:2000,mobile:22000,total:24000,compIdx:'높음'}, // 레귤러핏 -> 차단
      {keyword:'반집업맨투맨',pc:1800,mobile:19000,total:20800,compIdx:'높음'}, // 크루넥 -> 차단
      {keyword:'니트맨투맨',pc:1500,mobile:15000,total:16500,compIdx:'높음'},   // 테리 -> 차단
      {keyword:'가을맨투맨',pc:1200,mobile:12000,total:13200,compIdx:'중간'},   // 기모 겨울 -> 차단
      {keyword:'티셔츠',pc:5000,mobile:40000,total:45000,compIdx:'높음'},       // 단독 포괄어 -> 차단
      {keyword:'남자기모맨투맨',pc:1600,mobile:14000,total:15600,compIdx:'중간'}, // 통과
      {keyword:'겨울맨투맨',pc:900,mobile:8200,total:9100,compIdx:'중간'},        // 통과
      {keyword:'크루넥맨투맨',pc:400,mobile:2100,total:2500,compIdx:'낮음'},      // 통과 (저경쟁 선점)
    ],
  };
  const result=await optimizeLotteSeo(product,{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:mockSearchAdClient,
  });
  assert.ok(!/오버핏|반집업|니트|가을/.test(result.keywords),result.keywords);
  assert.ok(!result.keywords.split(',').includes('티셔츠'),result.keywords);
  assert.ok(/남자맨투맨|기모맨투맨|크루넥맨투맨|겨울맨투맨/.test(result.keywords),result.keywords);
  assert.equal(result.audit.ok,true);
});

test('5대 구조 수정 회귀: 티셔츠 오판 방지 · 레깅스 앵커 · 타품목 복합어/허위 소재 차단 · 성별 보완',async()=>{
  // 1) 243801: 티셔츠가 셔츠로 오판되지 않아야 함
  const r243801=await optimizeLotteSeo({
    style:'243801',gender:'남성',rawName:'3팩 반팔 티셔츠 패키지 (공용)',name:'남성 3팩 반팔 티셔츠 243801',material:'면 100%',
  });
  assert.ok(r243801.title.startsWith('남성 티셔츠 '),r243801.title);
  assert.ok(!/남방|남자셔츠/.test(r243801.keywords),r243801.keywords);

  // 2) 216710: 레깅스 앵커로 패딩·맨투맨 완전 차단
  const r216710=await optimizeLotteSeo({
    style:'216710',gender:'남성',rawName:'NEW 지워머 레깅스(에센셜)',name:'남성 지워머 레깅스 216710',material:'폴리에스터50,면44,폴리우레탄6',
  },{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'패딩조끼',pc:5000,mobile:20000,total:25000,compIdx:'높음'},
      {keyword:'남성맨투맨',pc:4000,mobile:18000,total:22000,compIdx:'높음'},
      {keyword:'남자레깅스',pc:1200,mobile:8000,total:9200,compIdx:'중간'},
      {keyword:'남자발열내의',pc:800,mobile:6000,total:6800,compIdx:'낮음'},
    ]},
  });
  assert.ok(!/패딩|맨투맨|티셔츠/.test(r216710.keywords),r216710.keywords);
  assert.ok(/레깅스|내의/.test(r216710.keywords),r216710.keywords);

  // 3) 376915: 플리스 보아 베스트에 패딩·니트 차단 (상세 코디 문구 '니트와 레이어드' 오탐 차단)
  const r376915=await optimizeLotteSeo({
    style:'376915',gender:'여성',rawName:'플리스 보아 베스트',name:'여성 플리스 보아 베스트 376915',material:'폴리에스터 100%',
    officialDescription:'깔끔한 브이넥 디자인으로 티셔츠부터 스웨트셔츠, 니트 등 다양한 이너와 레이어드하기 좋으며',
  },{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'패딩조끼',pc:5000,mobile:20000,total:25000,compIdx:'높음'},
      {keyword:'니트조끼',pc:4000,mobile:18000,total:22000,compIdx:'높음'},
      {keyword:'여자플리스조끼',pc:1000,mobile:7000,total:8000,compIdx:'중간'},
    ]},
  });
  assert.ok(!/패딩|니트|스웨터/.test(r376915.keywords),r376915.keywords);

  // 4) 116960: gender 공란 시 sourceCategory에서 남성 추론
  const r116960=await optimizeLotteSeo({
    style:'116960',gender:'',sourceCategory:['신상품','남성'],rawName:'NEW 플리스 스웻 팬츠',name:'플리스 스웻 팬츠 116960',material:'폴리에스터 100%',
  });
  assert.ok(r116960.title.startsWith('남성 바지 '),r116960.title);
  assert.ok(!/여성|여자|면바지|코튼/.test(r116960.keywords),r116960.keywords);

  // 5) 성별군 중복 차단(남성남방 <-> 남자남방, 여자바지 <-> 여성바지)
  const packedSex=packDistinctKeywords(['남성남방','남자남방','체크남방','레이어드셔츠','면셔츠'],40);
  assert.ok(packedSex.includes('남성남방'),packedSex);
  assert.ok(!packedSex.includes('남자남방'),packedSex);

  // 6) 괄호 품목 중복 제거('후드티(공용)') + 캐릭터에 '무지' 차단 + 기모에 '얇은' 차단
  const r026989=await optimizeLotteSeo({
    style:'026989',gender:'남성',rawName:'스누피 기모 테리 후드티(공용)',name:'남성 스누피 기모 테리 후드티(공용) 026989',material:'면 60%, 폴리에스터 40%',
  },{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'무지후드티',pc:3000,mobile:20000,total:23000,compIdx:'높음'},
      {keyword:'얇은후드티',pc:2000,mobile:15000,total:17000,compIdx:'중간'},
      {keyword:'남자후드티',pc:2500,mobile:18000,total:20500,compIdx:'높음'},
      {keyword:'스누피후드티',pc:800,mobile:5000,total:5800,compIdx:'낮음'},
    ]},
  });
  assert.equal((r026989.title.match(/후드티/g)||[]).length,1,r026989.title);
  assert.ok(!/무지|얇은/.test(r026989.keywords),r026989.keywords);
});

test('4.5단계 고도화: 광고밀도(plAvgDepth)·CTR 기회지수 · 실측 어순(기모/겨울 앞, 테리/패치 뒤) · 팩트 수식어 보강',async()=>{
  // 1) scoreKeywordOpportunity: 저밀도 고효율(황금) vs 고밀도 치열 구분
  const golden=scoreKeywordOpportunity(
    {keyword:'기모후드티',total:2400,compIdx:'중간',plAvgDepth:4,aveMobileCtr:2.4,avePcCtr:1.6,aveTotalClicks:48},
    {status:'verified',relativeScore:0.65,momentum:1.05,isRising:false}
  );
  const crowded=scoreKeywordOpportunity(
    {keyword:'남자상의',total:900,compIdx:'높음',plAvgDepth:14,aveMobileCtr:0.3,avePcCtr:0.2,aveTotalClicks:2},
    {status:'unverified',relativeScore:0.01,momentum:1.0,isRising:false}
  );
  assert.equal(golden.tier,'golden');
  assert.equal(crowded.tier,'crowded');
  assert.ok(golden.opportunityScore>crowded.opportunityScore+25,`${golden.opportunityScore} vs ${crowded.opportunityScore}`);

  // 2) 상품명 어순 최적화: 테리·패치 같은 내부 보조어는 뒤로, 기모·겨울·두꺼운 같은 구매 검색어는 앞으로
  const ranked=rankTitleTokensByMarketData(['테리','패치','기모','겨울'],[
    {keyword:'기모후드티',total:15000,compIdx:'높음',plAvgDepth:8,aveMobileCtr:1.8},
    {keyword:'겨울후드티',total:8000,compIdx:'중간',plAvgDepth:5,aveMobileCtr:1.5},
  ]);
  assert.equal(ranked.reordered,true);
  assert.ok(ranked.ordered.indexOf('기모')<ranked.ordered.indexOf('테리'),ranked.ordered.join(' '));
  assert.ok(ranked.ordered.indexOf('겨울')<ranked.ordered.indexOf('패치'),ranked.ordered.join(' '));

  // 3) 통합 실행: 026982 기모 테리 패치 후드티에서 titleInsights + 실측 어순 + 팩트 수식어 검증
  const res=await optimizeLotteSeo({
    style:'026982',
    gender:'남성',
    rawName:'테리 패치 기모 후드티',
    name:'남성 테리 패치 기모 후드티 026982',
    material:'면 60%, 폴리에스터 40%',
    sourceCategory:['MEN','TOP','맨투맨/후드'],
  },{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'남자후드티',pc:4280,mobile:12900,total:17180,compIdx:'높음',plAvgDepth:10,aveMobileCtr:1.07,avePcCtr:0.34,aveTotalClicks:141.8},
      {keyword:'두꺼운후드티',pc:600,mobile:3200,total:3800,compIdx:'중간',plAvgDepth:4,aveMobileCtr:2.1,avePcCtr:1.4,aveTotalClicks:65},
      {keyword:'오버핏후드티',pc:500,mobile:4500,total:5000,compIdx:'중간',plAvgDepth:5,aveMobileCtr:1.9,avePcCtr:1.2,aveTotalClicks:80},
    ]},
  });
  assert.ok(res.title.startsWith('남성 후드티 '),res.title);
  assert.ok(res.title.includes('기모'),res.title);
  assert.ok(!/테리|패치/.test(res.title),res.title);
  // 팩트 근거 없는 '오버핏'과 사용자 금지 두께 형용사('두꺼운'·'얇은')는 상품명·수식어 추천에서 모두 차단
  assert.ok(!res.title.includes('오버핏'),res.title);
  assert.ok(!/두꺼운|얇은|도톰한/.test(res.title),res.title);
  assert.ok(!res.titleInsights.suggestedModifiers.some(m=>/두꺼운|얇은|도톰한/.test(m.modifier)));
  assert.ok(!res.titleInsights.suggestedModifiers.some(m=>m.modifier==='오버핏'));
  assert.ok(res.searchAdTop.every(r=>typeof r.opportunityScore==='number'&&r.tierLabel));

  // 4) 울/캐시미어 가디건·여름 린넨 가디건에도 '두꺼운'·'얇은' 수식어 상품명 영구 차단
  const cardigan=await optimizeLotteSeo({
    style:'356956',
    gender:'여성',
    rawName:'울 캐시미어 브이넥 가디건',
    name:'여성 울 캐시미어 브이넥 가디건 356956',
    material:'울 90%, 캐시미어 10%',
    sourceCategory:['WOMEN','TOP','니트/가디건'],
  },{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'두꺼운가디건',pc:400,mobile:2600,total:3000,compIdx:'중간',plAvgDepth:4,aveMobileCtr:1.8},
      {keyword:'얇은가디건',pc:500,mobile:3200,total:3700,compIdx:'중간',plAvgDepth:4,aveMobileCtr:1.9},
      {keyword:'겨울가디건',pc:800,mobile:4200,total:5000,compIdx:'중간',plAvgDepth:5,aveMobileCtr:1.6},
    ]},
  });
  assert.ok(!/두꺼운|얇은|도톰한/.test(cardigan.title),cardigan.title);
  assert.ok(!cardigan.titleInsights.suggestedModifiers.some(m=>/두꺼운|얇은|도톰한/.test(m.modifier)));
});

test('1~9월 봄·여름·가을(SS/간절기) 회귀: 카라티·린넨·냉감·비기모 쭈리·버뮤다·성수기 DB 비수기 오차단 방지',async()=>{
  // 1) 남성 피케 반팔 카라티
  const polo=await optimizeLotteSeo({
    style:'015201',gender:'남성',rawName:'쿨 피케 반팔 카라티',name:'남성 쿨 피케 반팔 카라티 015201',material:'면 65%, 폴리에스터 35%',
  });
  assert.ok(polo.title.startsWith('남성 카라티 '),polo.title);
  assert.ok(!/겨울|기모/.test(polo.title+polo.keywords),polo.title+' | '+polo.keywords);
  assert.ok(/카라티|피케|폴로/.test(polo.keywords),polo.keywords);

  // 2) 남성 린넨 반팔 셔츠
  const linen=await optimizeLotteSeo({
    style:'045310',gender:'남성',rawName:'린넨 반팔 오픈카라 셔츠',name:'남성 린넨 반팔 오픈카라 셔츠 045310',material:'린넨 55%, 면 45%',
  });
  assert.ok(linen.title.startsWith('남성 셔츠 '),linen.title);
  assert.ok(linen.title.includes('린넨')&&linen.title.includes('반팔'),linen.title);
  assert.ok(!/겨울|기모/.test(linen.title+linen.keywords),linen.title+' | '+linen.keywords);

  // 3) 여성 냉감 와이드 슬랙스
  const coolSlacks=await optimizeLotteSeo({
    style:'415412',gender:'여성',rawName:'쿨링 냉감 와이드 밴딩 슬랙스',name:'여성 쿨링 냉감 와이드 밴딩 슬랙스 415412',material:'폴리에스터 92%, 폴리우레탄 8%',
  });
  assert.ok(coolSlacks.title.startsWith('여성 슬랙스 '),coolSlacks.title);
  assert.ok(coolSlacks.title.includes('냉감')&&coolSlacks.title.includes('와이드'),coolSlacks.title);
  assert.ok(!/겨울|기모/.test(coolSlacks.title+coolSlacks.keywords),coolSlacks.title+' | '+coolSlacks.keywords);

  // 4) 남성 비기모 프렌치테리 봄 맨투맨 (기모·겨울 0건, 봄/쭈리 반영)
  const springMtm=await optimizeLotteSeo({
    style:'025108',gender:'남성',rawName:'프렌치 테리 크루넥 맨투맨',name:'남성 프렌치 테리 크루넥 맨투맨 025108',material:'면 100%',
  });
  assert.ok(springMtm.title.startsWith('남성 맨투맨 '),springMtm.title);
  assert.ok(!/기모|겨울/.test(springMtm.title+springMtm.keywords),springMtm.title+' | '+springMtm.keywords);
  assert.ok(/봄맨투맨|가을맨투맨|쭈리맨투맨/.test(springMtm.keywords),springMtm.keywords);

  // 5) 여성 5부 버뮤다 반바지
  const shorts=await optimizeLotteSeo({
    style:'415620',gender:'여성',rawName:'린넨 혼방 5부 버뮤다 밴딩 반바지',name:'여성 린넨 혼방 5부 버뮤다 밴딩 반바지 415620',material:'린넨 55%, 면 45%',
  });
  assert.ok(shorts.title.startsWith('여성 반바지 '),shorts.title);
  assert.ok(/5부반바지|버뮤다팬츠|린넨반바지|여름반바지/.test(shorts.keywords),shorts.keywords);
  assert.ok(!/겨울|기모|7부/.test(shorts.title+shorts.keywords));

  // 6) 옥스포드 버튼다운 셔츠: '버튼다운'을 겨울 다운으로 오판하지 않아야 함
  const oxford=await optimizeLotteSeo({
    style:'045201',gender:'남성',rawName:'옥스포드 버튼다운 긴팔 셔츠',name:'남성 옥스포드 버튼다운 긴팔 셔츠 045201',material:'면 100%',
  });
  assert.ok(oxford.title.startsWith('남성 셔츠 '),oxford.title);
  assert.ok(!/겨울|다운패딩|오리털/.test(oxford.title+oxford.keywords),oxford.title+' | '+oxford.keywords);
});

test('전 카테고리 인기 단어 자동 반영: 상세에 글자 없어도 충전재 패딩·카테고리 용도 인기어 보강 + 허위 스펙 100% 차단',async()=>{
  // 1) 375912: 상세·원본명에 '패딩' 글자가 없어도 충전재 팩트 + 검색광고 1위 '여성패딩조끼'로 상품명 앞단에 '패딩' 반영
  const vest375912={
    style:'375912',
    gender:'여성',
    rawName:'CLOUD LIGHT 경량 베스트',
    name:'여성 경량 베스트 375912',
    material:'겉감: 나일론 100% / 안감: 나일론 100% / 충전재: 폴리에스터 100%',
    officialDescription:'클래식한 일자 퀼팅의 크루넥 경량 베스트입니다. 충전재로 신클라우드 소로나를 사용했습니다.',
    category:{commonSmall:'00846 : 여성베스트',channelSmall:'캐쥬얼조끼'},
  };
  const resVest=await optimizeLotteSeo(vest375912,{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'여성패딩조끼',pc:4780,mobile:16700,total:21480,compIdx:'높음',plAvgDepth:10,aveMobileCtr:2.35,avePcCtr:0.57,aveTotalClicks:388.3},
      {keyword:'여성경량패딩조끼',pc:830,mobile:5370,total:6200,compIdx:'높음',plAvgDepth:10,aveMobileCtr:1.8,avePcCtr:1.42,aveTotalClicks:102.1},
      {keyword:'덕다운조끼',pc:1200,mobile:8000,total:9200,compIdx:'높음',plAvgDepth:10,aveMobileCtr:1.5,avePcCtr:0.9,aveTotalClicks:90}, // 허위 다운 차단
    ]},
  });
  assert.ok(resVest.title.startsWith('여성 베스트 '),resVest.title);
  assert.ok(resVest.title.includes('패딩'),resVest.title);
  assert.ok(resVest.title.indexOf('패딩')<resVest.title.indexOf('라운드'),resVest.title);
  assert.ok(!/덕다운|오리털|구스다운/.test(resVest.title),resVest.title);
  assert.ok(resVest.title.length<=35,resVest.title);
  assert.equal(resVest.audit.ok,true);

  // 2) 슬랙스: 상세에 '출근룩'/'오피스룩' 문구가 없어도 카테고리 인기 수식어 자동 보강, 허위 '기모'/'울'은 차단
  const slacks={
    style:'416888',
    gender:'여성',
    rawName:'와이드 슬랙스',
    name:'여성 와이드 슬랙스 416888',
    material:'폴리에스터 95%, 폴리우레탄 5%',
    officialDescription:'깔끔하게 떨어지는 와이드 핏의 팬츠입니다.',
    category:{commonSmall:'여성슬랙스',channelSmall:'슬랙스'},
  };
  const resSlacks=await optimizeLotteSeo(slacks,{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'여자출근룩슬랙스',pc:900,mobile:6400,total:7300,compIdx:'중간',plAvgDepth:5,aveMobileCtr:2.1,avePcCtr:1.2,aveTotalClicks:95},
      {keyword:'여성기모슬랙스',pc:2000,mobile:12000,total:14000,compIdx:'높음',plAvgDepth:10,aveMobileCtr:1.8,avePcCtr:0.9,aveTotalClicks:150}, // 허위 기모 차단
      {keyword:'여성울슬랙스',pc:1500,mobile:9000,total:10500,compIdx:'높음',plAvgDepth:9,aveMobileCtr:1.5,avePcCtr:0.8,aveTotalClicks:110},     // 허위 울 차단
    ]},
  });
  assert.ok(resSlacks.title.includes('출근룩'),resSlacks.title);
  assert.ok(!/기모|(?<!겨)울/.test(resSlacks.title),resSlacks.title);
  assert.equal(resSlacks.audit.ok,true);

  // 3) 니트 조끼 / 플리스 보아 베스트에는 검색광고에 '여성패딩조끼'가 떠도 '패딩' 절대 미혼입
  const knitVest={
    style:'356999',
    gender:'여성',
    rawName:'울 브이넥 니트 베스트',
    name:'여성 울 브이넥 니트 베스트 356999',
    material:'울 100%',
    officialDescription:'부드러운 울 100% 니트 조끼입니다.',
  };
  const resKnit=await optimizeLotteSeo(knitVest,{
    searchAdCredentials:{customerId:'1234567',apiLicense:'0100000000abcdef1234',secretKey:'AQAAAA1234567890secret'},
    searchAdClient:{queryRelated:async()=>[
      {keyword:'여성패딩조끼',pc:4780,mobile:16700,total:21480,compIdx:'높음',plAvgDepth:10,aveMobileCtr:2.35,avePcCtr:0.57,aveTotalClicks:388.3},
      {keyword:'여자레이어드니트조끼',pc:600,mobile:4200,total:4800,compIdx:'중간',plAvgDepth:5,aveMobileCtr:1.9,avePcCtr:1.1,aveTotalClicks:72},
    ]},
  });
  assert.ok(!resKnit.title.includes('패딩'),resKnit.title);
  assert.ok(!resKnit.titleInsights.suggestedModifiers.some(m=>m.modifier==='패딩'));
  assert.ok(resKnit.title.includes('레이어드'),resKnit.title);

  // 4) 50개 전수 검증 회귀: 기모 테리 풀오버(맨투맨)·셔츠형 원피스(원피스)·비기모 겨울/기모 오탐·포플린 옥스포드 오탐·면스웨터/브라탑/시스루 오탐 차단
  const terryPullover=await optimizeLotteSeo({
    style:'326930',gender:'여성',rawName:'[박현지] 기모 테리 풀오버',name:'여성 기모 테리 풀오버 326930',material:'면 60%, 폴리에스터 40%',
  });
  assert.ok(terryPullover.title.startsWith('여성 맨투맨 '),terryPullover.title);

  const shirtDress=await optimizeLotteSeo({
    style:'366517',gender:'여성',rawName:'코튼 셔츠형 미디 원피스',name:'여성 코튼 셔츠형 미디 원피스 366517',material:'면 100%',
  });
  assert.ok(shirtDress.title.startsWith('여성 원피스 '),shirtDress.title);

  const nonGimo=await optimizeLotteSeo({
    style:'026507',gender:'남성',rawName:'프렌치 테리 크루넥 맨투맨',name:'남성 프렌치 테리 크루넥 맨투맨 026507',material:'면 100%',
    officialDescription:'비기모 쭈리 프렌치 테리 면 100% 원단의 봄 가을 크루넥 맨투맨입니다.',
  });
  assert.ok(!/기모|겨울/.test(nonGimo.title),nonGimo.title);

  const poplinShirt=await optimizeLotteSeo({
    style:'346512',gender:'여성',rawName:'포플린 스트라이프 긴팔 셔츠',name:'여성 포플린 스트라이프 긴팔 셔츠 346512',material:'면 100%',
  });
  assert.ok(!poplinShirt.title.includes('옥스포드'),poplinShirt.title);
});

test('롯데ON 전용 백화점 SEO: 표준 어순(소재·기능->핏·넥->소매·계절)·데일리/캐주얼 제외·울+겨울 결합·메리노울+울 중복 차단',async()=>{
  const woolKnit=await optimizeLotteSeo({
    style:'056120',gender:'남성',rawName:'울 블렌드 크루넥 니트',material:'울 60%, 나일론 40%',
    officialDescription:'베이직한 크루넥 디자인의 가을 겨울 울 혼방 니트입니다.',
  },{searchAdCredentials:{customerId:'',apiLicense:'',secretKey:''}});
  assert.equal(woolKnit.title,'남성 니트 울 라운드 긴팔 겨울 056120');
  assert.ok(!/데일리|캐주얼|베이직/.test(woolKnit.title),woolKnit.title);

  const merino=await optimizeLotteSeo({
    style:'056210',gender:'남성',rawName:'메리노울 목넥 스웨터',material:'울 100%',
    officialDescription:'부드러운 메리노울 목넥 스웨터입니다.',
  },{searchAdCredentials:{customerId:'',apiLicense:'',secretKey:''}});
  assert.equal(merino.title,'남성 니트 메리노울 모크넥 긴팔 겨울 056210');
});

test('롯데ON 검색키워드 UTF-8 100바이트 상한: 101바이트 이상 끝 단어 잘림을 차단하고 남는 바이트에 맞는 완전 단어를 채운다',()=>{
  const packed=packDistinctKeywords([
    '기모맨투맨',
    '후드티셔츠',
    '남자겨울후드티',
    '기모티셔츠',
    '남자기모후드', // 추가 시 101바이트 > 100바이트 → 건너뛰어야 함
    '남성상의',     // 추가 시 95바이트 <= 100바이트 → 완전 단어로 들어가야 함
  ]);
  const bytes=Buffer.byteLength(packed,'utf8');
  assert.ok(bytes<=100,`UTF-8 100바이트 이하여야 합니다 (실제: ${bytes}B, ${packed})`);
  assert.equal(packed.includes('남자기모후드'),false);
  assert.ok(packed.includes('남성상의'),packed);
  const auditOver=auditLotteSeo({
    title:'남성 후드티 기모 겨울 026982',
    keywords:'지오다노,기모맨투맨,후드티셔츠,남자겨울후드티,기모티셔츠,남자기모후드',
    product:{style:'026982',gender:'남성'},
  });
  assert.equal(auditOver.ok,false);
  assert.ok(auditOver.issues.some(i=>i.includes('100바이트')));
});

test('lotte-seo.js 프론트엔드 스크립트 구문 오류 없음',async()=>{
  const js=await readFile(new URL('../public/lotte-seo.js',import.meta.url),'utf8');
  assert.doesNotThrow(()=>new vm.Script(js));
});
