import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {generateLocalStudioBackground,isStudioBackgroundSource} from '../background-local-extend.mjs';
import {composeBackground} from '../background-composite.mjs';

test('로컬 스튜디오 배경 확장: 세로형 스튜디오 사진을 1500x1500 정사각형으로 자연스럽게 확장한다',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'local-bg-test-'));
  try{
    const src=path.join(root,'portrait.jpg');
    const out=path.join(root,'bg.png');
    // 600x900 단색 스튜디오 배경에 중앙 어두운 피사체 모의 생성
    const w=600,h=900,buf=Buffer.alloc(w*h*3);
    for(let y=0;y<h;y++){
      for(let x=0;x<w;x++){
        const i=(y*w+x)*3;
        const inside=x>180&&x<420&&y>150&&y<800;
        buf[i]=inside?35:224;
        buf[i+1]=inside?35:222;
        buf[i+2]=inside?38:218;
      }
    }
    await sharp(buf,{raw:{width:w,height:h,channels:3}}).jpeg({quality:95}).toFile(src);

    const check=await isStudioBackgroundSource(src);
    assert.equal(check.isStudio,true);

    const gen=await generateLocalStudioBackground(src,out);
    assert.equal(gen.width,1500);
    assert.equal(gen.height,1500);

    const composed=await composeBackground({original:await readFile(src),generated:await readFile(out)});
    const meta=await sharp(composed).metadata();
    assert.equal(meta.width,1500);
    assert.equal(meta.height,1500);
    assert.equal(meta.format,'jpeg');

    // 좌우 배경색이 다른 사진(회색 벽 vs 파란 락커)과 가장자리에 옷이 걸린 사진은 단색 스튜디오가 아님
    const splitSrc=path.join(root,'split-bg.jpg');
    const splitBuf=Buffer.alloc(w*h*3);
    for(let y=0;y<h;y++){
      for(let x=0;x<w;x++){
        const i=(y*w+x)*3;
        const rightSide=x>=w-80;
        splitBuf[i]=rightSide?70:215;
        splitBuf[i+1]=rightSide?150:215;
        splitBuf[i+2]=rightSide?195:210;
      }
    }
    await sharp(splitBuf,{raw:{width:w,height:h,channels:3}}).jpeg({quality:95}).toFile(splitSrc);
    const splitCheck=await isStudioBackgroundSource(splitSrc);
    assert.equal(splitCheck.isStudio,false,'좌우 색이 다른 배경(사물함 등)을 단색 스튜디오로 오판하면 안 됨');
  }finally{
    await rm(root,{recursive:true,force:true});
  }
});
