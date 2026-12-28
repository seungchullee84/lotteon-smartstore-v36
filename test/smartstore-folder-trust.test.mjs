import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,unlink} from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import sharp from 'sharp';
import {createHash} from 'node:crypto';
import {prepareSmartstoreAuto} from '../smartstore-auto-prepare.mjs';
import {prepareSmartstoreDetail} from '../smartstore-detail-files.mjs';
import {prepareListingImages} from '../smartstore-listing-images.mjs';
import {buildSmartstoreDetail} from '../smartstore-detail.mjs';
import {careLabelText} from '../smartstore-folder-trust.mjs';
import {readPhotoMappings,savePhotoMappings} from '../smartstore-photo-mapping-cache.mjs';
import {listingPreview} from '../smartstore-listing-images.mjs';
import {saveMainSelection} from '../smartstore-main-selection.mjs';
test('품번 폴더를 API 없이 신뢰하되 미매칭 사진도 색상명 없이 자동 연결하고 라벨을 분리한다',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'trusted-folder-'));try{
  const folder=path.join(root,'collected'),pictures=path.join(root,'photos'),dataRoot=path.join(root,'data');await mkdir(folder);await mkdir(pictures);
  const product={style:'326931',rawName:'여성 경량 하프집업',name:'여성 경량 하프집업 326931',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=trusted',colors:['01그레이','02브라운'],images:{detail:'https://www.giordano.co.kr/detail.jpg'}};
  await writeFile(path.join(folder,'smartstore-official.html'),'<body>STYLE. 05326931<div class="prd_detail_content_gio">가벼운 하프집업 상품입니다.</div></body>');
  const bytes=await Promise.all(['#abc','#def','#123'].map(background=>sharp({create:{width:80,height:100,channels:3,background}}).jpeg().toBuffer()));
  for(const [i,name]of ['1.jpg','20261025_001.jpg','20261025_002.jpg'].entries())await writeFile(path.join(pictures,name),bytes[i]);await writeFile(path.join(folder,'detail.jpg'),bytes[0]);
  await saveMainSelection(product,{name:'1.jpg',bytes:bytes[0]},dataRoot);
  const digest=b=>createHash('sha256').update(b).digest('hex');let calls=0;const options={dataRoot,photoRoots:[pictures],apiKey:'',fetchImpl:()=>{throw Error('외부 사진분석 호출 금지');},recognizePhoto:async b=>{calls++;return digest(b)===digest(bytes[2])?'제조국 베트남 제조연월 2026.08 혼용률 면 60%':'';}};
  const prepared=await prepareSmartstoreAuto(product,folder,options),files=await prepareListingImages(prepared,folder,options);
  assert.equal(files.extras.length,0,'미확정 각도 사진은 추가에 섞지 않음');assert.equal(prepared.smartstoreDetail.photoCount,2);assert.equal(prepared.smartstoreDetail.providedImages.length,2);assert.equal(prepared.smartstoreDetail.pendingPhotoCount,0);assert.deepEqual(prepared.smartstoreDetail.colorImages,{});
  const draft=JSON.parse(await readFile(path.join(dataRoot,'smartstore-details',product.style,'draft.json'),'utf8'));assert.equal(draft.careLabels.length,1);assert.equal(draft.trustedFolder,true);
  assert.equal((await listingPreview(prepared,options)).photoReview.status,'needs-review','전체 사진을 보존해도 미분류 색상·각도를 연결 완료로 표시하지 않음');
  const html=buildSmartstoreDetail(prepared).html;assert(!html.includes('data-mannequin-unclassified'));assert(!html.includes('https://example.com/unmatched.jpg'));assert(html.includes(prepared.smartstoreDetail.heroImage));assert(prepared.smartstoreDetail.providedImages.every(src=>Boolean(prepared.smartstoreDetail.photoFiles[src])));
  for(const record of draft.photoMapping.files)if(record.role==='provided'){record.role=record.name==='1.jpg'?'front':'side';record.color='01그레이';}
  await writeFile(path.join(dataRoot,'smartstore-details',product.style,'official-front.jpg'),bytes[1]);draft.officialPalettePhotos=[{style:product.style,color:'02브라운',sourceUrl:product.sourceUrl,sourceImageUrl:'https://www.giordano.co.kr/front.jpg',sourceHash:digest(bytes[1]),sourceDetailHash:digest(bytes[0]),file:'official-front.jpg',verified:true,role:'front'}];
  draft.photoMapping.ignoredPhotos=[{hash:'f'.repeat(64),reason:'확인 후 제외한 사진'}];await writeFile(path.join(dataRoot,'smartstore-details',product.style,'draft.json'),JSON.stringify(draft));
  const again=await prepareSmartstoreAuto(product,folder,{...options,recognizePhoto:()=>{throw Error('같은 사진 OCR 재실행 금지');}});assert.ok(again.smartstoreDetail.paletteImages['02브라운'],'재수집에서도 공식 원본 보완 유지');assert.equal(again.smartstoreDetail.paletteSources['02브라운'],'official');assert.equal(again.smartstoreDetail.photoCount,2);assert.equal(again.smartstoreDetail.pendingPhotoCount,0);assert.equal(calls,3);assert.deepEqual(JSON.parse(await readFile(path.join(dataRoot,'smartstore-details',product.style,'draft.json'),'utf8')).photoMapping.ignoredPhotos,draft.photoMapping.ignoredPhotos);
  const stale=JSON.parse(await readFile(path.join(dataRoot,'smartstore-details',product.style,'draft.json'),'utf8'));
  for(const r of stale.photoMapping.files)if(r.role!=='care-label'){r.role='provided';r.color='';}
  await writeFile(path.join(dataRoot,'smartstore-details',product.style,'draft.json'),JSON.stringify(stale));
  const recovered=await prepareSmartstoreAuto(product,folder,options);assert.equal(recovered.smartstoreDetail.colorImages['01그레이'].length,2,'색상별 사진 연결을 빈 provided 기록으로 덮어쓰지 않음');assert.equal(recovered.smartstoreDetail.pendingPhotoCount,0);
  await unlink(path.join(pictures,'20261025_001.jpg'));await unlink(path.join(pictures,'20261025_002.jpg'));
  const removed=await prepareSmartstoreAuto(product,folder,options);assert.equal(removed.smartstoreDetail.photoCount,1);assert.equal((await prepareListingImages(removed,folder,options)).extras.length,0);
  const fresh=JSON.parse(await readFile(path.join(dataRoot,'smartstore-details',product.style,'draft.json'),'utf8'));assert.equal(fresh.careLabels.length,0,'삭제한 과거 라벨은 다시 업로드하지 않음');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('케어라벨 판별은 제조·혼용·관리 문구 여러 개를 함께 확인한다',()=>{assert(careLabelText('LOT 05-32-6931 MADE IN VIETNAM 제조국 베트남'));assert(!careLabelText('MANHATTAN NEW YORK 면 티셔츠'));});

test('정면·옆면 시각 확인은 과거 detail보다 우선하고 재수집 뒤에도 추가 구성과 폴더 전체 사진을 보존한다',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'reviewed-folder-'));try{
  const dataRoot=path.join(root,'data'),folder=path.join(root,'collected'),pictures=path.join(root,'photos');await mkdir(folder);await mkdir(pictures);
  const product={style:'326931',rawName:'여성 패딩',name:'여성 패딩 326931',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=reviewed',colors:['01블랙','02그레이','03브라운'],images:{main:'https://www.giordano.co.kr/official-main.jpg',detail:'https://www.giordano.co.kr/detail.jpg'}};
  await writeFile(path.join(folder,'smartstore-official.html'),'<body>STYLE. 05326931<div class="prd_detail_content_gio">가벼운 원단으로 편안하게 입을 수 있습니다.</div></body>');
  const definitions=[['chosen.jpg',0,'front','#111'],['side.jpg',0,'side','#222'],['gray.jpg',1,'front','#888'],['brown.jpg',2,'front','#963'],['1.jpg',0,'detail','#333'],['20261029_001.jpg',1,'front','#888']];
  const records=[];for(const [name,index,role,background]of definitions){const bytes=await sharp({create:{width:75,height:100,channels:3,background}}).jpeg().toBuffer();await writeFile(path.join(pictures,name),bytes);records.push({name,hash:createHash('sha256').update(bytes).digest('hex'),color:product.colors[index],role,reviewed:true,reviewBasis:'fixture-visual-review'});}
  const main=await readFile(path.join(pictures,'chosen.jpg'));await writeFile(path.join(folder,'detail.jpg'),main);await writeFile(path.join(folder,'main.jpg'),main);await writeFile(path.join(folder,'product.json'),JSON.stringify(product));
  await saveMainSelection(product,{name:'chosen.jpg',bytes:main},dataRoot);
  const draftRoot=path.join(dataRoot,'smartstore-details',product.style);await mkdir(draftRoot,{recursive:true});const draft={style:product.style,sourceUrl:product.sourceUrl,photos:[],importedColorPhotos:product.colors.map(color=>({color,hashes:[records.find(r=>r.color===color).hash]})),photoMapping:{files:records.map(r=>({...r,role:'detail',reviewed:false}))}};await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify(draft));
  await savePhotoMappings(dataRoot,product,records);await savePhotoMappings(dataRoot,product,records.map(r=>({...r,role:'detail',reviewed:false})));
  assert.equal((await readPhotoMappings(dataRoot,product)).find(r=>r.hash===records[1].hash).role,'side');
  assert.deepEqual(await readPhotoMappings(dataRoot,{...product,sourceUrl:product.sourceUrl+'other'}),[]);
  const options={dataRoot,photoRoots:[pictures],apiKey:'',fetchImpl:()=>assert.fail('외부 서비스 호출 금지'),recognizePhoto:()=>assert.fail('확인한 사진 재분석 금지')};
  for(let pass=0;pass<2;pass++){
   const prepared=await prepareSmartstoreAuto(product,folder,options),preview=await listingPreview(prepared,options),upload=await prepareListingImages(prepared,folder,options);
   assert.equal(preview.main.sourceName,'chosen.jpg','1.jpg가 있어도 직접 저장한 대표를 유지');
   assert.equal(prepared.smartstoreDetail.photoCount,definitions.length,'중복 바이트·날짜형 파일명도 상세 전체에 연결');assert.deepEqual(preview.extras.map(p=>p.role),['official-main','side','front','front']);assert.deepEqual(preview.extras.map(p=>p.color),['공식몰 대표사진',...product.colors]);assert.equal(upload.extras.length,4);assert.equal(preview.photoReview.status,'ready');
   for(const color of product.colors)assert.ok(prepared.smartstoreDetail.paletteImages[color],color+' 확인된 정면은 팔레트에 연결');
   const after=JSON.parse(await readFile(path.join(draftRoot,'draft.json'),'utf8'));assert.equal(after.photoMapping.files.length,definitions.length);assert(after.photoMapping.files.every(r=>r.reviewed===true));
   assert.deepEqual(await readFile(path.join(draftRoot,after.photos.find(p=>p.color===product.colors[0]).files[0])),main,'상세 첫 사진도 1.jpg보다 저장한 대표 원본을 우선');
   for(const record of records)assert.equal(createHash('sha256').update(await readFile(path.join(pictures,record.name))).digest('hex'),record.hash,'사용자 원본 불변');
   after.listingImages.extras=[];await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify(after));const paletteOnly=await prepareSmartstoreDetail(product,folder,options);for(const color of product.colors)assert.ok(paletteOnly.smartstoreDetail.paletteImages[color],'추가이미지에 없어도 확인된 정면을 팔레트에 연결');
   after.photoMapping.files=after.photoMapping.files.map(r=>({...r,role:'detail',reviewed:false}));after.listingImages.extras=[];await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify(after));
  }
 }finally{await rm(root,{recursive:true,force:true});}
});

