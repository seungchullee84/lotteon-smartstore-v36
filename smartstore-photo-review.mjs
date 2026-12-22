export function assignPhotoRolesByOrder(items){
 const counts=new Map();
 for(const item of items){
  const manual=item.roleMode==='manual'&&roles.has(item.role);item.roleMode=manual?'manual':'order';
  if(manual)item.roleDefaulted=false;
  if(!item.color||['care-label','excluded'].includes(item.role))continue;
  const index=counts.get(item.color)||0;
  if(!manual){item.role=index===0?'front':index===1?'side':'detail';item.roleDefaulted=true;}
  counts.set(item.color,index+1);
 }
 return items;
}
import {readFile,writeFile,mkdir,stat,rename} from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {findPhotos,photoDigest} from './smartstore-photo-files.mjs';
import {readPhotoBytes} from './smartstore-photo-byte-cache.mjs';
import {readPhotoMappings,savePhotoMappings} from './smartstore-photo-mapping-cache.mjs';
import {saveCareLabelSelection} from './smartstore-care-label.mjs';
import sharp from 'sharp';
import {selectedMainPhoto,saveMainSelection} from './smartstore-main-selection.mjs';
import {photoReviewChips} from './smartstore-photo-review-chips.mjs';
import {readPhotoFileSelection,savePhotoFileSelection} from './smartstore-photo-file-selection.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const inventories=new Map(),thumbnails=new Map();
const inventoryKey=(p,{dataRoot,photoRoots,desktop})=>JSON.stringify([path.resolve(dataRoot),p.style,p.sourceUrl,p.colors,photoRoots,desktop]);
const stamp=s=>s.size+':'+s.mtimeMs+':'+s.ctimeMs;
const roles=new Set(['front','back','side','detail','care-label','excluded']);
const validRoleMode=item=>(item.roleMode===undefined||['manual','order'].includes(item.roleMode))&&(item.roleMode!=='manual'||roles.has(item.role));
export function numberedPhotoColors(colors){const number=c=>{const n=Number(String(c).match(/^\s*(\d{1,2})(?!\d)/)?.[1]);return n>=1&&n<=99?n:100;};return [...colors].sort((a,b)=>number(a)-number(b));}
const selectionFile=(dataRoot,p)=>{if(!/^\d{6}$/.test(p.style))throw Error('사진 품번을 확인해 주세요.');return path.join(dataRoot,'smartstore-photo-review-drafts',p.style+'.json');};
async function draftFor(dataRoot,p){try{const d=JSON.parse(await readFile(path.join(dataRoot,'smartstore-details',p.style,'draft.json'),'utf8'));return d.sourceUrl===p.sourceUrl?d:{};}catch(e){if(e.code!=='ENOENT')throw e;return {};}}
export async function photoReview(product,{dataRoot,officialFolder,...options}){
 const [photos,draft,saved]=await Promise.all([findPhotos(product,{...options,dataRoot,includeExcluded:true}),draftFor(dataRoot,product),readPhotoMappings(dataRoot,product)]);
 const key=inventoryKey(product,{...options,dataRoot}),inventory=new Map(await Promise.all(photos.map(async p=>[p.id,{file:p.file,stamp:stamp(await stat(p.file))}])));
 inventories.delete(key);inventories.set(key,inventory);while(inventories.size>3)inventories.delete(inventories.keys().next().value);
 const items=photos.map(p=>{const id=photoDigest(p.bytes),mapping=saved.find(r=>r.hash===id&&r.reviewed)||draft.photoMapping?.files?.find(r=>r.hash===id);const care=draft.careLabels?.some(r=>r.sourceHash===id);return {id:p.id,hash:id,name:p.name,main:false,color:mapping?.color||'',role:care?'care-label':roles.has(mapping?.role)?mapping.role:'',reviewed:!!mapping?.reviewed};});
 const applied=new Map((await readPhotoFileSelection(dataRoot,product)).map(item=>[item.id,item]));
 for(const item of items){const choice=applied.get(item.id);if(choice?.hash===item.hash){item.role=choice.role;item.color=choice.color;item.roleMode=choice.roleMode;item.reviewed=true;}}
 let mainId=null;
 try{mainId=(await selectedMainPhoto(photos,product,dataRoot)).id;}
 catch(error){if(!['MAIN_PHOTO_SELECTION_REQUIRED','MAIN_PHOTO_SELECTION_CHANGED'].includes(error.code))throw error;}
 const revision=hash(JSON.stringify([product.style,product.sourceUrl,product.colors,items.map(p=>[p.id,p.name])]));
 let automatic;try{automatic=JSON.parse(await readFile(path.join(dataRoot,'smartstore-photo-color-drafts',product.style+'.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 if(automatic?.sourceUrl===product.sourceUrl&&JSON.stringify(automatic.colors)===JSON.stringify(product.colors))for(const item of items){const suggested=automatic.files.find(p=>p.hash===item.hash);if(suggested&&!item.reviewed){if(!item.color&&product.colors.includes(suggested.color)){item.color=suggested.color;item.colorSuggested=true;}if(suggested.careLabel){item.role='care-label';item.color='';item.labelSuggested=true;}}}
 let selection;try{selection=JSON.parse(await readFile(selectionFile(dataRoot,product),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const samePhotoSet=selection?.sourceUrl===product.sourceUrl&&Array.isArray(selection.items)&&selection.items.length===items.length&&items.every(it=>selection.items.some(s=>s.id===it.id));
 const match=selection?.sourceUrl===product.sourceUrl&&(selection.revision===revision||samePhotoSet);
 if(match)for(const item of items){const saved=selection.items.find(i=>i.id===item.id);if(saved&&(saved.color===''||product.colors.includes(saved.color))&&(saved.role===''||roles.has(saved.role))){const manual=selection.roleSelectionVersion===2&&saved.roleMode==='manual'&&roles.has(saved.role);if(saved.color||saved.colorOverride){item.color=saved.color;item.colorSuggested=false;}if(saved.role&&(manual||!item.labelSuggested||saved.roleOverride!==false||saved.colorOverride))item.role=saved.role;item.roleMode=manual?'manual':'order';item.colorOverride=!!saved.colorOverride;item.roleOverride=saved.roleOverride??true;}}
 // Older drafts could contain an automatic filename-based choice. Only explicit drafts override an applied selection.
 if(match&&selection.mainSelectionVersion===2&&Object.hasOwn(selection,'mainId')&&(selection.mainId===null||items.some(p=>p.id===selection.mainId)))mainId=selection.mainId;for(const item of items)item.main=item.id===mainId;
 // This is a user-requested initial choice, not a confirmed angle analysis.
 for(const item of items)if(!item.role){item.role='detail';item.roleDefaulted=true;}
 const savedOrder=match?selection.items.map(item=>item.id):null;
 const appliedOrder=draft.manualPhotoOrder?.style===product.style&&draft.manualPhotoOrder?.sourceUrl===product.sourceUrl?draft.manualPhotoOrder.groups.flatMap(group=>group.hashes):[];
 if(savedOrder||appliedOrder.length){const ranks=new Map((savedOrder||appliedOrder).map((id,index)=>[id,index]));items.sort((a,b)=>(ranks.get(savedOrder?a.id:a.hash)??Infinity)-(ranks.get(savedOrder?b.id:b.hash)??Infinity));}
 assignPhotoRolesByOrder(items);
 const customColors=Array.isArray(product.customColors)?product.customColors.filter(c=>product.colors.includes(c)):[];
 const result={mainId,roleSelectionVersion:2,style:product.style,sourceUrl:product.sourceUrl,colors:numberedPhotoColors(product.colors),customColors,colorChips:await photoReviewChips(product,officialFolder),revision,items,selectionSavedAt:match?selection.savedAt:null};inventory.review=result;return result;
}
export function fastUpdatePhotoReviewColors(previousProduct,updatedProduct,options){
 const prevKey=inventoryKey(previousProduct,options);
 const existing=inventories.get(prevKey);
 if(!existing?.review)return null;
 const nextKey=inventoryKey(updatedProduct,options);
 const review=existing.review;
 const revision=hash(JSON.stringify([updatedProduct.style,updatedProduct.sourceUrl,updatedProduct.colors,review.items.map(p=>[p.id,p.name])]));
 const customColors=Array.isArray(updatedProduct.customColors)?updatedProduct.customColors.filter(c=>updatedProduct.colors.includes(c)):[];
 const nextReview={...review,colors:numberedPhotoColors(updatedProduct.colors),customColors,revision};
 existing.review=nextReview;
 if(nextKey!==prevKey){
  inventories.delete(prevKey);
  inventories.set(nextKey,existing);
 }
 return nextReview;
}
export async function savePhotoReviewDraft(product,input,options){
 const current=inventories.get(inventoryKey(product,options))?.review||await photoReview(product,options);
 if(input.channel!=='smartstore'||input.style!==current.style||input.sourceUrl!==current.sourceUrl||input.revision!==current.revision)throw Error('상품 또는 사진 폴더가 변경됐습니다. 다시 열어 주세요.');
 if(!Array.isArray(input.items)||input.items.length!==current.items.length)throw Error('사진 선택 목록을 다시 확인해 주세요.');
 const ids=new Set();for(const i of input.items){if(ids.has(i.id)||!current.items.some(p=>p.id===i.id)||(i.color!==''&&!current.colors.includes(i.color))||(i.role!==''&&!roles.has(i.role))||!validRoleMode(i))throw Error('사진 선택 값을 확인해 주세요.');ids.add(i.id);}
 const mainId=Object.hasOwn(input,'mainId')?input.mainId:current.mainId;
 if(mainId!==null&&!current.items.some(p=>p.id===mainId))throw Error('대표사진 선택을 확인해 주세요.');
 assignPhotoRolesByOrder(input.items);
 const file=selectionFile(options.dataRoot,product),temporary=file+'.'+randomUUID()+'.tmp',savedAt=new Date().toISOString();
 await mkdir(path.dirname(file),{recursive:true});await writeFile(temporary,JSON.stringify({style:product.style,sourceUrl:product.sourceUrl,revision:current.revision,savedAt,mainSelectionVersion:2,roleSelectionVersion:2,mainId,items:input.items.map(({id,color,role,roleMode,colorOverride,roleOverride})=>({id,color,role,roleMode,colorOverride:!!colorOverride,roleOverride:roleOverride??true}))},null,2));await rename(temporary,file);current.mainId=mainId;for(const item of current.items)item.main=item.id===mainId;return {savedAt};
}
export async function photoReviewThumbnail(product,id,options){
 const key=inventoryKey(product,options);if(!inventories.has(key))await photoReview(product,options);
 const source=inventories.get(key)?.get(id);if(!source)return null;
 let current;try{current=stamp(await stat(source.file));}catch(e){if(e.code==='ENOENT')return null;throw e;}
 if(current!==source.stamp)return null;
 const cacheKey=id+'|'+current;if(thumbnails.has(cacheKey))return thumbnails.get(cacheKey);
 const promise=(async()=>{const bytes=await readPhotoBytes(source.file);if(hash(source.file+'|'+photoDigest(bytes)).slice(0,20)!==id)return null;return sharp(bytes).rotate().resize({width:400,withoutEnlargement:true}).jpeg().toBuffer();})();
 thumbnails.set(cacheKey,promise);while(thumbnails.size>96)thumbnails.delete(thumbnails.keys().next().value);
 try{const result=await promise;if(!result)thumbnails.delete(cacheKey);return result;}catch(e){thumbnails.delete(cacheKey);throw e;}
}
export function validatePhotoReview(current,input){
 if(input.channel!=='smartstore'||input.style!==current.style||input.sourceUrl!==current.sourceUrl||input.revision!==current.revision)throw Error('상품 또는 사진 폴더가 변경됐습니다. 사진 목록을 다시 열어 주세요.');
 if(!Array.isArray(input.items)||input.items.length!==current.items.length)throw Error('모든 사진의 색상과 구도를 확인해 주세요.');
 const seen=new Set();for(const item of input.items){if(seen.has(item.id)||!current.items.some(p=>p.id===item.id)||!roles.has(item.role)||!validRoleMode(item)||(!['care-label','excluded'].includes(item.role)&&!current.colors.includes(item.color)))throw Error('사진별 색상과 구도를 모두 선택해 주세요.');seen.add(item.id);}
 assignPhotoRolesByOrder(input.items);
 const duplicates=new Map();for(const item of input.items){
  if(item.role==='excluded')continue;
  const photo=current.items.find(p=>p.id===item.id),selection=item.role+'|'+(item.role==='care-label'?'':item.color),previous=duplicates.get(photo.hash);
  if(previous&&previous.selection!==selection)throw Error('같은 사진인 '+previous.name+'와 '+photo.name+'의 색상·구도가 다릅니다. 사용할 사본만 남기고 나머지는 사용 안 함으로 지정해 주세요.');
  duplicates.set(photo.hash,{selection,name:photo.name});
 }
 if(input.items.filter(p=>p.role==='care-label').length>3)throw Error('케어라벨은 최대 3장입니다.');
 const mainId=Object.hasOwn(input,'mainId')?input.mainId:current.mainId;const main=input.items.find(i=>i.id===mainId);if(!main||['care-label','excluded'].includes(main.role))throw Object.assign(Error('대표사진을 한 장 선택해 주세요. 케어라벨·사용 안 함 사진은 대표가 될 수 없습니다.'),{code:'MAIN_PHOTO_SELECTION_REQUIRED'});
 return input.items;
}
export async function savePhotoReview(product,input,{dataRoot,...options}){
 const current=await photoReview(product,{dataRoot,...options});const items=validatePhotoReview(current,input);
 const photos=await findPhotos(product,{...options,dataRoot,includeExcluded:true});if(hash(JSON.stringify([product.style,product.sourceUrl,product.colors,photos.map(p=>[p.id,p.name])]))!==current.revision)throw Error('사진 폴더가 변경됐습니다. 다시 열어 주세요.');
 const mainId=Object.hasOwn(input,'mainId')?input.mainId:current.mainId;
 await saveMainSelection(product,photos.find(p=>p.id===mainId),dataRoot);
 const reviewedAt=new Date().toISOString(),root=path.join(dataRoot,'smartstore-details',product.style),draft=await draftFor(dataRoot,product);
 const activeHashes=new Set(items.filter(item=>item.role!=='excluded').map(item=>current.items.find(photo=>photo.id===item.id).hash));
 const mappings=items.filter(item=>item.role!=='excluded'||!activeHashes.has(current.items.find(photo=>photo.id===item.id).hash));
 await savePhotoMappings(dataRoot,product,mappings.map(p=>({hash:current.items.find(i=>i.id===p.id).hash,color:['care-label','excluded'].includes(p.role)?'':p.color,role:p.role,reviewed:true,reviewedAt,reviewedBy:'사용자 사진 선택',reviewBasis:'등록기 사진별 색상·구도·사용 여부 직접 선택'})));
 await mkdir(path.join(dataRoot,'smartstore-photo-label-cache'),{recursive:true});
 for(const p of mappings)await writeFile(path.join(dataRoot,'smartstore-photo-label-cache',current.items.find(i=>i.id===p.id).hash+'.json'),JSON.stringify({version:1,label:p.role==='care-label',reviewed:true}));
 draft.careLabels=await saveCareLabelSelection(root,photos.filter(p=>items.find(i=>i.id===p.id)?.role==='care-label'));
 draft.manualPhotoOrder={style:product.style,sourceUrl:product.sourceUrl,groups:current.colors.map(color=>({color,hashes:items.filter(item=>item.color===color&&!['care-label','excluded'].includes(item.role)).map(item=>current.items.find(photo=>photo.id===item.id).hash)}))};
 await mkdir(root,{recursive:true});await writeFile(path.join(root,'draft.json'),JSON.stringify({...draft,style:product.style,sourceUrl:product.sourceUrl},null,2));
 await savePhotoReviewDraft(product,{...input,mainId},{dataRoot,...options});
 await savePhotoFileSelection(dataRoot,product,items.map(item=>({...item,hash:current.items.find(photo=>photo.id===item.id).hash,name:current.items.find(photo=>photo.id===item.id).name})));
 return {count:items.length};
}
