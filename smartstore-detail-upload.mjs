export function smartstorePartLayout(parts,index){
 if(parts?.mode==='native-blocks'&&parts?.bannerLink?.index===index)return 'fit';
 return 'extend';
}
export function smartstoreMediaOrder(parts){
 if(!Array.isArray(parts.files)||!parts.files.length)throw Error('첨부할 상세이미지가 없습니다.');
 const include=parts.includeVideo!==false,index=parts.videoAfterIndex??0;
 if(include&&(!Number.isInteger(index)||index<0||index>=parts.files.length))throw Error('브랜드 영상 삽입 위치를 확인해 주세요.');
 return parts.files.flatMap((_,i)=>include&&i===index?['image','video']:['image']);
}
import {requireBrandVideo,BRAND_VIDEO_HEADING_HEIGHT} from './smartstore-brand-video.mjs';
import {insertNativeBrandVideo,assertNativeVideoToolbar,nativeVideoIdentity} from './smartstore-native-video.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {STORE_BANNER_URL} from './smartstore-store-banner.mjs';
import {normalizeSmartstoreProductLink} from './smartstore-product-link.mjs';
import {isSmartstoreDetailEditUrl,waitForSmartstoreScope} from './smartstore-detail-only.mjs';
import {bindSmartstoreDraft} from './smartstore-upload-recovery.mjs';
import {normalizeSeoTextForCompare,buildSmartstoreSeoRichHtml} from './smartstore-seo-text.mjs';
export async function waitForSmartstoreEditorInput(editor,{check=()=>{},timeout=30000}={}){
 check();
 const raw=editor?.__rawPage||editor;
 if(!raw||typeof raw.frames!=='function'){
  await editor.locator('iframe[id^="input_buffer"]').waitFor({state:'attached',timeout});
  await editor.locator('.se-component.se-text .se-text-paragraph').filter({visible:true}).first().waitFor({state:'visible',timeout});
  check();
  return;
 }
 const deadline=Date.now()+timeout;
 while(Date.now()<deadline){
  check();
  if(raw.isClosed?.())throw Error('상세 편집기 창이 닫혔습니다.');
  for(const frame of raw.frames()){
   if(frame.isDetached?.())continue;
   const ready=await frame.evaluate(()=>{
    if(!document.querySelector('iframe[id^="input_buffer"]'))return false;
    return [...document.querySelectorAll('.se-component.se-text .se-text-paragraph')].some(p=>{
     const r=p.getBoundingClientRect();return r.width>0&&r.height>0;
    });
   }).catch(()=>false);
   if(ready){
    raw.__smartstoreContentFrame=frame;
    check();
    return;
   }
  }
  await new Promise(r=>setTimeout(r,200));
 }
 throw Error('상세 편집기 입력 준비(input_buffer)를 30초 내에 확인하지 못했습니다.');
}
export async function focusSmartstoreEditorInput(editor,{check=()=>{}}={}){
 check();
 // ONE's visible SVG caret sits above the paragraph and receives its pointer
 // events. Click through that layer, then verify ONE owns keyboard focus.
 await editor.locator('.se-component.se-text .se-text-paragraph').filter({visible:true}).last().click({force:true});
 // After attaching a photo, ONE can move its caret while leaving browser
 // focus on body. Focus its existing input buffer before sending any keys.
 if(!await editor.evaluate(()=>document.activeElement?.id?.startsWith('input_buffer')))await editor.locator('iframe[id^="input_buffer"]').focus();
 await editor.waitForFunction(()=>document.activeElement?.id?.startsWith('input_buffer'),null,{timeout:5000});
 check();
}
export async function attachSmartstorePhoto(editor,file,{check=()=>{},onSubmit=()=>{},timeout=15000}={}){
 const picker=editor.getByRole('dialog').filter({hasText:'내 사진 불러오기'}).filter({visible:true});
 const activePicker=picker.and(editor.locator(':not(.in-remove, .ng-leave)'));
 let chooser=null,clickedPicker=false,toolbarAttempts=0,nextToolbarAttempt=0;
 const capture=value=>{chooser=value;};
 editor.on('filechooser',capture);
 try{
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){
   check();
   if(chooser){onSubmit();await chooser.setFiles(file,{timeout:60000});check();return;}
   const count=await activePicker.count();
   if(count>1)throw Error('사진 선택 창을 한 곳으로 확인하지 못했습니다.');
   if(count===1){
    if(!clickedPicker){await activePicker.getByRole('button',{name:'내 사진',exact:true}).click({timeout:3000});clickedPicker=true;}
   // ONE keeps a closing dialog visible during its fade-out. Wait for it
   // before opening another one, and never send a file to that old dialog.
   }else if(!clickedPicker&&toolbarAttempts<3&&Date.now()>=nextToolbarAttempt&&!await picker.count()){
    toolbarAttempts++;nextToolbarAttempt=Date.now()+1500;
    await editor.locator('button[data-group="documentToolbar"][data-name="image"]').click({timeout:3000});
   }
   await new Promise(resolve=>setTimeout(resolve,50));
  }
  throw Object.assign(Error('현재 사진 선택 창의 내 사진 버튼과 파일 선택기를 확인하지 못했습니다.'),{code:'SMARTSTORE_UI_DELAY'});
 }finally{editor.off('filechooser',capture);}
}
export async function openSmartstoreEditor(page,{check=()=>{}}={}){
 check();
 const scope=await waitForSmartstoreScope(page);
 const rawPage=scope.__rawPage||scope;
 // Reuse ONE's named window: Chrome does not emit a new popup event for it.
 const context=scope.context?.();
 if(context){
  const editors=context.pages().filter(p=>!p.isClosed()&&/^https:\/\/sell\.smartstore\.naver\.com\/(?:#\/)?editor(?:\?|$)/.test(p.url()));
  const linked=[];for(const editor of editors)if(await editor.opener()===rawPage)linked.push(editor);
  const forms=[...new Set(context.pages().filter(p=>!p.isClosed()&&/\/(?:#\/)?products\/(?:edit|copy)\/\d+/.test(p.url())).map(p=>p.url()))];
  const existing=linked.length===1?linked[0]:!linked.length&&editors.length===1&&forms.length===1&&forms[0]===scope.url()?editors[0]:null;
  if(existing){check();await existing.bringToFront();return waitForSmartstoreScope(existing,{timeout:20000});}
  if(editors.length)throw Error('상세 편집기의 상품 연결이 불명확합니다. 사용할 상품과 편집기 한 개를 남겨 주세요.');
 }
 const input=scope.locator('button[data-nclicks-code="descrip.sebtn"]');
 if(!await input.isVisible()){
  const heading=scope.getByRole('button',{name:/^상세설명/});
  if(await heading.isVisible())await heading.click();
 }
 // ONE can rebuild/disable the launch button while applying its document to the form.
 await input.waitFor({state:'visible',timeout:30000});check();
 const [editor]=await Promise.all([scope.waitForEvent('popup',{timeout:45000}),input.click({timeout:30000})]);
 await editor.bringToFront();return waitForSmartstoreScope(editor,{timeout:20000});
}
async function findSafeVerticalSplitPoints(png,top,bottom,maxPartHeight){
 const total=bottom-top;
 if(!Number.isInteger(maxPartHeight)||maxPartHeight<1200||total<=maxPartHeight)return [];
 const sampleW=215;
 const raw=await sharp(png,{limitInputPixels:false})
  .extract({left:0,top,width:860,height:total})
  .resize({width:sampleW,height:total,fit:'fill',kernel:'nearest'})
  .greyscale()
  .raw()
  .toBuffer();
 const isSafeRow=new Uint8Array(total);
 const rowSpread=new Uint8Array(total);
 for(let y=0;y<total;y++){
  const off=y*sampleW;
  let min=255,max=0,sum=0;
  for(let x=0;x<sampleW;x++){
   const v=raw[off+x];
   if(v<min)min=v;
   if(v>max)max=v;
   sum+=v;
  }
  const spread=max-min;
  const avg=sum/sampleW;
  rowSpread[y]=spread;
  // 흰색·아이보리·연회색 여백 또는 완전 단색 행만 안전 절단 후보로 인정 (표·글자·사진 보호)
  if((spread<=8&&avg>=235)||spread<=3){
   isSafeRow[y]=1;
  }
 }
 // 연속 안전 행 띠(band) 목록 추출
 const bands=[];
 let y=0;
 while(y<total){
  if(!isSafeRow[y]){y++;continue;}
  const start=y;
  while(y<total&&isSafeRow[y])y++;
  const len=y-start;
  if(len>=8){
   bands.push({start,end:y,len,mid:Math.floor((start+y)/2)});
  }
 }
 const splits=[];
 let cursor=0;
 while(total-cursor>maxPartHeight){
  const minCut=cursor+Math.floor(maxPartHeight*0.42);
  const maxCut=Math.min(cursor+maxPartHeight,total-600);
  if(maxCut<=minCut)break;
  // 가능한 한 maxCut에 가까우면서 두께가 넉넉한(>=20px 우선) 여백 띠의 정중앙 선택
  const inRange=bands.filter(b=>b.mid>=minCut&&b.mid<=maxCut);
  let chosen=null;
  const thick=inRange.filter(b=>b.len>=20);
  if(thick.length){
   chosen=thick[thick.length-1].mid;
  }else if(inRange.length){
   chosen=inRange[inRange.length-1].mid;
  }else{
   // 띠가 없으면 maxCut 부근에서 행 편차가 가장 작은 줄 선택
   let bestY=maxCut,bestScore=999;
   const scanFrom=Math.max(minCut,maxCut-800);
   for(let sy=maxCut;sy>=scanFrom;sy--){
    if(rowSpread[sy]<bestScore){
     bestScore=rowSpread[sy];
     bestY=sy;
     if(bestScore<=2)break;
    }
   }
   chosen=bestY;
  }
  if(!chosen||chosen<=cursor)break;
  splits.push(top+chosen);
  cursor=chosen;
 }
 return splits;
}

export async function smartstoreUploadParts(png,folder,brandFile,{includeVideo=false,dataRoot,partsCacheRoot,log=()=>{},videoOptions,brandIntroHeight,videoAfterTop,footerTop,bannerTop,officialTop,maxPartHeight=0,signal}={}){
 signal?.throwIfAborted();
 const video=includeVideo?await requireBrandVideo(dataRoot,videoOptions):null;
 const pngBytes=await readFile(png);
 const meta=await sharp(pngBytes,{limitInputPixels:false}).metadata();
 const hasVideoSplit=includeVideo||Number.isInteger(videoAfterTop);
 const brand=hasVideoSplit&&videoAfterTop===undefined&&brandIntroHeight===undefined?await sharp(brandFile).metadata():null;
 const firstHeight=hasVideoSplit?(videoAfterTop??(brandIntroHeight??Math.round(meta.width*brand.height/brand.width))+BRAND_VIDEO_HEADING_HEIGHT):0;
 if(meta.width!==860||meta.height<=firstHeight)throw Error('상세페이지 이미지 크기를 확인해 주세요.');
 if(footerTop!==undefined&&(!Number.isInteger(footerTop)||footerTop<firstHeight||footerTop>=meta.height))throw Error('구매 혜택부터 하단까지의 이미지 구간을 확인해 주세요.');
 if(bannerTop!==undefined&&(!Number.isInteger(bannerTop)||footerTop===undefined||bannerTop<firstHeight||bannerTop>=footerTop))throw Error('하단 안내 위 배너 이미지 구간을 확인해 주세요.');
 if(hasVideoSplit&&(!Number.isInteger(firstHeight)||firstHeight<=0))throw Error('브랜드 영상 삽입 위치를 확인해 주세요.');
 if(officialTop!==undefined&&(!Number.isInteger(officialTop)||officialTop<=0||(hasVideoSplit&&videoAfterTop===undefined&&officialTop<=firstHeight)||officialTop>=(bannerTop??footerTop??meta.height)))throw Error('공식 디테일부터 INFORMATION까지의 이미지 구간을 확인해 주세요.');
 // Content-addressed sections survive a new collection/output folder. Check the
 // cache before scanning split points so cache hits skip full PNG decoding.
 const dest=partsCacheRoot||path.join(folder,'smartstore-upload');await mkdir(dest,{recursive:true});
 const baseBoundaries=[...new Set([0,...(hasVideoSplit?[firstHeight]:[]),officialTop,bannerTop,footerTop,meta.height].filter(Number.isInteger))].sort((a,b)=>a-b);
 const baseDigest=createHash('sha256').update(pngBytes).update(JSON.stringify({rule:'semantic-sections-aida-5',maxPartHeight,baseBoundaries})).digest('hex').slice(0,16);
 const fastCacheFile=path.join(dest,baseDigest+'-fast.json');
 let fastCached;try{fastCached=JSON.parse(await readFile(fastCacheFile,'utf8'));}catch{}
 if(Array.isArray(fastCached?.boundaries)&&Array.isArray(fastCached?.files)&&fastCached.files.length===fastCached.boundaries.length-1){
  let allHit=true;
  const hitParts=[];let hitBannerLink=null,hitFooterIndex;
  for(let index=0;index<fastCached.files.length;index++){
   signal?.throwIfAborted();
   const rec=fastCached.files[index];
   const file=path.join(dest,rec?.name||'');
   if(!rec?.name||!rec?.sha256){allHit=false;break;}
   try{
    const stored=await readFile(file);
    if(createHash('sha256').update(stored).digest('hex')!==rec.sha256){allHit=false;break;}
   }catch{allHit=false;break;}
   hitParts.push(file);
   const top=fastCached.boundaries[index];
   if(top===footerTop)hitFooterIndex=index;
   if(top===bannerTop)hitBannerLink={index,file,url:STORE_BANNER_URL};
  }
  if(allHit){
   log('업로드용 상세 '+hitParts.length+'장 준비 · 원본 일치 재사용 '+hitParts.length+'장');
   return {files:hitParts,reusedCount:hitParts.length,bannerLink:hitBannerLink,footerIndex:hitFooterIndex,officialIndex:fastCached.boundaries.indexOf(officialTop),videoAfterIndex:hasVideoSplit?fastCached.boundaries.indexOf(firstHeight)-1:null,video:video?{file:video.file,sha256:video.sha256}:null,includeVideo,dataRoot,videoOptions,hash:fastCached.digest||baseDigest};
  }
 }
 const expanded=[0];
 for(let i=0;i<baseBoundaries.length-1;i++){
  const segTop=baseBoundaries[i],segBottom=baseBoundaries[i+1];
  if(maxPartHeight>=1200&&segBottom-segTop>maxPartHeight){
   signal?.throwIfAborted();
   const extraSplits=await findSafeVerticalSplitPoints(pngBytes,segTop,segBottom,maxPartHeight);
   for(const s of extraSplits)expanded.push(s);
  }
  expanded.push(segBottom);
 }
 const boundaries=[...new Set(expanded)].sort((a,b)=>a-b);
 const digest=createHash('sha256').update(pngBytes).update(JSON.stringify({rule:'semantic-sections-aida-4',maxPartHeight,boundaries})).digest('hex').slice(0,16);
 const cacheFile=path.join(dest,digest+'-parts.json');
 let cached;try{cached=JSON.parse(await readFile(cacheFile,'utf8'));}catch{}
 const totalParts=boundaries.length-1;
 const results=new Array(totalParts);
 // Decode/extract parts with bounded parallelism (4 workers) + lossless level 2
 const concurrency=Math.min(4,Math.max(1,totalParts));
 let nextIdx=0;
 await Promise.all(Array.from({length:concurrency},async()=>{
  while(true){
   const index=nextIdx++;
   if(index>=totalParts)return;
   signal?.throwIfAborted();
   const top=boundaries[index],height=boundaries[index+1]-top;
   const file=path.join(dest,digest+'-'+String(index).padStart(2,'0')+'.png');
   let bytes,reused=false;
   const record=cached?.files?.[index];
   if(record?.name===path.basename(file))try{const stored=await readFile(file);if(createHash('sha256').update(stored).digest('hex')===record.sha256){bytes=stored;reused=true;}}catch{}
   bytes||=await sharp(pngBytes,{limitInputPixels:false}).extract({left:0,top,width:860,height}).png({compressionLevel:2}).toBuffer();
   if(bytes.length>19000000){bytes=await sharp(bytes,{limitInputPixels:false}).png({compressionLevel:9,adaptiveFiltering:true}).toBuffer();reused=false;}
   if(bytes.length>19000000)throw Error('상세 구간 한 장의 업로드 용량을 초과했습니다. 원본과 표를 유지하기 위해 중간 분할하지 않았습니다.');
   const sha256=createHash('sha256').update(bytes).digest('hex');
   signal?.throwIfAborted();
   if(!reused)await writeFile(file,bytes);
   results[index]={file,reused,record:{name:path.basename(file),sha256},top};
  }
 }));
 const parts=[];let bannerLink=null,footerIndex,reusedCount=0;const records=[];
 for(let index=0;index<results.length;index++){
  const r=results[index];
  records.push(r.record);
  if(r.reused)reusedCount++;
  parts.push(r.file);
  if(r.top===footerTop)footerIndex=index;
  if(r.top===bannerTop)bannerLink={index,file:r.file,url:STORE_BANNER_URL};
 }
 await Promise.all([
  writeFile(cacheFile,JSON.stringify({files:records})),
  writeFile(fastCacheFile,JSON.stringify({digest,boundaries,files:records})),
 ]);
 log('업로드용 상세 '+parts.length+'장 준비 · 원본 일치 재사용 '+reusedCount+'장');
 return {files:parts,reusedCount,bannerLink,footerIndex,officialIndex:boundaries.indexOf(officialTop),videoAfterIndex:hasVideoSplit?boundaries.indexOf(firstHeight)-1:null,video:video?{file:video.file,sha256:video.sha256}:null,includeVideo,dataRoot,videoOptions,hash:digest};
}
function normalizeUploadFileName(name){
 return typeof name==='string'?name.normalize('NFC'):null;
}
async function readImageFileName(image){
 return image.evaluate(node=>{
  const component=node.closest('.se-component.se-image');
  if(!component)return {name:null,reason:'missing-component',imgCount:0,src:node.src||''};
  const imgs=[...component.querySelectorAll('img')];
  const hostedImgs=imgs.filter(n=>/^https:\/\//.test(n.src||''));
  const target=imgs.length===1?node:hostedImgs.length===1&&hostedImgs[0]===node?node:null;
  if(!target)return {name:null,reason:'multi-img',imgCount:imgs.length,hostedCount:hostedImgs.length,src:node.src||''};
  if(!/^https:\/\//.test(target.src||''))return {name:null,reason:'unhosted-src',imgCount:imgs.length,src:target.src||''};
  try{
   return {name:decodeURIComponent(new URL(target.src).pathname.split('/').at(-1)),reason:'ok',imgCount:imgs.length,src:target.src};
  }catch{
   return {name:null,reason:'invalid-url',imgCount:imgs.length,src:target.src||''};
  }
 });
}
async function imageForLink(editor, link) {
 const expected=normalizeUploadFileName(path.basename(link.file));
 const allImages=editor.locator('.se-component.se-image img');
 const totalCount=await allImages.count();
 let observedAtIndex=null;
 if(Number.isInteger(link.index)&&link.index>=0&&link.index<totalCount){
  const candidate=allImages.nth(link.index);
  await candidate.scrollIntoViewIfNeeded().catch(()=>{});
  let info=await readImageFileName(candidate).catch(()=>({name:null,reason:'eval-error',imgCount:0,src:''}));
  if(info.reason==='unhosted-src'){
   await editor.waitForFunction(i=>/^https:\/\//.test(document.querySelectorAll('.se-component.se-image img')[i]?.src||''),link.index,{timeout:3000}).catch(()=>{});
   info=await readImageFileName(candidate).catch(()=>info);
  }
  observedAtIndex=info;
  if(normalizeUploadFileName(info.name)===expected)return candidate;
 }
 // 고정 순번이 밀렸거나 보조 img가 낀 경우, 문서 전체에서 파일명이 정확히 1장 유일 일치하는 이미지만 안전하게 복구한다.
 const scanned=await editor.locator('.se-component.se-image').evaluateAll((comps,targetName)=>{
  const norm=s=>typeof s==='string'?s.normalize('NFC'):'';
  const matches=[],summary=[];
  comps.forEach((comp,compIndex)=>{
   const imgs=[...comp.querySelectorAll('img')];
   const hosted=imgs.filter(n=>/^https:\/\//.test(n.src||''));
   const names=hosted.map(n=>{try{return decodeURIComponent(new URL(n.src).pathname.split('/').at(-1));}catch{return '';}}).filter(Boolean);
   summary.push(`#${compIndex}(img:${imgs.length},${names.join('|')||'unhosted'})`);
   const matched=hosted.filter(n=>{try{return norm(decodeURIComponent(new URL(n.src).pathname.split('/').at(-1)))===targetName;}catch{return false;}});
   if(matched.length===1&&hosted.length===1){
    const allImgs=[...document.querySelectorAll('.se-component.se-image img')];
    const flatIndex=allImgs.indexOf(matched[0]);
    if(flatIndex>=0)matches.push({compIndex,flatIndex});
   }
  });
  return {matches,summary:summary.slice(0,25)};
 },expected).catch(()=>({matches:[],summary:[]}));
 if(scanned.matches.length===1){
  const matchedImage=allImages.nth(scanned.matches[0].flatIndex);
  await matchedImage.scrollIntoViewIfNeeded().catch(()=>{});
  return matchedImage;
 }
 const detail=`기대=${expected} (index ${link.index}/${totalCount}), 실제=${observedAtIndex?.name||observedAtIndex?.reason||'none'}, 일치=${scanned.matches.length}건`;
 throw Error('연결할 사진의 파일명 또는 순서가 다릅니다. ['+detail+']');
}

async function openImageLinkInput(editor,image,check){
 await selectSmartstoreImage(editor,image,{check});
 check();
 const toolbar=editor.locator('button[data-name="image-link"]').filter({visible:true});
 await toolbar.click();
 const input=editor.locator('input[type="url"],input[placeholder*="URL"],input[placeholder*="주소"],input[placeholder*="http"]').filter({visible:true});
 await input.waitFor({state:'visible',timeout:5000});
 if(await input.count()!==1)throw Error('사진 링크 주소 입력란을 한 곳으로 확인하지 못했습니다.');
 return {input,toolbar};
}

async function submitImageLink(editor,image,url,check){
 const {input}=await openImageLinkInput(editor,image,check);
 check();await input.fill(url);
  // ONE uses an icon-only check button immediately to the right of this input.
  // Resolve it inside the input's row rather than another dialog's Apply button.
  const buttonIndex=await input.evaluate(n=>{
   const controls=[...document.querySelectorAll('button,[role="button"]')],r=n.getBoundingClientRect();
   for(let scope=n.parentElement,depth=0;scope&&depth<4;scope=scope.parentElement,depth++){
    const nearby=[...scope.querySelectorAll('button,[role="button"]')].filter(b=>{
     const s=b.getBoundingClientRect();return s.width>0&&s.height>0&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&s.left>=r.right-3&&s.left-r.right<120&&Math.abs((s.top+s.bottom-r.top-r.bottom)/2)<Math.max(20,r.height);
    });
    const checks=nearby.filter(b=>/적용|확인|완료|apply|confirm|check/i.test([b.textContent,b.getAttribute('aria-label'),b.title,b.className,b.getAttribute('data-name'),...[...b.querySelectorAll('[class]')].map(e=>e.getAttribute('class'))].join(' ')));
    if(checks.length===1)return controls.indexOf(checks[0]);
    if(nearby.length===1)return controls.indexOf(nearby[0]);
    if(nearby.length>1)return -1;
   }
   return -1;
  });
  if(buttonIndex<0)throw Error('링크 주소 오른쪽 체크 버튼을 확인하지 못했습니다.');
  check();await editor.locator('button,[role="button"]').nth(buttonIndex).click();
}

export async function applySmartstoreBannerLink(editor,parts,{check=()=>{},log=()=>{}}={}){
 const link=parts.bannerLink;if(!link)return;
 if(link.url!==STORE_BANNER_URL||!Number.isInteger(link.index)||parts.files[link.index]!==link.file)throw Error('배너 이미지와 연결 주소를 확인해 주세요.');
 try{
  check();const image=await imageForLink(editor,link);
  if(await image.evaluate((n,url)=>n.closest('a')?.href===url,link.url)){parts.bannerLinkSubmitted=true;return;}
  await submitImageLink(editor,image,link.url,check);
  parts.bannerLinkSubmitted=true;
 }catch(error){throw Error('배너 링크 연결 확인 실패: '+error.message);}
 check();log('배너 주소 입력·오른쪽 체크 완료 · 링크 검증 대기 없이 문서 너비 배치 처리 계속');
}

async function assertLinkedPhotoBytes(link){
 const current=createHash('sha256').update(await readFile(link.file)).digest('hex');
 if(current!==link.sha256)throw Error(link.style+' 비교 사진 파일이 변경되었습니다.');
}

export async function validateSmartstoreProductPhotoLinks(parts){
 const links=parts.imageLinks;
 if(links===undefined)return [];
 if(!Array.isArray(links)||links.length<1||links.length>2)throw Error('비교 상품의 사진 링크를 확인해 주세요.');
 const seen={styles:new Set(),indexes:new Set(),names:new Set(),urls:new Set()};
 for(const link of links){
  if(!link||typeof link.style!=='string'||!/^\d{6}$/.test(link.style)||!Number.isInteger(link.index)||link.index<0||
     typeof link.file!=='string'||parts.files[link.index]!==link.file||typeof link.sha256!=='string'||! /^[a-f0-9]{64}$/.test(link.sha256))throw Error('상품 사진과 링크 순서가 맞지 않습니다.');
  const name=path.basename(link.file),identity=normalizeSmartstoreProductLink(link.url);
  if(link.index===parts.bannerLink?.index||seen.styles.has(link.style)||seen.indexes.has(link.index)||seen.names.has(name)||seen.urls.has(identity))throw Error('비교 상품의 사진이나 연결 주소가 중복되었습니다.');
  seen.styles.add(link.style);seen.indexes.add(link.index);seen.names.add(name);seen.urls.add(identity);
  await assertLinkedPhotoBytes(link);
 }
 return links;
}

function sameProductDestination(actual,expected){
 try{return normalizeSmartstoreProductLink(actual)===normalizeSmartstoreProductLink(expected);}catch{return false;}
}

async function productPhotoLinkMatches(image,url){
 const current=await image.evaluate(node=>node.closest('a')?.href||null);
 return sameProductDestination(current,url);
}

export async function applySmartstoreProductPhotoLinks(editor,links,{check=()=>{},log=()=>{}}={}){
 for(const link of links){
  check();const image=await imageForLink(editor,link);
  if(!await productPhotoLinkMatches(image,link.url))await submitImageLink(editor,image,link.url,check);
 }
 for(const link of links){
  try{
   check();const image=await imageForLink(editor,link);
   if(!await productPhotoLinkMatches(image,link.url)){
    const {input,toolbar}=await openImageLinkInput(editor,image,check);
    const value=await input.evaluate(node=>node.value);
    if(!sameProductDestination(value,link.url))throw Error('다시 열었을 때 주소가 일치하지 않습니다.');
    check();await toolbar.click();await input.waitFor({state:'hidden',timeout:3000});
   }
   log(link.style+' 사진 구매 링크 확인');
  }catch(error){throw Error(link.style+' 사진 구매 링크를 확인하지 못했습니다. 편집기 사진은 유지했습니다. · '+error.message);}
 }
}
export const insertSmartstoreVideo=insertNativeBrandVideo;
export async function selectSmartstoreImage(editor,image,{check=()=>{}}={}){
 check();
 try{await image.click({timeout:3000});check();return;}catch{check();}
 // The editable image section receives ONE's pointer events; its bitmap can
 // be behind a link/selection layer. Let Playwright scroll and click that
 // container first, without rejecting it through a separate DOM hit test.
 const section=image.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," se-section-image ")][1]');
 const component=image.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," se-component ")][1]');
 const target=await section.count()?section:await component.count()?component:image;
 let clickIssue;
 try{
  await image.scrollIntoViewIfNeeded();
  const bitmap=await image.boundingBox(),container=await target.boundingBox();
  if(!bitmap||!container)throw Error('이미지 위치가 아직 표시되지 않았습니다.');
  await target.click({position:{x:bitmap.x-container.x+bitmap.width/2,y:bitmap.y-container.y+bitmap.height/2},timeout:3000});
  check();return;
 }catch(error){check();clickIssue=error;}
 for(const alignment of [null,'center','start']){
  check();await image.scrollIntoViewIfNeeded();
  if(alignment)await image.evaluate((n,block)=>n.scrollIntoView({block,inline:'nearest',behavior:'instant'}),alignment);
  const point=await image.evaluate(n=>{
   const r=n.getBoundingClientRect(),component=n.closest('.se-component.se-image');
   const l=Math.max(0,r.left),t=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
   if(right-l<2||bottom-t<2)return null;
   for(const yf of [.5,.75,.9,.25,.1])for(const xf of [.5,.25,.75]){
    const x=l+(right-l)*xf,y=t+(bottom-t)*yf,hit=document.elementFromPoint(x,y);
    const same=component&&hit?.closest('.se-component.se-image')===component;
    if((hit===n||same)&&!hit?.closest('button,input,select,textarea,[role="button"],[role="toolbar"]'))return {x:(x-r.left)/r.width,y:(y-r.top)/r.height};
   }
   return null;
  });
  if(!point)continue;
  const box=await image.boundingBox();if(!box?.width||!box?.height)continue;
  // DOM hit testing uses local CSS coordinates; boundingBox uses the page's
  // input coordinates. Fractions map correctly under zoom and inside frames.
  await editor.mouse.click(box.x+point.x*box.width,box.y+point.y*box.height);return;
 }
 throw Error('상세이미지 선택 영역 클릭 실패: '+clickIssue.message+' · 편집기 내용은 유지했습니다.');
}
export async function applySmartstoreImageLayout(editor,image,{check=()=>{},layout='extend'}={}){
 if(!['extend','fit'].includes(layout))throw Error('지원하지 않는 이미지 배치');
 const component=image.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," se-component ")][1]');
 for(let attempt=0;attempt<2;attempt++){
  check();if(await image.evaluate((n,value)=>!!n.closest('.se-component.se-image')?.querySelector('.se-component-content-'+value),layout))return;
  await image.scrollIntoViewIfNeeded();await editor.bringToFront();await selectSmartstoreImage(editor,image,{check});
  const button=editor.locator('button[data-name="content-mode-without-pagefull"][data-value="'+layout+'"]').filter({visible:true}).first();
  try{await button.waitFor({state:'visible',timeout:1500});}catch{check();await selectSmartstoreImage(editor,image,{check});}
  await button.click();
  // ONE may replace the image component and its id when switching layout.
  // Re-resolve the image's current ancestor instead of waiting on an old id.
  try{await component.locator('.se-component-content-'+layout).waitFor({state:'attached',timeout:attempt?10000:5000});check();return;}
  catch(error){check();if(attempt===0)continue;
   const observed=await image.evaluate(n=>({component:!!n.closest('.se-component.se-image'),classes:n.closest('.se-component.se-image')?.querySelector('.se-component-content')?.className||''})).catch(()=>({component:false,classes:''}));
   throw Error((layout==='fit'?'문서 너비':'옆트임')+' 배치 확인 실패 · 현재 이미지에 배치만 두 번 적용했습니다. 파일 재업로드·편집기 등록은 하지 않았습니다. · '+observed.classes);
  }
 }
}
export async function commitSmartstoreEditor(page,editor,imageCount,{check=()=>{},log=()=>{},bannerIndex,footerIndex,imageLinks=[],applyEditor=false}={}){
 check();
 // ONE can render the layout before its document model has finished updating.
 // Wait for a stable, fully hosted image set once, immediately before applying.
 try{await editor.waitForFunction(count=>{
  const images=[...document.querySelectorAll('.se-component.se-image img')];
  if(images.length!==count||images.some(n=>!/^https:\/\//.test(n.src))){delete window.__smartstoreLayoutReady;return false;}
  const signature=images.map(n=>n.closest('.se-component.se-image').id+'|'+n.src).join('\n');
  const before=window.__smartstoreLayoutReady;
  if(!before||before.signature!==signature){window.__smartstoreLayoutReady={signature,since:performance.now()};return false;}
  return performance.now()-before.since>=200;
 },imageCount,{timeout:30000});}catch(error){
  const observed=await editor.locator('.se-component.se-image img').evaluateAll(ns=>({count:ns.length,pending:ns.flatMap((n,i)=>/^https:\/\//.test(n.src)?[]:[i+1])}));
  const failure=Error('상세이미지 업로드 준비 확인 실패: 예상 '+imageCount+'장 / 현재 '+observed.count+'장 / 업로드 대기 '+(observed.pending.join(',')||'없음')+' · '+error.message);
  if(error.name==='TimeoutError')failure.code='SMARTSTORE_UI_DELAY';
  throw failure;
 }
 const images=editor.locator('.se-component.se-image img');
 const fitIndexes=[];
 const missing=await images.evaluateAll((ns,fitIndexes)=>ns.flatMap((n,i)=>n.closest('.se-component.se-image')?.querySelector('.se-component-content-'+(fitIndexes.includes(i)?'fit':'extend'))?[]:[i]),fitIndexes);
 if(missing.length)log('최종 반영 전 옆트임 배치 누락 '+missing.length+'장만 보정 · 파일 재업로드 없음');
 for(const i of missing){check();await applySmartstoreImageLayout(editor,images.nth(i),{check,layout:fitIndexes.includes(i)?'fit':'extend'});}
 const ready=await images.evaluateAll((ns,fitIndexes)=>ns.every((n,i)=>/^https:\/\//.test(n.src)&&n.closest('.se-component.se-image')?.querySelector('.se-component-content-'+(fitIndexes.includes(i)?'fit':'extend'))),fitIndexes);
 if(await images.count()!==imageCount||!ready)throw Error('최종 반영 전 상세이미지 개수·옆트임을 확인하지 못했습니다. 편집기 내용은 유지했습니다.');
 if(imageLinks.length)await applySmartstoreProductPhotoLinks(editor,imageLinks,{check,log});
 check();if(!applyEditor){log('상세설명 교체 완료 · 편집기 등록 버튼 누르지 않음 · 현재 창에서 직접 확인해 주세요.');return {editorPrepared:true,editorApplied:false,detailUploaded:false,saved:false,published:false};}
 await Promise.all([editor.waitForEvent('close',{timeout:30000}),editor.getByRole('button',{name:'등록',exact:true}).click()]);
 if(await page.locator('textarea[name="editorContent"]').inputValue()!=='true')throw Error('판매자센터 상세설명 반영 결과를 확인하지 못했습니다.');
}
const detailMediaSelector='.se-component.se-image,.se-component.se-video,.se-component.se-oembed';
async function readDetailMedia(editor){
 return editor.locator(detailMediaSelector).evaluateAll(nodes=>nodes.map(node=>{
  if(node.matches('.se-video'))return {type:'video'};
  if(!node.matches('.se-image'))return {type:'unknown'};
  const src=node.querySelector('img')?.src;
  try{
   const u=new URL(src);
   return {type:'image',name:u.protocol==='https:'?decodeURIComponent(u.pathname.split('/').at(-1)):null};
  }catch{return {type:'image',name:null};}
 }));
}
function waitDetailImage(editor,index,file,timeout=60000){
 return editor.waitForFunction(({count,name})=>{
  const images=[...document.querySelectorAll('.se-component.se-image img')],last=images.at(-1);
  if(images.length!==count||!last||!/^https:\/\//.test(last.src))return false;
  try{return decodeURIComponent(new URL(last.src).pathname.split('/').at(-1)).normalize('NFC')===name.normalize('NFC');}catch{return false;}
 },{count:index+1,name:path.basename(file)},{timeout});
}
async function detailPrefix(editor,tasks,{parts,resume,check}){
 check();
 if(resume?.pendingImage!==undefined){
  const pending=tasks.find(task=>task.type==='image'&&task.index===resume.pendingImage);
  if(!pending)throw Error('이전 상세이미지 첨부 위치가 달라졌습니다.');
  await waitDetailImage(editor,pending.index,pending.file,4000).catch(()=>{throw Error('이전 상세이미지의 첨부 결과를 확인하지 못했습니다. 현재 편집기에 중복 첨부하지 않았습니다.');});
 }
 const media=await readDetailMedia(editor);
 if(media.length<(resume?.confirmedCount||0)||media.length>tasks.length||media.some(({type,name},i)=>type!==tasks[i].type||type==='image'&&name!==path.basename(tasks[i].file)))throw Error('편집기에 남은 이미지·영상의 순서가 다릅니다. 현재 상세를 유지했습니다.');
 const videos=editor.locator('.se-component.se-video');
 if(media.some(x=>x.type==='video')){
  const identity=await nativeVideoIdentity(videos.first());
  const known=resume?.videoIdentity||parts.videoIdentity;
  if(!identity.length||known&&JSON.stringify(identity)!==JSON.stringify(known.identity)||!known&&!resume?.videoSubmitted)throw Error('이전에 올린 영상과 같은지 확인하지 못했습니다. 현재 상세를 유지했습니다.');
  parts.videoIdentity=known||{identity,sha256:parts.video?.sha256,storePlayback:'unverified'};
  if(resume)resume.videoIdentity=parts.videoIdentity;
 }else if(resume?.videoSubmitted)throw Error('이전 동영상 첨부 결과를 확인하지 못했습니다. 첨부 창을 확인해 주세요. 동영상을 다시 올리지 않았습니다.');
 if(resume){delete resume.pendingImage;resume.confirmedCount=media.length;}
 return media.length;
}
export async function ensureSmartstoreEditorFontSize16(editor,{check=()=>{}}={}){
 const raw=editor?.__rawPage||editor;
 if(!raw||typeof raw.frames!=='function')return false;
 check();
 const toggle=editor.locator('button[data-name="font-size"]:not([data-value])').filter({visible:true}).first();
 if(!await toggle.count())return false;
 const currentLabel=String(await toggle.innerText().catch(()=>'')).trim();
 if(/^16(?:\D|$)/.test(currentLabel))return true;
 await toggle.click({timeout:3000}).catch(()=>{});
 const option16=editor.locator('button[data-name="font-size"][data-value="fs16"]').filter({visible:true}).first();
 if(await option16.count()){
  await option16.click({timeout:3000}).catch(()=>{});
 }
 await editor.evaluate(()=>new Promise(requestAnimationFrame)).catch(()=>{});
 if(!await editor.evaluate(()=>document.activeElement?.id?.startsWith('input_buffer')).catch(()=>false)){
  await editor.locator('iframe[id^="input_buffer"]').focus().catch(()=>{});
 }
 return true;
}

export async function insertSmartstoreTopSeoText(editor,text,{check=()=>{},log=()=>{}}={}){
 const lines=String(text||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 if(!lines.length)return false;
 check();
 await focusSmartstoreEditorInput(editor,{check});
 await ensureSmartstoreEditorFontSize16(editor,{check});
 for(let i=0;i<lines.length;i++){
  check();
  await editor.keyboard.insertText(lines[i]);
  if(i<lines.length-1)await editor.keyboard.press('Shift+Enter');
 }
 check();
 await editor.keyboard.press('Enter');
 await editor.evaluate(()=>new Promise(requestAnimationFrame));
 log(`상세 상단 SEO 요약 텍스트 ${lines.length}줄 입력 완료 (글자 크기 16)`);
 return true;
}

async function ensureTrailingEditorTextComponent(editor,{check=()=>{}}={}){
 const raw=editor?.__rawPage||editor;
 if(!raw||typeof raw.frames!=='function')return true;
 const isLastText=async()=>editor.evaluate(()=>{
  const comps=[...document.querySelectorAll('.se-component')].filter(c=>c.offsetParent!==null||c.getBoundingClientRect().height>0);
  if(!comps.length)return true;
  return comps[comps.length-1].classList.contains('se-text');
 }).catch(()=>true);
 if(await isLastText())return true;
 // 마지막 컴포넌트가 이미지/영상이면 그 이미지를 선택하고 아래로 내려 새 텍스트 블록을 맨 끝에 만든다.
 for(let attempt=0;attempt<3;attempt++){
  check();
  const lastMedia=editor.locator('.se-component.se-image, .se-component.se-video').last();
  if(await lastMedia.count()){
   await lastMedia.scrollIntoViewIfNeeded().catch(()=>{});
   await lastMedia.click({force:true}).catch(()=>{});
  }
  await editor.keyboard.press(attempt===0?'ArrowDown':'End').catch(()=>{});
  await editor.keyboard.press('Enter').catch(()=>{});
  await editor.evaluate(()=>new Promise(requestAnimationFrame)).catch(()=>{});
  if(await isLastText())return true;
 }
 // 마지막 폴백: 문서 맨 끝 빈 영역 클릭 후 Enter
 check();
 await editor.evaluate(()=>{
  const wrap=document.querySelector('.se-components-wrap, .se-main-container');
  if(wrap)wrap.scrollTop=wrap.scrollHeight;
 }).catch(()=>{});
 await editor.keyboard.press('Control+End').catch(()=>{});
 await editor.keyboard.press('Enter').catch(()=>{});
 await editor.evaluate(()=>new Promise(requestAnimationFrame)).catch(()=>{});
 return await isLastText();
}

async function pasteSmartstoreRichHtml(editor,plainText,richHtml,{check=()=>{}}={}){
 const raw=editor?.__rawPage||editor;
 if(!raw||typeof raw.frames!=='function'||!richHtml)return false;
 const plainLines=String(plainText||'').split('\n').map(s=>s.trim()).filter(Boolean);
 const probeTarget=normalizeSeoTextForCompare(plainLines.at(-1)||plainLines[0]||'').slice(-18);
 if(!probeTarget)return false;
 try{
  check();
  const beforeNorm=normalizeSeoTextForCompare(
   await editor.locator('.se-component.se-text, .se-component.se-table').evaluateAll(nodes=>nodes.map(n=>n.innerText||'').join('')).catch(()=>'')
  );
  const dispatched=await editor.evaluate(({html,text})=>{
   try{
    const dt=new DataTransfer();
    dt.setData('text/html',html);
    dt.setData('text/plain',text);
    const active=document.activeElement;
    let target=active;
    if(active&&active.tagName==='IFRAME'){
     try{
      const doc=active.contentDocument;
      if(doc?.body)target=doc.activeElement||doc.body;
     }catch{}
    }
    const ev=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:dt});
    if(target){
     target.dispatchEvent(ev);
     return true;
    }
    document.dispatchEvent(ev);
    return true;
   }catch{
    return false;
   }
  },{html:richHtml,text:plainText}).catch(()=>false);
  if(!dispatched)return false;
  await new Promise(r=>setTimeout(r,260));
  await editor.evaluate(()=>new Promise(requestAnimationFrame)).catch(()=>{});
  const afterNorm=normalizeSeoTextForCompare(
   await editor.locator('.se-component.se-text, .se-component.se-table').evaluateAll(nodes=>nodes.map(n=>n.innerText||'').join('')).catch(()=>'')
  );
  if(afterNorm.length>beforeNorm.length&&afterNorm.includes(probeTarget)){
   return true;
  }
  return false;
 }catch{
  return false;
 }
}

export async function insertSmartstoreBottomSeoText(editor,text,{check=()=>{},log=()=>{},richHtml=''}={}){
 const rawLines=String(text||'').replace(/\r\n?/g,'\n').split('\n').map(s=>s.trim());
 const paragraphs=[];
 let current=[];
 for(const line of rawLines){
  if(!line){
   if(current.length){
    paragraphs.push(current);
    current=[];
   }
   continue;
  }
  current.push(line);
 }
 if(current.length)paragraphs.push(current);
 if(!paragraphs.length)return false;
 check();
 const trailingReady=await ensureTrailingEditorTextComponent(editor,{check});
 if(!trailingReady){
  throw Error('마지막 이미지 아래에 새 텍스트 칸을 만들지 못해 이미지 사이 끼임을 방지하고 건너뛰었습니다.');
 }
 await focusSmartstoreEditorInput(editor,{check});
 check();
 await editor.keyboard.press('End');
 await editor.keyboard.press('Enter');
 if(richHtml){
  const pasted=await pasteSmartstoreRichHtml(editor,text,richHtml,{check});
  if(pasted){
   const totalLines=paragraphs.reduce((acc,lines)=>acc+lines.length,0);
   log(`상세 최하단 SEO 서식 붙여넣기 완료 · ${paragraphs.length}단락(${totalLines}줄 · 브론즈·차콜 강조 · 크기 16)`);
   return true;
  }
  log('편집기 HTML 서식 붙여넣기 미반영 → 글자 크기 16 안전 타이핑으로 자동 전환');
 }
 await ensureSmartstoreEditorFontSize16(editor,{check});
 for(let p=0;p<paragraphs.length;p++){
  const lines=paragraphs[p];
  if(p>0)await ensureSmartstoreEditorFontSize16(editor,{check});
  for(let i=0;i<lines.length;i++){
   check();
   await editor.keyboard.insertText(lines[i]);
   if(i<lines.length-1)await editor.keyboard.press('Shift+Enter');
  }
  if(p<paragraphs.length-1)await editor.keyboard.press('Enter');
 }
 await editor.evaluate(()=>new Promise(requestAnimationFrame));
 const totalLines=paragraphs.reduce((acc,lines)=>acc+lines.length,0);
 log(`상세 텍스트 ${paragraphs.length}단락(${totalLines}줄) 입력 완료 (글자 크기 16)`);
 return true;
}

export async function uploadSmartstoreNativeBlocks(page,parts,{check:checkForm=()=>{},log=()=>{},mode='copy',applyEditor=false,measure=(_,fn)=>fn(),resume}={}){
 const allowed=mode==='edit'?isSmartstoreDetailEditUrl(page.url()):mode==='copy'&&/^https:\/\/sell\.smartstore\.naver\.com\/(?:#\/)?products\/copy\/\d+(?:\?|$)/.test(page.url());
 if(!allowed)throw Error(mode==='edit'?'상세설명만 교체는 조회/수정 화면에서 실행해 주세요.':'상세페이지는 스마트스토어 복사등록 화면에서만 교체합니다.');
 const blocks=Array.isArray(parts?.blocks)?parts.blocks:[];
 if(!blocks.length)throw Error('업로드할 네이티브 상세 블록이 없습니다.');
 const check=()=>{checkForm();resume?.binding?.check();};

 const editor=await measure('editor',async()=>{
  const existing=resume?.binding;
  if(existing)await existing.verify();
  let ed=existing?.page?await waitForSmartstoreScope(existing.page,{timeout:20000}):await openSmartstoreEditor(page,{check});
  check();await waitForSmartstoreEditorInput(ed,{check});
  ed=await waitForSmartstoreScope(ed,{timeout:5000});
  if(resume&&!existing){
   resume.binding=await bindSmartstoreDraft(ed,'html');
   check();
  }
  if(parts.includeVideo&&parts.video?.file){
   await requireBrandVideo(parts.dataRoot,parts.videoOptions);
   await assertNativeVideoToolbar(ed);
  }
  await ed.waitForFunction(()=>{
   const signature=[...document.querySelectorAll('.se-component')].map(n=>n.id).join('|');
   const state=window.__smartstoreUIReady;
   if(!state||state.signature!==signature){window.__smartstoreUIReady={signature,since:performance.now()};return false;}
   return signature&&performance.now()-state.since>800;
  });
  await focusSmartstoreEditorInput(ed,{check});
  await ed.keyboard.press('Control+A');await ed.evaluate(()=>new Promise(requestAnimationFrame));
  await ed.keyboard.press('Control+A');await ed.evaluate(()=>new Promise(requestAnimationFrame));
  check();
  await ed.keyboard.press('Backspace');
  await ed.waitForFunction(()=>document.querySelectorAll('.se-component').length<=1);
  if(await ed.locator(detailMediaSelector).count())throw Error('기존 상세설명이 남아 있어 새 네이티브 상세를 올리지 않았습니다.');
  return ed;
 });

 const pasteOrTypeText=async(plainText,richHtml,fallbackHtml,label)=>{
  check();
  await ensureTrailingEditorTextComponent(editor,{check});
  await focusSmartstoreEditorInput(editor,{check});
  await editor.keyboard.press('End').catch(()=>{});
  let ok=false;
  if(richHtml){
   ok=await pasteSmartstoreRichHtml(editor,plainText,richHtml,{check});
  }
  if(!ok&&fallbackHtml){
   ok=await pasteSmartstoreRichHtml(editor,plainText,fallbackHtml,{check});
  }
  if(!ok){
   await insertSmartstoreBottomSeoText(editor,plainText,{check,log});
  }else{
   await editor.keyboard.press('Enter').catch(()=>{});
   await editor.evaluate(()=>new Promise(requestAnimationFrame)).catch(()=>{});
   if(label)log(`네이티브 블록 입력 완료 · ${label}`);
  }
 };

 const insertHorizontalLine=async()=>{
  check();
  await ensureTrailingEditorTextComponent(editor,{check});
  await focusSmartstoreEditorInput(editor,{check});
  await editor.keyboard.press('End').catch(()=>{});
  const beforeHr=await editor.locator('.se-component.se-horizontalLine').count().catch(()=>0);
  let insertedLong=false;
  // 1순위: ONE 툴바 구분선 드롭다운을 열어 긴 선(line1 = 전체 폭 얇은 실선, 폴백 line2) 직접 삽입
  const hrDropdown=editor.locator([
   '.se-toolbar-item-horizontal-line button.se-toolbar-option-icon-button',
   'li[class*="horizontal-line"] button[class*="option"]',
   'button[data-group="documentToolbar"][data-name="horizontal-line"] + button',
  ].join(', ')).filter({visible:true}).first();
  if(await hrDropdown.count()){
   await hrDropdown.click({timeout:2500}).catch(()=>{});
   await editor.waitForTimeout(180).catch(()=>{});
   const longOpt=editor.locator([
    'button[data-name="horizontal-line"][data-value="line1"]',
    'button[data-name="horizontal-line"][data-value="line2"]',
    '.se-toolbar-option-horizontal-line-line1-button',
    'button[data-log="dot.line1"]',
   ].join(', ')).filter({visible:true}).first();
   if(await longOpt.count()){
    await longOpt.click({timeout:2500}).catch(()=>{});
    await editor.waitForFunction(prev=>document.querySelectorAll('.se-component.se-horizontalLine').length>prev,beforeHr,{timeout:2500}).catch(()=>{});
    insertedLong=await editor.locator('.se-component.se-horizontalLine').count().catch(()=>0)>beforeHr;
   }else{
    await editor.keyboard.press('Escape').catch(()=>{});
   }
  }
  // 2순위: 드롭다운 미노출 시 기본 구분선을 넣은 뒤 컴포넌트 툴바에서 긴 선(line1)으로 즉시 전환
  if(!insertedLong){
   const hrBtn=editor.locator('button[data-group="documentToolbar"][data-name="horizontal-line"]').filter({visible:true}).first();
   if(await hrBtn.count()){
    await hrBtn.click({timeout:3000}).catch(()=>{});
    await editor.waitForFunction(prev=>document.querySelectorAll('.se-component.se-horizontalLine').length>prev,beforeHr,{timeout:2500}).catch(()=>{});
    const lastHr=editor.locator('.se-component.se-horizontalLine').last();
    if(await lastHr.count()){
     await lastHr.scrollIntoViewIfNeeded().catch(()=>{});
     await lastHr.click({force:true,timeout:2500}).catch(()=>{});
     await editor.waitForTimeout(180).catch(()=>{});
     const switchLong=editor.locator([
      'button[data-name="horizontal-line"][data-value="line1"]',
      'button[data-name="horizontal-line"][data-value="line2"]',
      '.se-toolbar-option-horizontal-line-line1-button',
      'button[data-log="dot.line1"]',
     ].join(', ')).filter({visible:true}).first();
     if(await switchLong.count()){
      await switchLong.click({timeout:2500}).catch(()=>{});
      await editor.waitForTimeout(120).catch(()=>{});
     }
    }
   }
  }
  await ensureTrailingEditorTextComponent(editor,{check});
  await focusSmartstoreEditorInput(editor,{check});
  await editor.keyboard.press('End').catch(()=>{});
  await editor.evaluate(()=>new Promise(requestAnimationFrame)).catch(()=>{});
 };

 const insertSpacer=async(lines=1)=>{
  check();
  await ensureTrailingEditorTextComponent(editor,{check});
  await focusSmartstoreEditorInput(editor,{check});
  await editor.keyboard.press('End').catch(()=>{});
  const count=Math.max(1,Math.min(3,Number(lines)||1));
  for(let i=0;i<count;i++)await editor.keyboard.press('Enter').catch(()=>{});
  await editor.evaluate(()=>new Promise(requestAnimationFrame)).catch(()=>{});
 };

 let uploadedImageCount=0;
 for(let bIdx=0;bIdx<blocks.length;bIdx++){
  const block=blocks[bIdx];
  check();
  if(block.type==='divider'){
   await insertHorizontalLine();
   continue;
  }
  if(block.type==='spacer'){
   await insertSpacer(block.lines||1);
   continue;
  }
  if(block.type==='richText'){
   await pasteOrTypeText(block.plainText,block.richHtml,'',block.label);
   continue;
  }
  if(block.type==='table'){
   await pasteOrTypeText(block.plainText,block.richHtml,block.fallbackTextHtml,block.label);
   continue;
  }
  if(block.type==='video'){
   await measure('detailVideo',async()=>{
    check();
    await ensureTrailingEditorTextComponent(editor,{check});
    await focusSmartstoreEditorInput(editor,{check});
    parts.videoIdentity=await insertSmartstoreVideo(editor,{check,dataRoot:parts.dataRoot,videoOptions:parts.videoOptions});
   });
   continue;
  }
  if(block.type==='image'){
   const imgIndex=uploadedImageCount;
   await measure('detailImage'+(imgIndex+1),async()=>{
    check();
    await ensureTrailingEditorTextComponent(editor,{check});
    const empty=editor.locator('.se-component.se-text .se-text-paragraph').filter({visible:true}).last();
    if(await empty.count())await focusSmartstoreEditorInput(editor,{check});
    await attachSmartstorePhoto(editor,block.file,{check});
    await waitDetailImage(editor,imgIndex,block.file);
    await applySmartstoreImageLayout(editor,editor.locator('.se-component.se-image img').nth(imgIndex),{
     check,
     layout:block.layout==='fit'?'fit':'extend',
    });
    if(block.isBanner&&parts.bannerLink&&!parts.bannerLinkSubmitted){
     await applySmartstoreBannerLink(editor,parts,{check,log});
    }
    uploadedImageCount++;
   });
  }
 }

 return measure('detailFinish',async()=>{
  if(parts.bannerLink&&!parts.bannerLinkSubmitted){
   await applySmartstoreBannerLink(editor,parts,{check,log});
  }
  log(`템플릿 3 네이티브 블록 조립 완료 · 사진 ${uploadedImageCount}장 + 텍스트/표 블록`);
  await editor.waitForFunction(count=>{
   const imgs=[...document.querySelectorAll('.se-component.se-image img')];
   return imgs.length===count&&imgs.every(n=>/^https:\/\//.test(n.src));
  },uploadedImageCount,{timeout:30000});
  if(applyEditor){
   await Promise.all([editor.waitForEvent('close',{timeout:30000}),editor.getByRole('button',{name:'등록',exact:true}).click()]);
   if(await page.locator('textarea[name="editorContent"]').inputValue()!=='true')throw Error('판매자센터 상세설명 반영 결과를 확인하지 못했습니다.');
   return {editorPrepared:true,editorApplied:true,detailUploaded:true,detailParts:uploadedImageCount,bannerLinkStatus:parts.bannerLinkSubmitted?'submitted-unverified':'unverified',videoUploaded:Boolean(parts.includeVideo&&parts.videoIdentity),saved:false,published:false};
  }
  log('템플릿 3 네이티브 상세 교체 완료 · 편집기 등록 버튼 누르지 않음 · 현재 창에서 직접 확인해 주세요.');
  return {editorPrepared:true,editorApplied:false,detailUploaded:false,detailParts:uploadedImageCount,bannerLinkStatus:parts.bannerLinkSubmitted?'submitted-unverified':'unverified',videoUploaded:Boolean(parts.includeVideo&&parts.videoIdentity),saved:false,published:false};
 });
}

export async function uploadSmartstoreDetail(page,parts,{check:checkForm=()=>{},log=()=>{},mode='copy',applyEditor=false,measure=(_,fn)=>fn(),resume}={}){
 if(parts?.mode==='native-blocks'){
  return uploadSmartstoreNativeBlocks(page,parts,{check:checkForm,log,mode,applyEditor,measure,resume});
 }
 const allowed=mode==='edit'?isSmartstoreDetailEditUrl(page.url()):mode==='copy'&&/^https:\/\/sell\.smartstore\.naver\.com\/(?:#\/)?products\/copy\/\d+(?:\?|$)/.test(page.url());
 if(!allowed)throw Error(mode==='edit'?'상세설명만 교체는 조회/수정 화면에서 실행해 주세요.':'상세페이지는 스마트스토어 복사등록 화면에서만 교체합니다.');
 smartstoreMediaOrder(parts); // Validate the sequence before opening the editor.
 const imageLinks=await validateSmartstoreProductPhotoLinks(parts);
 if(imageLinks.length&&applyEditor)throw Error('비교 사진 링크는 등록 전 편집기에서 먼저 확인해 주세요.');
 const tasks=parts.files.flatMap((file,index)=>[{type:'image',index,file},...(parts.includeVideo!==false&&index===(parts.videoAfterIndex??0)?[{type:'video'}]:[])]);
 const check=()=>{checkForm();resume?.binding?.check();};
 const {editor,from}=await measure('editor',async()=>{
  const existing=resume?.binding;
  if(existing)await existing.verify();
  let editor=existing?.page?await waitForSmartstoreScope(existing.page,{timeout:20000}):await openSmartstoreEditor(page,{check});
  check();await waitForSmartstoreEditorInput(editor,{check});
  editor=await waitForSmartstoreScope(editor,{timeout:5000});
  if(resume&&!existing){
   resume.binding=await bindSmartstoreDraft(editor,'html');
   check();
  }
  if(resume?.cleared||resume?.clearing){
   const existingText=await editor.locator('.se-component.se-text').evaluateAll(nodes=>nodes.map(n=>n.innerText||'').join(''));
   const normalizedExisting=normalizeSeoTextForCompare(existingText);
   const normTop=normalizeSeoTextForCompare(parts.seoTopText||'');
   const normBottom=normalizeSeoTextForCompare(parts.seoBottomText||'');
   const allowedTexts=new Set([normTop,normBottom,normTop+normBottom].filter(Boolean));
   if(normalizedExisting&&!allowedTexts.has(normalizedExisting))throw Error('편집기에서 추가된 문구를 확인했습니다. 입력된 상세를 그대로 두었습니다.');
   if(normalizedExisting&&normTop&&(normalizedExisting===normTop||normalizedExisting===normTop+normBottom)&&resume)resume.seoTopTextInserted=true;
   if(normalizedExisting&&normBottom&&(normalizedExisting===normBottom||normalizedExisting===normTop+normBottom)&&resume)resume.seoBottomTextInserted=true;
   const from=await detailPrefix(editor,tasks,{parts,resume,check});
   if(!resume.cleared&&from)throw Error('기존 상세가 남아 있습니다. 편집기 내용을 확인해 주세요.');
   resume.cleared=true;
   log('이전 편집기 확인 · 첨부가 확인된 '+from+'개 항목 유지');
   return {editor,from};
  }
  if(parts.includeVideo!==false){await requireBrandVideo(parts.dataRoot,parts.videoOptions);await assertNativeVideoToolbar(editor);}
  // Restored ONE documents and the keyboard input buffer initialise asynchronously.
  await editor.waitForFunction(()=>{
   const signature=[...document.querySelectorAll('.se-component')].map(n=>n.id).join('|');
   const state=window.__smartstoreUIReady;
   if(!state||state.signature!==signature){window.__smartstoreUIReady={signature,since:performance.now()};return false;}
   return signature&&performance.now()-state.since>800;
  });
  await focusSmartstoreEditorInput(editor,{check});
  await editor.keyboard.press('Control+A');await editor.evaluate(()=>new Promise(requestAnimationFrame));
  await editor.keyboard.press('Control+A');await editor.evaluate(()=>new Promise(requestAnimationFrame));
  check();if(resume)resume.clearing=true;
  await editor.keyboard.press('Backspace');
  await editor.waitForFunction(()=>document.querySelectorAll('.se-component').length<=1);
  if(await editor.locator(detailMediaSelector).count())throw Error('기존 상세설명이 남아 있어 새 이미지를 올리지 않았습니다.');
  if(resume)resume.cleared=true;
  if(parts.seoTopText&&!resume?.seoTopTextInserted){
   try{
    const inserted=await insertSmartstoreTopSeoText(editor,parts.seoTopText,{check,log});
    if(inserted&&resume)resume.seoTopTextInserted=true;
   }catch(e){
    check();
    log('상세 상단 SEO 텍스트 입력 건너뜀 (이미지·영상 업로드는 정상 진행): '+(e?.message||e));
   }
  }
  return {editor,from:0};
 });
 for(const task of tasks.slice(from)){
  if(task.type==='video'){
   await measure('detailVideo',async()=>{
    check();
    if(resume?.videoSubmitted){
     await editor.locator('.se-component.se-video').first().waitFor({state:'attached',timeout:4000})
      .catch(()=>{check();throw Error('동영상 첨부 결과를 확인하지 못했습니다. 같은 파일을 다시 보내지 않았습니다.');});
     await detailPrefix(editor,tasks,{parts,resume,check});
     log('이미 첨부한 영상 확인 · 다시 올리지 않음');
     return;
    }
    await focusSmartstoreEditorInput(editor,{check});
    parts.videoIdentity=await insertSmartstoreVideo(editor,{check,dataRoot:parts.dataRoot,videoOptions:parts.videoOptions,onSubmit:()=>{if(resume)resume.videoSubmitted=true;}});
    if(resume){resume.videoIdentity=parts.videoIdentity;resume.confirmedCount=(resume.confirmedCount||0)+1;}
   });
   continue;
  }
  const {file,index}=task;
  let confirmed=false;
  await measure('detailImage'+(index+1),async()=>{
   check();
   if(confirmed||resume?.pendingImage===index){
    await waitDetailImage(editor,index,file,4000)
     .catch(()=>{check();throw Error('상세이미지 첨부 결과를 확인하지 못했습니다. 같은 파일을 다시 보내지 않았습니다.');});
    log('이미 첨부한 상세이미지 확인 · 다시 올리지 않음');
   }else{
    const empty=editor.locator('.se-component.se-text .se-text-paragraph').filter({visible:true}).last();
    if(await empty.count())await focusSmartstoreEditorInput(editor,{check});
    if(parts.seoMiddleText&&parts.officialIndex===index&&index>0&&!resume?.seoMiddleTextInserted){
     try{
      const inserted=await insertSmartstoreBottomSeoText(editor,parts.seoMiddleText,{check,log});
      if(inserted){
       await editor.keyboard.press('Enter');
       await editor.evaluate(()=>new Promise(requestAnimationFrame));
       if(resume)resume.seoMiddleTextInserted=true;
       log('상세 중단 GEO 핵심 포인트·착용 안내 네이티브 텍스트 입력 완료');
      }
     }catch(e){
      check();
      log('상세 중단 GEO 텍스트 입력 건너뜀 (이미지·영상 업로드는 정상 진행): '+(e?.message||e));
     }
    }
    if(parts.bannerLink?.index===index&&index>0&&await empty.count()&&resume?.bannerSpaced!==true){
     check();await editor.keyboard.press('End');await editor.keyboard.press('Enter');
     if(resume)resume.bannerSpaced=true;
     await editor.evaluate(()=>new Promise(requestAnimationFrame));log('배너 앞 빈 줄 한 칸 분리');
    }
    const photoLink=imageLinks.find(link=>link.index===index);
    if(photoLink)await assertLinkedPhotoBytes(photoLink);
    await attachSmartstorePhoto(editor,file,{check,onSubmit:()=>{if(resume)resume.pendingImage=index;}});
    await waitDetailImage(editor,index,file);
   }
   check();
   if(resume&&!confirmed){delete resume.pendingImage;resume.confirmedCount=(resume.confirmedCount||0)+1;}
   confirmed=true;
   // Preserve ONE's per-image placement before the next insertion. The layout
   // helper already scrolls/selects when necessary; no separate scroll.
   await applySmartstoreImageLayout(editor,editor.locator('.se-component.se-image img').nth(index),{check,layout:smartstorePartLayout(parts,index)});
  });
 }
 return measure('detailFinish',async()=>{
  const count=await detailPrefix(editor,tasks,{parts,resume,check});
  if(count!==tasks.length)throw Error('상세이미지와 영상의 첨부 순서를 확인해 주세요.');
  if(!parts.bannerLinkSubmitted)await applySmartstoreBannerLink(editor,parts,{check,log});
  if(parts.seoBottomText&&!resume?.seoBottomTextInserted){
   try{
    const richHtml=parts.seoBottomRichHtml||buildSmartstoreSeoRichHtml(parts.seoBottomText);
    const inserted=await insertSmartstoreBottomSeoText(editor,parts.seoBottomText,{check,log,richHtml});
    if(inserted&&resume)resume.seoBottomTextInserted=true;
   }catch(e){
    check();
    log('상세 최하단 SEO 보완 문장 건너뜀 (이미지·영상 업로드는 정상 진행): '+(e?.message||e));
   }
  }
  log('상세이미지 '+parts.files.length+'장 첨부 완료 · 최종 반영 전 확인');
  // Repair only missing layouts, including an image already attached when a prior layout step failed.
  const prepared=await commitSmartstoreEditor(page,editor,parts.files.length,{check,log,applyEditor,bannerIndex:parts.bannerLink?.index,footerIndex:parts.footerIndex,imageLinks});
  if(!applyEditor)return {...prepared,detailParts:parts.files.length,productPhotoLinksVerified:imageLinks.map(link=>link.style),bannerLinkStatus:parts.bannerLinkSubmitted?'submitted-unverified':'unverified',videoUploaded:parts.includeVideo!==false};
  return verifySmartstoreDetail(page,parts,{check:checkForm,log,applyEditor});
 });
}
export async function verifySmartstoreDetail(page,parts,{check=()=>{},log=()=>{},repairAttempt=0,applyEditor=false}={}){
 check();
 const verified=await openSmartstoreEditor(page,{check});
 await verified.locator('.se-component.se-image img').nth(parts.files.length-1).waitFor({state:'visible',timeout:30000});
 const expected=parts.files.map(file=>path.basename(file));
 const images=verified.locator('.se-component.se-image img');
 const pending=await images.evaluateAll(ns=>ns.flatMap((n,i)=>/^https:\/\//.test(n.src)?[]:[i]));
 // Hosted images need no scrolling or repeated per-image browser calls.
 for(const i of pending){check();await images.nth(i).scrollIntoViewIfNeeded();await verified.waitForFunction(i=>/^https:\/\//.test(document.querySelectorAll('.se-component.se-image img')[i]?.src||''),i,{timeout:30000});}
 const snapshot=await images.evaluateAll(ns=>ns.map(n=>({name:decodeURIComponent(new URL(n.src).pathname.split('/').at(-1)),src:n.src,link:n.closest('a')?.href||null,extended:!!n.closest('.se-component.se-image')?.querySelector('.se-component-content-extend'),fitted:!!n.closest('.se-component.se-image')?.querySelector('.se-component-content-fit')})));
 const names=snapshot.map(n=>n.name);
 const includeVideo=parts.includeVideo!==false;
 const videoCount=await verified.locator('.se-component.se-oembed,.se-component.se-video').count();
 const video=includeVideo&&videoCount===1&&await verified.locator('.se-component.se-video').count()===1?await nativeVideoIdentity(verified.locator('.se-component.se-video')):[];
 const leftoverUrl=await verified.locator('.se-component.se-text').evaluateAll(ns=>ns.some(n=>/youtube\.com\/|youtu\.be\//.test(n.innerText)));
 if(leftoverUrl)throw Error('저장된 상세페이지에 영상 주소 문장이 남아 있습니다.');
 const mismatch=[];
 if(JSON.stringify(names)!==JSON.stringify(expected))mismatch.push('이미지 파일명·순서');
 const bannerLinkVerified=!!parts.bannerLink&&snapshot[parts.bannerLink.index]?.link===parts.bannerLink.url;
 const bannerLinkStatus=!parts.bannerLink?'not-applicable':bannerLinkVerified?'verified':parts.bannerLinkSubmitted?'submitted-unverified':'unverified';
 // User confirmed that ONE applies the link even when its bitmap wrapper has
 // no readable href. This observation is recorded, but does not block layout.
 if(snapshot.length!==expected.length||snapshot.some((n,i)=>smartstorePartLayout(parts,i)==='fit'?!n.fitted:!n.extended))mismatch.push('옆트임 배치');
 if(includeVideo?!video.length||JSON.stringify(video)!==JSON.stringify(parts.videoIdentity?.identity):videoCount!==0)mismatch.push('MP4 영상 식별자');
 const verification={expected,names,images:snapshot,videoCount,videoIdentity:video,expectedVideoIdentity:parts.videoIdentity?.identity,bannerLinkStatus,bannerLinkVerified,mismatch,repairAttempt};
 await writeFile(path.join(path.dirname(parts.files[0]),'detail-verification.json'),JSON.stringify(verification,null,2));
 if(mismatch.length===1&&mismatch[0]==='옆트임 배치'&&repairAttempt===0){
  log('이미지·영상 일치 · 옆트임 미반영 '+snapshot.filter(n=>!n.extended).length+'장만 재적용 · 파일 재업로드 없음');
  for(let i=0;i<snapshot.length;i++)if(smartstorePartLayout(parts,i)==='fit'?!snapshot[i].fitted:!snapshot[i].extended){check();await applySmartstoreImageLayout(verified,images.nth(i),{check,layout:smartstorePartLayout(parts,i)});}
  const prepared=await commitSmartstoreEditor(page,verified,expected.length,{check,log,applyEditor,bannerIndex:parts.bannerLink?.index,footerIndex:parts.footerIndex});
  if(!applyEditor)return {...prepared,detailParts:parts.files.length};
  return verifySmartstoreDetail(page,parts,{check,log,repairAttempt:1,applyEditor});
 }
 if(mismatch.length){log('상세 대조 차이: '+mismatch.join(' · '));throw Error('상세페이지 확인 불일치: '+mismatch.join(' · ')+'. 상품은 저장하지 않았습니다.');}
 await verified.close();
 log('상세페이지 이미지 '+parts.files.length+'장 반영 확인 · '+(includeVideo?'공통 MP4 포함 · 판매페이지 자동재생 미검증':'영상 제외'));
 return {detailUploaded:true,bannerLinkVerified,bannerLinkStatus,bannerLinkUrl:parts.bannerLink?.url||null,detailParts:parts.files.length,videoUploaded:includeVideo,videoSha256:parts.videoIdentity?.sha256,videoPlayback:includeVideo?'unverified':null,colorNavigation:false,imageLayout:'extend',footerImageLayout:'extend'};
}
