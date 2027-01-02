import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {applySmartstoreImageLayout,commitSmartstoreEditor,applySmartstoreBannerLink,ensureSmartstoreEditorFontSize16,uploadSmartstoreNativeBlocks} from '../smartstore-detail-upload.mjs';
import {bindSmartstoreDraft} from '../smartstore-upload-recovery.mjs';
import {STORE_BANNER_URL} from '../smartstore-store-banner.mjs';
test('최종 반영 전에 업로드 완료와 옆트임 누락 보정을 나누고 해당 이미지 배치만 고친다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage();await page.setContent(`<textarea name=editorContent>true</textarea><button onclick="window.open('about:blank')">편집기</button>`);
  const [editor]=await Promise.all([page.waitForEvent('popup'),page.getByRole('button').click()]);
  let registered=false;await editor.exposeFunction('recordReady',()=>{registered=true;});
  await editor.setContent(`<style>img{display:block;width:500px;height:200px}.se-component{margin-top:100px}</style><button data-name=content-mode-without-pagefull data-value=extend onclick="document.querySelector('.se-section-image.se-is-selected').parentElement.classList.add('se-component-content-extend')">옆트임</button><div class="se-component se-image" id=first><div class="se-component-content se-component-content-extend"><div class=se-section-image><img src="https://example.com/a.png"></div></div></div><div class="se-component se-image" id=last><div class=se-component-content><div class=se-section-image><img src="https://example.com/b.png" onclick="this.parentElement.classList.add('se-is-selected')"></div></div></div><button onclick="if(document.querySelectorAll('.se-component-content-extend').length!==2)throw Error('누락');recordReady().then(()=>window.close())">등록</button>`);
  const logs=[];await commitSmartstoreEditor(page,editor,2,{log:x=>logs.push(x)});
  assert.equal(registered,false);assert.equal(editor.isClosed(),false);assert.equal(await editor.locator('.se-component-content-extend').count(),2);assert.ok(logs.some(x=>x.includes('누락 1장만 보정')));
 }finally{await browser.close();}
});
for(const confirm of ['적용','<svg width=16 height=16><path d="M2,8L6,12L14,2" /></svg>'])test('배너 파일 대조 후 링크 주소 오른쪽 '+(confirm==='적용'?'적용':'무명 체크')+' 버튼으로 연결한다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage();
  await page.setContent(`<style>img{display:block;width:300px;height:100px}</style><div class="se-component se-image"><a href="https://example.com/keep"><img src="https://example.com/main.png"></a></div><div class="se-component se-image"><a id=banner><img src="https://example.com/banner.png"></a></div><button data-name=image-link onclick="document.querySelector('#popup').hidden=false">링크</button><button id=unrelated onclick="this.dataset.clicked='yes'">적용</button><div id=popup hidden><input type=url placeholder=URL><button onclick="document.querySelector('#banner').href=document.querySelector('input').value;document.querySelector('#popup').hidden=true">${confirm}</button></div>`);
  const parts={files:['main.png','banner.png'],bannerLink:{index:1,file:'banner.png',url:STORE_BANNER_URL}};
  await applySmartstoreBannerLink(page,parts);
  assert.equal(await page.locator('#banner').getAttribute('href'),STORE_BANNER_URL);
  assert.equal(await page.locator('#unrelated').getAttribute('data-clicked'),null);
  assert.equal(await page.locator('a').first().getAttribute('href'),'https://example.com/keep');
  await assert.rejects(applySmartstoreBannerLink(page,{...parts,bannerLink:{...parts.bannerLink,file:'wrong.png'}}),/확인/);
 }finally{await browser.close();}
});

test('오른쪽 체크로 링크를 적용했지만 href가 노출되지 않아도 검증 대기 오류 없이 진행한다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage();
  await page.setContent(`<style>img{display:block;width:300px;height:100px}</style><div class="se-component se-image"><img src="https://example.com/banner.png"></div><button data-name=image-link onclick="document.querySelector('#popup').hidden=false">링크</button><div id=popup hidden><input type=url placeholder=URL><button onclick="document.querySelector('img').dataset.appliedLink=document.querySelector('input').value;document.querySelector('#popup').hidden=true"><svg width=16 height=16></svg></button></div>`);
  const parts={files:['banner.png'],bannerLink:{index:0,file:'banner.png',url:STORE_BANNER_URL}};
  await applySmartstoreBannerLink(page,parts);
  assert.equal(await page.locator('img').getAttribute('data-applied-link'),STORE_BANNER_URL);
  assert.equal(parts.bannerLinkSubmitted,true);
  assert.equal(await page.locator('a').count(),0);
 }finally{await browser.close();}
});

