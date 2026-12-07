const STORE='https://sell.smartstore.naver.com',COMMERCE='https://accounts.commerce.naver.com',NID='https://nid.naver.com';
const attempts=new WeakMap();
const visible=locator=>locator.isVisible().catch(()=>false);
function urlOf(page){try{return new URL(page.url());}catch{return null;}}
const onStore=page=>urlOf(page)?.origin===STORE;
function commerceLogin(page){
 const url=urlOf(page);if(url?.origin!==COMMERCE||!/^\/login\/?$/.test(url.pathname))return false;
 try{return new URL(url.searchParams.get('url')).origin===STORE;}catch{return false;}
}
function nidOAuthCommerce(page){
 const url=urlOf(page);if(url?.origin!==NID||url.pathname!=='/oauth2.0/authorize')return false;
 try{return new URL(url.searchParams.get('redirect_uri')||'').origin===COMMERCE;}catch{return false;}
}
const nidLogin=page=>{const url=urlOf(page);return url?.origin===NID&&(url.pathname==='/nidlogin.login'||nidOAuthCommerce(page));};
async function authenticated(page){
 return !page.isClosed()&&onStore(page)&&(await visible(page.locator('input[name="product.name"]'))||await visible(page.getByText('로그아웃',{exact:true}).first()));
}
async function challenge(page){
 const fields=page.locator('iframe[src*="captcha" i], input[id*="captcha" i], input[name*="captcha" i], input[autocomplete="one-time-code"], input[name="otp"]');
 for(let i=0;i<await fields.count();i++)if(await visible(fields.nth(i)))return true;
 return false;
}
export async function selectSmartstorePage(pages,previous){
 const eligible=pages.filter(page=>!page.isClosed()&&(onStore(page)||commerceLogin(page)));
 if(eligible.includes(previous))return previous;
 for(const page of [...eligible].reverse())if(await authenticated(page))return page;
 return eligible.filter(onStore).at(-1)||eligible.at(-1)||null;
}

