export const TEMPLATE_HEADLINE_LIMIT=120;
export function validateTemplateHeadline(value){
 if(typeof value!=='string'||value.length>TEMPLATE_HEADLINE_LIMIT)throw Error('메인 제목은 120자 이내로 입력해 주세요.');
 return value.replace(/\r\n?/g,'\n');
}
export function templateMainHeadline(product,fallback='',variant=3){
 const key='templateHeadline3';
 const value=typeof product?.[key]==='string'&&product[key].trim()?product[key]:product?.templateHeadline;
 const custom=typeof value==='string'?value.slice(0,TEMPLATE_HEADLINE_LIMIT).replace(/\r\n?/g,'\n').trim():'';
 return custom||fallback;
}

export function templateHeadlineEdits(product,title){
 const clean=validateTemplateHeadline(title);
 return {templateHeadline:clean,templateHeadline3:clean};
}
