import sharp from 'sharp';
import path from 'node:path';
import {writeFile} from 'node:fs/promises';

const SIZE=1500;
const DECODE={limitInputPixels:80000000,failOn:'error'};

function medianOf(values){
  values.sort((a,b)=>a-b);
  return values[values.length>>1];
}

function smoothProfile(profile,length,radius=48){
  const out=new Float64Array(length*3);
  const sigma2=2*(radius*0.45)*(radius*0.45);
  for(let i=0;i<length;i++){
    let r=0,g=0,b=0,wSum=0;
    const start=Math.max(0,i-radius),end=Math.min(length-1,i+radius);
    for(let j=start;j<=end;j++){
      const d=j-i;
      const w=Math.exp(-(d*d)/sigma2);
      wSum+=w;
      r+=profile[j*3]*w;
      g+=profile[j*3+1]*w;
      b+=profile[j*3+2]*w;
    }
    out[i*3]=r/wSum;
    out[i*3+1]=g/wSum;
    out[i*3+2]=b/wSum;
  }
  return out;
}

export async function isStudioBackgroundSource(sourcePath){
  const {data,info}=await sharp(sourcePath,DECODE)
    .rotate()
    .resize(300,300,{fit:'inside'})
    .flatten({background:'#ffffff'})
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({resolveWithObject:true});
  const {width,height}=info;
  const portrait=height>=width;
  const diffs=[];
  const sideA=[],sideB=[];
  const pushPx=(arr,x,y)=>{
    const i=(y*width+x)*3;
    arr.push([data[i],data[i+1],data[i+2]]);
  };
  if(portrait){
    for(let y=1;y<height;y++){
      for(const x of [0,1,2,width-3,width-2,width-1]){
        if(x<0||x>=width)continue;
        const a=(y*width+x)*3,b=((y-1)*width+x)*3;
        diffs.push(Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2]));
      }
      pushPx(sideA,1,y);
      pushPx(sideB,Math.max(0,width-2),y);
    }
  }else{
    for(let x=1;x<width;x++){
      for(const y of [0,1,2,height-3,height-2,height-1]){
        if(y<0||y>=height)continue;
        const a=(y*width+x)*3,b=(y*width+(x-1))*3;
        diffs.push(Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2]));
      }
      pushPx(sideA,x,1);
      pushPx(sideB,x,Math.max(0,height-2));
    }
  }
  const sideStats=arr=>{
    if(!arr.length)return {mean:[255,255,255],spread:0,maxSat:0};
    const r=arr.map(p=>p[0]),g=arr.map(p=>p[1]),b=arr.map(p=>p[2]);
    const med=[medianOf([...r]),medianOf([...g]),medianOf([...b])];
    const devs=arr.map(p=>Math.abs(p[0]-med[0])+Math.abs(p[1]-med[1])+Math.abs(p[2]-med[2])).sort((a,b)=>a-b);
    const p90=devs[Math.floor(devs.length*0.9)]||0;
    const sats=arr.map(p=>Math.max(p[0],p[1],p[2])-Math.min(p[0],p[1],p[2])).sort((a,b)=>a-b);
    const sat90=sats[Math.floor(sats.length*0.9)]||0;
    return {mean:med,spread:p90,maxSat:sat90};
  };
  const stA=sideStats(sideA),stB=sideStats(sideB);
  const meanStep=diffs.length?diffs.reduce((s,v)=>s+v,0)/diffs.length:0;
  const sideDiff=Math.abs(stA.mean[0]-stB.mean[0])+Math.abs(stA.mean[1]-stB.mean[1])+Math.abs(stA.mean[2]-stB.mean[2]);
  const maxSpread=Math.max(stA.spread,stB.spread);
  const maxSat=Math.max(stA.maxSat,stB.maxSat);
  // 진짜 균일한 무채색 단색 스튜디오 배경(좌우 색 동일·옷/사물 미접촉·저채도)만 로컬 확장 허용
  const isStudio=meanStep<6&&maxSpread<26&&sideDiff<24&&maxSat<30;
  return {
    isStudio,
    meanStep:Number(meanStep.toFixed(2)),
    sideDiff:Number(sideDiff.toFixed(1)),
    maxSpread:Number(maxSpread.toFixed(1)),
    maxSat:Number(maxSat.toFixed(1)),
  };
}

/**
 * 스튜디오/단색/부드러운 그라데이션 배경의 공식몰 의류 사진을
 * 리스너·외부 유료 API·Codex 없이 PC 단독으로 1500x1500 정사각형 배경으로 자연스럽게 확장합니다.
 * - 가장자리 14px 띠의 중앙값(옷/팔이 살짝 걸려도 아웃라이어 제거) + 큰 반경 가우시안 스무딩으로
 *   줄무늬 없는 부드러운 스튜디오 조명 그라데이션을 생성합니다.
 * - 원본 영역은 후처리 composeBackground가 100% 무손상 불투명 중앙 합성합니다.
 */
