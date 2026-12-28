import {sourceBenefitRecipes} from './smartstore-benefit-recipes.mjs';
export function officialImageBenefitText(text){return String(text||'').split(/(?:^|\n)\s*(?:DETAIL\s*SIZE|CHECK\s*UP|INFORMATION)\b/i)[0];}
// Only purchase benefits belong on these cards. Tables and feature names are not benefits.
const benefitPattern=/(?:보풀\s*(?:방지|을\s*줄)|깃털.{0,35}빠짐.{0,15}최소|고급스러|차가운\s*공기.{0,20}차단|내구|볼륨감.{0,15}유지|실루엣.{0,20}(?:무너지지\s*않|안정적으로\s*받쳐)|형태감.{0,12}살려|안정적|균형\s*잡힌|찬바람|부드|소프트|탄탄|보온|따뜻|포근|가벼|가볍|경량|쾌적|유연|신축|사방\s*스판|가로\s*\/\s*세로\s*양방향|통기|흡습|속건|시원|편안|편하|여유|넉넉|부담.{0,8}(?:적|덜|줄|않)|활동성|움직임|조절|수납|실용|활용|매치|코디|레이어드|연출|어우러|어울|포인트|감각적|세련|입체감|(?:수축|변형).{0,12}(?:최소|방지|줄)|환경.{0,15}줄)/;
const genericTitle=/^(?:원단|소재|핏과 실루엣|여밈 디테일|디자인 포인트|가공 포인트|스타일링|상품정보|제품정보)$/;
function cleanSource(text){
 const value=String(text||'');
 const fits=value.match(/(?:슬림|레귤러|레글러|루즈|와이드|오버)\s*핏/g)||[];
 const unknownAcronym=(value.match(/\b[A-Z]{2,5}\b/g)||[]).some(word=>!['FIT','REGULAR','RELAXED','SLIM','WIDE','OVER','SPAN','POLY','GG','GSM','SQM','YD','RIB','NECK','CREW','FRENCH','TERRY','PTT','YKK','CVC','HEAT','COOL','WARM','DRY','WOOL','MODAL','NYLON','RAYON','DENIM','LINEN','SILK','LYCRA','NYC','UPF','SPF','UV','MHG','MER','WR','PD','CIRE','DUCK','DOWN'].includes(word));
 const brokenNumber=/[가-힣]\s+\d+(?:\s+\d+)+\s+[가-힣]|[가-힣]\s+\d{2,}\s+[가-힣]/.test(value);
 return !brokenNumber&&!/^\s*(?:유지하며|더하며|살리며|제공하며|높이며)\s*[,，]/.test(value)&&!unknownAcronym&&!/[\uFFFD\[\]{}=|\\]/.test(value)&&!/[A-Za-z][A-Za-z0-9]*\]/.test(value)&&new Set(fits.map(s=>s.replace(/\s/g,''))).size<2;
}
function completeCopy(text){const value=String(text).replace(/[.!?]+$/,'').trim();return !/[,，;:]$/.test(value)&&!/(?:부터|으로|위한|통해|이며|으며|하며|하고|하지만|(?:어|아|해|여)도|더해진|경량|로|며|좋|했|였|렸|췄|줬|뒀|웠|었|았|있|없|한|된|되는|있는|없는|하는|좋은|위해|살린|높인|높은|낮은|깊은|넓은|좁은|짧은|긴|큰|작은|빠른|느린|강한|약한|두툼|도톰|특징인|높이고|줄이고|더하고|살리고|원단에|소재에|디자인에|할|될|을|를|수|및|거나)$/.test(value);}
function finishSourceClause(text){
 // Splitting "강화했으며" leaves "강화했". Finish only the past-tense
 // ending; the claim and its full original evidence remain unchanged.
 return /(?:했|였|렸|췄|줬|뒀|웠|었|았)$/.test(text)?text+'습니다':text;
}
export function officialBenefitSentences(source){
 const sections=String(source||'')
  .replace(/\\n/g,'\n')
  .split(/\s*[•●]\s*/)
  .map(section=>section
   .split(/(?:^|\n)\s*(?:DETAIL\s*SIZE|CHECK\s*UP|INFORMATION|착용\s*시기|두께\s*감|상의\s*핏|하의\s*핏|제품\s*소재|품질\s*보증)(?=\s|$|[:：])/i)[0]
   // 문단 맨 앞 정상 상품명 태그([후드 덕다운 푸퍼] 등)만 벗겨내고 깨진 대괄호는 유지
   .replace(/(?:^|\n)\s*\[[가-힣0-9A-Za-z\s·/&-]{2,30}\]\s*/g,'\n\n')
   // 줄바꿈 없이 이어 붙은 POINT 01 (...) / 1) ... 2) ... / 명사 종결 경계를 독립 문단(\n\n)으로 분리
   .replace(/(?<=[^\n])\s+(?=POINT\s*0?[1-9]\b)/gi,'\n\n')
   .replace(/(?<=^|\n)\s*POINT\s*0?[1-9]\s*(?:[（(][^）)]+[）)])?\s*/gi,'\n\n')
   .replace(/(?<=^|\s)[1-9]\)\s*/g,'\n\n')
   .replace(/(?<=(?:제공|연출|유지|완성|확보|가능|높임|줄임|더함|살림|형성|마감|개선))\s+(?=(?:[가-힣0-9])(?!(?:여부|성\b)))/g,'\n\n')
  );
 const paragraphs=sections.flatMap(section=>section.split(/\n\s*\n/));
 // Join wrapped image prose before splitting sentences. Individual caption lines
 // are a fallback, and still have to state a complete, legible benefit.
 return [...paragraphs.flatMap(p=>p.replace(/\n+/g,' ').split(/(?<=[.!?])\s+/)),...paragraphs.flatMap(p=>p.split(/\n+/))]
  .map(s=>s.replace(/\s+/g,' ').trim()).filter(s=>s&&cleanSource(s)&&completeCopy(s));
}
function benefitTitle(text){
 if(/조절/.test(text))return /핏|둘레|허리|스트링|밑단/.test(text)?'원하는 핏으로 조절':'여밈을 편하게 조절';
 for(const [pattern,title] of [
  [/환경.{0,30}(?:부담|줄)/,'환경 부담을 줄인 선택'],
  [/(?:활동성|움직임)/,'움직임은 편안하게'],
  [/(?:수축[^.]*최소)/,'세탁 후에도 안정적으로'],
  [/(?:조절)/,'원하는 핏으로 조절'],
  [/(?:수납)/,'소지품을 간편하게'],
  [/(?:균형\s*잡힌|체형.{0,12}어울)/,'균형 잡힌 실루엣'],
  [/(?:매치|코디|활용|어울|어우러)/,'다양한 코디에 활용'],
  [/(?:보온|따뜻|포근)/,'쌀쌀할 때도 따뜻하게'],
  [/(?:부드|소프트)/,'부드러운 착용감'],
  [/(?:탄탄)/,'탄탄한 착용감'],
  [/(?:안정적|받쳐)/,'안정적인 실루엣'],
  [/(?:통기|쾌적|흡습|속건|시원)/,'쾌적한 착용감'],
  [/(?:유연|신축)/,'움직임에 맞춰 유연하게'],
  [/(?:가벼|가볍|경량)/,'가벼운 착용감'],
  [/(?:편안|편하|여유|넉넉)/,'편안한 착용감'],
  [/(?:포인트|감각적|세련|입체감)/,'포인트 있게 연출'],
 ])if(pattern.test(text))return title;
 return null;
}
// Extract short, complete source clauses locally; never invent a benefit from a noun.
export function officialProsePoints(source,existing=[],limit=4){
 const rules=[
  {kind:'가공 포인트',feature:/(?:가공|워싱|워시|브러시|브러쉬|기모|코팅)/,claim:/(?:수축|최소|방지|촉감|터치|부드|보온|따뜻|입체|자연|적용)/},
  {kind:'원단',feature:/(?:원단|소재|조직|짜임|니트|저지|코튼|면|울|캐시미어|린넨|리넨|모달|레이온|나일론|폴리에스터|충전재)/,claim:/(?:부드|탄탄|촉감|보온|신축|통기|흡습|흡한|속건|가벼|경량|쾌적|유연|소프트|시원|따뜻|포근|입체|텍스처|안정적|받쳐|조직감)/},
  {kind:'핏과 실루엣',feature:/(?:핏|실루엣|라인|기장|길이|어깨선|허리선)/,claim:/(?:여유|슬림|와이드|레귤러|오버|넉넉|좁아|넓어|떨어|덮|밀착|편안|조절|크롭|롱|숏|스트레이트|테이퍼드|플레어|A라인|균형|어울|자연스럽|안정적|받쳐)/},
  {kind:'여밈 디테일',feature:/(?:단추|버튼|여밈|지퍼|스트링|비조|벨트|밴딩|밴드)/,claim:/(?:조절|탈부착|분리|오픈|투웨이|양방향|편안|적용|더했|더해|갖추|구성|디테일)/},
  {kind:'디자인 포인트',feature:/(?:포켓|주머니|슬릿|트임|턱|플리츠|셔링|자수|프린트|패턴|스티치|절개|배색|카라|칼라|넥|후드|소매|커프스|케이블|립)/,claim:/(?:디자인|디테일|적용|더했|더해|갖추|구성|연출|조절|활동|수납|포인트|짜임|탈부착|분리)/},
  {kind:'스타일링',feature:/(?:레이어드|스타일링|스타일|매치|코디)/,claim:/(?:활용|연출|어울|좋|편안|가능|쉽|자연)/},
 ];
 const norm=x=>String(x).replace(/[\s.!?]+/g,'');
 const used=new Set(),points=[];
 const sentences=officialBenefitSentences(source);
 for(const sentence of sentences){
  if(/(?:없(?:는|습니다|음)|아닌|아닙니다|미확인|확인\s*필요|추정|검토가?\s*필요)/.test(sentence)||/^POINT\s*\d|^STYLE[.:]|^SIZE|^COLOR|^소재[ :]|^혼용률[ :]/i.test(sentence))continue;
  // A long sentence may contain multiple independent clauses, but never cut at a character limit.
  const clauses=sentence.split(/[,，]|(?:으며|으며서|으며도|으며,|하고|하며|되며|이며|으로서|사용해)\s+/).map(c=>c.trim()).filter(Boolean);
  for(const rule of rules){
   if(used.has(rule.kind)||(rule.kind==='핏과 실루엣'&&existing.some(p=>rule.feature.test(p.title+' '+p.description)))||!rule.feature.test(sentence)||!rule.claim.test(sentence))continue;
   const candidates=[sentence,...clauses].map(finishSourceClause);
   const clause=candidates.find(c=>c.length>=8&&c.length<=41&&rule.feature.test(c)&&rule.claim.test(c)&&benefitPattern.test(c)&&completeCopy(c)&&!/(?:및|와|과|으로|하고|하며|위한|통해|보다|또는|또한|\d)$/.test(c));
   if(!clause)continue;
   let description=clause.replace(/[.!?]+$/,'');
   // Keep the source phrase intact rather than appending an inferred performance claim.
   description=description.trim()+'.';
   if(existing.some(p=>(norm(p.evidence).includes(norm(clause))||norm(clause).includes(norm(p.evidence)))||norm(p.description)===norm(description))||points.some(p=>norm(p.description)===norm(description)))continue;
   const isGimoWarmth=t=>/(?:기모|브러[시쉬]드)/.test(t)&&/(?:보온|따뜻|포근)/.test(t);
   if(isGimoWarmth(clause)&&[...existing,...points].some(p=>isGimoWarmth(p.title+' '+p.description+' '+(p.evidence||''))))continue;
   const point={title:benefitTitle(clause),description,evidence:sentence};
   if(existing.some(p=>p.title===point.title)||points.some(p=>p.title===point.title))continue;
   if(compactSellingPoint(point)){points.push(point);used.add(rule.kind);}
   if(points.length+existing.length>=limit)return points;
  }
 }
 return points;
}
// Display copy is brief; full official sentences remain in evidence only.
export function compactSellingPoint(point){
 const benefit=text=>benefitPattern.test(text)||/일자로\s*떨어|깊(?:은|이\s*있는)\s*(?:색감|컬러)/.test(text);
 return !!point?.title&&!!point?.description&&point.title.length<=18&&point.description.length<=42&&point.title!==point.description&&!genericTitle.test(point.title)&&cleanSource(point.title+' '+point.description)&&completeCopy(point.description)&&benefit(point.title+' '+point.description)&&(!point.evidence||(cleanSource(point.evidence)&&benefit(point.evidence)))&&!/[.…]$/.test(point.title)&&!/[.…]$/.test(point.description.replace(/\.$/,''));
}
function extractOfficialSellingPoints(description,limit=4){
 const text=String(description||'').replace(/\s+/g,' ');const points=[],covered=new Set(),labels=new Map();
 const sections=[...String(description||'').matchAll(/POINT\s*0?[1-9]\s*[（(]([^）)]+)[）)]/gi)].map(m=>m[1].trim());
 const finish=()=>[...points,...officialProsePoints(description,points,limit)].filter(compactSellingPoint).sort((a,b)=>{const rank=p=>{const i=sections.indexOf(labels.get(p));return i<0?99:i;};return rank(a)-rank(b);}).slice(0,limit);
 // Shared apparel features: use only an affirmative, explicit source sentence.
 const sentences=officialBenefitSentences(description);
 for(const [pattern,title,copy,label] of [
  [/(?:ECOLOFT|에코로프(?:트)?)[^.]*충전재[^.]*(?:보온|따뜻)|따뜻[^.]*에코로프(?:트)?[^.]*충전재/,'쌀쌀할 때도 따뜻하게','에코로프트 충전재로 따뜻하게 입어요.','충전재'],
  [/입체적인\s*패턴[^.]*(?:편안한\s*활동성)/,'움직임은 편안하게','입체 패턴 설계로 편안한 활동성을 더했어요.','활동성'],
  [/다양한\s*아이템[^.]*믹스\s*매치[^.]*세미\s*포멀/,'다양한 코디에 두루','데일리부터 세미 포멀까지 폭넓게 코디해요.','스타일링'],
  [/(?:폐원단|재활용)[^.]*충전재[^.]*환경[^.]*부담[^.]*줄/,'환경 부담을 줄인 선택','재활용 원료를 활용해 환경 부담을 줄였어요.','환경'],
  [/(?:부드러[^.]*페이크\s*스웨이드|페이크\s*스웨이드[^.]*부드러)/,'부드러운 스웨이드 결감','부드러운 결감의 페이크 스웨이드 외피.','원단'],
  [/마이크로\s*볼\s*타입[^.]*(?:충전재|패딩)[^.]*(?:보온|포근)/,'보온성을 담은 충전재','마이크로 볼타입 패딩 충전재의 보온성.','충전재'],
  [/(?:여유[^.]*릴렉스\s*핏|릴렉스\s*핏[^.]*여유)/,'여유로운 릴렉스핏','여유 있게 떨어지는 릴렉스 실루엣.','핏'],
  [/(?:목을?[^.]*감싸[^.]*스탠드\s*넥|스탠드\s*넥[^.]*목을?[^.]*감싸)/,'목을 감싸는 스탠드넥','목을 감싸주는 스탠드 넥 디자인.','네크라인'],
  [/YKK[^.]*지퍼/i,'YKK 지퍼 디테일','YKK 지퍼로 완성한 여밈 디테일.','여밈'],
  [/밑단[^.]*스트링[^.]*핏\s*조절/,'조절 가능한 밑단','밑단 스트링으로 핏 조절.','핏 조절'],
  [/울\s*\d+(?:\.\d+)?%[^.]*캐시미어\s*\d+(?:\.\d+)?%[^.]*혼방[^.]*부드러운\s*촉감[^.]*보온/,'부드럽고, 따뜻하게','울·캐시미어 혼방의 부드러운 촉감과 보온성.','원단'],
  [/밑단으로[^.]*넓어지는\s*A라인[^.]*여유로운\s*핏/,'여유롭게 흐르는 A라인','밑단으로 자연스럽게 넓어지는 실루엣.','핏'],
  [/히든\s*버튼\s*여밈[^.]*탈부착\s*가능한\s*(?:카라|칼라)\s*비조/,'깔끔하고, 실용적으로','히든 버튼과 탈부착 가능한 카라 비조.','디테일'],
  [/자연스럽게[^.]*어깨선[^.]*레귤러\s*핏[^.]*편안하게\s*착용/,'자연스러운 레귤러핏','자연스러운 어깨선과 편안한 착용감.','핏'],
  [/컴팩트\s*(?:코튼|면)[^.]*싱글\s*저지[^.]*부드러[^.]*탄탄/,'부드럽고, 탄탄하게','컴팩트 코튼 싱글 저지의 탄탄한 착용감.','원단'],
  [/어니언[^.]*퀼팅|퀼팅[^.]*어니언/,'입체적인 어니언 퀼팅','어니언 패턴으로 살린 입체감.','퀼팅'],
  [/PTT[^.]*보온성[^.]*복원력/,'따뜻하고, 탄탄하게','보온성과 복원력이 뛰어난 PTT 충전재.','충전재'],
  [/20D[^.]*고밀도[^.]*나일론/,'촘촘한 고밀도 원단','20D 고밀도 나일론으로 완성한 겉감.','겉감'],
  [/히든\s*밴딩[^.]*?(?:편안|유연|착용감)/,'히든밴딩, 편안하게','허리 안쪽 밴딩으로 편안하게.','디테일'],
  [/(?:사방\s*스판|가로\s*\/\s*세로\s*양방향)/,'사방으로, 유연하게','가로·세로로 늘어나는 사방 스판.','신축성'],
  [/(?:브러쉬드|브러시드|기모)[^.]*?(?:보온|따뜻|포근)/,'부드럽고, 따뜻하게','브러쉬드 가공으로 더한 보온성.','보온'],
  [/원\s*턱[^.\n]*(?:볼륨|실루엣)/,'원턱으로 살린 볼륨','앞쪽 원턱으로 여유로운 실루엣을 연출해요.','핏'],
  [/(?:허리|밴드)[^.\n]*스트링[^.\n]*조절|체형에\s*맞게\s*사이즈\s*조절/,'허리 둘레를 알맞게','허리 밴드와 스트링으로 둘레를 조절할 수 있어요.','핏 조절'],
  [/(?:양옆|양쪽|사이드)\s*(?:포켓|주머니)[^.\n]*(?:수납|보관)|(?:수납|보관)[^.\n]*(?:양옆|양쪽|사이드)\s*(?:포켓|주머니)/,'양옆 포켓에 간편하게 수납','양옆 포켓에 작은 소지품을 넣을 수 있어요.','수납'],
  [/다리\s*라인을\s*따라\s*일자로[^.\n]*스트레이트\s*핏/,'깔끔한 스트레이트핏','다리 라인을 따라 일자로 떨어지는 스트레이트 핏.','핏'],
  [/밑단\s*밴딩[^.\n]*조거\s*핏|여유\s*있게\s*떨어지는\s*실루엣[^.\n]*조거\s*핏/,'편안한 조거 핏','여유 있게 떨어지며 밑단 밴딩으로 정리된 조거 핏.','핏'],
  [/테이퍼드[^.]*?(?:실루엣|라인)|밑단으로[^.]*?좁아지는/,'깔끔한 테이퍼드핏','밑단으로 갈수록 슬림한 라인.','핏'],
  [/와이드\s*(?:핏|실루엣)/,'여유로운 와이드핏','넉넉하게 떨어지는 와이드 실루엣.','핏'],
  [/이중\s*밴딩\s*마감[^.]*견고한\s*봉제|견고한\s*봉제[^.]*강한\s*내구성/,'탄탄한 이중 밴딩 마감','이중 밴딩과 견고한 봉제로 목 늘어짐을 줄였어요.','내구성'],
  [/세탁\s*후\s*변형이\s*적어\s*오래\s*착용/,'세탁 후에도 안정적으로','세탁 후 변형이 적어 오래 입을 수 있어요.','가공'],
  [/코듀로이[^.\n]*플리스[^.\n]*본딩[^.\n]*(?:부드러운|보온)/,'부드러운 플리스 본딩','코듀로이와 플리스 본딩으로 포근한 감촉을 더했어요.','원단'],
  [/하이넥\s*디자인[^.]*찬바람[^.]*차단/,'찬바람을 막아주는 하이넥','하이넥 디자인으로 찬바람을 막아 보온성을 높였어요.','네크라인'],
  [/밑단\s*스모킹\s*디테일[^.]*볼륨감[^.]*조절/,'볼륨감 조절 밑단','밑단 스모킹 디테일로 실루엣 볼륨감을 조절할 수 있어요.','핏 조절'],
  [/(?:가볍고\s*따뜻한|부담스러운\s*볼륨감을\s*줄)[^.]*덕다운\s*푸퍼/,'가볍고 따뜻한 덕다운','적당한 볼륨감으로 가볍고 따뜻한 덕다운 푸퍼예요.','충전재'],
  [/워싱\s*가공[^.\n]*뻣뻣함을?\s*줄이고[^.\n]*부드럽게/,'워싱으로 부드러운 촉감','워싱 가공으로 뻣뻣함을 줄이고 촉감을 부드럽게 했어요.','가공'],
  [/가벼우면서도\s*(?:뛰어난|우수한)\s*보온성/,'가볍고 뛰어난 보온성','가벼우면서도 뛰어난 보온성을 갖췄어요.','보온'],
  [/일상부터\s*격식\s*있는\s*자리까지\s*폭넓게\s*활용/,'일상부터 격식 자리까지','일상부터 격식 있는 자리까지 폭넓게 활용하기 좋아요.','스타일링'],
  [/(?:가먼트\s*워(?:싱|시))[^.]*?(?:수축[^.]*?최소)/,'워싱으로, 안정감 있게','가먼트 워싱으로 수축을 최소화.','가공'],
  [/캥거루\s*(?:포켓|주머니)/,'가볍게 챙기는 실용성','편리하게 사용하는 캥거루 포켓.','디테일'],
  [/(?:메리노\s*울)[^.]*?(?:부드러|소프트|포근)|(?:부드러|소프트|고급스러)[^.]*?(?:메리노\s*울)/,'부드러운 메리노울','메리노울의 부드러운 촉감.','원단'],
  [/단독\s*착용(?:은\s*물론|부터)[^.\n]*아우터\s*안(?:의)?\s*이너/,'단독·레이어드 모두 활용','단독은 물론 아우터 안 이너로 두루 입기 좋아요.','스타일링'],
  [/(?:가벼운|가볍고)[^.]*경량|경량[^.]*가벼/,'가볍게, 부담 없이','가벼운 원단의 경량 디자인.','원단'],
 ]){
  if(covered.has(label))continue;
  const evidence=sentences.find(s=>pattern.test(s)&&!/(?:아닌|없습니다|없음)/.test(s));if(!evidence)continue;
  const description=/^부드럽고, 따뜻하게$/.test(title)&&/기모/.test(evidence)&&!/브러쉬드|브러시드/.test(evidence)?'기모 가공으로 더한 보온성.':copy;
  const point={title,description,evidence};if(!compactSellingPoint(point))continue;
  points.push(point);labels.set(points.at(-1),label);covered.add(label);
  if(points.length>=limit&&!sections.length)return finish();
 }
 const fabric=text.match(/\d+g\/(?:㎡|m2)의[^.\n]*?(?:실키한|실키)[^.\n]*(?:특징|제공합니다)/);
 if(fabric&&/저지/.test(fabric[0])&&/부드럽|소프트/.test(fabric[0])){
  const weight=fabric[0].match(/\d+g\/(?:㎡|m2)/)[0].replace('m2','㎡');
  points.push({title:/가볍/.test(fabric[0])?'가볍고, 실키하게':'부드럽고, 실키하게',description:weight+' 저지 원단의 부드러운 터치.',evidence:fabric[0]});
  covered.add('원단');
  labels.set(points.at(-1),'원단');
 }
 const rib=text.match(/\d+g\/(?:㎡|m2)의[^.\n]*?립 원단[^.\n]*?톡톡한 두께감[^.\n]*/);
 if(!covered.has('원단')&&rib&&/소프트|부드러/.test(rib[0])){
  const weight=rib[0].match(/\d+g\/(?:㎡|m2)/)[0].replace('m2','㎡');
  points.push({title:'톡톡하고, 부드럽게',description:weight+' 립 원단의 소프트한 두께감.',evidence:rib[0]});covered.add('원단');labels.set(points.at(-1),'원단');
 }
 const slim=text.match(/몸에 자연스럽게 밀착되는 슬림한 실루엣으로[^.\n]*(?:활용하기 좋습니다|적합)/);
 if(slim&&/레이어드/.test(slim[0])){points.push({title:'슬림하게, 레이어드',description:'몸에 자연스럽게 밀착되는 슬림 실루엣.',evidence:slim[0]});covered.add('실루엣');covered.add('핏');labels.set(points.at(-1),sections.includes('실루엣')?'실루엣':'핏');}
 const neck=text.match(/적당한 폭의 터틀넥[^.\n]*?(?:착용감[^.\n]*?(?:더했으며|제공)|착용감)/);
 if(neck){points.push({title:'부담 적은 터틀넥',description:'적당한 폭으로 편안한 착용감.',evidence:neck[0]});covered.add('디테일');covered.add('네크라인');labels.set(points.at(-1),sections.includes('디테일')?'디테일':'네크라인');}
 if(points.length>=limit&&!sections.length)return finish();
 // Keep the official POINT headings and wording for other clothing categories.
 const original=String(description||'').replace(/\\n/g,'\n');
 const blocks=[...original.matchAll(/POINT\s*0?[1-9]\s*(?:[（(]([^）)]+)[）)])?\s*([\s\S]*?)(?=POINT\s*0?[1-9]|\n\s*\*|$)/gi)];
 for(const block of blocks){
  if(covered.has(block[1]?.trim()))continue;
  const lines=block[2].split(/\n+/).map(s=>s.trim()).filter(Boolean);if(!lines.length)continue;
  const first=lines[0],sentence=(lines.slice(1).join(' ')||first).split(/(?<=[.!?])\s+/)[0];
  const point={title:benefitPattern.test(first)?first:benefitTitle(sentence),description:sentence,evidence:block[2].trim()};
  if(!compactSellingPoint(point))continue;points.push(point);
  labels.set(points.at(-1),block[1]?.trim());
 }
 if(points.length)return finish();
 return officialProsePoints(description,[],limit);
}
export function usableSellingPoints(points,source){
 const compact=s=>String(s).replace(/\s+/g,'');
 return Array.isArray(points)&&points.length>0&&points.every(p=>compactSellingPoint(p)&&p.evidence&&!/^혼용 소재$|^\d+ COLORS$|^SIZE$|^PRODUCT$/.test(p.title)&&!/혼용 여부는.*확인해/.test(p.description)&&(source===undefined||compact(source).includes(compact(p.evidence.split(/\s+\/\s+https?:\/\//)[0]))));
}

// Preserve selected wording, then read the rest of THIS official source for
// independent purchase reasons. Never pad the count with duplicate claims.
export function appendDistinctSellingPoints(points,additions,source,{limit=4}={}){
 const result=points.slice(0,limit);
 if(result.length>=limit)return result;const norm=s=>String(s||'').replace(/[\s.!?,，]+/g,'');
 const topics=[/부드|소프트|촉감|터치|결감/,/보온|따뜻|포근/,/편안|(?<!간)편하게|여유|넉넉|릴렉스/,/스타일링|코디|매치|레이어드|연출/,/내구|오래\s*입/,/통기|흡습|속건|쾌적/,/조절/,/수납|포켓/,/신축|유연|움직임|활동성/,/가벼|가볍|경량/,/수축|변형|워싱|형태/,/찬바람|바람.*차단/,/보풀/];
 const kinds=p=>topics.flatMap((rule,i)=>rule.test(p.title)?[i]:[]),covered=new Set(result.flatMap(kinds));
 const brushedWarmth=p=>/기모|브러시드|브러쉬드/.test(p.description)&&/따뜻|포근|보온/.test(p.title+' '+p.description);
 for(const point of additions){
  if(!usableSellingPoints([point],source))continue;
  const keys=kinds(point);
  if(result.some(p=>norm(p.title)===norm(point.title)||norm(p.description)===norm(point.description)||(brushedWarmth(p)&&brushedWarmth(point)))||(keys.length&&keys.every(k=>covered.has(k))))continue;
  result.push(point);for(const k of keys)covered.add(k);if(result.length>=limit)break;
 }
 return result;
}
export function completeSellingPoints(points,source,{limit=4}={}){
 const candidates=[...(points||[]),...officialSellingPoints(source,{limit:12})];
 const ready=candidates.filter(point=>displaySellingPoints([point]).length===1);
 return appendDistinctSellingPoints([],ready,source,{limit});
}
export function assertRequiredSellingPoints(detail){
 if(detail?.sellingPointReview?.status==='needs-review'||!Array.isArray(detail?.sellingPoints)||detail.sellingPoints.length<2||detail.sellingPoints.length>4)throw Error('공식 상품 설명과 상세이미지에서 서로 다른 구매 장점 2~4개를 확인해야 합니다.');
 assertSellingPointDisplay(detail.sellingPoints);
}

export function assertSellingPointDisplay(points){
 const missing=points.filter(point=>displaySellingPoints([point]).length!==1);
 if(missing.length)throw Error('선택한 소구점의 표시 문구를 확인해야 합니다: '+missing.map(point=>point.title).join(', ')+' · 일부만 적용하지 않았습니다.');
}

// Normalize customer-facing benefit copy only; preserve official evidence verbatim.
const hasFinalConsonant=text=>{const c=text.charCodeAt(text.length-1);return c>=0xac00&&c<=0xd7a3&&(c-0xac00)%28!==0;};
export function friendlyBenefitDescription(value){
 const sentence=part=>{
  let text=part.trim().replace(/[.!?]+$/,'');if(!text||!completeCopy(text)||!cleanSource(text))return '';
  // Keep the evidence untouched. Omit an unreadable weight unit instead of
  // guessing its exponent, and correct this unambiguous OCR phrase in copy only.
  text=text.replace(/^\d+(?:\.\d+)?\s*g\s*\/\s*m[*?]\s*(?:중량의\s*)?/i,'')
   .replace(/^\d{2,}\s*\/\s*\d{2,}\s*\^?\s*(?:적당한\s*중량감이?\s*있는\s*|중량(?:의)?\s*)/,'')
   .replace(/,([^\s\d])/g,', $1')
   .replace(/피부에\s*당는/g,'피부에 닿는').replace(/폴리ㆍ레이온/g,'폴리·레이온')
   .replace(/레글러\s*핏/g,'레귤러 핏').replace(/실루를/g,'실루엣을')
   .replace(/^시즌\s+다양한\s*스타일에/,'다양한 스타일에');
  if(!text||/\d{2,}\s*\/\s*\d{2,}(?:\s*\^|\s*(?:중량|적당한))|[\^*?]\s*중량|스탠다드\s*\d\s*기장/.test(text))return '';
  // Repair old display copy too. A verb/adjective stem is never a noun predicate.
  text=text.replace(/(포근|따뜻|편안|탄탄|쾌적|유연|시원|지지|제공|유지|조절|연출|구현|확보|완성|강화|최소화|활용|수납|커버|가능)(?:이에요|예요)$/,'$1');
  if(/요$/.test(text))return text+'.';
  for(const [ending,replacement] of [
   [/하였습니다$/,'했어요'],[/되었습니다$/,'됐어요'],[/합니다$/,'해요'],[/됩니다$/,'돼요'],[/했습니다$/,'했어요'],[/됐습니다$/,'됐어요'],
   [/있습니다$/,'있어요'],[/없습니다$/,'없어요'],[/좋습니다$/,'좋아요'],[/쉽습니다$/,'쉬워요'],[/어렵습니다$/,'어려워요'],[/돕습니다$/,'도와줘요'],
   [/뛰어납니다$/,'뛰어나요'],[/느껴집니다$/,'느껴져요'],[/보입니다$/,'보여요'],[/느낍니다$/,'느껴요'],[/집니다$/,'져요'],[/납니다$/,'나요'],[/듭니다$/,'들어요'],[/줍니다$/,'줘요'],[/갖습니다$/,'갖고 있어요'],[/갖췄습니다$/,'갖췄어요'],
   [/가볍습니다$/,'가벼워요'],[/럽습니다$/,'러워요'],[/롭습니다$/,'로워요'],[/넓습니다$/,'넓어요'],[/좁습니다$/,'좁아요'],[/짧습니다$/,'짧아요'],[/깁니다$/,'길어요'],[/맞습니다$/,'맞아요'],
   [/높였습니다$/,'높였어요'],[/줄였습니다$/,'줄였어요'],[/살렸습니다$/,'살렸어요'],[/입습니다$/,'입어요'],[/높습니다$/,'높아요'],[/낮습니다$/,'낮아요'],[/적습니다$/,'적어요'],[/많습니다$/,'많아요'],[/않습니다$/,'않아요']
  ])if(ending.test(text))return text.replace(ending,replacement)+'.';
  if(/입니다$/.test(text))text=text.slice(0,-3);
  const added=text.match(/^(.+(?:으로|로))\s*더한\s+(.+)$/);
  if(added)return added[1]+' '+added[2]+(hasFinalConsonant(added[2])?'을':'를')+' 더했어요.';
  const styling=text.match(/^(.+?)\s*매치 가능한 데일리 라인업 연출$/);
  if(styling)return styling[1]+' 코디하기 좋아요.';
  for(const [ending,replacement] of [
   [/포근$/,'포근하게 입을 수 있어요'],[/따뜻$/,'따뜻하게 입을 수 있어요'],[/편안$/,'편안하게 입을 수 있어요'],[/쾌적$/,'쾌적하게 입을 수 있어요'],
   [/탄탄$/,'탄탄해요'],[/유연$/,'유연해요'],[/시원$/,'시원해요'],[/부드러움$/,'부드러워요'],[/가벼움$/,'가벼워요'],
   [/편안한 움직임$/,'편안하게 움직일 수 있어요'],[/자연스러운 움직임$/,'자연스럽게 움직일 수 있어요']
  ])if(ending.test(text))return text.replace(ending,replacement)+'.';
  if(/(?:편안하게|따뜻하게|포근하게|가볍게|부드럽게|탄탄하게|유연하게)$/.test(text))return text+' 입어요.';
  if(/(?:깔끔하게|자연스럽게|멋스럽게|감각적으로|고급스럽게|스포티하게)$/.test(text))return text+' 연출할 수 있어요.';
  if(/가능$/.test(text))return text+'해요.';
  if(/적합$/.test(text))return text+'해요.';
  if(/(?:에|가)\s*용이$/.test(text))return text.replace(/(?:에|가)\s*용이$/,'하기 좋아요.');
  if(/밴드.*스트링.*허리.*조절\s*용이$/.test(text))return '허리 밴드와 스트링으로 둘레를 조절할 수 있어요.';
  const action=text.match(/^(.+?)\s+(제공|유지|조절|연출|구현|확보|완성|강화|최소화|지지|활용|수납|커버|사용|선사|높임|줄임|더함|살림|갖춤|형성|개선)$/);
  if(action){const [,subject,verb]=action,object=/(?:으로|로|을|를|게|에|에서|에도|없이)$/.test(subject)?subject:subject+(hasFinalConsonant(subject)?'을':'를');return object+' '+({제공:'제공해요',유지:'유지해요',조절:'조절할 수 있어요',연출:'연출할 수 있어요',구현:'구현했어요',확보:'확보했어요',완성:'완성해요',강화:'강화했어요',최소화:'최소화했어요',지지:'받쳐줘요',활용:'활용할 수 있어요',수납:'수납할 수 있어요',커버:'커버해줘요',사용:'사용했어요',선사:'선사해요',높임:'높였어요',줄임:'줄였어요',더함:'더했어요',살림:'살렸어요',갖춤:'갖췄어요',형성:'형성해요',개선:'개선했어요'}[verb])+'.';}
  if(/(?:습니다|니다)$/.test(text))return '';
  // Only known noun phrases take 이에요/예요; unknown fragments stay out of copy.
  if(/(?:착용감|촉감|터치감|감촉|보온성|복원력|신축성|내구성|활동성|두께감|조직감|입체감|볼륨감|안정감|실용성|편안함|부드러움|가벼움|실루엣|디자인|원단|소재|스판|충전재|외피|겉감|안감|텍스처|짜임|패턴|기장|핏|라인|포켓|주머니|비조|특징|아이템|웨어|제품|자켓|재킷|코트|패딩|푸퍼|점퍼|조끼|베스트|팬츠|바지|슬랙스|셔츠|티셔츠|스웨터|가디건|니트|머플러|디테일|포인트|컬러|색감|구조|스타일|마감|구성|효과|무드)$/.test(text))return text+(hasFinalConsonant(text)?'이에요.':'예요.');
  return '';
 };
 return String(value||'').split(/(?<=[.!?])\s+/).map(sentence).filter(Boolean).join(' ');
}
export function displaySellingPoints(points,{tone=true}={}){
 const copy=value=>String(value||'').replace(/브러쉬드|브러시드|brushed|브러쉬(?=\s*표면\s*가공)|브러시(?=\s*표면\s*가공)/gi,'기모');
 return points.filter(point=>completeCopy(point.description)&&cleanSource(point.description)&&(!point.evidence||cleanSource(point.evidence))).map(point=>({...point,title:copy(point.title).replace(/^가볍게 입기 좋게$/,'가벼운 착용감'),description:tone?friendlyBenefitDescription(copy(point.description)):copy(point.description),...(point.shortTitle?{shortTitle:copy(point.shortTitle)}:{})})).filter(point=>point.description);
}
// Use the product's supported benefits to summarize the opening in one line.
export function sellingPointIntro(points){
 const verified=points.filter(point=>point.evidence?.trim());
 const has=pattern=>verified.some(point=>pattern.test(point.title+' '+point.description));
 const warmth=/보온|따뜻|포근/;
 const lightness=/가벼|가볍|경량/;
 if(has(warmth)&&has(lightness))return '가볍고 포근하게';
 if(has(/단독/)&&has(/레이어드|겹쳐/))return '단독으로도, 겹쳐 입기에도 좋아요';
 const wording=[
  [warmth,'쌀쌀한 날에 포근하게'],
  [lightness,'부담 없이 가볍게'],
  [/부드|소프트/,'부드럽게 닿는 감촉'],
  [/활동성|움직임|신축/,'움직일 때도 편안하게'],
  [/편안|편하/,'일상에서 편하게'],
  [/코디|매치|스타일링/,'여러 옷과 자연스럽게'],
 ];
 const summary=wording.find(([pattern,copy])=>has(pattern)&&verified.every(point=>point.title!==copy));
 return summary?.[1]||verified.find(point=>point.shortTitle&&point.shortTitle!==point.title)?.shortTitle||'';
}

export function officialSellingPoints(description,{limit=4}={}){
 const points=extractOfficialSellingPoints(description,limit);
 for(const recipe of sourceBenefitRecipes(description)){
  if(points.length>=limit)break;
  if(points.some(p=>recipe.covered.test(p.title+' '+p.description)))continue;
  const {id,covered,...point}=recipe;if(compactSellingPoint(point))points.push(point);
 }
 return displaySellingPoints(points,{tone:false});

}