export async function trySmartstoreLogin(portal,{context=portal.context(),store,log=()=>{},check=()=>{},timeout=12000,navigationTimeout=6000,forceRetry=false}={}){
 let directNid=false,parentPortal=portal;
 if(!onStore(portal)&&!commerceLogin(portal)){
  if(!nidLogin(portal))return {status:'unrelated',page:portal};
  const opener=await portal.opener().catch(()=>null);
  const trustedOpener=Boolean(opener&&!opener.isClosed()&&(commerceLogin(opener)||onStore(opener)));
  if(!trustedOpener&&!nidOAuthCommerce(portal))return {status:'unrelated',page:portal};
  directNid=true;
  parentPortal=trustedOpener?opener:(context.pages().find(p=>!p.isClosed()&&(commerceLogin(p)||onStore(p)))||portal);
 }
 const isAuthed=async()=>await authenticated(parentPortal)||(parentPortal!==portal&&await authenticated(portal));
 const authedPage=async()=>await authenticated(parentPortal)?parentPortal:portal;
 if(await isAuthed()){attempts.delete(parentPortal);return {status:'session',page:await authedPage()};}
 let credentials;try{credentials=await store.load();}catch{log('스마트스토어 자동 로그인 정보를 읽지 못했습니다. 설정에서 다시 저장하거나 직접 로그인해 주세요.');return {status:'unavailable',page:parentPortal};}
 if(!credentials)return {status:'unconfigured',page:parentPortal};
 const prior=attempts.get(parentPortal);
 if(!forceRetry&&prior?.revision===credentials.revision){if(!prior.authPage.isClosed())await prior.authPage.bringToFront();return {status:'manual',page:parentPortal};}
 if(!['naver','seller'].includes(credentials.loginType)||(directNid&&credentials.loginType!=='naver'))return {status:'manual',page:parentPortal};
 let login=directNid?portal:parentPortal,dialog=false;const observed=new Set(),onDialog=()=>{dialog=true;};
 const observe=page=>{if(page&&!observed.has(page)){observed.add(page);page.on('dialog',onDialog);}};
 observe(parentPortal);observe(login);
 const attempt={revision:credentials.revision,authPage:login};
 const manual=async()=>{
  if(!login.isClosed())await login.bringToFront().catch(()=>{});
  log('스마트스토어 로그인 확인이 필요합니다. 전용 크롬에서 계정·보안문자·추가 인증을 직접 확인해 주세요. 자동으로 반복 시도하지 않습니다.');
  return {status:'manual',page:parentPortal};
 };
 try{
  check();
  if(!directNid){
   if(onStore(parentPortal)){
    // Follow only the official SmartStore login link and its validated callback.
    const links=parentPortal.getByRole('link',{name:'로그인하기',exact:true});
    if(!await visible(links.first()))await links.first().waitFor({state:'visible',timeout:navigationTimeout}).catch(()=>{});
    if(await isAuthed())return {status:'session',page:await authedPage()};
    if(!await visible(links.first()))return await manual();
    const link=links.first(),href=await link.getAttribute('href').catch(()=>null);
    let destination;try{destination=new URL(href,parentPortal.url());}catch{return await manual();}
    if(!commerceLogin({url:()=>destination.href}))return await manual();
    attempts.set(parentPortal,attempt);await link.click({timeout:navigationTimeout,noWaitAfter:true});
    await parentPortal.waitForURL(url=>url.origin===COMMERCE&&/^\/login\/?$/.test(url.pathname),{timeout:navigationTimeout}).catch(()=>{});
   }
   if(!commerceLogin(parentPortal))return await manual();
   if(await challenge(parentPortal))return await manual();
   if(credentials.loginType==='naver'){
    const button=parentPortal.getByRole('button',{name:/^네이버 아이디로\s*로그인$/});
    await button.waitFor({state:'visible',timeout:navigationTimeout});check();if(!commerceLogin(parentPortal))return await manual();
    // Reuse this commerce window's pending Naver popup (including /oauth2.0/authorize), never an unrelated Naver tab.
    for(const page of context.pages()){
     if(page.isClosed()||!nidLogin(page))continue;
     const op=await page.opener().catch(()=>null);
     if(op===parentPortal||nidOAuthCommerce(page)){login=page;break;}
    }
    attempts.set(parentPortal,attempt);
    if(login===parentPortal){
     const popup=parentPortal.waitForEvent('popup',{timeout:navigationTimeout}).catch(()=>null);
     await button.click({timeout:navigationTimeout,noWaitAfter:true});
     login=await popup||parentPortal;
     await login.waitForURL(url=>url.origin===NID&&(url.pathname==='/nidlogin.login'||url.pathname==='/oauth2.0/authorize'),{timeout:navigationTimeout}).catch(()=>{});
    }
    attempt.authPage=login;observe(login);
    if(await isAuthed()){attempts.delete(parentPortal);log('스마트스토어 로그인 상태를 확인했습니다.');return {status:'authenticated',page:await authedPage()};}
    const loginOpener=login===parentPortal?null:await login.opener().catch(()=>null);
    if(login.isClosed()||!nidLogin(login)||(login!==parentPortal&&loginOpener!==parentPortal&&!nidOAuthCommerce(login)))return await manual();
   }
  }
  const trusted=()=>credentials.loginType==='naver'?nidLogin(login):commerceLogin(login);
  const id=credentials.loginType==='naver'?login.locator('#id'):login.getByPlaceholder('아이디 또는 이메일 주소',{exact:true});
  const password=credentials.loginType==='naver'?login.locator('#pw'):login.getByPlaceholder('비밀번호',{exact:true});
  await id.waitFor({state:'visible',timeout:navigationTimeout});
  if(!trusted()||!await visible(password)||await challenge(login))return await manual();
  const enteredId=await id.inputValue(),enteredPassword=await password.inputValue();
  if(enteredId&&enteredId!==credentials.username||enteredPassword&&enteredPassword!==credentials.password)return await manual();
  attempts.set(parentPortal,attempt);check();if(!trusted())return await manual();
  await id.fill(credentials.username,{timeout:3000});await id.press('Tab');
  check();if(!trusted())return await manual();await password.fill(credentials.password,{timeout:3000});await password.press('Tab');
  // Preserve IP security and all extra authentication settings.
  if(credentials.loginType==='naver'){
   const keep=login.getByRole('checkbox',{name:'로그인 상태 유지',exact:true});if(await visible(keep))await keep.check({timeout:3000});
  }
  check();if(!trusted()||await challenge(login))return await manual();
  let submit=login.getByRole('button',{name:'로그인',exact:true});
  if(await submit.count()!==1&&credentials.loginType==='naver'){
   submit=login.locator('#loginBtn_row, #loginBtn_column, button[id*="login" i]').filter({hasText:/^\s*로그인\s*$/,visible:true});
  }
  if(await submit.count()!==1)return await manual();
  log('저장된 스마트스토어 계정으로 자동 로그인을 한 번 시도합니다.');await submit.click({timeout:5000,noWaitAfter:true}).catch(error=>{if(!login.isClosed())throw error;});
  const until=Date.now()+timeout;
  while(Date.now()<until&&!dialog){
   check();
   if(await isAuthed()){attempts.delete(parentPortal);log('스마트스토어 로그인 상태를 확인했습니다.');return {status:'authenticated',page:await authedPage()};}
   if(!login.isClosed()&&await challenge(login))break;
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  return await manual();
 }catch{check();return await manual();}
 finally{for(const page of observed)page.off('dialog',onDialog);credentials=null;}
}
