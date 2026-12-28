import {readFileSync,statSync} from 'node:fs';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {explicitDetailFacts,explicitSeasonFacts} from './apparel-product-facts.mjs';
import {loadLearnedNaverTagsSync,clearLearnedTagCache} from './smartstore-tag-harvester.mjs';
import {stripOfficialChartBlocks} from './lotte-seo.mjs';

export const RESEARCH_INDEX=path.join(path.dirname(fileURLToPath(import.meta.url)),'research/apparel-tags/index.json');
const legacyResearchIndex=path.join(path.dirname(fileURLToPath(import.meta.url)),'data/apparel-tag-research/index.json');
const normalize=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
const NEGATIVE_RE_CACHE=new Map();
function negativeRegexFor(term){
 let re=NEGATIVE_RE_CACHE.get(term);
 if(!re){
  const esc=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  re=new RegExp('(?:^|[^가-힣])(?:무|비|노)'+esc+'|'+esc+'(?:이|가|는|은)?(?:없|아님|아닌|미사용|불포함|제외)');
  NEGATIVE_RE_CACHE.set(term,re);
 }
 return re;
}
function precomputeTags(tags){
 const out=[];
 for(let i=0;i<tags.length;i++){
  const tag=tags[i];
  if(!tag||tag.conflict||!/^\d+$/.test(tag.id))continue;
  const isSkirtDress=tag.reason==='explicit_skirt_dress';
  const isAccessory=tag.reason==='accessory_or_footwear_head';
  const isUnlockedAttr=tag.decision==='review'&&(tag.reason==='explicit_apparel_fit_attribute'||tag.reason==='standalone_trait_requires_product_evidence');
  const isInclude=tag.decision==='include';
  if(!isInclude&&!isSkirtDress&&!isAccessory&&!isUnlockedAttr)continue;
  const normName=normalize(tag.name);
  if(!normName)continue;
  out.push({
   id:tag.id,
   numId:Number(tag.id),
   name:tag.name,
   normName,
   firstChar:normName[0],
   recordId:tag.recordId,
   decision:tag.decision,
   reason:tag.reason,
   kind:tag.kind,
   isInclude,
   isSkirtDress,
   isAccessory,
   isUnlockedAttr,
  });
 }
 return out;
}
const PRECOMPUTED_BY_TAGS=new WeakMap();
export function getPrecomputedTags(index){
 const tags=index?.tags;
 if(!Array.isArray(tags))return [];
 let list=PRECOMPUTED_BY_TAGS.get(tags);
 if(!list){
  list=precomputeTags(tags);
  PRECOMPUTED_BY_TAGS.set(tags,list);
 }
 return list;
}
let cached=null,stamp='';const matches=new Map();

export async function importTagResearch(source,destination=RESEARCH_INDEX){
 const bytes=await readFile(source),d=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 if(d.schema_version!=='smartstore-apparel-tag-research/2.0.0'||!Array.isArray(d.observed_tags)||!Array.isArray(d.inferred_classifications)||!Array.isArray(d.evidence_rows))throw Error('지원하는 태그 조사 자료 형식이 아닙니다.');
 const observed=new Map(),pairs=new Set(),evidence=new Map(d.evidence_rows.map(e=>[e.evidence_id,e]));
 for(const t of d.observed_tags){
  if(!/^\d+$/.test(t.id)||typeof t.observed_name!=='string'||!t.observed_name.trim()||observed.has(t.tag_record_id)||pairs.has(t.id))throw Error('태그 ID·명칭 중복 또는 형식을 확인해 주세요.');
  if(!t.evidence_ids?.length||t.evidence_ids.some(id=>{const e=evidence.get(id);return !e||e.tag_record_id!==t.tag_record_id||e.id!==t.id||e.observed_name!==t.observed_name;}))throw Error('태그 관측 근거가 일치하지 않습니다.');
  observed.set(t.tag_record_id,t);pairs.add(t.id);
 }
 const tags=d.inferred_classifications.map(c=>{
  const t=observed.get(c.tag_record_id);if(!t||t.id!==c.id||t.observed_name!==c.observed_name)throw Error('태그 분류와 원본 명칭이 다릅니다.');
  return {id:t.id,name:t.observed_name,recordId:t.tag_record_id,evidenceIds:t.evidence_ids,decision:c.decision,reason:c.reason_code,kind:c.kind,conflict:!!t.conflict};
 });
 if(tags.length!==observed.size||new Set(tags.map(t=>t.id)).size!==tags.length)throw Error('태그 분류 수가 원본과 다릅니다.');
 const index={schema:'apparel-tag-local-index/1',sourceHash:createHash('sha256').update(bytes).digest('hex'),generatedAt:d.export_metadata?.generated_at,importedAt:new Date().toISOString(),observedCount:tags.length,tags};
 await mkdir(path.dirname(destination),{recursive:true});await writeFile(destination+'.tmp',JSON.stringify(index));await rename(destination+'.tmp',destination);
 return {count:tags.length,sourceHash:index.sourceHash};
}

