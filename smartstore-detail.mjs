import * as one from './smartstore-template-one.mjs';
import * as two from './smartstore-template-two.mjs';
import * as three from './smartstore-template-three-native.mjs';
import {resolveDetailTemplate} from './smartstore-template-choice.mjs';
import {assertSellingPointDisplay} from './smartstore-selling-points.mjs';
export {TEMPLATE_ASSET_BASE,mannequinWearingNote,productSellingPoints} from './smartstore-template-one.mjs';
export const TEMPLATE_ASSET_NAMES=[...new Set([...one.TEMPLATE_ASSET_NAMES,...two.TEMPLATE_ASSET_NAMES,...three.TEMPLATE_ASSET_NAMES])];
export const SMARTSTORE_DETAIL_TEMPLATE=one.SMARTSTORE_DETAIL_TEMPLATE;
function selected(product,options){
 if(product.smartstoreDetail?.sellingPoints?.length)assertSellingPointDisplay(product.smartstoreDetail.sellingPoints);
 const variant=resolveDetailTemplate(options.detailTemplate??product.detailTemplate);
 const renderer=variant===3?three:(variant===2?two:one);
 const label=variant===3?'템플릿 3 (네이티브)':'템플릿 '+variant;
 return {renderer,variant,label};
}
export function buildSmartstoreDetail(product,options={}){
 const {renderer,variant,label}=selected(product,options);
 return {...renderer.buildSmartstoreDetail(product,options),templateVariant:variant,templateLabel:label};
}
export function smartstoreDetailDocument(product,options={}){
 const {renderer,variant,label}=selected(product,options);
 return {...renderer.smartstoreDetailDocument(product,options),templateVariant:variant,templateLabel:label};
}
