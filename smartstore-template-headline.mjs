export const TEMPLATE_HEADLINE_LIMIT=120;
export function validateTemplateHeadline(value){
 if(typeof value!=='string'||value.length>TEMPLATE_HEADLINE_LIMIT)throw Error('메인 제목은 120자 이내로 입력해 주세요.');
 return value.replace(/\r\n?/g,'\n');
}
export function templateMainHeadline(product,fallback='',variant=product?.detailTemplate){
 const key=variant===1||variant===2||variant===3?'templateHeadline'+variant:'templateHeadline';
 const value=typeof product?.[key]==='string'?product[key]:product?.templateHeadline;
 const custom=typeof value==='string'?value.slice(0,TEMPLATE_HEADLINE_LIMIT).replace(/\r\n?/g,'\n').trim():'';
 return custom||fallback;
}

export function templateHeadlineEdits(product,title,variant){
 if(variant!==1&&variant!==2&&variant!==3)throw Error('템플릿 1, 2 또는 3을 선택해 주세요.');
 const clean=validateTemplateHeadline(title);
 const out={templateHeadline:clean,['templateHeadline'+variant]:clean};
 for(const n of [1,2,3]){
  if(n===variant)continue;
  out['templateHeadline'+n]=validateTemplateHeadline(product?.['templateHeadline'+n]??product?.templateHeadline??'');
 }
 return out;
}