test('상품 상세와 링크 배너 및 하단 안내를 모두 옆트임으로 적용한다',async()=>{
 const b=await chromium.launch({headless:true});try{const page=await b.newPage();await page.setContent(`<style>img{display:block;width:200px;height:100px}.se-component{margin-top:30px}</style><button data-name="content-mode-without-pagefull" data-value="extend" onclick="const selected=document.querySelector('.selected');selected.className='se-component-content-extend'">옆트임</button><div class="se-component se-image" id="top"><div class="se-component-content-fit"><img src="https://example.com/a.png" onclick="this.parentElement.classList.add('selected')"></div></div><div class="se-component se-image" id="banner"><div class="se-component-content-fit"><img src="https://example.com/b.png" onclick="this.parentElement.classList.add('selected')"></div></div><div class="se-component se-image" id="footer"><div class="se-component-content-fit"><img src="https://example.com/c.png" onclick="document.querySelectorAll('.selected').forEach(n=>n.classList.remove('selected'));this.parentElement.classList.add('selected')"></div></div><button onclick="window.registered=true">등록</button>`);const result=await commitSmartstoreEditor(page,page,3,{bannerIndex:1,footerIndex:2});assert.equal(result.editorPrepared,true);assert.equal(result.editorApplied,false);assert.equal(result.detailUploaded,false);assert.equal(await page.evaluate(()=>window.registered),undefined);assert.equal(await page.locator('#banner .se-component-content-extend').count(),1);assert.equal(await page.locator('#footer .se-component-content-extend').count(),1);assert.equal(await page.locator('#top .se-component-content-extend').count(),1);}finally{await b.close();}
});

test('배치 전환으로 이미지 컴포넌트 ID가 바뀌어도 현재 이미지의 문서 너비를 확인한다',async()=>{
 const browser=await chromium.launch({headless:true});try{const page=await browser.newPage();await page.setContent('<style>img{width:200px;height:150px;display:block}</style><button data-name="content-mode-without-pagefull" data-value="fit">문서 너비</button><div class="se-component se-image" id="before"><div class="se-component-content"><img src="https://example.com/photo.png"></div></div>');
 await page.locator('button').evaluate(n=>n.onclick=()=>{document.querySelector('.se-component').id='after';document.querySelector('.se-component-content').classList.add('se-component-content-fit');});
 await applySmartstoreImageLayout(page,page.locator('img'),{layout:'fit'});assert.equal(await page.locator('#after .se-component-content-fit').count(),1);assert.equal(await page.locator('#before').count(),0);
 }finally{await browser.close();}
});

test('글자 크기가 16이 아니면 SmartEditor ONE 드롭다운에서 fs16(16)으로 고정하고 이미 16이면 다시 클릭하지 않는다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage();
  await page.setContent(`
   <button data-name="font-size" id="fsToggle" onclick="window.toggled=(window.toggled||0)+1;document.getElementById('fsMenu').hidden=false">15\n글자 크기 변경</button>
   <div id="fsMenu" hidden>
    <button data-name="font-size" data-value="fs15">15</button>
    <button data-name="font-size" data-value="fs16" onclick="window.picked16=(window.picked16||0)+1;document.getElementById('fsToggle').textContent='16\\n글자 크기 변경';document.getElementById('fsMenu').hidden=true">16</button>
   </div>
   <iframe id="input_buffer-test"></iframe>
  `);
  assert.equal(await ensureSmartstoreEditorFontSize16(page),true);
  assert.deepEqual(await page.evaluate(()=>[window.toggled,window.picked16]),[1,1]);
  assert.equal(await ensureSmartstoreEditorFontSize16(page),true);
  assert.deepEqual(await page.evaluate(()=>[window.toggled,window.picked16]),[1,1]);
 }finally{await browser.close();}
});

test('배너 순번이 밀리거나 보조 img가 함께 있거나 한글 NFC/NFD가 달라도 유일 일치 배너를 찾아 링크를 연결한다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage();
  const nfdEncoded=encodeURIComponent('giordano-075930-동탄롯데-스토어배너.jpg'.normalize('NFD'));
  await page.setContent(`<style>img{display:block;width:300px;height:100px}</style>
   <div class="se-component se-image"><img src="https://example.com/extra-inserted.jpg"></div>
   <div class="se-component se-image"><img src="https://example.com/main.jpg"></div>
   <div class="se-component se-image"><img src="data:image/svg+xml,<svg></svg>" width="16" height="16"><a id=banner><img src="https://example.com/${nfdEncoded}"></a></div>
   <button data-name=image-link onclick="document.querySelector('#popup').hidden=false">링크</button>
   <div id=popup hidden><input type=url placeholder=URL><button onclick="document.querySelector('#banner').href=document.querySelector('input').value;document.querySelector('#popup').hidden=true">적용</button></div>`);
  const bannerFile='giordano-075930-동탄롯데-스토어배너.jpg'.normalize('NFC');
  const parts={files:['main.jpg',bannerFile],bannerLink:{index:1,file:bannerFile,url:STORE_BANNER_URL}};
  await applySmartstoreBannerLink(page,parts);
  assert.equal(await page.locator('#banner').getAttribute('href'),STORE_BANNER_URL);
  assert.equal(parts.bannerLinkSubmitted,true);
 }finally{await browser.close();}
});

