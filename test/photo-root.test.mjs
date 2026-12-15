import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
 PHOTO_FOLDER_NAME,
 GDRIVE_APP_FOLDER_NAME,
 resolvePhotoParents,
 resolvePrimaryPhotoParent,
 clearPhotoRootCache,
} from '../photo-root.mjs';
import {findPhotos} from '../smartstore-photo-files.mjs';

test('Google Drive 하위 사진 폴더를 최우선으로 찾고 없으면 바탕화면으로 폴백한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'photo-root-test-'));
 try{
  const driveRoot=path.join(tmp,'drive','내 드라이브');
  const nested=path.join(driveRoot,GDRIVE_APP_FOLDER_NAME,PHOTO_FOLDER_NAME);
  const topLevel=path.join(driveRoot,PHOTO_FOLDER_NAME);
  const fakeDesktop=path.join(tmp,'desktop');
  await mkdir(path.join(nested,'416972'),{recursive:true});
  await mkdir(path.join(topLevel,'416972'),{recursive:true});
  await mkdir(path.join(fakeDesktop,PHOTO_FOLDER_NAME,'416972'),{recursive:true});

  clearPhotoRootCache();
  const parents=await resolvePhotoParents({driveRoots:[driveRoot]});
  assert.equal(parents[0],path.resolve(nested));
  assert.equal(parents[1],path.resolve(topLevel));

  const primary=await resolvePrimaryPhotoParent({driveRoots:[driveRoot]});
  assert.equal(primary,path.resolve(nested));

  // 명시적 desktop 옵션이 주어지면 Google Drive를 무시하고 테스트/호출자 경로를 유지한다.
  const explicitParents=await resolvePhotoParents({desktop:fakeDesktop,driveRoots:[driveRoot]});
  assert.deepEqual(explicitParents,[path.join(fakeDesktop,PHOTO_FOLDER_NAME)]);
  const explicitPrimary=await resolvePrimaryPhotoParent({desktop:fakeDesktop,driveRoots:[driveRoot]});
  assert.equal(explicitPrimary,path.join(fakeDesktop,PHOTO_FOLDER_NAME));
 }finally{
  clearPhotoRootCache();
  await rm(tmp,{recursive:true,force:true});
 }
});

test('findPhotos는 1순위 Google Drive에 품번 폴더가 있으면 중복 합산 없이 거기서만 읽고, 없으면 다음 후보로 폴백한다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'photo-root-find-'));
 try{
  const driveRoot=path.join(tmp,'drive','내 드라이브');
  const nested=path.join(driveRoot,GDRIVE_APP_FOLDER_NAME,PHOTO_FOLDER_NAME);
  const topLevel=path.join(driveRoot,PHOTO_FOLDER_NAME);
  await mkdir(path.join(nested,'416972'),{recursive:true});
  await mkdir(path.join(topLevel,'416972'),{recursive:true});
  await mkdir(path.join(topLevel,'026980'),{recursive:true});
  await writeFile(path.join(nested,'416972','gd_front.jpg'),'gd-main');
  await writeFile(path.join(topLevel,'416972','old_front.jpg'),'old-main');
  await writeFile(path.join(topLevel,'026980','fallback.jpg'),'fallback-main');

  const hit=await findPhotos({style:'416972'},{driveRoots:[driveRoot],dataRoot:path.join(tmp,'data')});
  assert.deepEqual(hit.map(p=>p.name),['gd_front.jpg']);

  const fallbackHit=await findPhotos({style:'026980'},{driveRoots:[driveRoot],dataRoot:path.join(tmp,'data')});
  assert.deepEqual(fallbackHit.map(p=>p.name),['fallback.jpg']);
 }finally{
  clearPhotoRootCache();
  await rm(tmp,{recursive:true,force:true});
 }
});

test('Google Drive 앱 폴더만 있고 하위 사진 폴더가 아직 없어도 저장 기본 경로는 하위 사진 폴더를 가리킨다',async()=>{
 const tmp=await mkdtemp(path.join(os.tmpdir(),'photo-root-primary-'));
 try{
  const driveRoot=path.join(tmp,'drive','My Drive');
  const appDir=path.join(driveRoot,GDRIVE_APP_FOLDER_NAME);
  await mkdir(appDir,{recursive:true});
  const primary=await resolvePrimaryPhotoParent({driveRoots:[driveRoot]});
  assert.equal(primary,path.resolve(path.join(appDir,PHOTO_FOLDER_NAME)));
 }finally{
  clearPhotoRootCache();
  await rm(tmp,{recursive:true,force:true});
 }
});