export function clearTagResearchCache(){
 cached=null;stamp='';matches.clear();clearLearnedTagCache();
}

export function loadTagResearch(file=RESEARCH_INDEX,{includeLearned=true}={}){
 try{
  const learned=includeLearned&&file===RESEARCH_INDEX?loadLearnedNaverTagsSync():[];
  const stat=statSync(file),key=file+':'+stat.mtimeMs+':'+stat.size+':L'+learned.length;
  if(key!==stamp){
   const d=JSON.parse(readFileSync(file,'utf8'));
   if(d.schema!=='apparel-tag-local-index/1'||!Array.isArray(d.tags))throw Error('태그 자료 형식을 확인해 주세요.');
   let mergedTags=d.tags;
   if(learned.length){
    const existingIds=new Set(d.tags.map(t=>String(t.id)));
    const extra=learned.filter(t=>!existingIds.has(String(t.id)));
    if(extra.length)mergedTags=[...d.tags,...extra];
   }
   cached={...d,baseCount:d.tags.length,learnedCount:mergedTags.length-d.tags.length,tags:mergedTags};
   getPrecomputedTags(cached);
   stamp=key;matches.clear();
  }
  return cached;
 }catch(e){if(e.code==='ENOENT')return file===RESEARCH_INDEX?loadTagResearch(legacyResearchIndex,{includeLearned}):null;throw e;}
}

function productDescription(text){
 return stripOfficialChartBlocks(text)
  .replace(/착용\s*시기[^가-힣]*봄\s+여름\s+가을\s+겨울[\s\S]*?(?=스타일\s*코드|제품\s*소재|제조\s*국|$)/g,' ')
  .split(/소비자\s*분쟁\s*해결\s*기준|품질\s*보증\s*기준|봉제\s*불량\s*[,，]\s*원단\s*불량/)[0];
}

