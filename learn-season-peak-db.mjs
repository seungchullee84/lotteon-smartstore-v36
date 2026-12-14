// 1~9월(봄·여름·가을) 지오다노 주력 품목군 성수기 실측 키워드 사전 학습 스크립트
// NAVER API HUB 쇼핑 인사이트 공식 API로 2026년 봄(3~5월)·여름(6~8월)·가을(9~10월) 실측 클릭을 학습해
// data/naver-season-peak-db.json 에 공개 통계 DB로 저장합니다. (API 키·개인정보 미포함)
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {NAVER_SHOPPING_INSIGHT_URL,normalizeShoppingKeyword} from './naver-shopping.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
const dataRoot=path.join(root,'data');
const outFile=path.join(dataRoot,'naver-season-peak-db.json');

const SEASONS={
  spring:{startDate:'2026-03-01',endDate:'2026-05-31',label:'봄(3~5월)'},
  summer:{startDate:'2026-06-01',endDate:'2026-08-31',label:'여름(6~8월)'},
  autumn:{startDate:'2026-09-01',endDate:'2026-10-31',label:'가을(9~10월)'},
};

// 지오다노 1~9월(봄·여름·가을) 성별·카테고리별 핵심 학습 키워드 풀
const LEARNING_GROUPS=[
  // ── 남성 봄 (50000169 남성의류) ──
  {
    season:'spring',category:'50000169',categoryLabel:'남성의류',anchor:'남자맨투맨',
    keywords:[
      '남자봄맨투맨','남성봄맨투맨','봄맨투맨','쭈리맨투맨','프렌치테리맨투맨','크루넥맨투맨','남자후드티','남성후드티','봄후드티','남자후드집업','남성후드집업','간절기후드집업',
      '남자긴팔티','남성긴팔티','봄긴팔티','면긴팔티','라운드긴팔티','무지긴팔티','남자레이어드티','이너티셔츠',
      '남자봄니트','남성봄니트','봄니트','면니트','브이넥니트','라운드니트','남자니트조끼','니트베스트',
      '남자봄가디건','남성봄가디건','봄가디건','남자가디건','남성가디건','니트가디건','간절기가디건','브이넥가디건',
      '남자옥스포드셔츠','옥스포드셔츠','포플린셔츠','남자봄셔츠','남성봄셔츠','스트라이프셔츠','남자면셔츠','남자체크셔츠','남자데님셔츠','남자남방','캐주얼남방',
      '남자바람막이','남성바람막이','바람막이점퍼','윈드브레이커','남자봄자켓','남성봄자켓','봄자켓','남자블루종','블루종','트러커자켓','데님자켓','남자맥코트','트렌치코트','간절기아우터','간절기점퍼',
      '남자면바지','남성면바지','치노팬츠','남자치노팬츠','남자봄바지','남자봄슬랙스','남성봄슬랙스','남자밴딩슬랙스','남자와이드슬랙스','남자청바지','남성청바지','남자데님팬츠','스트레이트청바지','와이드청바지','남자조거팬츠',
    ],
  },
  // ── 여성 봄 (50000167 여성의류) ──
  {
    season:'spring',category:'50000167',categoryLabel:'여성의류',anchor:'여자가디건',
    keywords:[
      '여자봄가디건','여성봄가디건','봄가디건','얇은가디건','간절기가디건','크롭가디건','브이넥가디건','라운드가디건','니트가디건',
      '여자봄니트','여성봄니트','봄니트','면니트','라운드니트','브이넥니트','여자니트조끼','여성니트베스트','니트조끼',
      '여자봄맨투맨','여성봄맨투맨','봄맨투맨','쭈리맨투맨','여자후드티','여성후드티','봄후드티','여자후드집업','여성후드집업',
      '여자긴팔티','여성긴팔티','봄긴팔티','면긴팔티','기본긴팔티','이너티셔츠','스트라이프티셔츠',
      '여자봄셔츠','여성봄셔츠','옥스포드셔츠','포플린셔츠','스트라이프셔츠','여자면셔츠','여자블라우스','여성블라우스','오피스블라우스','출근블라우스','카라블라우스',
      '여자바람막이','여성바람막이','바람막이점퍼','여자봄자켓','여성봄자켓','트위드자켓','데님자켓','블루종','여자트렌치코트','트렌치코트','봄코트','간절기아우터','경량자켓',
      '여자봄슬랙스','여성봄슬랙스','와이드슬랙스','밴딩슬랙스','출근슬랙스','여자청바지','여성청바지','와이드청바지','스트레이트청바지','여자면바지','치노팬츠','여자봄바지',
      '여자봄원피스','여성봄원피스','봄원피스','셔츠원피스','니트원피스','롱원피스','여자봄스커트','롱스커트','미디스커트','데님스커트','플리츠스커트',
    ],
  },
  // ── 남성 여름 (50000169 남성의류) ──
  {
    season:'summer',category:'50000169',categoryLabel:'남성의류',anchor:'남자반팔티',
    keywords:[
      '남자반팔티','남성반팔티','남자반팔티셔츠','남성반팔티셔츠','면반팔티','무지반팔티','기본반팔티','오버핏반팔티','루즈핏반팔티','여름반팔티','남자여름티셔츠','기능성반팔티','쿨반팔티','냉감반팔티','3팩반팔티','남자나시','남성민소매','슬리브리스','남자이너나시',
      '남자카라티','남성카라티','남자반팔카라티','남성반팔카라티','피케티','피케폴로티','남자폴로티','남성폴로티','PK티','여름카라티','쿨카라티','냉감카라티','남자반팔니트','여름니트',
      '남자린넨셔츠','남성린넨셔츠','린넨셔츠','리넨셔츠','남자반팔셔츠','남성반팔셔츠','여름셔츠','시원한셔츠','오픈카라셔츠','린넨반팔셔츠','시어서커셔츠','남자여름남방','반팔남방',
      '남자반바지','남성반바지','여름반바지','5부반바지','남자5부반바지','버뮤다팬츠','남자버뮤다팬츠','면반바지','치노반바지','밴딩반바지','린넨반바지','냉감반바지','트레이닝반바지','하프팬츠',
      '남자여름바지','남성여름바지','남자냉감바지','남성냉감바지','쿨팬츠','냉감슬랙스','남자여름슬랙스','남성여름슬랙스','린넨바지','남자린넨바지','시어서커바지','얇은바지','시원한바지','남자여름청바지','얇은청바지',
      '남자여름가디건','얇은가디건','여름바람막이','UV차단바람막이','경량바람막이',
    ],
  },
  // ── 여성 여름 (50000167 여성의류) ──
  {
    season:'summer',category:'50000167',categoryLabel:'여성의류',anchor:'여자반팔티',
    keywords:[
      '여자반팔티','여성반팔티','여자반팔티셔츠','여성반팔티셔츠','면반팔티','무지반팔티','기본반팔티','오버핏반팔티','크롭반팔티','여름반팔티','쿨반팔티','냉감반팔티',
      '여자나시','여성민소매','슬리브리스','나시티','골지나시','여름나시','브라탑','이너나시',
      '여자카라티','여성카라티','반팔카라티','피케티','여자폴로티','여자반팔니트','여성반팔니트','여름니트','얇은니트','반팔가디건','여름가디건','얇은가디건','냉감가디건','시스루가디건',
      '여자린넨셔츠','여성린넨셔츠','린넨셔츠','여자반팔셔츠','여성반팔셔츠','여름셔츠','린넨반팔셔츠','여름블라우스','반팔블라우스','린넨블라우스','시원한블라우스','오피스반팔블라우스',
      '여자반바지','여성반바지','여름반바지','5부반바지','버뮤다팬츠','여자버뮤다팬츠','린넨반바지','면반바지','밴딩반바지','데님반바지','하프팬츠',
      '여자여름바지','여성여름바지','여자냉감바지','여성냉감바지','쿨팬츠','냉감슬랙스','여자여름슬랙스','여성여름슬랙스','린넨바지','여자린넨바지','와이드린넨바지','얇은슬랙스','시원한바지','여자여름청바지','얇은청바지',
      '여자여름원피스','여성여름원피스','여름원피스','린넨원피스','반팔원피스','민소매원피스','롱원피스','여자여름스커트','린넨스커트','롱스커트','여름바람막이','UV차단바람막이',
    ],
  },
  // ── 남성 가을 (50000169 남성의류) ──
  {
    season:'autumn',category:'50000169',categoryLabel:'남성의류',anchor:'남자맨투맨',
    keywords:[
      '남자가을맨투맨','남성가을맨투맨','가을맨투맨','쭈리맨투맨','오버핏맨투맨','남자가을후드티','가을후드티','남자후드집업','남자가을긴팔티','가을긴팔티',
      '남자가을니트','남성가을니트','가을니트','브이넥니트','라운드니트','케이블니트','남자가을가디건','가을가디건','니트가디건','남자니트조끼','니트베스트',
      '남자가을셔츠','남성가을셔츠','체크남방','체크셔츠','옥스포드셔츠','데님셔츠','남자코듀로이셔츠','플란넬셔츠',
      '남자가을자켓','남성가을자켓','가을자켓','남자블루종','남자바람막이','가을바람막이','남자트렌치코트','남자맥코트','경량조끼','가을아우터','데님자켓',
      '남자가을바지','남성가을바지','남자가을슬랙스','가을슬랙스','남자면바지','치노팬츠','남자청바지','와이드데님','남자코듀로이바지','골덴바지',
    ],
  },
  // ── 여성 가을 (50000167 여성의류) ──
  {
    season:'autumn',category:'50000167',categoryLabel:'여성의류',anchor:'여자가디건',
    keywords:[
      '여자가을가디건','여성가을가디건','가을가디건','니트가디건','울가디건','여자가을니트','여성가을니트','가을니트','브이넥니트','라운드니트','골지니트','여자니트조끼','니트베스트',
      '여자가을맨투맨','여성가을맨투맨','가을맨투맨','여자가을후드티','가을후드티','여자후드집업','여자가을긴팔티',
      '여자가을셔츠','여성가을셔츠','체크셔츠','스트라이프셔츠','데님셔츠','여자가을블라우스','긴팔블라우스',
      '여자가을자켓','여성가을자켓','가을자켓','트위드자켓','블루종','여자바람막이','가을바람막이','여자트렌치코트','트렌치코트','경량조끼','가을아우터',
      '여자가을바지','여성가을바지','여자가을슬랙스','가을슬랙스','와이드슬랙스','여자청바지','와이드청바지','여자면바지','여자코듀로이바지',
      '여자가을원피스','가을원피스','니트원피스','셔츠원피스','여자가을스커트','롱스커트','미디스커트',
    ],
  },
];

