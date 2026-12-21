export const isSmartstoreDetailEditUrl=url=>/^https:\/\/sell\.smartstore\.naver\.com\/(?:#\/)?products\/edit\/\d+(?:\?[^#]*)?$/.test(String(url));
const NCP_CONTENT_FRAME_RE=/\/ncp\/#\/mg(?:-popup)?\//;
const SCOPE_DOM_METHODS=new Set([
 'locator','getByRole','getByText','getByLabel','getByPlaceholder','getByAltText','getByTitle','getByTestId',
 'evaluate','evaluateHandle','waitForFunction','waitForSelector','$','$$','$eval','$$eval','frameLocator','content',
]);
export function findSmartstoreContentFrame(page){
 const raw=page?.__rawPage||page;
 if(!raw||typeof raw.frames!=='function')return null;
 const pinned=raw.__smartstoreContentFrame;
 if(pinned&&!pinned.isDetached?.()&&raw.frames().includes(pinned))return pinned;
 return raw.frames().find(f=>!f.isDetached?.()&&NCP_CONTENT_FRAME_RE.test(f.url()))||null;
}
const SCOPE_PROXY_CACHE=new WeakMap();
export function wrapSmartstoreScope(page){
 if(!page||typeof page.frames!=='function'||page.__isSmartstoreScope)return page;
 if(SCOPE_PROXY_CACHE.has(page))return SCOPE_PROXY_CACHE.get(page);
 const proxy=new Proxy(page,{
  get(target,prop){
   if(prop==='__isSmartstoreScope')return true;
   if(prop==='__rawPage')return target;
   if(!Object.hasOwn(target,prop)&&SCOPE_DOM_METHODS.has(prop)){
    const frame=findSmartstoreContentFrame(target);
    if(frame&&typeof frame[prop]==='function')return (...args)=>frame[prop](...args);
   }
   const val=Reflect.get(target,prop,target);
   return typeof val==='function'?val.bind(target):val;
  },
 });
 SCOPE_PROXY_CACHE.set(page,proxy);
 return proxy;
}
export async function waitForSmartstoreScope(page,{timeout=20000}={}){
 const raw=page?.__rawPage||page;
 if(!raw||typeof raw.frames!=='function')return page;
 const deadline=Date.now()+timeout;
 while(Date.now()<deadline&&!raw.isClosed?.()){
  const u=String(raw.url?.()||'');
  if(u&&u!=='about:blank')break;
  await new Promise(r=>setTimeout(r,100));
 }
 const isModernShell=/^https:\/\/sell\.smartstore\.naver\.com\/(?!#\/)(?:products\/|editor(?:\?|$))/.test(String(raw.url?.()||''));
 if(isModernShell&&!findSmartstoreContentFrame(raw)){
  while(Date.now()<deadline&&!raw.isClosed?.()){
   if(findSmartstoreContentFrame(raw))break;
   await new Promise(r=>setTimeout(r,100));
  }
 }
 return wrapSmartstoreScope(raw);
}
export function assertDetailOnlyProduct(sellerCode,style){
 if(!/^\d{6}$/.test(style||'')||!String(sellerCode).includes(style))throw Error('판매자 상품코드에 현재 품번 6자리가 연속으로 포함되어 있지 않습니다.');
}
export async function confirmSmartstoreEditNotice(page){
 const scope=await waitForSmartstoreScope(page);
 const notice=scope.getByRole('dialog').filter({hasText:/판매상품이[\s\S]*안전기준\s*준수/}).filter({visible:true}).first();
 if(!await notice.isVisible())return false;
 await notice.getByRole('button',{name:'확인',exact:true}).click({timeout:5000});
 await notice.waitFor({state:'hidden',timeout:5000});return true;
}
export async function readDetailOnlySellerCode(page){
 const scope=await waitForSmartstoreScope(page);
 await confirmSmartstoreEditNotice(scope);
 const code=scope.locator('#seller-code1');
 if(!await code.count())await scope.getByRole('button',{name:/^판매자 코드/}).click();
 await code.waitFor({state:'attached',timeout:10000});return code.inputValue();
}
export async function bindSmartstoreDetailEdit(context,style){
 const pages=context.pages().filter(p=>!p.isClosed()&&isSmartstoreDetailEditUrl(p.url()));
 if(pages.length!==1)throw Error(pages.length?'조회/수정 창이 여러 개입니다. 사용할 창 하나만 남겨 주세요.':'전용 크롬에서 상품조회 → 해당 상품 조회/수정 화면을 직접 열어 주세요.');
 const page=await waitForSmartstoreScope(pages[0]);page.setDefaultTimeout(8000);await page.bringToFront();
 assertDetailOnlyProduct(await readDetailOnlySellerCode(page),style);return page;
}
export function twoChoiceSellerStyle(code,products){
 if(!Array.isArray(products)||products.length!==2||products.some(p=>!/^\d{6}$/.test(p.style||'')))throw Error('저장한 두 상품 품번을 확인해 주세요.');
 const style=products.find(p=>String(code).includes(p.style))?.style;
 if(!style)throw Error('조회/수정 화면의 판매자 상품코드가 저장한 두 상품의 품번과 일치하지 않습니다.');
 return style;
}
export async function bindSmartstoreTwoChoiceEdit(context,products){
 const pages=context.pages().filter(p=>!p.isClosed()&&isSmartstoreDetailEditUrl(p.url()));
 if(pages.length!==1)throw Error(pages.length?'조회/수정 창이 여러 개입니다. 사용할 창 하나만 남겨 주세요.':'전용 크롬에서 두 상품이 함께 구성된 기존 상품의 조회/수정 화면을 직접 열어 주세요.');
 const page=await waitForSmartstoreScope(pages[0]);page.setDefaultTimeout(8000);await page.bringToFront();
 const style=twoChoiceSellerStyle(await readDetailOnlySellerCode(page),products);return {page,style};
}
export async function runSmartstoreDetailOnly({product,folder,signal,connect,render,upload,log=()=>{}}){
 const check=()=>signal?.throwIfAborted();check();
 if(!product||!folder||!/^\d{6}$/.test(product.style||''))throw Error('먼저 현재 상품 정보를 수집하고 상세 미리보기를 확인해 주세요.');
 log('상세설명만 교체 · 조회/수정 화면 품번 확인');await connect(product);check();
 log('현재 미리보기 구성으로 상세이미지 제작');const detail=await render(product,folder);check();
 const result=await upload(product,folder,detail);check();
 if(result?.detailUploaded!==true&&!(result?.editorPrepared===true&&result.editorApplied===false))throw Error('상세설명 반영 확인이 끝나지 않았습니다.');
 log(result.editorPrepared?'상세설명 편집기 준비 완료 · 등록 버튼 전 대기 · 다른 상품정보 유지':'상세설명만 반영 완료 · 상품 저장 안 함');
 return {...result,style:product.style,detailOnly:true,saved:false,published:false};
}
