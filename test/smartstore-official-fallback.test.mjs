import test from'node:test';import assert from'node:assert/strict';import{mkdtemp,mkdir,writeFile,rm}from'node:fs/promises';import path from'node:path';import os from'node:os';import sharp from'sharp';import{createHash}from'node:crypto';import{load}from'cheerio';import{prepareSmartstoreDetail}from'../smartstore-detail-files.mjs';import{buildSmartstoreDetail}from'../smartstore-detail.mjs';
test('공식 보완 정면+추가 컷은 색상 표시에 포함하고 판매 옵션과 출처를 구분한다',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'official-fallback-'));try{
 const dataRoot=path.join(root,'data'),folder=path.join(root,'collected'),draftRoot=path.join(dataRoot,'smartstore-details','026982');for(const d of[folder,draftRoot])await mkdir(d,{recursive:true});
 const frontBytes=await sharp({create:{width:180,height:240,channels:3,background:'#888'}}).jpeg().toBuffer(),frontHash=createHash('sha256').update(frontBytes).digest('hex');
 const backBytes=await sharp({create:{width:180,height:240,channels:3,background:'#777'}}).jpeg().toBuffer(),backHash=createHash('sha256').update(backBytes).digest('hex');
 await writeFile(path.join(folder,'detail.jpg'),frontBytes);await writeFile(path.join(draftRoot,'front.jpg'),frontBytes);await writeFile(path.join(draftRoot,'back.jpg'),backBytes);
 const p={style:'026982',sourceUrl:'https://www.giordano.co.kr/test',gender:'남성',name:'후드티',colors:['01네이비','03라이트헤더그레이','04버건디'],sizes:['L'],images:{detail:'https://www.giordano.co.kr/detail.jpg'}};
 const draft={style:p.style,sourceUrl:p.sourceUrl,photos:p.colors.map(color=>({color,files:['front.jpg']})),officialPhotos:[{color:'02미드헤더그레이',sourceUrl:p.sourceUrl,sourceImageUrl:p.images.detail,sourceImageHash:frontHash,files:[{file:'front.jpg',role:'front',sha256:frontHash},{file:'back.jpg',role:'back',sha256:backHash}]}]};
 await writeFile(path.join(draftRoot,'draft.json'),JSON.stringify(draft));const prepared=await prepareSmartstoreDetail(p,folder,{dataRoot});assert.equal(prepared.smartstoreDetail.displayColors.length,4);assert.equal(prepared.colors.length,3);assert.equal(prepared.smartstoreDetail.colorSources['02미드헤더그레이'],'official');assert.equal(prepared.smartstoreDetail.colorImages['02미드헤더그레이'].length,2);
 const built=buildSmartstoreDetail(prepared),$=load(built.html);assert.equal(built.templateVariant,3);assert.equal($('section[data-inline-edit="colorGroup"]').length,4);assert.equal($('section[data-inline-edit="colorGroup"][data-color="02미드헤더그레이"]').attr('data-photo-count'),'2');assert.match(built.html,/매장 마네킹 실제 착용사진/);
 await sharp({create:{width:180,height:240,channels:3,background:'#555'}}).jpeg().toFile(path.join(folder,'detail.jpg'));await assert.rejects(prepareSmartstoreDetail(p,folder,{dataRoot}),/출처/);
 }finally{await rm(root,{recursive:true,force:true});}
});