test('일치하는 배너가 없거나 중복이면 링크를 걸지 않고 진단 정보와 함께 실패한다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage();
  await page.setContent(`<style>img{display:block;width:300px;height:100px}</style>
   <div class="se-component se-image"><img src="https://example.com/first.jpg"></div>
   <div class="se-component se-image"><img src="https://example.com/dup-banner.jpg"></div>
   <div class="se-component se-image"><img src="https://example.com/dup-banner.jpg"></div>`);
  await assert.rejects(applySmartstoreBannerLink(page,{files:['first.jpg','missing.jpg'],bannerLink:{index:1,file:'missing.jpg',url:STORE_BANNER_URL}}),/기대=missing\.jpg.*일치=0건/);
  await assert.rejects(applySmartstoreBannerLink(page,{files:['dup-banner.jpg','first.jpg'],bannerLink:{index:0,file:'dup-banner.jpg',url:STORE_BANNER_URL}}),/기대=dup-banner\.jpg.*일치=2건/);
 }finally{await browser.close();}
});

test('상세 편집기 팝업이 /#/editor에서 /editor 신형 쉘과 iframe으로 전환돼도 화면 변경 오탐 없이 준비를 마친다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const context=await browser.newContext();
  const innerEditorHtml=`<!doctype html><meta charset="utf-8"><style>.se-text-paragraph{min-height:1em;width:300px;height:24px}</style>
   <div id=caret class="se-component se-text"><div class="se-text-paragraph" tabindex=0>초기</div></div>
   <iframe id="input_buffer-1" tabindex="-1"></iframe>
   <script>
    const iframe=document.getElementById('input_buffer-1');
    document.querySelector('.se-text-paragraph').onclick=()=>iframe.focus();
   </script>`;
  await context.route('https://sell.smartstore.naver.com/**',route=>{
   const url=route.request().url();
   if(url.includes('/ncp/')){
    const ref=route.request().headers()['referer']||'';
    if(ref.includes('/products/copy/')){
     return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><button data-nclicks-code="descrip.sebtn" onclick="window.open('https://sell.smartstore.naver.com/#/editor')">편집기</button>`});
    }
    return route.fulfill({contentType:'text/html; charset=utf-8',body:innerEditorHtml});
   }
   if(url.includes('/products/copy/')){
    return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><iframe src="https://sell.smartstore.naver.com/ncp/#/mg/products/copy" style="width:800px;height:600px"></iframe>`});
   }
   if(url.endsWith('/editor')){
    return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><iframe src="https://sell.smartstore.naver.com/ncp/#/mg-popup/editor" style="width:800px;height:600px"></iframe><script>setTimeout(()=>history.replaceState(null,'','https://sell.smartstore.naver.com/editor'),80);</script>`});
   }
   // 최초 /#/editor 진입 → 120ms 뒤 신형 쉘 /editor로 자동 전환 재현
   return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><div>loading</div><script>setTimeout(()=>location.replace('https://sell.smartstore.naver.com/editor'),120);</script>`});
  });
  const page=await context.newPage();
  await page.goto('https://sell.smartstore.naver.com/products/copy/12676135966');
  const resume={};
  const result=await uploadSmartstoreNativeBlocks(page,{
   mode:'native-blocks',
   files:[],
   includeVideo:false,
   blocks:[{type:'spacer',lines:1}],
  },{mode:'copy',resume});
  assert.equal(result.editorPrepared,true);
  assert.equal(result.editorApplied,false);
  assert.equal(resume.binding.url,'https://sell.smartstore.naver.com/editor');
  // 같은 URL replaceState는 오탐하지 않는다
  await resume.binding.page.__rawPage.evaluate(()=>history.replaceState({v:2},'','https://sell.smartstore.naver.com/editor'));
  resume.binding.check();
  await resume.binding.verify();
  // 실제 새로고침은 즉시 차단한다
  await resume.binding.page.__rawPage.reload();
  assert.throws(()=>resume.binding.check(),e=>e.code==='SMARTSTORE_RESUME_CHANGED');
  resume.binding.dispose();
 }finally{await browser.close();}
});

test('bindSmartstoreDraft는 같은 URL replaceState는 허용하고 다른 URL 이동이나 새로고침은 즉시 차단한다',async()=>{
 const browser=await chromium.launch({headless:true});try{
  const page=await browser.newPage();
  await page.route('https://sell.smartstore.naver.com/**',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:'<input name="product.name" value="테스트">'}));
  await page.goto('https://sell.smartstore.naver.com/products/copy/12676135966');
  const binding=await bindSmartstoreDraft(page,'input[name="product.name"]');
  await page.evaluate(()=>history.replaceState({step:1},'','https://sell.smartstore.naver.com/products/copy/12676135966'));
  binding.check();
  await binding.verify();
  await page.evaluate(()=>history.pushState({},'','https://sell.smartstore.naver.com/products/origin-list'));
  assert.throws(()=>binding.check(),e=>e.code==='SMARTSTORE_RESUME_CHANGED');
  binding.dispose();
 }finally{await browser.close();}
});
