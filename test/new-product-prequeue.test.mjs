import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile,access,mkdir} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  extractNewAdultEvents,
  createNewProductPrequeue,
  relativizePaths,
  absolutizePaths,
  pruneArchiveDir,
} from '../new-product-prequeue.mjs';

test('extractNewAdultEvents는 enabledAt 이후 신규 성인 상품만 추출하고 주니어/중복을 제외한다',()=>{
  const website={
    batches:[
      {
        events:[
          {type:'new',style:'026982',name:'남성 코튼 테리 후드티',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=1',firstCheckedAt:'2026-12-14T08:00:00.000Z'},
          {type:'new',style:'395901',name:'주니어 플리스 자켓',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=2',firstCheckedAt:'2026-12-14T09:10:00.000Z'},
          {type:'changed',style:'375908',name:'여성 경량 패딩',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=3',firstCheckedAt:'2026-12-14T09:10:00.000Z'},
          {type:'new',style:'375912',name:'여성 린넨 반팔 셔츠',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=4',firstCheckedAt:'2026-12-14T09:15:00.000Z'},
          {type:'new',style:'375912',name:'여성 린넨 반팔 셔츠',sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=4',firstCheckedAt:'2026-12-14T09:20:00.000Z'},
        ],
      },
    ],
  };
  const found=extractNewAdultEvents(website,'2026-12-14T09:00:00.000Z');
  assert.equal(found.length,1);
  assert.equal(found[0].style,'375912');
});

test('relativizePaths와 absolutizePaths는 다른 PC 작업 폴더로 경로를 안전하게 복원한다',()=>{
  const srcDir=path.join('C:\\Users\\home-pc\\data\\prequeue-work\\026982-1');
  const dstDir=path.join('D:\\office-pc\\data\\026982-2');
  const obj={
    style:'026982',
    localFile:path.join(srcDir,'main.jpg'),
    nested:{icon:path.join(srcDir,'icons','wash.png'),url:'https://www.giordano.co.kr/img/a.jpg'},
  };
  const portable=relativizePaths(obj,srcDir);
  assert.equal(portable.localFile,'__ARCHIVE_ROOT__/main.jpg');
  assert.equal(portable.nested.icon,'__ARCHIVE_ROOT__/icons/wash.png');
  assert.equal(portable.nested.url,'https://www.giordano.co.kr/img/a.jpg');

  const restored=absolutizePaths(portable,dstDir);
  assert.equal(restored.localFile,path.join(dstDir,'main.jpg'));
  assert.equal(restored.nested.icon,path.join(dstDir,'icons','wash.png'));
  assert.equal(restored.nested.url,'https://www.giordano.co.kr/img/a.jpg');
});

test('드라이브 보관함에 저장 후 로컬 임시 폴더를 즉시 정리하고, 호출 시 대상 폴더로 즉시 복원한다',async()=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'prequeue-drive-test-'));
  const dataRoot=path.join(tmp,'data');
  const archiveDir=path.join(tmp,'gdrive','신상품_보관함');
  let now=Date.parse('2026-12-14T09:00:00.000Z');
  let busy=true;
  const idleSample=()=>({cpuPercent:12,freeMemoryMb:4096});

  const pq=createNewProductPrequeue({
    dataRoot,
    archiveDir,
    isBusy:()=>busy,
    sample:idleSample,
    clock:()=>now,
    cooldownMs:0,
    interval:60000,
    collectProduct:async(style,folder)=>{
      await writeFile(path.join(folder,'main.jpg'),Buffer.from('MAIN-BYTES'));
      await writeFile(path.join(folder,'info.jpg'),Buffer.from('INFO-BYTES'));
      await writeFile(path.join(folder,'smartstore-official.html'),'<html></html>');
      return {
        style,
        rawName:'여성 코튼 반팔 티셔츠',
        name:'여성 코튼 반팔 티셔츠 '+style,
        gender:'여성',
        consumerPrice:19800,
        colors:['01화이트'],
        sizes:['S','M'],
        images:{main:'https://www.giordano.co.kr/main.jpg',info:'https://www.giordano.co.kr/info.jpg'},
        localScratchPath:path.join(folder,'main.jpg'),
        category:{commonMajor:'여성의류',commonMiddle:'티셔츠',commonSmall:'반팔티'},
      };
    },
    optimizeLotte:async product=>({
      title:`여성 반팔티 코튼 여름 ${product.style}`,
      keywords:'여성반팔티,여자반팔티,코튼티셔츠',
      audit:{score:96},
      titleInsights:[{token:'반팔티'}],
      searchAdTop:[],
      notes:[],
      usedSearchAdApi:true,
      usedShoppingApi:true,
    }),
    optimizeSmartstore:async product=>({
      title:`지오다노 여성 반팔티 코튼 면티셔츠 ${product.style}`,
      proposals:[{id:'balanced',title:`지오다노 여성 반팔티 코튼 면티셔츠 ${product.style}`}],
      candidates:[],
      source:'테스트',
    }),
  });

  try{
    await pq.ready;
    const obs=await pq.observe({
      batches:[{
        events:[{
          type:'new',
          style:'356111',
          name:'여성 코튼 반팔 티셔츠',
          sourceUrl:'https://www.giordano.co.kr/shop/detail.php?pno=111',
          firstCheckedAt:'2026-12-14T09:05:00.000Z',
        }],
      }],
    });
    assert.equal(obs.added,1);
    await pq.tick();
    assert.equal(pq.state.readyCount,0,'PC 작업 중에는 양보해야 한다');

    // 작업 종료 후 수집·드라이브 보관 실행
    busy=false;
    now+=60*1000;
    await pq.tick();
    assert.equal(pq.state.readyCount,1);

    // 드라이브 보관함에 실제 파일 존재 확인
    await access(path.join(archiveDir,'356111','prequeued.json'));
    await access(path.join(archiveDir,'356111','main.jpg'));
    await access(path.join(archiveDir,'356111','info.jpg'));

    // 로컬 임시 폴더는 즉시 비워져야 함
    const workExists=await access(path.join(dataRoot,'prequeue-work','356111-'+now)).then(()=>true).catch(()=>false);
    assert.equal(workExists,false,'로컬 임시 작업 폴더는 드라이브 저장 후 즉시 삭제돼야 한다');

    // 50시간 뒤 다른 PC 폴더로 불러오기 -> stale=true 및 경로 복원 검증
    now+=50*60*60*1000;
    const targetFolder=path.join(tmp,'office-session','356111-run');
    const loaded=await pq.loadFromArchive('356111',targetFolder);
    assert.ok(loaded);
    assert.equal(loaded.payload.product.style,'356111');
    assert.equal(loaded.payload.lotteSeo.title,'여성 반팔티 코튼 여름 356111');
    assert.equal(loaded.payload.product.localScratchPath,path.join(targetFolder,'main.jpg'));
    assert.equal(loaded.archive.stale,true,'48시간 경과 시 stale=true여야 한다');
    assert.equal((await readFile(path.join(targetFolder,'main.jpg'))).toString(),'MAIN-BYTES');

    // 공식몰 최신 재수집 후 보관본 갱신 검증
    await writeFile(path.join(targetFolder,'main.jpg'),Buffer.from('FRESH-BYTES'));
    const refreshed=await pq.refreshArchiveFromCollect({
      style:'356111',
      sourceFolder:targetFolder,
      product:{...loaded.payload.product,consumerPrice:22800},
      lotteSeo:{...loaded.payload.lotteSeo,title:'여성 반팔티 코튼 최신 356111'},
    });
    assert.equal(refreshed,true);

    const targetFolder2=path.join(tmp,'office-session','356111-run-2');
    const loaded2=await pq.loadFromArchive('356111',targetFolder2);
    assert.equal(loaded2.payload.product.consumerPrice,22800);
    assert.equal(loaded2.payload.lotteSeo.title,'여성 반팔티 코튼 최신 356111');
    assert.equal(loaded2.archive.stale,false);
    assert.equal((await readFile(path.join(targetFolder2,'main.jpg'))).toString(),'FRESH-BYTES');
  }finally{
    pq.stop();
    await rm(tmp,{recursive:true,force:true});
  }
});

test('pruneArchiveDir는 14일 초과 또는 최대 개수 초과 보관 폴더를 자동 정리한다',async()=>{
  const tmp=await mkdtemp(path.join(os.tmpdir(),'prequeue-prune-test-'));
  const now=Date.parse('2026-12-14T09:00:00.000Z');
  try{
    const mk=async(style,iso)=>{
      const dir=path.join(tmp,style);
      await mkdir(dir,{recursive:true});
      await writeFile(path.join(dir,'prequeued.json'),JSON.stringify({style,preparedAt:iso}));
    };
    await mk('100001','2026-11-20T09:00:00.000Z'); // 24일 전 (만료)
    await mk('100002','2026-12-12T09:00:00.000Z');
    await mk('100003','2026-12-13T09:00:00.000Z');
    await mk('100004','2026-12-14T08:00:00.000Z');

    const res=await pruneArchiveDir(tmp,{maxItems:2,now});
    assert.equal(res.removed,2);
    assert.equal(res.kept,2);
    const exists1=await access(path.join(tmp,'100001')).then(()=>true).catch(()=>false);
    const exists2=await access(path.join(tmp,'100002')).then(()=>true).catch(()=>false);
    const exists3=await access(path.join(tmp,'100003')).then(()=>true).catch(()=>false);
    const exists4=await access(path.join(tmp,'100004')).then(()=>true).catch(()=>false);
    assert.equal(exists1,false);
    assert.equal(exists2,false);
    assert.equal(exists3,true);
    assert.equal(exists4,true);
  }finally{
    await rm(tmp,{recursive:true,force:true});
  }
});
