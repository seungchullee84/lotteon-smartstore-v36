import {originalListingMain} from './smartstore-listing-images.mjs';
import {readMainSelection} from './smartstore-main-selection.mjs';
import {attachOfficialPalette} from './smartstore-official-palette.mjs';
import {prepareOfficialPalette} from './smartstore-official-palette-auto.mjs';
import {findPhotos,resolveStylePhotoFolders} from './smartstore-photo-files.mjs';
import {resolvePhotoParents} from './photo-root.mjs';
import {mannequinPhotoRegions,registerLongPhotoLayout} from './smartstore-long-photo-import.mjs';
import {collectCaptionTones} from './smartstore-caption-tone.mjs';
import {reviewSellingPoints,officialPointSource,sellingPointsOmitted} from './smartstore-selling-point-review.mjs';
import {importedPhotoSelection} from './smartstore-imported-selection.mjs';
import {readFile,writeFile,mkdir,readdir,realpath,access,unlink,stat,rename} from 'node:fs/promises';
async function writeImmutablePhoto(targetPath,bytes){
 try{
  const st=await stat(targetPath);
  if(st.isFile()&&st.size===bytes.length)return;
 }catch{}
 let lastErr;
 for(let attempt=0;attempt<5;attempt++){
  const tmp=`${targetPath}.${process.pid}.${Date.now()}.${attempt}.tmp`;
  try{
   await writeFile(tmp,bytes);
   try{
    await rename(tmp,targetPath);
    return;
   }catch(renErr){
    await unlink(tmp).catch(()=>{});
    try{
     const st=await stat(targetPath);
     if(st.isFile()&&st.size===bytes.length)return;
    }catch{}
    throw renErr;
   }
  }catch(err){
   await unlink(tmp).catch(()=>{});
   lastErr=err;
   if(!['UNKNOWN','EBUSY','EPERM','EACCES'].includes(err?.code))throw err;
   await new Promise(r=>setTimeout(r,80*(attempt+1)));
  }
 }
 try{
  const st=await stat(targetPath);
  if(st.isFile()&&st.size===bytes.length)return;
 }catch{}
 throw lastErr;
}
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {acquireSharedHeadlessBrowser,releaseSharedHeadlessBrowser} from './browser-connection.mjs';
import {imageDownloadFolder} from './desktop-downloads.mjs';
import {smartstoreDetailDocument,TEMPLATE_ASSET_NAMES,TEMPLATE_ASSET_BASE} from './smartstore-detail.mjs';
import {exportBrandVideo,requireBrandVideo,productVideoOptions} from './smartstore-brand-video.mjs';
import {renderCacheKey,restoreRenderedDetail,cacheRenderedDetail} from './smartstore-render-cache.mjs';
import {workingProductPhoto} from './smartstore-photo-work.mjs';
import {embeddedOfficialSections} from './smartstore-official-sections.mjs';
import {prepareFitGuide} from './smartstore-fit-guide-files.mjs';
import {resolveSizeGuide} from './smartstore-size-guide.mjs';
import {assertRequiredSellingPoints} from './smartstore-selling-points.mjs';
import * as cheerio from 'cheerio';
import {styleFromDetail} from './product.mjs';
const appRoot=path.dirname(fileURLToPath(import.meta.url));
const assetsRoot=path.join(appRoot,'public/smartstore-template');
const fontsRoot=path.join(appRoot,'public/fonts');
const PRETENDARD_FONT_FILES={
 pretSemi:'Pretendard-SemiBold.woff2',
 pretBold:'Pretendard-Bold.woff2',
 pretExtra:'Pretendard-ExtraBold.woff2',
 pop500:'Poppins-500.woff2',
 pop700:'Poppins-700.woff2',
};
let cachedTemplateAssetsPromise=null;
function loadStaticTemplateAssets(){
 if(!cachedTemplateAssetsPromise){
  cachedTemplateAssetsPromise=(async()=>{
   const entries=await Promise.all(
    TEMPLATE_ASSET_NAMES.filter(n=>!n.endsWith('.ttf')).map(async name=>{
     const b64=(await readFile(path.join(assetsRoot,name))).toString('base64');
     return [TEMPLATE_ASSET_BASE+name,'data:image/'+(name.endsWith('.png')?'png':name.endsWith('.gif')?'gif':'jpeg')+';base64,'+b64];
    })
   );
   const fontUrl='data:font/ttf;base64,'+(await readFile(path.join(assetsRoot,'GowunDodum-Regular.ttf'))).toString('base64');
   const pretendardFonts={};
   await Promise.all(Object.entries(PRETENDARD_FONT_FILES).map(async([k,fname])=>{
    try{
     pretendardFonts[k]='data:font/woff2;base64,'+(await readFile(path.join(fontsRoot,fname))).toString('base64');
    }catch{}
   }));
   return {assets:entries,fontUrl,pretendardFonts};
  })().catch(err=>{cachedTemplateAssetsPromise=null;throw err;});
 }
 return cachedTemplateAssetsPromise;
}
const inside=(root,file)=>file.startsWith(root+path.sep);
const normalize=s=>String(s).replace(/\s+/g,'').toLowerCase();
const imageExtension=/\.(jpe?g|png|webp)$/i;
function validStyle(p){if(!/^\d{5,8}$/.test(p?.style||''))throw Error('현재 상품의 품번을 확인해 주세요.');return String(p.style);}

