// 우리 매장 실제 유입·판매 엑셀 학습 루프 (5단계 SEO)
// 외부 의존성 없이 .xlsx(OOXML ZIP) / .csv / .tsv / HTML .xls (UTF-8·EUC-KR 자동 인식)를 파싱해
// data/store-conversion-keywords.json 에 누적 학습하고 SEO 가중치를 산출합니다.
import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import path from 'node:path';
import * as cheerio from 'cheerio';

export const STORE_LEARNING_FILENAME='store-conversion-keywords.json';
export const MAX_UPLOAD_BYTES=10*1024*1024; // 10MB 안전 상한
const MAX_KEYWORDS=3000;

const FORBIDDEN_LEARN_RE=/무료\s*배송|당일\s*발송|최저가|특가|할인|세일|쿠폰|사은품|증정|1\+1|흡한\s*속건|구김\s*(?:방지|없는)|논\s*아이론|uv\s*차단|자외선\s*차단|에어\s*쿨링|변우석|문가영|박현지|http:|https:|www\./i;

function stripBom(text){
  return String(text||'').replace(/^\uFEFF/,'');
}

export function normalizeStoreKeyword(value){
  return String(value||'').normalize('NFKC').replace(/\s+/g,'').trim().toLowerCase();
}

export function cleanDisplayKeyword(value){
  return String(value||'').normalize('NFKC').replace(/\s+/g,' ').trim();
}

export function parseMetricNumber(value){
  if(typeof value==='number'&&Number.isFinite(value))return Math.max(0,value);
  const raw=String(value||'').trim();
  if(!raw||raw==='-')return 0;
  const cleaned=raw.replace(/[,\s원%₩]/g,'');
  if(/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(cleaned)){
    const num=Number(cleaned);
    return Number.isFinite(num)?Math.max(0,num):0;
  }
  const text=raw.replace(/[^\d.-]/g,'').trim();
  if(!text)return 0;
  const num=Number(text);
  return Number.isFinite(num)?Math.max(0,num):0;
}

function decodeTextBuffer(buf){
  if(!Buffer.isBuffer(buf))buf=Buffer.from(buf);
  // UTF-16 LE BOM
  if(buf.length>=2&&buf[0]===0xFF&&buf[1]===0xFE){
    return buf.subarray(2).toString('utf16le');
  }
  // UTF-8 BOM
  if(buf.length>=3&&buf[0]===0xEF&&buf[1]===0xBB&&buf[2]===0xBF){
    return buf.subarray(3).toString('utf8');
  }
  const utf8=buf.toString('utf8');
  if(!utf8.includes('\uFFFD'))return utf8;
  try{
    return new TextDecoder('euc-kr').decode(buf);
  }catch{
    return utf8;
  }
}

