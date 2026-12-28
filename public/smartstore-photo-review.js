(()=>{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/smartstore-photo-review.css';document.head.append(css);
 const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='사진 색상·구도 수정';button.id='manualPhotoReviewOpen';button.dataset.channelOnly='smartstore';
 const anchor=document.getElementById('photoPreparationStatus');if(!anchor)return;anchor.after(button);
 const dialog=document.createElement('dialog');dialog.id='manualPhotoReviewDialog';dialog.setAttribute('aria-labelledby','manualPhotoReviewTitle');
 dialog.innerHTML=`<div class="photo-selection-toolbar" data-has-selection="false">
  <div class="photo-review-heading"><h2 id="manualPhotoReviewTitle">사진 색상·구도 확인</h2><span id="manualPhotoReviewSummary"></span><div id="manualPhotoMainBar" class="photo-main-bar" role="status"></div></div>
  <div class="photo-review-actions"><button type="button" class="secondary" id="manualCustomColorToggle" aria-expanded="false" title="공홈 품절·매장 보유 색상을 직접 추가합니다">+ 색상 추가</button><button type="button" id="manualPhotoReviewApply">사진 반영</button><button type="button" class="secondary" id="manualPhotoReviewClose">닫기</button></div>
  <p id="manualPhotoSelectionStatus" role="status"></p>
  <div class="photo-brush-bar" id="manualPhotoBrushBar" aria-label="빠른 색상 붓 연속 찍기"></div>
  <div class="photo-custom-color-bar" id="manualCustomColorBar" aria-label="공홈 품절·매장 보유 색상 추가" hidden>
   <span class="photo-custom-color-label">➕ 품절·매장 색상</span>
   <input type="text" id="manualCustomColorInput" maxlength="30" placeholder="예: 04옐로우 (상세·판매 옵션 함께 반영)" autocomplete="off">
   <button type="button" class="secondary" id="manualCustomColorAddBtn">추가</button>
   <div id="manualCustomColorTags" class="photo-custom-color-tags"></div>
  </div>
  <div class="photo-bulk-tools"><strong id="manualPhotoSelectedCount">일괄 색상 · 0장</strong><span>아래 색상을 누르면 선택한 사진에 한 번에 적용됩니다.</span><button type="button" class="secondary" id="manualPhotoSelectionClear">체크 해제</button></div>
  <div id="manualPhotoReviewLegend" aria-label="선택한 사진에 적용할 상품 색상"></div>
 </div><div class="photo-review-body">
  <section id="photoPointPicker" aria-labelledby="photoPointHeading" hidden>
   <div class="photo-point-heading"><h3 id="photoPointHeading">소구점 확인</h3><small id="photoPointSummary"></small><button id="photoPointApply" type="button">소구점 반영</button></div>
   <div id="photoPointCandidates"></div><p id="photoPointMessage" role="status"></p>
  </section>
  <div class="photo-review-order">
   <p class="photo-order-guide">드래그 순서 변경 · 숫자키(1~9) 색상 붓 · Shift 일괄 선택</p>
   <button type="button" class="secondary" id="manualPhotoReviewSort" title="수정한 색상에 맞춰 사진을 다시 모아요">색상별 정렬</button>
  </div>
  <div id="manualPhotoReviewGrid"></div>
  <p id="manualPhotoReviewMessage" role="status"></p>
 </div><div id="manualPhotoQuickPopover" class="photo-quick-popover" hidden></div>`;
 document.body.append(dialog);let current=null,loading=false,stale=false,openSequence=0,selectionAnchor=null,manualLayout=false,observedStyle=null,activeBrush=null;const toolbar=dialog.querySelector('.photo-selection-toolbar'),grid=dialog.querySelector('#manualPhotoReviewGrid'),message=dialog.querySelector('#manualPhotoReviewMessage'),apply=dialog.querySelector('#manualPhotoReviewApply'),brushBar=dialog.querySelector('#manualPhotoBrushBar'),mainBar=dialog.querySelector('#manualPhotoMainBar'),quickPopover=dialog.querySelector('#manualPhotoQuickPopover');
 const sortButton=dialog.querySelector('#manualPhotoReviewSort'),pointPanel=dialog.querySelector('#photoPointPicker');
 const customColorBar=dialog.querySelector('#manualCustomColorBar'),customColorToggle=dialog.querySelector('#manualCustomColorToggle'),customColorInput=dialog.querySelector('#manualCustomColorInput'),customColorAddBtn=dialog.querySelector('#manualCustomColorAddBtn'),customColorTags=dialog.querySelector('#manualCustomColorTags');
 let customColorOpen=false;
 function syncCustomColorBar(){
  const hasTags=Array.isArray(current?.customColors)&&current.customColors.length>0;
  const show=customColorOpen||hasTags;
  if(customColorBar)customColorBar.hidden=!show;
  if(customColorToggle){
   customColorToggle.setAttribute('aria-expanded',String(show));
   customColorToggle.textContent=hasTags?`+ 색상 추가 (${current.customColors.length})`:'+ 색상 추가';
  }
 }
 customColorToggle?.addEventListener('click',()=>{
  customColorOpen=!customColorOpen;
  syncCustomColorBar();
  if(customColorOpen)customColorInput?.focus();
 });
 function renderLegend(){
  const legend=dialog.querySelector('#manualPhotoReviewLegend');
  legend.replaceChildren();
  if(!current?.colors?.length)return;
  for(const [index,c] of current.colors.entries()){
   const badge=document.createElement('button');
   badge.type='button';badge.className='photo-color-badge';badge.dataset.color=c;badge.textContent=c;
   badge.title='함께 선택한 사진에 '+c+' 적용';
   badge.onclick=()=>setSelectedColor(c);
   decorateColor(badge,index);
   const count=document.createElement('small');count.className='photo-color-count';badge.append(count);
   legend.append(badge);
  }
 }
 function renderCustomColorTags(){
  if(!customColorTags)return;
  customColorTags.replaceChildren();
  const list=Array.isArray(current?.customColors)?current.customColors:[];
  for(const c of list){
   const chip=document.createElement('span');chip.className='photo-custom-color-tag';
   const txt=document.createElement('span');txt.textContent=c;
   const del=document.createElement('button');del.type='button';del.className='photo-custom-color-del';del.textContent='×';del.title=c+' 추가 색상 삭제';del.setAttribute('aria-label',c+' 추가 색상 삭제');
   del.onclick=()=>{if(!loading&&!stale)void submitCustomColor('remove',c);};
   chip.append(txt,del);
   customColorTags.append(chip);
  }
  syncCustomColorBar();
 }
 function syncCardColorOptions(removedColor=''){
  if(!current?.colors)return;
  for(const card of photoCards()){
   const sel=card.querySelector('[data-field=color]');
   if(!sel)continue;
   const prev=sel.value===removedColor?'':sel.value;
   sel.replaceChildren();
   sel.add(new Option('색상 선택',''));
   for(const c of current.colors)sel.add(new Option(c,c));
   sel.value=current.colors.includes(prev)?prev:'';
   card.refreshPhotoView?.();
  }
 }
 async function submitCustomColor(action,rawColor){
  if(loading||stale||!current||!isSmartstore())return;
  const color=String(rawColor??'').trim().replace(/\s+/g,'');
  if(!color){message.textContent='추가할 색상명을 입력해 주세요. (예: 04옐로우)';customColorInput?.focus();return;}
  loading=true;if(customColorAddBtn)customColorAddBtn.disabled=true;
  let updatedData=null;
  try{
   const r=await fetch('/api/smartstore-custom-colors',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({channel:'smartstore',style:current.style,sourceUrl:current.sourceUrl,action,color}),
   });
   const data=await r.json();
   if(!r.ok)throw Error(data.error||'색상 변경에 실패했습니다.');
   updatedData=data;
  }catch(e){
   message.textContent=e.message||'색상 변경 중 오류가 발생했습니다.';
   selectionStatus.textContent=message.textContent;
  }finally{
   loading=false;
   if(customColorAddBtn)customColorAddBtn.disabled=false;
  }
  if(!updatedData||stale||!current)return;
  if(updatedData.review){
   current.colors=updatedData.review.colors;
   current.customColors=updatedData.review.customColors||[];
   current.colorChips=updatedData.review.colorChips||current.colorChips;
   current.revision=updatedData.review.revision;
  }
  if(action==='remove'&&activeBrush===updatedData.color)setActiveBrush(null);
  if(action==='add'&&customColorInput)customColorInput.value='';
  const top=dialog.scrollTop;
  syncCardColorOptions(action==='remove'?updatedData.color:'');
  renderLegend();
  renderBrushBar();
  renderCustomColorTags();
  arrangePhotoGroups();
  dialog.scrollTop=top;
  editingDisabled(stale||!current?.items?.length);
  rememberSelection();
  if(typeof window.syncCustomColorsToForm==='function'&&Array.isArray(updatedData.colors)){
   window.syncCustomColorsToForm(current.style,updatedData.colors);
  }
  document.dispatchEvent(new CustomEvent('smartstore-size-guide-updated'));
  message.textContent=action==='add'
   ?`✓ [${updatedData.color}] 색상을 추가했습니다. (상세페이지·판매 옵션에 번호순 반영 · 이제 사진을 지정해 주세요)`
   :`✓ 추가 색상 [${updatedData.color}] 을(를) 삭제했습니다.`;
  selectionStatus.textContent=message.textContent;
 }
 customColorAddBtn?.addEventListener('click',()=>{void submitCustomColor('add',customColorInput?.value);});
 customColorInput?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();void submitCustomColor('add',customColorInput.value);}});
 let draftTimer=null,draftQueue=Promise.resolve(),pendingDraft=null,draftVersion=0;
 let photoDrag=null;
 const dragGroup=card=>{const role=card?.querySelector('[data-field=role]')?.value,color=card?.querySelector('[data-field=color]')?.value;return color&&!['care-label','excluded'].includes(role)?color:null;};
 function assignOrderedRoles(){const counts=new Map();for(const card of grid.querySelectorAll(':scope > [data-photo-id]')){const color=dragGroup(card);if(!color)continue;const index=counts.get(color)||0;counts.set(color,index+1);if(card.dataset.roleMode==='manual')continue;const role=card.querySelector('[data-field=role]'),value=index===0?'front':index===1?'side':'detail';if(role.value!==value){role.value=value;card.refreshPhotoView?.();}}}
 const photoCards=()=>[...grid.querySelectorAll(':scope > [data-photo-id]')];
 const checkedCards=()=>photoCards().filter(card=>card.querySelector('[data-select-photo]')?.checked);
 function updateMainBar(){
  if(!mainBar)return;
  if(!current){mainBar.replaceChildren();mainBar.dataset.state='empty';return;}
  const mainCard=current.mainId?grid.querySelector('[data-photo-id="'+current.mainId+'"]'):null;
  if(!mainCard){
   mainBar.dataset.state='missing';
   mainBar.innerHTML='<span class="photo-main-bar-badge">★ 대표사진 미지정</span><span class="photo-main-bar-text">카드에서 대표 지정 버튼을 눌러주세요</span>';
   mainBar.onclick=()=>{const first=photoCards().find(c=>!['care-label','excluded'].includes(c.querySelector('[data-field=role]').value));first?.scrollIntoView({behavior:'smooth',block:'center'});};
   return;
  }
  mainBar.dataset.state='selected';
  const imgSrc=mainCard.querySelector(':scope > img')?.src||'';
  const colorVal=mainCard.querySelector('[data-field=color]')?.value||'색상 미지정';
  const fileName=mainCard.querySelector('.photo-file-name')?.textContent||'';
  mainBar.replaceChildren();
  if(imgSrc){const thumb=document.createElement('img');thumb.className='photo-main-bar-thumb';thumb.src=imgSrc;thumb.alt='현재 대표사진';mainBar.append(thumb);}
  const info=document.createElement('span');info.className='photo-main-bar-info';
  const b=document.createElement('strong');b.textContent='★ 대표사진 확정';
  const s=document.createElement('small');s.textContent=colorVal+(fileName?' · '+fileName:'');
  info.append(b,s);mainBar.append(info);
  mainBar.onclick=()=>mainCard.scrollIntoView({behavior:'smooth',block:'center'});
 }
 function setActiveBrush(mode){
  activeBrush=activeBrush===mode?null:mode;
  dialog.dataset.brushActive=String(!!activeBrush);
  for(const b of brushBar.querySelectorAll('button[data-brush]'))b.setAttribute('aria-pressed',String(b.dataset.brush===(activeBrush??'')));
  const offBtn=brushBar.querySelector('button[data-brush=""]');
  if(offBtn)offBtn.setAttribute('aria-pressed',String(!activeBrush));
  if(activeBrush){
   hideQuickPopover();
   const label=activeBrush==='care-label'?'케어라벨':activeBrush==='excluded'?'사용 안 함':activeBrush;
   message.textContent='🖌️ 색상 붓 ['+label+'] 켜짐 · 사진을 바로 클릭하면 위치 고정 상태로 즉시 지정됩니다. (ESC로 해제)';
  }else if(current){
   message.textContent='붓 모드 해제 · 사진 드래그 정렬과 구간 선택을 사용할 수 있습니다.';
  }
 }
 function renderBrushBar(){
  brushBar.replaceChildren();
  if(!current?.colors?.length)return;
  const tag=document.createElement('span');tag.className='photo-brush-label';tag.textContent='🖌️ 빠른 색상 붓';brushBar.append(tag);
  for(const [idx,c] of current.colors.entries()){
   const b=document.createElement('button');b.type='button';b.className='photo-brush-btn';b.dataset.brush=c;b.setAttribute('aria-pressed',String(activeBrush===c));
   const kbd=document.createElement('kbd');kbd.textContent=idx<9?String(idx+1):'·';
   const chip=current.colorChips?.[c];
   b.append(kbd);
   if(chip?.image&&/^data:image\/jpeg;base64,/.test(chip.image)){const im=document.createElement('img');im.className='photo-official-chip';im.src=chip.image;im.alt='';b.append(im);}
   b.append(document.createTextNode(c));
   b.onclick=()=>{if(!loading&&!stale)setActiveBrush(c);};
   brushBar.append(b);
  }
  for(const [val,key,txt] of [['care-label','L','케어라벨'],['excluded','0','사용 안 함'],['','ESC','붓 끄기']]){
   const b=document.createElement('button');b.type='button';b.className='photo-brush-btn photo-brush-special';b.dataset.brush=val;b.setAttribute('aria-pressed',String(val?activeBrush===val:!activeBrush));
   const kbd=document.createElement('kbd');kbd.textContent=key;b.append(kbd,document.createTextNode(txt));
   b.onclick=()=>{if(!loading&&!stale){if(!val){if(activeBrush)setActiveBrush(activeBrush);}else setActiveBrush(val);}};
   brushBar.append(b);
  }
 }
 function hideQuickPopover(){quickPopover.hidden=true;quickPopover.replaceChildren();}
 function showQuickPopover(anchorCard){
  const selected=checkedCards();
  if(!selected.length||loading||stale||!current?.colors?.length||activeBrush){hideQuickPopover();return;}
  quickPopover.replaceChildren();
  const head=document.createElement('div');head.className='photo-popover-head';
  const title=document.createElement('strong');title.textContent='선택한 '+selected.length+'장 즉시 지정 (자동 체크 해제)';
  const close=document.createElement('button');close.type='button';close.className='photo-popover-close';close.textContent='✕';close.onclick=hideQuickPopover;
  head.append(title,close);quickPopover.append(head);
  const list=document.createElement('div');list.className='photo-popover-grid';
  for(const c of current.colors){
   const b=document.createElement('button');b.type='button';b.className='photo-popover-btn';
   const chip=current.colorChips?.[c];
   if(chip?.image&&/^data:image\/jpeg;base64,/.test(chip.image)){const im=document.createElement('img');im.className='photo-official-chip';im.src=chip.image;im.alt='';b.append(im);}
   b.append(document.createTextNode(c));
   b.onclick=()=>{setSelectedColor(c,{clearAfter:true});hideQuickPopover();};
   list.append(b);
  }
  for(const [roleVal,label] of [['care-label','케어라벨'],['excluded','사용 안 함']]){
   const b=document.createElement('button');b.type='button';b.className='photo-popover-btn photo-popover-special';b.textContent=label;
   b.onclick=()=>{
    const cards=checkedCards();
    for(const card of cards){
     card.querySelector('[data-field=role]').value=roleVal;
     card.querySelector('[data-field=color]').value='';
     card.dataset.roleMode='manual';card.dataset.roleOverride='true';card.dataset.colorOverride='true';
     card.querySelector('[data-select-photo]').checked=false;
     card.refreshPhotoView?.();
    }
    selectionAnchor=null;hideQuickPopover();groupAfterColorChange(cards);
    message.textContent=cards.length+'장을 '+label+'(으)로 지정하고 체크를 해제했어요.';
   };
   list.append(b);
  }
  quickPopover.append(list);
  quickPopover.hidden=false;
  if(anchorCard){
   const rect=anchorCard.getBoundingClientRect(),popRect=quickPopover.getBoundingClientRect();
   const left=Math.min(window.innerWidth-popRect.width-16,Math.max(16,rect.right+10));
   const top=Math.min(window.innerHeight-popRect.height-16,Math.max(80,rect.top));
   quickPopover.style.left=left+'px';quickPopover.style.top=top+'px';
  }
 }
 function updateBulkSelection(){const cards=photoCards(),selected=checkedCards();for(const card of cards)card.dataset.selected=String(selected.includes(card));if(toolbar)toolbar.dataset.hasSelection=String(selected.length>0);dialog.querySelector('#manualPhotoSelectedCount').textContent='일괄 색상 · '+selected.length+'장';dialog.querySelector('#manualPhotoSelectionClear').disabled=loading||stale||!selected.length;for(const badge of dialog.querySelectorAll('#manualPhotoReviewLegend button'))badge.disabled=loading||stale||!!photoDrag||!selected.length;sortButton.disabled=loading||stale||!!photoDrag;if(!selected.length)hideQuickPopover();}
 function markUnsorted(){manualLayout=true;for(const heading of grid.querySelectorAll('.photo-group-heading')){heading.replaceChildren(document.createTextNode('색상 정리 전 · 각 사진의 색상 확인'));heading.classList.add('photo-group-pending');}}
 function groupAfterColorChange(movedCards){
  const top=dialog.scrollTop,focused=document.activeElement;
  manualLayout=true;
  arrangePhotoGroups(movedCards);
  if(grid.contains(focused))focused.focus({preventScroll:true});
  dialog.scrollTop=top;
  rememberSelection();
 }
 function setSelectedColor(color,{clearAfter=false}={}){
  if(loading||stale||photoDrag||!current?.colors.includes(color))return;
  const usable=checkedCards().filter(card=>!['care-label','excluded'].includes(card.querySelector('[data-field=role]').value));
  if(!usable.length){message.textContent='케어라벨·사용 안 함 사진은 색상을 지정하지 않습니다.';return;}
  const moved=usable.filter(card=>card.querySelector('[data-field=color]').value!==color);
  for(const card of usable){
   card.querySelector('[data-field=color]').value=color;
   card.dataset.colorOverride='true';
   if(clearAfter)card.querySelector('[data-select-photo]').checked=false;
   card.refreshPhotoView?.();
  }
  if(clearAfter)selectionAnchor=null;
  groupAfterColorChange(moved);
  message.textContent=usable.length+'장을 '+color+' 묶음에 배치했어요.'+(clearAfter?' (체크 자동 해제)':'');
 }
 function applyBrushToCard(card){
  if(!activeBrush||loading||stale||!card)return;
  const role=card.querySelector('[data-field=role]'),color=card.querySelector('[data-field=color]');
  manualLayout=true;
  if(activeBrush==='care-label'||activeBrush==='excluded'){
   role.value=activeBrush;color.value='';
   card.dataset.roleMode='manual';card.dataset.roleOverride='true';card.dataset.colorOverride='true';
  }else{
   if(['care-label','excluded'].includes(role.value)){role.value='detail';card.dataset.roleMode='order';card.dataset.roleOverride='false';}
   color.value=activeBrush;card.dataset.colorOverride='true';
  }
  card.refreshPhotoView?.();
  updatePhotoSummary();
  updateMainBar();
  rememberSelection();
  message.textContent='✓ '+(card.querySelector('.photo-file-name')?.textContent||'사진')+' → '+(activeBrush==='care-label'?'케어라벨':activeBrush==='excluded'?'사용 안 함':activeBrush)+' (위치 고정 · 정렬 버튼으로 묶기)';
 }
 dialog.querySelector('#manualPhotoSelectionClear').onclick=()=>{if(loading||stale)return;for(const card of photoCards())card.querySelector('[data-select-photo]').checked=false;selectionAnchor=null;hideQuickPopover();updateBulkSelection();};
 function photoDropAt(x,y,drag){
  const hit=document.elementFromPoint(x,y);
  if(!grid.contains(hit))return null;
  let target=hit.closest('[data-photo-id]');
  const accepts=card=>card&&card!==drag.card&&dragGroup(card)===drag.color;
  if(target&&target!==drag.card&&!accepts(target))return null;
  if(hit===grid){
   // In the gaps, use the nearest eligible card instead of DOM order.
   let closest=Infinity;
   for(const card of grid.querySelectorAll(':scope > [data-photo-id]')){
    if(!accepts(card))continue;
    const box=card.getBoundingClientRect();
    const dx=Math.max(box.left-x,x-box.right,0);
    const dy=Math.max(box.top-y,y-box.bottom,0);
    const distance=dx*dx+dy*dy;
    if(dx>drag.columnGap||dy>drag.rowGap||distance>=closest)continue;
    target=card;
    closest=distance;
   }
  }
  if(!target)return null;
  const vertical=matchMedia('(max-width: 480px)').matches;
  const distance=vertical?y-drag.y:x-drag.x;
  const across=vertical?x-drag.x:y-drag.y;
  const forward=distance>0;
  const neighbor=forward?drag.card.nextElementSibling:drag.card.previousElementSibling;
  if((target===drag.card||target===neighbor)&&accepts(neighbor)&&Math.abs(distance)>Math.abs(across)){
   const source=drag.card.getBoundingClientRect();
   const oneStep=Math.max(16,Math.min(36,(vertical?source.height:source.width)*.15));
   const sameRow=vertical||Math.abs(neighbor.getBoundingClientRect().top-source.top)<1;
   if(sameRow&&Math.abs(distance)>=oneStep)return {target:neighbor,after:forward};
  }
  if(target===drag.card)return null;
  const box=target.getBoundingClientRect();
  let after=y>box.bottom;
  if(y>=box.top&&y<=box.bottom)after=vertical?y>box.top+box.height/2:x>box.left+box.width/2;
  return {target,after};
 }
 function clearPhotoDrag(){
  if(!photoDrag)return;
  const {card,pointerId,highlight,preview}=photoDrag;
  photoDrag=null;
  card.classList.remove('photo-dragging');
  highlight?.classList.remove('photo-drop-target');
  preview?.remove();
  if(grid.hasPointerCapture(pointerId))grid.releasePointerCapture(pointerId);
  updateBulkSelection();
 }
 grid.addEventListener('pointerdown',event=>{
  if(activeBrush||photoDrag||loading||stale||event.button!==0||event.pointerType==='touch'||event.target.closest('label,input,select,button'))return;
  const card=event.target.closest('[data-photo-id]');
  const color=dragGroup(card);
  if(!color||card.querySelector('[data-field=role]').disabled)return;
  event.preventDefault();
  grid.setPointerCapture(event.pointerId);
  const {columnGap,rowGap}=getComputedStyle(grid);
  photoDrag={card,color,pointerId:event.pointerId,x:event.clientX,y:event.clientY,columnGap:(parseFloat(columnGap)||0)/2+1,rowGap:(parseFloat(rowGap)||0)/2+1};
  updateBulkSelection();
 });
 grid.addEventListener('pointermove',event=>{
  const drag=photoDrag;
  if(drag?.pointerId!==event.pointerId)return;
  if(!drag.preview){
   if(Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<3)return;
   const image=drag.card.querySelector(':scope > img');
   const box=image.getBoundingClientRect();
   drag.preview=image.cloneNode();
   drag.preview.className='photo-drag-preview';
   drag.preview.alt='';
   drag.preview.loading='eager';
   drag.preview.style.width=box.width+'px';
   drag.preview.style.height=box.height+'px';
   drag.offsetX=box.left-drag.x;
   drag.offsetY=box.top-drag.y;
   dialog.append(drag.preview);
   drag.card.classList.add('photo-dragging');
  }
  drag.preview.style.transform='translate('+ (event.clientX+drag.offsetX)+'px,'+(event.clientY+drag.offsetY)+'px)';
  const target=photoDropAt(event.clientX,event.clientY,drag)?.target;
  if(drag.highlight===target)return;
  drag.highlight?.classList.remove('photo-drop-target');
  drag.highlight=target;
  target?.classList.add('photo-drop-target');
 });
 grid.addEventListener('pointerup',event=>{
  const drag=photoDrag;
  if(drag?.pointerId!==event.pointerId)return;
  const drop=drag.preview&&!loading&&!stale?photoDropAt(event.clientX,event.clientY,drag):null;
  clearPhotoDrag();
  updateBulkSelection();
  if(!drop)return;
  const before=drop.after?drop.target.nextSibling:drop.target;
  if(before===drag.card||before===drag.card.nextSibling)return;
  const top=dialog.scrollTop;
  grid.insertBefore(drag.card,before);
  manualLayout=true;
  updatePhotoSummary();
  dialog.scrollTop=top;
  rememberSelection();
  message.textContent='사진 순서를 저장했습니다. 사진 반영을 눌러 주세요.';
 });
 for(const type of ['pointercancel','lostpointercapture'])grid.addEventListener(type,event=>{
  if(photoDrag?.pointerId===event.pointerId)clearPhotoDrag();
 });
 dialog.addEventListener('close',()=>{clearPhotoDrag();activeBrush=null;dialog.dataset.brushActive='false';hideQuickPopover();openSequence++;selectionAnchor=null;if(!current){loading=false;button.disabled=false;}});
 dialog.addEventListener('keydown',event=>{
  if(!dialog.open||loading||stale||!current||event.ctrlKey||event.metaKey||event.altKey)return;
  if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
  if(/^[1-9]$/.test(event.key)){
   const targetColor=current.colors[Number(event.key)-1];
   if(targetColor){event.preventDefault();setActiveBrush(targetColor);}
  }else if(event.key==='0'||event.key.toLowerCase()==='x'){
   event.preventDefault();setActiveBrush('excluded');
  }else if(event.key.toLowerCase()==='l'){
   event.preventDefault();setActiveBrush('care-label');
  }else if(event.key==='Escape'&&activeBrush){
   event.preventDefault();setActiveBrush(activeBrush);
  }
 });

 const selectionStatus=dialog.querySelector('#manualPhotoSelectionStatus');
 function selectionSnapshot(){return {style:current.style,sourceUrl:current.sourceUrl,revision:current.revision,mainSelectionVersion:2,roleSelectionVersion:2,mainId:current.mainId,channel:'smartstore',items:photoCards().map(c=>({id:c.dataset.photoId,color:c.querySelector('[data-field=color]').value,role:c.querySelector('[data-field=role]').value,roleMode:c.dataset.roleMode==='manual'?'manual':'order',colorOverride:c.dataset.colorOverride==='true',roleOverride:c.dataset.roleOverride==='true'}))};}
 function queueDraft(payload){const version=++draftVersion,session=openSequence;draftQueue=draftQueue.catch(()=>{}).then(async()=>{const r=await fetch('/api/smartstore-photo-review-draft',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const result=await r.json();if(!r.ok)throw Error(result.error);return result;});const active=()=>!stale&&dialog.open&&session===openSequence&&current?.style===payload.style&&current?.sourceUrl===payload.sourceUrl&&current?.revision===payload.revision&&version===draftVersion;draftQueue.then(()=>{if(active())selectionStatus.textContent='✓ 선택 저장됨 · 사진 반영을 눌러 주세요.';},e=>{if(active())selectionStatus.textContent='선택 저장 확인 필요: '+e.message+' · 이 브라우저에는 임시 보관했습니다.';});return draftQueue;}
 function rememberSelection(){if(!current||stale)return;pendingDraft=selectionSnapshot();try{localStorage.setItem('smartstore.photo-selection.v1.'+current.style,JSON.stringify({...pendingDraft,savedAt:new Date().toISOString()}));}catch{}selectionStatus.textContent='선택 저장 중…';clearTimeout(draftTimer);draftTimer=setTimeout(()=>{draftTimer=null;const payload=pendingDraft;pendingDraft=null;if(payload&&!stale)queueDraft(payload);},400);}
 async function flushSelection(){if(draftTimer){clearTimeout(draftTimer);draftTimer=null;}if(pendingDraft){const payload=pendingDraft;pendingDraft=null;queueDraft(payload);}await draftQueue;}
 function editingDisabled(disabled){apply.disabled=disabled;for(const c of photoCards()){const role=c.querySelector('[data-field=role]');role.disabled=disabled;const radio=c.querySelector('input[type=radio]');if(radio)radio.disabled=disabled||['care-label','excluded'].includes(role.value);c.querySelector('[data-field=color]').disabled=disabled||['care-label','excluded'].includes(role.value);c.querySelector('[data-select-photo]').disabled=disabled;for(const b of c.querySelectorAll('[data-role-choice]'))b.disabled=disabled||current?.roleSelectionVersion!==2;}updateBulkSelection();}

 let pointData=null,pointRequest=0;
 function updatePointSummary(){
  const summary=dialog.querySelector('#photoPointSummary');
  summary.textContent=pointData?pointData.selectedIds.length+'개 선택 · 후보 '+pointData.candidates.length+'개':'';
 }
 async function loadPointChoices(style){
  const sequence=++pointRequest,session=openSequence,list=dialog.querySelector('#photoPointCandidates'),status=dialog.querySelector('#photoPointMessage'),save=dialog.querySelector('#photoPointApply');pointData=null;updatePointSummary();list.replaceChildren();save.disabled=true;status.textContent='';
  try{const r=await fetch('/api/smartstore-point-picker?channel=smartstore&style='+style),data=await r.json();if(sequence!==pointRequest||session!==openSequence||stale||current?.style!==style)return;if(!r.ok)throw Error(data.error);pointData=data;
   for(const candidate of data.candidates){const label=document.createElement('label'),box=document.createElement('input'),body=document.createElement('span'),title=document.createElement('strong'),description=document.createElement('span'),evidence=document.createElement('small');box.type='checkbox';box.value=candidate.id;box.checked=data.selectedIds.includes(candidate.id);title.textContent=candidate.title;description.textContent=candidate.displayReady===false?'표시 문구 확인이 필요합니다.':candidate.displayDescription??candidate.description;evidence.textContent='공식 근거: '+candidate.evidence;body.append(title,description,evidence);label.append(box,body);list.append(label);box.onchange=()=>{const selected=list.querySelectorAll('input:checked').length;if(selected>4){box.checked=false;status.textContent='최대 4개까지 적용할 수 있습니다.';return;}status.textContent=selected+'개 선택 · 적용 버튼을 눌러 저장하세요.';};}
   updatePointSummary();status.textContent=data.message;save.disabled=data.candidates.length<2;
   pointPanel.hidden=!data.candidates.length&&!data.message;
  }catch(e){if(sequence===pointRequest&&session===openSequence&&!stale){status.textContent=e.message;pointPanel.hidden=false;}}
 }
 dialog.querySelector('#photoPointApply').onclick=async()=>{if(!current||!pointData||current.style!==pointData.style)return;const button=dialog.querySelector('#photoPointApply'),status=dialog.querySelector('#photoPointMessage');const selectedIds=[...dialog.querySelectorAll('#photoPointCandidates input:checked')].map(e=>e.value);if(selectedIds.length<2||selectedIds.length>4){status.textContent='공식 근거에서 서로 다른 구매 장점 2~4개를 선택해 주세요.';return;}button.disabled=true;try{const r=await fetch('/api/smartstore-point-selection',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({style:current.style,channel:'smartstore',revision:pointData.revision,selectedIds})}),result=await r.json();if(!r.ok)throw Error(result.error);pointData.selectedIds=selectedIds;updatePointSummary();status.textContent='✓ 구매 장점 '+result.count+'개 저장 완료 · '+(result.previewReady?'템플릿에 반영했습니다.':'사진 선택·반영 시 템플릿에 적용됩니다.');if(typeof refresh==='function')refresh();}catch(e){status.textContent=e.message;}finally{button.disabled=false;}};
 function decorateColor(node,index){
  const color=current?.colors?.[index],chip=current?.colorChips?.[color],tone=/^#[a-f0-9]{6}$/i.test(chip?.color||'')?chip.color:'#b8beb9';
  node.style.setProperty('--photo-accent',tone);node.style.setProperty('--photo-tint','#fff');
  const old=node.querySelector(':scope > .photo-official-chip');if(old)old.remove();
  if(!node.dataset.photoId&&chip?.image&&/^data:image\/jpeg;base64,/.test(chip.image)){const image=document.createElement('img');image.className='photo-official-chip';image.src=chip.image;image.alt=color+' 공식 색상칩';image.draggable=false;node.prepend(image);}
 }
 function arrangePhotoGroups(movedCards=[]){
  const sectionNames=[...current.colors,'색상 선택 필요','케어라벨','사용 안 함'];
  const unassigned=current.colors.length;
  const groups=sectionNames.map(()=>[]);
  const moved=new Set(movedCards);
  const orderedCards=[...photoCards().filter(card=>!moved.has(card)),...movedCards];
  for(const card of orderedCards){
   const role=card.querySelector('[data-field=role]').value;
   const index=current.colors.indexOf(dragGroup(card));
   let section=index<0?unassigned:index;
   if(role==='care-label')section=unassigned+1;
   if(role==='excluded')section=unassigned+2;
   groups[section].push(card);
  }
  const fragment=document.createDocumentFragment();
  for(const [index,cards] of groups.entries()){
   if(!cards.length)continue;
   const heading=document.createElement('h3');
   heading.className='photo-group-heading';
   heading.textContent=sectionNames[index];
   decorateColor(heading,index);
   if(index<=unassigned&&current.colors.length>1){
    heading.classList.add('has-group-reassign');
    const reassign=document.createElement('select');
    reassign.className='photo-group-reassign';
    reassign.setAttribute('aria-label',sectionNames[index]+' 묶음 색상 일괄 변경');
    reassign.add(new Option('이 묶음 통째로 변경 ▾',''));
    for(const targetColor of current.colors){
     if(targetColor===sectionNames[index])continue;
     reassign.add(new Option('→ '+targetColor+' ('+cards.length+'장)',targetColor));
    }
    reassign.onchange=()=>{
     const dest=reassign.value;if(!dest||loading||stale)return;
     for(const card of cards){
      const r=card.querySelector('[data-field=role]');
      if(['care-label','excluded'].includes(r.value))r.value='detail';
      card.querySelector('[data-field=color]').value=dest;
      card.dataset.colorOverride='true';
      card.refreshPhotoView?.();
     }
     groupAfterColorChange(cards);
     message.textContent=sectionNames[index]+' '+cards.length+'장을 '+dest+'(으)로 한 번에 옮겼어요.';
    };
    fragment.append(heading,reassign,...cards);
   }else{
    fragment.append(heading,...cards);
   }
  }
  grid.replaceChildren(fragment);
  updatePhotoSummary();
  updateMainBar();
 }
 sortButton.onclick=()=>{if(!loading&&!stale&&!photoDrag&&current){manualLayout=true;arrangePhotoGroups();rememberSelection();}};

 function updatePhotoSummary(){
  const cards=grid.querySelectorAll(':scope > [data-photo-id]');
  assignOrderedRoles();
  const counts=new Map();for(const card of cards){const color=dragGroup(card);if(color)counts.set(color,(counts.get(color)||0)+1);}
  for(const badge of dialog.querySelectorAll('#manualPhotoReviewLegend [data-color]')){const count=counts.get(badge.dataset.color)||0,label=count+'장'+(count?'':' · 사진 없음'),node=badge.querySelector('.photo-color-count');if(node.textContent!==label)node.textContent=label;}
  updateBulkSelection();
 }
 const channel=()=>document.body.dataset.channel||document.querySelector('[data-channel].active')?.dataset.channel;
 function isSmartstore(){return typeof activeChannel==='function'?activeChannel()==='smartstore':channel()==='smartstore';}
 function sync(){button.hidden=!isSmartstore();if(!isSmartstore()&&dialog.open)dialog.close();}
 document.addEventListener('register-state',event=>{const style=event.detail?.productStyle||event.detail?.product?.style;if(style)observedStyle=style;if(dialog.open&&current&&style&&style!==current.style){stale=true;clearPhotoDrag();clearTimeout(draftTimer);draftTimer=null;pendingDraft=null;editingDisabled(true);message.textContent=selectionStatus.textContent='품번이 변경됐습니다. 창을 닫고 현재 상품의 사진을 다시 열어 주세요.';}});
 let openAfterCollect=false;document.addEventListener('register-state',event=>{const state=event.detail;if(!isSmartstore())return;if(state.phase==='collect'&&state.busy)openAfterCollect=true;if(openAfterCollect&&!state.busy){openAfterCollect=false;if(state.phase==='done'&&state.productStyle&&!dialog.open)button.click();}});const styleInput=document.getElementById('style');styleInput?.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.isComposing&&isSmartstore()){event.preventDefault();event.stopImmediatePropagation();document.getElementById('collect')?.click();}},true);
 let automaticStamp='',automaticRequest=false;
 document.addEventListener('register-state',async event=>{
  const status=event.detail?.photoColorDraft;
  if(!dialog.open||loading||stale||!current||status?.style!==current.style)return;
  if(['running','needs-review'].includes(status.status)){
   if(!draftTimer)selectionStatus.textContent=status.message;
   return;
  }
  if(status.status!=='ready'||automaticStamp===status.updatedAt||automaticRequest||photoDrag)return;
  automaticRequest=true;
  const requested=current;
  try{
   const response=await fetch('/api/smartstore-photo-review?channel=smartstore&style='+current.style);
   const data=await response.json();
   if(!response.ok||!dialog.open||loading||stale||photoDrag||current!==requested||data.style!==current.style||data.sourceUrl!==current.sourceUrl||data.revision!==current.revision)return;
   automaticStamp=status.updatedAt;
   let changed=false;
   const cardsById=new Map([...grid.querySelectorAll(':scope > [data-photo-id]')].map(card=>[card.dataset.photoId,card]));
   for(const item of data.items){
    const card=cardsById.get(item.id);
    if(!card||card.dataset.colorOverride==='true')continue;
    const color=card.querySelector('[data-field=color]'),role=card.querySelector('[data-field=role]');
    if(card.dataset.roleMode!=='manual'&&card.dataset.roleOverride!=='true'&&item.role==='care-label'&&!['care-label','excluded'].includes(role.value)){
     role.value='care-label';
     color.value='';
    }else if(!color.value&&item.color){
     color.value=item.color;
    }else continue;
    card.refreshPhotoView?.();
    changed=true;
   }
   if(changed){
    const top=dialog.scrollTop;
    if(manualLayout){markUnsorted();updatePhotoSummary();}else arrangePhotoGroups();
    dialog.scrollTop=top;
   }
   selectionStatus.textContent=status.message;
  }catch{}finally{automaticRequest=false;}
 });
 new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-channel','class']});document.addEventListener('register-state',sync);sync();
 dialog.querySelector('#manualPhotoReviewClose').onclick=()=>dialog.close();
 button.onclick=async()=>{
  if(loading||dialog.open||!isSmartstore())return;const session=++openSequence;loading=true;stale=false;current=null;activeBrush=null;dialog.dataset.brushActive='false';hideQuickPopover();selectionAnchor=null;manualLayout=false;pointPanel.hidden=true;button.disabled=true;message.textContent='사진 목록을 불러오는 중…';selectionStatus.textContent='사진 목록을 불러오는 중…';grid.replaceChildren();brushBar.replaceChildren();mainBar.replaceChildren();dialog.querySelector('#manualPhotoReviewLegend').replaceChildren();updateBulkSelection();apply.disabled=true;dialog.showModal();
  try{const state=await(await fetch('/api/state?channel=smartstore')).json();if(state.busy)throw Error('현재 작업이 끝난 뒤 열어 주세요.');if(!state.product)throw Error('상품을 먼저 수집해 주세요.');if(session!==openSequence||!dialog.open)return;observedStyle=state.product.style;const r=await fetch('/api/smartstore-photo-review?channel=smartstore&style='+encodeURIComponent(state.product.style));const data=await r.json();if(!r.ok)throw Error(data.error);if(session!==openSequence||!dialog.open||!isSmartstore())return;if(data.style!==state.product.style||data.style!==observedStyle)throw Error('품번이 변경됐습니다. 다시 열어 주세요.');current=data;loadPointChoices(data.style);let localSelection=null;try{localSelection=JSON.parse(localStorage.getItem('smartstore.photo-selection.v1.'+data.style));}catch{}const restoreLocal=localSelection?.sourceUrl===data.sourceUrl&&localSelection.revision===data.revision&&Date.parse(localSelection.savedAt)>Date.parse(data.selectionSavedAt||'1970-01-01');if(restoreLocal&&localSelection.mainSelectionVersion===2&&(localSelection.mainId===null||data.items.some(i=>i.id===localSelection.mainId))){data.mainId=localSelection.mainId;for(const i of data.items)i.main=i.id===data.mainId;}if(restoreLocal)for(const item of data.items){const saved=localSelection.items?.find(i=>i.id===item.id);if(saved){if(saved.color||saved.colorOverride)item.color=saved.color;if(saved.role&&(!item.labelSuggested||saved.roleOverride!==false||saved.colorOverride)){item.role=saved.role;item.roleDefaulted=false;}item.colorOverride=!!saved.colorOverride;item.roleOverride=saved.roleOverride??true;item.roleMode=localSelection.roleSelectionVersion===2&&saved.roleMode==='manual'?'manual':'order';}}selectionStatus.textContent=restoreLocal?'브라우저에 보관한 선택을 복원했습니다.':data.selectionSavedAt?'✓ 저장한 선택을 불러왔습니다.':'선택은 자동 저장됩니다. 확인 후 사진 반영을 눌러 주세요.';
   if(restoreLocal){const order=new Map(localSelection.items.map((item,index)=>[item.id,index]));data.items.sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity));}
   renderLegend();
   renderBrushBar();
   renderCustomColorTags();
   dialog.querySelector('#manualPhotoReviewSummary').textContent=data.style+' · '+data.items.length+'장';
   const cardFragment=document.createDocumentFragment();for(const item of data.items){
    const card=document.createElement('div');
    card.className='photo-review-card';
    card.dataset.photoId=item.id;
    card.dataset.colorOverride=String(!!item.colorOverride);
    card.dataset.roleOverride=String(item.roleOverride??(!!item.role&&!item.roleDefaulted));
    card.dataset.roleMode=data.roleSelectionVersion===2&&item.roleMode==='manual'?'manual':'order';
    card.dataset.main=String(item.main);
    const img=document.createElement('img');
    img.draggable=false;img.loading='lazy';img.decoding='async';
    img.src='/smartstore-review-photo/'+item.id+'?channel=smartstore&style='+data.style;
    img.alt=item.name;
    img.onclick=()=>{if(activeBrush)applyBrushToCard(card);};
    const mainRibbon=document.createElement('span');mainRibbon.className='photo-main-ribbon';mainRibbon.textContent='★ 대표사진';mainRibbon.setAttribute('aria-hidden','true');
    const mainLabel=document.createElement('label'),mainRadio=document.createElement('input'),mainText=document.createElement('span');
    mainLabel.className='photo-main-choice';mainLabel.title='상품 대표사진으로 사용';
    mainRadio.type='radio';mainRadio.name='photo-main-choice';mainRadio.checked=item.main;
    mainRadio.setAttribute('aria-label',item.name+' 대표사진 선택');
    mainText.className='photo-main-choice-text';mainText.textContent=item.main?'★ 대표사진':'☆ 대표 지정';
    mainLabel.append(mainRadio,mainText);
    mainRadio.onchange=()=>{
     if(loading||stale)return;
     current.mainId=item.id;
     for(const c of grid.querySelectorAll(':scope > [data-photo-id]')){
      const isM=c.dataset.photoId===item.id;
      c.dataset.main=String(isM);
      const t=c.querySelector('.photo-main-choice-text');if(t)t.textContent=isM?'★ 대표사진':'☆ 대표 지정';
     }
     updateMainBar();
     rememberSelection();
    };
    const name=document.createElement('p');
    name.className='photo-file-name';name.textContent=item.name;name.title=item.name;
    const color=document.createElement('select');
    color.setAttribute('aria-label',item.name+' 색상');color.dataset.field='color';
    color.add(new Option('색상 선택',''));
    for(const c of data.colors)color.add(new Option(c,c));
    color.value=item.color;
    const role=document.createElement('select');
    role.setAttribute('aria-label',item.name+' 구도');role.dataset.field='role';
    for(const [value,label] of [['','구도 선택'],['front','정면'],['side','옆면'],['back','후면'],['detail','디테일'],['care-label','케어라벨'],['excluded','사용 안 함']])role.add(new Option(label,value));
    role.value=item.role;
    const choiceLabel=document.createElement('label'),choice=document.createElement('input');choiceLabel.className='photo-bulk-choice';choiceLabel.title='같은 색상을 적용할 사진 체크 · Shift로 여러 장 지정';choice.type='checkbox';choice.dataset.selectPhoto='';choice.setAttribute('aria-label',item.name+' 일괄 색상 지정');choiceLabel.append(choice,document.createTextNode('색상 일괄'));
    choice.onclick=event=>{if(loading||stale)return;manualLayout=true;const cards=photoCards(),start=cards.findIndex(c=>c.dataset.photoId===selectionAnchor),end=cards.indexOf(card);if(event.shiftKey&&start>=0)for(const c of cards.slice(Math.min(start,end),Math.max(start,end)+1))c.querySelector('[data-select-photo]').checked=choice.checked;selectionAnchor=item.id;updateBulkSelection();if(event.shiftKey||checkedCards().length>=2)showQuickPopover(card);};
    const roleChoices=document.createElement('div');roleChoices.className='photo-role-choices';roleChoices.setAttribute('aria-label',item.name+' 빠른 구도 선택');
    for(const [value,label] of [['front','정면'],['side','옆면'],['back','후면'],['detail','디테일'],['order','구도 자동(사진 순서)']]){const b=document.createElement('button');b.type='button';b.dataset.roleChoice=value;b.textContent=label;if(value==='order')b.title='이 사진의 구도를 색상별 순서로 지정: 첫째 정면 · 둘째 옆면 · 나머지 디테일';b.onclick=()=>{if(loading||stale||photoDrag||current.roleSelectionVersion!==2)return;manualLayout=true;card.dataset.roleMode=value==='order'?'order':'manual';card.dataset.roleOverride=String(value!=='order');role.value=value==='order'?'detail':value;update();updatePhotoSummary();rememberSelection();};roleChoices.append(b);}
    const badge=document.createElement('strong');badge.className='photo-color-badge';
    const update=()=>{
     mainRadio.disabled=loading||stale||['care-label','excluded'].includes(role.value);
     color.disabled=loading||stale||['care-label','excluded'].includes(role.value);
     for(const b of roleChoices.children){b.setAttribute('aria-pressed',String(b.dataset.roleChoice==='order'?card.dataset.roleMode!=='manual'&&!['care-label','excluded'].includes(role.value):card.dataset.roleMode==='manual'&&role.value===b.dataset.roleChoice));b.disabled=loading||stale||current.roleSelectionVersion!==2;}
     card.classList.toggle('photo-unused',role.value==='excluded');
     const neutral=['care-label','excluded'].includes(role.value);
     card.dataset.reorderable=String(!neutral&&!!color.value);
     decorateColor(card,neutral?-1:(current?.colors||data.colors).indexOf(color.value));
     badge.textContent=role.value==='excluded'?'사용 안 함':role.value==='care-label'?'케어라벨':color.value||'색상 선택 필요';
     decorateColor(badge,neutral?-1:(current?.colors||data.colors).indexOf(color.value));
    };
    role.onchange=()=>{
     if(loading||stale||photoDrag)return;
     manualLayout=true;card.dataset.roleMode=current.roleSelectionVersion===2?'manual':'order';
     card.dataset.roleOverride='true';
     const top=dialog.scrollTop;update();updatePhotoSummary();rememberSelection();dialog.scrollTop=top;
    };
    color.onchange=()=>{
     if(loading||stale||photoDrag)return;
     card.dataset.colorOverride='true';
     update();
     groupAfterColorChange([card]);
    };
    card.refreshPhotoView=update;update();
    const cardTop=document.createElement('div');cardTop.className='photo-card-top';cardTop.append(choiceLabel,badge,mainLabel);
    const fields=document.createElement('div');fields.className='photo-card-fields';
    const colorLabel=document.createElement('label');colorLabel.append(document.createTextNode('색상'),color);
    const roleLabel=document.createElement('label');roleLabel.append(document.createTextNode('구도·사용'),role);
    fields.append(colorLabel,roleLabel);
    card.append(cardTop,img,mainRibbon,roleChoices,fields,name);cardFragment.append(card);
   }
   grid.append(cardFragment);arrangePhotoGroups();
   message.textContent='확인 필요 '+data.items.filter(i=>!i.role||(!['care-label','excluded'].includes(i.role)&&!data.colors.includes(i.color))).length+'장';apply.disabled=!data.items.length;if(restoreLocal)rememberSelection();
  }catch(e){if(session===openSequence){message.textContent=e.message;selectionStatus.textContent=e.message;}}finally{if(session===openSequence){loading=false;button.disabled=false;editingDisabled(stale||!current?.items.length);if(current&&current.roleSelectionVersion!==2)message.textContent+=' · 구도 직접 지정은 등록기를 다시 시작한 뒤 사용할 수 있습니다.';}}
 };
 apply.onclick=async()=>{
  if(loading||stale||photoDrag||!current||!isSmartstore())return;
  loading=true;editingDisabled(true);const session=openSequence;
  try{
   arrangePhotoGroups();rememberSelection();await flushSelection();
   if(stale||session!==openSequence||!isSmartstore())throw Error('상품이나 사진 창이 변경됐습니다. 다시 열어 주세요.');
   const payload=selectionSnapshot(),missing=payload.items.filter(i=>!i.role||(!['care-label','excluded'].includes(i.role)&&!current.colors.includes(i.color)));
   if(missing.length){message.textContent=selectionStatus.textContent='선택은 저장됐습니다. '+missing.length+'장의 색상·구도를 선택하거나 사용 안 함으로 지정해 주세요.';grid.querySelector('[data-photo-id="'+missing[0].id+'"]')?.scrollIntoView({block:'center'});return;}
   message.textContent=selectionStatus.textContent='선택한 연결을 저장하고 미리보기를 준비합니다…';
   const r=await fetch('/api/smartstore-photo-review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const result=await r.json();if(!r.ok)throw Error(result.error);let state;for(let n=0;n<180;n++){await new Promise(resolve=>setTimeout(resolve,1000));state=await(await fetch('/api/state?channel=smartstore')).json();if(state.product?.style!==payload.style)throw Error('현재 상품이 변경됐습니다. 다시 열어 주세요.');if(!state.busy)break;}if(state?.busy)throw Error('미리보기 준비가 계속 진행 중입니다. 등록기 상태를 확인해 주세요.');if(state.error)throw Error(state.error);if(session!==openSequence||stale)return;message.textContent=state.photoPreparation?.status==='ready'?'저장·반영 완료 · 템플릿과 추가이미지를 확인해 주세요.':'사진 연결 저장 완료 · '+(state.photoPreparation?.message||'남은 확인 항목을 검토해 주세요.');selectionStatus.textContent=message.textContent;if(state.phase==='done'&&state.photoPreparation?.status==='ready')dialog.close();if(typeof refresh==='function')refresh();
  }catch(e){if(session===openSequence&&!stale){message.textContent='반영 확인: '+e.message;selectionStatus.textContent=message.textContent;}}finally{loading=false;editingDisabled(stale);}
 };
 const collectPhotos=document.getElementById('smartstoreCombinePhotos');if(collectPhotos){collectPhotos.textContent='📁 사진 불러오기·직접 선택';collectPhotos.onclick=async()=>{if(!isSmartstore()||loading)return;const input=document.getElementById('style').value.trim();try{let st=await(await fetch('/api/state?channel=smartstore')).json();if(st.busy)throw Error('현재 작업이 끝난 뒤 열어 주세요.');if(!st.product||(input&&input!==st.product.style&&input!==st.product.sourceUrl)){const r=await fetch('/api/collect',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({style:input,channel:'smartstore'})});const result=await r.json();if(!r.ok)throw Error(result.error);collectPhotos.disabled=true;for(let i=0;i<240;i++){await new Promise(resolve=>setTimeout(resolve,1000));st=await(await fetch('/api/state?channel=smartstore')).json();if(!st.busy)break;}if(st.busy)throw Error('공식 정보 수집이 진행 중입니다. 완료 후 다시 눌러 주세요.');if(st.error)throw Error(st.error);}button.click();}catch(e){document.getElementById('error').textContent=e.message;}finally{collectPhotos.disabled=false;}};}
 if(location.hash==='#smartstore-photo-review'){document.getElementById('channelSmartstore')?.click();button.click();}
})();
