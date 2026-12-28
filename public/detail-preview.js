(()=>{
 const source=document.getElementById('detailPreview');if(!source)return;
 const button=document.createElement('button');button.id='openLargeDetailPreview';button.type='button';button.className='secondary detail-preview-enlarge';button.textContent='상세이미지 크게 보기 · 직접 수정 ↗';source.before(button);

 const dialog=document.createElement('dialog');dialog.id='largeDetailPreview';dialog.setAttribute('aria-labelledby','largeDetailPreviewTitle');
 const header=document.createElement('div');header.className='large-detail-header';
 const titleWrap=document.createElement('div');titleWrap.className='large-detail-title-wrap';
 const title=document.createElement('h2');title.id='largeDetailPreviewTitle';title.textContent='상세이미지 크게 보기';
 const statusBadge=document.createElement('span');statusBadge.className='inline-edit-status';statusBadge.hidden=true;
 titleWrap.append(title,statusBadge);

 const actions=document.createElement('div');actions.className='large-detail-actions';
 const editToggle=document.createElement('button');editToggle.type='button';editToggle.className='inline-edit-toggle';editToggle.textContent='클릭 직접 수정 ON';editToggle.hidden=true;
 const quickPhotoBtn=document.createElement('button');quickPhotoBtn.type='button';quickPhotoBtn.className='secondary inline-quick-photo-btn';quickPhotoBtn.textContent='+ 사진 추가';quickPhotoBtn.hidden=true;
 const close=document.createElement('button');close.type='button';close.className='secondary';close.textContent='닫기 ✕';close.setAttribute('aria-label','상세이미지 미리보기 닫기');
 actions.append(quickPhotoBtn,editToggle,close);
 header.append(titleWrap,actions);

 const viewport=document.createElement('div');viewport.className='large-detail-viewport';
 const sheetBackdrop=document.createElement('div');sheetBackdrop.className='inline-editor-backdrop';sheetBackdrop.hidden=true;
 const sheet=document.createElement('div');sheet.className='inline-editor-sheet';sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');
 sheetBackdrop.append(sheet);

 const fileInput=document.createElement('input');fileInput.type='file';fileInput.accept='image/jpeg,image/png,image/webp';fileInput.hidden=true;

 dialog.append(header,viewport,sheetBackdrop,fileInput);
 document.body.append(dialog);

 let observer;
 let editMode=true;
 let isSmartstoreTemplate=false;
 let inlineDataCache=null;
 let saving=false;
 let pendingScrollTop=null;
 let pendingOpenTarget=null;

 const setStatus=(msg,kind='info')=>{
  if(!msg){statusBadge.hidden=true;statusBadge.textContent='';return;}
  statusBadge.hidden=false;
  statusBadge.dataset.kind=kind;
  statusBadge.textContent=msg;
 };

 const fit=()=>{
  const frame=viewport.querySelector('iframe');if(!frame)return;
  const scale=Math.min(1,viewport.clientWidth/860);if(!scale)return;
  frame.style.width='860px';
  let contentH=Math.ceil(viewport.clientHeight/scale);
  try{
   const docH=frame.contentDocument?.documentElement?.scrollHeight||0;
   if(docH>contentH)contentH=docH+80;
  }catch{}
  frame.style.height=contentH+'px';
  frame.style.transform='scale('+scale+')';
 };

 const closeSheet=()=>{
  sheetBackdrop.hidden=true;
  sheet.replaceChildren();
 };

 const bindEscape=frame=>{
  try{
   frame.contentDocument?.addEventListener('keydown',event=>{
    if(event.key==='Escape'){
     event.preventDefault();
     if(!sheetBackdrop.hidden)closeSheet();
     else dialog.close();
    }
   });
  }catch{}
 };

 async function fetchInlineData(force=false){
  if(inlineDataCache&&!force)return inlineDataCache;
  const r=await fetch('/api/smartstore-inline-data',{cache:'no-store'});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(d.error||'편집 정보를 불러오지 못했습니다.');
  inlineDataCache=d;
  return d;
 }

 async function postInline(endpoint,payload){
  const r=await fetch(endpoint,{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({channel:'smartstore',...payload}),
  });
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(d.error||'저장에 실패했습니다.');
  return d;
 }

 function fileToDataUrl(file){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onerror=()=>reject(Error('사진 파일을 읽지 못했습니다.'));
   reader.onload=()=>{
    const img=new Image();
    img.onerror=()=>resolve(String(reader.result||''));
    img.onload=()=>{
     try{
      const maxW=1400,maxH=2200;
      let w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
      const ratio=Math.min(1,maxW/w,maxH/h);
      const cw=Math.max(1,Math.round(w*ratio)),ch=Math.max(1,Math.round(h*ratio));
      const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,cw,ch);
      ctx.drawImage(img,0,0,cw,ch);
      resolve(canvas.toDataURL('image/jpeg',0.92));
     }catch{resolve(String(reader.result||''));}
    };
    img.src=String(reader.result||'');
   };
   reader.readAsDataURL(file);
  });
 }

 function pickImages({multiple=false}={}){
  return new Promise(resolve=>{
   fileInput.value='';
   fileInput.multiple=multiple;
   const done=()=>{
    const files=[...(fileInput.files||[])];
    fileInput.removeEventListener('change',done);
    resolve(files);
   };
   fileInput.addEventListener('change',done,{once:true});
   fileInput.click();
  });
 }

 function reloadPreviews(syncHeadlineValue){
  inlineDataCache=null;
  pendingScrollTop=viewport.scrollTop;
  const stamp=String(Date.now());
  const updateUrl=(raw)=>{
   try{
    const u=new URL(raw,location.href);
    u.searchParams.set('v',stamp);
    if(syncHeadlineValue!==undefined){
     const fields=JSON.parse(u.searchParams.get('fields')||'{}');
     fields.templateHeadline=syncHeadlineValue;
     u.searchParams.set('fields',JSON.stringify(fields));
    }
    return u.href;
   }catch{return raw;}
  };

  if(syncHeadlineValue!==undefined){
   const hl=document.getElementById('templateHeadline');
   if(hl)hl.value=syncHeadlineValue;
   if(typeof product==='object'&&product){
    product.templateHeadline=syncHeadlineValue;
    product.templateHeadline3=syncHeadlineValue;
   }
   if(typeof rememberProductField==='function'){
    rememberProductField('templateHeadline',syncHeadlineValue);
    rememberProductField('templateHeadline3',syncHeadlineValue);
   }
  }

  const smallFrame=source.querySelector('iframe');
  if(smallFrame){
   const nextSmall=updateUrl(smallFrame.dataset.previewUrl||smallFrame.src);
   smallFrame.dataset.previewUrl=nextSmall;
   smallFrame.src=nextSmall;
  }
  const largeFrame=viewport.querySelector('iframe');
  if(largeFrame){
   const nextLarge=updateUrl(largeFrame.src);
   largeFrame.src=nextLarge;
  }
 }

 function applyEditModeToDoc(doc){
  if(!doc||!doc.body)return;
  doc.documentElement.classList.toggle('inline-edit-active',editMode&&isSmartstoreTemplate);
  editToggle.textContent=editMode?'클릭 직접 수정 ON':'클릭 직접 수정 OFF';
  editToggle.dataset.active=editMode?'true':'false';
  if(isSmartstoreTemplate){
   setStatus(editMode?'문구·사진을 클릭하면 바로 수정됩니다':'미리보기 전용 모드 (클릭 수정 꺼짐)','info');
  }
 }

 function injectInlineStyles(doc){
  if(!doc||doc.getElementById('inlineEditInjectedStyle'))return;
  const st=doc.createElement('style');
  st.id='inlineEditInjectedStyle';
  st.textContent=`
   html.inline-edit-active [data-inline-edit]{
    position:relative;
    cursor:pointer !important;
    transition:outline-color .15s ease, background-color .15s ease;
    border-radius:6px;
   }
   html.inline-edit-active [data-inline-edit]:hover{
    outline:2px dashed #1f6f50 !important;
    outline-offset:4px;
    background-color:rgba(31,111,80,0.06) !important;
   }
   html.inline-edit-active [data-inline-edit="heroPhoto"]:hover,
   html.inline-edit-active [data-inline-edit="colorPhoto"]:hover{
    outline:3px solid #1f6f50 !important;
    outline-offset:-3px;
    filter:brightness(0.95);
   }
   html.inline-edit-active [data-inline-edit]::after{
    content:attr(data-inline-hint);
    position:absolute;
    top:4px;
    right:6px;
    z-index:20;
    padding:3px 9px;
    border-radius:999px;
    background:#173d2e;
    color:#fff;
    font-size:12px;
    font-weight:700;
    line-height:1.4;
    font-family:-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif;
    letter-spacing:0;
    white-space:nowrap;
    opacity:0;
    pointer-events:none;
    box-shadow:0 2px 8px rgba(0,0,0,0.22);
    transition:opacity .12s ease;
   }
   html.inline-edit-active [data-inline-edit]:hover::after{opacity:1;}
   html.inline-edit-active img[data-inline-edit]{display:block;}
   .inline-chip-btn{
    display:none;
    margin-left:10px;
    padding:4px 11px;
    border:1px solid #1f6f50;
    border-radius:999px;
    background:#eef7f3;
    color:#144d37;
    font-size:13px;
    font-weight:700;
    cursor:pointer;
    vertical-align:middle;
    font-family:-apple-system,BlinkMacSystemFont,'Malgun Gothic',sans-serif;
   }
   .inline-chip-btn:hover{background:#1f6f50;color:#fff;}
   html.inline-edit-active .inline-chip-btn{display:inline-flex;align-items:center;gap:4px;}
  `;
  doc.head.append(st);
 }

 function openTextEditor({heading,help,value,placeholder='',multiline=false,resetLabel='',onSave,onReset,extraFields=null,onDelete=null}){
  sheet.replaceChildren();
  const h=document.createElement('h3');h.textContent=heading;
  const p=document.createElement('p');p.className='inline-editor-help';p.textContent=help;
  const form=document.createElement('form');form.className='inline-editor-form';

  let primaryInput,secondaryInput;
  if(extraFields){
   const l1=document.createElement('label');l1.textContent=extraFields.titleLabel||'제목';
   primaryInput=document.createElement('input');primaryInput.type='text';primaryInput.value=extraFields.title||'';primaryInput.maxLength=60;primaryInput.required=true;
   l1.append(primaryInput);
   const l2=document.createElement('label');l2.textContent=extraFields.descLabel||'설명';
   secondaryInput=document.createElement('textarea');secondaryInput.rows=3;secondaryInput.value=extraFields.description||'';secondaryInput.maxLength=180;
   l2.append(secondaryInput);
   form.append(l1,l2);
  }else if(multiline){
   primaryInput=document.createElement('textarea');primaryInput.rows=8;primaryInput.value=value||'';primaryInput.placeholder=placeholder;
   form.append(primaryInput);
  }else{
   primaryInput=document.createElement('textarea');primaryInput.rows=3;primaryInput.value=value||'';primaryInput.placeholder=placeholder;primaryInput.maxLength=120;
   form.append(primaryInput);
  }

  const err=document.createElement('p');err.className='inline-editor-error';err.hidden=true;
  const bar=document.createElement('div');bar.className='inline-editor-bar';
  const saveBtn=document.createElement('button');saveBtn.type='submit';saveBtn.textContent='저장 후 바로 반영';
  const cancelBtn=document.createElement('button');cancelBtn.type='button';cancelBtn.className='secondary';cancelBtn.textContent='취소';
  cancelBtn.onclick=closeSheet;
  bar.append(saveBtn);

  if(resetLabel&&onReset){
   const resetBtn=document.createElement('button');resetBtn.type='button';resetBtn.className='secondary';resetBtn.textContent=resetLabel;
   resetBtn.onclick=async()=>{
    if(saving)return;
    saving=true;saveBtn.disabled=true;resetBtn.disabled=true;err.hidden=true;
    try{await onReset();closeSheet();}
    catch(e){err.textContent=e.message;err.hidden=false;}
    finally{saving=false;saveBtn.disabled=false;resetBtn.disabled=false;}
   };
   bar.append(resetBtn);
  }
  if(onDelete){
   const delBtn=document.createElement('button');delBtn.type='button';delBtn.className='secondary inline-danger-btn';delBtn.textContent='이 항목 삭제';
   delBtn.onclick=async()=>{
    if(saving)return;
    saving=true;saveBtn.disabled=true;delBtn.disabled=true;err.hidden=true;
    try{await onDelete();closeSheet();}
    catch(e){err.textContent=e.message;err.hidden=false;}
    finally{saving=false;saveBtn.disabled=false;delBtn.disabled=false;}
   };
   bar.append(delBtn);
  }
  bar.append(cancelBtn);
  form.append(err,bar);

  form.onsubmit=async(ev)=>{
   ev.preventDefault();
   if(saving)return;
   saving=true;saveBtn.disabled=true;err.hidden=true;
   try{
    if(extraFields)await onSave({title:primaryInput.value,description:secondaryInput.value});
    else await onSave(primaryInput.value);
    closeSheet();
   }catch(e){
    err.textContent=e.message;err.hidden=false;
   }finally{
    saving=false;saveBtn.disabled=false;
   }
  };
  primaryInput.addEventListener('keydown',ev=>{
   if((ev.ctrlKey||ev.metaKey)&&ev.key==='Enter'){ev.preventDefault();form.requestSubmit();}
  });

  sheet.append(h,p,form);
  sheetBackdrop.hidden=false;
  primaryInput.focus();
 }

 function openPhotoActionSheet({heading,help,imgSrc,actionsList}){
  sheet.replaceChildren();
  const h=document.createElement('h3');h.textContent=heading;
  const p=document.createElement('p');p.className='inline-editor-help';p.textContent=help;
  const previewWrap=document.createElement('div');previewWrap.className='inline-photo-thumb-wrap';
  if(imgSrc){
   const thumb=document.createElement('img');thumb.src=imgSrc;thumb.alt='선택한 사진';thumb.className='inline-photo-thumb';
   previewWrap.append(thumb);
  }
  const err=document.createElement('p');err.className='inline-editor-error';err.hidden=true;
  const bar=document.createElement('div');bar.className='inline-editor-bar inline-photo-actions';
  for(const act of actionsList){
   const b=document.createElement('button');
   b.type='button';
   b.className=act.className||'secondary';
   b.textContent=act.label;
   if(act.disabled)b.disabled=true;
   b.onclick=async()=>{
    if(saving)return;
    saving=true;err.hidden=true;
    for(const btn of bar.querySelectorAll('button'))btn.disabled=true;
    try{await act.run();closeSheet();}
    catch(e){
     err.textContent=e.message;err.hidden=false;
     for(const btn of bar.querySelectorAll('button'))btn.disabled=false;
    }finally{saving=false;}
   };
   bar.append(b);
  }
  const cancelBtn=document.createElement('button');cancelBtn.type='button';cancelBtn.className='secondary';cancelBtn.textContent='닫기';
  cancelBtn.onclick=closeSheet;
  bar.append(cancelBtn);
  sheet.append(h,p,previewWrap,err,bar);
  sheetBackdrop.hidden=false;
 }

 async function openQuickAddPhoto(defaultColor=''){
  try{
   const data=await fetchInlineData(true);
   const colors=Array.isArray(data.colors)?data.colors:[];
   sheet.replaceChildren();
   const h=document.createElement('h3');h.textContent='상세페이지 사진 추가 · 교체';
   const p=document.createElement('p');p.className='inline-editor-help';p.textContent='사진을 넣을 위치를 고른 뒤 PC에서 이미지(JPG/PNG/WebP)를 선택하세요. 색상별 최대 4장까지 자동 배치됩니다.';
   const form=document.createElement('form');form.className='inline-editor-form';
   const label=document.createElement('label');label.textContent='사진 넣을 위치';
   const sel=document.createElement('select');
   const heroOpt=document.createElement('option');heroOpt.value='__HERO__';heroOpt.textContent='대표 히어로 사진 교체 (최상단 1장)';
   sel.append(heroOpt);
   for(const c of colors){
    const count=(data.colorImages?.[c]||[]).length;
    const opt=document.createElement('option');
    opt.value=c;
    opt.textContent=`색상 [${c}] 사진 추가 (현재 ${count}/4장)`;
    if(defaultColor&&c===defaultColor)opt.selected=true;
    sel.append(opt);
   }
   if(!defaultColor&&colors.length)sel.value=colors[0];
   label.append(sel);
   const err=document.createElement('p');err.className='inline-editor-error';err.hidden=true;
   const bar=document.createElement('div');bar.className='inline-editor-bar';
   const pickBtn=document.createElement('button');pickBtn.type='submit';pickBtn.textContent='PC에서 사진 선택';
   const cancelBtn=document.createElement('button');cancelBtn.type='button';cancelBtn.className='secondary';cancelBtn.textContent='취소';
   cancelBtn.onclick=closeSheet;
   bar.append(pickBtn,cancelBtn);
   form.append(label,err,bar);
   form.onsubmit=async(ev)=>{
    ev.preventDefault();
    if(saving)return;
    const target=sel.value;
    const isHero=target==='__HERO__';
    const files=await pickImages({multiple:!isHero});
    if(!files.length)return;
    saving=true;pickBtn.disabled=true;err.hidden=true;
    setStatus('사진 처리 및 저장 중…','busy');
    try{
     if(isHero){
      const dataUrl=await fileToDataUrl(files[0]);
      await postInline('/api/smartstore-inline-photo',{style:data.style,action:'replace-hero',dataUrl});
      setStatus('대표 사진 교체 완료 · 업로드 자동 반영','ok');
     }else{
      const dataUrls=[];
      for(const f of files.slice(0,4))dataUrls.push(await fileToDataUrl(f));
      await postInline('/api/smartstore-inline-photo',{style:data.style,action:'add-color-photo',color:target,dataUrls});
      setStatus(`${target} 사진 추가 완료 · 업로드 자동 반영`,'ok');
     }
     closeSheet();
     reloadPreviews();
    }catch(e){
     err.textContent=e.message;err.hidden=false;
     setStatus(e.message,'error');
    }finally{saving=false;pickBtn.disabled=false;}
   };
   sheet.append(h,p,form);
   sheetBackdrop.hidden=false;
  }catch(e){setStatus(e.message,'error');}
 }

 async function handleInlineClick(el,doc){
  const kind=el.getAttribute('data-inline-edit');
  if(!kind)return;
  try{
   const data=await fetchInlineData(true);
   if(kind==='headline'){
    openTextEditor({
     heading:'상품명 · 메인 제목 수정',
     help:'상세페이지 최상단 제목을 바로 고칩니다. (줄바꿈 가능 · 최대 120자 · 실제 업로드에 그대로 반영)',
     value:data.headline||data.defaultHeadline||'',
     placeholder:data.defaultHeadline||'메인 제목 입력',
     resetLabel:'기본 상품명으로 복원',
     onSave:async(val)=>{
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'headline',value:val});
      setStatus('상품명/제목 저장 완료','ok');
      reloadPreviews(val);
     },
     onReset:async()=>{
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'headline',value:''});
      setStatus('기본 상품명으로 복원됨','ok');
      reloadPreviews('');
     },
    });
    return;
   }

   if(kind==='seoTop'){
    openTextEditor({
     heading:'상단 소개 · 부제 문구 수정',
     help:'오타를 고치거나 원하는 문장으로 바로 수정하세요. 비우고 저장하면 자동 생성 문구로 돌아갑니다.',
     value:data.seoTopText||'',
     multiline:true,
     resetLabel:'자동 문구로 복원',
     onSave:async(val)=>{
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'seoTop',value:val});
      setStatus('상단 문구 저장 완료','ok');
      reloadPreviews();
     },
     onReset:async()=>{
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'seoTop',value:''});
      setStatus('상단 문구 자동 복원됨','ok');
      reloadPreviews();
     },
    });
    return;
   }

   if(kind==='seoBottom'){
    openTextEditor({
     heading:'하단 FAQ · 안내 문구 수정',
     help:'자주 묻는 질문과 하단 안내 문구의 오타·내용을 직접 수정하세요.',
     value:data.seoBottomText||'',
     multiline:true,
     resetLabel:'자동 문구로 복원',
     onSave:async(val)=>{
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'seoBottom',value:val});
      setStatus('하단 문구 저장 완료','ok');
      reloadPreviews();
     },
     onReset:async()=>{
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'seoBottom',value:''});
      setStatus('하단 문구 자동 복원됨','ok');
      reloadPreviews();
     },
    });
    return;
   }

   if(kind==='sellingPoint'){
    const idx=Number(el.getAttribute('data-point-index'));
    const domQuotes=[...doc.querySelectorAll('[data-inline-edit="sellingPoint"]')];
    const basePoints=domQuotes.map((q,i)=>{
     const saved=data.sellingPoints?.[i];
     const rawStrong=(q.querySelector('strong')?.textContent||'').replace(/^\d{2}\.\s*/,'').trim();
     const rawSpan=(q.querySelector('span')?.textContent||'').trim();
     return {
      title:rawStrong||saved?.title||'',
      description:rawSpan||saved?.description||'',
      evidence:saved?.evidence||rawSpan||rawStrong,
     };
    });
    const cur=basePoints[idx]||{title:'',description:''};
    openTextEditor({
     heading:`핵심 소구점 ${String(idx+1).padStart(2,'0')} 수정`,
     help:'제목이나 설명의 오타를 고치거나 문구를 자유롭게 다듬으세요.',
     extraFields:{titleLabel:'소구점 제목',descLabel:'소구점 설명',title:cur.title,description:cur.description},
     onSave:async({title:nextTitle,description:nextDesc})=>{
      basePoints[idx]={title:nextTitle.trim(),description:nextDesc.trim(),evidence:nextDesc.trim()||nextTitle.trim()};
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'sellingPoints',points:basePoints});
      setStatus('핵심 소구점 저장 완료','ok');
      reloadPreviews();
     },
     onDelete:async()=>{
      basePoints.splice(idx,1);
      await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'sellingPoints',points:basePoints});
      setStatus('핵심 소구점 삭제 완료','ok');
      reloadPreviews();
     },
    });
    return;
   }

   if(kind==='heroPhoto'){
    const imgEl=el.querySelector('img');
    openPhotoActionSheet({
     heading:'대표 히어로 사진 수정',
     help:'상세페이지 최상단 대표 사진을 PC의 다른 사진으로 교체할 수 있습니다.',
     imgSrc:imgEl?.src||'',
     actionsList:[
      {
       label:'새 사진으로 교체',
       className:'primary-inline-btn',
       run:async()=>{
        const files=await pickImages({multiple:false});
        if(!files.length)return;
        setStatus('대표 사진 교체 중…','busy');
        const dataUrl=await fileToDataUrl(files[0]);
        await postInline('/api/smartstore-inline-photo',{style:data.style,action:'replace-hero',dataUrl});
        setStatus('대표 사진 교체 완료','ok');
        reloadPreviews();
       },
      },
     ],
    });
    return;
   }

   if(kind==='colorGroup'){
    const color=el.getAttribute('data-color')||'';
    await openQuickAddPhoto(color);
    return;
   }

   if(kind==='colorPhoto'){
    const color=el.getAttribute('data-color')||'';
    const index=Number(el.getAttribute('data-photo-index'));
    const list=Array.isArray(data.colorImages?.[color])?data.colorImages[color]:[];
    const imgSrc=el.tagName==='IMG'?el.src:(el.querySelector('img')?.src||'');
    openPhotoActionSheet({
     heading:`${color} · ${index+1}번 사진 편집 (총 ${list.length}장)`,
     help:'사진 교체, 순서 이동, 삭제 또는 같은 색상에 새 사진 추가를 바로 할 수 있습니다.',
     imgSrc,
     actionsList:[
      {
       label:'사진 교체',
       className:'primary-inline-btn',
       run:async()=>{
        const files=await pickImages({multiple:false});
        if(!files.length)return;
        setStatus('사진 교체 중…','busy');
        const dataUrl=await fileToDataUrl(files[0]);
        await postInline('/api/smartstore-inline-photo',{style:data.style,action:'replace-color-photo',color,index,dataUrl});
        setStatus(`${color} 사진 교체 완료`,'ok');
        reloadPreviews();
       },
      },
      {
       label:'+ 이 색상에 추가',
       disabled:list.length>=4,
       run:async()=>{
        const files=await pickImages({multiple:true});
        if(!files.length)return;
        setStatus('사진 추가 중…','busy');
        const dataUrls=[];
        for(const f of files.slice(0,Math.max(1,4-list.length)))dataUrls.push(await fileToDataUrl(f));
        await postInline('/api/smartstore-inline-photo',{style:data.style,action:'add-color-photo',color,dataUrls});
        setStatus(`${color} 사진 추가 완료`,'ok');
        reloadPreviews();
       },
      },
      {
       label:'← 앞으로',
       disabled:index<=0,
       run:async()=>{
        await postInline('/api/smartstore-inline-photo',{style:data.style,action:'move-color-photo',color,index,delta:-1});
        setStatus('사진 순서 이동 완료','ok');
        reloadPreviews();
       },
      },
      {
       label:'→ 뒤로',
       disabled:index>=list.length-1,
       run:async()=>{
        await postInline('/api/smartstore-inline-photo',{style:data.style,action:'move-color-photo',color,index,delta:1});
        setStatus('사진 순서 이동 완료','ok');
        reloadPreviews();
       },
      },
      {
       label:'사진 삭제',
       className:'secondary inline-danger-btn',
       run:async()=>{
        await postInline('/api/smartstore-inline-photo',{style:data.style,action:'delete-color-photo',color,index});
        setStatus(`${color} 사진 삭제 완료`,'ok');
        reloadPreviews();
       },
      },
     ],
    });
   }
  }catch(e){
   setStatus(e.message,'error');
  }
 }

 function enhanceLargeFrame(frame){
  let doc;
  try{doc=frame.contentDocument;}catch{return;}
  if(!doc||!doc.body)return;
  isSmartstoreTemplate=Boolean(doc.querySelector('[data-smartstore-template="3"]'));
  editToggle.hidden=!isSmartstoreTemplate;
  quickPhotoBtn.hidden=!isSmartstoreTemplate;
  if(!isSmartstoreTemplate){setStatus('');return;}

  injectInlineStyles(doc);
  const hintMap={
   headline:'클릭 · 상품명/제목 수정',
   seoTop:'클릭 · 상단 문구 수정',
   heroPhoto:'클릭 · 대표 사진 교체',
   sellingPoint:'클릭 · 소구점 수정/삭제',
   colorGroup:'클릭 · 이 색상에 사진 추가',
   colorPhoto:'클릭 · 사진 교체/순서/삭제',
   seoBottom:'클릭 · 하단 안내/FAQ 수정',
  };
  for(const el of doc.querySelectorAll('[data-inline-edit]')){
   const k=el.getAttribute('data-inline-edit');
   if(hintMap[k])el.setAttribute('data-inline-hint',hintMap[k]);
  }

  // 핵심 소구점 섹션에 [+ 소구점 추가] 칩 버튼 추가
  const spSec=doc.querySelector('[data-inline-section="sellingPoints"] .se-h2');
  if(spSec&&!spSec.querySelector('.inline-chip-btn')){
   const addSp=doc.createElement('button');
   addSp.type='button';addSp.className='inline-chip-btn';addSp.textContent='+ 소구점 추가';
   addSp.onclick=async(ev)=>{
    ev.preventDefault();ev.stopPropagation();
    try{
     const data=await fetchInlineData(true);
     const domQuotes=[...doc.querySelectorAll('[data-inline-edit="sellingPoint"]')];
     const basePoints=domQuotes.map((q,i)=>({
      title:(q.querySelector('strong')?.textContent||'').replace(/^\d{2}\.\s*/,'').trim(),
      description:(q.querySelector('span')?.textContent||'').trim(),
      evidence:data.sellingPoints?.[i]?.evidence||'',
     }));
     openTextEditor({
      heading:'핵심 소구점 추가',
      help:'새로 추가할 핵심 포인트의 제목과 설명을 입력하세요.',
      extraFields:{titleLabel:'소구점 제목',descLabel:'소구점 설명',title:'',description:''},
      onSave:async({title:nextTitle,description:nextDesc})=>{
       basePoints.push({title:nextTitle.trim(),description:nextDesc.trim(),evidence:nextDesc.trim()||nextTitle.trim()});
       await postInline('/api/smartstore-inline-edit',{style:data.style,kind:'sellingPoints',points:basePoints});
       setStatus('핵심 소구점 추가 완료','ok');
       reloadPreviews();
      },
     });
    }catch(e){setStatus(e.message,'error');}
   };
   spSec.append(addSp);
  }

  // 각 색상 제목 옆에 [+ 사진 추가] 칩 버튼 추가
  for(const grp of doc.querySelectorAll('[data-inline-edit="colorGroup"]')){
   const pEl=grp.querySelector('p');
   if(!pEl||pEl.querySelector('.inline-chip-btn'))continue;
   const color=grp.getAttribute('data-color')||'';
   const count=Number(grp.getAttribute('data-photo-count')||0);
   const addBtn=doc.createElement('button');
   addBtn.type='button';addBtn.className='inline-chip-btn';
   addBtn.textContent=count>=4?`사진 ${count}/4장`:`+ 사진 추가 (${count}/4)`;
   addBtn.onclick=(ev)=>{ev.preventDefault();ev.stopPropagation();openQuickAddPhoto(color);};
   pEl.append(addBtn);
  }

  doc.addEventListener('click',ev=>{
   if(!editMode||!isSmartstoreTemplate)return;
   if(ev.target.closest('label[for="nativeCrawlerToggle"], .native-meta-bar, .inline-chip-btn'))return;
   const target=ev.target.closest('[data-inline-edit]');
   if(!target)return;
   ev.preventDefault();
   ev.stopPropagation();
   handleInlineClick(target,doc);
  });

  applyEditModeToDoc(doc);
  fit();
  if(pendingScrollTop!==null){
   const y=pendingScrollTop;pendingScrollTop=null;
   requestAnimationFrame(()=>{viewport.scrollTop=y;});
  }
  if(pendingOpenTarget){
   const spec=pendingOpenTarget;pendingOpenTarget=null;
   const match=findMatchingInlineTarget(doc,spec);
   if(match){
    requestAnimationFrame(()=>{
     try{match.scrollIntoView({block:'center'});}catch{}
     handleInlineClick(match,doc);
    });
   }
  }
 }

 function findMatchingInlineTarget(doc,spec){
  if(!spec?.kind)return null;
  if(spec.kind==='sellingPoint')return doc.querySelector(`[data-inline-edit="sellingPoint"][data-point-index="${CSS.escape(String(spec.pointIndex??''))}"]`);
  if(spec.kind==='colorPhoto')return doc.querySelector(`[data-inline-edit="colorPhoto"][data-color="${CSS.escape(spec.color||'')}"]`+(spec.photoIndex!==undefined?`[data-photo-index="${CSS.escape(String(spec.photoIndex))}"]`:''));
  if(spec.kind==='colorGroup')return doc.querySelector(`[data-inline-edit="colorGroup"][data-color="${CSS.escape(spec.color||'')}"]`);
  return doc.querySelector(`[data-inline-edit="${CSS.escape(spec.kind)}"]`);
 }

 editToggle.onclick=()=>{
  editMode=!editMode;
  const frame=viewport.querySelector('iframe');
  try{if(frame?.contentDocument)applyEditModeToDoc(frame.contentDocument);}catch{}
 };
 quickPhotoBtn.onclick=()=>openQuickAddPhoto();
 sheetBackdrop.addEventListener('click',ev=>{if(ev.target===sheetBackdrop)closeSheet();});

 function open(){
  if(dialog.open||!source.children.length)return;
  viewport.replaceChildren();closeSheet();isSmartstoreTemplate=false;editToggle.hidden=true;quickPhotoBtn.hidden=true;setStatus('');
  const frame=source.querySelector('iframe');
  if(frame){
   const large=document.createElement('iframe');
   large.title='확대된 상세이미지 미리보기';
   large.className='large-detail-frame';
   large.allow='autoplay; fullscreen; picture-in-picture';
   large.src=frame.dataset.previewUrl||frame.src;
   large.onload=()=>{
    bindEscape(large);
    if(typeof applyTemplateHeadlinePreview==='function')applyTemplateHeadlinePreview();
    enhanceLargeFrame(large);
   };
   viewport.append(large);
  }else{
   for(const child of source.children){
    const clone=child.cloneNode(true);clone.removeAttribute('id');
    for(const image of [clone,...clone.querySelectorAll('img')])if(image.tagName==='IMG')image.loading='eager';
    viewport.append(clone);
   }
  }
  dialog.showModal();close.focus();fit();
  observer=new ResizeObserver(fit);observer.observe(viewport);
 }

 button.onclick=open;
 close.onclick=()=>dialog.close();
 dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
 });
 dialog.addEventListener('cancel',ev=>{
  if(!sheetBackdrop.hidden){ev.preventDefault();closeSheet();}
 });
 dialog.addEventListener('close',()=>{
  closeSheet();
  observer?.disconnect();
  viewport.replaceChildren();
  button.focus({preventScroll:true});
 });
 source.addEventListener('click',event=>{if(event.target.closest('img'))open();});
 source.addEventListener('keydown',event=>{if(event.target===source&&(event.key==='Enter'||event.key===' ')){event.preventDefault();open();}});

 const bound=new WeakSet();
 function bindFrames(){
  for(const frame of source.querySelectorAll('iframe')){
   if(bound.has(frame))continue;bound.add(frame);
   const bind=()=>{
    try{
     const doc=frame.contentDocument;if(!doc)return;
     doc.addEventListener('click',event=>{
      const inlineEl=event.target.closest('[data-inline-edit]');
      if(inlineEl){
       event.preventDefault();
       pendingOpenTarget={
        kind:inlineEl.getAttribute('data-inline-edit'),
        pointIndex:inlineEl.getAttribute('data-point-index')??undefined,
        color:inlineEl.getAttribute('data-color')??undefined,
        photoIndex:inlineEl.getAttribute('data-photo-index')??undefined,
       };
       open();
       return;
      }
      if(event.target.closest('img')){event.preventDefault();open();}
     });
     for(const image of doc.images)image.style.cursor='zoom-in';
     for(const el of doc.querySelectorAll('[data-inline-edit]'))el.style.cursor='pointer';
    }catch{}
   };
   frame.addEventListener('load',bind);bind();
  }
 }
 new MutationObserver(()=>{if(!dialog.open)bindFrames();else bindFrames();}).observe(source,{childList:true});
 bindFrames();
})();
