import {setAttributeCheckboxes} from './smartstore-attribute-checkboxes.mjs';
import {sanitizeNaverWashingText} from './notice.mjs';
import {stripOfficialChartBlocks} from './lotte-seo.mjs';
// Verified copy-form workflow. No save, publish, category, delivery or age actions.
export const copyStartUrl='https://sell.smartstore.naver.com/#/products/copy/13755624427';
export function sellerProductCode(p){
 if(!/^\d{6}$/.test(p.style||''))throw Error('판매자 상품코드 품번을 확인해 주세요.');
 const title=String(p.name||'').replace(/지오다노|여성|남성|남녀공용|NEW|\d{6}/gi,'').trim();
 const kind=title.match(/가디건|카디건|티셔츠|스웨터|원피스|스커트|슬랙스|청바지|맨투맨|조끼|베스트|자켓|재킷|점퍼|패딩|팬츠|바지|니트|셔츠|코트/)?.[0];
 const feature=title.match(/꽈배기|아가일|노르딕|브이넥|라운드|후드|기모|집업|와이드|슬림|경량|숏/)?.[0]||'';
 const short=p.style==='356944'?'꽈배기가디건':kind?(feature+kind):title.replace(/\s/g,'');
 const name=Array.from(short).slice(0,6).join('');
 if(!name)throw Error('판매자 상품코드용 간단한 상품명을 확인해 주세요.');
 return p.style+' '+name;
}
const verified={
 // 026982: reviewed official 01026982 detail and current folder front/side photos show wrist-length ribbed sleeves and a hood.

 // 376921: official 05376921.jpg and Desktop/상품등록기사진폴더/376921 photos confirm full-length sleeves and a stand collar.
 '376921':{sleeve:'긴팔',neckline:'스텐드/차이나칼라'},
 // 076931: official 01076931.jpg confirms stand neck, long sleeves, faux suede and micro-ball padding.
 '076931':{neckline:'스텐드/차이나칼라',sleeve:'긴팔',attributes:{'총기장':'기본/하프','종류':['패딩/다운점퍼'],'핏':'루즈핏/오버핏','충전재':'솜/폴리에스테르','사용대상':'남성용','특징':['경량','방풍']},tags:["남성패딩","남자패딩","겨울패딩","남성겨울패딩","남자겨울패딩","솜패딩","스웨이드점퍼","패딩점퍼","남성패딩점퍼","남자패딩점퍼","겨울점퍼","남성점퍼","남자점퍼","남성겨울점퍼","남자겨울점퍼","캐주얼점퍼","남성아우터","남자아우터","겨울아우터","패딩","패딩코디"]},
 '356937':{neckline:'라운드넥',sleeve:'긴팔',tags:['여자니트','겨울니트','긴팔니트','긴팔가디건','라운드넥가디건','단추가디건','단추니트','데일리가디건','데일리니트','울가디건','울니트','겨울가디건','가을가디건','니트코디']},
 '356944':{neckline:'스텐드/차이나칼라',sleeve:'긴팔',material:'아크릴 54%, 폴리에스터 26%, 나일론 20%',washing:'손세탁, 표백제 금지, 천 대고 다림질(80~120℃), 뉘어서 그늘건조, 건조기 사용금지',tags:['여자니트','겨울니트','니트집업','꽈배기가디건','집업가디건','긴팔니트','긴팔가디건','니트집업가디건','꽈배기니트가디건','꽈배기니트']},
 '356938':{neckline:'칼라넥',sleeve:'긴팔',tags:['여자니트','겨울니트','긴팔니트','긴팔가디건','카라니트','카라넥니트','단추가디건','단추니트','데일리가디건','데일리니트']}
};
export function tagCandidates(p){
 const title=String(p.name||''),female=p.gender==='여성'||(!/남성|남자/.test(title)&&/여성|여자/.test(title)),male=p.gender==='남성'||(!female&&/남성|남자/.test(title));
 const cardigan=/가디건|카디건/.test(title),knit=cardigan||/니트|스웨터/.test(title),short=/반팔|민소매|슬리브리스/.test(title);
 // Season is based on product evidence, never on today's month or manufacture month.
 const winter=!short&&/겨울|기모|울|모\s*\d|패딩|다운|보온/.test(title+' '+(p.material||''));
 const summer=/여름|썸머|냉감|쿨링|린넨|리넨/.test(title);
 const gender=female?(knit?['여자니트','여성니트','여자니트가디건','여성가디건']:[]):male?(knit?['남자니트','남성니트','남성가디건']:[]):[];
 const season=winter?(knit?['겨울니트','겨울가디건']:[]):summer?(cardigan?['여름가디건']:[]):[];
 const known=verified[p.style]?.tags||[];
 const features=[...(/카라|칼라|폴로넥/.test(title)?['카라니트','카라넥니트']:[]),...(/단추|버튼/.test(title)?['단추가디건','단추니트']:[]),...(/집업|풀집/.test(title)?['니트집업','집업가디건','니트집업가디건']:[]),...(/꽈배기|케이블/.test(title)?['꽈배기가디건','꽈배기니트','꽈배기니트가디건']:[])];
 const basic=[...(/긴팔/.test(title)&&knit?['긴팔니트',...(cardigan?['긴팔가디건']:[])]:[]),...(cardigan?['데일리가디건']:[]),...(knit?['데일리니트','니트코디']:[])];
 // Verified style seasons are retained; new products need explicit evidence.
 return [...new Set([...(p.smartstoreTags||[]),...gender.slice(0,1),...season,...known,...features,...basic,...gender.slice(1)])];
}
export function planTagChanges(existing,candidates){
 const wanted=new Set(candidates.slice(0,10)),seen=new Set(),ids=new Set();
 return existing.map(t=>{const keep=wanted.has(t.name)&&/^\d+$/.test(t.id||'')&&!seen.has(t.name)&&!ids.has(t.id);if(keep){seen.add(t.name);ids.add(t.id);}return {...t,keep};});
}
export function learnedFields(p){
 const reviewed=p.reviewedGarmentAttributes;
 const checked=reviewed&&reviewed.style===p.style&&reviewed.sourceUrl===p.sourceUrl?reviewed:{};
 const known={...(verified[p.style]||{}),...(checked.sleeve?{sleeve:checked.sleeve}:{}),...(checked.neckline?{neckline:checked.neckline}:{})},title=p.name||'';
 const titleAndRaw=[p.rawName,title].filter(Boolean).join(' ');
 const cleanDesc=stripOfficialChartBlocks(p.officialDescription||'');
 const factText=[p.rawName,title,cleanDesc].filter(Boolean).join(' ');
 const isBottomOrAccessory=/바지|팬츠|쇼츠|반바지|슬랙스|청바지|스커트|치마|레깅스|벨트|우산|머플러|목도리|모자|볼캡|비니|버킷햇|장갑|양말|가방|토트백|에코백|백팩/.test(titleAndRaw);
 const material=p.material||known.material||'';
 const isFauxLeather=/인조가죽|합성피혁|합성가죽/.test(material);
 const materials=[
  ['인조가죽(합성피혁)',/인조가죽|합성피혁|합성가죽/],
  ['천연가죽',/천연가죽|소가죽|양가죽|우피|돈피/],
  ['아크릴',/아크릴/],
  ['폴리에스테르',/폴리에[스]?터|폴리에스테르|플리에스터/],
  ['나일론',/나일론/],
  ['폴리우레탄',/폴리우레탄/],
  ['면',/면\s*\d/],
  ['울/모',/(?:울|모)\s*\d/],
  ['레이온/인견',/레이온|인견/],
  ['캐시미어',/캐시미어/],
  ['린넨/마',/린넨|리넨|(?:^|[^가-힣])마\s*\d/],
  ['모달',/모달/],
  ['텐셀/리오셀',/텐셀|리오셀/],
  ['데님',/데님|청바지/],
 ].filter(([name,re])=>{
  if(name==='천연가죽')return !isFauxLeather&&re.test(material);
  if(name==='데님')return re.test(material)||/데님|청바지/.test(titleAndRaw);
  return re.test(material);
 }).map(([name])=>name);
 // Major-material selectors can also expose processing choices such as brushed fleece (official evidence only).
 const officialFinishSource=[p.rawName,cleanDesc,material].filter(Boolean).join(' ');
 const materialFinishes=/기모|브러시드|브러쉬드/.test(officialFinishSource)&&!/비기모/.test(officialFinishSource)?['기모']:[];
 const sleeve=known.sleeve||(isBottomOrAccessory?null:(/민소매|슬리브리스|나시/.test(titleAndRaw)?'민소매':/7부|칠부/.test(titleAndRaw)?'7부':/긴팔/.test(factText)?'긴팔':/반팔/.test(factText)?'반팔':null));
 const neckline=known.neckline||(isBottomOrAccessory?null:(
  /스탠드|스텐드|차이나|하이넥|모크넥|목넥|반목/.test(factText)?'스텐드/차이나칼라':
  /오픈카라|오픈칼라/.test(factText)?'오픈카라':
  /보트넥/.test(factText)?'보트넥':
  /스퀘어넥/.test(factText)?'스퀘어넥':
  /카라|칼라|폴로넥/.test(factText)?'칼라넥':
  /라운드|크루넥/.test(factText)?'라운드넥':
  /브이넥|V넥/i.test(factText)?'V넥':
  /터틀넥|목폴라/.test(factText)?'터틀넥':
  /후드/.test(factText)?'후드넥':null
 ));
 // 공식 팩트로 100% 확인된 추가 속성만 자동 매핑 (미확인 속성은 추측 체크 금지, 기존 verified가 최우선)
 const autoAttributes={};
 if(/오버핏|루즈핏|릴렉스핏/.test(factText))autoAttributes['핏']='루즈핏/오버핏';
 else if(/와이드|배럴|벌룬/.test(factText))autoAttributes['핏']='와이드핏';
 else if(/슬림핏|스키니/.test(factText))autoAttributes['핏']='슬림핏';
 else if(/레귤러핏|스탠다드핏|일자핏/.test(factText))autoAttributes['핏']='레귤러핏';

 if(/크롭/.test(factText))autoAttributes['총기장']='크롭';
 else if(/롱\s*(?:패딩|코트|스커트|원피스)/.test(factText))autoAttributes['총기장']='롱';
 else if(/숏\s*(?:패딩|자켓|재킷|점퍼|코트)|쇼트/.test(factText))autoAttributes['총기장']='숏';

 if(/패딩|다운|푸퍼|조끼|베스트/.test(factText)){
  if(/구스다운|거위털/.test(`${factText} ${material}`))autoAttributes['충전재']='거위털';
  else if(/덕다운|오리털/.test(`${factText} ${material}`))autoAttributes['충전재']='오리털';
  else if(/충전재\s*[:：]?\s*폴리에스터|웰론|마이크로볼|솜/.test(`${factText} ${material}`))autoAttributes['충전재']='솜/폴리에스테르';
 }

 const traits=[];
 if(/경량|라이트웨이트/.test(factText))traits.push('경량');
 if(/방풍|윈드브레이커/.test(factText))traits.push('방풍');
 if(/발수|생활방수/.test(factText))traits.push('발수');
 if(/폴리우레탄\s*[1-9]|스판|신축성|스트레치/.test(`${factText} ${material}`))traits.push('신축성/스판');
 if(traits.length)autoAttributes['특징']=traits;

 // Tag candidates are deliberately excluded: the user handles tags manually.
 return {
  materials,
  materialFinishes,
  sleeve,
  neckline,
  attributes:{
   ...autoAttributes,
   ...known.attributes,
   ...(sleeve?{'소매기장':sleeve}:{}),
   ...(neckline?{'네크라인':neckline}:{}),
   ...(/남성|남자/.test(p.gender||title)?{'사용대상':'남성용'}:/여성|여자/.test(p.gender||title)?{'사용대상':'여성용'}:{}),
  },
  manufactureDate:p.manufactured+'-01',
  material:material||known.material,
  washing:(p.washing||known.washing)?sanitizeNaverWashingText(p.washing||known.washing):undefined,
 };
}
export function assertLearnedFields(fields,attributeRows){
 if(!fields.materials.length)throw Error('상품 소재를 확인해 주세요.');
 for(const [label,key] of [['소매기장','sleeve'],['네크라인','neckline']]){
  if(attributeRows.some(row=>row.includes(label))&&!fields[key])throw Error(label+'을 상품 사진과 대조해 주세요.');
 }
 return fields;
}
export function assertDictionaryTags(tags){
 if(tags.length!==10||new Set(tags.map(t=>t.name)).size!==10||new Set(tags.map(t=>t.id)).size!==10||tags.some(t=>!/^\d+$/.test(t.id)))throw Error('사전 태그 10개의 이름·숫자 ID·중복을 확인해 주세요.');
 return tags;
}
export function verifySearchTagGroups(tags,groups){
 assertDictionaryTags(tags);
 const registered=groups.filter(g=>/등록되어 있습니다|등록됨/.test(g.status)&&!/등록되어 있지|미등록/.test(g.status)).map(g=>g.tags).join(' ');
 for(const tag of tags)if(!registered.split('#').map(s=>s.trim()).includes(tag.name))throw Error('검색 적용 검증 실패: '+tag.name+' · 확인 창을 검토해 주세요.');
 return true;
}
export async function selectLearnedAttribute(page,row,label,value,check=()=>{}){
 const input=row.locator('.selectize-input');
 const selected=async()=>{
  const items=await input.locator('.item').allTextContents();
  return (items.length?items.join(' '):await input.innerText()).replace(/\s+/g,' ').trim();
 };
 check();await input.waitFor({state:'visible',timeout:1500});
 if(await selected()===value)return;
 const escaped=value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const local=row.locator('.selectize-dropdown-content [data-selectable]:visible').filter({hasText:new RegExp('^\\s*'+escaped+'\\s*$')});
 // On a retry the dropdown may already be open; clicking its input again closes it.
 if(await local.count()!==1&&!/\bdropdown-active\b/.test(await input.getAttribute('class')||'')){check();await input.click({timeout:1500});}
 const choices=page.locator('.selectize-dropdown-content:visible [data-selectable]').filter({hasText:new RegExp('^\\s*'+escaped+'\\s*$')});
 try{await choices.waitFor({state:'visible',timeout:3000});}
 catch{
  check();const available=await page.locator('.selectize-dropdown-content:visible [data-selectable]').allTextContents();
  throw Error(label+' 선택 목록에서 '+value+'을 확인하지 못했습니다. 표시 항목: '+available.map(s=>s.trim()).join(', '));
 }
 check();await choices.click({timeout:1500});
 if(await selected()!==value)throw Error(label+' 선택 확인 실패');
}
export async function fillLearnedAttributes(page,fields,check=()=>{},log=()=>{},{skipLabels=new Set()}={}){
 const table=page.getByRole('table',{name:'상품속성 선택 테이블'});
 const materialRow=table.getByRole('row').filter({hasText:'주요소재'});
 const skip=label=>log('상품속성 건너뜀: '+label+' · 최종 직접 확인');
 const attempt=async(label,fn)=>{check();try{return await fn();}catch(error){check();if(error.name==='AbortError')throw error;skip(label);}};
 if(!skipLabels.has('주요소재')){
  if(!fields.materials.length)skip('주요소재 / 확인 근거 없음');
  else await attempt('주요소재',()=>setAttributeCheckboxes(materialRow,fields.materials,{label:'소재',check,optionalValues:fields.materialFinishes||[],bestEffort:true,timeout:1200,onSkip:skip}));
 }
 for(const [label,value] of [['소매기장',fields.sleeve],['네크라인',fields.neckline]]){
  if(skipLabels.has(label))continue;
  const row=table.getByRole('row').filter({hasText:label});
  if(!await row.count())continue; // Outerwear categories omit these selectors.
  if(!value){skip(label+' / 확인 근거 없음');continue;}
  await attempt(label+' / '+value,()=>selectLearnedAttribute(page,row,label,value,check));
 }
}
export async function openTagVerification(page,field){
 // Clearing text alone can leave an asynchronously loaded dropdown over the button.
 await field.fill('');await field.press('End');await field.press('Escape');await field.press('Tab');
 const button=page.getByText('검색에 적용되는 태그 확인',{exact:true});
 await button.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
 await button.click();
}
export async function fillDictionaryTags(page,candidates,log=()=>{},check=()=>{}){
 candidates=[...new Set(candidates)];
 if(candidates.length<10)throw Error('이 상품의 관련 태그 후보가 부족합니다. 상품 특성을 먼저 검토해 주세요.');
 const started=Date.now();let searches=0,retained=0;
 const field=page.getByRole('textbox',{name:'태그를 입력해주세요.',exact:true});
 if(!await field.isVisible())await page.getByRole('button',{name:/^검색설정 도움말/}).click();
 const selected=page.locator('span.choice-label').filter({has:page.locator('strong')});
 // Keep matching dictionary tags regardless of order; search only missing names.
 const existing=await selected.evaluateAll(es=>es.map(e=>({name:e.querySelector('strong')?.textContent.replace(/^#\s*/, '').trim(),id:e.querySelector('.sub-text')?.textContent.replace(/\D/g,'')})));
 const changes=planTagChanges(existing,candidates);
 for(let i=changes.length-1;i>=0;i--)if(!changes[i].keep){check();await selected.nth(i).getByRole('button').click();}
 const result=changes.filter(t=>t.keep);retained=result.length;
 const control=field.locator('../..');
 for(const name of candidates){
   if(result.length===10)break;
   if(result.some(t=>t.name===name))continue;
   check();await field.fill('');await field.pressSequentially(name,{delay:0});await field.press('End');searches++;
   const option=control.locator('.selectize-dropdown-content [data-selectable][data-value]').filter({hasText:new RegExp('^'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')});
   try{await option.waitFor({state:'visible',timeout:1800});}catch{check();log('사전 후보 없음: '+name+' · 다음 관련 후보 확인');continue;}
   const id=await option.getAttribute('data-value');if(!/^\d+$/.test(id||'')||result.some(t=>t.id===id))continue;
   await option.click();
   await page.waitForFunction(name=>[...document.querySelectorAll('span.choice-label strong')].some(e=>e.textContent.replace(/^#\s*/,'').trim()===name)||[...document.querySelectorAll('.modal-content')].some(e=>e.getBoundingClientRect().height&&e.textContent.includes('태그로 등록할 수 없는 단어')),name,{timeout:5000});

   const rejected=page.locator('.modal-content').filter({hasText:'태그로 등록할 수 없는 단어'});
   if(await rejected.isVisible()){await rejected.getByRole('button',{name:'확인',exact:true}).click();log('사용 불가 태그 제외: '+name);continue;}
   const added=await selected.evaluateAll(es=>es.map(e=>e.querySelector('strong')?.textContent.replace(/^#\s*/,'').trim()));
   if(added.includes(name))result.push({name,id});
 }
 await field.fill('');assertDictionaryTags(result);
 const tags=assertDictionaryTags(await selected.evaluateAll(es=>es.map(e=>({name:e.querySelector('strong')?.textContent.replace(/^#\s*/, '').trim(),id:e.querySelector('.sub-text')?.textContent.replace(/\D/g,'')}))));
 await openTagVerification(page,field);
 const dialog=page.locator('.modal-content').filter({hasText:'검색 적용 태그 확인'});
 await dialog.getByRole('heading',{name:'검색 적용 태그 확인'}).waitFor({state:'visible'});
 const groups=await dialog.locator('dl').evaluateAll(es=>es.flatMap(e=>Array.from(e.children).filter(c=>c.tagName==='DT').map(dt=>({status:dt.textContent,tags:dt.nextElementSibling?.textContent||''}))));
 verifySearchTagGroups(tags,groups);
 await dialog.getByRole('button',{name:'확인',exact:true}).click();
 log('태그 10개 검색 적용 확인 · 기존 '+retained+'개 유지 · 검색 '+searches+'회 · '+((Date.now()-started)/1000).toFixed(1)+'초');return tags;
}
