import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {deflateRawSync} from 'node:zlib';
import {
  createStoreConversionStore,
  parseSpreadsheetBuffer,
  extractStoreKeywordRows,
  computeStoreKeywordBoost,
} from '../store-conversion-learning.mjs';
import {optimizeLotteSeo} from '../lotte-seo.mjs';
import {optimizeSmartstoreTitleSeo} from '../smartstore-seo.mjs';

// 최소 유효 OOXML .xlsx 버퍼 생성 헬퍼 (외부 라이브러리 없음)
function buildMinimalXlsx(entries){
  const localParts=[];
  const centralParts=[];
  let offset=0;
  for(const [name,content] of entries){
    const nameBuf=Buffer.from(name,'utf8');
    const rawBuf=Buffer.from(content,'utf8');
    const compBuf=deflateRawSync(rawBuf);
    const local=Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50,0);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(8,8); // deflate
    local.writeUInt32LE(compBuf.length,18);
    local.writeUInt32LE(rawBuf.length,22);
    local.writeUInt16LE(nameBuf.length,26);
    localParts.push(local,nameBuf,compBuf);

    const central=Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50,0);
    central.writeUInt16LE(20,4);
    central.writeUInt16LE(20,6);
    central.writeUInt16LE(8,10);
    central.writeUInt32LE(compBuf.length,20);
    central.writeUInt32LE(rawBuf.length,24);
    central.writeUInt16LE(nameBuf.length,28);
    central.writeUInt32LE(offset,42);
    centralParts.push(central,nameBuf);
    offset+=local.length+nameBuf.length+compBuf.length;
  }
  const cdBuf=Buffer.concat(centralParts);
  const eocd=Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50,0);
  eocd.writeUInt16LE(entries.length,8);
  eocd.writeUInt16LE(entries.length,10);
  eocd.writeUInt32LE(cdBuf.length,12);
  eocd.writeUInt32LE(offset,16);
  return Buffer.concat([...localParts,cdBuf,eocd]);
}

test('CSV / HTML .xls / .xlsx(ZIP) 3종 포맷 파싱 및 홍보어·품번 자동 차단',()=>{
  const csv=Buffer.from('\uFEFF유입검색어,유입수,결제수,결제금액\n남자 린넨 반팔 셔츠,180,12,597600\n무료배송 특가,500,10,100000\n흡한속건 셔츠,90,3,90000\n026982,70,2,60000\n지오다노,999,50,1000000\n여자 냉감 슬랙스,120,6,298800\n','utf8');
  const pCsv=parseSpreadsheetBuffer(csv,'smartstore.csv');
  assert.equal(pCsv.format,'csv');
  const exCsv=extractStoreKeywordRows(pCsv.rows);
  assert.equal(exCsv.rows.length,2);
  assert.equal(exCsv.rows[0].keyword,'남자린넨반팔셔츠');
  assert.equal(exCsv.rows[0].orders,12);
  assert.equal(exCsv.rows[1].keyword,'여자냉감슬랙스');

  const htmlXls=Buffer.from('<table><tr><th>검색어</th><th>클릭수</th><th>주문수</th></tr><tr><td>봄 가디건</td><td>45</td><td>3</td></tr><tr><td>구김없는 셔츠</td><td>30</td><td>1</td></tr></table>','utf8');
  const pHtml=parseSpreadsheetBuffer(htmlXls,'lotte.xls');
  assert.equal(pHtml.format,'html-xls');
  const exHtml=extractStoreKeywordRows(pHtml.rows);
  assert.equal(exHtml.rows.length,1);
  assert.equal(exHtml.rows[0].keyword,'봄가디건');

  const ssXml='<?xml version="1.0" encoding="UTF-8"?><sst><si><t>검색키워드</t></si><si><t>유입수</t></si><si><t>결제수</t></si><si><t>남자 5부 반바지</t></si></sst>';
  const sheetXml='<?xml version="1.0" encoding="UTF-8"?><worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>88</v></c><c r="C2"><v>5</v></c></row></sheetData></worksheet>';
  const xlsxBuf=buildMinimalXlsx([
    ['xl/sharedStrings.xml',ssXml],
    ['xl/worksheets/sheet1.xml',sheetXml],
  ]);
  const pXlsx=parseSpreadsheetBuffer(xlsxBuf,'report.xlsx');
  assert.equal(pXlsx.format,'xlsx');
  const exXlsx=extractStoreKeywordRows(pXlsx.rows);
  assert.equal(exXlsx.rows.length,1);
  assert.equal(exXlsx.rows[0].keyword,'남자5부반바지');
  assert.equal(exXlsx.rows[0].orders,5);
});