test('공식몰 품절로 빠진 과거 색상이 기존 draft에 남아 있어도 오류 없이 제외하고 반영한다',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'soldout-color-'));
 try{
  const dataRoot=path.join(root,'data'),folder=path.join(root,'collected'),pictures=path.join(root,'pictures');
  await mkdir(folder,{recursive:true});await mkdir(pictures,{recursive:true});
  const product={style:'026980',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=soldout1',name:'남성 기모 맨투맨',rawName:'남성 기모 맨투맨',gender:'남성',colors:['03브라운','20블랙'],sizes:['M','L'],images:{detail:'https://www.giordano.co.kr/detail.jpg',main:'https://www.giordano.co.kr/main.jpg'}};
  await writeFile(path.join(folder,'smartstore-official.html'),'<body>STYLE. 01026980<div class="prd_detail_content_gio">기모 안감으로 따뜻하게 입을 수 있습니다.</div></body>');
  const brown=await sharp({create:{width:75,height:100,channels:3,background:'#654'}}).jpeg().toBuffer();
  const black=await sharp({create:{width:75,height:100,channels:3,background:'#111'}}).jpeg().toBuffer();
  await writeFile(path.join(pictures,'brown.jpg'),brown);await writeFile(path.join(pictures,'black.jpg'),black);
  await writeFile(path.join(folder,'detail.jpg'),brown);await writeFile(path.join(folder,'main.jpg'),black);
  await saveMainSelection(product,{name:'black.jpg',bytes:black},dataRoot);
  const bHash=createHash('sha256').update(brown).digest('hex'),kHash=createHash('sha256').update(black).digest('hex'),oldHash='a'.repeat(64);
  const draftRoot=path.join(dataRoot,'smartstore-details',product.style);await mkdir(draftRoot,{recursive:true});
  const oldDraft={
   style:product.style,sourceUrl:product.sourceUrl,
   photos:[{color:'07카멜',files:['trusted/soldout.jpg']},{color:'03브라운',files:['trusted/brown.jpg']}],
   importedColorPhotos:[{color:'07카멜',hashes:[oldHash]},{color:'03브라운',hashes:[bHash]},{color:'20블랙',hashes:[kHash]}],
   photoMapping:{files:[{name:'brown.jpg',hash:bHash,color:'03브라운',role:'front',reviewed:true},{name:'black.jpg',hash:kHash,color:'20블랙',role:'front',reviewed:true}]}
  };
  await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify(oldDraft));
  const prepared=await prepareSmartstoreAuto(product,folder,{dataRoot,photoRoots:[pictures],apiKey:'',fetchImpl:()=>assert.fail('외부 호출 금지'),recognizePhoto:()=>assert.fail('OCR 금지')});
  assert.equal(prepared.smartstoreDetail.photoCount,2);
  assert.equal(prepared.smartstoreDetail.colorImages['07카멜'],undefined);
  assert.equal(prepared.smartstoreDetail.colorImages['03브라운'].length,1);
  assert.equal(prepared.smartstoreDetail.colorImages['20블랙'].length,1);
  const saved=JSON.parse(await readFile(path.join(draftRoot,'draft.json'),'utf8'));
  assert.equal(saved.importedColorPhotos.some(g=>g.color==='07카멜'),false);
 }finally{await rm(root,{recursive:true,force:true});}
});