// Parse the complete label using supported garment meanings and evidenced
// attributes. Family guesses and character substrings alone never qualify.
export function matchResearchTags(product,index,{limit=60}={}){
 if(!index)return [];
 const name=product.rawName||product.name,source=normalize(name);
 const verifiedFacts=product.researchFacts?.style===product.style&&product.researchFacts?.sourceUrl===product.sourceUrl?product.researchFacts:null;
 const description=productDescription(product.officialDescription),imageText=productDescription(verifiedFacts?.text);
 const features=verifiedFacts?.text?explicitDetailFacts(imageText):verifiedFacts?.features||[];
 const facts=[source,description,...features,...(verifiedFacts?.visualFeatures||[])].map(normalize).join(' ');
 const seasons=new Set([...explicitSeasonFacts([name,description].join('\n')),...features,...(verifiedFacts?.seasonTableSelection||[])]);
 for(const match of String(name||'').matchAll(/(?:^|[\s(/])(봄|여름|가을|겨울|썸머)(?:용)?(?=$|[\s/)])/g))seasons.add(match[1]==='썸머'?'여름':match[1]);
 const verified=product.noticeVerified||/^(?:공식 이미지 대조 완료$|공식 고시 RapidOCR · 소재·혼용률 확인$|공식 고시 OCR 일치 · )/.test(product.fieldStatus?.material||'');
 const material=verified?normalize(product.material):'';
 const fabricText=[name,description].join('\n');
 const wool=material?/(?:울|양모|(?<![가-힣])모)\d/.test(material):/(?<![가-힣])(?:울|양모)(?=$|[\s,%)\d]|혼방|캐시미어|원단|원사|소재|니트|코트|자켓|가디건|스웨터)/.test(fabricText);
 const cashmere=material?/캐시미어\d/.test(material):/캐시미어(?!\s*(?:처럼|같은|느낌|터치|라이크|에\s*준|와\s*유사))(?=$|[\s,%)\d]|혼방|원단|원사|소재|니트|코트|자켓|가디건|스웨터)/.test(fabricText);
 const mixedStripe=/\bSLD\b/i.test(name)&&/\bSTR\b/i.test(name)||/솔리드(?:와|및|[,·/])\s*스트라이프/.test(description);
 const tokens=[];const add=(names,allowed,type='feature')=>{for(const name of names){const term=normalize(name);tokens.push({name:term,allowed:!!allowed&&!negativeRegexFor(term).test(facts),type});}};
 const kinds=[
  ['벨트',/벨트|허리띠/,['벨트','허리띠']],
  ['머플러',/머플러|목도리/,['머플러','목도리']],
  ['양말',/양말|삭스/,['양말']],
  ['볼캡',/볼캡|야구모자|캡모자/,['볼캡','야구모자','캡모자','모자']],
  ['비니',/비니/,['비니','모자']],
  ['버킷햇',/버킷햇|벙거지/,['버킷햇','벙거지','모자']],
  ['모자',/모자/,['모자']],
  ['장갑',/(?<!니트릴)장갑|글러브/,['장갑']],
  ['우산',/우산/,['우산']],
  ['토트백',/토트백|에코백|쇼퍼백/,['토트백','에코백','가방']],
  ['백팩',/백팩|배낭/,['백팩','배낭','가방']],
  ['가방',/가방|크로스백|숄더백/,['가방','크로스백','숄더백']],
  ['내의',/발열내의|보온내의|히트텍|내복|내의/,['내의','내복','이너웨어','티셔츠','상의']],
  ['트렁크',/트렁크/,['트렁크','팬티','속옷']],
  ['브리프',/브리프|삼각팬티/,['브리프','팬티','속옷']],
  ['드로즈',/드로즈/,['드로즈','팬티','속옷']],
  ['탱크탑',/탱크탑|머슬티|캐미솔|뷔스티에/,['탱크탑','캐미솔','뷔스티에','나시','나시티','나시티셔츠','티셔츠','티','상의']],
  ['후드집업',/후드(?:풀)?집업|집업후드|후드지퍼|후디집업/,['후드집업','집업후드','집업후드티','자켓','재킷','점퍼']],
  ['원피스',/원피스|드레스/,['원피스','드레스']],
  ['스커트',/스커트|치마/,['스커트','치마']],
  ['레깅스',/레깅스/,['레깅스','팬츠','바지']],
  ['래쉬가드',/래쉬가드|래시가드/,['래쉬가드','래시가드','수영복']],
  ['수영복',/수영복/,['수영복']],
  ['잠옷',/잠옷|파자마/,['잠옷','파자마','홈웨어']],
  ['블라우스',/블라우스/,['블라우스','셔츠','상의']],
  ['바람막이',/바람막이|윈드브레이커/,['바람막이','윈드브레이커','자켓','재킷','점퍼','아우터']],
  ['조거팬츠',/조거팬츠|조거바지/,['조거팬츠','조거바지','팬츠','바지']],
  ['반바지',/반바지|쇼츠/,['반바지','쇼츠','팬츠','바지']],
  ['슬랙스',/슬랙스/,['슬랙스','팬츠','바지']],
  ['청바지',/청바지|데님팬츠|데님바지|데님(?=$|[（(])/,['청바지','데님팬츠','데님바지','팬츠','바지']],
  ['맨투맨',/맨투맨|스웨트셔츠|스웻셔츠/,['맨투맨','스웨트셔츠','스웻셔츠','티셔츠','티']],
  ['가디건',/가디건|카디건/,['가디건','카디건']],
  ['조끼',/조끼|베스트/,['조끼','베스트']],
  ['후드티',/후드티|후디/,['후드티','티셔츠','티']],
  ['티셔츠',/티셔츠|긴팔티|반팔티|카라티|폴로티/,['티셔츠','티']],
  ['니트',/니트(?!릴)|스웨터|풀오버/,['니트','스웨터','풀오버']],
  ['셔츠',/(?<!티)셔츠|남방/,['셔츠','남방']],
  ['패딩',/패딩|푸퍼|다운자켓|다운점퍼/,['패딩','푸퍼']],
  ['코트',/코트/,['코트']],
  ['자켓',/자켓|재킷|점퍼|블레이저|셔켓|파카|야상|블루종|(?:플리스|후리스).*집업/,['자켓','재킷','점퍼','블레이저','야상','블루종','셔켓']],
  ['바지',/팬츠|바지/,['바지','팬츠']]
 ];
 const hoodPullover=/후드풀오버/.test(source)&&!/니트|스웨터/.test(source);
 const sweatshirtPullover=/풀오버/.test(source)&&/플리스|후리스|테리|쭈리/.test(source)&&!/니트|스웨터/.test(source)&&product.sourceCategory?.some?.(category=>/맨투맨/.test(category));
 const detectedKind=hoodPullover?'후드티':sweatshirtPullover?'맨투맨':null;
 const kind=detectedKind?kinds.find(([type])=>type===detectedKind):kinds.find(([,re])=>re.test(source));if(!kind)return [];
 const garments=new Set(kind[2]);
 const isAccessoryKind=['벨트','머플러','양말','볼캡','비니','버킷햇','모자','장갑','우산','토트백','백팩','가방'].includes(kind[0]);
 if(kind[0]==='가디건'&&/니트|스웨터/.test(source))garments.add('니트');
 if(['코트','자켓','가디건','후드집업'].includes(kind[0]))garments.add('아우터');
 if(['맨투맨','티셔츠','니트','가디건','셔츠','블라우스','후드티','후드집업'].includes(kind[0]))garments.add('상의');
 if(kind[0]==='패딩'&&!/조끼|베스트/.test(source))for(const word of ['점퍼','자켓','재킷','아우터'])garments.add(word);
 const allGarments=new Set(kinds.flatMap(k=>k[2]).concat(['아우터','원피스','스커트','레깅스','잠옷','수영복','수트','정장','세트','가디건']));
 for(const g of allGarments)add([g],garments.has(g),'garment');
 add(['남성','남자','남성용','남자용'],product.gender==='남성','gender');add(['여성','여자','여성용','여자용'],product.gender==='여성','gender');add(['남녀공용','공용','유니섹스'],/남녀공용|유니섹스/.test(facts),'gender');
 const rules=[
  [['트레이닝'],/트레이닝/.test(facts)],[['오버사이즈'],/오버핏|루즈핏|오버사이즈/.test(facts)],
  [['반집업','하프집업'],/반집업|하프집|쿼터집/.test(facts)],[['크롭','크롭핏'],/크롭/.test(facts)],[['하이웨스트'],/하이웨스트/.test(facts)],[['부츠컷'],/부츠컷/.test(facts)],
  [['스키니','스키니핏'],/스키니/.test(facts)],[['배기','배기핏'],/배기/.test(facts)],[['스트레이트','스트레이트핏','일자'],/스트레이트|일자/.test(facts)],
  [['배럴','배럴핏'],/배럴/.test(facts)],
  [['퀼팅','누빔'],/퀼팅|누빔/.test(facts)],[['어니언'],/어니언/.test(facts)],
  [['나일론'],/나일론/.test(facts+material)],[['폴리에스터','폴리에스테르'],/폴리에스터|폴리에스테르/.test(facts+material)],
  [['아크릴'],/아크릴/.test(facts+material)],[['레이온','인견'],/레이온|인견/.test(facts+material)],[['모달'],/모달/.test(facts+material)],
  [['실크'],/실크/.test(facts+material)],[['시폰'],/시폰/.test(facts)],[['새틴'],/새틴/.test(facts)],
  [['인조가죽','합성피혁','합성가죽'],/인조가죽|합성피혁|합성가죽/.test(facts+material)],[['가죽','레더','소가죽'],/가죽|레더/.test(facts+material)&&!/인조가죽|합성피혁|합성가죽|페이크레더/.test(facts+material)],
  [['구스','구스다운','거위털'],/구스|거위털/.test(facts+material)],[['덕다운','오리털'],/덕다운|오리털/.test(facts+material)],[['다운'],/구스|거위털|덕다운|오리털|다운\d/.test(facts+material)],
  [['코듀로이','골덴'],/코듀로이|골덴/.test(facts)],[['메리노울'],/메리노/.test(facts+material)],
  [['옥스포드'],/옥스포드/.test(facts)],[['포플린'],/포플린/.test(facts)],[['피케'],/피케/.test(facts)],[['시어서커'],/시어서커/.test(facts)],[['플란넬'],/플란넬/.test(facts)],
  [['스웨이드'],/스웨이드/.test(facts)],[['트위드'],/트위드/.test(facts)],[['트러커'],/트러커/.test(facts)],[['트렌치'],/트렌치/.test(facts)],[['발마칸'],/발마칸/.test(facts)],[['맥'],/맥코트/.test(facts)],
  [['치노'],/치노/.test(facts)],[['카고'],/카고/.test(facts)],[['버뮤다'],/버뮤다/.test(facts)],
  [['쭈리'],/쭈리|프렌치테리|frenchterry/.test(facts)],[['특양면'],/특양면/.test(facts)],[['기모'],/기모|브러시드/.test(facts)],[['양기모'],/양기모/.test(facts)],
  [['히든밴딩'],/히든밴딩/.test(facts)],[['밴딩'],/밴딩/.test(facts)],
  [['테이퍼드','테이퍼드핏'],/테이퍼드/.test(facts)],[['레귤러핏','스탠다드핏'],/레귤러핏|스탠다드핏/.test(facts)],[['와이드','와이드핏'],/(?<!세미)와이드/.test(facts)],[['세미와이드'],/세미와이드/.test(facts)],[['슬림','슬림핏'],/슬림/.test(source)||/슬림핏|슬림한실루엣/.test(facts)],[['오버핏','루즈핏'],/오버핏|루즈핏|오버사이즈/.test(facts)],
  [['긴팔','긴소매'],/긴팔|긴소매/.test(facts)],[['반팔','반소매'],/반팔|반소매/.test(facts)],[['민소매','슬리브리스'],/민소매|슬리브리스/.test(facts)],
  [['5부'],/5부|버뮤다/.test(facts)],[['7부'],/7부/.test(facts)],[['9부'],/9부/.test(facts)],[['미디'],/미디/.test(facts)],
  [['후드','후디'],/후드|후디/.test(facts)],[['집업','지퍼'],/집업|지퍼|풀집|하프집|쿼터집/.test(facts)],[['풀집업'],/풀집업|풀집|fullzip/.test(facts)],[['카라','칼라','폴로'],/카라|칼라|폴로/.test(facts)],[['오픈카라'],/오픈카라/.test(facts)],
  [['라운드','라운드넥','크루넥'],/라운드|크루넥/.test(facts)],[['브이넥','v넥'],/브이넥|v넥/.test(facts)],[['터틀넥','목폴라'],/터틀넥|목폴라/.test(facts)],[['모크넥','하이넥','반목'],/모크넥|목넥|하이넥|반목/.test(facts)],[['헨리넥'],/헨리넥/.test(facts)],
  [['꽈배기','케이블'],/꽈배기|케이블/.test(facts)],[['골지','리브드'],/골지|리브드/.test(facts)],[['플리츠'],/플리츠/.test(facts)],[['와플'],/와플/.test(facts)],[['아가일'],/아가일/.test(facts)],[['체크'],/체크/.test(facts)],[['스트라이프','단가라'],!mixedStripe&&/스트라이프|단가라/.test(facts)],
  [['무지'],!mixedStripe&&/무지|솔리드/.test(facts)],
  [['숏','쇼트'],/숏|쇼트/.test(facts)],[['롱'],/롱/.test(facts)],[['초경량','경량'],/경량/.test(facts)],[['단추','버튼'],/단추|버튼/.test(facts)],[['빅사이즈'],/빅사이즈/.test(facts)],
  [['발열'],/발열|히트텍/.test(facts)],[['보온','방한'],/보온|방한|발열|패딩|다운|기모/.test(facts)],[['방풍'],/방풍|바람막이|윈드브레이커/.test(facts)],[['발수'],/발수/.test(facts)],[['냉감','쿨'],/냉감|쿨링|쿨맥스|쿨(?=[가-힣]|$)/.test(facts)],
  [['양면','리버시블'],/양면|리버시블/.test(facts)],[['핀버클'],/핀버클|버클/.test(facts)],[['자동'],/자동/.test(facts)],[['정장','오피스','출근'],/정장|오피스|출근|슬랙스|포멀|핀버클/.test(facts)],[['캐주얼'],/캐주얼|데일리|벨트|면바지|치노|맨투맨|후드/.test(facts)],[['이너','레이어드'],/이너|레이어드/.test(facts)],
  [['면','코튼'],/코튼(?!라이크)|면\d/.test(source)||(/코튼|면\d/.test(material))||(!verified&&/코튼(?:혼방|원단|소재)|면\d/.test(facts))],[['울','모직'],wool],[['캐시미어'],cashmere],[['린넨','리넨'],/린넨|리넨/.test(facts+material)],
  [['스판','스트레치'],/스판|스트레치/.test(facts)||/폴리우레탄[1-9]/.test(material)],[['데님'],/데님|청바지/.test(facts)],[['플리스','후리스'],/플리스|후리스/.test(facts)],
  [['봄'],seasons.has('봄')],[['여름','썸머'],seasons.has('여름')],[['가을'],seasons.has('가을')],[['겨울'],seasons.has('겨울')]
 ];
 for(const [names,allowed] of rules)add(names,allowed);
 tokens.sort((a,b)=>b.name.length-a.name.length);
 // 첫 글자 버킷 인덱싱 + 허용 첫 글자 셋으로 O(N*M) 선형 탐색 제거 (10배+ 고속화)
 const tokensByChar=new Map();
 const allowedFirstChars=new Set();
 for(let i=0;i<tokens.length;i++){
  const t=tokens[i];
  const ch=t.name[0];
  let bucket=tokensByChar.get(ch);
  if(!bucket){bucket=[];tokensByChar.set(ch,bucket);}
  bucket.push(t);
  if(t.allowed)allowedFirstChars.add(ch);
 }
 const precomputed=getPrecomputedTags(index);
 const kindNorm=normalize(kind[0]);
 const isSkirtOrDress=kind[0]==='원피스'||kind[0]==='스커트';
 const result=[];
 for(let i=0;i<precomputed.length;i++){
  const tag=precomputed[i];
  if(!allowedFirstChars.has(tag.firstChar))continue;
  const scopeException=tag.isSkirtDress&&isSkirtOrDress;
  const accessoryException=tag.isAccessory&&isAccessoryKind;
  const unlockedAttrException=tag.isUnlockedAttr;
  const effectiveKind=unlockedAttrException?'conditional_attribute':(accessoryException?'garment':tag.kind);
  const allowedDecision=tag.isInclude||scopeException||accessoryException||unlockedAttrException;
  if(!allowedDecision||(!scopeException&&!accessoryException&&effectiveKind!=='garment'&&effectiveKind!=='conditional_attribute'))continue;
  let rest=tag.normName,valid=true,garment=false,parent=false,garmentCount=0,genderCount=0,featureScore=0;
  const features=[];
  while(rest){
   const bucket=tokensByChar.get(rest[0]);
   if(!bucket){valid=false;break;}
   let token=null;
   for(let j=0;j<bucket.length;j++){
    if(rest.startsWith(bucket[j].name)){token=bucket[j];break;}
   }
   if(!token||!token.allowed){valid=false;break;}
   if(token.type==='garment'){garment=true;garmentCount++;if(token.name!==kindNorm)parent=true;}
   else if(token.type==='gender'){genderCount++;}
   else if(token.type==='feature'){
    features.push(token.name);
    featureScore+=(token.name==='봄'||token.name==='여름'||token.name==='썸머'||token.name==='가을'||token.name==='겨울')?1:10;
   }
   rest=rest.slice(token.name.length);
  }
  if(!valid||(!garment&&!genderCount&&!features.length)||((effectiveKind==='garment'||scopeException||accessoryException)&&!garment)||(effectiveKind==='conditional_attribute'&&(garment||!features.length)))continue;
  result.push({id:tag.id,numId:tag.numId,name:tag.name,recordId:tag.recordId,features,parent,gender:genderCount>0,score:featureScore+(tag.normName.endsWith(kindNorm)?20:0)+genderCount*8-Math.max(0,garmentCount-1)*3});
 }
 result.sort((a,b)=>b.score-a.score||a.name.length-b.name.length||a.numId-b.numId);
 const genderParent=result.filter(t=>t.parent&&t.gender&&!t.features.length).sort((a,b)=>Number(b.name.startsWith(product.gender||' '))-Number(a.name.startsWith(product.gender||' '))||Number(b.name.endsWith('티셔츠'))-Number(a.name.endsWith('티셔츠')))[0];
 const sleeveParent=result.filter(t=>t.parent&&t.gender&&t.features.length===1&&t.features.some(f=>['긴팔','긴소매','반팔','반소매','민소매'].includes(f))).sort((a,b)=>Number(b.name.startsWith(product.gender||' '))-Number(a.name.startsWith(product.gender||' '))||Number(b.name.endsWith('티셔츠'))-Number(a.name.endsWith('티셔츠')))[0];
 return [...new Map([result[0],genderParent,sleeveParent,...result].filter(Boolean).map(t=>[t.id,t])).values()].slice(0,limit);
}

export function researchForProduct(product){
 const index=loadTagResearch();if(!index)return {configured:false,count:0,candidates:[],titleTerms:[]};
 const key=JSON.stringify([stamp,product.style,product.sourceUrl,product.rawName,product.name,product.gender,product.sourceCategory,product.material,product.noticeVerified,product.fieldStatus?.material,product.officialDescription,product.researchFacts]);
 if(matches.has(key))return matches.get(key);
 const candidates=matchResearchTags(product,index),result={configured:true,count:index.observedCount,sourceHash:index.sourceHash,candidates,titleTerms:candidates.filter(t=>t.features.length&&t.name.length<=16).slice(0,8).map(t=>t.name)};
 if(matches.size>=100)matches.clear();matches.set(key,result);return result;
}