function classifyPeak(clickSum,relativeScore){
  if(relativeScore>=0.07||clickSum>=40)return 'verified';
  if(relativeScore>=0.012||clickSum>=8)return 'mixed';
  return 'excluded';
}

async function queryBatch(category,seasonCfg,keywords,creds){
  const body={
    startDate:seasonCfg.startDate,
    endDate:seasonCfg.endDate,
    timeUnit:'month',
    category,
    keyword:keywords.map(k=>({name:k,param:[k]})),
  };
  const res=await fetch(NAVER_SHOPPING_INSIGHT_URL,{
    method:'POST',
    headers:{
      'Content-Type':'application/json',
      'X-NCP-APIGW-API-KEY-ID':creds.clientId,
      'X-NCP-APIGW-API-KEY':creds.clientSecret,
    },
    body:JSON.stringify(body),
    signal:AbortSignal.timeout(12000),
  });
  if(!res.ok){
    const txt=await res.text().catch(()=>'');
    throw Error(`HTTP ${res.status}: ${txt.slice(0,120)}`);
  }
  return res.json();
}

const creds=JSON.parse((await readFile(path.join(dataRoot,'naver-api-settings.json'),'utf8')).replace(/^\uFEFF/,''));
if(!creds.clientId||!creds.clientSecret)throw Error('naver-api-settings.json 키가 필요합니다.');

