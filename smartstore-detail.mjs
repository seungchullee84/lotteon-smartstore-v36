import * as one from './smartstore-template-one.mjs';
import * as three from './smartstore-template-three-native.mjs';
import {resolveDetailTemplate} from './smartstore-template-choice.mjs';
import {assertSellingPointDisplay} from './smartstore-selling-points.mjs';
export {TEMPLATE_ASSET_BASE,mannequinWearingNote,productSellingPoints} from './smartstore-template-one.mjs';
export const TEMPLATE_ASSET_NAMES=[...new Set([...three.TEMPLATE_ASSET_NAMES])];
export const SMARTSTORE_DETAIL_TEMPLATE=three.SMARTSTORE_NATIVE_TEMPLATE_VERSION;
function selected(product,options){
 if(product.smartstoreDetail?.sellingPoints?.length)assertSellingPointDisplay(product.smartstoreDetail.sellingPoints);
 const variant=resolveDetailTemplate(options.detailTemplate??product.detailTemplate);
 return {renderer:three,variant,label:'템플릿 3 (네이티브)'};
}
export function buildSmartstoreDetail(product,options={}){
 const {renderer,variant,label}=selected(product,options);
 return {...renderer.buildSmartstoreDetail(product,options),templateVariant:variant,templateLabel:label};
}
export function smartstoreDetailDocument(product,options={}){
 const {renderer,variant,label}=selected(product,options);
 return {...renderer.smartstoreDetailDocument(product,options),templateVariant:variant,templateLabel:label};
}