export async function generateLocalStudioBackground(sourcePath,outputPath){
  const {data,info}=await sharp(sourcePath,DECODE)
    .rotate()
    .resize(SIZE,SIZE,{fit:'inside'})
    .flatten({background:'#ffffff'})
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({resolveWithObject:true});

  const {width,height}=info;
  const left=Math.floor((SIZE-width)/2);
  const top=Math.floor((SIZE-height)/2);
  const right=left+width;
  const bottom=top+height;
  const canvas=Buffer.alloc(SIZE*SIZE*3);

  // 원본 픽셀을 먼저 중앙에 배치
  for(let y=0;y<height;y++){
    data.copy(canvas,((top+y)*SIZE+left)*3,y*width*3,(y+1)*width*3);
  }

  const band=Math.min(14,Math.max(4,Math.floor(Math.min(width,height)*0.02)));

  // 좌·우 여백 채우기 (세로형 사진 — 공식몰 모델/마네킹 대부분)
  if(left>0||right<SIZE){
    const leftRaw=new Float64Array(height*3);
    const rightRaw=new Float64Array(height*3);
    for(let y=0;y<height;y++){
      const lr=[],lg=[],lb=[],rr=[],rg=[],rb=[];
      for(let dx=0;dx<band;dx++){
        const li=(y*width+dx)*3;
        lr.push(data[li]);lg.push(data[li+1]);lb.push(data[li+2]);
        const ri=(y*width+(width-1-dx))*3;
        rr.push(data[ri]);rg.push(data[ri+1]);rb.push(data[ri+2]);
      }
      leftRaw[y*3]=medianOf(lr);leftRaw[y*3+1]=medianOf(lg);leftRaw[y*3+2]=medianOf(lb);
      rightRaw[y*3]=medianOf(rr);rightRaw[y*3+1]=medianOf(rg);rightRaw[y*3+2]=medianOf(rb);
    }
    const leftProf=smoothProfile(leftRaw,height,64);
    const rightProf=smoothProfile(rightRaw,height,64);

    // 전체 배경의 대표 평균 톤 (먼 가장자리로 갈수록 아주 미세하게 안정화)
    let avgL=[0,0,0],avgR=[0,0,0];
    for(let y=0;y<height;y++){
      for(let c=0;c<3;c++){avgL[c]+=leftProf[y*3+c];avgR[c]+=rightProf[y*3+c];}
    }
    for(let c=0;c<3;c++){avgL[c]/=height;avgR[c]/=height;}

    for(let y=0;y<height;y++){
      const cy=top+y;
      for(let x=0;x<left;x++){
        const dist=(left-1-x)/Math.max(1,left);
        const blend=dist*dist*0.22;
        const idx=(cy*SIZE+x)*3;
        for(let c=0;c<3;c++){
          const val=leftProf[y*3+c]*(1-blend)+avgL[c]*blend;
          canvas[idx+c]=Math.max(0,Math.min(255,Math.round(val)));
        }
      }
      for(let x=right;x<SIZE;x++){
        const dist=(x-right)/Math.max(1,SIZE-right);
        const blend=dist*dist*0.22;
        const idx=(cy*SIZE+x)*3;
        for(let c=0;c<3;c++){
          const val=rightProf[y*3+c]*(1-blend)+avgR[c]*blend;
          canvas[idx+c]=Math.max(0,Math.min(255,Math.round(val)));
        }
      }
    }
  }

  // 상·하 여백 채우기 (가로형 사진)
  if(top>0||bottom<SIZE){
    const topRaw=new Float64Array(SIZE*3);
    const botRaw=new Float64Array(SIZE*3);
    for(let x=0;x<SIZE;x++){
      const tr=[],tg=[],tb=[],br=[],bg=[],bb=[];
      for(let dy=0;dy<band;dy++){
        const ti=((top+dy)*SIZE+x)*3;
        tr.push(canvas[ti]);tg.push(canvas[ti+1]);tb.push(canvas[ti+2]);
        const bi=((bottom-1-dy)*SIZE+x)*3;
        br.push(canvas[bi]);bg.push(canvas[bi+1]);bb.push(canvas[bi+2]);
      }
      topRaw[x*3]=medianOf(tr);topRaw[x*3+1]=medianOf(tg);topRaw[x*3+2]=medianOf(tb);
      botRaw[x*3]=medianOf(br);botRaw[x*3+1]=medianOf(bg);botRaw[x*3+2]=medianOf(bb);
    }
    const topProf=smoothProfile(topRaw,SIZE,64);
    const botProf=smoothProfile(botRaw,SIZE,64);
    for(let x=0;x<SIZE;x++){
      for(let y=0;y<top;y++){
        const idx=(y*SIZE+x)*3;
        for(let c=0;c<3;c++)canvas[idx+c]=Math.max(0,Math.min(255,Math.round(topProf[x*3+c])));
      }
      for(let y=bottom;y<SIZE;y++){
        const idx=(y*SIZE+x)*3;
        for(let c=0;c<3;c++)canvas[idx+c]=Math.max(0,Math.min(255,Math.round(botProf[x*3+c])));
      }
    }
  }

  const outBytes=await sharp(canvas,{raw:{width:SIZE,height:SIZE,channels:3}}).png().toBuffer();
  if(outputPath){
    await writeFile(outputPath,outBytes);
    return {path:path.resolve(outputPath),width:SIZE,height:SIZE,bytes:outBytes.length};
  }
  return {buffer:outBytes,width:SIZE,height:SIZE,bytes:outBytes.length};
}