const entries={};
let totalBatches=0;
let okCount=0;
let errCount=0;

for(const group of LEARNING_GROUPS){
  const seasonCfg=SEASONS[group.season];
  const anchor=normalizeShoppingKeyword(group.anchor);
  const uniq=[...new Set(group.keywords.map(normalizeShoppingKeyword).filter(Boolean))];
  for(let i=0;i<uniq.length;i+=4){
    const chunk=uniq.slice(i,i+4);
    const batch=chunk.includes(anchor)?chunk:[anchor,...chunk];
    totalBatches++;
    try{
      const payload=await queryBatch(group.category,seasonCfg,batch,creds);
      const results=Array.isArray(payload?.results)?payload.results:[];
      const byTitle=new Map();
      for(const r of results){
        const pts=Array.isArray(r.data)?r.data:[];
        const sum=pts.reduce((acc,p)=>acc+(Number(p.ratio)||0),0);
        let peakMonth='',peakVal=-1;
        for(const p of pts){
          const v=Number(p.ratio)||0;
          if(v>peakVal){peakVal=v;peakMonth=String(p.period||'').slice(0,7);}
        }
        byTitle.set(normalizeShoppingKeyword(r.title),{sum:Math.round(sum*10)/10,peakMonth,peakVal:Math.round(peakVal*10)/10});
      }
      const anchorSum=Math.max(1,byTitle.get(anchor)?.sum||1);
      for(const kw of chunk){
        const stat=byTitle.get(kw)||{sum:0,peakMonth:'',peakVal:0};
        const rel=Math.round((stat.sum/anchorSum)*1000)/1000;
        const status=classifyPeak(stat.sum,rel);
        const key=`${group.season}|${group.category}|${kw}`;
        entries[key]={
          keyword:kw,
          season:group.season,
          category:group.category,
          categoryLabel:group.categoryLabel,
          status,
          clickSum:stat.sum,
          relativeScore:rel,
          peakMonth:stat.peakMonth,
        };
        okCount++;
      }
    }catch(e){
      errCount++;
      console.error(`batch error (${group.season}/${group.category}):`,e.message);
    }
    await new Promise(r=>setTimeout(r,110));
  }
}

const summary={
  spring:{verified:0,mixed:0,excluded:0},
  summer:{verified:0,mixed:0,excluded:0},
  autumn:{verified:0,mixed:0,excluded:0},
};
for(const row of Object.values(entries)){
  if(summary[row.season]&&Object.hasOwn(summary[row.season],row.status)){
    summary[row.season][row.status]++;
  }
}

const db={
  schema:'naver-season-peak-db/1',
  learnedAt:new Date().toISOString(),
  year:2026,
  seasons:SEASONS,
  totalEntries:Object.keys(entries).length,
  summary,
  entries,
};

await mkdir(dataRoot,{recursive:true});
const tmp=outFile+'.tmp';
await writeFile(tmp,JSON.stringify(db),'utf8');
await rename(tmp,outFile);
console.log(JSON.stringify({outFile,totalBatches,okCount,errCount,totalEntries:db.totalEntries,summary},null,2));