// 순수 Node 내장 ZIP Central Directory 파서 (.xlsx 내부 XML 추출용)
function readZipEntries(buf){
  // EOCD 시그니처 (0x06054b50) 끝에서 역탐색
  let eocdOffset=-1;
  const minPos=Math.max(0,buf.length-65557);
  for(let i=buf.length-22;i>=minPos;i--){
    if(buf.readUInt32LE(i)===0x06054b50){
      eocdOffset=i;
      break;
    }
  }
  if(eocdOffset<0)throw Error('유효한 .xlsx(ZIP) 형식이 아닙니다.');
  const totalEntries=buf.readUInt16LE(eocdOffset+10);
  const cdOffset=buf.readUInt32LE(eocdOffset+16);
  const files=new Map();

  let pos=cdOffset;
  for(let n=0;n<totalEntries;n++){
    if(pos+46>buf.length||buf.readUInt32LE(pos)!==0x02014b50)break;
    const method=buf.readUInt16LE(pos+10);
    const compSize=buf.readUInt32LE(pos+20);
    const nameLen=buf.readUInt16LE(pos+28);
    const extraLen=buf.readUInt16LE(pos+30);
    const commentLen=buf.readUInt16LE(pos+32);
    const localHeaderOffset=buf.readUInt32LE(pos+42);
    const name=buf.subarray(pos+46,pos+46+nameLen).toString('utf8');
    pos+=46+nameLen+extraLen+commentLen;

    if(!/^xl\/(?:sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/i.test(name))continue;
    if(localHeaderOffset+30>buf.length||buf.readUInt32LE(localHeaderOffset)!==0x04034b50)continue;
    const lNameLen=buf.readUInt16LE(localHeaderOffset+26);
    const lExtraLen=buf.readUInt16LE(localHeaderOffset+28);
    const dataStart=localHeaderOffset+30+lNameLen+lExtraLen;
    const compData=buf.subarray(dataStart,dataStart+compSize);
    let rawData;
    if(method===0)rawData=compData;
    else if(method===8)rawData=inflateRawSync(compData);
    else continue;
    files.set(name.toLowerCase(),rawData.toString('utf8'));
  }
  return files;
}

function colRefToIndex(ref){
  const letters=String(ref||'').replace(/\d+/g,'').toUpperCase();
  if(!letters)return -1;
  let idx=0;
  for(let i=0;i<letters.length;i++){
    idx=idx*26+(letters.charCodeAt(i)-64);
  }
  return idx-1;
}

function parseXlsxRows(buf){
  const files=readZipEntries(buf);
  const sharedStrings=[];
  const ssXml=files.get('xl/sharedstrings.xml');
  if(ssXml){
    const $=cheerio.load(ssXml,{xmlMode:true});
    $('si').each((_,el)=>{
      sharedStrings.push($(el).text());
    });
  }
  const sheetKey=[...files.keys()].filter(k=>k.startsWith('xl/worksheets/sheet')).sort()[0];
  if(!sheetKey)throw Error('엑셀 워크시트를 찾지 못했습니다.');
  const $sheet=cheerio.load(files.get(sheetKey),{xmlMode:true});
  const rows=[];
  $sheet('sheetData row').each((_,rowEl)=>{
    const row=[];
    $sheet(rowEl).children('c').each((__,cellEl)=>{
      const cell=$sheet(cellEl);
      const ref=cell.attr('r')||'';
      const idx=colRefToIndex(ref);
      const type=cell.attr('t')||'';
      let val='';
      if(type==='s'){
        const sIdx=Number(cell.children('v').first().text());
        val=Number.isInteger(sIdx)&&sharedStrings[sIdx]!==undefined?sharedStrings[sIdx]:'';
      }else if(type==='inlineStr'){
        val=cell.children('is').text();
      }else{
        val=cell.children('v').first().text();
      }
      if(idx>=0){
        while(row.length<=idx)row.push('');
        row[idx]=String(val??'').trim();
      }else{
        row.push(String(val??'').trim());
      }
    });
    if(row.some(v=>v!==''))rows.push(row);
  });
  return rows;
}

function parseHtmlTableRows(text){
  const $=cheerio.load(text);
  const rows=[];
  $('tr').each((_,tr)=>{
    const cells=[];
    $(tr).children('th,td').each((__,td)=>{
      cells.push($(td).text().replace(/\s+/g,' ').trim());
    });
    if(cells.some(v=>v!==''))rows.push(cells);
  });
  return rows;
}

function parseDelimitedRows(text){
  const clean=stripBom(text).replace(/\r\n/g,'\n').replace(/\r/g,'\n');
  const firstLines=clean.split('\n').slice(0,5).join('\n');
  const tabCount=(firstLines.match(/\t/g)||[]).length;
  const commaCount=(firstLines.match(/,/g)||[]).length;
  const delim=tabCount>commaCount?'\t':',';

  const rows=[];
  let row=[];
  let field='';
  let inQuotes=false;

  for(let i=0;i<clean.length;i++){
    const ch=clean[i];
    if(inQuotes){
      if(ch==='"'){
        if(clean[i+1]==='"'){
          field+='"';
          i++;
        }else{
          inQuotes=false;
        }
      }else{
        field+=ch;
      }
    }else if(ch==='"'){
      inQuotes=true;
    }else if(ch===delim){
      row.push(field.trim());
      field='';
    }else if(ch==='\n'){
      row.push(field.trim());
      if(row.some(v=>v!==''))rows.push(row);
      row=[];
      field='';
    }else{
      field+=ch;
    }
  }
  row.push(field.trim());
  if(row.some(v=>v!==''))rows.push(row);
  return rows;
}

export function parseSpreadsheetBuffer(buf,filename=''){
  if(!Buffer.isBuffer(buf))buf=Buffer.from(buf);
  if(!buf.length)throw Error('빈 파일입니다.');
  if(buf.length>MAX_UPLOAD_BYTES)throw Error('파일 크기가 10MB를 초과합니다.');

  // ZIP 시그니처 (PK\x03\x04) → .xlsx
  if(buf.length>=4&&buf[0]===0x50&&buf[1]===0x4B&&buf[2]===0x03&&buf[3]===0x04){
    return {format:'xlsx',rows:parseXlsxRows(buf)};
  }
  const text=decodeTextBuffer(buf);
  if(/<table[\s>]/i.test(text)&&/<tr[\s>]/i.test(text)){
    return {format:'html-xls',rows:parseHtmlTableRows(text)};
  }
  return {format:filename.toLowerCase().endsWith('.tsv')?'tsv':'csv',rows:parseDelimitedRows(text)};
}

// 스마트스토어 · 롯데ON · 수기 엑셀 헤더 자동 매핑
const HEADER_PATTERNS={
  keyword:/^(?:유입\s*검색어|검색어|검색\s*키워드|유입\s*키워드|키워드|대표\s*키워드|keyword|query|search\s*term)$/i,
  impressions:/^(?:노출수|노출|조회수|상품\s*조회수|페이지뷰|impressions?|views?)$/i,
  clicks:/^(?:유입수|클릭수|클릭|방문자수|상품\s*클릭수|유입|clicks?|visits?)$/i,
  orders:/^(?:결제수|결제\s*건수|결제\s*상품\s*수량|주문수|주문\s*건수|구매수|전환수|판매\s*수량|판매건수|orders?|conversions?)$/i,
  revenue:/^(?:결제\s*금액|매출액|매출|판매\s*금액|주문\s*금액|결제액|revenue|sales)$/i,
};

function detectHeaderRow(rows){
  const scanLimit=Math.min(rows.length,15);
  for(let r=0;r<scanLimit;r++){
    const cells=rows[r].map(c=>String(c||'').replace(/\s+/g,' ').trim());
    const map={keyword:-1,impressions:-1,clicks:-1,orders:-1,revenue:-1};
    for(let c=0;c<cells.length;c++){
      const h=cells[c];
      if(!h)continue;
      if(map.keyword<0&&HEADER_PATTERNS.keyword.test(h))map.keyword=c;
      else if(map.impressions<0&&HEADER_PATTERNS.impressions.test(h))map.impressions=c;
      else if(map.clicks<0&&HEADER_PATTERNS.clicks.test(h))map.clicks=c;
      else if(map.orders<0&&HEADER_PATTERNS.orders.test(h))map.orders=c;
      else if(map.revenue<0&&HEADER_PATTERNS.revenue.test(h))map.revenue=c;
    }
    // 부분 일치 보조 (예: "결제수(전체)", "유입수(PC+모바일)")
    if(map.keyword<0){
      for(let c=0;c<cells.length;c++){
        const h=cells[c];
        if(/검색어|키워드/i.test(h)&&!/코드|번호|id/i.test(h)){map.keyword=c;break;}
      }
    }
    if(map.keyword>=0){
      for(let c=0;c<cells.length;c++){
        if(c===map.keyword)continue;
        const h=cells[c];
        if(map.clicks<0&&/유입|클릭/i.test(h)&&!/율|률|비중|단가|비용/i.test(h))map.clicks=c;
        if(map.orders<0&&/결제\s*수|결제\s*건|주문\s*수|구매\s*수|전환\s*수|판매\s*수량/i.test(h)&&!/율|률|금액/i.test(h))map.orders=c;
        if(map.revenue<0&&/결제\s*금액|매출|판매\s*금액|주문\s*금액/i.test(h))map.revenue=c;
        if(map.impressions<0&&/노출|조회/i.test(h)&&!/율|률/i.test(h))map.impressions=c;
      }
      if(map.clicks>=0||map.orders>=0||map.revenue>=0||map.impressions>=0){
        return {headerIndex:r,columns:map};
      }
    }
  }
  return null;
}

export function isLearnableStoreKeyword(raw){
  const display=cleanDisplayKeyword(raw);
  const norm=normalizeStoreKeyword(display);
  if(!norm||norm.length<2||norm.length>18)return false;
  if(norm==='지오다노'||norm==='giordano'||norm==='합계'||norm==='전체'||norm==='총계'||norm==='기타')return false;
  if(/^\d+$/.test(norm))return false; // 순수 품번·숫자 제외
  if(!/^[가-힣a-z0-9]+$/i.test(norm))return false;
  if(FORBIDDEN_LEARN_RE.test(display))return false;
  return true;
}

export function extractStoreKeywordRows(rows){
  const detected=detectHeaderRow(rows);
  if(!detected){
    throw Error('엑셀에서 [검색어/키워드] 컬럼과 [유입수/클릭수/결제수] 컬럼을 찾지 못했습니다. 스마트스토어·롯데ON 통계 엑셀인지 확인해 주세요.');
  }
  const {headerIndex,columns}=detected;
  const parsed=[];
  let skipped=0;

  for(let r=headerIndex+1;r<rows.length;r++){
    const row=rows[r];
    if(!Array.isArray(row))continue;
    const rawKw=row[columns.keyword]||'';
    if(!isLearnableStoreKeyword(rawKw)){
      skipped++;
      continue;
    }
    const clicks=columns.clicks>=0?parseMetricNumber(row[columns.clicks]):0;
    const orders=columns.orders>=0?parseMetricNumber(row[columns.orders]):0;
    const revenue=columns.revenue>=0?parseMetricNumber(row[columns.revenue]):0;
    const impressions=columns.impressions>=0?parseMetricNumber(row[columns.impressions]):0;
    if(clicks<=0&&orders<=0&&revenue<=0&&impressions<=0){
      skipped++;
      continue;
    }
    parsed.push({
      keyword:normalizeStoreKeyword(rawKw),
      display:cleanDisplayKeyword(rawKw),
      impressions:Math.round(impressions),
      clicks:Math.round(clicks),
      orders:Math.round(orders),
      revenue:Math.round(revenue),
    });
  }
  return {headerIndex,columns,rows:parsed,skipped};
}

export function computeStoreKeywordBoost(entry){
  if(!entry)return {boost:0,tier:'none',label:'',orders:0,clicks:0,revenue:0};
  const orders=Math.max(0,Number(entry.orders)||0);
  const clicks=Math.max(0,Number(entry.clicks)||0);
  const revenue=Math.max(0,Number(entry.revenue)||0);
  const impressions=Math.max(0,Number(entry.impressions)||0);

  if(orders>=1||revenue>=10000){
    const orderPts=Math.min(20,Math.round(Math.log10(orders+1)*16));
    const revPts=revenue>0?Math.min(8,Math.round(Math.log10(revenue/10000+1)*5)):0;
    const clkPts=clicks>0?Math.min(7,Math.round(Math.log10(clicks+1)*3)):0;
    const boost=Math.min(35,16+orderPts+revPts+clkPts);
    return {boost,tier:'converted',label:'🏆 매장 판매검증',orders,clicks,revenue};
  }
  if(clicks>=5){
    const boost=Math.min(18,6+Math.round(Math.log10(clicks+1)*6));
    return {boost,tier:'clicked',label:'👆 매장 유입검증',orders,clicks,revenue};
  }
  if(clicks>=1||impressions>=20){
    return {boost:4,tier:'seen',label:'매장 유입이력',orders,clicks,revenue};
  }
  return {boost:0,tier:'none',label:'',orders,clicks,revenue};
}

export function createStoreConversionStore({dataRoot='',clock=()=>Date.now()}={}){
  const dbFile=dataRoot?path.join(dataRoot,STORE_LEARNING_FILENAME):'';
  let state={
    schema:'store-conversion-keywords/1',
    updatedAt:'',
    imports:[],
    entries:{},
  };
  let loaded=false;

  async function ensureLoaded(){
    if(loaded)return;
    loaded=true;
    if(!dbFile)return;
    try{
      const raw=stripBom(await readFile(dbFile,'utf8'));
      const parsed=JSON.parse(raw);
      if(parsed&&typeof parsed==='object'){
        state={
          schema:'store-conversion-keywords/1',
          updatedAt:String(parsed.updatedAt||''),
          imports:Array.isArray(parsed.imports)?parsed.imports:[],
          entries:parsed.entries&&typeof parsed.entries==='object'?parsed.entries:{},
        };
      }
    }catch(e){
      if(e.code!=='ENOENT'){ /* ignore corrupt local file */ }
    }
  }

  async function persist(){
    if(!dbFile)return;
    state.updatedAt=new Date(clock()).toISOString();
    // 상위 MAX_KEYWORDS개만 유지 (결제→클릭순)
    const keys=Object.keys(state.entries);
    if(keys.length>MAX_KEYWORDS){
      const keep=Object.entries(state.entries)
        .sort((a,b)=>(b[1].orders-a[1].orders)||(b[1].clicks-a[1].clicks))
        .slice(0,MAX_KEYWORDS);
      state.entries=Object.fromEntries(keep);
    }
    await mkdir(path.dirname(dbFile),{recursive:true});
    const tmp=dbFile+'.tmp';
    await writeFile(tmp,JSON.stringify(state,null,2),'utf8');
    await rename(tmp,dbFile);
  }

  async function importKeywordRows(rows,{hash='',filename='sales-derived',format='xlsx',channel='smartstore',sourceType='sales-title',skipped=0,force=false}={}){
    await ensureLoaded();
    const list=Array.isArray(rows)?rows:[];
    const resolvedHash=hash||createHash('sha256').update(JSON.stringify(list)).digest('hex');
    if(!force&&state.imports.some(imp=>imp.hash===resolvedHash)){
      return {
        duplicate:true,
        message:'이미 학습한 동일한 엑셀 파일입니다. (중복 누적 방지)',
        summary:getSummarySync(),
      };
    }
    const validRows=list.filter(r=>r&&isLearnableStoreKeyword(r.display||r.keyword));
    if(!validRows.length){
      return {
        duplicate:false,
        format,
        addedKeywords:0,
        updatedKeywords:0,
        rowCount:0,
        skipped:skipped+list.length,
        importedClicks:0,
        importedOrders:0,
        summary:getSummarySync(),
      };
    }

    const nowIso=new Date(clock()).toISOString();
    const ch=['lotte','smartstore'].includes(channel)?channel:'all';
    let addedKeywords=0;
    let updatedKeywords=0;
    let importedClicks=0;
    let importedOrders=0;

    for(const rawRow of validRows){
      const display=cleanDisplayKeyword(rawRow.display||rawRow.keyword);
      const keyword=normalizeStoreKeyword(display);
      const impressions=Math.max(0,Math.round(Number(rawRow.impressions)||0));
      const clicks=Math.max(0,Math.round(Number(rawRow.clicks)||0));
      const orders=Math.max(0,Math.round(Number(rawRow.orders)||0));
      const revenue=Math.max(0,Math.round(Number(rawRow.revenue)||0));
      if(clicks<=0&&orders<=0&&revenue<=0&&impressions<=0)continue;
      const existing=state.entries[keyword];
      if(existing){
        existing.impressions=(existing.impressions||0)+impressions;
        existing.clicks=(existing.clicks||0)+clicks;
        existing.orders=(existing.orders||0)+orders;
        existing.revenue=(existing.revenue||0)+revenue;
        existing.sources=Array.from(new Set([...(existing.sources||[]),ch]));
        if(sourceType)existing.sourceTypes=Array.from(new Set([...(existing.sourceTypes||[]),sourceType]));
        existing.lastSeenAt=nowIso;
        updatedKeywords++;
      }else{
        state.entries[keyword]={
          keyword,
          display,
          impressions,
          clicks,
          orders,
          revenue,
          sources:[ch],
          sourceTypes:sourceType?[sourceType]:[],
          lastSeenAt:nowIso,
        };
        addedKeywords++;
      }
      importedClicks+=clicks;
      importedOrders+=orders;
    }

    state.imports.unshift({
      hash:resolvedHash,
      filename:String(filename||'upload').slice(0,120),
      format,
      channel:ch,
      sourceType:sourceType||'search-query',
      rowCount:validRows.length,
      skipped,
      clicks:importedClicks,
      orders:importedOrders,
      importedAt:nowIso,
    });
    if(state.imports.length>30)state.imports=state.imports.slice(0,30);

    await persist();
    return {
      duplicate:false,
      format,
      addedKeywords,
      updatedKeywords,
      rowCount:validRows.length,
      skipped,
      importedClicks,
      importedOrders,
      summary:getSummarySync(),
    };
  }

  async function importFileBuffer(buf,{filename='',channel='all',force=false}={}){
    await ensureLoaded();
    if(!Buffer.isBuffer(buf))buf=Buffer.from(buf);
    const hash=createHash('sha256').update(buf).digest('hex');
    if(!force&&state.imports.some(imp=>imp.hash===hash)){
      return {
        duplicate:true,
        message:'이미 학습한 동일한 엑셀 파일입니다. (중복 누적 방지)',
        summary:getSummarySync(),
      };
    }
    const {format,rows:rawRows}=parseSpreadsheetBuffer(buf,filename);
    const extracted=extractStoreKeywordRows(rawRows);
    if(!extracted.rows.length){
      throw Error('유효한 검색어 실적 행을 찾지 못했습니다. (지오다노 단독어·숫자·홍보어 제외)');
    }
    return importKeywordRows(extracted.rows,{
      hash,
      filename,
      format,
      channel,
      sourceType:'search-query',
      skipped:extracted.skipped,
      force:true,
    });
  }

  async function clear(){
    await ensureLoaded();
    state={schema:'store-conversion-keywords/1',updatedAt:'',imports:[],entries:{}};
    if(dbFile)await unlink(dbFile).catch(()=>{});
    return getSummarySync();
  }

  function getSummarySync(){
    const list=Object.values(state.entries);
    const converted=list.filter(e=>(e.orders||0)>=1||(e.revenue||0)>=10000);
    const topKeywords=list
      .map(e=>({...e,...computeStoreKeywordBoost(e)}))
      .sort((a,b)=>b.boost-a.boost||b.orders-a.orders||b.clicks-a.clicks)
      .slice(0,20);
    return {
      totalKeywords:list.length,
      convertedKeywords:converted.length,
      importCount:state.imports.length,
      updatedAt:state.updatedAt,
      recentImports:state.imports.slice(0,5),
      topKeywords,
    };
  }

  async function getSummary(){
    await ensureLoaded();
    return getSummarySync();
  }

  async function getEntriesMap(){
    await ensureLoaded();
    return new Map(Object.entries(state.entries));
  }

  return {importFileBuffer,importKeywordRows,clear,getSummary,getEntriesMap};
}
