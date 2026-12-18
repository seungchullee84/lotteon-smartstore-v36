import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {createWorker} from 'tesseract.js';
import {photoDigest} from './smartstore-photo-files.mjs';
import {photoReviewChips} from './smartstore-photo-review-chips.mjs';
import {garmentKind,resolveDraftPhotoColor,refineNeutralDraftColors} from './smartstore-local-photo-policy.mjs';
import {careLabelText} from './smartstore-care-label-text.mjs';

// A quick, explicitly unconfirmed color suggestion, never a garment segmentation
// or a human review. Original pixels, mappings and seller uploads are untouched.
export const FAST_PHOTO_VERSION='thumbnail-color-label-v3';

function rgbToLab(r,g,b){
 const lin=v=>{const s=v/255;return s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4;};
 const rl=lin(r),gl=lin(g),bl=lin(b);
 const x=(rl*0.4124564+gl*0.3575761+bl*0.1804375)/0.95047;
 const y=(rl*0.2126729+gl*0.7151522+bl*0.0721750);
 const z=(rl*0.0193339+gl*0.1191920+bl*0.9503041)/1.08883;
 const f=t=>t>0.008856?Math.cbrt(t):7.787*t+16/116;
 const fx=f(x),fy=f(y),fz=f(z);
 return [116*fy-16,500*(fx-fy),200*(fy-fz)];
}

function labDistance(q,ref){
 const a=rgbToLab(q[0][1],q[1][1],q[2][1]);
 const b=rgbToLab(ref[0][1],ref[1][1],ref[2][1]);
 // Reduce L weight slightly because shop warm lighting shifts brightness more than hue.
 return Math.hypot((a[0]-b[0])*0.72,a[1]-b[1],a[2]-b[2]);
}

function isDenseTextDocument(text){
 const cleaned=String(text||'').replace(/\s+/g,'');
 const meaningful=(cleaned.match(/[가-힣A-Za-z0-9]/g)||[]).length;
 return meaningful>=35;
}

