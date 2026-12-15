import {startNewListingMonitor} from './homepage-new-list.mjs';
import {createGdriveDeployment} from './mybox-deploy.mjs';
import {createSharedStateSync} from './shared-state-sync.mjs';
import {createDataCleanup} from './data-cleanup.mjs';
import {registerCookieName,validRegisterCookie} from './register-session.mjs';
import {isAllowedRequestHost,isAllowedPostOrigin,detectNetworkEndpoints} from './network-access.mjs';
import {createRemoteBrowserController} from './remote-browser.mjs';
import {createAssistantQueueStore} from './assistant-queue.mjs';
import {auditLotteSeo,optimizeLotteSeo} from './lotte-seo.mjs';
import {createSearchAdClient,hasSearchAdCredentials,loadSearchAdCredentials,saveSearchAdCredentials,maskCustomerId} from './naver-searchad.mjs';
import {INSIGHT_CATEGORY_OPTIONS,COMMON_APPAREL_CATEGORIES,lookupKeywords,fetchKeywordShoppingInsightDetail,fetchKeywordGenderSummary,resolveKeywordMainCategory,saveUserVerifiedCategory,buildProductCompareSets,resolveProductByStyle} from './keyword-finder.mjs';
import {createShoppingInsightClient,hasShoppingInsightCredentials} from './naver-shopping.mjs';
import {createStoreConversionStore} from './store-conversion-learning.mjs';
import {optimizeSmartstoreTitleSeo,optimizeSmartstoreTagsSeo} from './smartstore-seo.mjs';
import {generateLocalStudioBackground,isStudioBackgroundSource} from './background-local-extend.mjs';
import {createPriceChangerLauncher} from './price-changer-launcher.mjs';
import {createShortsStudioLauncher} from './shorts-studio-launcher.mjs';
import {startNewProductResearch} from './new-product-research.mjs';
import {createNewProductPrequeue} from './new-product-prequeue.mjs';
import {parsePrequeueStyles} from './prequeue-batch.mjs';
import {reusableSmartstoreCollection} from './smartstore-resume-collection.mjs';
import {smartstorePreparationStatus} from './smartstore-preparation-status.mjs';
import {pointPicker,savePointSelection} from './smartstore-point-picker.mjs';
import {prefillPhotoColors} from './smartstore-photo-color-draft.mjs';
import {findPhotos} from './smartstore-photo-files.mjs';
import {photoReview,savePhotoReview,photoReviewThumbnail,savePhotoReviewDraft} from './smartstore-photo-review.mjs';
import {listTwoChoicePackages,readTwoChoicePackage,saveTwoChoicePackage,twoChoiceUploadParts} from './smartstore-two-choice-store.mjs';
import {prepareCareLabelImages} from './smartstore-care-label.mjs';
import {applyImportedPhotos,assertImportedPhotoCoverage} from './smartstore-photo-import.mjs';
import {prepareSmartstoreDetail,localSmartstorePreview,saveSmartstoreDetail,renderPreparedSmartstoreDetail,prefetchSmartstoreSellingPoints} from './smartstore-detail-files.mjs';
import {reviewNoticeMaterial,applyNoticeMaterialReview,materialAlreadySet} from './openmaus-notice-review.mjs';
import {recoverUnmarkedNoticeMaterial} from './notice.mjs';
import {analyzeNoticeCached} from './notice-cache.mjs';
import {rapidOcrInstallRoot,readRapidOcrMaterial} from './rapidocr-material.mjs';
import {readNoticeRegion} from './notice-region-copy.mjs';
import {openMausCli,openMausInstallRoot,stopOpenMausReview} from './openmaus-research.mjs';
import {loadSmartstoreLinkedComparison,prependSmartstoreLinkedComparison,linkedComparisonPreview} from './smartstore-linked-comparison.mjs';
import {TEMPLATE_ASSET_NAMES} from './smartstore-detail.mjs';
import {resolveDetailTemplate} from './smartstore-template-choice.mjs';
import {serveBrandVideo,WOMEN_VIDEO_HASH} from './smartstore-brand-video.mjs';
import {runSmartstoreAuto} from './smartstore-auto.mjs';
import {smartstoreAssetStamp,smartstoreSourceStamp} from './smartstore-upload-recovery.mjs';
import {startSmartstoreProgress,advanceSmartstoreProgress,finishSmartstoreProgress} from './smartstore-job-progress.mjs';
import {runSmartstoreDetailOnly} from './smartstore-detail-only.mjs';
import {prepareSmartstoreAuto} from './smartstore-auto-prepare.mjs';
import {readSmartstorePhoto} from './smartstore-photo-response.mjs';
import {prepareSmartstoreWithColorRecovery,importSmartstoreColorPhotos} from './smartstore-color-recovery.mjs';
import {loadSmartstoreAIKey,saveSmartstoreAIKey} from './smartstore-ai-settings.mjs';
import {smartstoreUploadParts} from './smartstore-detail-upload.mjs';
import {listingPreview,originalListingMain,prepareListingImages} from './smartstore-listing-images.mjs';
import {validateProduct} from './product-validation.mjs';
import {requireChannel} from './channel-routing.mjs';
import {verifyNaver,createKeywordOptimizer} from './naver-keywords.mjs';
import {createBackgroundWorkflow} from './background-workflow.mjs';
import {backgroundPrompt} from './background-prompt.mjs';
import {createBackgroundRunner} from './background-runner.mjs';
import {backgroundActionKind} from './background-action-policy.mjs';
import {createPendingBackgroundApply} from './background-pending-apply.mjs';
import {createReleaseTracker} from './app-release.mjs';
import {startGithubSync} from './github-sync.mjs';
import {startBenefitResearch} from './benefit-research.mjs';
import {benefitResearchView} from './ui-state.mjs';
import {brandingLock} from './branding-lock.mjs';
import {SmartstoreAutomation} from './smartstore-automation.mjs';
import {smartstorePlan} from './smartstore-form.mjs';
import {researchForProduct} from './apparel-tag-research.mjs';
import {createExpandedTitleOptimizer as createNaverTitleOptimizer,hasDuplicateTitleMeaning} from './naver-smart-title.mjs';
import {smartstoreTitle,applySelectedSmartstoreTitle,assertSmartstoreInputTitle} from './smartstore-title.mjs';
import {saveLongDetailImage} from './long-detail-image.mjs';
import {desktopDirectory,imageDownloadFolder} from './desktop-downloads.mjs';
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile,writeFile,mkdir,mkdtemp,unlink,rmdir} from 'node:fs/promises';
import {officialDetailKeys} from './detail-html.mjs';
import {embeddedOfficialSections} from './smartstore-official-sections.mjs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile,spawn} from 'node:child_process';
import {createProductEditStore} from './product-edits.mjs';
import {validateTemplateHeadline,templateHeadlineEdits} from './smartstore-template-headline.mjs';
import {suggestMissingLotteCategory} from './lotte-category-suggest.mjs';
import {validateLotteCategory} from './lotte-category-validation.mjs';
import {bridgeLotteCategory,requireLotteCategoryBridge} from './lotte-category-bridge.mjs';
import {lotteCategoryChoices,createManualLotteCategory,saveManualLotteCategory} from './lotte-category-choice.mjs';
import {searchProductTags,saveSelectedProductTags,selectedProductTagResearch,removeProductTag} from './smartstore-tag-selection.mjs';
import {applyCollectedMaterial,assertAdultProduct,collect,parseProductInput,buildKeywords,repairCategoryFields} from './product.mjs';
import {LotteAutomation} from './automation.mjs';
import {createBrowserLoginStore} from './browser-login-store.mjs';
import {LOTTE_SESSION_EXPIRED} from './browser-login.mjs';
import {prepareMainImage,backgroundImageStatus,backgroundSelection,applyExtraExclusions,excludeExtraImage} from './main-image.mjs';
import sharp from 'sharp';
import {saveIconMeaning,iconWashingResult} from './washing-icons.mjs';
const root=path.dirname(fileURLToPath(import.meta.url));
const releases=createReleaseTracker(root,{portable:process.env.REGISTER_PORTABLE==='1'});await releases.get();
const myboxDeploy=await createGdriveDeployment(root,{isBusy:()=>state.busy});
const githubSync=process.env.REGISTER_PORTABLE==='1'?{state:{status:'portable',message:'배포 실행판'},stop(){}}:startGithubSync(root,{beforeSync:()=>releases.get(),onSynced:sha=>myboxDeploy.schedule(sha)});
const dataRoot=path.join(root,'data');await mkdir(dataRoot,{recursive:true});
const sharedStateSync=createSharedStateSync({dataRoot});
sharedStateSync.start();
const dataCleanup=createDataCleanup({dataRoot,isBusy:()=>state.busy,getActiveFolder:()=>state.folder});
dataCleanup.start();
const assistantQueue=createAssistantQueueStore(dataRoot);
const smartstoreCollectionOptions={
 saveSmartstoreSource:true,noticeCacheRoot:path.join(dataRoot,'smartstore-notice-cache'),
 recognizeMaterial:readRapidOcrMaterial,prepareMain:false,
};
const productEdits=createProductEditStore(dataRoot);
const bundledPriceChanger=process.env.REGISTER_BUNDLED_PRICE_CHANGER==='1';
const priceChanger=createPriceChangerLauncher({registrarRoot:root,...(bundledPriceChanger?{
 appDir:path.join(root,'price-changer'),port:0,bundledPython:path.join(root,'..','python','python.exe'),
}:{})});
const shortsStudio=createShortsStudioLauncher({registrarRoot:root});
const browserLogins={lotte:createBrowserLoginStore(dataRoot),smartstore:createBrowserLoginStore(dataRoot,{channel:'smartstore'})};
function browserLoginFor(channel='lotte'){if(!Object.hasOwn(browserLogins,channel))throw Error('자동 로그인 판매채널을 확인해 주세요.');return browserLogins[channel];}
let naverCredentials={clientId:process.env.NAVER_CLIENT_ID?.trim()||'',clientSecret:process.env.NAVER_CLIENT_SECRET?.trim()||''};
if(!naverCredentials.clientId||!naverCredentials.clientSecret){
  try{const saved=JSON.parse(await readFile(path.join(dataRoot,'naver-api-settings.json'),'utf8'));naverCredentials={clientId:saved.clientId||'',clientSecret:saved.clientSecret||''};}catch(e){if(e.code!=='ENOENT')throw e;}
}
let optimizeNaverTitle=createNaverTitleOptimizer();
let optimizeKeywords=createKeywordOptimizer();
let naverVerification={verified:false};
let naverConnectionPending=null;
function ensureNaverConnection(){
 if(naverConnectionPending)return naverConnectionPending;
 if(!naverCredentials.clientId||!naverCredentials.clientSecret)return Promise.resolve({verified:false});
 naverConnectionPending=verifyNaver(naverCredentials).then(result=>{naverVerification=result;return result;}).catch(error=>{naverVerification={verified:false};throw error;}).finally(()=>{naverConnectionPending=null;});
 return naverConnectionPending;
}
void ensureNaverConnection().catch(()=>{});
const naverConnectionRetry=setInterval(()=>{if(!naverVerification.verified)void ensureNaverConnection().catch(()=>{});},15000);naverConnectionRetry.unref();
let naverLastAttempt=null;
let searchAdCredentials=await loadSearchAdCredentials(dataRoot);
const searchAdClient=createSearchAdClient();
const shoppingClient=createShoppingInsightClient({dataRoot});
const storeConversionStore=createStoreConversionStore({dataRoot});
const desktopSession=process.env.REGISTER_DESKTOP==='1'?JSON.parse(await readFile(path.join(dataRoot,'desktop-session.json'),'utf8')):null;
const token=desktopSession?.token||randomBytes(24).toString('hex');
let backgroundApiKey=await loadSmartstoreAIKey(dataRoot);
const protectedBranding=brandingLock(dataRoot);
const state={busy:false,phase:'idle',logs:[],product:null,folder:null,error:null,paused:null,revision:Date.now(),collectionInput:null,detailFallbackRequest:null,photoPreparation:null};
const bgRequestOwners=new Map();
const bgClientSig=req=>`${String(req.headers.host||'').toLowerCase()}|${String(req.headers['user-agent']||'')}`;
let backgroundMutations=0;
let backgroundRunner,backgroundPendingApply;
const backgroundRunnerSettings=await readFile(path.join(dataRoot,'background-runner-settings.json'),'utf8').then(JSON.parse).catch(error=>{if(error.code==='ENOENT')return {};throw error;});
const backgroundWorkflow=createBackgroundWorkflow({getState:()=>({...state,busy:state.busy||backgroundMutations>0}),cacheRoot:path.join(dataRoot,'background-cache'),onInvalidate:({jobId}={})=>{backgroundPendingApply?.cancel();void backgroundRunner?.cancel().catch(()=>{});if(jobId)void assistantQueue.cancelBackgroundJob(jobId).catch(()=>{});}});
backgroundPendingApply=createPendingBackgroundApply({workflow:backgroundWorkflow,onComplete:result=>log(result.message),onFailure:failure=>log(failure.message)});
backgroundRunner=createBackgroundRunner({root,nodePath:process.execPath,sandboxMode:backgroundRunnerSettings.sandboxMode||'workspace-write',onFailure:failure=>{if(!backgroundPendingApply.has(failure.jobId))backgroundWorkflow.fail(failure);},onExit:({jobId,phase})=>{if(phase==='exited'&&!backgroundPendingApply.has(jobId))backgroundWorkflow.fail({jobId,message:'합성 작업 연결이 완료 전에 종료되었습니다. 현재 대표이미지는 유지했습니다. 다시 시도해 주세요.'});}});
const newProductResearch=startNewProductResearch(root,{isBusy:()=>state.busy||state.photoPreparation?.status==='preparing'});
const newProductPrequeue=createNewProductPrequeue({
  dataRoot,
  isBusy:()=>state.busy||state.photoPreparation?.status==='preparing'||newProductResearch.state.status==='running',
  collectProduct:async(style,folder,signal)=>collect(style,folder,()=>{},()=>signal?.aborted,signal,{saveSmartstoreSource:true,noticeCacheRoot:smartstoreCollectionOptions.noticeCacheRoot,recognizeMaterial:readRapidOcrMaterial,allowMissingDetail:false}),
  optimizeLotte:async product=>optimizeLotteSeo(product,{currentTitle:product.name,naverCredentials,searchAdCredentials,searchAdClient,shoppingClient,storeConversionMap:await storeConversionStore.getEntriesMap()}),
  optimizeSmartstore:async product=>optimizeSmartstoreTitleSeo(product,{naverCredentials,searchAdCredentials,searchAdClient,shoppingClient,storeConversionMap:await storeConversionStore.getEntriesMap()}),
  warmSmartstore:async(product,folder,signal)=>{
    await prefetchSmartstoreSellingPoints(product,folder,{dataRoot,signal,log:()=>{}}).catch(()=>{});
    if(signal?.aborted)return null;
    const photos=await findPhotos(product,{dataRoot,includeExcluded:true}).catch(()=>[]);
    if(!photos.length)return {photoCount:0,filled:0,remaining:0,warmedAt:new Date().toISOString()};
    const draft=await prefillPhotoColors(product,folder,{dataRoot,signal,log:()=>{}}).catch(()=>null);
    return {
      photoCount:photos.length,
      filled:draft?.filled||0,
      remaining:draft?.remaining??photos.length,
      warmedAt:new Date().toISOString(),
    };
  },
});
const benefitResearch=startNewListingMonitor(root,{onSnapshot:website=>{void newProductResearch.observe(website);void newProductPrequeue.observe(website);}});
benefitResearch.state.folderResearch=newProductResearch.state;
if(process.env.REGISTER_RESTORE){const restored=path.resolve(process.env.REGISTER_RESTORE);if(restored.startsWith(dataRoot+path.sep)){state.product=JSON.parse(await readFile(restored,'utf8'));repairCategoryFields(state.product);if(state.product.categoryMatch){state.product.fieldStatus||={};state.product.fieldStatus.category=state.product.categoryMatch.status;}state.product.keywords??=buildKeywords(state.product);state.folder=path.dirname(restored);state.phase='done';state.revision++;}}
if(state.product){try{assertAdultProduct(state.product);}catch(error){if(error.code!=='JUNIOR_PRODUCT')throw error;state.product=null;state.folder=null;state.phase='error';state.error=error.message;state.revision++;}}
if(state.product){state.product=await productEdits.apply(state.product);await applyExtraExclusions(state.folder,state.product);}
if(state.product)await backgroundWorkflow.restoreReview();
if(state.product&&!materialAlreadySet(state.product)&&recoverUnmarkedNoticeMaterial(state.product.noticeAnalysis)){
 const product=state.product;
 product.material=product.noticeAnalysis.material;
 product.fieldStatus={...product.fieldStatus,material:product.noticeAnalysis.fieldStatus.material};
 product.warnings=product.warnings?.filter(w=>!w.startsWith('소재 혼용률'))||[];
}
if(state.product&&state.folder){
  try{const previous=JSON.parse(await readFile(path.join(state.folder,'smartstore-tags-result.json'),'utf8'));if(previous.style===state.product.style){if(previous.validationOnly)state.tagValidation=previous;else state.tagResult=previous;}}
  catch(e){if(e.code!=='ENOENT')throw e;}
}
let extraImageEdits=Promise.resolve();
function log(message){if(state.phase==='smartstore-auto'&&state.autoProgress?.status==='running')state.autoProgress.message=message;state.logs.push({time:new Date().toLocaleTimeString('ko-KR'),message});state.logs=state.logs.slice(-300);console.log(message);}
const bot=new LotteAutomation(dataRoot,log);bot.onPause=message=>{state.paused=message;};
const smartBot=new SmartstoreAutomation(dataRoot,log);
const remoteBrowser=createRemoteBrowserController({dataRoot,getAutomations:()=>[bot,smartBot]});
let pendingSmartstoreRun=null;
function releaseSmartstoreRun(run){
 run?.formBinding?.dispose();run?.editor?.binding?.dispose();
 if(pendingSmartstoreRun===run)pendingSmartstoreRun=null;
}
const changedSmartstoreSource=()=>Object.assign(Error('품번·입력값·사진 또는 상세 원본이 바뀌었습니다. 기존 입력 화면은 그대로 두었습니다. 자료를 확인한 뒤 새로 연 수정·복사등록 화면에서 시작해 주세요.'),{code:'SMARTSTORE_RESUME_SOURCE_CHANGED'});
function colorRecoveryOptions(signal,apiKey){return {dataRoot,signal,apiKey,log,
 readSource:(product,options)=>smartBot.importExistingPhotos(product,options),
 assertCurrent:(product,folder)=>{if(state.product?.style!==product.style||state.product?.sourceUrl!==product.sourceUrl||state.folder!==folder)throw Error('현재 상품이 변경되어 수집 사진을 적용하지 않았습니다.');},
 onRecovery:product=>{state.photoPreparation={style:product.style,status:'preparing',pendingPhotoCount:product.smartstoreDetail.pendingPhotoCount,message:'기존 상품의 색상 구간을 자동으로 대조하고 있습니다.'};},
 onImported:({product,stage,result})=>{state.photoImport={...stage,status:'applied',selectedCount:result.selectedCount,detailReady:(product.smartstoreDetail?.sellingPoints?.length||0)>=2&&product.smartstoreDetail?.sellingPointReview?.status!=='needs-review'};}
};}
async function publishPhotoPreview(product,folder){
 const listing=await prepareListingImages(product,folder,{dataRoot});
 if(!product.smartstoreDetail?.photoCount&&!product.images?.detail&&!product.detailFallbackApproved)throw Error('상세사진 또는 공식 상세 원본을 확인해 주세요.');
 state.product=product;state.folder=folder;
 state.photoPreparation=smartstorePreparationStatus(product,listing);state.revision++;
 log('미리보기 갱신 · 대표 1장 · 추가 '+listing.extras.length+'장 · 상세사진 '+state.photoPreparation.detailCount+'장 · '+(state.photoPreparation.templateReady?'사진·템플릿 준비 완료':state.photoPreparation.message));
 if(state.phase!=='smartstore-auto')warmSmartstoreUpload(product,folder);
 return listing;
}
let uploadWorkRoot,uploadWarmup;
function smartstoreUploadWorkRoot(){
 return uploadWorkRoot||=desktopDirectory().then(desktop=>path.join(desktop,'..','상품등록기 작업자료','스마트스토어')).catch(()=>path.join(dataRoot,'smartstore-upload-work'));
}
async function prepareSmartstoreParts(output,folder,detail,workRoot,{signal,log,style}={}){
 const comparison=await loadSmartstoreLinkedComparison(dataRoot,style);
 const parts=await smartstoreUploadParts(output,folder,path.join(root,'public/smartstore-template/brand-intro.jpg'),{
  ...detail,dataRoot,signal,log,partsCacheRoot:path.join(workRoot,'parts')
 });
 return prependSmartstoreLinkedComparison(parts,comparison);
}
function warmSmartstoreUpload(product,folder){
 const previous=uploadWarmup;previous?.controller.abort();
 if(product.photoSelectionPending||!product.smartstoreDetail?.photoFiles||product.smartstoreDetail.pendingPhotoCount||(!state.photoPreparation?.templateReady&&!product.smartstoreDetail.omitSellingPoints))return;
 const snapshot=structuredClone(product),controller=new AbortController(),{signal}=controller;
 const warmup={folder,controller,task:null};uploadWarmup=warmup;
 warmup.task=(async()=>{
  await previous?.task;signal.throwIfAborted();
  const workRoot=await smartstoreUploadWorkRoot();await mkdir(workRoot,{recursive:true});
  const temp=await mkdtemp(path.join(workRoot,'prepare-')),output=path.join(temp,'detail.png');
  try{
   const detail=await renderPreparedSmartstoreDetail(snapshot,folder,output,{signal,dataRoot,cacheOnly:true,renderCacheBase:path.join(workRoot,'render')});
   const parts=await prepareSmartstoreParts(output,folder,detail,workRoot,{signal,style:snapshot.style});
   if(!signal.aborted&&state.product?.style===snapshot.style&&state.folder===folder&&!state.busy)log('스마트스토어 상세 첨부 '+parts.files.length+'장 미리 준비 완료');
  }finally{
   await unlink(output).catch(()=>{});await rmdir(temp).catch(()=>{});
  }
 })().catch(()=>{}).finally(()=>{if(uploadWarmup===warmup)uploadWarmup=null;});
}
async function renderSmartstoreUpload(product,folder,output,{signal,prepared=false}={}){
 const warming=uploadWarmup;
 if(warming){if(warming.folder!==folder)warming.controller.abort();await warming.task;}
 signal?.throwIfAborted();
 const workRoot=await smartstoreUploadWorkRoot();
 const render=prepared?renderPreparedSmartstoreDetail:saveSmartstoreDetail;
 const detail=await render(product,folder,output,{signal,log,dataRoot,uploadOnly:true,renderCacheBase:path.join(workRoot,'render')});
 const parts=await prepareSmartstoreParts(output,folder,detail,workRoot,{signal,log,style:product.style});
 return {detail,parts};
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
async function body(req,maxBytes=1600000){let text='';for await(const chunk of req){text+=chunk;if(text.length>maxBytes)throw Error('요청이 너무 큽니다.');}return JSON.parse(text||'{}');}
let activeAbort=null;
let colorDraftAbort=null,noticeReviewAbort=null;
function startNoticeMaterialReview(product,folder){
 noticeReviewAbort?.abort();
 const controller=new AbortController();noticeReviewAbort=controller;
 if(materialAlreadySet(product))return;
 const current=()=>!controller.signal.aborted&&state.product===product&&state.folder===folder;
 void reviewNoticeMaterial(product,folder,{dataRoot,signal:controller.signal}).then(async review=>{
  if(!review||!current())return;
  // A cached result can arrive before collection finishes. Keep it until the same product is idle.
  while(state.busy&&current())await new Promise(resolve=>setTimeout(resolve,100));
  backgroundMutations++;
  try{if(await applyNoticeMaterialReview(product,folder,review,{signal:controller.signal,isCurrent:()=>current()&&!state.busy})){
   state.revision++;log('공식 고시 소재 자동 재판독 반영: '+product.material);
  }}finally{backgroundMutations--;}
 }).catch(error=>{if(current())log('소재 자동 재판독 확인 필요: '+error.message);});
}
async function recoverCollectedSmartstoreMaterial(product,folder,signal){
 if(materialAlreadySet(product))return;
 try{
  const notice=await analyzeNoticeCached(path.join(folder,'info.jpg'),{
   cacheRoot:smartstoreCollectionOptions.noticeCacheRoot,recognizeMaterial:readRapidOcrMaterial,log,signal,
  });
  applyCollectedMaterial(product,notice);
  product.noticeAnalysis=notice;
 }catch(error){
  signal.throwIfAborted();
  log('기존 공식 고시의 제품 소재를 다시 읽지 못했습니다. 고시 원본을 확인해 주세요.');
 }
}
function startPhotoColorDraft(product,folder){
 colorDraftAbort?.abort();const controller=new AbortController();colorDraftAbort=controller;
 const current=()=>state.product?.style===product.style&&state.product?.sourceUrl===product.sourceUrl&&state.folder===folder;
 void prefetchSmartstoreSellingPoints(product,folder,{dataRoot,signal:controller.signal,log:message=>{if(current())log(message);}}).catch(()=>{});
 state.photoColorDraft={style:product.style,status:'running',message:'사진 색상 빠른 추정·케어라벨 자동 구분 중 · 수동 선택 가능'};
 void prefillPhotoColors(product,folder,{dataRoot,signal:controller.signal,log:message=>{if(current()){log(message);if(message.startsWith('사진 대조 '))state.photoColorDraft.message=message+' · 색상 초안 판별 중';}}}).then(result=>{
  if(!current()||controller.signal.aborted)return;
  state.photoColorDraft={style:product.style,status:'ready',...result,message:'색상 초안 '+result.filled+'장 · 미지정 '+result.remaining+'장 · 자동 추정이므로 색상을 확인해 주세요.'};
  state.photoPreparation={style:product.style,status:'selecting',message:state.photoColorDraft.message+' 구도 확인 후 반영하면 템플릿을 만듭니다.'};log(state.photoColorDraft.message);
 }).catch(e=>{if(current()&&!controller.signal.aborted){state.photoColorDraft={style:product.style,status:'needs-review',message:'색상 자동 추정 확인 필요: '+e.message};state.photoPreparation={style:product.style,status:'selecting',message:state.photoColorDraft.message};log(state.photoColorDraft.message);}});
}
function job(phase,fn){if(state.busy)throw Error('진행 중인 작업이 있습니다.');newProductResearch.pause();newProductPrequeue.pause();const controller=new AbortController();activeAbort=controller;state.busy=true;state.phase=phase;state.error=null;state.completedJob=null;if(phase==='smartstore-auto'){state.autoStep='collect';state.autoProgress=startSmartstoreProgress();}Promise.resolve().then(fn).then(()=>{state.phase=controller.signal.aborted?'stopped':'done';if(!controller.signal.aborted){state.completedJob=phase;if(phase==='smartstore-detail-only')log('상세설명 교체 완료 · 편집기에서 확인해 주세요. 상품 저장·등록은 하지 않았습니다.');}}).catch(e=>{state.error=controller.signal.aborted?null:e.message;if(state.photoPreparation?.status==='preparing')state.photoPreparation={...state.photoPreparation,status:controller.signal.aborted?'stopped':'needs-review',message:controller.signal.aborted?'사진 준비를 중단했습니다.':e.message};if(['PHOTO_ANALYSIS_REQUIRED','PHOTO_FOLDER_EMPTY'].includes(e.code)&&!controller.signal.aborted)state.photoPreparation={style:state.product?.style,status:e.code==='PHOTO_ANALYSIS_REQUIRED'?'needs-analysis':'missing',photoCount:e.photoCount||0,unknownCount:e.unknownCount||0,message:e.message};if(e.code==='DETAIL_SOURCE_MISSING'&&!controller.signal.aborted)state.detailFallbackRequest={input:state.collectionInput};state.phase=controller.signal.aborted?'stopped':'error';log(controller.signal.aborted?'작업을 중단했습니다.':e.message);}).finally(()=>{if(phase==='smartstore-auto')finishSmartstoreProgress(state.autoProgress,state.phase,state.error);state.busy=false;state.paused=null;activeAbort=null;void Promise.all([bot.releaseConnection?.(),smartBot.releaseConnection?.()]).catch(()=>{});});}
const server=http.createServer(async(req,res)=>{
  let backgroundMutation=false,backgroundSourceChange=false;
  try{
    const url=new URL(req.url,'http://localhost');
    const port=server.address().port;
    if(!isAllowedRequestHost(req.headers.host,port)){res.writeHead(403);return res.end();}
    if(req.method==='POST'&&!isAllowedPostOrigin(req.headers.origin,req.headers.host))return json(res,403,{error:'잘못된 요청 출처'});
    if(url.pathname==='/'&&url.searchParams.has('key')){
      const headers={Location:'/'};
      if(url.searchParams.get('key')===token)headers['Set-Cookie']=`${registerCookieName(port)}=${token}; HttpOnly; SameSite=Strict; Path=/`;
      res.writeHead(302,headers);return res.end();
    }
    if(desktopSession&&!validRegisterCookie(req.headers.cookie,token,port))return json(res,403,{error:'시작 화면의 전용 링크로 접속해 주세요.'});
    if(['GET','HEAD'].includes(req.method)&&url.pathname==='/smartstore-brand-video.mp4')return await serveBrandVideo(req,res,dataRoot,url.searchParams.get('variant')==='women'?{filename:'women.mp4',expectedHash:WOMEN_VIDEO_HASH}:undefined);
    if(req.method==='GET'&&url.pathname==='/api/branding')return json(res,200,await protectedBranding.get());
    if(req.method==='GET'&&url.pathname==='/api/network-info')return json(res,200,detectNetworkEndpoints(port));
    if(req.method==='GET'&&(url.pathname==='/api/gdrive-deploy'||url.pathname==='/api/mybox-deploy'))return json(res,200,{...myboxDeploy.state,portable:process.env.REGISTER_PORTABLE==='1'});
    if(req.method==='POST'&&(url.pathname==='/api/gdrive-deploy'||url.pathname==='/api/mybox-deploy')){
      if(process.env.REGISTER_PORTABLE==='1')throw Error('자동배포 설정은 코드 수정 PC에서 변경해 주세요.');
      const b=await body(req);
      if(b.action==='runNow'){
        const wasEnabled=myboxDeploy.state.enabled;
        if(!wasEnabled)await myboxDeploy.configure(true,b.driveDir);
        const result=await myboxDeploy.runNow(b.sha);
        if(!wasEnabled)await myboxDeploy.configure(false);
        return json(res,200,result);
      }
      await myboxDeploy.configure(b.enabled,b.driveDir);
      if(b.enabled)myboxDeploy.schedule(githubSync.state?.sha,{force:true});
      return json(res,200,myboxDeploy.state);
    }
    if(req.method==='GET'&&url.pathname==='/api/shared-state-sync')return json(res,200,sharedStateSync.state);
    if(req.method==='POST'&&url.pathname==='/api/shared-state-sync')return json(res,200,await sharedStateSync.runNow());
    if(req.method==='GET'&&url.pathname==='/api/data-cleanup')return json(res,200,dataCleanup.state);
    if(req.method==='POST'&&url.pathname==='/api/data-cleanup')return json(res,200,await dataCleanup.runNow({force:true}));
    if(req.method==='GET'&&url.pathname==='/api/remote-browser/status'){
      return json(res,200,await remoteBrowser.getStatus({preferredChannel:url.searchParams.get('channel')||undefined}));
    }
    if(req.method==='GET'&&url.pathname==='/api/remote-browser/screenshot'){
      const tabParam=url.searchParams.get('tab');
      const tabIndex=tabParam!==null&&tabParam!==''?Number(tabParam):undefined;
      const quality=Number(url.searchParams.get('q')||68);
      const shot=await remoteBrowser.capture({tabIndex:Number.isInteger(tabIndex)?tabIndex:undefined,preferredChannel:url.searchParams.get('channel')||undefined,quality});
      res.writeHead(200,{
        'Content-Type':'image/jpeg',
        'Cache-Control':'no-store',
        'X-Viewport-Width':String(shot.width),
        'X-Viewport-Height':String(shot.height),
        'X-Tab-Index':String(shot.tabIndex),
        'X-Tab-Url':encodeURIComponent(shot.url||''),
      });
      return res.end(shot.buffer);
    }
    if(req.method==='POST'&&url.pathname==='/api/remote-browser/open'){
      const b=await body(req);
      const ch=b.channel==='smartstore'?'smartstore':'lotte';
      if(state.busy){
        const focused=await remoteBrowser.focusWindow({preferredChannel:ch}).catch(()=>false);
        if(focused){
          return json(res,200,{ok:true,channel:ch,focused:true,status:await remoteBrowser.getStatus({preferredChannel:ch})});
        }
        return json(res,409,{error:'현재 다른 작업이 진행 중입니다.'});
      }
      if(ch==='smartstore'){
        await smartBot.open();
      }else{
        await bot.open();
      }
      if(b.bringToFront)await remoteBrowser.focusWindow({preferredChannel:ch}).catch(()=>{});
      const status=await remoteBrowser.getStatus({preferredChannel:ch});
      // PC 창 열기 후에는 CDP 제어 연결을 즉시 해제해 전용 크롬이 일반 크롬처럼 자유롭게 동작하도록 유지
      await Promise.all([
        bot.releaseConnection?.(),
        smartBot.releaseConnection?.(),
        b.bringToFront?remoteBrowser.close?.():Promise.resolve(),
      ]).catch(()=>{});
      return json(res,200,{ok:true,channel:ch,focused:!!b.bringToFront,status});
    }
    if(req.method==='POST'&&url.pathname==='/api/remote-browser/action'){
      const b=await body(req);
      return json(res,200,await remoteBrowser.performAction(b));
    }
    if(req.method==='POST'&&url.pathname==='/api/remote-browser/auto-login'){
      const b=await body(req);
      return json(res,200,await remoteBrowser.autoLogin({
        tabIndex:Number.isInteger(b.tabIndex)?b.tabIndex:null,
        preferredChannel:b.preferredChannel||undefined,
        stores:browserLogins,
      }));
    }
    if(req.method==='POST'&&url.pathname==='/api/remote-browser/viewport'){
      const b=await body(req);
      if(state.busy&&b.mode==='compact'){
        return json(res,200,{ok:false,busy:true,compact:false,message:'자동입력 진행 중에는 PC 창 크기를 변경하지 않습니다.'});
      }
      return json(res,200,await remoteBrowser.setViewportPreset({
        mode:b.mode==='restore'?'restore':'compact',
        tabIndex:Number.isInteger(b.tabIndex)?b.tabIndex:null,
        preferredChannel:b.preferredChannel||undefined,
      }));
    }
    if(req.method==='GET'&&url.pathname==='/api/assistant/state'){
      return json(res,200,await assistantQueue.getState());
    }
    if(req.method==='POST'&&url.pathname==='/api/assistant/request'){
      const b=await body(req);
      const ctx={
        channel:b.context?.channel||null,
        style:b.context?.style||state.product?.style||null,
        phase:state.phase,
        error:state.error||null,
        recentLogs:state.logs.slice(-10),
      };
      return json(res,201,await assistantQueue.enqueueRequest({text:b.text,context:ctx,phase:'plan'}));
    }
    if(req.method==='POST'&&url.pathname==='/api/assistant/approve'){
      const b=await body(req);
      return json(res,201,await assistantQueue.approvePlan(b.planJobId,b.note||''));
    }
    if(req.method==='POST'&&url.pathname==='/api/assistant/cancel'){
      const b=await body(req);
      return json(res,200,await assistantQueue.cancelPlan(b.planJobId));
    }
    if(req.method==='POST'&&url.pathname==='/api/assistant/clear'){
      return json(res,200,await assistantQueue.clearChat());
    }
    if(req.method==='GET'&&url.pathname==='/api/naver-searchad-status'){
      return json(res,200,{
        configured:hasSearchAdCredentials(searchAdCredentials),
        customerIdMasked:maskCustomerId(searchAdCredentials.customerId),
      });
    }
    if(req.method==='POST'&&url.pathname==='/api/naver-searchad-settings'){
      if(state.busy)return json(res,409,{error:'진행 중인 작업이 끝난 뒤 설정을 변경해 주세요.'});
      const b=await body(req);
      if(b.clear){
        searchAdCredentials=await saveSearchAdCredentials(dataRoot,{clear:true});
        return json(res,200,{configured:false,customerIdMasked:'',message:'네이버 검색광고 API 저장 정보를 삭제했습니다.'});
      }
      const candidate={
        customerId:String(b.customerId||'').trim(),
        apiLicense:String(b.apiLicense||'').trim(),
        secretKey:String(b.secretKey||'').trim(),
      };
      if(!/^\d{3,20}$/.test(candidate.customerId))return json(res,400,{error:'Customer ID는 숫자로 입력해 주세요.'});
      if(!/^\S{10,200}$/.test(candidate.apiLicense)||!/^\S{10,200}$/.test(candidate.secretKey)){
        return json(res,400,{error:'액세스 라이선스(API Key)와 비밀키(Secret Key)를 확인해 주세요.'});
      }
      const verified=await searchAdClient.verify(candidate);
      searchAdCredentials=await saveSearchAdCredentials(dataRoot,candidate);
      return json(res,200,{
        configured:true,
        customerIdMasked:maskCustomerId(searchAdCredentials.customerId),
        ...verified,
        message:'네이버 검색광고 공식 API 연결을 확인하고 저장했습니다.',
      });
    }
    if(req.method==='GET'&&url.pathname==='/api/keyword-finder/status'){
      return json(res,200,{
        searchAdConfigured:hasSearchAdCredentials(searchAdCredentials),
        searchAdCustomerIdMasked:maskCustomerId(searchAdCredentials.customerId),
        shoppingInsightConfigured:hasShoppingInsightCredentials(naverCredentials),
        categories:INSIGHT_CATEGORY_OPTIONS,
        apparelCategories:COMMON_APPAREL_CATEGORIES,
      });
    }
    if(req.method==='GET'&&url.pathname==='/api/keyword-finder/active-product'){
      const p=state.product;
      if(!p)return json(res,200,{hasProduct:false,sets:[],keywords:[],category:'50000000',label:''});
      const built=buildProductCompareSets(p);
      return json(res,200,{
        hasProduct:built.sets.length>0,
        ...built,
      });
    }
    if(req.method==='POST'&&url.pathname==='/api/keyword-finder/style'){
      const b=await body(req);
      const product=await resolveProductByStyle(b.style,{activeProduct:state.product,dataRoot});
      const built=buildProductCompareSets(product);
      return json(res,200,{
        hasProduct:built.sets.length>0,
        ...built,
      });
    }
    if(req.method==='POST'&&url.pathname==='/api/keyword-finder/lookup'){
      const b=await body(req);
      const result=await lookupKeywords({
        keywords:b.keywords,
        category:b.category,
        searchAdCredentials,
        searchAdClient,
        naverCredentials,
      });
      return json(res,200,result);
    }
    if(req.method==='POST'&&url.pathname==='/api/keyword-finder/insight'){
      const b=await body(req);
      const result=await fetchKeywordShoppingInsightDetail(b.keyword,{
        category:b.category,
        monthlySearch:Number(b.monthlySearch)||0,
        naverCredentials,
      });
      return json(res,200,result);
    }
    if(req.method==='POST'&&url.pathname==='/api/keyword-finder/gender'){
      const b=await body(req);
      const result=await fetchKeywordGenderSummary(b.keyword,{
        category:b.category,
        naverCredentials,
      });
      const mainCategory=resolveKeywordMainCategory(b.keyword,result);
      return json(res,200,{keyword:b.keyword,gender:result,mainCategory});
    }
    if(req.method==='POST'&&url.pathname==='/api/keyword-finder/category'){
      const b=await body(req);
      await saveUserVerifiedCategory({
        keyword:b.keyword,
        primary:b.primary,
        percent:b.percent,
        secondary:b.secondary,
        clear:Boolean(b.clear),
      });
      const genderSummary=b.gender||await fetchKeywordGenderSummary(b.keyword,{
        category:b.category,
        naverCredentials,
      });
      const mainCategory=resolveKeywordMainCategory(b.keyword,genderSummary);
      return json(res,200,{ok:true,keyword:b.keyword,mainCategory});
    }
    if(req.method==='GET'&&url.pathname==='/api/naver-shopping-status'){
      const stats=await shoppingClient.getStats();
      return json(res,200,{
        configured:hasShoppingInsightCredentials(naverCredentials),
        source:'NAVER API HUB (기존 키 자동 공유)',
        ...stats,
      });
    }
    if(req.method==='POST'&&url.pathname==='/api/naver-shopping-verify'){
      const verified=await shoppingClient.verify(naverCredentials);
      const stats=await shoppingClient.getStats();
      return json(res,200,{
        configured:true,
        ...verified,
        ...stats,
        message:'기존 NAVER API HUB 키로 쇼핑 인사이트 연동이 정상 확인되었습니다.',
      });
    }
    if(req.method==='GET'&&url.pathname==='/api/prequeue/status'){
      await newProductPrequeue.ready;
      return json(res,200,newProductPrequeue.state);
    }
    if(req.method==='POST'&&url.pathname==='/api/prequeue/toggle'){
      const b=await body(req);
      return json(res,200,await newProductPrequeue.setEnabled(b.enabled!==false));
    }
    if(req.method==='POST'&&url.pathname==='/api/prequeue/enqueue'){
      const b=await body(req);
      const resEnq=await newProductPrequeue.enqueueOne({style:b.style,rawName:b.rawName||'',sourceUrl:b.sourceUrl||''});
      return json(res,200,{...resEnq,state:newProductPrequeue.state});
    }
    if(req.method==='POST'&&url.pathname==='/api/prequeue/enqueue-batch'){
      const b=await body(req);
      const parsed=parsePrequeueStyles(b.styles??b.text??'');
      if(!parsed.styles.length){
        return json(res,400,{error:'유효한 6자리 품번을 한 개 이상 입력해 주세요.',invalid:parsed.invalid});
      }
      const added=[],skipped=[];
      for(const style of parsed.styles){
        const r=await newProductPrequeue.enqueueOne({style});
        if(r?.queued||r?.ok)added.push(style);
        else skipped.push({style,reason:r?.reason||'already'});
      }
      return json(res,200,{
        ok:true,
        added,
        skipped,
        invalid:parsed.invalid,
        duplicateCount:parsed.duplicateCount,
        truncatedCount:parsed.truncatedCount,
        state:newProductPrequeue.state,
      });
    }
    if(req.method==='POST'&&url.pathname==='/api/prequeue/dismiss'){
      const b=await body(req);
      const resDis=await newProductPrequeue.dismiss(b.style);
      return json(res,200,{...resDis,state:newProductPrequeue.state});
    }
    if(req.method==='POST'&&url.pathname==='/api/prequeue/load'){
      if(state.busy)return json(res,409,{error:'현재 진행 중인 작업이 끝난 뒤 불러와 주세요.'});
      const b=await body(req);
      const cleanStyle=String(b.style||'').replace(/\D/g,'').slice(0,6);
      const folder=path.join(dataRoot,`${cleanStyle||'archive'}-${new Date().toISOString().replace(/[:.]/g,'-')}`);
      const loaded=await newProductPrequeue.loadFromArchive(cleanStyle,folder);
      if(!loaded)return json(res,404,{error:'드라이브 보관함에 해당 품번의 준비본이 없습니다.'});
      const {payload}=loaded;
      let loadedProduct=await productEdits.apply({...payload.product});
      assertAdultProduct(loadedProduct);
      await applyExtraExclusions(folder,loadedProduct);
      state.product=loadedProduct;
      state.folder=folder;
      state.photoPreparation=null;
      state.error=null;
      state.phase='done';
      state.lotteSeoInsights=payload.lotteSeo?{
        style:loadedProduct.style,
        titleInsights:payload.lotteSeo.titleInsights,
        searchAdTop:payload.lotteSeo.searchAdTop,
        notes:payload.lotteSeo.notes,
        usedSearchAdApi:payload.lotteSeo.usedSearchAdApi,
        usedShoppingApi:payload.lotteSeo.usedShoppingApi,
        storeMatchedCount:payload.lotteSeo.storeMatchedCount||0,
        updatedAt:Date.now(),
      }:null;
      state.revision++;
      startNoticeMaterialReview(loadedProduct,folder);
      if(b.channel==='smartstore'){
        loadedProduct.photoSelectionPending=true;delete loadedProduct.smartstoreDetail;
        state.photoPreparation={style:loadedProduct.style,status:'selecting',message:'사전 준비된 매장 사진 색상 초안을 불러오고 있습니다. 확인 후 반영하면 템플릿을 만듭니다.'};
        await writeFile(path.join(folder,'product.json'),JSON.stringify(loadedProduct,null,2)).catch(()=>{});
        startPhotoColorDraft(loadedProduct,folder);
      }
      log(`드라이브 보관본 불러오기 완료 · ${loadedProduct.style} (${loadedProduct.name})${b.channel==='smartstore'?' · 스마트스토어 사진 초안 연동':''}`);
      return json(res,200,{ok:true,style:loadedProduct.style,name:loadedProduct.name,archive:loaded.archive,smartstoreSeo:payload.smartstoreSeo||null,state:newProductPrequeue.state});
    }
    if(req.method==='GET'&&url.pathname==='/api/store-learning/status'){
      return json(res,200,await storeConversionStore.getSummary());
    }
    if(req.method==='POST'&&url.pathname==='/api/store-learning/upload'){
      const b=await body(req,15000000);
      if(!b.contentBase64||typeof b.contentBase64!=='string')return json(res,400,{error:'업로드할 엑셀/CSV 파일 내용이 없습니다.'});
      const buf=Buffer.from(b.contentBase64,'base64');
      const result=await storeConversionStore.importFileBuffer(buf,{filename:b.filename||'',channel:b.channel||'all',force:b.force===true});
      return json(res,200,result);
    }
    if(req.method==='POST'&&url.pathname==='/api/store-learning/clear'){
      return json(res,200,{ok:true,summary:await storeConversionStore.clear()});
    }
    if(req.method==='GET'&&url.pathname==='/api/lotte-seo-insights'){
      const curStyle=state.product?.style||'';
      const ins=state.lotteSeoInsights&&state.lotteSeoInsights.style===curStyle?state.lotteSeoInsights:null;
      return json(res,200,{style:curStyle,insights:ins});
    }
    if(req.method==='POST'&&url.pathname==='/api/lotte-seo-audit'){
      const b=await body(req);
      return json(res,200,auditLotteSeo({name:b.name,keywords:b.keywords,product:state.product}));
    }
    if(req.method==='POST'&&url.pathname==='/api/lotte-seo-optimize'){
      if(!state.product)return json(res,400,{error:'먼저 상품을 수집해 주세요.'});
      const b=await body(req);
      if(b.style&&b.style!==state.product.style)return json(res,409,{error:'현재 수집한 상품의 품번을 확인해 주세요.'});
      const storeConversionMap=await storeConversionStore.getEntriesMap();
      const result=await optimizeLotteSeo(state.product,{currentTitle:b.name,naverCredentials,searchAdCredentials,searchAdClient,shoppingClient,storeConversionMap});
      state.lotteSeoInsights={
        style:state.product.style,
        titleInsights:result.titleInsights,
        searchAdTop:result.searchAdTop,
        notes:result.notes,
        usedSearchAdApi:result.usedSearchAdApi,
        usedShoppingApi:result.usedShoppingApi,
        updatedAt:Date.now(),
      };
      if(b.apply===true){
        await productEdits.clearFields(state.product.style,['name','keywords']);
        state.product.name=result.title;
        state.product.keywords=result.keywords;
        if(state.product.userEditedFields){
          delete state.product.userEditedFields.name;
          delete state.product.userEditedFields.keywords;
        }
        state.revision++;
      }
      return json(res,200,result);
    }
    if(req.method==='POST'&&url.pathname==='/api/server-restart'){
      if(state.busy)return json(res,409,{error:'작업 중에는 재시작할 수 없습니다. 작업 완료 후 눌러 주세요.'});
      myboxDeploy.stop();
      githubSync.stop?.();
      uploadWarmup?.controller.abort();colorDraftAbort?.abort();noticeReviewAbort?.abort();stopOpenMausReview();newProductResearch.stop();newProductPrequeue.stop();benefitResearch.stop();
      void remoteBrowser.close().catch(()=>{});
      res.once('finish',()=>{
        const launchNext=()=>{
          const child=spawn(process.execPath,[path.join(root,'server.mjs')],{
            cwd:root,
            detached:true,
            windowsHide:true,
            stdio:'ignore',
            env:{...process.env,NO_AUTO_OPEN:'1',REGISTER_PORT:String(port)},
          });
          child.unref();
          process.exit(0);
        };
        server.close(launchNext);
        setTimeout(launchNext,1200).unref();
      });
      return json(res,200,{ok:true,restarting:true,port});
    }
    if(req.method==='GET'&&url.pathname==='/api/lotte-category-choices')return json(res,200,lotteCategoryChoices());
    if(req.method==='GET'&&url.pathname==='/api/background-preview'){
      const bytes=backgroundWorkflow.preview({jobId:url.searchParams.get('jobId'),attempt:Number(url.searchParams.get('attempt'))});
      res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'});return res.end(bytes);
    }
    if(req.method==='GET'&&url.pathname==='/api/browser-login-status')return json(res,200,await browserLoginFor(url.searchParams.get('channel')||'lotte').status());
    if(req.method==='GET'&&url.pathname==='/api/naver-status')return json(res,200,{configured:!!(naverCredentials.clientId&&naverCredentials.clientSecret),...naverVerification,researchConfigured:state.product?researchForProduct(state.product).configured:false,lastAttempt:naverLastAttempt});
    if(req.method==='GET'&&url.pathname==='/api/state'){
      const includeSmartstore=url.searchParams.get('channel')!=='lotte';
      const folder=state.folder,product=state.product;
      const [imageStates,colorChipStatus,selected,listing]=await Promise.all([
        Promise.all(['main','extra1','extra2'].map(async key=>[key,folder?(await backgroundImageStatus(folder,key)).version||null:null])),
        folder?readFile(path.join(folder,'colorchip-status.json'),'utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT')throw e;return null;}):null,
        folder?backgroundSelection(folder):'main',
        includeSmartstore&&product&&!product.photoSelectionPending?listingPreview(product,{dataRoot}):null
      ]);
      const versions=Object.fromEntries(imageStates);
      if(colorChipStatus)versions.main=(versions.main||'original')+':'+colorChipStatus.hash;
      return json(res,200,{...state,folder:undefined,capabilities:{manualTags:true,photoAnalysisSettings:true,lotteCategoryPicker:1},tagResearch:includeSmartstore&&state.product?selectedProductTagResearch(state.product,{dataRoot}):null,smartstoreListing:listing?{previewOnly:!!listing.previewOnly,photoReview:listing.photoReview,detailRevision:listing.detailRevision,mainColor:listing.main.color||'품번 폴더 사진',extraColors:listing.extras.map(p=>p.color||'제공한 상품사진'),extraRoles:listing.extras.map(p=>p.role),sourceNames:[listing.main,...listing.extras].map(p=>p.sourceName)}:null,mainImageVersion:versions.main,imageVersions:versions,colorChipStatus,backgroundSelection:selected,backgroundWork:backgroundWorkflow.status(),backgroundConfigured:!!backgroundApiKey,release:await releases.get(),githubSync:githubSync.state,benefitResearch:benefitResearchView(benefitResearch.state)});
    }
    if(req.method==='GET'&&url.pathname==='/api/smartstore-point-picker'){
      if(url.searchParams.get('channel')!=='smartstore'||!state.product||url.searchParams.get('style')!==state.product.style)throw Error('현재 스마트스토어 상품을 확인해 주세요.');
      const product=state.product,folder=state.folder,result=await pointPicker(product,folder,{dataRoot});if(state.product?.style!==product.style||state.folder!==folder)throw Error('상품이 변경됐습니다.');return json(res,200,result);
    }
    if(req.method==='GET'&&(url.pathname==='/api/smartstore-photo-review'||url.pathname.startsWith('/smartstore-review-photo/'))){
      if(url.searchParams.get('channel')!=='smartstore'||!state.product||url.searchParams.get('style')!==state.product.style)throw Error('스마트스토어의 현재 품번을 확인해 주세요.');
      if(state.busy)throw Error('사진 작업이 끝난 뒤 열어 주세요.');
      if(url.pathname==='/api/smartstore-photo-review')return json(res,200,await photoReview(state.product,{dataRoot,officialFolder:state.folder}));
      const id=url.pathname.split('/').at(-1);if(!/^[a-f0-9]{20}$/.test(id))return json(res,404,{});
      const thumbnail=await photoReviewThumbnail(state.product,id,{dataRoot});if(!thumbnail)return json(res,404,{});
      res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'private, max-age=3600'});return res.end(thumbnail);
    }
    if(req.method==='GET'&&/^\/smartstore-listing\/(?:main|extra-\d+)$/.test(url.pathname)){
      if(!state.product||url.searchParams.get('style')!==state.product.style)throw Error('현재 품번을 확인해 주세요.');
      const key=url.pathname.split('/').at(-1);const file=key==='main'?await originalListingMain(state.product,{dataRoot}):(await prepareListingImages(state.product,state.folder,{dataRoot})).extras[Number(key.slice(6))];
      if(!file)return json(res,404,{});res.writeHead(200,{'Content-Type':({'.png':'image/png','.webp':'image/webp'})[path.extname(file).toLowerCase()]||'image/jpeg','Cache-Control':'no-store'});return res.end(await readFile(file));
    }
    if(req.method==='GET'&&/^\/smartstore-import-photo\/[a-f0-9]{24}$/.test(url.pathname)){
      if(!state.folder||!state.product||state.photoImport?.style!==state.product.style)return json(res,404,{});
      const item=state.photoImport.candidates.find(c=>c.id===url.pathname.split('/').at(-1));if(!item||!(/^[a-f0-9]{24}\.(jpg|png|webp)$/.test(item.file)))return json(res,404,{});
      res.writeHead(200,{'Content-Type':({'.png':'image/png','.webp':'image/webp'})[path.extname(item.file)]||'image/jpeg','Cache-Control':'no-store'});return res.end(await readFile(path.join(state.folder,'smartstore-photo-import',item.file)));
    }
    if(req.method==='GET'&&url.pathname.startsWith('/smartstore-template/')){
      const name=url.pathname.slice('/smartstore-template/'.length);
      if(!TEMPLATE_ASSET_NAMES.includes(name))return json(res,404,{error:'없는 템플릿 파일'});
      res.writeHead(200,{'Content-Type':name.endsWith('.ttf')?'font/ttf':name.endsWith('.png')?'image/png':'image/jpeg','Cache-Control':'no-store'});
      return res.end(await readFile(path.join(root,'public','smartstore-template',name)));
    }
    if(req.method==='GET'&&/^\/smartstore-photo\/[a-f0-9]{24}$/.test(url.pathname)){
      if(!state.folder)return json(res,404,{});
      const photoId=url.pathname.split('/').at(-1),photo=await readSmartstorePhoto(state.folder,photoId,state.product?.smartstoreDetail?.photoFiles);
      if(!photo)return json(res,404,{});
      res.writeHead(200,{'Content-Type':photo.mime,'Cache-Control':'no-store'});
      return res.end(photo.bytes);
    }
    if(req.method==='GET'&&url.pathname==='/api/smartstore-two-choice')return json(res,200,{packages:await listTwoChoicePackages(dataRoot)});
    const twoChoiceFile=url.pathname.match(/^\/smartstore-two-choice\/([a-z0-9-]+)\/(preview\.html|[a-zA-Z0-9_-]+\.png|brand\.mp4)$/);
    if(req.method==='GET'&&twoChoiceFile){
      const [,id,name]=twoChoiceFile,bundle=await readTwoChoicePackage(dataRoot,id);
      if(!bundle.files[name])return json(res,404,{error:'없는 두 상품 상세 파일'});
      if(name==='brand.mp4')return await serveBrandVideo(req,res,dataRoot);
      const bytes=await readFile(bundle.files[name]);res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':'image/png','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src 'self' data:; media-src 'self'; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'"});return res.end(bytes);
    }
    if(req.method==='GET'&&url.pathname==='/api/lotte-detail-preview'){
      const {product,folder}=state;
      if(!product||!folder||url.searchParams.get('style')!==product.style)return json(res,409,{error:'상품이 변경되었습니다. 상세 미리보기를 다시 열어 주세요.'});
      const embedded=await embeddedOfficialSections(product,folder);
      if(state.product!==product||state.folder!==folder)return json(res,409,{error:'상품이 변경되었습니다.'});
      return json(res,200,{keys:officialDetailKeys(product.images,embedded)});
    }
    if(req.method==='GET'&&url.pathname==='/smartstore-detail-preview.html'){
      const current=state.product;if(!current||!state.folder)return json(res,400,{error:'먼저 상품을 수집해 주세요.'});
      if(url.searchParams.get('style')!==current.style)return json(res,409,{error:'상품이 변경되었습니다. 상세 미리보기를 다시 열어 주세요.'});
      if(current.photoSelectionPending)return json(res,409,{error:'사진 선택·반영 후 템플릿을 표시합니다.'});
      const fields=JSON.parse(url.searchParams.get('fields')||'{}');
      fields.detailTemplate=resolveDetailTemplate(fields.detailTemplate??current.detailTemplate);
      const edits={};if(Object.hasOwn(fields,'templateHeadline'))edits['templateHeadline'+fields.detailTemplate]=validateTemplateHeadline(fields.templateHeadline);for(const key of ['name','gender','material'])if(typeof fields[key]==='string'&&fields[key].length<500)edits[key]=fields[key];
      for(const key of ['colors','sizes'])if(Array.isArray(fields[key])&&fields[key].length<=100&&fields[key].every(v=>typeof v==='string'&&v.length<100))edits[key]=fields[key];
      const p=await prepareSmartstoreDetail({...current,...edits,detailTemplate:fields.detailTemplate},state.folder);
      const comparison=await loadSmartstoreLinkedComparison(dataRoot,current.style,{preview:true});
      if(state.product!==current)return json(res,409,{error:'상품이 변경되었습니다.'});
      const imageSources=comparison?"'self' data:":"'self'";
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; img-src "+imageSources+"; media-src 'self'; font-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'"});
      const preview=localSmartstorePreview(p).html;
      return res.end(comparison?preview.replace('<body>',()=>'<body>'+linkedComparisonPreview(comparison)):preview);
    }
    if(req.method==='GET'&&url.pathname.startsWith('/image/')){
      if(url.pathname==='/image/info'&&url.searchParams.has('revision')&&url.searchParams.get('revision')!==String(state.revision))return json(res,409,{error:'원본 이미지가 바뀌었어요.'});
      if(/^\/image\/wash-icon-[1-9]\d*$/.test(url.pathname)&&state.folder){
        const key=url.pathname.slice(7);
        if(!state.product?.noticeAnalysis?.washingIcons?.some(i=>i.key===key))return json(res,404,{});
        res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});return res.end(await readFile(path.join(state.folder,key+'.png')));
      }
      if(/^\/image\/(main|extra1|extra2)-original$/.test(url.pathname)&&state.folder){const key=url.pathname.slice(7).replace('-original','');res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'});return res.end(await readFile(path.join(state.folder,key+'.jpg')));}
      if(url.pathname==='/image/main'&&state.folder){const file=await prepareMainImage(state.folder);res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'});return res.end(await readFile(file));}
      if(/^\/image\/extra[12]$/.test(url.pathname)&&state.folder){const composite=await backgroundImageStatus(state.folder,url.pathname.slice(7));if(composite.ready){res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'});return res.end(await readFile(composite.file));}}
      const name=url.pathname.slice(7);if((!['info','main','extra1','extra2','detail','size','check','ready','completed','stopped'].includes(name)&&!/^color[1-9]\d*_[12]$/.test(name))||!state.folder)return json(res,404,{});
      const png=['ready','completed','stopped'].includes(name);const bytes=await readFile(path.join(state.folder,name+(png?'.png':'.jpg')));
      res.writeHead(200,{'Content-Type':png?'image/png':'image/jpeg','Cache-Control':'no-store'});return res.end(bytes);
    }
    if(req.method==='POST'){
      // Other work only holds publication. Actual source-changing actions still
      // invalidate before reading the body, including change-away-and-back.
      const backgroundAction=backgroundActionKind(url.pathname);
      if(backgroundAction!=='workflow'){backgroundMutation=true;backgroundMutations++;backgroundSourceChange=backgroundAction==='source-change';if(backgroundSourceChange)backgroundWorkflow.invalidate('품번 또는 사진을 변경하는 작업이 시작되어 이전 합성을 취소했습니다.');}
      const b=await body(req);
      if(url.pathname==='/api/background-cancel'){
        const owner=bgRequestOwners.get(b.requestId);
        if(owner&&owner!==bgClientSig(req)){
          return json(res,200,{ok:true,cancelled:false,ignored:'other-device'});
        }
        const result=backgroundWorkflow.cancel(b);
        if(result.cancelled){
          await backgroundRunner.cancel();
          await assistantQueue.cancelBackgroundJob(b.jobId).catch(()=>{});
        }
        return json(res,200,result);
      }
      if(url.pathname==='/api/background-inspect')return json(res,200,backgroundWorkflow.inspect(b));
      if(url.pathname==='/api/background-retry')return json(res,200,backgroundWorkflow.retry(b));
      if(url.pathname==='/api/background-apply-preview'){
        const result=backgroundWorkflow.manualApply(b);if(result.waiting)backgroundPendingApply.schedule(b);log(result.message);return json(res,200,result);
      }
      if(url.pathname==='/api/background-fail'){
        backgroundWorkflow.inspect(b);
        const reason=typeof b.reason==='string'?b.reason.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,300):'';
        if(!reason)throw Error('합성을 마치지 못한 구체적인 이유가 필요합니다.');
        const message='합성 확인 필요: '+reason+' 원본과 현재 대표이미지는 유지했습니다.';
        backgroundWorkflow.fail({jobId:b.jobId,message});log(message);return json(res,200,{ok:true,message});
      }
      if(url.pathname==='/api/background-prepare'){
        if(b.requestId){
          if(bgRequestOwners.size>100)bgRequestOwners.delete(bgRequestOwners.keys().next().value);
          bgRequestOwners.set(b.requestId,bgClientSig(req));
        }
        const result=await backgroundWorkflow.prepare(b);
        return json(res,200,result.cached?result:{...result,prompt:backgroundPrompt(result,{root,nodePath:process.execPath})});
      }
      if(url.pathname==='/api/background-result')return json(res,200,await backgroundWorkflow.stage(b));
      if(url.pathname==='/api/background-dispatch'){
        const current=backgroundWorkflow.dispatch(b);
        const prompt=backgroundPrompt(current,{root,nodePath:process.execPath});
        const listener=await assistantQueue.getListenerStatus();

        // 1) Antigravity 리스너 연결 시 → 무조건 100% Antigravity AI 아웃페인팅·육안 검수 우선 (블러 늘리기 절대 금지)
        if(listener.connected){
          try{
            await assistantQueue.enqueueBackgroundJob({
              jobId:b.jobId,
              style:current.style,
              key:current.key,
              sourcePath:current.sourcePath,
              prompt,
            });
            backgroundWorkflow.inspect(b);
            log(`Antigravity AI 배경 늘리기·합성 시작 · 품번 ${current.style} (${current.key})`);
            return json(res,200,{ok:true,started:true,engine:'antigravity',message:'Antigravity AI가 배경·의상 연결부를 자연스럽게 확장·검수하고 있습니다. 완료되면 대표이미지에 자동 적용합니다.'});
          }catch(error){
            backgroundWorkflow.fail({jobId:b.jobId,message:error.message});
            throw error;
          }
        }

        // 2) 리스너 미연결(PC 단독) 시 → 진짜 균일한 단색 스튜디오 배경만 로컬 확장 허용, 복잡 배경·옷 걸림은 블러 오용 차단
        const edgeCheck=await isStudioBackgroundSource(current.sourcePath).catch(()=>({isStudio:false,meanStep:99}));
        if(!edgeCheck.isStudio){
          const reason='배경이 복잡하거나 옷·사물이 가장자리에 걸쳐 있어 단순 블러 확장을 중단했습니다. Antigravity에서 상품등록기 리스너를 켠 뒤 다시 합성 진행을 눌러 주세요.';
          backgroundWorkflow.fail({jobId:b.jobId,message:reason});
          log('배경 합성 대기: '+reason);
          return json(res,200,{ok:false,started:false,engine:'blocked-complex',message:reason});
        }

        backgroundWorkflow.inspect(b);
        log(`로컬 단색 스튜디오 배경 늘리기·합성 시작 · 품번 ${current.style} (${current.key})`);
        const targetJobId=b.jobId;
        const sourcePath=current.sourcePath;
        setTimeout(async()=>{
          const bgTempDir=path.join(dataRoot,'background-jobs');
          const bgTempFile=path.join(bgTempDir,`local-bg-${targetJobId}.png`);
          try{
            await mkdir(bgTempDir,{recursive:true});
            await generateLocalStudioBackground(sourcePath,bgTempFile);
            const staged=await backgroundWorkflow.stage({jobId:targetJobId,generatedPath:bgTempFile});
            const applied=backgroundWorkflow.complete({jobId:targetJobId,reviewed:true,attempt:staged.attempt});
            if(applied.waiting)backgroundPendingApply.schedule({jobId:targetJobId,reviewed:true,attempt:staged.attempt});
            log(applied.message||'1500×1500 원본 보존 배경 합성을 완료해 대표이미지에 적용했습니다.');
          }catch(error){
            try{backgroundWorkflow.fail({jobId:targetJobId,message:'배경 합성 처리 중 확인 필요: '+error.message});}catch{}
            log('배경 합성 오류: '+error.message);
          }finally{
            await unlink(bgTempFile).catch(()=>{});
          }
        },80).unref();
        return json(res,200,{ok:true,started:true,engine:'local-studio',message:'PC 로컬 엔진으로 1500×1500 스튜디오 배경 늘리기·원본 보존 합성을 진행합니다.'});
      }
      if(url.pathname==='/api/background-complete'){
        const result=backgroundWorkflow.complete(b);if(result.waiting)backgroundPendingApply.schedule(b);log(result.message);return json(res,200,result);
      }
      requireChannel(url.pathname.slice(5),b.channel);
      if(url.pathname==='/api/notice-region-text'){
        const {folder,revision}=state;
        if(!folder||b.revision!==revision)return json(res,409,{error:'원본 이미지가 바뀌었어요. 다시 드래그해 주세요.'});
        const controller=new AbortController();
        const cancel=()=>controller.abort();
        res.once('close',cancel);
        try{
          const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]);
          const text=await readNoticeRegion(path.join(folder,'info.jpg'),b.region,signal);
          if(res.destroyed)return;
          if(state.folder!==folder||state.revision!==revision)return json(res,409,{error:'원본 이미지가 바뀌었어요. 다시 드래그해 주세요.'});
          return json(res,200,{text});
        }catch(error){
          if(!res.destroyed)return json(res,400,{error:error.name==='TimeoutError'?'글자를 읽는 데 시간이 걸리고 있어요. 범위를 줄여 다시 드래그해 주세요.':'글자를 읽지 못했어요. 다시 드래그해 주세요.'});
        }finally{res.off('close',cancel);}
        return;
      }
      if(url.pathname==='/api/price-changer/open')return json(res,200,await priceChanger.open());
      if(url.pathname==='/api/shorts-studio/open')return json(res,200,await shortsStudio.open());
      if(url.pathname==='/api/smartstore-template-headline'){
        if(state.busy||b.channel!=='smartstore'||!state.product||b.style!==state.product.style||b.sourceUrl!==state.product.sourceUrl)throw Error('현재 스마트스토어 상품과 작업 상태를 확인해 주세요.');
        const current=state.product,folder=state.folder,title=validateTemplateHeadline(b.title),detailTemplate=resolveDetailTemplate(b.detailTemplate??current.detailTemplate),fields=templateHeadlineEdits(current,title,detailTemplate);
        await productEdits.save({style:current.style,fields},current.style);
        if(state.product!==current||state.folder!==folder)throw Error('상품이 변경되었습니다.');
        Object.assign(current,fields);current.userEditedFields={...current.userEditedFields,...fields};
        await writeFile(path.join(folder,'product.json'),JSON.stringify(current,null,2));
        warmSmartstoreUpload(current,folder);
        return json(res,200,{ok:true,title});
      }
      if(url.pathname==='/api/smartstore-point-selection'){
        if(state.busy||b.channel!=='smartstore'||!state.product||b.style!==state.product.style)throw Error('현재 스마트스토어 상품과 작업 상태를 확인해 주세요.');
        const product=state.product,folder=state.folder;const selection=await savePointSelection(product,folder,b,{dataRoot});if(state.product?.style!==product.style||state.folder!==folder)throw Error('상품이 변경됐습니다.');
        if(product.smartstoreDetail){product.smartstoreDetail.sellingPoints=selection.points;product.smartstoreDetail.omitSellingPoints=selection.omit===true;product.smartstoreDetail.sellingPointReview={status:'ready',message:'선택한 소구점 적용'};const listing=await listingPreview(product,{dataRoot});if(listing)state.photoPreparation=smartstorePreparationStatus(product,listing);}
        state.revision++;await writeFile(path.join(folder,'product.json'),JSON.stringify(product,null,2));warmSmartstoreUpload(product,folder);return json(res,200,{ok:true,count:selection.points.length,omitted:selection.omit===true,previewReady:!!product.smartstoreDetail&&!product.photoSelectionPending});
      }
      if(url.pathname==='/api/smartstore-photo-review-draft'){
        if(state.busy)throw Error('현재 작업이 끝난 뒤 선택을 저장해 주세요.');
        if(b.channel!=='smartstore'||!state.product||b.style!==state.product.style||b.sourceUrl!==state.product.sourceUrl)throw Error('현재 스마트스토어 상품을 확인해 주세요.');
        return json(res,200,{ok:true,...await savePhotoReviewDraft(state.product,b,{dataRoot})});
      }
      if(state.product?.photoSelectionPending&&['/api/smartstore-detail-only','/api/smartstore-two-choice-upload'].includes(url.pathname))throw Error('사진을 먼저 선택하고 템플릿·추가이미지에 반영해 주세요.');
      if(url.pathname==='/api/smartstore-photo-review'){
        if(b.channel!=='smartstore'||!state.product||b.style!==state.product.style||b.sourceUrl!==state.product.sourceUrl)throw Error('스마트스토어의 현재 상품을 확인해 주세요.');
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 적용해 주세요.');
        const product=state.product,folder=state.folder;
        job('smartstore-combine-photos',async()=>{
          await savePhotoReview(product,b,{dataRoot});
          state.photoPreparation={style:product.style,status:'preparing'};
          const prepared=await prepareSmartstoreAuto(product,folder,{dataRoot,signal:activeAbort.signal,log});prepared.photoSelectionPending=false;
          if(state.product?.style!==product.style||state.folder!==folder)throw Error('사진 적용 중 상품이 변경됐습니다.');
          await writeFile(path.join(folder,'product.json'),JSON.stringify(prepared,null,2));
          await publishPhotoPreview(prepared,folder);log('직접 선택한 사진 연결 저장 · 템플릿·추가이미지 갱신 · 판매처 입력·업로드 안 함');
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-combine-photos'){
        if(state.product?.photoSelectionPending)throw Error('사진 색상·구도 수정에서 사용할 사진을 먼저 선택하고 반영해 주세요.');
        if(!state.product||b.style!==state.product.style)throw Error('현재 수집된 상품의 품번을 확인해 주세요.');
        const product=state.product,folder=state.folder;
        job('smartstore-combine-photos',async()=>{
          state.photoPreparation={style:product.style,status:'preparing'};
          const prepared=await prepareSmartstoreAuto(product,folder,{dataRoot,apiKey:backgroundApiKey,signal:activeAbort.signal,log});
          if(state.product?.style!==product.style||state.folder!==folder)throw Error('조합 중 상품이 변경되었습니다.');
          await writeFile(path.join(folder,'product.json'),JSON.stringify(prepared,null,2));
          await publishPhotoPreview(prepared,folder);
          log('마네킨샷+공홈 조합 준비 · 폴더 원본 전체 보존 · 판매처 입력·업로드 실행 안 함');
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-template'){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 템플릿을 선택해 주세요.');
        if(!state.product||b.style!==state.product.style)throw Error('현재 상품의 품번을 확인해 주세요.');
        const detailTemplate=resolveDetailTemplate(b.detailTemplate);
        if(b.edits)await productEdits.save(b.edits,state.product.style);
        state.product=await productEdits.apply({...state.product,detailTemplate});state.revision++;
        warmSmartstoreUpload(state.product,state.folder);
        return json(res,200,{ok:true,detailTemplate});
      }
      if(url.pathname==='/api/naver-verify'){
        return json(res,200,await ensureNaverConnection());
      }
      if(url.pathname==='/api/naver-keywords'){
        if(state.busy||!state.product||b.style!==state.product.style)throw Error('수집 완료 후 현재 상품으로 다시 조회해 주세요.');
        const current=state.product;
        const storeConversionMap=await storeConversionStore.getEntriesMap();
        const seo=await optimizeLotteSeo(current,{currentTitle:current.name,naverCredentials,searchAdCredentials,searchAdClient,shoppingClient,storeConversionMap});
        if(state.busy||state.product!==current)throw Error('상품이 변경되어 키워드를 적용하지 않았습니다.');
        const period={startDate:new Date(Date.now()-28*86400000).toISOString().slice(0,10),endDate:new Date().toISOString().slice(0,10)};
        const shopSuffix=seo.usedShoppingApi
          ?' + 쇼핑인사이트 실시간 검증'
          :(seo.shoppingVerifiedCount>0?' + 누적 쇼핑인사이트 검증':'');
        return json(res,200,{
          keywords:seo.keywords,
          length:seo.keywords.length,
          period,
          source:(seo.usedSearchAdApi
            ?'롯데ON SEO · 네이버 검색광고 월간검색량'
            :(seo.usedNaverApi?'롯데ON SEO · 네이버 데이터랩 검색 상대지수':'롯데ON SEO · 팩트+ItemScout 조합 규칙'))+shopSuffix,
          needsMoreKeywords:seo.keywords.length<35,
          audit:seo.audit,
        });
      }
      if(url.pathname==='/api/naver-settings'){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 연결해 주세요.');
        if(typeof b.clientId!=='string'||typeof b.clientSecret!=='string'||!/^\S{5,200}$/.test(b.clientId.trim())||!/^\S{5,200}$/.test(b.clientSecret.trim()))throw Error('네이버 Client ID와 Client Secret을 확인해 주세요.');
        const settings={clientId:b.clientId.trim(),clientSecret:b.clientSecret.trim()};
        naverLastAttempt={attemptedAt:new Date().toISOString(),provider:'NAVER API HUB',clientIdLength:settings.clientId.length,clientSecretLength:settings.clientSecret.length,verified:false};
        let verified;
        try{verified=await verifyNaver(settings);naverLastAttempt.verified=true;}
        catch(e){naverLastAttempt.httpStatus=e.httpStatus;naverLastAttempt.errorCode=e.apiCode;naverLastAttempt.error=e.message;throw e;}
        await writeFile(path.join(dataRoot,'naver-api-settings.json'),JSON.stringify(settings),{mode:0o600});
        naverCredentials=settings;naverVerification=verified;optimizeNaverTitle=createNaverTitleOptimizer();optimizeKeywords=createKeywordOptimizer();return json(res,200,{configured:true,...verified});
      }
      if(url.pathname==='/api/browser-login-settings'){
        if(state.busy)throw Error('현재 작업이 끝난 뒤 자동 로그인 설정을 변경해 주세요.');
        return json(res,200,await browserLoginFor(b.channel).update(b));
      }
      if(url.pathname==='/api/smartstore-optimize-title'){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 조회해 주세요.');
        if(!state.product||b.product?.style!==state.product.style)throw Error('현재 수집한 상품을 다시 확인해 주세요.');
        const p={...state.product,name:b.product.name,gender:b.product.gender,smartstoreName:b.product.smartstoreName};
        try{
          const storeConversionMap=await storeConversionStore.getEntriesMap();
          const seo=await optimizeSmartstoreTitleSeo(p,{naverCredentials,searchAdCredentials,searchAdClient,shoppingClient,storeConversionMap});
          return json(res,200,seo);
        }catch{
          return json(res,200,await optimizeNaverTitle(p,naverCredentials));
        }
      }
      if(url.pathname==='/api/smartstore-tags-optimize'){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 실행해 주세요.');
        if(!state.product||b.style!==state.product.style)throw Error('현재 상품 품번을 확인해 주세요.');
        const current=state.product;
        const result=await optimizeSmartstoreTagsSeo(current,{
          title:typeof b.title==='string'?b.title:current.smartstoreName||current.name,
          naverCredentials,
          searchAdCredentials,
          searchAdClient,
          shoppingClient,
        });
        if(b.apply!==false&&result.tags.length){
          await saveSelectedProductTags(current,result.tags.map(({id,name})=>({id,name})),{dataRoot});
          state.tagResult=null;state.tagValidation=null;state.revision++;
        }
        return json(res,200,result);
      }
      if(['/api/smartstore-tags','/api/smartstore-tags-validate'].includes(url.pathname)){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 실행해 주세요.');
        if(!state.product||b.style!==state.product.style)throw Error('현재 상품 품번을 확인해 주세요.');
        const current=state.product,folder=state.folder,validateOnly=url.pathname.endsWith('-validate');
        if(b.selectedTags!==undefined)await saveSelectedProductTags(current,b.selectedTags,{dataRoot});
        const research=selectedProductTagResearch(current,{dataRoot});
        job('smartstore-tags',async()=>{
          const report=await smartBot.runTags(current,{validateOnly,folder,research});
          if(state.product!==current)throw Error('작업 중 상품이 변경되었습니다.');
          if(validateOnly)state.tagValidation=report;else state.tagResult=report;await writeFile(path.join(folder,'smartstore-tags-result.json'),JSON.stringify(report,null,2));
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/exclude-extra-image'){
        const edit=extraImageEdits.then(async()=>{
          if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 사진을 제외해 주세요.');
          if(!state.product||!state.folder||b.style!==state.product.style)throw Error('현재 상품을 다시 확인해 주세요.');
          await excludeExtraImage(state.folder,state.product,b.key);
          return {...state.product.images};
        });
        extraImageEdits=edit.catch(()=>{});
        return json(res,200,{ok:true,images:await edit});
      }
      if(url.pathname==='/api/background-selection'){
        return json(res,200,backgroundWorkflow.select(b));
      }
      if(url.pathname==='/api/background-settings'){
        if(state.busy)throw Error('작업이 끝난 뒤 합성 설정을 변경해 주세요.');
        if(typeof b.apiKey!=='string'||!/^sk-[A-Za-z0-9_-]{16,}$/.test(b.apiKey.trim()))throw Error('올바른 OpenAI API 키를 입력해 주세요.');
        backgroundApiKey=b.apiKey.trim();
        return json(res,200,{ok:true,configured:true});
      }
      if(url.pathname==='/api/smartstore-ai-settings'){
        if(state.busy)throw Error('작업이 끝난 뒤 연결 설정을 변경해 주세요.');
        backgroundApiKey=await saveSmartstoreAIKey(dataRoot,b.apiKey);
        return json(res,200,{ok:true,configured:true});
      }
      if(url.pathname==='/api/smartstore-tags-search'){
        if(state.busy||!state.product||b.style!==state.product.style)throw Error('수집 완료 후 현재 품번으로 태그를 찾아 주세요.');
        return json(res,200,searchProductTags(state.product,b.query));
      }
      if(url.pathname==='/api/smartstore-tags-remove'){
        if(state.busy||!state.product||b.style!==state.product.style)throw Error('현재 품번을 확인하고 작업 종료 후 태그를 삭제해 주세요.');
        const record=await removeProductTag(state.product,b.tag,{dataRoot});state.tagResult=null;state.tagValidation=null;
        return json(res,200,{ok:true,tags:record.tags});
      }
      if(url.pathname==='/api/smartstore-tags-selection'){
        if(state.busy||!state.product||b.style!==state.product.style)throw Error('현재 품번의 태그 선택을 확인해 주세요.');
        const record=await saveSelectedProductTags(state.product,b.tags,{dataRoot});state.tagResult=null;state.tagValidation=null;
        return json(res,200,{ok:true,tags:record.tags,saved:true});
      }
      if(url.pathname==='/api/smartstore-tags-selected'){
        if(state.busy||!state.product||b.style!==state.product.style)throw Error('현재 품번의 태그 선택을 확인해 주세요.');
        const current=state.product,folder=state.folder;
        await saveSelectedProductTags(current,b.tags,{dataRoot});
        job('smartstore-tags',async()=>{const report=await smartBot.runTags(current,{folder,research:selectedProductTagResearch(current,{dataRoot})});state.tagResult=report;await writeFile(path.join(folder,'smartstore-tags-result.json'),JSON.stringify(report,null,2));});
        return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-auto'){
        if(state.busy)throw Error('진행 중인 작업이 있습니다.');
        if(state.product?.photoSelectionPending)throw Error('사진을 먼저 선택하고 템플릿·추가이미지에 반영해 주세요.');
        const input=b.style,parsedInput=parseProductInput(input),key=backgroundApiKey;
        const previous=state.product,previousFolder=state.folder;
        const detailTemplate=resolveDetailTemplate(b.detailTemplate??previous?.detailTemplate);
        const selectedTitle=b.selectedTitle;
        const last=pendingSmartstoreRun;
        const retry=b.resumeId!==undefined;
        if(retry){
          const ready=last?.checkpoint.ready;
          if(!ready||b.resumeId!==last.id)throw Error('이어서 진행할 이전 작업을 찾지 못했습니다. 현재 판매자 화면부터 확인해 주세요.');
          const p=ready.prepared;
          const sameInput=parsedInput.url?parsedInput.url===p.sourceUrl:parsedInput.style===p.style;
          if(!sameInput||previous?.style!==p.style||previous?.sourceUrl!==p.sourceUrl||previousFolder!==ready.folder||
             last.revision!==state.revision||detailTemplate!==p.detailTemplate||
             selectedTitle&&(selectedTitle.style!==p.style||String(selectedTitle.title??'').trim()!==p.smartstoreName)||
             Object.entries(b.edits?.fields||{}).some(([name,value])=>name==='smartstoreName'?String(value).trim()!==p.smartstoreName:p.userEditedFields?.[name]!==value)){
            if(state.autoProgress?.retry?.id===last.id)state.autoProgress.retry=null;
            throw changedSmartstoreSource();
          }
        }else{
          if(last?.form&&await last.formBinding?.verify().then(()=>true,()=>false))throw Error('이전 상품 입력이 이 화면에 남아 있습니다. 이어서 진행하거나 판매자센터에서 새 수정·복사등록 화면을 열어 주세요.');
          releaseSmartstoreRun(last);
          if(b.edits)await productEdits.save(b.edits,previous?.style);
        }
        const run=retry?last:{id:randomBytes(8).toString('hex'),checkpoint:{},history:[],folder:null};
        const sourceUrlHint=previous&&(parsedInput.style===previous.style||parsedInput.url===previous.sourceUrl)?previous.sourceUrl:null;
        job('smartstore-auto',async()=>{
          const signal=activeAbort.signal,progress=state.autoProgress,timings={};
          progress.timings=timings;
          const checkCurrent=()=>{signal.throwIfAborted();if(run.revision!==state.revision||state.product?.style!==run.style||state.folder!==run.folder)throw changedSmartstoreSource();};
          const verifySources=async(p,folder)=>{checkCurrent();if(run.sourceStamp!==await smartstoreSourceStamp(p,folder,{dataRoot}))throw changedSmartstoreSource();checkCurrent();};
          let status='error';
          try{
            const result=await runSmartstoreAuto({input,apiKey:key,signal,log,checkpoint:run.checkpoint,
              verifyResume:async ready=>{
                await run.formBinding?.verify();await run.editor?.binding?.verify();
                await verifySources(ready.prepared,ready.folder);
              },
              step:(name,label)=>{state.autoStep=name;advanceSmartstoreProgress(progress,name);progress.stepLabel=label;},
              onTiming:(name,timing)=>{timings[name]=timing;},
              preflight:p=>smartBot.preflight(p,{run}),
              collect:async value=>{
                const reused=previous?.gender==='남성'?null:await reusableSmartstoreCollection(parsedInput,previous,previousFolder,{dataRoot});
                const folder=reused?.folder||path.join(dataRoot,'smartstore-auto-'+Date.now());run.folder=folder;
                if(reused)log('현재 수집 자료 이어서 사용 · 공식몰 중복 수집 생략');
                let product=reused?.product||await collect(value,folder,log,()=>signal.aborted,signal,{...smartstoreCollectionOptions,sourceUrlHint});
                if(reused)await recoverCollectedSmartstoreMaterial(product,folder,signal);
                product.keywords=buildKeywords(product);
                product=await productEdits.apply(product);product.detailTemplate=detailTemplate;
                if(selectedTitle?.style===product.style){Object.assign(product,applySelectedSmartstoreTitle(product,selectedTitle));log('현재 전용 상품명 그대로 사용');}
                else product.smartstoreName=smartstoreTitle(product);
                smartstorePlan(product,product.consumerPrice);
                return {product,folder};
              },
              onProduct:async(product,folder)=>{run.style=product.style;state.product=product;state.folder=folder;state.photoPreparation={style:product.style,status:'preparing'};state.revision++;},
              onPrepared:async(product,folder)=>{
                const listing=await publishPhotoPreview(product,folder);
                run.revision=state.revision;run.sourceStamp=await smartstoreSourceStamp(product,folder,{dataRoot});
                return listing;
              },
              prepare:(p,folder)=>prepareSmartstoreWithColorRecovery(p,folder,colorRecoveryOptions(signal,key)),
              includeMain:false,
              render:async(p,folder)=>{
                const output=path.join(folder,p.style+'_스마트스토어자동상세_'+Date.now()+'.png');
                const {detail,parts}=await renderSmartstoreUpload(p,folder,output,{signal,prepared:true});
                return {...detail,path:output,parts};
              },
              upload:async(p,folder,{detail,preview,measure})=>{
                const uploadFiles=careLabels=>[preview.main,...preview.extras,...careLabels,...detail.parts.files,...(detail.parts.video?[detail.parts.video.file]:[])];
                const assets=await measure('uploadFiles',async()=>{
                  if(!retry)await verifySources(p,folder);
                  const careLabels=run.assets?.careLabels??await prepareCareLabelImages(p,folder,{dataRoot});
                  const assetStamp=await smartstoreAssetStamp(uploadFiles(careLabels));
                  if(run.assetStamp&&run.assetStamp!==assetStamp)throw changedSmartstoreSource();
                  run.assetStamp=assetStamp;return (run.assets={main:preview.main,extras:preview.extras,careLabels});
                });
                return smartBot.uploadPrepared(p,folder,{...assets,detailParts:detail.parts,preserveTags:true,measure,run,checkCurrent,verifyRetry:async()=>{
                  await verifySources(p,folder);
                  if(run.assetStamp!==await smartstoreAssetStamp(uploadFiles(assets.careLabels)))throw changedSmartstoreSource();
                }});
              }
            });
            checkCurrent();
            await writeFile(path.join(result.folder,'smartstore-auto-completed.json'),JSON.stringify(result,null,2));
            state.autoStep='done';status='done';releaseSmartstoreRun(run);
          }catch(error){
            status=signal.aborted?'stopped':'error';
            const changed=/^SMARTSTORE_RESUME_.*CHANGED$/.test(error.code||'');
            if(run.checkpoint.ready&&(!signal.aborted||run.form)){
              // Keep the form binding as a guard even when this retry cannot
              // continue. A fresh start must use a freshly opened form.
              pendingSmartstoreRun=run;
              if(!signal.aborted&&!changed)progress.retry={id:run.id,style:run.style,sourceUrl:run.checkpoint.ready.prepared.sourceUrl};
            }else releaseSmartstoreRun(run);
            throw error;
          }finally{
            if(run.folder&&run.style){
              run.history.push({startedAt:progress.startedAt,finishedAt:Date.now(),status,step:progress.step,timings});
              await writeFile(path.join(run.folder,'smartstore-auto-timings.json'),JSON.stringify({style:run.style,unit:'ms',attempts:run.history},null,2)).catch(()=>log('구간 시간은 화면에서 확인할 수 있습니다. 기록 파일을 쓰지 못했습니다.'));
            }
          }
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-extra-only'){
        if(state.busy)throw Error('현재 작업이 끝난 뒤 추가사진을 첨부해 주세요.');
        const product=state.product,folder=state.folder,revision=state.revision;
        if(b.channel!=='smartstore'||!product||!folder||b.style!==product.style||b.sourceUrl!==product.sourceUrl)throw Error('현재 스마트스토어 상품을 확인해 주세요.');
        if(product.photoSelectionPending)throw Error('사진을 먼저 선택하고 추가이미지에 반영해 주세요.');
        job('smartstore-extra-only',async()=>{
          const signal=activeAbort.signal;
          const checkCurrent=()=>{
            signal.throwIfAborted();
            if(state.product!==product||state.folder!==folder||state.revision!==revision)throw changedSmartstoreSource();
          };
          const {extras}=await prepareListingImages(product,folder,{dataRoot});
          checkCurrent();
          const previousRun=pendingSmartstoreRun;
          const run=previousRun?.revision===revision&&previousRun.style===product.style&&previousRun.folder===folder&&
            previousRun.checkpoint.ready?.prepared.sourceUrl===product.sourceUrl?previousRun:undefined;
          const count=await smartBot.uploadExtraPhotos(product,extras,{checkCurrent,run});
          log('추가사진 '+count+'장 첨부 확인 · 상품 저장 안 함');
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-import-photos'){
        if(state.busy)throw Error('현재 작업이 끝난 뒤 사진을 가져와 주세요.');
        if(!/^\d{6}$/.test(b.style||''))throw Error('사진을 가져올 품번 6자리를 입력해 주세요.');
        if(b.edits&&state.product)await productEdits.save(b.edits,state.product.style);
        const style=b.style;
        job('smartstore-import-photos',async()=>{
          const signal=activeAbort.signal;log('기존 상품 착용사진 수집 · 판매자 상품코드로 조회');
          let product=state.product,folder=state.folder;
          if(!product||product.style!==style||!folder){
            folder=path.join(dataRoot,style+'-photo-import-'+Date.now());
            product=await collect(style,folder,log,()=>signal.aborted,signal,smartstoreCollectionOptions);signal.throwIfAborted();
            if(product.style!==style)throw Error('공식몰에서 수집한 품번이 다릅니다.');
          }
          product=await productEdits.apply(product);state.product=product;state.folder=folder;state.photoImport=null;state.revision++;
          const {product:prepared,stage,result}=await importSmartstoreColorPhotos(product,folder,colorRecoveryOptions(signal));
          await publishPhotoPreview(prepared,folder);
          state.photoImport={...stage,status:'applied',selectedCount:result.selectedCount,detailReady:(prepared.smartstoreDetail?.sellingPoints?.length||0)>=2&&prepared.smartstoreDetail?.sellingPointReview?.status!=='needs-review'};
          if(!state.photoImport.detailReady)log('사진 수집·연결 완료 · 템플릿 준비 상태를 확인해 주세요.');
          log('색상별 사진 전체 '+result.selectedCount+'장 자동 반영 완료 · 상세 템플릿 업데이트 · 상품 저장 안 함');
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-import-photos-apply'){
        if(state.busy)throw Error('현재 작업이 끝난 뒤 사진을 적용해 주세요.');
        if(!state.product||!state.folder||b.style!==state.product.style||state.photoImport?.style!==b.style)throw Error('사진을 가져온 현재 품번을 확인해 주세요.');
        const product=await productEdits.apply(state.product),folder=state.folder;
        job('smartstore-import-photos',async()=>{
          const signal=activeAbort.signal;
          const result=await applyImportedPhotos(product,folder,b.photos,{dataRoot,signal});signal.throwIfAborted();
          const prepared=await prepareSmartstoreAuto(product,folder,{dataRoot,signal,log});signal.throwIfAborted();
          assertImportedPhotoCoverage(state.photoImport,prepared,b.photos,{requireSellingPoints:false});
          await writeFile(path.join(folder,'product.json'),JSON.stringify(prepared,null,2));await publishPhotoPreview(prepared,folder);
          state.photoImport={...state.photoImport,status:'applied',selectedCount:result.selectedCount};
          log('착용사진 '+result.selectedCount+'장 적용 · 품번 폴더 보관 · 추가이미지와 색상별 상세 템플릿 반영 · 판매자센터 저장 안 함');
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-two-choice-save'){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 저장해 주세요.');return json(res,200,await saveTwoChoicePackage(dataRoot,b.id,b.revision,b.kind));
      }
      if(url.pathname==='/api/smartstore-two-choice-upload'){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 상세를 준비해 주세요.');
        const bundle=await twoChoiceUploadParts(dataRoot,b.id,b.revision);
        job('smartstore-detail-only',async()=>{const signal=activeAbort.signal;log('두 상품 선택형 상세 준비 · '+bundle.manifest.label);const result=await smartBot.uploadTwoChoiceDetail(bundle,{signal});if(!result.editorPrepared)throw Error('두 상품 상세 편집기 준비 확인이 끝나지 않았습니다.');log('두 상품 상세 첨부 준비 완료 · 편집기 등록·상품 저장 안 함');});return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/smartstore-detail-only'){
        if(state.busy)throw Error('진행 중인 작업이 끝난 뒤 상세설명만 교체해 주세요.');
        if(!state.product||!state.folder)throw Error('먼저 현재 상품 정보와 상세 미리보기를 준비해 주세요.');
        if(b.product?.style!==state.product.style)throw Error('현재 상품의 품번을 다시 확인해 주세요.');
        const edits={};if(Object.hasOwn(b.product,'templateHeadline'))edits['templateHeadline'+resolveDetailTemplate(b.product.detailTemplate??state.product.detailTemplate)]=validateTemplateHeadline(b.product.templateHeadline);for(const key of ['name','gender','material'])if(typeof b.product[key]==='string')edits[key]=b.product[key].slice(0,500);
        for(const key of ['colors','sizes'])if(Array.isArray(b.product[key])&&b.product[key].length<=100&&b.product[key].every(v=>typeof v==='string'&&v.length<100))edits[key]=b.product[key];
        const product={...state.product,...edits,detailTemplate:resolveDetailTemplate(b.product.detailTemplate??state.product.detailTemplate)},folder=state.folder;smartBot.stopped=false;
        job('smartstore-detail-only',async()=>{
          const signal=activeAbort.signal;
          await runSmartstoreDetailOnly({product,folder,signal,log,
            connect:p=>smartBot.preflightDetailOnly(p),
            render:async(p,folder)=>{
              const output=path.join(folder,p.style+'_상세설명만수정_'+Date.now()+'.png');
              const started=Date.now();
              const {detail,parts}=await renderSmartstoreUpload(p,folder,output,{signal});
              log('상세이미지·첨부 파일 준비 완료 · '+((Date.now()-started)/1000).toFixed(1)+'초'+(detail.renderCacheHit?' · 기존 이미지 재사용':''));
              return parts;
            },
            upload:(p,folder,parts)=>smartBot.updateDetailOnly(p,folder,parts)
          });
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/background-request'){
        return json(res,409,{error:'배경 늘리기 버튼에서 현재 원본을 확인한 뒤 요청해 주세요. 검수된 결과만 안전하게 적용합니다.'});
      }
      if(url.pathname==='/api/smartstore-open'){
        if(state.busy)throw Error('진행 중인 작업이 있습니다.');
        try{await smartBot.open();}finally{await smartBot.releaseConnection?.().catch(()=>{});}
        return json(res,200,{ok:true});
      }
      if(url.pathname==='/api/smartstore-plan'||url.pathname==='/api/smartstore-test'){
        assertSmartstoreInputTitle(smartstoreTitle(b.product),b.product?.smartstoreNameUserEdited);
        if(!b.product?.smartstoreNameUserEdited&&hasDuplicateTitleMeaning(b.product,smartstoreTitle(b.product)))throw Error('스마트스토어 상품명에 같은 의미의 단어가 반복됩니다. 중복 표현을 제거해 주세요.');
        if(state.busy)throw Error('진행 중인 작업이 있습니다.');
        if(!state.product||b.product?.style!==state.product.style)throw Error('먼저 해당 상품을 수집해 주세요.');
        if(b.finalize||b.save)throw Error('스마트스토어 연결은 저장 없는 입력 테스트만 지원합니다.');
        const p={...state.product,...b.product,images:state.product.images,originalDetailUrl:state.product.originalDetailUrl,colorImages:state.product.colorImages,sourceCategory:state.product.sourceCategory};
        const plan=smartstorePlan(p,b.salePrice);
        if(url.pathname==='/api/smartstore-plan'){
          const assets={main:await prepareMainImage(state.folder),extras:[]};
          for(const key of ['extra1','extra2'])if(p.images[key])assets.extras.push(await prepareMainImage(state.folder,key));
          return json(res,200,{plan,assets});
        }
        bot.stopped=false;smartBot.stopped=false;
        job('smartstore',()=>smartBot.run(p,state.folder,plan.salePrice,b.includeImages===true));return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/learn-washing-icon'){
        if(state.busy)return json(res,409,{error:'진행 중인 작업이 끝난 뒤 아이콘을 확인해 주세요.'});
        const icons=state.product?.noticeAnalysis?.washingIcons;
        const icon=icons?.find(i=>i.key===b.key);
        if(!icon||!state.folder)throw Error('현재 상품의 아이콘을 확인해 주세요.');
        const saved=await saveIconMeaning(await readFile(path.join(state.folder,icon.key+'.png')),b.meaning);
        Object.assign(icon,saved,{known:true});
        const matched=iconWashingResult(icons);
        state.product.fieldStatus||={};
        if(matched.complete){state.product.washing=matched.value;state.product.noticeAnalysis.washing=matched.value;}
        state.product.fieldStatus.washing=matched.complete?'확인된 아이콘 저장자료 일치 · 설명 OCR 병행':'설명 OCR 유지 · 미학습 아이콘 '+icons.filter(i=>!i.known).length+'개 확인 필요';
        await writeFile(path.join(state.folder,'product.json'),JSON.stringify(state.product,null,2));
        return json(res,200,{ok:true,icons,washing:state.product.washing,status:state.product.fieldStatus.washing});
      }
      if(url.pathname==='/api/save-detail-images'){
        if(state.busy)return json(res,409,{error:'작업이 끝난 뒤 상세이미지를 저장해 주세요.'});
        if(!state.product||!state.folder)return json(res,400,{error:'먼저 상품 정보를 수집해 주세요.'});
        const current=state.product;
        if(b.channel==='smartstore'){
          if(b.product?.style!==current.style)throw Error('현재 상품을 다시 확인해 주세요.');
          const edits={};if(Object.hasOwn(b.product,'templateHeadline'))edits['templateHeadline'+resolveDetailTemplate(b.product.detailTemplate??state.product.detailTemplate)]=validateTemplateHeadline(b.product.templateHeadline);for(const key of ['name','gender','material'])if(typeof b.product[key]==='string')edits[key]=b.product[key].slice(0,500);
          for(const key of ['colors','sizes'])if(Array.isArray(b.product[key])&&b.product[key].length<=100&&b.product[key].every(v=>typeof v==='string'&&v.length<100))edits[key]=b.product[key];
          const p={...current,...edits,detailTemplate:resolveDetailTemplate(b.product.detailTemplate??current.detailTemplate)};const saveFolder=await imageDownloadFolder({manual:true});
          const savedPath=path.join(saveFolder,p.style+'_템플릿'+p.detailTemplate+'_스마트스토어상세_'+Date.now()+'.png');
          newProductResearch.pause();newProductPrequeue.pause();const controller=new AbortController();activeAbort=controller;state.busy=true;state.phase='smartstore-detail';state.error=null;
          try{
            const dimensions=await saveSmartstoreDetail(p,state.folder,savedPath,{signal:controller.signal});
            state.phase='done';log('스마트스토어 확정 템플릿 상세페이지 저장 완료 · 품번 '+p.style);
            return json(res,200,{ok:true,path:savedPath,...dimensions});
          }catch(e){state.phase=controller.signal.aborted?'stopped':'error';state.error=controller.signal.aborted?null:e.message;throw e;}
          finally{state.busy=false;activeAbort=null;}
        }
        const p=current;
        const saveFolder=await imageDownloadFolder({manual:true});
        const filename=String(p.style).replace(/[^a-zA-Z0-9_-]/g,'')+'_상세전체_'+Date.now()+'.png';
        const savedPath=path.join(saveFolder,filename);
        const dimensions=await saveLongDetailImage(p,state.folder,savedPath);
        return json(res,200,{ok:true,path:savedPath,...dimensions});
      }
      if(url.pathname==='/api/branding'){
        // Validate image data before persisting; SVG and external URLs are excluded.
        if(b.logo!==undefined&&b.logo!==null){if(typeof b.logo!=='string'||!/^data:image\/(png|jpeg|webp);base64,/.test(b.logo)||b.logo.length>1400000)throw Error('로고는 1MB 이하 PNG/JPG/WebP를 선택해 주세요.');const bytes=Buffer.from(b.logo.split(',')[1],'base64');const meta=await sharp(bytes,{limitInputPixels:16000000}).metadata();if(!['png','jpeg','webp'].includes(meta.format))throw Error('지원하지 않는 이미지입니다.');b.logo='data:image/png;base64,'+(await sharp(bytes).resize({width:600,height:300,fit:'inside',withoutEnlargement:true}).png().toBuffer()).toString('base64');}
        return json(res,200,await protectedBranding.update(b));
      }
      if(url.pathname==='/api/save-main-image'){
        if(state.busy)return json(res,409,{error:'작업이 끝난 뒤 대표이미지를 저장해 주세요.'});
        if(!state.product||!state.folder)return json(res,400,{error:'먼저 상품 정보를 수집해 주세요.'});
        const saveFolder=await imageDownloadFolder({manual:true});
        const key=b.image||'main';
        if(b.channel==='smartstore'){
          const files=await prepareListingImages(state.product,state.folder,{dataRoot});
          const file=key==='main'?files.main:/^extra-\d+$/.test(key)?files.extras[Number(key.slice(6))]:null;
          if(!file)throw Error('저장할 스마트스토어 사진을 확인해 주세요.');
          const savedPath=path.join(saveFolder,state.product.style+'_스마트스토어_'+key+'_'+Date.now()+path.extname(file).toLowerCase());await writeFile(savedPath,await readFile(file));return json(res,200,{ok:true,path:savedPath});
        }
        if(!['main','extra1','extra2'].includes(key)||!state.product.images[key])return json(res,400,{error:'저장할 이미지를 확인해 주세요.'});
        const filename=String(state.product.style).replace(/[^a-zA-Z0-9_-]/g,'')+'_'+key+'_1500x1500_'+Date.now()+'.jpg';
        const savedPath=path.join(saveFolder,filename);
        await writeFile(savedPath,await readFile(await prepareMainImage(state.folder,key)));
        return json(res,200,{ok:true,path:savedPath});
      }
      if(url.pathname==='/api/shutdown'){
        if(state.busy)return json(res,409,{error:'작업 중에는 종료할 수 없습니다. 중단 후 작업이 멈추면 다시 눌러 주세요.'});
        if(state.folder&&state.product)await writeFile(path.join(state.folder,'shutdown-draft.json'),JSON.stringify({product:state.product,form:b.form||null,savedAt:new Date().toISOString()},null,2));
        myboxDeploy.stop();
        uploadWarmup?.controller.abort();colorDraftAbort?.abort();noticeReviewAbort?.abort();stopOpenMausReview();newProductResearch.stop();newProductPrequeue.stop();benefitResearch.stop();
        res.once('finish',()=>{server.close(()=>process.exit(0));setTimeout(()=>process.exit(0),1500).unref();});
        return json(res,200,{ok:true});
      }
      if(url.pathname==='/api/open'){
        if(state.busy)throw Error('작업 중에는 브라우저를 다시 열 수 없습니다.');
        const previousPhase=state.phase;
        state.busy=true;state.phase='lotte-open';
        try{
          const {status}=await bot.openRegistration();
          if(status==='expired')return json(res,409,{error:LOTTE_SESSION_EXPIRED});
          const registrationReady=status==='registration-ready';
          const message=registrationReady?'롯데ON 상품등록 화면을 열었습니다.':
            ['unconfigured','unavailable'].includes(status)?'롯데 자동 로그인 설정을 확인하거나 전용 크롬에서 로그인해 주세요.':
            '전용 크롬에서 로그인이나 추가 인증을 완료한 뒤 상품등록 화면 열기를 다시 눌러 주세요.';
          state.error=null;
          return json(res,200,{ok:true,registrationReady,message});
        }finally{state.busy=false;state.phase=previousPhase;await bot.releaseConnection?.().catch(()=>{});}
      }
      if(url.pathname==='/api/collect'){
        if(state.busy)return json(res,409,{error:'진행 중인 작업이 있습니다.'});
        if(b.allowMissingDetail===true&&state.detailFallbackRequest?.input!==b.style)return json(res,400,{error:'먼저 일반 수집으로 해당 상품의 상세 원본 누락을 확인해 주세요.'});
        const input=parseProductInput(b.style);const style=input.style||"url";bot.stopped=false;state.collectionInput=b.style;state.detailFallbackRequest=null;state.photoImport=null;
        if(b.edits)await productEdits.save(b.edits,state.product?.style);
        job('collect',async()=>{
          const folder=path.join(dataRoot,style+'-'+new Date().toISOString().replace(/[:.]/g,'-'));
          const options=b.channel==='smartstore'?smartstoreCollectionOptions:{};
          const canUseArchive=b.forceRefresh!==true&&b.allowMissingDetail!==true&&/^\d{6}$/.test(style);
          let archived=null;
          if(canUseArchive){
            archived=await newProductPrequeue.loadFromArchive(style,folder).catch(()=>null);
          }
          let product;
          let latestLotteSeo=null;
          if(archived?.payload?.product){
            product=archived.payload.product;
            assertAdultProduct(product);
            const savedLabel=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(archived.archive.preparedAt));
            const storageLabel=archived.archive.storage==='google-drive'?'Google Drive 신상품 보관함':'신상품 보관함';
            log('공식몰 품번 검색');
            log(`${storageLabel}에서 즉시 불러옴 · ${product.style} (${savedLabel} 저장${archived.archive.stale?' · 48시간 경과, 가격·품절 변동 확인 권장':''})`);
            if(b.channel!=='smartstore'){
              const savedSeo=archived.payload.lotteSeo;
              if(savedSeo?.title){
                product.name=savedSeo.title;
                product.keywords=savedSeo.keywords||product.keywords;
                state.lotteSeoInsights={
                  style:product.style,
                  titleInsights:savedSeo.titleInsights,
                  searchAdTop:savedSeo.searchAdTop,
                  notes:savedSeo.notes,
                  usedSearchAdApi:savedSeo.usedSearchAdApi,
                  usedShoppingApi:savedSeo.usedShoppingApi,
                  storeMatchedCount:savedSeo.storeMatchedCount||0,
                  updatedAt:Date.now(),
                };
                log(`롯데ON SEO 보관본 적용 · 상품명 ${savedSeo.title.length}자 · 키워드 ${(product.keywords||'').length}/40자 (${savedSeo.audit?.score??'-'}점)`);
              }else{
                const storeConversionMap=await storeConversionStore.getEntriesMap();
                const seo=await optimizeLotteSeo(product,{currentTitle:product.name,naverCredentials,searchAdCredentials,searchAdClient,shoppingClient,storeConversionMap});
                latestLotteSeo=seo;
                product.name=seo.title;
                product.keywords=seo.keywords;
                state.lotteSeoInsights={style:product.style,titleInsights:seo.titleInsights,searchAdTop:seo.searchAdTop,notes:seo.notes,usedSearchAdApi:seo.usedSearchAdApi,usedShoppingApi:seo.usedShoppingApi,storeMatchedCount:seo.storeMatchedCount||0,updatedAt:Date.now()};
              }
            }else{
              state.lotteSeoInsights=null;
              product.keywords=buildKeywords(product);
            }
          }else{
            product=await collect(b.style,folder,log,()=>bot.stopped,activeAbort.signal,{...options,allowMissingDetail:b.allowMissingDetail===true});
            if(b.channel!=='smartstore'){
              const storeConversionMap=await storeConversionStore.getEntriesMap();
              const seo=await optimizeLotteSeo(product,{currentTitle:product.name,naverCredentials,searchAdCredentials,searchAdClient,shoppingClient,storeConversionMap});
              latestLotteSeo=seo;
              product.name=seo.title;
              product.keywords=seo.keywords;
              state.lotteSeoInsights={
                style:product.style,
                titleInsights:seo.titleInsights,
                searchAdTop:seo.searchAdTop,
                notes:seo.notes,
                usedSearchAdApi:seo.usedSearchAdApi,
                usedShoppingApi:seo.usedShoppingApi,
                storeMatchedCount:seo.storeMatchedCount||0,
                updatedAt:Date.now(),
              };
              const adTag=seo.usedSearchAdApi?' · 검색광고 월간검색량 연동':'';
              const storeTag=seo.storeMatchedCount?` · 매장판매학습 ${seo.storeMatchedCount}건`:'';
              const roles=seo.portfolio?.pickedRoles;
              const roleTag=roles&&(roles.rising||roles.niche)?` [메인${roles.main}·상승${roles.rising}·선점${roles.niche}]`:'';
              const shopTag=seo.usedShoppingApi
                ?` · 쇼핑인사이트 검증(통과 ${seo.shoppingVerifiedCount}·차단 ${seo.shoppingExcludedCount}·누적 ${seo.shoppingCachedTotal})${roleTag}`
                :(seo.shoppingVerifiedCount>0?` · 누적 쇼핑인사이트 검증(${seo.shoppingVerifiedCount})${roleTag}`:roleTag);
              log(`롯데ON SEO 자동 적용 · 상품명 ${seo.title.length}자 · 키워드 ${seo.keywords.length}/40자 (${seo.audit.score}점${adTag}${storeTag}${shopTag})`);
            }else{
              state.lotteSeoInsights=null;
              product.keywords=buildKeywords(product);
            }
            if(b.forceRefresh===true&&/^\d{6}$/.test(product.style||'')){
              void newProductPrequeue.refreshArchiveFromCollect({style:product.style,sourceFolder:folder,product,lotteSeo:latestLotteSeo}).catch(()=>{});
            }
          }
          product=await productEdits.apply(product);
          state.product=product;state.folder=folder;state.photoPreparation=null;state.revision++;
          startNoticeMaterialReview(product,folder);
          if(b.channel==='smartstore'){
            product.photoSelectionPending=true;delete product.smartstoreDetail;
            state.photoPreparation={style:product.style,status:'selecting',message:'색상을 자동 추정한 뒤 직접 수정할 수 있습니다. 템플릿·추가이미지는 선택 반영 후에 만듭니다.'};
            await writeFile(path.join(folder,'product.json'),JSON.stringify(product,null,2));
            log(state.photoPreparation.message);startPhotoColorDraft(product,folder);
          }
          log('수집 완료. 고시 이미지와 입력값을 검토해 주세요.'+(Object.keys(product.userEditedFields||{}).length?' · 직접 수정한 항목 유지':''));
        });return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/lotte-category-suggest'||url.pathname==='/api/lotte-category-selection'){
        if(!state.product||b.style!==state.product.style)throw Error('현재 수집한 상품의 분류만 확인할 수 있습니다.');
        if(b.sourceUrl!==undefined&&b.sourceUrl!==state.product.sourceUrl)throw Error('공식 상품 주소가 변경됐습니다. 현재 상품에서 분류를 다시 열어 주세요.');
        const category={...state.product.category};for(const key of ['commonMajor','commonMiddle','commonSmall','channelMajor','channelMiddle','channelSmall','channelDetail'])if(typeof b.category?.[key]==='string')category[key]=b.category[key].slice(0,200);
        if(b.category&&Object.hasOwn(b.category,'channelCodes'))category.channelCodes=b.category.channelCodes&&typeof b.category.channelCodes==='object'?Object.fromEntries(['major','middle','small','detail'].map(key=>[key,String(b.category.channelCodes[key]||'').slice(0,40)])):undefined;
        if(b.category&&Object.hasOwn(b.category,'manualSelection'))category.manualSelection=b.category.manualSelection;
        const current={...state.product,category,...(typeof b.gender==='string'?{gender:b.gender.slice(0,20)}:{}),...(typeof b.name==='string'?{name:b.name.slice(0,300)}:{})};
        if(b.manualChoice){if(b.sourceUrl!==state.product.sourceUrl)throw Error('현재 상품의 공식 주소를 확인해 주세요.');current.category=createManualLotteCategory(current,b.manualChoice);}
        const result=b.manualChoice||b.validateOnly===true?{category:current.category,filled:[],missing:[],message:'현재 입력한 분류를 확인했습니다.'}:suggestMissingLotteCategory(current);
        const bridge=bridgeLotteCategory({...current,category:result.category});
        result.category=bridge.category;
        const validation=validateLotteCategory({...current,category:result.category});
        const saveSelection=url.pathname==='/api/lotte-category-selection';
        if(saveSelection){
          if(!b.manualChoice||!bridge.complete||!bridge.manual)throw Error('선택한 전체 분류를 다시 확인해 주세요.');
          state.product=await saveManualLotteCategory({getState:()=>({...state}),editStore:productEdits,product:current,category:result.category});state.revision++;
        }
        return json(res,200,{...result,validation,bridge,manualSupported:true,selectionSaved:saveSelection});
      }
      if(url.pathname==='/api/lotte-current-brushed-category'){
        if(state.busy||!state.product||b.style!==state.product.style)throw Error('현재 상품과 작업 상태를 확인해 주세요.');
        const current=state.product;
        job('register',async()=>{const result=await bot.applyCurrentBrushedCategory(current);state.product={...current,category:result.category};await productEdits.save({style:current.style,fields:{channelMiddle:result.category.channelMiddle,channelSmall:result.category.channelSmall}},current.style);state.revision++;});
        return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/run'){
        if(state.busy)return json(res,409,{error:'진행 중인 작업이 있습니다.'});
        if(!state.product||b.product?.style!==state.product.style)throw Error('먼저 해당 품번 정보를 수집해 주세요.');
        // Source images are server-owned: edited client data cannot redirect uploads or HTML.
        const p={...b.product,images:state.product.images,colorImages:state.product.colorImages,originalDetailUrl:state.product.originalDetailUrl,sourceCategory:state.product.sourceCategory,sourceUrl:state.product.sourceUrl,missingOriginalDetailUrl:state.product.missingOriginalDetailUrl,detailFallbackApproved:state.product.detailFallbackApproved};p.category=requireLotteCategoryBridge({...p,category:{...state.product.category,...p.category}});validateProduct(p,{preserveCategory:true});
        await writeFile(path.join(state.folder,'reviewed.json'),JSON.stringify(p,null,2));
        state.product=p;job('register',()=>bot.run(p,state.folder,b.finalize===true));return json(res,202,{ok:true});
      }
      if(url.pathname==='/api/continue'){state.paused=null;bot.resume();return json(res,200,{ok:true});}
      if(url.pathname==='/api/stop'){if(state.busy){const phase=state.phase;state.phase='stopping';state.paused=null;activeAbort?.abort();if(phase==='register'||phase==='lotte-open')await bot.stop();if(phase==='smartstore'||phase==='smartstore-auto'||phase==='smartstore-detail-only'||phase==='smartstore-extra-only')await smartBot.stop();}return json(res,200,{ok:true});}
    }
    if(req.method==='GET'&&url.pathname==='/detail-preview.html'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; img-src https://www.giordano.co.kr; style-src 'unsafe-inline'; frame-ancestors 'none'"});
      return res.end(await readFile(path.join(root,'public','detail-preview.html')));
    }
    if(req.method==='GET'&&url.pathname==='/giordano-official-logo.png'){res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});return res.end(await readFile(path.join(root,'public','giordano-official-logo.png')));}
    if(req.method==='GET'&&url.pathname==='/smartstore-title.mjs'){
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
      return res.end(await readFile(path.join(root,'smartstore-title.mjs')));
    }
    if(req.method==='GET'&&/^\/fonts\/(?:Poppins-(?:300|400|500|700)|Pretendard-(?:SemiBold|Bold|ExtraBold))\.woff2$/.test(url.pathname)){
      const font=await readFile(path.join(root,'public','fonts',path.basename(url.pathname)));
      res.writeHead(200,{'Content-Type':'font/woff2','Cache-Control':'public, max-age=86400'});
      return res.end(font);
    }
    if(req.method==='GET'&&['/','/keyword-finder','/keyword-finder.html','/keyword-finder.js','/keyword-finder.css','/app.js','/mybox-deploy.js','/prequeue-panel.js','/remote-browser.js','/assistant-chat.js','/lotte-seo.js','/smartstore-progress.js','/smartstore-template-headline.js','/website-daily.js','/detail-preview.js','/two-choice.js','/smartstore-photo-review.js','/smartstore-photo-review.css','/lotte-category-picker.js','/style.css','/mobile-remote.css','/mollie-editorial.css'].includes(url.pathname)){
      const name=url.pathname==='/'?'index.html':(url.pathname==='/keyword-finder'?'keyword-finder.html':url.pathname.slice(1));
      const types={'index.html':'text/html','keyword-finder.html':'text/html','keyword-finder.js':'text/javascript','keyword-finder.css':'text/css','app.js':'text/javascript','mybox-deploy.js':'text/javascript','prequeue-panel.js':'text/javascript','remote-browser.js':'text/javascript','assistant-chat.js':'text/javascript','lotte-seo.js':'text/javascript','smartstore-progress.js':'text/javascript','smartstore-template-headline.js':'text/javascript','website-daily.js':'text/javascript','detail-preview.js':'text/javascript','two-choice.js':'text/javascript','smartstore-photo-review.js':'text/javascript','smartstore-photo-review.css':'text/css','lotte-category-picker.js':'text/javascript','style.css':'text/css','mobile-remote.css':'text/css','mollie-editorial.css':'text/css'};
      res.writeHead(200,{'Content-Type':types[name]+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'"});return res.end(await readFile(path.join(root,'public',name)));
    }
    json(res,404,{error:'없는 경로'});
  }catch(e){if(res.headersSent){res.destroy();return;}json(res,400,{error:e.message});}
  finally{if(backgroundMutation){backgroundMutations--;if(backgroundSourceChange)backgroundWorkflow.invalidate();}}
});
function prepareStartupTools(){
 if(process.platform!=='win32'||process.env.REGISTER_NO_TOOL_DOWNLOADS==='1')return;
 const powershell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const env=Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^(?:REGISTER_|NAVER_|LOTTE_|SMARTSTORE_|OMB_|OPENMAUSBOT_|NPM_CONFIG_|NODE_AUTH_TOKEN$|NPM_TOKEN$|OPENAI_API_KEY$|NODE_OPTIONS$)/i.test(name)));
 const messages={
  'OpenMausBot:installed':'OpenMausBot 설치 완료',
  'RapidOCR:installed':'스마트스토어 소재용 RapidOCR 한글 모델 설치 완료',
  'RapidOCR:python':'RapidOCR에는 Python 3.11 이상이 필요합니다. 기존 소재 OCR을 사용합니다.',
  'FFmpeg:installed':'FFmpeg 설치 완료',
  'HyperFrames:installed':'HyperFrames 플러그인 설치 완료 · Antigravity에서 새 채팅을 열어 사용하세요.',
  'OpenMausBot:node':'OpenMausBot 설치에는 Node.js 24 이상이 필요합니다.',
  'HyperFrames:codex':'HyperFrames 환경 확인이 필요합니다.',
  'HyperFrames:login':'로그인 후 등록기를 다시 열면 HyperFrames 설치를 재시도합니다.',
 };
 const report=message=>state.busy?console.log(message):log(message);
 execFile(powershell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(root,'tools-setup.ps1'),
  '-NodeExe',process.execPath,'-OpenMausCli',openMausCli(dataRoot),'-OpenMausInstallRoot',openMausInstallRoot,'-RapidOcrInstallRoot',rapidOcrInstallRoot],
 {cwd:root,env,windowsHide:true,timeout:8*60*1000},(error,stdout)=>{
  for(const line of stdout.split(/\r?\n/)){
   if(line.startsWith('Path:')){
    const entry=line.slice(5);
    const inherited=process.env.Path||'';
    if(path.isAbsolute(entry)&&!entry.includes(';')&&!inherited.split(';').some(dir=>dir.toLowerCase()===entry.toLowerCase())){
     process.env.Path=[inherited,entry].filter(Boolean).join(';');
    }
    continue;
   }
   if(Object.hasOwn(messages,line))report(messages[line]);
   else if(/^(OpenMausBot|RapidOCR|FFmpeg|HyperFrames):failed$/.test(line))report(line.split(':')[0]+' 설치를 마치지 못했습니다. 다음 실행 때 다시 확인합니다.');
  }
  if(error)report('도구 설치 확인을 마치지 못했습니다. 다음 실행 때 다시 확인합니다.');
 });
}
const listenPort=desktopSession?.port??Number(process.env.REGISTER_PORT||58080);
const listenHost=desktopSession?'127.0.0.1':(process.env.REGISTER_HOST||'0.0.0.0');
server.on('error',err=>{
  if(err.code==='EADDRINUSE'&&!desktopSession&&listenPort!==0){
    console.warn(`포트 ${listenPort}가 이미 사용 중입니다. 임시 포트로 다시 시도합니다...`);
    server.listen(0,listenHost);
    return;
  }
  console.error('서버 시작 실패:',err);
  process.exit(1);
});
server.listen(listenPort,listenHost,async()=>{
  if(state.product?.photoSelectionPending&&state.folder)startPhotoColorDraft(state.product,state.folder);
  const actualPort=server.address().port;
  const netInfo=detectNetworkEndpoints(actualPort);
  const url=desktopSession?`http://127.0.0.1:${actualPort}/?key=${token}`:`http://127.0.0.1:${actualPort}/`;
  await writeFile(path.join(dataRoot,'active-register-session.json'),JSON.stringify({port:actualPort,token,pid:process.pid,mobileUrl:netInfo.primaryMobileUrl,endpoints:netInfo.endpoints,startedAt:new Date().toISOString()})).catch(()=>{});
  const mobileLines=netInfo.endpoints.map(ep=>`  - ${ep.label}: ${ep.url}`).join('\n');
  console.log('\n지오다노 등록 도우미 (PC): '+url+(mobileLines?'\n모바일 접속 주소:\n'+mobileLines:'')+'\n이 창을 닫으면 프로그램이 종료됩니다.');
  if(!desktopSession&&!process.env.NO_AUTO_OPEN){const child=spawn('cmd.exe',['/c','start','',url],{windowsHide:true,stdio:'ignore'});child.on('error',()=>{});}
  prepareStartupTools();
});
