import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import path from 'node:path';
import {channelCategoryPath} from './category.mjs';
import {validateTemplateHeadline} from './smartstore-template-headline.mjs';
import {readManualLotteCategory} from './lotte-category-choice.mjs';

const strings=['name','gender','material','country','washing','manufactured','keywords','smartstoreName','templateHeadline','templateHeadline1','templateHeadline2','templateHeadline3','seoTopText','seoBottomText'];
const categories=['commonMiddle','commonSmall','channelMiddle','channelSmall'];
const allowed=new Set([...strings,...categories,'consumerPrice','colors','customColors','sizes','lotteCategorySelection']);
export function normalizeCustomColorName(raw){
 const clean=String(raw??'').trim().replace(/\s+/g,'');
 if(!clean||clean.length>30||/[,<>'"\\/]/.test(clean))return '';
 return clean;
}
function mergeNumberedColors(baseColors,extraColors){
 const seen=new Set();
 const merged=[];
 for(const c of [...(Array.isArray(baseColors)?baseColors:[]),...(Array.isArray(extraColors)?extraColors:[])]){
  const val=String(c??'').trim();
  if(!val||seen.has(val))continue;
  seen.add(val);
  merged.push(val);
 }
 const num=c=>{const n=Number(String(c).match(/^\s*(\d{1,2})(?!\d)/)?.[1]);return n>=1&&n<=99?n:100;};
 return merged.sort((a,b)=>num(a)-num(b));
}
export function validateProductEdits(record,expectedStyle=record?.style){
 if(!/^\d{6}$/.test(record?.style||'')||record.style!==expectedStyle)throw Error('수정 정보의 품번이 현재 상품과 다릅니다.');
 if(!record.fields||typeof record.fields!=='object'||Array.isArray(record.fields))throw Error('수정 항목을 확인해 주세요.');
 const fields={};
 for(const [key,value] of Object.entries(record.fields)){
  if(!allowed.has(key)||typeof value!=='string'||value.length>2000)throw Error('저장할 수 없는 수정 항목입니다: '+key);
  if(key==='consumerPrice'&&value!==''&&(!Number.isSafeInteger(Number(value))||Number(value)<0||Number(value)>100000000))throw Error('소비자가 수정값을 확인해 주세요.');
  if(key==='lotteCategorySelection'&&value){const selection=JSON.parse(value);if(selection.version!==1||selection.style!==record.style||!selection.category)throw Error('직접 선택한 분류의 품번을 확인해 주세요.');}
  fields[key]=/^templateHeadline[123]?$/.test(key)?validateTemplateHeadline(value):value;
 }
 return {style:record.style,fields};
}
export function applyProductEdits(product,record){
 if(!record){
  if(Array.isArray(product?.customColors)&&product.customColors.length){
   return {...product,customColors:[],...(Array.isArray(product.officialColors)?{colors:[...product.officialColors]}:{})};
  }
  return product;
 }
 const {fields}=validateProductEdits(record,product.style);
 const officialColors=Array.isArray(product.officialColors)?[...product.officialColors]:(Array.isArray(product.colors)?[...product.colors]:[]);
 const result={...product,officialColors,category:{...product.category},userEditedFields:{...fields}};
 let manual=null,invalidManual=false;
 if(fields.lotteCategorySelection){try{manual=readManualLotteCategory({...product,gender:fields.gender||product.gender},JSON.parse(fields.lotteCategorySelection),{checkCurrent:false});}catch{invalidManual=true;delete result.userEditedFields.lotteCategorySelection;}}
 for(const [key,value] of Object.entries(fields)){
  if(key==='lotteCategorySelection'||key==='customColors')continue;
  if(invalidManual&&categories.includes(key)){delete result.userEditedFields[key];continue;}
  // A previous unreadable-material blank must not erase a fresh official reading or lock out recovery.
  if(key==='material'&&!value.trim()){delete result.userEditedFields.material;continue;}
  if(categories.includes(key))result.category[key]=value;
  else if(key==='colors'||key==='sizes')result[key]=value.split(',').map(s=>s.replace(/\s+/g,'')).filter(Boolean);
  else if(key==='consumerPrice')result[key]=value===''?'':Number(value);
  else result[key]=value;
 }
 if(Object.hasOwn(fields,'customColors')){
  const parsedCustom=[...new Set(fields.customColors.split(',').map(normalizeCustomColorName).filter(Boolean))];
  const base=Object.hasOwn(fields,'colors')?result.colors:officialColors;
  const extraOnly=parsedCustom.filter(c=>!base.includes(c));
  result.customColors=extraOnly;
  result.colors=extraOnly.length?mergeNumberedColors(base,extraOnly):[...base];
 }else{
  result.customColors=[];
  if(!Object.hasOwn(fields,'colors')&&officialColors.length)result.colors=[...officialColors];
 }
 if(Object.hasOwn(fields,'smartstoreName'))result.smartstoreNameUserEdited=true;
 if(manual)result.category=manual;
 else{
  if(Object.hasOwn(fields,'lotteCategorySelection')||Object.keys(fields).some(key=>categories.includes(key)))delete result.category.manualSelection;
  if(['니트머플러','남성내의','머플러'].includes(result.category.channelSmall?.trim()))result.category=channelCategoryPath(result.category);
 }
 return result;
}
export function createProductEditStore(dataRoot){
 const root=path.join(dataRoot,'product-edits');let writes=Promise.resolve();
 const file=style=>{validateProductEdits({style,fields:{}});return path.join(root,style+'.json');};
 async function read(style){try{return validateProductEdits(JSON.parse(await readFile(file(style),'utf8')),style);}catch(error){if(error.code==='ENOENT')return null;throw error;}}
 return {
  read,
  async apply(product){return applyProductEdits(product,await read(product.style));},
  save(record,expectedStyle){
   const clean=validateProductEdits(record,expectedStyle);
   const operation=writes.catch(()=>{}).then(async()=>{
    const old=await read(clean.style),merged={style:clean.style,fields:{...old?.fields,...clean.fields},updatedAt:new Date().toISOString()};
    await mkdir(root,{recursive:true});const target=file(clean.style);await writeFile(target+'.tmp',JSON.stringify(merged,null,2));await rename(target+'.tmp',target);return merged;
   });writes=operation;return operation;
  },
  clearFields(style,keys=[]){
   validateProductEdits({style,fields:{}},style);
   const drop=new Set(keys);
   const operation=writes.catch(()=>{}).then(async()=>{
    const old=await read(style);
    if(!old)return null;
    const next=Object.fromEntries(Object.entries(old.fields).filter(([k])=>!drop.has(k)));
    const target=file(style);
    if(!Object.keys(next).length){
     await unlink(target).catch(()=>{});
     return null;
    }
    const merged={style,fields:next,updatedAt:new Date().toISOString()};
    await mkdir(root,{recursive:true});await writeFile(target+'.tmp',JSON.stringify(merged,null,2));await rename(target+'.tmp',target);return merged;
   });writes=operation;return operation;
  }
 };
}