export async function inspectPhotoThumbnail(bytes,kind){
 const {data,info}=await sharp(bytes).rotate().resize({width:320,height:480,fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const gray=Uint8Array.from({length:info.width*info.height},(_,i)=>Math.round((data[i*3]+data[i*3+1]+data[i*3+2])/3));
 let ink=0,textRows=0;const inkX=[],inkY=[];
 for(let y=2;y<info.height-2;y++){let row=0;for(let x=2;x<info.width-2;x++){const i=y*info.width+x,v=gray[i];if(Math.max(gray[i-2],gray[i+2])-v>45&&Math.max(gray[i-info.width*2],gray[i+info.width*2])-v>30){row++;inkX.push(x);inkY.push(y);}}ink+=row;if(row>=5)textRows++;}
 const textCandidate=ink/gray.length>=.012&&textRows>=40;
 const values=[[],[],[]],top=kind==='upper'?.22:.35,bottom=kind==='upper'?.5:.72;
 for(let y=Math.floor(info.height*top);y<info.height*bottom;y++)for(let x=Math.floor(info.width*.32);x<info.width*.68;x++)for(let c=0;c<3;c++)values[c].push(data[(y*info.width+x)*3+c]);
 const quantiles=values.map(v=>{v.sort((a,b)=>a-b);return [.2,.5,.8].map(q=>v[Math.floor(q*v.length)]);});
 const span=(v,size)=>{v.sort((a,b)=>a-b);return [Math.max(0,(v[Math.floor(v.length*.02)]-6)/size),Math.min(1,(v[Math.floor(v.length*.98)]+6)/size)];};
 return {textCandidate,quantiles,inkRatio:ink/gray.length,textRows,textBounds:textCandidate?{x:span(inkX,info.width),y:span(inkY,info.height)}:null};
}

function pickBestLabColor(quantiles,colors,references){
 if(!quantiles||!colors.length)return null;
 const ranked=colors.map((color,i)=>({color,distance:references[i]?.quantiles?labDistance(quantiles,references[i].quantiles):Infinity})).sort((a,b)=>a.distance-b.distance);
 if(!ranked[0]||!Number.isFinite(ranked[0].distance))return null;
 const gap=ranked[1]&&Number.isFinite(ranked[1].distance)?ranked[1].distance-ranked[0].distance:99;
 return {color:ranked[0].color,distance:ranked[0].distance,gap};
}

export async function classifyFastPhotoDraft(product,photos,{dataRoot,folder,signal,log=()=>{},recognizePhoto}={}){
 signal?.throwIfAborted();
 const started=performance.now(),kind=garmentKind(product),chips=await photoReviewChips(product,folder);
 const references=product.colors.map(color=>({quantiles:chips[color]?.color?.match(/^#([a-f\d]{6})$/i)?.[1]?.match(/../g).map(v=>{const n=parseInt(v,16);return [n,n,n];})}));
 const root=path.join(dataRoot,'smartstore-photo-fast-cache');await mkdir(root,{recursive:true});
 const chipHashes=product.colors.map(color=>chips[color]?.image?createHash('sha256').update(chips[color].image).digest('hex'):null);
 const identity=JSON.stringify([FAST_PHOTO_VERSION,product.style,product.sourceUrl,product.colors,kind,references,chipHashes]);
 const results=[],samples=[];let worker,ocrCount=0,reused=0;
 const recognize=recognizePhoto||(async(bytes,sample)=>{
  if(!worker){
   worker=await createWorker('kor+eng');signal?.throwIfAborted();
   await worker.setParameters({tessedit_pageseg_mode:'6'});
  }
  const resized=await sharp(bytes).rotate().resize({width:1000,height:1400,fit:'inside',withoutEnlargement:true}).toBuffer(),meta=await sharp(resized).metadata(),{x,y}=sample.textBounds;
  const left=Math.floor(x[0]*meta.width),top=Math.floor(y[0]*meta.height),width=Math.max(1,Math.ceil(x[1]*meta.width)-left),height=Math.max(1,Math.ceil(y[1]*meta.height)-top);
  const input=await sharp(resized).extract({left,top,width,height}).greyscale().blur(.7).normalize().toBuffer();
  return (await worker.recognize(input)).data.text;
 });
 const abort=()=>{void worker?.terminate().catch(()=>{});};signal?.addEventListener('abort',abort,{once:true});
 try{
  // 1단계: 캐시 조회 및 sharp 썸네일 색상 분석을 동시성 4 병렬 실행 (원본 촬영 순서 보존)
  const prepared=new Array(photos.length);
  let nextIdx=0;
  const concurrency=Math.min(4,Math.max(1,photos.length));
  await Promise.all(Array.from({length:concurrency},async()=>{
   while(nextIdx<photos.length){
    const idx=nextIdx++;
    signal?.throwIfAborted();
    const photo=photos[idx];
    const digest=photoDigest(photo.bytes),key=createHash('sha256').update(identity).update(digest).digest('hex'),file=path.join(root,key+'.json');
    let record;try{record=JSON.parse(await readFile(file,'utf8'));if(record.version!==FAST_PHOTO_VERSION||record.hash!==digest)record=null;}catch(e){if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;}
    if(record){prepared[idx]={photo,digest,file,record,cached:true};continue;}
    const sample=await inspectPhotoThumbnail(photo.bytes,kind);
    prepared[idx]={photo,digest,file,sample,cached:false};
   }
  }));

  // 2단계: 원래 촬영 순서대로 케어라벨 의심 컷만 공유 OCR 처리 후 결과 조립
  for(const item of prepared){
   signal?.throwIfAborted();
   const {photo,digest,file}=item;
   let record=item.record;
   if(item.cached)reused++;
   else{
    const sample=item.sample;let label=false,text='',ocrFailed=false,denseDoc=false;
    if(sample.textCandidate){
     try{
      ocrCount++;
      text=await recognize(photo.bytes,sample);
      label=careLabelText(text);
      denseDoc=!label&&isDenseTextDocument(text);
     }catch(e){signal?.throwIfAborted();ocrFailed=true;log('라벨 자동 구분 확인 필요 · '+photo.name);}
    }
    // Only skip color when confirmed care-label or dense text document.
    // Fabric textures/strings/zippers that trigger edge-density must still get color matching.
    const skipColor=label||denseDoc||(sample.textCandidate&&ocrFailed);
    let colorResult=skipColor?null:resolveDraftPhotoColor({quantiles:sample.quantiles},product.colors,references);
    const labPick=skipColor?null:pickBestLabColor(sample.quantiles,product.colors,references);
    if(!skipColor&&labPick&&(!colorResult?.color||(!colorResult.supported&&labPick.gap>=6&&labPick.distance<=28))){
     colorResult={supported:labPick.gap>=6&&labPick.distance<=24,color:labPick.color,distance:labPick.distance,basis:'CIELAB 지각 색공간과 공식 색상칩 비교 · 자동 추정'};
    }
    const lowConfidence=!label&&(!!denseDoc||!colorResult?.color||(labPick&&labPick.gap<4.5));
    record={version:FAST_PHOTO_VERSION,hash:digest,color:colorResult?.color||'',careLabel:label,needsReview:!label,lowConfidence,quantiles:skipColor?null:sample.quantiles,evidence:label?{basis:'사진의 제조·혼용·취급 문구 확인',text}:{basis:colorResult?.basis||'축소 사진 중앙 표본과 현재 공식 색상칩 비교 · 자동 추정',textCandidate:sample.textCandidate,denseDoc,labGap:labPick?Number(labPick.gap.toFixed(1)):null},elapsedMs:Math.round(performance.now()-started)};
    if(!ocrFailed){const temp=file+'.'+randomUUID()+'.tmp';await writeFile(temp,JSON.stringify(record));signal?.throwIfAborted();await rename(temp,file);}
   }
   results.push({...photo,color:record.color,role:record.careLabel?'care-label':'detail',automatic:true,needsReview:record.needsReview,lowConfidence:!!record.lowConfidence,evidence:record.evidence});samples.push({index:results.length-1,quantiles:record.quantiles,colorResult:{color:record.color}});
   log('사진 대조 '+results.length+'/'+photos.length+' · '+photo.name+(record.careLabel?' · 케어라벨 자동 구분':''));
  }
 }finally{signal?.removeEventListener('abort',abort);await worker?.terminate().catch(()=>{});}
 // Compare neutral shades within this batch only. Never transfer a style's
 // lighting correction to another style, and never mark this as reviewed.
 const neutral=product.colors.map((color,i)=>({color,reference:references[i]})).filter(r=>/블랙|검정|그레이|차콜|화이트/.test(r.color));
 const neutralRows=samples.filter(r=>r.quantiles&&neutral.some(n=>n.color===r.colorResult.color));
 refineNeutralDraftColors(neutralRows,neutral.map(r=>r.color),neutral.map(r=>r.reference));
 for(const row of neutralRows)if(row.colorResult.basis){results[row.index].color=row.colorResult.color;results[row.index].evidence={...results[row.index].evidence,brightnessBasis:row.colorResult.basis};}

 // Continuity smoothing for detail close-ups sandwiched between two identical-color shots in capture order.
 for(let i=1;i<results.length-1;i++){
  const cur=results[i],prev=results[i-1],next=results[i+1];
  if(cur.role==='care-label'||prev.role==='care-label'||next.role==='care-label')continue;
  if(!prev.color||prev.color!==next.color)continue;
  if(!cur.color||(cur.lowConfidence&&cur.color!==prev.color)){
   cur.color=prev.color;
   cur.evidence={...cur.evidence,continuityBasis:'연속 촬영 인접 컷과 동일 색상 추정 보정'};
  }
 }

 signal?.throwIfAborted();log('빠른 사진 초안 · '+photos.length+'장 · '+((performance.now()-started)/1000).toFixed(2)+'초 · 라벨 문구 확인 '+ocrCount+'장 · 재사용 '+reused+'장');
 return results;
}