async function sellingPointSource(product,folder,options){
 let text=product.officialDetailText||product.officialDescription||'';
 try{
  const html=await readFile(path.join(folder,'smartstore-official.html'),'utf8');
  if(styleFromDetail(html)!==product.style)throw Error('소구점 원문의 공식 품번이 다릅니다.');
  text=cheerio.load(html)('.prd_detail_content_gio').first().text().trim()||text;
 }catch(error){if(error.code!=='ENOENT')throw error;}
 return officialPointSource(product,folder,text,options);
}

export async function prefetchSmartstoreSellingPoints(product,folder,{dataRoot,signal,log}){
 const source=await sellingPointSource(product,folder,{dataRoot,signal,log,cachedOnly:true});
 if(!source.imageChecked)return;
 const file=path.join(dataRoot,'smartstore-details',product.style,'draft.json');
 const draft=await readFile(file,'utf8').then(JSON.parse).catch(error=>{if(error.code!=='ENOENT')throw error;});
 const existing=draft?.style===product.style&&draft.sourceUrl===product.sourceUrl&&draft.officialDetailHash===source.detailHash
  ?draft.sellingPoints:undefined;
 await reviewSellingPoints(product,source.text,{dataRoot,signal,log,existing,detailHash:source.detailHash,supplement:true,persist:false});
}

