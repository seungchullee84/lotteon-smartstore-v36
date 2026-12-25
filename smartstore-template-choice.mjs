export const DEFAULT_SMARTSTORE_TEMPLATE=3;
export function resolveDetailTemplate(value){
 if(value===undefined||value===null||value===1||value==='1'||value===2||value==='2'||value===3||value==='3'){
  return DEFAULT_SMARTSTORE_TEMPLATE;
 }
 throw Error('스마트스토어 상세는 네이티브 단독 구성(템플릿 3)만 지원합니다.');
}
