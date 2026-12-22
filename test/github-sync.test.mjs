import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {publishable,syncGithub,pullLatestFromGithub} from '../github-sync.mjs';
const git=(cwd,args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true});
test('자동 반영 범위는 소스·정제된 공식 조사자료만 포함하고 개인 데이터와 인증 파일 제외',()=>{
 for(const file of ['public/app.js','test/check.test.mjs','server.mjs','.app-release.json','package.json','data/category-matches.json','data/category-itemscout-verified.json','data/washing-icon-library.json','data/register-assistant-chat.json'])assert.equal(publishable(file),true,file);
 for(const file of ['data/desktop-session.json','data/product.json','data/naver-api-settings.json','data/category-secrets.json','data/register-assistant-queue.json','.env','node_modules/a.js','credentials.mjs','private/password.js','../outside.mjs'])assert.equal(publishable(file),false,file);
 for(const file of ['research/official-benefits/manifest.json','research/official-benefits/shard-a.json'])assert.equal(publishable(file),true,file);
 for(const file of ['research/official-benefits/private.json','research/official-benefits/sources/a.jpg','research/official-benefits/shard-a.json/../../secret','research/other/manifest.json'])assert.equal(publishable(file),false,file);
 for(const file of ['Poppins-300.woff2','Poppins-400.woff2','Poppins-500.woff2','Poppins-700.woff2','Poppins-OFL.txt'])assert.equal(publishable('public/fonts/'+file),true,file);
 assert.equal(publishable('public/fonts/unrelated.woff2'),false);
 for(const file of ['staff-female-1.jpg','staff-female-2.jpg','staff-male-manager.jpg','staff-male-staff.jpg'])assert.equal(publishable('public/smartstore-template/'+file),true,file);
 assert.equal(publishable('public/smartstore-template/staff-unknown.jpg'),false);
});
test('자동 커밋과 push, 인증 문자열 차단, 원격 변경을 덮어쓰지 않음',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'github-sync-'));
 try{
  const origin=path.join(root,'remote.git'),local=path.join(root,'local'),other=path.join(root,'other');
  git(root,['init','--bare','--initial-branch=main',origin]);await mkdir(local);
  git(local,['init','-b','main']);git(local,['config','user.name','Sync Test']);git(local,['config','user.email','sync@example.invalid']);
  git(local,['remote','add','origin',origin]);
  await writeFile(path.join(local,'package.json'),JSON.stringify({version:'0.40.0'}));
  git(local,['add','package.json']);git(local,['commit','-m','initial']);git(local,['push','-u','origin','main']);
  await writeFile(path.join(local,'server.mjs'),'// modified source');
  await mkdir(path.join(local,'data'));await writeFile(path.join(local,'data','desktop-session.json'),'private');
  await mkdir(path.join(local,'research','official-benefits'),{recursive:true});await writeFile(path.join(local,'research','official-benefits','manifest.json'),JSON.stringify({version:1,queue:[]}));
  const result=await syncGithub(local,{expectedRemote:origin});assert.equal(result.status,'synced');
  assert.equal(git(root,['--git-dir='+origin,'show','main:server.mjs']),'// modified source');
  assert.equal(JSON.parse(git(root,['--git-dir='+origin,'show','main:research/official-benefits/manifest.json'])).version,1);
  assert.doesNotMatch(git(root,['--git-dir='+origin,'ls-tree','-r','--name-only','main']),/data\//);
  assert.equal((await syncGithub(local,{expectedRemote:origin})).sha,result.sha);
  await writeFile(path.join(local,'sample.mjs'),'const key="sk-'+ 'a'.repeat(40)+'";');
  await assert.rejects(syncGithub(local,{expectedRemote:origin}),/인증 정보/);await rm(path.join(local,'sample.mjs'));
  git(root,['clone',origin,other]);git(other,['config','user.name','Other Test']);git(other,['config','user.email','other@example.invalid']);
  await writeFile(path.join(other,'README.md'),'remote change');git(other,['add','README.md']);git(other,['commit','-m','remote edit']);git(other,['push','origin','main']);
  const remoteHead=git(other,['rev-parse','HEAD']).trim();
  await writeFile(path.join(local,'server.mjs'),'// next local change');
  await assert.rejects(syncGithub(local,{expectedRemote:origin}),/다른 변경/);
  assert.equal(git(root,['--git-dir='+origin,'rev-parse','main']).trim(),remoteHead);
  assert.equal(await readFile(path.join(local,'server.mjs'),'utf8'),'// next local change');
 }finally{await rm(root,{recursive:true,force:true});}
});
test('로컬이 깨끗하고 원격만 앞서면 update-available 감지 후 pullLatestFromGithub로 안전 최신화',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'github-pull-'));
 try{
  const origin=path.join(root,'remote.git'),local=path.join(root,'local'),other=path.join(root,'other');
  git(root,['init','--bare','--initial-branch=main',origin]);await mkdir(local);
  git(local,['init','-b','main']);git(local,['config','user.name','Local']);git(local,['config','user.email','local@example.invalid']);
  git(local,['remote','add','origin',origin]);
  await writeFile(path.join(local,'package.json'),JSON.stringify({version:'0.100.0',dependencies:{sharp:'1.0.0'}}));
  await writeFile(path.join(local,'server.mjs'),'// v100');
  git(local,['add','package.json','server.mjs']);git(local,['commit','-m','v100']);git(local,['push','-u','origin','main']);

  // 다른 PC에서 새 버전 푸시
  git(root,['clone',origin,other]);git(other,['config','user.name','Other']);git(other,['config','user.email','other@example.invalid']);
  await writeFile(path.join(other,'package.json'),JSON.stringify({version:'0.101.0',dependencies:{sharp:'1.0.0'}}));
  await writeFile(path.join(other,'server.mjs'),'// v101 from other PC');
  git(other,['add','package.json','server.mjs']);git(other,['commit','-m','v101']);git(other,['push','origin','main']);
  const remoteHead=git(other,['rev-parse','HEAD']).trim();

  // 로컬이 깨끗하면 오류 대신 update-available 반환
  const detected=await syncGithub(local,{expectedRemote:origin});
  assert.equal(detected.status,'update-available');
  assert.equal(detected.behindCount,1);
  assert.equal(detected.remoteSha,remoteHead);
  assert.equal(detected.remoteVersion,'0.101.0');

  // sync-pause.lock 존재 시 자동 업데이트 차단
  await mkdir(path.join(local,'data'),{recursive:true});
  await writeFile(path.join(local,'data','sync-pause.lock'),'locked');
  await assert.rejects(pullLatestFromGithub(local,{expectedRemote:origin}),/AI 수정 작업 중/);
  await rm(path.join(local,'data','sync-pause.lock'));

  // 로컬 추적 파일 수정 시 덮어쓰기 차단
  await writeFile(path.join(local,'server.mjs'),'// unsaved local edit');
  await assert.rejects(pullLatestFromGithub(local,{expectedRemote:origin}),/저장되지 않은 수정/);
  await writeFile(path.join(local,'server.mjs'),'// v100');

  // 깨끗한 상태에서 안전 fast-forward pull 수행
  const pulled=await pullLatestFromGithub(local,{expectedRemote:origin});
  assert.equal(pulled.status,'updated');
  assert.equal(pulled.updated,true);
  assert.equal(pulled.sha,remoteHead);
  assert.equal(pulled.version,'0.101.0');
  assert.equal(pulled.depsChanged,false);
  assert.equal(await readFile(path.join(local,'server.mjs'),'utf8'),'// v101 from other PC');

  // 이미 최신이면 up-to-date 반환
  const again=await pullLatestFromGithub(local,{expectedRemote:origin});
  assert.equal(again.status,'up-to-date');
  assert.equal(again.updated,false);
 }finally{await rm(root,{recursive:true,force:true});}
});