export async function prepareSmartstoreDetail(product,folder,{dataRoot=path.join(appRoot,'data'),mannequinRoots,photoRoots,desktop,signal,log,officialPaletteOptions={}}={}){
 const style=validStyle(product);const draftRoot=path.join(dataRoot,'smartstore-details',style);
 const configuredPhotoRoots=async()=>photoRoots||(mannequinRoots?(await Promise.all(mannequinRoots.map(root=>/^\d{6}$/.test(style)?resolveStylePhotoFolders(root,style):[path.join(root,style)]))).flat():undefined);
 let draft=null;try{draft=JSON.parse(await readFile(path.join(draftRoot,'draft.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(draft&&(String(draft.style)!==style||draft.sourceUrl!==product.sourceUrl))throw Error('상세페이지 준비 자료의 품번·공식 출처가 현재 상품과 다릅니다.');
 const imported=draft?.acceptAllFolderPhotos?null:importedPhotoSelection(product,draft);
 const prepared={style,includeBrandVideo:false,colorImages:{},colorSources:{},photoSources:{},storeColorPhotoHashes:{},sellingPoints:[],photoCount:0,photoFiles:{},providedImages:[],sourceUrl:product.sourceUrl,displayColors:[...product.colors]};
 let officialMainHash=null;
 if(product.images?.main)try{officialMainHash=createHash('sha256').update(await readFile(path.join(folder,'main.jpg'))).digest('hex');}catch(e){if(e.code!=='ENOENT')throw e;}
 if(draft){
  if(draft.headline)prepared.headline=String(draft.headline).slice(0,200);
  if(draft.sellingPoints){if(!Array.isArray(draft.sellingPoints)||draft.sellingPoints.some(p=>!p.title||!p.description||!p.evidence))throw Error('소구점의 공식 확인 근거를 함께 저장해 주세요.');prepared.sellingPoints=draft.sellingPoints.slice(0,4);}
 }
 // Preview, export and upload must re-check the current official wording, too.
 const omitPoints=await sellingPointsOmitted(product,dataRoot);prepared.omitSellingPoints=omitPoints;
 const checkedSource=await sellingPointSource(product,folder,{dataRoot,signal,log});
 const {text:sourceText,detailHash,imageChecked}=checkedSource;
 const review=await reviewSellingPoints(product,sourceText,{dataRoot,detailHash,signal,log,
  existing:draft?.officialDetailHash===detailHash?prepared.sellingPoints:undefined,supplement:imageChecked});
 prepared.sellingPoints=review.points;prepared.omitSellingPoints=false;prepared.sellingPointReview={status:review.status,message:review.message||''};
 if(draft){draft.sellingPoints=review.points;await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify(draft,null,2));}
 prepared.sellingPointSource={style,sourceUrl:product.sourceUrl,textHash:createHash('sha256').update(sourceText).digest('hex'),detailHash,imageChecked};

 const attach=async(color,file,allowedRoot)=>{
  if(!product.colors.includes(color))throw Error('현재 상품에 없는 색상의 마네킨 컷입니다: '+color);
  const canonicalRoot=await realpath(allowedRoot),canonical=await realpath(file);
  if(!inside(canonicalRoot,canonical)||!imageExtension.test(canonical))throw Error('마네킨 컷 파일 위치를 확인해 주세요.');
  const bytes=await readFile(canonical),sourceDigest=createHash('sha256').update(bytes).digest('hex');
  const sourceHash=draft?.photoMapping?.files?.find(r=>r.color===color&&(r.hash===sourceDigest||r.preparedHash===sourceDigest))?.hash||sourceDigest;
  // The current style folder is authoritative; an older import selection may
  // set ordering, but must not filter any of its current original photos.
  if(imported&&!draft?.acceptAllFolderPhotos&&!imported.get(color)?.includes(sourceHash))return;
  const meta=await sharp(bytes,{limitInputPixels:80000000}).metadata();
  if(!['jpeg','png','webp'].includes(meta.format))throw Error('지원하지 않는 마네킨 이미지 형식');
  const hash=createHash('sha256').update(bytes).update(draft?.acceptAllFolderPhotos?canonical:'').digest('hex').slice(0,24);const name='smartstore-photo-'+hash+'.jpg';
  await writeImmutablePhoto(path.join(folder,name),await readFile(await workingProductPhoto({bytes},product,{dataRoot})));
  const src='/smartstore-photo/'+hash;prepared.photoFiles[src]=name;
  if(sourceDigest===officialMainHash)prepared.photoSources[src]='official-model';
  prepared.colorImages[color]||=[];
  if(!prepared.colorImages[color].includes(src)){prepared.colorImages[color].push(src);(prepared.storeColorPhotoHashes[color]||=[]).push(sourceHash);prepared.photoCount++;}
 };
 if(draft?.acceptAllFolderPhotos){
  const photos=await findPhotos(product,{dataRoot,desktop,photoRoots:await configuredPhotoRoots()});
  const substitutions=[];
  const rank=photo=>{
   const digest=createHash('sha256').update(photo.bytes).digest('hex'),record=draft.photoMapping?.files?.find(r=>r.name===photo.name&&r.hash===digest);
   const color=product.colors.indexOf(record?.color),role=['front','back','side','detail'].indexOf(record?.role);
   const order=draft.importedColorPhotos?.find(g=>g.color===record?.color)?.hashes||[],index=order.indexOf(digest);
   const manual=draft.manualPhotoOrder?.style===product.style&&draft.manualPhotoOrder?.sourceUrl===product.sourceUrl?draft.manualPhotoOrder.groups?.find(g=>g.color===record?.color)?.hashes:undefined;
   const manualIndex=manual?.indexOf(digest)??-1;
   return [color<0?999:color,manualIndex<0?999:manualIndex,digest===draft.listingImages?.main?.sourceHash?0:1,role<0?99:role,index<0?999:index];
  };
  photos.sort((a,b)=>{const ar=rank(a),br=rank(b);for(let i=0;i<ar.length;i++)if(ar[i]!==br[i])return ar[i]-br[i];return a.file.localeCompare(b.file);});
  for(const photo of photos){
   const digest=createHash('sha256').update(photo.bytes).digest('hex'),record=draft.photoMapping?.files?.find(r=>r.name===photo.name&&r.hash===digest);
   const replacement=(draft.editedPhotoReplacements||[]).find(r=>r.sourceHash===digest&&r.sourceName===photo.name);
   if(replacement){
    if(!record||record.color!==replacement.sourceColor||!product.colors.includes(replacement.color)||!path.isAbsolute(replacement.file))throw Error('편집 사진의 원본과 색상을 다시 확인해 주세요.');
    const bytes=await readFile(replacement.file),hash=createHash('sha256').update(bytes).digest('hex');
    if(hash!==replacement.sha256)throw Error('편집 사진의 파일이 변경되었습니다. 다시 확인해 주세요.');
    substitutions.push(replacement);continue;
   }
   if(record?.role==='care-label'||(draft.careLabels||[]).some(r=>r.sourceName===photo.name&&r.sourceHash===digest))continue;
   if(record?.color&&record.role!=='provided'&&product.colors.includes(record.color)){await attach(record.color,photo.file,path.dirname(photo.file));continue;}
   const id=createHash('sha256').update(photo.name+'|'+digest).digest('hex').slice(0,24),src='/smartstore-photo/'+id,name='smartstore-photo-'+id+'.jpg';
   await writeImmutablePhoto(path.join(folder,name),await readFile(await workingProductPhoto(photo,product,{dataRoot})));prepared.photoFiles[src]=name;prepared.providedImages.push(src);prepared.photoCount++;
  }
  for(const replacement of substitutions)await attach(replacement.color,replacement.file,path.dirname(replacement.file));
 }else if(draft?.photos){
  if(!Array.isArray(draft.photos))throw Error('마네킨 컷 연결 자료를 확인해 주세요.');
  for(const group of draft.photos){if(!Array.isArray(group.files))throw Error('색상별 사진 목록이 필요합니다.');for(const relative of group.files){
   if(typeof relative!=='string'||path.isAbsolute(relative)||relative.split(/[\\/]/).includes('..'))throw Error('마네킨 컷은 준비 자료 폴더 안의 파일만 연결합니다.');
   await attach(group.color,path.resolve(draftRoot,relative),draftRoot);
  }}
  if(imported)for(const [color,hashes] of imported){
   const actual=prepared.storeColorPhotoHashes[color]||[],urls=prepared.colorImages[color]||[];
   const order=hashes.map(hash=>actual.indexOf(hash)).filter(i=>i>=0);
   prepared.colorImages[color]=order.map(i=>urls[i]);prepared.storeColorPhotoHashes[color]=order.map(i=>actual[i]);
  }
 }else{
  if(!mannequinRoots){mannequinRoots=await resolvePhotoParents({desktop});}
  for(const productRoot of await configuredPhotoRoots()){
   let entries;
   try{entries=await readdir(productRoot,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')continue;throw e;}
   // Unlabelled loose files are left for the assistant's visual mapping; never infer a product from a date filename.
   for(const color of product.colors||[]){
    const label=normalize(color).replace(/^\d+/,''),matches=[];
    for(const e of entries){
     if(e.isDirectory()&&[normalize(color),label].includes(normalize(e.name))){for(const file of (await readdir(path.join(productRoot,e.name))).sort())if(imageExtension.test(file))matches.push(path.join(productRoot,e.name,file));}
     else if(e.isFile()&&imageExtension.test(e.name)&&label&&normalize(e.name).includes(label))matches.push(path.join(productRoot,e.name));
    }
    for(const file of matches)await attach(color,file,productRoot);
   }
   if(prepared.photoCount)break;
  }
 }
 // The current style folder is authoritative; unknown colors are shown without color claims.
 if(draft?.trustedFolder&&!draft.acceptAllFolderPhotos&&draft.sourceUrl===product.sourceUrl){
  const current=new Set((await findPhotos(product,{dataRoot,desktop,photoRoots:await configuredPhotoRoots()})).map(p=>createHash('sha256').update(p.bytes).digest('hex')));
  const labels=new Set((draft.careLabels||[]).map(p=>p.sourceHash));
  const canonicalRoot=await realpath(draftRoot);
  for(const relative of draft.unmatchedPhotos||draft.providedPhotos||[]){
   if(typeof relative!=='string'||path.isAbsolute(relative)||relative.split(/[\\/]/).includes('..'))throw Error('마네킨 사진 연결 경로를 확인해 주세요.');
   const file=await realpath(path.join(draftRoot,relative));if(!inside(canonicalRoot,file))throw Error('마네킨 사진이 자료 폴더 밖에 있습니다.');
   const bytes=await readFile(file),digest=createHash('sha256').update(bytes).digest('hex');
   if(!current.has(digest)||labels.has(digest))continue;
   const id=createHash('sha256').update(digest).update(draft.acceptAllFolderPhotos?relative:'').digest('hex').slice(0,24),src='/smartstore-photo/'+id,name='smartstore-photo-'+id+'.jpg';
   if(prepared.photoFiles[src])continue;
   await writeImmutablePhoto(path.join(folder,name),await readFile(await workingProductPhoto({bytes},product,{dataRoot})));
   prepared.photoFiles[src]=name;prepared.providedImages.push(src);prepared.photoCount++;
  }
 }
 prepared.acceptAllFolderPhotos=!!draft?.acceptAllFolderPhotos;
 prepared.pendingPhotoCount=draft?.acceptAllFolderPhotos?0:prepared.providedImages.length;
 prepared.unclassifiedPhotoCount=prepared.providedImages.length;
 // The first detailed photo may be a side or close-up. Select only a
 // previously confirmed front image for each palette tile.
 if(prepared.acceptAllFolderPhotos){
  prepared.paletteImages={};
  const confirmed=[draft?.listingImages?.main,...(draft?.listingImages?.extras||[]),...(draft?.photoMapping?.files||[]).filter(r=>r.reviewed===true).map(r=>({...r,sourceHash:r.hash}))].filter(r=>r?.role==='front'&&r.color&&r.sourceHash);
  for(const entry of confirmed){
   const index=(prepared.storeColorPhotoHashes[entry.color]||[]).indexOf(entry.sourceHash);
   if(index>=0&&!prepared.paletteImages[entry.color])prepared.paletteImages[entry.color]=prepared.colorImages[entry.color][index];
  }
 }
 // Intro photos use the same explicit selection as the listing main image.
 prepared.heroImage=null;
 if(await readMainSelection(product,dataRoot)){
  const main=await originalListingMain(product,{dataRoot,photoRoots:await configuredPhotoRoots()});
  const bytes=await readFile(main),id=createHash('sha256').update(bytes).digest('hex').slice(0,24);
  const name='smartstore-photo-'+id+'.jpg',src='/smartstore-photo/'+id;
  await writeImmutablePhoto(path.join(folder,name),bytes);prepared.photoFiles[src]=name;prepared.heroImage=src;
  prepared.heroSource='store-mannequin';
 }
 prepared.storeColorPhotoCounts=Object.fromEntries(Object.entries(prepared.colorImages).map(([color,urls])=>[color,urls.length]));
 // Official fallback photos are separate from seller options and store mannequin claims.
 if(draft?.officialPhotos?.length){
  const detailHash=createHash('sha256').update(await readFile(path.join(folder,'detail.jpg'))).digest('hex');
  for(const group of draft.officialPhotos){
   if(prepared.colorImages[group.color]?.length)continue;
   if(!/^\d{2}\S+/.test(group.color)||group.sourceUrl!==product.sourceUrl||group.sourceImageUrl!==product.images.detail||group.sourceImageHash!==detailHash)throw Error('공식 보완 사진의 품번·색상·출처를 다시 확인해 주세요.');
   if(!group.files?.length)continue;
   if(!Array.isArray(group.files))throw Error('공식 보완 사진 목록을 확인해 주세요.');
   prepared.displayColors.push(group.color);prepared.displayColors=[...new Set(prepared.displayColors)].sort();
   for(const entry of group.files){
    if(prepared.colorImages[group.color]?.length>=2)break;
    if(typeof entry.file!=='string'||path.isAbsolute(entry.file)||entry.file.split(/[\\/]/).includes('..'))throw Error('공식 사진 파일 경로를 확인해 주세요.');
    const file=await realpath(path.join(draftRoot,entry.file)),canonicalRoot=await realpath(draftRoot);
    if(!inside(canonicalRoot,file))throw Error('공식 사진이 자료 폴더 밖에 있습니다.');
    const bytes=await readFile(file),hash=createHash('sha256').update(bytes).digest('hex');if(hash!==entry.sha256)throw Error('확인된 공식 사진 원본과 다릅니다.');
    const id=hash.slice(0,24),name='smartstore-photo-'+id+'.jpg',src='/smartstore-photo/'+id;
    await writeImmutablePhoto(path.join(folder,name),bytes);prepared.photoFiles[src]=name;prepared.colorImages[group.color]||=[];if(!prepared.colorImages[group.color].includes(src))prepared.colorImages[group.color].push(src);
   }
   prepared.colorSources[group.color]='official';
   if(prepared.paletteImages&&prepared.colorImages[group.color]?.length)prepared.paletteImages[group.color]=prepared.colorImages[group.color][0];
  }
 }
 // A reviewed front crop from the current official detail can fill a
 // palette gap without replacing or excluding any user-supplied photo.
 if(prepared.paletteImages&&Array.isArray(draft?.officialPaletteFronts)&&draft.officialPaletteFronts.length){
  const bytes=await readFile(path.join(folder,'detail.jpg'));
  const sourceHash=createHash('sha256').update(bytes).digest('hex');
  const meta=await sharp(bytes,{limitInputPixels:80000000}).metadata();
  for(const entry of draft.officialPaletteFronts){
   const r=entry.rect;
   if(prepared.paletteImages[entry.color]||!product.colors.includes(entry.color)||entry.verified!==true||entry.sourceUrl!==product.sourceUrl||entry.sourceImageUrl!==product.images.detail||entry.sourceImageHash!==sourceHash)continue;
   if(!r||!['left','top','width','height'].every(k=>Number.isInteger(r[k]))||r.left<0||r.top<0||r.width<100||r.height<100||r.left+r.width>meta.width||r.top+r.height>meta.height)continue;
   const output=await sharp(bytes).extract(r).jpeg({quality:95}).toBuffer(),id=createHash('sha256').update(output).digest('hex').slice(0,24),name='smartstore-photo-'+id+'.jpg',src='/smartstore-photo/'+id;
   await writeImmutablePhoto(path.join(folder,name),output);prepared.photoFiles[src]=name;prepared.paletteImages[entry.color]=src;
  }
 }
 await attachOfficialPalette(product,prepared,draft?.officialPalettePhotos,{folder,draftRoot});
 await prepareOfficialPalette(product,prepared,{...officialPaletteOptions,folder,dataRoot,signal,log,includeGallery:true});
 prepared.captionTones=await collectCaptionTones(product,folder);
 prepared.embeddedOfficialSections=await embeddedOfficialSections(product,folder,{dataRoot,smartstoreLayout:true});
 const fitGuide=await prepareFitGuide(product,folder,{dataRoot});
 if(fitGuide){prepared.fitGuide=fitGuide;Object.assign(prepared.photoFiles,fitGuide.photoFiles);}
 prepared.sizeGuide=await resolveSizeGuide(product,dataRoot);
 const p={...product,smartstoreDetail:prepared};
 return p;
}

export function localSmartstorePreview(p){
 const map=new Map(Object.entries(p.images).map(([key,src])=>[src,'/image/'+key]));
 if(p.images.detail)map.set(p.images.detail,'/image/detail');
 if(p.images.main)map.set(p.images.main,'/image/main-original');
 const pretendardFonts=Object.fromEntries(Object.entries(PRETENDARD_FONT_FILES).map(([k,fname])=>[k,'/fonts/'+fname]));
 return smartstoreDetailDocument(p,{assetBase:'/smartstore-template/',fontUrl:'/smartstore-template/GowunDodum-Regular.ttf',pretendardFonts,imageUrl:src=>map.get(src)||src});
}

export async function saveSmartstoreDetail(product,folder,output,options={}){
 const prepared=await prepareSmartstoreDetail(product,folder,options);
 return renderPreparedSmartstoreDetail(prepared,folder,output,options);
}

const officialResizeCache=new Map();
async function readResizedOfficialDataUri(filePath){
 const st=await stat(filePath);
 const cacheKey=`${filePath}:${st.size}:${st.mtimeMs}`;
 const hit=officialResizeCache.get(cacheKey);
 if(hit)return hit;
 const bytes=await readFile(filePath);
 const buf=await sharp(bytes).rotate().resize({width:860,withoutEnlargement:true}).jpeg({quality:96}).toBuffer();
 const uri='data:image/jpeg;base64,'+buf.toString('base64');
 if(officialResizeCache.size>=12)officialResizeCache.delete(officialResizeCache.keys().next().value);
 officialResizeCache.set(cacheKey,uri);
 return uri;
}

export async function renderPreparedSmartstoreDetail(p,folder,output,{signal,...options}={}){
 const includeVideo=options.includeVideo===true;
 const videoOptions={...productVideoOptions(p),...options.videoOptions};
 if(includeVideo)await requireBrandVideo(options.dataRoot,videoOptions);
 assertRequiredSellingPoints(p.smartstoreDetail);const data=new Map();
 const check=()=>{if(signal?.aborted)throw Error('상세페이지 만들기를 중단했습니다.');};check();
 const {assets:staticAssets,fontUrl,pretendardFonts}=await loadStaticTemplateAssets();
 for(const [k,v] of staticAssets)data.set(k,v);
 const officialEntries=Object.entries(p.images)
  .filter(([key,src])=>/^(detail|size|check|info|main|extra[12]|color[1-9]\d*_[123])$/.test(key)&&!(key!=='detail'&&key!=='main'&&p.images.detail&&src===p.images.detail));
 const photoEntries=Object.entries(p.smartstoreDetail.photoFiles);
 const [officialData,photoData]=await Promise.all([
  Promise.all(officialEntries.map(async([key,src])=>{
   check();
   try{
    const uri=await readResizedOfficialDataUri(path.join(folder,key+'.jpg'));
    return [key,src,uri];
   }catch(e){if(e.code==='ENOENT')throw Error('현재 상품의 '+key+' 원본 파일을 확인해 주세요.');throw e;}
  })),
  Promise.all(photoEntries.map(async([src,file])=>{
   check();
   const mime=({'.png':'image/png','.webp':'image/webp'})[path.extname(file).toLowerCase()]||'image/jpeg';
   const b64=(await readFile(path.join(folder,file))).toString('base64');
   return [src,'data:'+mime+';base64,'+b64];
  })),
 ]);
 for(const [key,src,val] of officialData){if(key!=='detail')data.set(src,val);}
 for(const [key,src,val] of officialData){if(key==='detail')data.set(src,val);}
 for(const [src,val] of photoData)data.set(src,val);
 const imageUrl=src=>{if(!data.has(src))throw Error('현재 상품에 연결되지 않은 상세 이미지: '+src);return data.get(src);};
 // Native ONE product tags are added by the editor, not baked into a bitmap.
 // Keep the functional HTML preview links out of a non-interactive PNG.
 const document=smartstoreDetailDocument(p,{imageUrl,fontUrl,pretendardFonts,includeVideo:false,includeNavigation:false,interactiveProductTags:false});
 const cacheRoot=options.renderCacheRoot||path.join(options.renderCacheBase||path.join(options.dataRoot||path.join(appRoot,'data'),'smartstore-render-cache'),'template-'+document.templateVariant);
 const cacheKey=await renderCacheKey(document.html+'<!--tile-12000-v2-->');let height,brandIntroHeight,videoAfterTop,footerTop,bannerTop,officialTop,photoRegions,renderCacheHit=false;
 let browser,page;const closePage=()=>page?.close().catch(()=>{});signal?.addEventListener('abort',closePage,{once:true});
 const partial=output+'.partial';
 try{
  const cached=await restoreRenderedDetail(cacheRoot,p.style,cacheKey,output);check();
  if(cached&&Array.isArray(cached.photoRegions)&&Number.isFinite(cached.brandIntroHeight)&&(!includeVideo||Number.isInteger(cached.videoAfterTop))&&Number.isInteger(cached.footerTop)&&Number.isInteger(cached.bannerTop)&&Number.isInteger(cached.officialTop)){height=cached.height;photoRegions=cached.photoRegions;brandIntroHeight=cached.brandIntroHeight;videoAfterTop=includeVideo?cached.videoAfterTop:null;footerTop=cached.footerTop;bannerTop=cached.bannerTop;officialTop=cached.officialTop;renderCacheHit=true;options.log?.('사진·문구·템플릿 일치 · 상세이미지 재사용');}
  else{
  browser=await acquireSharedHeadlessBrowser();check();
  page=await browser.newPage({viewport:{width:860,height:1200},deviceScaleFactor:1});
  await page.setContent(document.html);await page.evaluate(()=>Promise.all([document.fonts.ready,...[...document.images].map(i=>i.decode())]));check();
  height=await page.evaluate(()=>document.documentElement.scrollHeight);photoRegions=await page.evaluate(mannequinPhotoRegions);
  brandIntroHeight=0;
  videoAfterTop=includeVideo?await page.locator('[data-brand-video-heading]').evaluate(n=>Math.floor(n.getBoundingClientRect().bottom+scrollY)):null;
  const measureTop=async(selector,fallback)=>{
   const loc=page.locator(selector).first();
   if(!await loc.count())return fallback;
   return loc.evaluate(n=>Math.floor(n.getBoundingClientRect().top+scrollY));
  };
  officialTop=await measureTop('[data-official-detail]',0);
  bannerTop=await measureTop('[data-store-banner]',Math.max(officialTop,height-1));
  footerTop=await measureTop('[data-store-footer]',Math.max(bannerTop,height));
  if(height>150000)throw Error('상세페이지가 너무 깁니다. 사진 개수와 원본 길이를 확인해 주세요.');
  if(height<=12000){await page.screenshot({type:'png',fullPage:true,path:partial});check();}
  else{
   const layers=[];
   for(let top=0;top<height;top+=8192){
    check();
    const sliceH=Math.min(8192,height-top);
    await page.setViewportSize({width:860,height:sliceH});
    await page.evaluate(y=>window.scrollTo(0,y),top);
    const actualY=await page.evaluate(()=>window.scrollY);
    const offsetY=Math.max(0,top-actualY);
    const shot=await page.screenshot({type:'png',clip:{x:0,y:offsetY,width:860,height:sliceH}});
    layers.push({input:shot,left:0,top});
   }
   await sharp({create:{width:860,height,channels:3,background:'#fff'},limitInputPixels:false}).composite(layers).png({compressionLevel:2}).toFile(partial);check();
  }
  const {rename}=await import('node:fs/promises');await rename(partial,output);
  await cacheRenderedDetail(cacheRoot,p.style,cacheKey,output,height,{brandIntroHeight,videoAfterTop,footerTop,bannerTop,officialTop,photoRegions});
  }
  check();
  if(!options.cacheOnly)await registerLongPhotoLayout(await readFile(output),{style:p.style,regions:photoRegions,brandIntroHeight,videoAfterTop,officialTop,dataRoot:options.dataRoot||path.join(appRoot,'data')});
  // The editor upload only needs the rendered image, section boundaries and
  // existing brand video. Avoid generating the HTML, duplicate video and
  // separate banner/footer exports used by the manual download workflow.
  if(options.uploadOnly||options.cacheOnly)return {width:860,height,brandIntroHeight,videoAfterTop,footerTop,bannerTop,officialTop,photoCount:p.smartstoreDetail.photoCount,includeVideo,videoOptions,renderCacheHit};
  const stem=output.replace(/\.[^.]+$/,'');
  const video=includeVideo?await exportBrandVideo(stem,options.dataRoot,videoOptions):null;check();
  const bannerPath=stem+'_스토어배너.png';
  const footerPath=stem+'_구매혜택부터하단.png';
  const videoGuidePath=includeVideo?stem+'_영상안내.txt':null;
  const writes=[
   writeFile(stem+'.html',smartstoreDetailDocument(p,{imageUrl,fontUrl,pretendardFonts,includeVideo,videoUrl:video?encodeURIComponent(video.filename):undefined}).html),
   sharp(output,{limitInputPixels:false}).extract({left:0,top:bannerTop,width:860,height:footerTop-bannerTop}).png({compressionLevel:6}).toFile(bannerPath),
   writeFile(stem+'_배너연결주소.txt','https://shopping.naver.com/window/department/store/101731950\n자동 업로드 마지막 단계에서 ONE 편집기의 사진 링크로 연결하고 재진입 검증합니다.\n'),
   sharp(output,{limitInputPixels:false}).extract({left:0,top:footerTop,width:860,height:height-footerTop}).png({compressionLevel:6}).toFile(footerPath),
  ];
  if(includeVideo&&video){
   writes.push(writeFile(videoGuidePath,'공통 MP4: '+video.filename+'\n선택한 템플릿의 브랜드 소개와 영상 제목 뒤에 SmartEditor ONE 동영상 첨부로 넣습니다.\n긴 PNG에는 동영상이 들어가지 않습니다. HTML은 로컬 미리보기용이며 판매자센터 동영상 업로드를 대신하지 않습니다.\n로컬 미리보기: 무음 자동재생·반복. 네이버 판매페이지 자동재생: 미검증.\n'));
  }
  await Promise.all(writes);
  const result={width:860,height,brandIntroHeight,videoAfterTop,footerTop,bannerTop,officialTop,bannerPath,footerPath,template:document.template,templateVariant:document.templateVariant,templateLabel:document.templateLabel,photoCount:p.smartstoreDetail.photoCount,points:document.points,htmlPath:stem+'.html',includeVideo,videoOptions,videoPath:video?.path||null,videoSha256:video?.sha256||null,videoGuidePath,previewVideoPlayback:video?.previewPlayback||null,storeVideoPlayback:video?.storePlayback||'disabled',renderCacheHit};
  await writeFile(stem+'_제작정보.json',JSON.stringify({style:p.style,sourceUrl:p.sourceUrl,...result},null,2));return result;
 }finally{signal?.removeEventListener('abort',closePage);await closePage();if(browser)releaseSharedHeadlessBrowser(browser);await unlink(partial).catch(e=>{if(e.code!=='ENOENT')throw e;});}
}