test('매장 학습 스토어: 중복 업로드 차단 · 누적 집계 · 롯데ON/스마트스토어 SEO 실전 가중치 반영 및 타품목 차단',async()=>{
  const tmpRoot=await mkdtemp(path.join(os.tmpdir(),'store-learn-'));
  try{
    const store=createStoreConversionStore({dataRoot:tmpRoot});
    const csv=Buffer.from('검색어,유입수,결제수,결제금액\n남자린넨반팔셔츠,210,15,747000\n남자오픈카라셔츠,95,4,199200\n여자냉감슬랙스,140,8,398400\n','utf8');
    const r1=await store.importFileBuffer(csv,{filename:'march-sales.csv',channel:'smartstore'});
    assert.equal(r1.duplicate,false);
    assert.equal(r1.addedKeywords,3);
    assert.equal(r1.importedOrders,27);

    // 동일 파일 재업로드 시 중복 차단
    const rDup=await store.importFileBuffer(csv,{filename:'march-sales.csv',channel:'smartstore'});
    assert.equal(rDup.duplicate,true);

    const map=await store.getEntriesMap();
    const boost=computeStoreKeywordBoost(map.get('남자린넨반팔셔츠'));
    assert.equal(boost.tier,'converted');
    assert.ok(boost.boost>=25);

    // 1) 일치 품목(남성 린넨 반팔 셔츠): 매장 판매검증 키워드가 최우선 반영됨
    const linenShirt={
      style:'045501',gender:'남성',rawName:'린넨 반팔 오픈카라 셔츠',name:'남성 린넨 반팔 오픈카라 셔츠 045501',
      material:'린넨 55%, 면 45%',
    };
    const lotteRes=await optimizeLotteSeo(linenShirt,{storeConversionMap:map});
    assert.ok(lotteRes.storeMatchedCount>=1,String(lotteRes.storeMatchedCount));
    assert.ok(lotteRes.keywords.includes('남자린넨반팔셔츠'),lotteRes.keywords);
    assert.ok(lotteRes.searchAdTop.some(r=>r.keyword==='남자린넨반팔셔츠'&&r.storeOrders===15));

    const ssRes=await optimizeSmartstoreTitleSeo(linenShirt,{storeConversionMap:map});
    assert.ok(ssRes.source.includes('매장 판매·유입 학습'),ssRes.source);
    assert.ok(ssRes.candidates.some(c=>c.keyword==='남자린넨반팔셔츠'&&c.storeOrders===15));

    // 2) 불일치 품목(남성 치노 바지): 셔츠/여성 슬랙스 매장 학습어는 100% 차단됨
    const chinoPants={
      style:'115201',gender:'남성',rawName:'치노 와이드 면바지',name:'남성 치노 와이드 면바지 115201',
      material:'면 98%, 폴리우레탄 2%',
    };
    const lottePants=await optimizeLotteSeo(chinoPants,{storeConversionMap:map});
    assert.equal(lottePants.storeMatchedCount,0);
    assert.ok(!/린넨|셔츠|여자|냉감/.test(lottePants.keywords),lottePants.keywords);

    // 3) 초기화 검증
    const cleared=await store.clear();
    assert.equal(cleared.totalKeywords,0);
  }finally{
    await rm(tmpRoot,{recursive:true,force:true});
  }
});
