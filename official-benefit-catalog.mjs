import {desktopDirectory} from './desktop-downloads.mjs';
import {newProductStorage} from './new-product-research.mjs';
import {officialProductFingerprint,fetchOfficialDetailVersion,MAX_OFFICIAL_DETAIL_BYTES} from './benefit-updates.mjs';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {atomicWrite} from './atomic-file.mjs';
import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {load} from 'cheerio';import {launchHeadlessChromium} from './browser-connection.mjs';
import {parseProduct,styleFromDetail} from './product.mjs';import {officialSellingPoints,officialImageBenefitText} from './smartstore-selling-points.mjs';import {enrichOfficialProductFacts} from './apparel-product-facts.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
export function categoryPageUrl(url,page){const source=new URL(url),target=new URL('/main/exec.php',source);target.search=new URLSearchParams({exec_file:'skin_module/skin_ajax.php',obj_id:'prd_basic',_tmp_file_name:'shop/big_section.php',single_module:'prd_basic',striplayout:'1',module_page:String(page),document_url:url,cno1:source.searchParams.get('cno1')}).toString();return target.href;}
export const CATALOG_RULE='adult-official-benefits-1';
export function adultProduct(product){const text=[...(product.sourceCategory||[]),product.gender||'',product.rawName||''].join(' ');return !/JUNIOR|KIDS|BOYS|GIRLS|주니어|키즈|아동|여아|남아/i.test(text)&&/\bMEN\b|\bWOMEN\b|G-MOTION|남성|여성|성인|공용|UNISEX/i.test(text);}
export function sameOfficialProduct(a,b){try{const x=new URL(a),y=new URL(b);return x.origin==='https://www.giordano.co.kr'&&y.origin===x.origin&&x.pathname==='/shop/detail.php'&&y.pathname===x.pathname&&x.searchParams.get('pno')===y.searchParams.get('pno');}catch{return false;}}
export async function catalogImageSource(product,detailHash,{dataRoot=path.join(root,'data'),desktop,backgroundRoot}={}){
 if(!adultProduct(product))return null;
 let id;try{id=new URL(product.sourceUrl).searchParams.get('pno');}catch{return null;}
 desktop??=await desktopDirectory().catch(()=>null);
 const local=path.join(dataRoot,'official-benefit-catalog');
 const folders=product.gender==='여성'?['여성용','남성용']:['남성용','여성용'];
 backgroundRoot??=await newProductStorage(desktop);
 for(const directory of desktop?[...folders.map(name=>path.join(desktop,name)),local,backgroundRoot]:[local,backgroundRoot]){
 const files=[...(id&&/^[a-f0-9]{16,64}$/i.test(id)?[
  ...(/^[a-f0-9]{64}$/i.test(detailHash)?[path.join(directory,'registration',id,detailHash+'.json')]:[]),
  path.join(directory,'by-source',id+'.json')
 ]:[]),path.join(directory,'products',product.style+'.json')];
 for(const file of files)try{const record=JSON.parse(await readFile(file,'utf8'));if(record.rule===CATALOG_RULE&&record.style===product.style&&record.imageScanComplete===true&&record.detailHash===detailHash&&sameOfficialProduct(record.sourceUrl,product.sourceUrl)&&record.imageText?.trim())return record;}catch(e){if(directory===local&&e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;}
 }
 return null;
}
export async function saveRegistrationBenefits(product,{pageText,imageText,detailHash,desktop,signal}){
 const genderFolder=({'남성':'남성용','여성':'여성용'})[product.gender];
 if(!genderFolder||!adultProduct(product)||!/^\d{6}$/.test(product.style)||!sameOfficialProduct(product.sourceUrl,product.sourceUrl))return;
 const id=new URL(product.sourceUrl).searchParams.get('pno');
 if(!/^[a-f0-9]{16,64}$/i.test(id)||!/^[a-f0-9]{64}$/i.test(detailHash)||!imageText?.trim())return;
 const directory=path.join(desktop??await desktopDirectory(),genderFolder,'registration',id);
 const file=path.join(directory,detailHash+'.json');
 const points=officialSellingPoints([officialImageBenefitText(imageText),pageText].filter(Boolean).join('\n•\n'));
 const record={
  rule:CATALOG_RULE,style:product.style,rawName:product.rawName,gender:product.gender,
  sourceCategory:product.sourceCategory,sourceUrl:product.sourceUrl,detailUrl:product.images.detail,
  detailHash,pageText,pageHash:officialProductFingerprint(product,pageText),imageText,
  imageScanComplete:true,visualReview:false,points,
  status:points.length>=3?'automatic-source-reviewed':'needs-review'
 };
 const existing=await readFile(file,'utf8').then(JSON.parse).catch(error=>{
  if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;
 });
 if(JSON.stringify(existing&&{...existing,analyzedAt:undefined})===JSON.stringify(record))return;
 signal?.throwIfAborted();
 await atomic(file,{...record,analyzedAt:new Date().toISOString()});
}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function atomic(file,value){await atomicWrite(file,JSON.stringify(value,null,2));}
async function pool(items,count,fn){let cursor=0;await Promise.all(Array.from({length:count},async()=>{while(cursor<items.length){const i=cursor++;await fn(items[i],i);}}));}
let browserContext;
async function get(url){if(browserContext){if(new URL(url).pathname.endsWith('.php')&&!new URL(url).searchParams.has('exec_file')){const page=await browserContext.newPage();try{const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});if(!r?.ok())throw Error('공식몰 응답 '+r?.status());return Buffer.from(await page.content());}finally{await page.close();}}const r=await browserContext.request.get(url,{timeout:25000});if(!r.ok())throw Error('공식 이미지 응답 '+r.status());const b=await r.body();if(b.length>MAX_OFFICIAL_DETAIL_BYTES)throw Error('원본 용량 초과');return b;}const response=await fetch(url,{signal:AbortSignal.timeout(25000)});if(!response.ok)throw Error('공식몰 응답 '+response.status);const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>MAX_OFFICIAL_DETAIL_BYTES)throw Error('원본 용량 초과');return bytes;}
export async function runCatalog({dataRoot=path.join(root,'data'),catalogDir=path.join(dataRoot,'official-benefit-catalog'),imageWorkers=2,resume=false,refresh=false,imageDeadline=Infinity,onSourceCheck=async()=>{}}={}){
 const taskTemp=path.join(catalogDir,'runtime-temp');await mkdir(taskTemp,{recursive:true});const oldTemp=process.env.TEMP,oldTmp=process.env.TMP;process.env.TEMP=taskTemp;process.env.TMP=taskTemp;let browser;try{browser=await launchHeadlessChromium({args:['--disk-cache-size=104857600']});}finally{if(oldTemp===undefined)delete process.env.TEMP;else process.env.TEMP=oldTemp;if(oldTmp===undefined)delete process.env.TMP;else process.env.TMP=oldTmp;}browserContext=await browser.newContext();await browserContext.route('**/*',route=>['image','font','media'].includes(route.request().resourceType())?route.abort():route.continue());
 const dir=catalogDir,productsDir=path.join(dir,'products'),bySource=path.join(dir,'by-source'),sources=path.join(dir,'sources');await mkdir(productsDir,{recursive:true});await mkdir(bySource,{recursive:true});await mkdir(sources,{recursive:true});
 const status={rule:CATALOG_RULE,startedAt:new Date().toISOString(),phase:'discover',scope:'성인 남성·여성·G-MOTION, 주니어 제외',categories:[],discovered:0,sourceComplete:0,imageComplete:0,withThreeOrFour:0,needsReview:0,excludedJunior:0,errors:[]};
 let savedQueue,savedProgress;if(resume){savedQueue=JSON.parse(await readFile(path.join(dir,'queue.json'),'utf8'));savedProgress=JSON.parse(await readFile(path.join(dir,'progress.json'),'utf8'));status.categories=savedProgress.categories;status.startedAt=savedProgress.startedAt;status.resumedAt=new Date().toISOString();}
 const checkpoint=()=>atomic(path.join(dir,'progress.json'),{...status,updatedAt:new Date().toISOString()});await checkpoint();
 const queue=new Map((savedQueue||[]).map(item=>[item.pno,item]));
 const currentNewListing=new Set();
 const discoveryState=await readFile(path.join(dir,'website-check.json'),'utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT')throw e;return null;});
 if(!resume||refresh)for(const category of [{id:'2756',name:'남성 맨투맨/후드'},{id:'1131',name:'여성 맨투맨/후드'},{id:'2375',name:'성인 신상품'},{id:'1093',name:'남성 ALL'},{id:'1094',name:'여성 ALL'},{id:'1378',name:'성인 G-MOTION'},{id:'2208',name:'아울렛'}]){
  const url='https://www.giordano.co.kr/shop/big_section.php?cno1='+category.id;
  try{const first=(await get(url)).toString('utf8'),$=load(first);if(/Request Rejected/i.test($('title').text()))throw Error('사이트 접근 제한');const pages=Number($('.more_count .total').first().text())||1,declared=Number($('.total').first().text().replace(/\D/g,''));const record={...category,url,declared,pages,pagesRead:0};status.categories.push(record);
   await pool(Array.from({length:pages},(_,i)=>i+1),2,async page=>{try{const html=page===1?first:JSON.parse((await get(categoryPageUrl(url,page))).toString('utf8')).content;if(typeof html!=='string')throw Error('공식몰 더보기 상품 목록 응답을 확인해 주세요.');const p=load(html);if(/Request Rejected/i.test(p('title').text()))throw Error('사이트 접근 제한');await writeFile(path.join(sources,'category-'+category.id+'-'+page+'.html'),html);for(const a of p('a[href*="detail.php?pno="]').toArray()){const u=new URL(p(a).attr('href'),url);if(u.origin!=='https://www.giordano.co.kr')continue;const id=u.searchParams.get('pno');if(!/^[a-f0-9]{16,64}$/i.test(id||''))continue;if(category.id==='2375')currentNewListing.add(id);const detail='https://www.giordano.co.kr/shop/detail.php?pno='+id+'&ctype=1';const item=queue.get(id)||{pno:id,sourceUrl:detail,categories:[]};if(!item.categories.includes(category.name))item.categories.push(category.name);queue.set(id,item);}record.pagesRead++;}catch(e){status.errors.push({stage:'category',url:url+'&page='+page,error:e.message});}});status.discovered=queue.size;await checkpoint();console.log(JSON.stringify({phase:'discover',category:category.name,unique:queue.size}));
  }catch(e){status.categories.push({...category,url,error:e.message});status.errors.push({stage:'category',url,error:e.message});await checkpoint();}
 }
 status.discovered=queue.size;await atomic(path.join(dir,'queue.json'),[...queue.values()]);status.phase='sources';await checkpoint();const records=new Map();
 await pool([...queue.values()],3,async item=>{try{
  const cached=await readFile(path.join(bySource,item.pno+'.json'),'utf8').then(JSON.parse).catch(()=>null);
  if(!refresh&&cached?.rule===CATALOG_RULE&&sameOfficialProduct(cached.sourceUrl,item.sourceUrl)&&cached.folder?.endsWith(item.pno)){
   if(!adultProduct(cached)){status.excludedJunior++;return;}
   let valid=!cached.detailHash||(cached.restoredFromSnapshot===true&&cached.imageScanComplete===true&&/^[a-f0-9]{64}$/i.test(cached.detailHash)&&!!cached.imageText?.trim());try{if(cached.detailHash&&!valid)valid=sha(await readFile(path.join(cached.folder,'detail.jpg')))===cached.detailHash;}catch{}
   if(valid){records.set(item.pno,cached);status.sourceComplete++;return;}
  }

  const html=(await get(item.sourceUrl)).toString('utf8'),$=load(html);if(/Request Rejected/i.test($('title').text()))throw Error('사이트 접근 제한');const style=styleFromDetail(html),product=parseProduct(html,item.sourceUrl,style);if(!adultProduct(product)){status.excludedJunior++;return;}
  const folder=path.join(sources,item.pno);await mkdir(folder,{recursive:true});await writeFile(path.join(folder,'official.html'),html);const pageText=$('.prd_detail_content_gio').first().text().trim();const previous=await readFile(path.join(bySource,item.pno+'.json'),'utf8').then(JSON.parse).catch(()=>null);const base={...product,officialDescription:pageText};await writeFile(path.join(folder,'product.json'),JSON.stringify(base,null,2));let detailHash=null,detailValidators=null;if(product.images.detail){let localImageAvailable=false;try{localImageAvailable=sha(await readFile(path.join(folder,'detail.jpg')))===previous?.detailHash;}catch{}const version=await fetchOfficialDetailVersion(product.images.detail,previous,async(address,headers)=>{const response=await browserContext.request.get(address,{headers,timeout:25000});try{return {status:response.status(),headers:response.headers(),bytes:response.status()===200?await response.body():null};}finally{await response.dispose();}},{localImageAvailable});detailHash=version.detailHash;detailValidators=version.detailValidators;
   // Replace the directory entry so a reused original linked from another record stays intact.
   if(version.bytes)await atomicWrite(path.join(folder,'detail.jpg'),version.bytes);
  }
  const unchanged=previous?.rule===CATALOG_RULE&&previous?.detailHash===detailHash&&sameOfficialProduct(previous.sourceUrl,item.sourceUrl);
  const record={rule:CATALOG_RULE,newProductVerified:discoveryState?.discoveryBaselineVersion===2&&currentNewListing.has(item.pno),style,rawName:product.rawName,gender:product.gender,sourceCategory:product.sourceCategory,sourceUrl:item.sourceUrl,detailUrl:product.images.detail||null,detailHash,detailValidators,detailImageVerified:!!detailHash,pageHash:officialProductFingerprint(product,pageText),pageText,imageText:unchanged?previous.imageText||'':'',imageScanComplete:unchanged&&previous.imageScanComplete===true,observedAt:new Date().toISOString(),points:officialSellingPoints([unchanged?officialImageBenefitText(previous.imageText):'',pageText].filter(Boolean).join('\n•\n')),folder};record.status=record.points.length>=3?'official-text-ready':'needs-review';records.set(item.pno,record);await atomic(path.join(bySource,item.pno+'.json'),record);status.sourceComplete++;if(status.sourceComplete%25===0){console.log(JSON.stringify({phase:'sources',done:status.sourceComplete,total:queue.size}));await checkpoint();}
 }catch(e){if(e.code==='JUNIOR_PRODUCT'){status.excludedJunior++;return;}status.errors.push({stage:'product',url:item.sourceUrl,error:e.message});}});
 await browser.close();browserContext=null;if(refresh)await onSourceCheck([...records.values()],status);status.phase='images';await checkpoint();console.log(JSON.stringify({phase:'images',products:records.size}));
 const imageJobs=new Map();for(const r of records.values())if(r.imageScanComplete&&r.detailHash)imageJobs.set(r.detailHash,Promise.resolve(r.imageText));
 let deferred=0;await pool([...records.values()],imageWorkers,async record=>{if(Date.now()>=(typeof imageDeadline==='function'?imageDeadline():imageDeadline)&&!record.imageScanComplete){deferred++;return;}try{
  if(record.detailHash&&!record.imageScanComplete){const product=JSON.parse(await readFile(path.join(record.folder,'product.json'),'utf8'));let job=imageJobs.get(record.detailHash);if(!job){job=enrichOfficialProductFacts(product,record.folder,{dataRoot}).then(p=>p.researchFacts.text);imageJobs.set(record.detailHash,job);}record.imageText=await job;record.imageScanComplete=!!record.imageText?.trim();}
  const source=[officialImageBenefitText(record.imageText),record.pageText].filter(Boolean).join('\n•\n');record.points=officialSellingPoints(source);record.status=record.points.length>=3?'automatic-source-reviewed':'needs-review';record.visualReview=false;record.analyzedAt=new Date().toISOString();await atomic(path.join(bySource,new URL(record.sourceUrl).searchParams.get('pno')+'.json'),record);if(record.imageScanComplete)status.imageComplete++;if(record.points.length>=3)status.withThreeOrFour++;else status.needsReview++;
 }catch(e){record.status='needs-review';record.error=e.message;status.needsReview++;status.errors.push({stage:'image',style:record.style,error:e.message});await atomic(path.join(bySource,new URL(record.sourceUrl).searchParams.get('pno')+'.json'),record);}
 if((status.imageComplete+status.needsReview)%10===0){console.log(JSON.stringify({phase:'images',done:status.imageComplete,total:records.size,threeOrFour:status.withThreeOrFour,needsReview:status.needsReview}));await checkpoint();await report();}});
 async function report(){const rows=[...records.values()].sort((a,b)=>a.style.localeCompare(b.style));await atomic(path.join(dir,'index.json'),{rule:CATALOG_RULE,...status,products:rows.map(({folder,imageText,pageText,...r})=>r)});const rowsHtml=rows.map(r=>'<tr data-search="'+escape([r.style,r.rawName,...r.points.map(p=>p.title)].join(' '))+'"><td>'+escape(r.style)+'</td><td><a href="'+escape(r.sourceUrl)+'">'+escape(r.rawName)+'</a></td><td>'+escape(r.points.length>=3?'자동 분석 · '+r.points.length+'개':'추가 확인 필요')+'</td><td>'+r.points.map(p=>'<p><b>'+escape(p.title)+'</b><br>'+escape(p.description)+'<details><summary>공식 근거</summary>'+escape(p.evidence)+'</details></p>').join('')+'</td></tr>').join('');await writeFile(path.join(dir,'index.html'),'<!doctype html><meta charset="utf-8"><title>지오다노 성인 상품 소구점 조사</title><style>body{font:16px/1.7 "Malgun Gothic",sans-serif;background:#faf7f1;color:#111;margin:32px}table{width:100%;border-collapse:collapse;background:#fff}td,th{border:1px solid #78867b;padding:14px;vertical-align:top}input{font:inherit;width:70%;padding:12px;margin:18px 0}a{color:#175437}small{display:block}details{font-size:13px;color:#37463a}p{margin:0 0 18px}</style><h1>지오다노 성인 상품 소구점 조사</h1><p>주니어 제외 · 공식 본문과 이미지 OCR 분석 · 사람이 모든 이미지를 직접 검증한 자료는 아닙니다. 신상품은 현재 원본을 새로 확인하며 다른 상품의 특징을 그대로 복사하지 않습니다.</p><p>본문 '+status.sourceComplete+'개 · 이미지 '+status.imageComplete+'개 · 3~4개 정리 '+status.withThreeOrFour+'개 · 추가 확인 '+status.needsReview+'개</p><input id="q" placeholder="품번·상품명·소구점 검색"><table><thead><tr><th>품번</th><th>공식 상품명</th><th>상태</th><th>소구점·근거</th></tr></thead><tbody>'+rowsHtml+'</tbody></table><script>q.oninput=()=>document.querySelectorAll("tbody tr").forEach(r=>r.hidden=!r.dataset.search.toLowerCase().includes(q.value.toLowerCase()))</script>');}
 status.phase=deferred?'paused-for-refresh':'complete';status.finishedAt=new Date().toISOString();status.deferred=deferred;await checkpoint();await report();console.log(JSON.stringify(status));return status;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await runCatalog({resume:process.argv.includes('--resume'),imageWorkers:Math.max(1,Math.min(3,Number(process.env.BENEFIT_IMAGE_WORKERS)||2))});
