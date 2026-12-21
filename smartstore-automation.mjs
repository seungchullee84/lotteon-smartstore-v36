import {prepareCareLabelImages} from './smartstore-care-label.mjs';
import {BrowserAutomation} from './browser-connection.mjs';
import {createBrowserLoginStore} from './browser-login-store.mjs';
import {selectSmartstorePage,trySmartstoreLogin} from './smartstore-login.mjs';
import {fillSmartstore,smartstorePlan,isSmartstoreInputUrl,uploadSmartstoreImageSlot} from './smartstore-form.mjs';
import {prepareListingImages} from './smartstore-listing-images.mjs';
import path from 'node:path';
import {researchForProduct} from './apparel-tag-research.mjs';
import {selectedProductTagResearch} from './smartstore-tag-selection.mjs';
import {fillResearchTags} from './smartstore-research-tags.mjs';
import {harvestSmartstoreTagsFromPage} from './smartstore-tag-harvester.mjs';
import {clearTagResearchCache} from './apparel-tag-research.mjs';
import {bindSmartstoreDraft,createSmartstoreRecovery} from './smartstore-upload-recovery.mjs';
export const SMARTSTORE_HOME='https://sell.smartstore.naver.com/';
import {uploadSmartstoreDetail} from './smartstore-detail-upload.mjs';
import {readExistingPhotos,readIsolatedPhotoSource} from './smartstore-photo-import.mjs';
import {bindSmartstoreDetailEdit,bindSmartstoreTwoChoiceEdit,twoChoiceSellerStyle,assertDetailOnlyProduct,readDetailOnlySellerCode,isSmartstoreDetailEditUrl,waitForSmartstoreScope} from './smartstore-detail-only.mjs';
import {extractStyleFromSellerCode} from './smartstore-batch-detail.mjs';
export class SmartstoreAutomation extends BrowserAutomation{
  async ensureLogin(){
    const result=await trySmartstoreLogin(this.page,{context:this.context,store:createBrowserLoginStore(this.root,{channel:'smartstore'}),log:this.log,check:()=>this.check()});
    this.page=result.page;return result;
  }
  async uploadTwoChoiceDetail(bundle,{signal}={}){
    this.stopped=false;await this.connectChrome(SMARTSTORE_HOME);
    const {page,style}=await bindSmartstoreTwoChoiceEdit(this.context,bundle.manifest.products);this.page=page;const url=page.url();
    const check=()=>{this.check();signal?.throwIfAborted();if(page.isClosed()||page.url()!==url||!isSmartstoreDetailEditUrl(url))throw Error('조회/수정 화면이 변경되어 두 상품 상세 교체를 중단했습니다.');};
    check();if(twoChoiceSellerStyle(await readDetailOnlySellerCode(page),bundle.manifest.products)!==style)throw Error('판매자 상품코드가 변경되었습니다.');
    this.log('저장된 두 상품 상세 · 판매자 상품코드 '+style+' 일치 · 기존 구매옵션 유지');
    const result=await uploadSmartstoreDetail(page,bundle.parts,{check,log:this.log,mode:'edit',applyEditor:false});
    const {writeFile}=await import('node:fs/promises');await writeFile(path.join(bundle.folder,'last-upload-result.json'),JSON.stringify({...result,id:bundle.manifest.id,revision:bundle.manifest.revision,style,saved:false,published:false},null,2));return result;
  }
  async importExistingPhotos(product,{signal,isolated=false,preferOpenEdit=false,allowStyleOverride=false}={}){
    this.stopped=false;await this.connectChrome(SMARTSTORE_HOME);
    const read=isolated?readIsolatedPhotoSource:readExistingPhotos;
    return read(this.context,product,{log:this.log,preferOpenEdit,allowStyleOverride,check:()=>{this.check();signal?.throwIfAborted();}});
  }
  async detectDetailEditPage(){
    this.stopped=false;await this.connectChrome(SMARTSTORE_HOME);
    const allPages=this.context.pages().filter(p=>!p.isClosed());
    const pages=allPages.filter(p=>isSmartstoreDetailEditUrl(p.url()));
    if(!pages.length){
      const hasList=allPages.some(p=>/^https:\/\/sell\.smartstore\.naver\.com\/(?:#\/)?products\/origin-list(?:\?|$)/.test(p.url()));
      const hasOnlyEditor=allPages.some(p=>/^https:\/\/sell\.smartstore\.naver\.com\/(?:#\/)?editor(?:\?|$)/.test(p.url()));
      const hint=hasList
        ?'현재 전용 크롬에 [상품조회 목록]만 열려 있습니다. 바꿀 상품의 [수정] 버튼을 눌러 개별 상품 조회/수정 화면을 열어 주세요.'+(hasOnlyEditor?' (열려 있는 예전 편집기 창은 닫아 주세요.)':'')
        :'전용 크롬에서 [1. 스마트스토어 열기] → 상품조회 → 바꿀 상품의 [수정] 버튼을 눌러 조회/수정 화면을 열어 주세요.';
      return {ok:false,reason:'no-edit-tab',openUrls:allPages.map(p=>p.url()).slice(0,5),message:hint};
    }
    if(pages.length>1)return {ok:false,reason:'multiple-edit-tabs',count:pages.length,message:`조회/수정 창이 ${pages.length}개 열려 있습니다. 교체할 상품 창 하나만 남겨 주세요.`};
    const page=await waitForSmartstoreScope(pages[0]);page.setDefaultTimeout(8000);await page.bringToFront();
    const sellerCode=String(await readDetailOnlySellerCode(page)||'').trim();
    const productName=await page.locator('input[name="product.name"]').inputValue().catch(()=>'');
    const style=extractStyleFromSellerCode(sellerCode);
    if(!style)return {ok:true,needsManualStyle:true,reason:'no-style-code',style:null,sellerCode,productName,editUrl:page.url(),message:'판매자 상품코드에 6자리 품번이 없습니다. 아래 추천 후보를 선택하거나 직접 6자리 품번을 입력해 주세요.'};
    return {ok:true,needsManualStyle:false,style,sellerCode,productName,editUrl:page.url()};
  }
  async preflightDetailOnly(product,{allowStyleOverride=false}={}){
    this.stopped=false;await this.connectChrome(SMARTSTORE_HOME);
    const selected=await selectSmartstorePage(this.context.pages(),this.page);
    if(selected){this.page=selected;await this.ensureLogin();}
    this.page=await bindSmartstoreDetailEdit(this.context,product.style,{allowStyleOverride});
    this.detailOnlyFormUrl=this.page.url();
  }
  async updateDetailOnly(product,folder,parts,{allowStyleOverride=false}={}){
    const page=this.page,url=this.detailOnlyFormUrl;
    const check=()=>{this.check();if(!page||page.isClosed()||page.url()!==url||!isSmartstoreDetailEditUrl(url))throw Error('조회/수정 화면이 변경되어 상세 교체를 중단했습니다.');};
    check();
    const currentSellerCode=await readDetailOnlySellerCode(page);
    if(!allowStyleOverride){
      assertDetailOnlyProduct(currentSellerCode,product.style);
      this.log('상세 전용 상품 확인 · 판매자 상품코드 품번 '+product.style+' 일치 · 기존 코드 유지');
    }else{
      this.log('상세 전용 수동 지정 품번 '+product.style+' 적용 · 판매자 상품코드('+(currentSellerCode||'없음')+')는 변경하지 않음');
    }
    const result=await uploadSmartstoreDetail(page,parts,{check,log:this.log,mode:'edit'});
    const {writeFile}=await import('node:fs/promises');
    await writeFile(path.join(folder,'smartstore-detail-only-result.json'),JSON.stringify({...result,style:product.style,detailOnly:true,manualStyleOverride:allowStyleOverride===true,saved:false,published:false},null,2));return result;
  }
  async preflight(product,{run}={}){
    this.stopped=false;
    if(run?.formBinding){
      const binding=run.formBinding;
      await binding.verify();
      const forms=this.context?.pages().filter(p=>!p.isClosed()&&isSmartstoreInputUrl(p.url())&&/\/products\/(?:copy|edit)\//.test(p.url()))||[];
      if(forms.length!==1||forms[0]!==binding.page)throw Error('처음 입력하던 수정·복사등록 창 하나만 남겨 주세요.');
      this.page=binding.page;this.copyFormUrl=binding.url;this.formMode=isSmartstoreDetailEditUrl(binding.url)?'edit':'copy';this.boundProductStyle=product.style;
      this.log('이전 작업과 같은 품번·판매자 화면 확인');
      return;
    }
    await this.bindCopyForm(product);
    const notice=this.page.locator('.modal-content').filter({hasText:'판매상품이 안전기준 준수 대상'});
    if(await notice.isVisible())await notice.getByRole('button',{name:'확인',exact:true}).click();
    const form=this.page,formUrl=form.url(),title=form.locator('input[name="product.name"]');
    const notReady=()=>Error('전용 크롬에서 스마트스토어 로그인 후 수정 또는 복사등록 화면을 열어 주세요.');
    try{await title.waitFor({state:'visible',timeout:10000});}
    catch(error){
      this.check();
      if(error.name!=='TimeoutError'||form.isClosed()||form.url()!==formUrl||!isSmartstoreInputUrl(formUrl))throw notReady();
      this.log('상품 입력 화면 표시 지연 · 같은 탭을 한 번 더 확인');
      await title.waitFor({state:'visible',timeout:4000}).catch(()=>{this.check();throw notReady();});
      if(form.url()!==formUrl)throw notReady();
    }
    if(!isSmartstoreInputUrl(this.page.url()))throw Error('수정 또는 복사등록 화면에서 실행해 주세요.');
    this.log('대상 화면 확인 · '+this.copyFormUrl+' · '+await this.page.locator('input[name="product.name"]').inputValue());
    const options=await this.page.locator('#choice_option_name0, #choice_option_name1').evaluateAll(inputs=>Object.fromEntries(inputs.map(input=>[input.id,input.value])));
    this.log('기존 반영 상태 · 대표 '+await this.page.locator('ncp-product-temp-photo-infra-image-upload#representImage img').count()+'장 · 추가 '+await this.page.locator('ncp-product-temp-photo-infra-image-upload#optionalImages img').count()+'장 · 옵션 '+(options.choice_option_name0||'')+' / '+(options.choice_option_name1||''));
    if(run)run.formBinding=await bindSmartstoreDraft(this.page,'input[name="product.name"]');
  }
  async uploadPrepared(p,folder,{main,extras,detailParts,careLabels=[],preserveTags=false,run,measure=(_,fn)=>fn(),checkCurrent=()=>{},verifyRetry=async()=>{}}){
    this.check();if(this.boundProductStyle&&this.boundProductStyle!==p.style)throw Error('전체 입력할 품번이 변경되었습니다.');
    const plan={...smartstorePlan(p,p.consumerPrice),tagResearch:preserveTags?undefined:selectedProductTagResearch(p,{dataRoot:this.root})};
    const page=this.page,url=this.copyFormUrl;
    const check=()=>{this.check();checkCurrent();run?.formBinding?.check();if(!page||page.isClosed()||page.url()!==url||!isSmartstoreInputUrl(url))throw Error('등록 화면이 변경되어 업로드를 중단했습니다.');};
    const recover=run?.formBinding?createSmartstoreRecovery({check,log:this.log,verify:async()=>{
      await run.formBinding.verify();
      await run.editor?.binding?.verify();
      await verifyRetry();
    }}):(_,fn)=>fn();
    const stage=(name,fn)=>measure(name,async()=>{
      check();await run?.formBinding?.verify();
      return recover(name,fn);
    });
    check();
    const report=await fillSmartstore({playwright:page,url:()=>page.url()},plan,{main,extras,careLabels,replaceImages:true,detail:true,preserveTags},this.log,check,{measure:stage,resume:run?(run.form||={}):undefined});
    check();const detail=await uploadSmartstoreDetail(page,detailParts,{check,log:this.log,mode:this.formMode||'copy',measure:stage,resume:run?(run.editor||={}):undefined});
    const {writeFile}=await import('node:fs/promises');const result={...report,...detail,formUrl:url,formMode:this.formMode,published:false};
    await writeFile(path.join(folder,'smartstore-auto-result.json'),JSON.stringify(result,null,2));return result;
  }
  async uploadExtraPhotos(product,files,{checkCurrent=()=>{},run}={}){
    if(!Array.isArray(files)||files.length<1||files.length>9)throw Error('첨부할 추가사진을 1~9장 준비해 주세요.');
    this.stopped=false;
    checkCurrent();
    await this.bindCopyForm(product,{extraPhotosOnly:true});
    checkCurrent();
    const page=this.page;
    const binding=await bindSmartstoreDraft(page,'input[name="product.name"]');
    const check=()=>{this.check();checkCurrent();binding.check();};
    try{
      check();
      await binding.verify();
      const receipt={};
      const sameRun=run?.formBinding?.page===page&&run.assets?.extras?.length===files.length&&
        run.assets.extras.every((file,index)=>path.resolve(file)===path.resolve(files[index]));
      if(sameRun){
        await run.formBinding.verify();check();
        run.form||={};run.form.slots||={};
        run.form.slots.optionalImages=receipt;
      }
      this.log('판매자센터 기존 추가사진 정리 후 선택한 '+files.length+'장 교체 중…');
      await uploadSmartstoreImageSlot(page,'optionalImages',files,{replaceImages:true,receipt,log:this.log},check);
      await binding.verify();
      check();
      if(sameRun)this.log('추가사진 교체 결과를 전체 입력 이어하기에 반영했습니다.');
      return files.length;
    }finally{binding.dispose();}
  }
  async open(){
    this.stopped=false;
    await this.connectChrome(SMARTSTORE_HOME);
    const pages=this.context.pages().filter(p=>!p.isClosed());
    this.page=await selectSmartstorePage(pages,this.page)||await this.context.newPage();
    if(this.page.url()==='about:blank')await this.page.goto(SMARTSTORE_HOME,{waitUntil:'domcontentloaded'});
    this.page.setDefaultTimeout(8000);await this.page.bringToFront();
    await this.ensureLogin();
    this.log('스마트스토어 연결 · 원하는 상품의 수정 또는 복사등록 화면을 직접 선택한 뒤 등록기에서 시작을 누르세요.');
  }
  async runTags(product,{validateOnly=false,folder,research=selectedProductTagResearch(product,{dataRoot:this.root})}={}){
    this.stopped=false;await this.preflight(product);
    const url=this.copyFormUrl,check=()=>{this.check();if(this.page.isClosed()||this.page.url()!==url)throw Error('등록 화면이 변경되었습니다.');};
    const entered=await this.page.locator('input[name="product.name"]').inputValue();
    if(!validateOnly&&!entered.includes(product.style)){const code=this.page.locator('#seller-code1');const sellerCode=await code.count()?await code.inputValue():'';if(!sellerCode.includes(product.style))throw Error('복사등록 화면의 상품명·판매자 코드 품번이 현재 상품과 다릅니다. 태그 검증만 버튼으로 원래 태그를 보존하며 검증할 수 있습니다.');}
    if(!validateOnly){const report=await fillResearchTags(this.page,research,this.log,check);return {...report,style:product.style,saved:false,published:false};}
    const tagField=this.page.getByRole('textbox',{name:'태그를 입력해주세요.',exact:true});
    if(!await tagField.isVisible()){check();await this.page.getByRole('button',{name:/^검색설정 도움말/}).click();}
    const selected=this.page.locator('span.choice-label').filter({has:this.page.locator('strong')});
    const read=()=>selected.evaluateAll(es=>es.map(e=>({name:e.querySelector('strong')?.textContent.replace(/^#\s*/,'').trim(),id:e.querySelector('.sub-text')?.textContent.replace(/\D/g,'')})));
    const original=await read();
    if(original.length>10||original.some(t=>!/^\d+$/.test(t.id)||!t.name))throw Error('원래 태그를 안전하게 복원할 수 있도록 사전 ID를 먼저 확인해 주세요.');
    const {writeFile}=await import('node:fs/promises');
    if(folder)await writeFile(path.join(folder,'tag-validation-original.json'),JSON.stringify({style:product.style,formTitle:entered,original},null,2));
    let report;
    try{report=await fillResearchTags(this.page,research,this.log,check);}
    finally{
      if(original.length)await fillResearchTags(this.page,{configured:true,candidates:original},()=>{},check,{verifySearch:false});
      else while(await selected.count()){check();await selected.last().getByRole('button').click();}
      const pairs=tags=>tags.map(t=>t.id+'\t'+t.name).sort();
      if(JSON.stringify(pairs(await read()))!==JSON.stringify(pairs(original)))throw Error('원래 태그 복원을 확인해 주세요. 복원 자료는 현재 상품 data 폴더에 보관했습니다.');
      if(await this.page.locator('input[name="product.name"]').inputValue()!==entered)throw Error('검증 중 상품명이 변경되었습니다.');
      this.log('태그 검증 종료 · 기존 폼의 태그 '+original.length+'개 복원 확인');
    }
    return {...report,style:product.style,validationOnly:true,originalTagsRestored:true,applied:false,saved:false,published:false};
  }
  async bindCopyForm(product,{extraPhotosOnly=false}={}){
    await this.connectChrome(SMARTSTORE_HOME);
    const forms=()=>this.context.pages().filter(p=>!p.isClosed()&&(/\/products\/copy\/\d+(?:[?]|$)/.test(p.url())||isSmartstoreDetailEditUrl(p.url()))&&isSmartstoreInputUrl(p.url()));
    let pages=forms();if(!pages.length){await this.open();pages=forms();}
    if(pages.length!==1)throw Error(pages.length?'수정·복사등록 창이 여러 개입니다. 사용할 창 하나만 남긴 뒤 시작을 눌러 주세요.':'스마트스토어에서 원하는 상품의 수정 또는 복사등록 화면을 열고 시작을 눌러 주세요.');
    this.page=await waitForSmartstoreScope(pages[0]);this.page.setDefaultTimeout(8000);await this.page.bringToFront();await this.ensureLogin();
    if(!isSmartstoreInputUrl(this.page.url())||(!isSmartstoreDetailEditUrl(this.page.url())&&!/\/products\/copy\/\d+(?:[?]|$)/.test(this.page.url())))throw Error('로그인 후 수정 또는 복사등록 화면을 열고 다시 시작해 주세요.');
    this.formMode=isSmartstoreDetailEditUrl(this.page.url())?'edit':'copy';
    if(this.formMode==='edit'){
      if(!/^\d{6}$/.test(product?.style||''))throw Error('전체 입력할 현재 품번을 확인해 주세요.');
      this.originalSellerCode=await readDetailOnlySellerCode(this.page);
      this.log(extraPhotosOnly?'수정 화면 추가사진 첨부 · 판매자 코드 '+this.originalSellerCode+' · 준비 품번 '+product.style:'수정 화면 전체 교체 · 기존 코드 '+this.originalSellerCode+' → 현재 품번 '+product.style+' · 상품 저장 안 함');
    }
    this.boundProductStyle=product?.style;this.copyFormUrl=this.page.url();
  }
  async harvestTagDictionary({seasons=['all'],extraSeeds=[],onProgress=()=>{}}={}){
    this.stopped=false;
    await this.connectChrome(SMARTSTORE_HOME);
    const pages=this.context.pages().filter(p=>!p.isClosed());
    const formPage=pages.find(p=>isSmartstoreInputUrl(p.url())&&(/\/products\/(?:create|copy\/\d+|edit\/\d+|origin-products\/\d+)/.test(p.url())||isSmartstoreDetailEditUrl(p.url())))
      ||await selectSmartstorePage(pages,this.page);
    if(!formPage)throw Error('전용 크롬에서 스마트스토어 상품 등록 또는 수정 화면을 먼저 열어 주세요.');
    this.page=formPage;
    this.page.setDefaultTimeout(8000);
    await this.page.bringToFront();
    await this.ensureLogin();
    const url=this.page.url();
    const check=()=>{this.check();if(this.page.isClosed())throw Error('스마트스토어 창이 닫혔습니다.');};
    const report=await harvestSmartstoreTagsFromPage(this.page,{
      dataRoot:this.root,
      seasons,
      extraSeeds,
      log:this.log,
      check,
      onProgress,
    });
    clearTagResearchCache();
    return {...report,sourceUrl:url};
  }
  async run(p,folder,salePrice,includeImages=false){
    this.stopped=false;const plan={...smartstorePlan(p,salePrice),tagResearch:selectedProductTagResearch(p,{dataRoot:this.root})};
    await this.open();
    try{await this.page.locator('input[name="product.name"]').waitFor({state:'visible',timeout:8000});}catch{const url=new URL(this.page.url());throw Error('등록기 전용 크롬에서 네이버 로그인 후 상품 등록 화면을 열고 다시 실행해 주세요. 현재 화면: '+url.origin+url.pathname+url.hash.split('?')[0]);}
    const selected=includeImages?await prepareListingImages(p,folder,{dataRoot:this.root}):null;
    const assets={...(selected?{main:selected.main,extras:selected.extras,replaceImages:true}:{}),careLabels:await prepareCareLabelImages(p,folder,{dataRoot:this.root})};
    const report=await fillSmartstore({playwright:this.page,url:()=>this.page.url()},plan,assets,this.log,()=>this.check());
    const {writeFile}=await import('node:fs/promises');
    await writeFile(path.join(folder,'smartstore-test-result.json'),JSON.stringify(report,null,2));
  }
}
