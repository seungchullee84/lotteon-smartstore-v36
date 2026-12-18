import {openTagVerification} from './smartstore-learned.mjs';
import {mergeLearnedNaverTags} from './smartstore-tag-harvester.mjs';
import {clearTagResearchCache} from './apparel-tag-research.mjs';

const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export async function fillResearchTags(page,research,log=()=>{},check=()=>{},{verifySearch=true}={}){
 if(research.manual&&research.configured&&!research.candidates.length){
  check();const field=page.getByRole('textbox',{name:'태그를 입력해주세요.',exact:true});if(!await field.isVisible())await page.getByRole('button',{name:/^검색설정 도움말/}).click();
  const selected=page.locator('span.choice-label').filter({has:page.locator('strong')});while(await selected.count()){check();await selected.last().getByRole('button').click();}
  log('직접 선택한 태그 없음 · 기존 태그 삭제 · 0/10개 보강 필요 · 상품 저장 안 함');return {tagsTouched:true,tagMode:'manual',tagCount:0,tagTarget:10,tagMissing:10,selectedTags:[],searchTagsVerified:false,tagStatus:'needs-review'};
 }
 if(!research.configured||!research.candidates.length){log(research.configured?'상품 근거에 맞는 조사 태그 없음 · 기존 태그 유지':'태그 조사 자료 연결 필요 · 기존 태그 유지');return {tagsTouched:false,tagMode:'research',tagCount:0,searchTagsVerified:false,tagStatus:'no-candidates'};}
 const started=Date.now(),pool=research.candidates.slice(0,60),wanted=new Map(pool.map(t=>[t.id,t.name]));
 if(pool.some(t=>!/^\d+$/.test(t.id)||!t.name)||wanted.size!==pool.length)throw Error('조사 태그 ID·명칭을 확인해 주세요.');
 check();const field=page.getByRole('textbox',{name:'태그를 입력해주세요.',exact:true});
 if(!await field.isVisible())await page.getByRole('button',{name:/^검색설정 도움말/}).click();
 const selected=page.locator('span.choice-label').filter({has:page.locator('strong')});
 const read=()=>selected.evaluateAll(es=>es.map(e=>({name:e.querySelector('strong')?.textContent.replace(/^#\s*/,'').trim(),id:e.querySelector('.sub-text')?.textContent.replace(/\D/g,'')})));
 const existing=await read(),retained=new Set();let searches=0;
 for(let i=existing.length-1;i>=0;i--){check();const t=existing[i];if(wanted.get(t.id)===t.name&&!retained.has(t.id)&&retained.size<10)retained.add(t.id);else await selected.nth(i).getByRole('button').click();}
 const used=new Set(retained),rejected=new Set();let verified=[],exhausted=false;
 let selectedCount=retained.size;
 const control=field.locator('../..');
 for(let round=0;round<=pool.length;round++){
  for(const tag of pool){
   check();if(selectedCount>=10)break;if(used.has(tag.id))continue;used.add(tag.id);
   await field.fill('');await field.pressSequentially(tag.name,{delay:0});await field.press('End');searches++;
   const option=control.locator('.selectize-dropdown-content [data-selectable][data-value="'+tag.id+'"]').filter({hasText:new RegExp('^'+escape(tag.name)+'$')});
   try{await option.waitFor({state:'visible',timeout:1100});}catch{check();rejected.add(tag.id);log('현재 사전 ID·명칭 확인 안 됨: '+tag.name);continue;}
   // 실제 네이버 스마트스토어 판매자센터 도메인일 때만 자동완성 공식 태그 후보를 백그라운드로 자동 누적 학습 (테스트 페이지 오염 차단)
   try{
    const pageUrl=typeof page.url==='function'?String(page.url()||''):'';
    if(/^https:\/\/sell\.smartstore\.naver\.com\//i.test(pageUrl)){
     const dropdownItems=await control.locator('.selectize-dropdown-content [data-selectable][data-value]').evaluateAll(els=>els.map(el=>({id:el.getAttribute('data-value')||'',name:(el.textContent||'').trim()})));
     if(dropdownItems.length){
      mergeLearnedNaverTags(dropdownItems.map(it=>({...it,seed:tag.name}))).then(r=>{if(r?.added>0)clearTagResearchCache();}).catch(()=>{});
     }
    }
   }catch{}
   check();await option.click();
   await page.waitForFunction(name=>[...document.querySelectorAll('span.choice-label strong')].some(e=>e.textContent.replace(/^#\s*/,'').trim()===name)||[...document.querySelectorAll('.modal-content')].some(e=>e.getBoundingClientRect().height&&e.textContent.includes('태그로 등록할 수 없는 단어')),tag.name,{timeout:5000});
   const modal=page.locator('.modal-content').filter({hasText:'태그로 등록할 수 없는 단어'});
   if(await modal.isVisible()){await modal.getByRole('button',{name:'확인',exact:true}).click();rejected.add(tag.id);log('현재 사용 불가 태그 생략: '+tag.name);}
   else{selectedCount++;}
  }
  const tags=await read();selectedCount=tags.length;exhausted=pool.every(t=>used.has(t.id));
  if(!verifySearch){await field.fill('');await field.press('Escape');await field.press('Tab');return {selectedTags:tags,tagCount:tags.length};}
  if(!tags.length){log('확인 가능한 사전 태그 없음 · 상품 저장 안 함');return {tagsTouched:existing.length>0,tagMode:'research',tagCount:0,searchTagsVerified:false,tagStatus:'unavailable',rejectedIds:[...rejected],searches};}
  if(tags.length>10||new Set(tags.map(t=>t.id)).size!==tags.length||tags.some(t=>wanted.get(t.id)!==t.name))throw Error('입력 태그가 조사 ID·명칭과 다릅니다.');
  check();await openTagVerification(page,field);
  const dialog=page.locator('.modal-content').filter({hasText:'검색 적용 태그 확인'});
  await dialog.getByRole('heading',{name:'검색 적용 태그 확인'}).waitFor({state:'visible'});
  const groups=await dialog.locator('dl').evaluateAll(es=>es.flatMap(e=>Array.from(e.children).filter(c=>c.tagName==='DT').map(dt=>({status:dt.textContent,tags:dt.nextElementSibling?.textContent||''}))));
  const registered=new Set(groups.filter(g=>/등록되어 있습니다|등록됨/.test(g.status)&&!/등록되어 있지|미등록/.test(g.status)).flatMap(g=>g.tags.split('#').map(s=>s.trim()).filter(Boolean)));
  verified=tags.filter(t=>registered.has(t.name));
  check();await dialog.getByRole('button',{name:'확인',exact:true}).click();
  for(let i=tags.length-1;i>=0;i--)if(!registered.has(tags[i].name)){check();rejected.add(tags[i].id);await selected.nth(i).getByRole('button').click();selectedCount=Math.max(0,selectedCount-1);log('검색 미적용 태그 생략: '+tags[i].name);}
  if(verified.length===tags.length||exhausted)break;
 }
 await field.fill('');await field.press('Escape');await field.press('Tab');
 const actual=await read();if(actual.some(t=>!verified.some(v=>v.id===t.id&&v.name===t.name)))throw Error('태그 검색 적용 검증을 마치지 못했습니다.');
 const count=actual.length;
 log('조사 태그 '+count+'/10개 검색 적용 확인'+(count<10?' · '+(10-count)+'개 보강 필요':'')+' · 기존 '+retained.size+'개 재사용 · 검색 '+searches+'회 · '+((Date.now()-started)/1000).toFixed(1)+'초 · 상품 저장 안 함');
 return {tagsTouched:true,tagMode:'research',tagCount:count,tagTarget:10,tagMissing:Math.max(0,10-count),selectedTags:actual,searchTagsVerified:count>0,tagStatus:count===10?'complete':'needs-review',rejectedIds:[...rejected],searches,retained:retained.size};
}
