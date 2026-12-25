import {readFile,writeFile,mkdir,rename,rm} from 'node:fs/promises';
import path from 'node:path';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=value=>String(value??'').replace(/\s+/g,' ').trim();

export const SIZE_GUIDE_FITS=Object.freeze([
 {key:'slim',label:'슬림하게 나옴',short:'슬림핏'},
 {key:'regular',label:'정사이즈',short:'정사이즈'},
 {key:'loose',label:'여유 · 오버핏',short:'여유·오버핏'},
]);

export const SIZE_GUIDE_TIP_PRESETS=Object.freeze([
 {id:'regular-top',label:'정사이즈 추천',text:'정사이즈로 나와 평소 입으시는 호수를 추천드립니다. 여유 있는 실루엣을 원하시면 한 치수 업해 주세요.'},
 {id:'regular-outer',label:'아우터 겹쳐입기',text:'정사이즈로 나와 평소 호수를 추천드립니다. 두꺼운 니트·후드와 겹쳐 입으실 분은 한 치수 업해 주세요.'},
 {id:'loose-fit',label:'여유·오버핏',text:'여유 있게 나온 핏으로 평소 호수 선택 시 자연스럽게 떨어집니다. 단정하게 입으시려면 한 치수 다운도 고려해 보세요.'},
 {id:'slim-fit',label:'슬림핏 한치수 업',text:'몸에 깔끔하게 맞는 슬림 핏입니다. 여유 있게 입거나 이너를 겹쳐 입으실 분은 한 치수 업을 추천드립니다.'},
 {id:'pants-thigh',label:'하의 허리·허벅지',text:'정사이즈로 나와 평소 입으시는 허리 인치에 맞춰 선택하시면 됩니다. 허벅지가 탄탄하신 분은 한 치수 업을 권장합니다.'},
]);

export const DEFAULT_STAFF_PROFILES=Object.freeze([
 {id:'male-manager',label:'남매니저',gender:'men',height:'',weight:'',usualTop:'',usualBottom:''},
 {id:'female-staff-1',label:'여직원 1',gender:'women',height:'',weight:'',usualTop:'',usualBottom:''},
 {id:'female-staff-2',label:'여직원 2',gender:'women',height:'',weight:'',usualTop:'',usualBottom:''},
]);

export const BOTTOM_FIT_STYLES=Object.freeze([
 {key:'straight',label:'스트레이트'},
 {key:'wide',label:'와이드'},
 {key:'slim',label:'슬림 · 테이퍼드'},
]);

const STAFF_BOTTOM_NOTES=Object.freeze({
 straight:Object.freeze({
  slim:Object.freeze([
   {id:'bottom-straight-slim-1',label:'허리·골반 살짝 핏',text:'일자핏인데 허리랑 골반 쪽이 살짝 타이트하게 나왔어요. 편하게 입으시려면 한 치수 올리는 게 낫더라고요.'},
   {id:'bottom-straight-slim-2',label:'허벅지 있으면 업',text:'입어보니까 허벅지가 딱 맞게 잡히는 일자 바지예요. 하체 운동하시거나 허벅지 있으시면 한 사이즈 업 추천해요.'},
   {id:'bottom-straight-slim-3',label:'단정한 직선 핏',text:'평소 허리 그대로 입으면 군더더기 없이 딱 떨어져요. 깔끔하게 정핏으로 입기 좋아하는 분들께 잘 맞을 거예요.'},
   {id:'bottom-straight-slim-4',label:'출근룩 깔끔함',text:'통이 넓지 않고 반듯하게 내려와서 셔츠나 니트에 입으니까 다리가 꽤 길어 보이더라고요.'},
   {id:'bottom-straight-slim-5',label:'앉을 때 여유 업',text:'서 있을 땐 딱 예쁜데 오래 앉아 있을 생각이면 한 치수 크게 입는 쪽이 배나 허리가 훨씬 편해요.'},
   {id:'bottom-straight-slim-6',label:'신발 위 딱 정리',text:'밑단이 과하게 남지 않고 신발 위에 깔끔하게 얹혀서 단화나 로퍼 신을 때 특히 정돈돼 보였어요.'},
   {id:'bottom-straight-slim-7',label:'상의 넣어 입기',text:'허리선이 쫀쫀하게 잡아주는 편이라 상의를 바지 안으로 넣어 입으실 거면 반 치수~한 치수 여유 두세요.'},
   {id:'bottom-straight-slim-8',label:'슬림한 일자 느낌',text:'일자인데 살짝 슬림한 기분이 도는 핏이에요. 핏하게 입으면 날씬해 보이고, 편하게 입으려면 업하시면 좋아요.'},
  ]),
  regular:Object.freeze([
   {id:'bottom-straight-regular-1',label:'평소 허리 그대로',text:'평소 입던 허리 사이즈 그대로 입어봤는데 허리랑 허벅지가 딱 적당히 편했어요. 정사이즈로 가시면 무난합니다.'},
   {id:'bottom-straight-regular-2',label:'정석 일자핏',text:'너무 좁지도 넓지도 않은 딱 기본 일자핏이에요. 유행 안 타고 몇 년씩 꺼내 입기 좋겠더라고요.'},
   {id:'bottom-straight-regular-3',label:'오래 입어도 편함',text:'앉았다 일어났다 해봤는데 허리랑 허벅지가 당기는 느낌 없이 편해서 출근용으로도 데일리로도 손이 자주 갈 것 같아요.'},
   {id:'bottom-straight-regular-4',label:'허벅지 여유 시 업',text:'기본 정사이즈로 깔끔하게 떨어지는데, 허벅지 쪽을 좀 더 넉넉하게 입고 싶으시면 한 치수 크게 보셔도 괜찮아요.'},
   {id:'bottom-straight-regular-5',label:'운동화·로퍼 만능',text:'밑단 폭이 적당해서 운동화 신어도 끌리지 않고 로퍼에 맞춰도 어색하지 않더라고요.'},
   {id:'bottom-straight-regular-6',label:'골반부터 똑 떨어짐',text:'골반 아래로 툭 일자로 떨어져서 다리 모양이 단정해 보여요. 평소 사이즈 고르시면 실패 없을 듯해요.'},
   {id:'bottom-straight-regular-7',label:'기장감 무난함',text:'입어보니 기장도 과하게 길지 않고 딱 깔끔하게 떨어지네요. 체형 크게 안 타는 무난한 일자 바지예요.'},
   {id:'bottom-straight-regular-8',label:'매일 입기 좋은 핏',text:'매장에서 직접 입어보면 왜 다들 기본템으로 찾는지 알겠더라고요. 부담 없이 딱 떨어지는 정사이즈예요.'},
  ]),
  loose:Object.freeze([
   {id:'bottom-straight-loose-1',label:'여유로운 일자핏',text:'입어보니까 허벅지부터 밑단까지 전체적으로 여유가 있네요. 평소 사이즈 입어도 아주 편하게 떨어져요.'},
   {id:'bottom-straight-loose-2',label:'하체 커버 굿',text:'다리 라인에 달라붙지 않고 툭 떨어지는 일자핏이라 허벅지나 종아리 신경 쓰일 때 입기 딱 좋아요.'},
   {id:'bottom-straight-loose-3',label:'앉아도 답답함 없음',text:'허리랑 허벅지 공간이 넉넉해서 장시간 앉아 있거나 많이 걷는 날 입어도 전혀 답답하지 않더라고요.'},
   {id:'bottom-straight-loose-4',label:'부담 없는 세미루즈',text:'완전 통 큰 바지는 부담스럽고 적당히 넉넉한 일자 바지 찾으시는 분들께 딱 맞는 핏이에요.'},
   {id:'bottom-straight-loose-5',label:'딱 맞게는 다운',text:'조금 넉넉하게 나온 편이라 허리가 남는 걸 싫어하시면 한 치수 내려서 입어보셔도 괜찮을 거예요.'},
   {id:'bottom-straight-loose-6',label:'주말 데일리 추천',text:'후드나 맨투맨에 운동화 신고 툭 걸쳐 입기 좋은 여유 일자핏이에요. 평소 사이즈로 충분합니다.'},
   {id:'bottom-straight-loose-7',label:'허리 편안한 착용감',text:'평소 허리 치수로 입었을 때 배 쪽이 조이지 않고 편하게 감겨서 식사 후에도 부담이 덜했어요.'},
   {id:'bottom-straight-loose-8',label:'자연스러운 릴렉스',text:'억지로 커 보이는 느낌이 아니라 자연스럽게 여유가 잡혀서 캐주얼하게 입기 참 좋더라고요.'},
  ]),
 }),
 wide:Object.freeze({
  slim:Object.freeze([
   {id:'bottom-wide-slim-1',label:'통은 넓고 허리는 핏',text:'다리 통은 시원한 와이드인데 허리 쪽이 살짝 타이트하게 나왔어요. 편하게 입으시려면 한 치수 업 추천해요.'},
   {id:'bottom-wide-slim-2',label:'허리 안정감 있음',text:'허리랑 골반을 딱 잡아주고 아래로 퍼지는 와이드 핏이라 사이즈 애매하시면 한 치수 크게 가시는 게 편해요.'},
   {id:'bottom-wide-slim-3',label:'부해 보이지 않음',text:'와이드 바지인데 허리를 깔끔하게 잡아줘서 생각보다 부해 보이지 않고 다리가 길어 보이더라고요.'},
   {id:'bottom-wide-slim-4',label:'상의 넣어 입기 업',text:'허리 라인이 정핏에 가까워서 두꺼운 니트나 셔츠를 넣어 입으실 거면 한 치수 여유 있게 고르세요.'},
   {id:'bottom-wide-slim-5',label:'하체 부담 싹 커버',text:'골반 아래부터는 통이 넉넉하게 떨어지는 와이드라 허벅지랑 종아리 라인이 전혀 안 드러나요.'},
   {id:'bottom-wide-slim-6',label:'비율 살아나는 와이드',text:'허리는 단정하게 맞고 밑단으로 툭 떨어져서 크롭 상의나 짧은 자켓이랑 입으면 비율이 확 살아나요.'},
   {id:'bottom-wide-slim-7',label:'벨트 없이도 깔끔',text:'허리가 헐렁하지 않고 딱 붙는 편이라 벨트 없이 입어도 흘러내리지 않더라고요. 여유 원하면 업하세요.'},
   {id:'bottom-wide-slim-8',label:'단정한 세미와이드',text:'허벅지부터 편하게 퍼지는 와이드 핏인데 허리가 단정해서 출근할 때 입어도 깔끔했어요.'},
  ]),
  regular:Object.freeze([
   {id:'bottom-wide-regular-1',label:'허리 딱·통은 시원',text:'허리는 평소 사이즈대로 딱 맞고 허벅지부터 밑단까지 시원하게 떨어지는 와이드 핏이에요. 정사이즈 추천해요.'},
   {id:'bottom-wide-regular-2',label:'과하지 않은 와이드',text:'너무 펄럭거리지 않고 적당히 멋스럽게 떨어지는 와이드라 평소 허리 치수 입었을 때 핏이 제일 예뻤어요.'},
   {id:'bottom-wide-regular-3',label:'앉고 걷기 정말 편함',text:'허벅지랑 종아리 통이 넉넉한 와이드라서 앉았다 일어날 때도 걸리는 느낌 없이 하루 종일 편하더라고요.'},
   {id:'bottom-wide-regular-4',label:'루즈하게 입으려면 업',text:'평소 사이즈로 세미와이드 느낌 딱 좋고, 좀 더 힙하고 넉넉하게 입고 싶으시면 한 치수 올려보셔도 돼요.'},
   {id:'bottom-wide-regular-5',label:'운동화·니트 찰떡',text:'밑단까지 자연스럽게 흐르는 와이드 라인이라 스니커즈에 니트나 맨투맨만 입어도 코디가 금방 완성돼요.'},
   {id:'bottom-wide-regular-6',label:'하체 체형 커버',text:'입어보면 허벅지 군살이 싹 가려지는 와이드 핏이에요. 하체 커버되는 편한 바지 찾으시면 만족하실 거예요.'},
   {id:'bottom-wide-regular-7',label:'처음 입는 와이드 추천',text:'와이드 바지 처음 도전하시는 분들도 부담 없을 정도의 깔끔한 통이에요. 평소 사이즈 그대로 입어보세요.'},
   {id:'bottom-wide-regular-8',label:'자연스러운 드레이프',text:'걸을 때 밑단이 툭툭 자연스럽게 떨어지는 와이드라 실물이 훨씬 멋스럽더라고요.'},
  ]),
  loose:Object.freeze([
   {id:'bottom-wide-loose-1',label:'허리·통 전부 넉넉',text:'허리부터 밑단까지 전체적으로 넉넉하게 나온 와이드 핏이에요. 평소 사이즈 입어도 꽤 여유롭고 편해요.'},
   {id:'bottom-wide-loose-2',label:'요즘 감성 루즈와이드',text:'존재감 있게 툭 떨어지는 루즈 와이드라 평소 허리 사이즈로 입으면 요즘 느낌 제대로 나더라고요.'},
   {id:'bottom-wide-loose-3',label:'체형 안 타는 편한 핏',text:'하체 라인이 아예 안 드러나는 넉넉한 와이드 바지라서 체형 신경 쓰지 않고 하루 종일 편하게 입기 좋아요.'},
   {id:'bottom-wide-loose-4',label:'허리 남으면 다운',text:'허리랑 통 둘 다 여유가 꽤 큰 와이드예요. 허리가 남는 게 불편하시면 한 치수 내려서 입으셔도 괜찮아요.'},
   {id:'bottom-wide-loose-5',label:'벨트로 잡으면 멋스러움',text:'여유 있는 와이드라 평소 사이즈에 벨트로 허리만 살짝 잡아 입으니까 핏이 자연스럽게 살아나더라고요.'},
   {id:'bottom-wide-loose-6',label:'굽 있는 신발·운동화',text:'밑단 통이 넉넉한 와이드 핏이라 볼드한 운동화랑 신었을 때 바지 주름이 예쁘게 잡혀요.'},
   {id:'bottom-wide-loose-7',label:'장거리·외출용 굿',text:'조이는 데가 하나도 없는 넉넉한 와이드라서 장시간 외출하거나 여행 갈 때 입기 정말 편할 것 같아요.'},
   {id:'bottom-wide-loose-8',label:'꾸안꾸 데일리 찰떡',text:'티셔츠 하나만 대충 걸쳐도 멋 나는 여유 와이드 핏이에요. 편한 바지 좋아하시면 무조건 좋아하실 거예요.'},
  ]),
 }),
 slim:Object.freeze({
  slim:Object.freeze([
   {id:'bottom-slim-slim-1',label:'허벅지 탄탄하면 업',text:'허벅지부터 밑단까지 쫀쫀하게 붙는 슬림핏이라 여유 있게 입으시려면 한 치수 올리시는 게 편해요.'},
   {id:'bottom-slim-slim-2',label:'날렵한 다리 라인',text:'입어보니까 다리 라인이 확 정리되는 슬림 테이퍼드예요. 출근룩이나 깔끔한 자리 입기 딱 단정해요.'},
   {id:'bottom-slim-slim-3',label:'군더더기 없는 정핏',text:'평소 허리 사이즈 입었을 때 허리부터 발목까지 딱 맞게 감기는 핏이에요. 슬림한 바지 좋아하시면 그대로 가세요.'},
   {id:'bottom-slim-slim-4',label:'활동 여유 원하면 업',text:'허리랑 골반이 꽉 잡아주는 편이라 앉았다 일어날 때 여유가 필요하시면 한 사이즈 크게 추천해요.'},
   {id:'bottom-slim-slim-5',label:'발목 깔끔하게 정리',text:'아래로 갈수록 좁아지는 테이퍼드라 로퍼나 단화 신었을 때 발목 주변이 진짜 깔끔하게 떨어져요.'},
   {id:'bottom-slim-slim-6',label:'깔끔한 오피스룩',text:'자켓이나 셔츠랑 맞춰 입어보니 군살 없이 반듯해 보이더라고요. 단정한 슬림 바지 찾으실 때 딱이에요.'},
   {id:'bottom-slim-slim-7',label:'기장 수선 부담 적음',text:'밑단이 좁게 잡혀서 살짝 길어도 신발 위에 깔끔하게 얹히고 끌리지 않아 편했어요.'},
   {id:'bottom-slim-slim-8',label:'딱 떨어지는 슬림핏',text:'전체적으로 슬림하게 빠진 바지라 체격 있으시거나 허벅지 탄탄하신 분들은 한 치수 업하시는 걸 권해드려요.'},
  ]),
  regular:Object.freeze([
   {id:'bottom-slim-regular-1',label:'허벅지 편한 테이퍼드',text:'허리랑 허벅지는 편하게 맞고 밑단으로 갈수록 단정하게 좁아져서 평소 사이즈 그대로 입기 딱 좋아요.'},
   {id:'bottom-slim-regular-2',label:'안 답답한 슬림핏',text:'막 쫄쫄이처럼 달라붙는 슬림이 아니라 적당히 여유 있는 테이퍼드라 평소 허리 치수로 딱 보기 좋았어요.'},
   {id:'bottom-slim-regular-3',label:'출근·데일리 둘 다 굿',text:'다리선이 깔끔하게 정리되면서 움직임도 편해서 출근 바지로도 주말 데일리로도 제일 무난하더라고요.'},
   {id:'bottom-slim-regular-4',label:'허벅지 여유 시 업',text:'정사이즈로 입으면 깔끔한 테이퍼드 핏이 나오고, 허벅지 쪽을 좀 더 편하게 입으시려면 한 치수 업하시면 돼요.'},
   {id:'bottom-slim-regular-5',label:'신발 위 깔끔함',text:'밑단이 깔끔하게 좁아져서 스니커즈나 구두 어디에 신어도 바짓단이 정돈돼 보이네요.'},
   {id:'bottom-slim-regular-6',label:'앉아도 무릎 편함',text:'슬림한 실루엣인데도 막상 입어보면 허벅지랑 무릎 쪽이 생각보다 편해서 오래 입고 있기 좋았어요.'},
   {id:'bottom-slim-regular-7',label:'누구나 무난한 기본핏',text:'평소 입던 사이즈 그대로 입어보시면 가장 단정한 테이퍼드 핏이 나와요. 호불호 거의 없을 바지예요.'},
   {id:'bottom-slim-regular-8',label:'셔츠·니트 다 잘 어울림',text:'밑단이 깔끔해서 위에 뭘 걸쳐도 단정하게 받쳐주더라고요. 기본 슬랙스나 면바지 필요할 때 추천해요.'},
  ]),
  loose:Object.freeze([
   {id:'bottom-slim-loose-1',label:'허벅지 넉넉 테이퍼드',text:'허벅지 쪽은 꽤 여유롭고 밑단만 살짝 좁아지는 릴렉스 테이퍼드라 평소 사이즈 입어도 정말 편해요.'},
   {id:'bottom-slim-loose-2',label:'겉은 단정·속은 편함',text:'겉으로 보기엔 깔끔한 테이퍼드인데 안쪽 공간이 넉넉해서 하루 종일 입어도 답답함이 없더라고요.'},
   {id:'bottom-slim-loose-3',label:'허벅지 체형 보완',text:'허벅지가 좀 있는 편인데도 전혀 끼지 않고 아래로 갈수록 얄쌍하게 정리돼서 핏이 참 괜찮았어요.'},
   {id:'bottom-slim-loose-4',label:'딱 맞게는 한 치수 다운',text:'테이퍼드 중에서도 여유 있게 나온 편이라 슬림하게 딱 맞춰 입고 싶으시면 한 치수 다운도 괜찮아요.'},
   {id:'bottom-slim-loose-5',label:'활동성 좋은 바지',text:'앉고 일어날 때 허리랑 허벅지가 여유로운데 밑단은 깔끔하게 잡혀서 단정한 인상까지 챙길 수 있어요.'},
   {id:'bottom-slim-loose-6',label:'편한 출근 바지 추천',text:'정장 바지처럼 답답한 건 싫고 깔끔해 보이고 싶을 때 입기 딱 좋은 여유 테이퍼드 핏이에요.'},
   {id:'bottom-slim-loose-7',label:'와이드 부담스러울 때',text:'와이드는 너무 넓고 스키니는 불편할 때, 그 중간에서 딱 편하고 단정하게 떨어지는 핏이네요.'},
   {id:'bottom-slim-loose-8',label:'평소 사이즈로 충분',text:'허벅지에 여유가 잘 들어가 있어서 일부러 크게 안 사셔도 평소 허리 사이즈로 충분히 편합니다.'},
  ]),
 }),
});

export const STAFF_FIT_NOTES_BY_KIND=Object.freeze({
 top:Object.freeze({
  slim:Object.freeze([
   {id:'top-slim-1',label:'여유 원하면 한 치수 업',text:'입어보니 몸에 슬림하게 붙는 핏이에요. 답답한 거 싫으시면 한 치수 크게 입으시는 게 훨씬 편해요.'},
   {id:'top-slim-2',label:'아우터 안 이너 찰떡',text:'부피감이 적고 깔끔하게 감기는 슬림핏이라 자켓이나 코트 안에 받쳐 입기 딱 좋더라고요.'},
   {id:'top-slim-3',label:'어깨·팔 단정하게',text:'어깨랑 팔 라인이 군더더기 없이 딱 잡혀서 입었을 때 단정하고 슬림해 보여요.'},
   {id:'top-slim-4',label:'딱 맞는 정핏감',text:'평소 호수 입으면 딱 맞게 붙는 느낌이고, 적당히 여유 있게 입으시려면 한 사이즈 업 추천드려요.'},
   {id:'top-slim-5',label:'단품·레이어드 겸용',text:'라인이 깔끔하게 정리돼서 단독으로 입어도 예쁘고, 가디건이나 셔츠 안에 겹쳐 입기도 편해요.'},
   {id:'top-slim-6',label:'팔뚝·가슴 여유 시 업',text:'어깨나 가슴 쪽이 있는 체형이시면 평소 사이즈가 살짝 타이트할 수 있어서 한 치수 업이 무난해요.'},
   {id:'top-slim-7',label:'넣어 입기 깔끔함',text:'품이 많이 안 남아서 바지나 치마 안에 넣어 입었을 때 허리 주변이 울지 않고 깔끔하더라고요.'},
   {id:'top-slim-8',label:'날씬해 보이는 핏',text:'과하게 꽉 끼지는 않으면서 라인만 단정하게 잡아줘서 깔끔한 코디에 자주 손이 갈 것 같아요.'},
  ]),
  regular:Object.freeze([
   {id:'top-regular-1',label:'평소 호수 그대로',text:'어깨랑 품이 딱 정사이즈로 떨어지네요. 고민 없이 평소 입으시던 호수 그대로 가시면 무난합니다.'},
   {id:'top-regular-2',label:'호불호 없는 기본핏',text:'너무 붙지도 않고 크지도 않은 딱 기본 핏이에요. 입어보면 제일 손이 자주 가는 그런 스타일이더라고요.'},
   {id:'top-regular-3',label:'팔·어깨 움직임 편함',text:'팔 들어 올리거나 움직일 때 어깨가 당기지 않고 기장도 적당해서 데일리로 입기 정말 편했어요.'},
   {id:'top-regular-4',label:'단품·이너 다 무난',text:'단독으로 입어도 허전하지 않고, 추울 때 아우터 안에 입어도 끼지 않는 딱 좋은 정사이즈예요.'},
   {id:'top-regular-5',label:'넉넉하게 입으려면 업',text:'평소 호수로 깔끔하게 맞는데, 요즘처럼 살짝 여유 있게 입고 싶으시면 한 치수 업하셔도 예뻐요.'},
   {id:'top-regular-6',label:'기장감 딱 적당함',text:'기장이 너무 길지도 짧지도 않아서 바지 밖으로 꺼내 입어도 넣어 입어도 둘 다 자연스럽더라고요.'},
   {id:'top-regular-7',label:'깔끔한 출근·데일리',text:'단정하게 떨어지는 핏이라 슬랙스에 입으면 출근룩, 청바지에 입으면 주말룩으로 두루 쓰기 좋아요.'},
   {id:'top-regular-8',label:'실물 핏이 깔끔해요',text:'매장에서 직접 걸쳐보니 어깨선이 딱 맞아서 단정해 보이네요. 정사이즈 추천합니다.'},
  ]),
  loose:Object.freeze([
   {id:'top-loose-1',label:'평소 호수로 루즈핏',text:'품이랑 어깨가 넉넉하게 나온 편이라 평소 사이즈 그대로 입어도 자연스럽게 루즈한 핏이 나와요.'},
   {id:'top-loose-2',label:'안에 껴입기 편함',text:'세미 오버핏 느낌이라 활동할 때 아주 편하고, 안에 티셔츠나 셔츠 겹쳐 입어도 여유가 남더라고요.'},
   {id:'top-loose-3',label:'체형 커버 부담 없음',text:'어깨선이 자연스럽게 내려오고 품이 넉넉해서 상체 체형 신경 쓰일 때 편하게 입기 좋아요.'},
   {id:'top-loose-4',label:'자연스러운 여유감',text:'막 부해 보이는 큰 옷이 아니라 멋스럽게 툭 떨어지는 여유 핏이라 평소 호수 고르시면 딱 예뻐요.'},
   {id:'top-loose-5',label:'단정 원하면 다운',text:'여유 있게 입는 맛으로 나온 옷인데, 딱 맞게 단정하게 입고 싶으시면 한 치수 내려 보셔도 괜찮아요.'},
   {id:'top-loose-6',label:'소매·품 넉넉함',text:'팔통이랑 품이 여유로워서 오래 입고 있어도 전혀 답답하지 않고 편하게 툭 걸치기 좋았어요.'},
   {id:'top-loose-7',label:'주말 꾸안꾸 추천',text:'평소 사이즈로 입었을 때 힙하게 툭 떨어져서 와이드 팬츠나 데님이랑 입으면 딱 요즘 느낌 나요.'},
   {id:'top-loose-8',label:'여유 있게 툭 떨어짐',text:'일부러 크게 안 사셔도 이미 여유가 잘 들어가 있어요. 평소 입던 호수로 편하게 입으세요.'},
  ]),
 }),
 outer:Object.freeze({
  slim:Object.freeze([
   {id:'outer-slim-1',label:'두꺼운 이너엔 업',text:'슬림하게 딱 떨어지는 아우터예요. 안에 두꺼운 맨투맨이나 니트 입으실 거면 한 치수 올리시는 게 편해요.'},
   {id:'outer-slim-2',label:'얇은 이너에 딱 깔끔',text:'얇은 긴팔티나 가벼운 니트 위에 걸치니까 어깨랑 품이 군더더기 없이 깔끔하게 잡히더라고요.'},
   {id:'outer-slim-3',label:'코트 안 이너 아우터',text:'부피가 크지 않고 단정하게 붙는 편이라 한겨울엔 코트 안에 이너 아우터로 겹쳐 입기도 좋아요.'},
   {id:'outer-slim-4',label:'정핏 vs 여유 선택',text:'평소 호수 입으면 딱 맞게 감기는 느낌이고, 넉넉하게 툭 걸치고 싶으시면 한 사이즈 업 추천해요.'},
   {id:'outer-slim-5',label:'부해 보이지 않아 굿',text:'아우터 입으면 덩치 커 보이는 게 싫은 분들께 딱이에요. 라인이 단정해서 출근용으로도 좋았어요.'},
   {id:'outer-slim-6',label:'잠갔을 때 단정함',text:'앞을 다 잠갔을 때 핏이 딱 잡히는 스타일이라 안에 얇게 입으면 정사이즈, 두껍게 입으면 업하세요.'},
   {id:'outer-slim-7',label:'가볍게 걸치기 편함',text:'어깨가 과하게 크지 않아서 간절기나 실내에서 가볍게 걸치고 활동하기 참 깔끔하더라고요.'},
   {id:'outer-slim-8',label:'단정한 실루엣',text:'품이 타이트한 편이라 평소 어깨 있으신 분들은 한 치수 크게 입으시는 쪽이 팔 움직임이 편할 거예요.'},
  ]),
  regular:Object.freeze([
   {id:'outer-regular-1',label:'기본 니트 위 정사이즈',text:'기본 니트나 맨투맨 위에 평소 호수 걸쳐봤는데 딱 깔끔하게 맞았어요. 정사이즈로 가시면 무난해요.'},
   {id:'outer-regular-2',label:'어깨·소매 딱 떨어짐',text:'어깨선이랑 소매 길이가 과하지 않고 정석대로 떨어져서 평소 입던 사이즈 그대로 추천합니다.'},
   {id:'outer-regular-3',label:'두꺼운 후드엔 업',text:'기본 이너엔 정사이즈가 제일 예쁘고, 두툼한 기모 후드 자주 껴입으시면 한 치수 업하시면 여유로워요.'},
   {id:'outer-regular-4',label:'암홀 편해서 손 자주 감',text:'입고 팔 움직여보니 어깨랑 암홀이 끼지 않고 편해서 매일 출근길에 툭 걸치기 좋겠더라고요.'},
   {id:'outer-regular-5',label:'부하지 않은 깔끔 핏',text:'평소 호수로 입었을 때 부해 보이지 않고 전체 비율이 가장 단정하게 떨어지는 아우터예요.'},
   {id:'outer-regular-6',label:'잠가도 열어도 예쁨',text:'지퍼나 단추를 다 잠가도 답답하지 않고, 풀어서 걸쳐도 핏이 깔끔해서 코디하기 편했어요.'},
   {id:'outer-regular-7',label:'가볍고 활동성 좋음',text:'몸에 무겁게 얹히는 느낌 없이 정사이즈로 딱 감겨서 운전하거나 오래 걸을 때도 편하더라고요.'},
   {id:'outer-regular-8',label:'호불호 없는 기본 아우터',text:'딱 기본에 충실한 정사이즈 아우터라 선물용이나 기본템으로 고르셔도 실패 없을 거예요.'},
  ]),
  loose:Object.freeze([
   {id:'outer-loose-1',label:'두꺼운 후드도 넉넉',text:'품이랑 암홀이 넉넉하게 나와서 안에 두꺼운 후드나 두툼한 니트 껴입어도 전혀 안 끼더라고요.'},
   {id:'outer-loose-2',label:'평소 호수로 오버핏',text:'여유 있는 오버핏 아우터라 평소 사이즈 그대로 입으시면 자연스럽게 멋스러운 핏이 나와요.'},
   {id:'outer-loose-3',label:'겨울 겹쳐입기 최고',text:'어깨랑 품 공간이 넉넉해서 한겨울에 여러 겹 껴입고 걸쳐도 팔 움직임이 참 편했어요.'},
   {id:'outer-loose-4',label:'체형 안 타는 여유핏',text:'넉넉하게 툭 걸치는 스타일이라 체형에 크게 구애받지 않고 누구나 편하게 입기 좋을 것 같아요.'},
   {id:'outer-loose-5',label:'딱 맞게는 다운',text:'품이 꽤 여유롭게 나온 아우터라서 정핏으로 단정하게 입고 싶으시면 한 치수 다운도 괜찮아요.'},
   {id:'outer-loose-6',label:'툭 걸쳐도 멋스러움',text:'일부러 사이즈 업 안 하셔도 적당히 넉넉해서 편한 바지나 트레이닝복 위에 툭 걸치기 좋아요.'},
   {id:'outer-loose-7',label:'소매·품 넉넉한 착용감',text:'안에 두꺼운 옷 입었을 때 겨드랑이가 꽉 끼는 게 싫으신 분들께 이 여유 핏 정말 추천해요.'},
   {id:'outer-loose-8',label:'편안한 데일리 아우터',text:'전체적으로 여유가 있어서 활동하기 편하고, 겨울 내내 제일 자주 손이 갈 스타일이네요.'},
  ]),
 }),
 bottom:STAFF_BOTTOM_NOTES.straight,
 bottom_straight:STAFF_BOTTOM_NOTES.straight,
 bottom_wide:STAFF_BOTTOM_NOTES.wide,
 bottom_slim:STAFF_BOTTOM_NOTES.slim,
});

const LEGACY_PRESET_TEXTS=new Set([
 '일자 스트레이트 핏이지만 허리·골반이 살짝 타이트하게 나와 여유 있게 입으시려면 한 치수 업 추천드려요.',
 '허벅지부터 밑단까지 반듯하게 떨어지는 스트레이트 핏으로 허벅지가 탄탄하신 분은 한 사이즈 크게 선택하세요.',
 '군더더기 없이 똑 떨어지는 스트레이트 실루엣이라 평소 허리 사이즈 착용 시 딱 맞게 잡혀요.',
 '과하게 넓지 않은 깔끔한 일자 핏이라 셔츠·니트와 매치했을 때 다리 라인이 길고 단정해 보여요.',
 '허리선이 깔끔하게 맞는 스트레이트 핏이라 앉았을 때 여유감을 원하시면 한 치수 업이 편해요.',
 '허리와 허벅지가 정사이즈로 편안하게 맞는 스트레이트 핏이라 평소 바지 사이즈 그대로 추천드려요.',
 '골반부터 밑단까지 군더더기 없이 떨어지는 정석 일자 핏이라 평소 허리 치수 선택 시 가장 깔끔해요.',
 '앉았다 일어날 때도 허리·허벅지가 편한 스트레이트 핏으로 출근룩·데일리 모두 두루 활용하기 좋아요.',
 '평소 호수로 깔끔한 일자 핏이 나오고, 허벅지에 여유를 더 두고 싶으시면 한 치수 업해 주세요.',
 '밑단 폭이 과하지 않은 스트레이트 실루엣이라 운동화·로퍼·부츠 어디에나 자연스럽게 떨어져요.',
 '허벅지부터 밑단까지 여유롭게 떨어지는 릴렉스 스트레이트 핏이라 평소 사이즈로도 아주 편안해요.',
 '부담 없이 툭 떨어지는 여유 스트레이트 라인이라 하체 체형을 자연스럽게 커버해 줘요.',
 '허리와 허벅지 공간이 넉넉한 편이라 오래 입거나 움직일 때도 답답함이 전혀 없어요.',
 '과한 와이드는 부담스럽고 적당히 여유로운 일자 핏을 원하시는 분께 평소 사이즈 그대로 추천드려요.',
 '전체적으로 여유 있게 나온 스트레이트 핏이라 허리를 딱 맞게 입으시려면 한 치수 다운도 괜찮아요.',
 '다리 통은 넉넉한 와이드 핏이지만 허리선이 다소 타이트하게 나와 편하게 입으시려면 한 치수 업 추천드려요.',
 '허리·골반은 안정적으로 잡아주고 아래로 시원하게 퍼지는 와이드 실루엣이라 사이즈가 애매하면 한 치수 업하세요.',
 '허리 라인이 깔끔하게 잡혀 와이드 핏 특유의 부해 보임 없이 다리가 길어 보이는 비율이 나와요.',
 '허리 쪽이 정핏에 가깝게 맞는 와이드 핏이라 상의를 넣어 입으실 분은 한 사이즈 여유 있게 선택하세요.',
 '골반 아래부터는 통이 여유롭게 떨어져 허벅지·종아리 부담 없이 깔끔하게 착용할 수 있어요.',
 '허리는 정사이즈로 안정감 있게 맞고 허벅지부터 밑단까지 시원하게 떨어지는 와이드 핏이라 평소 사이즈 추천드려요.',
 '과하지 않게 툭 떨어지는 와이드 실루엣이라 평소 허리 치수 선택 시 가장 멋스러운 비율이 나와요.',
 '허벅지·종아리 통이 넉넉해 체형 커버가 잘 되고 앉았다 일어날 때도 아주 편안해요.',
 '평소 호수로 깔끔한 세미와이드 핏이 나오고, 더 넉넉한 루즈 와이드를 원하시면 한 치수 업해 주세요.',
 '밑단까지 여유롭게 흐르는 와이드 라인이라 스니커즈·크롭 상의·니트와 두루 잘 어울려요.',
 '허리부터 밑단 통까지 전체적으로 여유롭게 나온 와이드 핏이라 평소 사이즈로도 넉넉하고 편안해요.',
 '존재감 있게 툭 떨어지는 루즈 와이드 핏으로 평소 허리 치수 선택 시 트렌디한 분위기가 살아나요.',
 '하체 라인이 전혀 드러나지 않는 넉넉한 와이드 핏이라 체형 고민 없이 하루 종일 편하게 입기 좋아요.',
 '허리와 통 모두 여유가 큰 편이라 허리가 남는 게 싫으시면 한 치수 다운도 고려해 보세요.',
 '여유 있는 와이드 실루엣이라 평소 사이즈에 벨트로 허리를 살짝 잡아 입어도 자연스럽게 멋스러워요.',
 '허벅지와 종아리 라인이 슬림하게 잡히는 핏이라 여유 있게 입으시려면 한 치수 업 추천드려요.',
 '다리 라인을 깔끔하게 정리해 주는 슬림·테이퍼드 핏으로 출근룩·데일리 모두 단정하게 어울려요.',
 '평소 허리 사이즈 착용 시 허리부터 밑단까지 군더더기 없이 딱 맞게 떨어지는 정핏감이에요.',
 '허리와 골반이 탄탄하게 감기는 슬림 핏이라 활동 여유를 원하시면 한 사이즈 크게 선택하세요.',
 '밑단으로 갈수록 슬림하게 좁아지는 실루엣이라 로퍼·단화·스니커즈 어디에나 단정하게 매치돼요.',
 '허리·허벅지는 편하게 맞고 밑단으로 갈수록 단정하게 좁아지는 테이퍼드 핏이라 평소 사이즈 추천드려요.',
 '너무 달라붙지 않는 깔끔한 슬림·테이퍼드 실루엣이라 평소 허리 치수로 딱 보기 좋게 떨어져요.',
 '다리선이 매끄럽게 정리되면서 움직임도 편해 출근룩과 데일리 바지로 손이 자주 가요.',
 '평소 사이즈로 슬림하게 딱 맞고, 허벅지 쪽 여유를 원하시면 한 치수 업하시면 편해요.',
 '밑단이 깔끔하게 정리되는 테이퍼드 라인이라 발목이 드러나거나 신발 위에 얹혀도 단정해요.',
 '허벅지 공간은 여유롭고 밑단만 살짝 좁아지는 릴렉스 테이퍼드 핏이라 평소 사이즈로도 아주 편해요.',
 '외관은 단정한 테이퍼드 라인이면서 안쪽 여유가 있어 답답함 없이 착용하기 좋아요.',
 '허벅지가 있는 체형도 부담 없이 입을 수 있고 아래로 갈수록 깔끔하게 정리돼요.',
 '테이퍼드 핏 중에서도 여유 있게 나온 편이라 슬림하게 딱 맞추시려면 한 치수 다운도 괜찮아요.',
 '앉고 일어날 때 허리·허벅지가 넉넉하면서도 밑단이 정돈돼 깔끔한 인상을 줘요.',
 '전체적으로 슬림하게 붙는 핏이라 여유 있게 입으시려면 한 치수 업을 추천드려요.',
 '몸에 가볍게 밀착되는 슬림 핏으로 아우터 안 이너로 입기 딱 좋아요.',
 '어깨와 팔 라인이 단정하게 잡히는 핏이라 깔끔하게 떨어져요.',
 '평소 호수 착용 시 딱 맞는 핏감이고, 넉넉한 핏은 한 사이즈 크게 선택하세요.',
 '라인이 슬림하게 정리돼 단품으로도, 레이어드 이너로도 활용하기 좋아요.',
 '어깨와 품이 정사이즈로 깔끔하게 떨어져 평소 호수 그대로 추천드려요.',
 '부담 없는 스탠다드 핏이라 평소 입으시는 사이즈 선택 시 딱 보기 좋아요.',
 '팔·어깨 움직임이 편하고 기장감도 적당해 데일리로 자주 손이 가요.',
 '딱 맞지도 크지도 않은 정석 핏이라 이너와 단품 모두 활용하기 좋아요.',
 '평소 호수로 깔끔하게 맞고, 여유 있는 실루엣을 원하시면 한 치수 업해 주세요.',
 '품과 어깨가 여유 있게 나온 핏이라 평소 호수로도 자연스럽게 루즈하게 떨어져요.',
 '넉넉한 세미 오버핏이라 활동하기 편하고, 안에 이너를 겹쳐 입어도 여유 있어요.',
 '어깨선이 자연스럽게 내려오는 여유 핏이라 체형 커버에도 부담이 없어요.',
 '여유 있는 실루엣으로 나와 평소 호수 선택 시 트렌디하게 입기 좋아요.',
 '넉넉하게 입는 핏이 매력적이고, 단정하게 딱 맞게 입으시려면 한 치수 다운도 괜찮아요.',
 '군더더기 없이 슬림하게 떨어지는 아우터라 두꺼운 이너를 입으실 분은 한 치수 업 추천드려요.',
 '얇은 티셔츠나 니트 위에 깔끔하게 걸치기 좋은 단정한 핏이에요.',
 '어깨와 품이 슬림하게 잡혀 코트 안 경량 이너 아우터로도 활용하기 좋아요.',
 '평소 호수 착용 시 딱 맞게 감기는 핏감이고, 여유 있게 걸치려면 한 사이즈 크게 추천해요.',
 '부해 보이지 않고 라인이 깔끔하게 정리돼 출근룩·데일리 아우터로 잘 어울려요.',
 '기본 니트나 맨투맨 위에 평소 호수로 깔끔하게 걸치기 좋은 정사이즈 아우터예요.',
 '어깨와 소매 기장이 정석으로 떨어져 평소 입으시는 사이즈 그대로 추천드려요.',
 '두꺼운 후드나 두툼한 니트와 겹쳐 입으실 분은 한 치수 업하시면 더 여유로워요.',
 '움직일 때 어깨·암홀이 편하고 실루엣이 단정해 매일 손이 가는 아우터예요.',
 '평소 호수 선택 시 부해 보이지 않고 가장 깔끔한 아우터 핏이 나와요.',
 '품과 암홀이 넉넉하게 나와 두꺼운 후드나 니트 위에 걸쳐도 편안해요.',
 '여유 있는 오버핏 실루엣이라 평소 호수 그대로 입으시면 자연스럽게 멋스러워요.',
 '어깨선이 여유롭게 떨어져 겨울철 겹쳐 입기에도 답답함이 없어요.',
 '넉넉한 아우터 핏이라 활동성이 좋고 체형에 구애 없이 편하게 걸치기 좋아요.',
 '여유롭게 나온 아우터라 딱 맞게 입으시려면 한 치수 다운도 고려해 보세요.',
]);

export const STAFF_FIT_NOTES_BY_FIT=STAFF_FIT_NOTES_BY_KIND.top;

export const STAFF_FIT_NOTE_PRESETS=STAFF_FIT_NOTES_BY_KIND.top.regular;

export const STAFF_AVATAR_ASSETS=Object.freeze({
 'male-manager':'staff-male-manager.jpg',
 'male-staff':'staff-male-staff.jpg',
 'female-1':'staff-female-1.jpg',
 'female-2':'staff-female-2.jpg',
});
export const STAFF_AVATAR_ASSET_NAMES=Object.freeze(Object.values(STAFF_AVATAR_ASSETS));

const ACCESSORY_RE=/벨트|머플러|목도리|양말|삭스|모자|볼캡|캡모자|비니|장갑|글러브|우산|가방|백팩|에코백|크로스백|토트백|파우치|스카프|넥워머|신발|슬리퍼|슈즈|지갑|키링|잡화|액세서리/i;
const BOTTOM_RE=/의류하의|PANTS|TROUSERS|바지|팬츠|슬랙스|청바지|데님\s*팬츠|반바지|스커트|치마|레깅스|조거|카고/i;
const OUTER_RE=/의류아우터|\bOUTER\b|패딩|점퍼|자켓|재킷|코트|블루종|무스탕|바람막이|윈드브레이커|야상|트렌치|베스트|조끼/i;
const SINGLE_SIZE_RE=/^(?:FREE|F|ONE\s*SIZE|ONESIZE|OS|단일|프리)$/i;

const MEN_TOP_TABLE={
 XS:{usual:'85~90',body:'160~168cm · 50~58kg'},
 S:{usual:'90~95',body:'165~173cm · 58~67kg'},
 M:{usual:'95~100',body:'170~178cm · 66~75kg'},
 L:{usual:'100~105',body:'175~183cm · 74~84kg'},
 XL:{usual:'105~110',body:'178~186cm · 83~93kg'},
 '2XL':{usual:'110~115',body:'180~190cm · 92~104kg'},
 XXL:{usual:'110~115',body:'180~190cm · 92~104kg'},
 '3XL':{usual:'115+',body:'182cm 이상 · 102kg 이상'},
 '90':{usual:'S (90)',body:'165~172cm · 56~64kg'},
 '95':{usual:'M (95)',body:'170~176cm · 64~72kg'},
 '100':{usual:'L (100)',body:'174~181cm · 71~80kg'},
 '105':{usual:'XL (105)',body:'177~185cm · 80~90kg'},
 '110':{usual:'2XL (110)',body:'180~189cm · 90~102kg'},
};

const WOMEN_TOP_TABLE={
 XXS:{usual:'44 이하',body:'150~158cm · 40~45kg'},
 XS:{usual:'44 (85)',body:'152~162cm · 42~49kg'},
 S:{usual:'55 (90)',body:'155~165cm · 47~55kg'},
 M:{usual:'66 (95)',body:'158~168cm · 54~62kg'},
 L:{usual:'77 (100)',body:'160~170cm · 61~70kg'},
 XL:{usual:'88 (105)',body:'162~172cm · 68~78kg'},
 '2XL':{usual:'88~99',body:'164~174cm · 76~86kg'},
 '85':{usual:'XS (44)',body:'152~162cm · 42~49kg'},
 '90':{usual:'S (55)',body:'155~165cm · 47~55kg'},
 '95':{usual:'M (66)',body:'158~168cm · 54~62kg'},
 '100':{usual:'L (77)',body:'160~170cm · 61~70kg'},
 '105':{usual:'XL (88)',body:'162~172cm · 68~78kg'},
};

const UNISEX_TOP_TABLE={
 XS:{usual:'여성 44~55 · 남성 85',body:'155~165cm · 45~56kg'},
 S:{usual:'여성 55~66 · 남성 90~95',body:'160~170cm · 53~65kg'},
 M:{usual:'여성 66~77 · 남성 95~100',body:'168~177cm · 63~74kg'},
 L:{usual:'남성 100~105',body:'174~183cm · 73~84kg'},
 XL:{usual:'남성 105~110',body:'178~186cm · 83~95kg'},
 '2XL':{usual:'남성 110~115',body:'180~190cm · 92~105kg'},
 XXL:{usual:'남성 110~115',body:'180~190cm · 92~105kg'},
};

const MEN_BOTTOM_LETTER={
 XS:{usual:'26~27인치',body:'163~170cm · 52~60kg'},
 S:{usual:'28~29인치',body:'166~174cm · 58~67kg'},
 M:{usual:'30~31인치',body:'170~178cm · 66~75kg'},
 L:{usual:'32~33인치',body:'175~183cm · 74~84kg'},
 XL:{usual:'34~36인치',body:'178~186cm · 83~94kg'},
 '2XL':{usual:'36~38인치',body:'180~190cm · 92~105kg'},
 XXL:{usual:'36~38인치',body:'180~190cm · 92~105kg'},
};

const WOMEN_BOTTOM_LETTER={
 XXS:{usual:'23~24인치',body:'150~158cm · 40~45kg'},
 XS:{usual:'24~25인치 (44)',body:'152~162cm · 42~48kg'},
 S:{usual:'25~26인치 (55)',body:'155~165cm · 47~54kg'},
 M:{usual:'27~28인치 (66)',body:'158~168cm · 53~61kg'},
 L:{usual:'29~30인치 (77)',body:'160~170cm · 60~69kg'},
 XL:{usual:'31~32인치 (88)',body:'162~172cm · 67~77kg'},
};

const UNISEX_BOTTOM_LETTER={
 XS:{usual:'25~26인치',body:'155~165cm · 45~54kg'},
 S:{usual:'27~28인치',body:'162~172cm · 53~64kg'},
 M:{usual:'29~31인치',body:'168~177cm · 63~74kg'},
 L:{usual:'32~33인치',body:'174~183cm · 73~84kg'},
 XL:{usual:'34~36인치',body:'178~186cm · 83~94kg'},
 '2XL':{usual:'36~38인치',body:'180~190cm · 92~105kg'},
};

function detectGender(product){
 const g=clean(product?.gender);
 if(/^(여성|여자|WOMEN|FEMALE)$/i.test(g))return 'women';
 if(/^(남성|남자|MEN|MALE)$/i.test(g))return 'men';
 const catText=Object.values(product?.category||{}).filter(v=>typeof v==='string').join(' ');
 const text=clean(`${product?.rawName||''} ${product?.name||''} ${catText} ${(product?.sourceCategory||[]).join(' ')}`);
 if(/여성|여자|WOMEN/i.test(text)&&!/남성|남자|\bMEN\b/i.test(text))return 'women';
 if(/남성|남자|\bMEN\b/i.test(text)&&!/여성|여자|WOMEN/i.test(text))return 'men';
 return 'unisex';
}

function inferStaffGender(staff){
 const g=staff?.gender;
 if(g==='men'||g==='women')return g;
 const label=clean(staff?.label);
 const id=clean(staff?.id);
 if(/^여|우먼|여성/.test(label)||/female|woman/i.test(id))return 'women';
 if(/^남|맨|남성|매니저/.test(label)||/male/i.test(id))return 'men';
 return 'unisex';
}

function matchesProductGender(staff,productGender){
 if(productGender!=='men'&&productGender!=='women')return true;
 const sg=inferStaffGender(staff);
 if(sg==='unisex')return true;
 return sg===productGender;
}

function detectGarmentKind(product){
 const pool=clean(`${product?.rawName||''} ${product?.name||''} ${Object.values(product?.category||{}).filter(v=>typeof v==='string').join(' ')} ${(product?.sourceCategory||[]).join(' ')}`);
 if(ACCESSORY_RE.test(pool))return 'accessory';
 if(BOTTOM_RE.test(pool))return 'bottom';
 if(OUTER_RE.test(pool))return 'outer';
 return 'top';
}

function detectBottomStyle(product){
 const title=clean(`${product?.rawName||''} ${product?.name||''}`);
 const desc=clean(product?.officialDescription||'');
 const check=s=>{
  if(/세미\s*와이드|와이드|\bWIDE\b|벌룬|배기|루즈\s*핏|릴렉스\s*핏|파라슈트|카고\s*와이드/i.test(s))return 'wide';
  if(/스트레이트|\bSTRAIGHT\b|일자\s*핏|일자핏|일자\s*팬츠|일자\s*바지/i.test(s))return 'straight';
  if(/슬림\s*테이퍼드|테이퍼드|\bTAPERED\b|슬림\s*핏|\bSLIM\b|스키니|\bSKINNY\b|레깅스/i.test(s))return 'slim';
  return '';
 };
 return check(title)||check(desc)||'straight';
}

function noteBucketKey(kind,bottomStyle){
 if(kind==='bottom'){
  const bs=BOTTOM_FIT_STYLES.some(s=>s.key===bottomStyle)?bottomStyle:'straight';
  return `bottom_${bs}`;
 }
 if(kind==='outer')return 'outer';
 return 'top';
}

function detectFitFeel(product){
 const pool=clean(`${product?.rawName||''} ${product?.name||''} ${product?.officialDescription||''}`);
 if(/오버\s*핏|루즈\s*핏|와이드|세미\s*와이드|릴렉스\s*핏|벌룬|배기|여유로운\s*(?:실루엣|핏)/i.test(pool))return 'loose';
 if(/슬림\s*핏|스키니|타이트\s*핏|슬림\s*테이퍼드/i.test(pool))return 'slim';
 return 'regular';
}

function normalizeSizeKey(raw){
 const s=clean(String(raw||'').normalize('NFKC')).toUpperCase();
 const base=s.replace(/\s*\([^)]*\)\s*/g,' ').trim();
 const inch=base.match(/^(\d{2})(?:\s*(?:인치|INCH|"))?$/i);
 if(inch)return inch[1];
 const letter=base.match(/^(X{0,3}S|M|X{0,3}L|[2-4]XL)$/);
 if(letter)return letter[1];
 const numSize=base.match(/^(85|90|95|100|105|110|115)$/);
 if(numSize)return numSize[1];
 return base;
}

function inchBottomEntry(inchStr,gender){
 const n=Number(inchStr);
 if(!Number.isFinite(n)||n<22||n>44)return null;
 if(gender==='women'){
  const usual=n<=25?`${n}인치 (44~55)`:n<=27?`${n}인치 (55~66)`:n<=29?`${n}인치 (66~77)`:`${n}인치 (77~88)`;
  const kgMin=Math.max(40,Math.round((n-23)*5+43)),kgMax=kgMin+7;
  const cmMin=n<=25?152:n<=27?156:n<=29?159:161;
  return {usual,body:`${cmMin}~${cmMin+10}cm · ${kgMin}~${kgMax}kg`};
 }
 const usual=n<=28?`${n}인치 (S)`:n<=31?`${n}인치 (M)`:n<=33?`${n}인치 (L)`:n<=35?`${n}인치 (XL)`:`${n}인치 (2XL)`;
 const kgMin=Math.max(52,Math.round((n-27)*4.5+56)),kgMax=kgMin+8;
 const cmMin=n<=28?165:n<=31?170:n<=33?174:178;
 return {usual,body:`${cmMin}~${cmMin+9}cm · ${kgMin}~${kgMax}kg`};
}

export function isApparelSizeGuideEligible(product){
 if(!product)return false;
 if(detectGarmentKind(product)==='accessory')return false;
 const sizes=(Array.isArray(product.sizes)?product.sizes:[]).map(clean).filter(Boolean);
 const valid=sizes.filter(s=>!SINGLE_SIZE_RE.test(s));
 return valid.length>=2;
}

function defaultTip(kind,fitFeel){
 if(fitFeel==='loose')return SIZE_GUIDE_TIP_PRESETS[2].text;
 if(fitFeel==='slim')return SIZE_GUIDE_TIP_PRESETS[3].text;
 if(kind==='bottom')return SIZE_GUIDE_TIP_PRESETS[4].text;
 if(kind==='outer')return SIZE_GUIDE_TIP_PRESETS[1].text;
 return SIZE_GUIDE_TIP_PRESETS[0].text;
}

export function defaultSizeGuide(product){
 const kind=detectGarmentKind(product);
 const bottomStyle=kind==='bottom'?detectBottomStyle(product):'';
 const gender=detectGender(product);
 const fitFeel=detectFitFeel(product);
 const sizes=(Array.isArray(product?.sizes)?product.sizes:[]).map(clean).filter(Boolean);
 const eligible=isApparelSizeGuideEligible(product);
 const rows=[];
 if(eligible){
  const table=kind==='bottom'
   ?(gender==='women'?WOMEN_BOTTOM_LETTER:gender==='men'?MEN_BOTTOM_LETTER:UNISEX_BOTTOM_LETTER)
   :(gender==='women'?WOMEN_TOP_TABLE:gender==='men'?MEN_TOP_TABLE:UNISEX_TOP_TABLE);
  for(const rawSize of sizes){
   if(SINGLE_SIZE_RE.test(rawSize))continue;
   const key=normalizeSizeKey(rawSize);
   let entry=table[key];
   if(!entry&&kind==='bottom'&&/^\d{2}$/.test(key))entry=inchBottomEntry(key,gender);
   if(!entry)entry={usual:rawSize,body:'아래 공식 실측표 참고'};
   rows.push({size:rawSize,usual:entry.usual,body:entry.body});
  }
 }
  return {
  version:1,
  style:String(product?.style||''),
  sourceUrl:String(product?.sourceUrl||''),
  eligible,
  enabled:eligible&&rows.length>=2,
  customized:false,
  gender,
  kind,
  ...(bottomStyle?{bottomStyle}:{}),
  fitFeel,
  usualHeader:kind==='bottom'?'평소 허리':'평소 호수',
  rows,
  staffReviews:[],
  managerTip:'',
 };
}

function staffProfilesPath(dataRoot){
 return path.join(dataRoot,'store-staff-profiles.json');
}

function sanitizeStaffProfile(raw,index){
 const id=clean(raw?.id||`staff-${index+1}`).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,32)||`staff-${index+1}`;
 const label=clean(raw?.label).slice(0,24);
 if(!label)return null;
 const gender=['men','women','unisex'].includes(raw?.gender)?raw.gender:'unisex';
 const height=clean(raw?.height).replace(/[^0-9.~-]/g,'').slice(0,12);
 const weight=clean(raw?.weight).replace(/[^0-9.~-]/g,'').slice(0,12);
 const usualTop=clean(raw?.usualTop).slice(0,24);
 const usualBottom=clean(raw?.usualBottom).slice(0,24);
 return {id,label,gender,height,weight,usualTop,usualBottom};
}

export async function readStaffProfiles(dataRoot){
 if(!dataRoot)return DEFAULT_STAFF_PROFILES.map(p=>({...p}));
 try{
  const parsed=JSON.parse(await readFile(staffProfilesPath(dataRoot),'utf8'));
  const list=Array.isArray(parsed?.profiles)?parsed.profiles:Array.isArray(parsed)?parsed:[];
  const cleaned=list.map(sanitizeStaffProfile).filter(Boolean);
  if(cleaned.length)return cleaned;
 }catch(e){
  if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;
 }
 return DEFAULT_STAFF_PROFILES.map(p=>({...p}));
}

export async function saveStaffProfiles(dataRoot,profiles){
 if(!dataRoot)throw Error('저장 경로를 확인해 주세요.');
 const list=(Array.isArray(profiles)?profiles:[]).slice(0,12).map(sanitizeStaffProfile).filter(Boolean);
 if(!list.length)throw Error('최소 1명 이상의 스태프 이름을 입력해 주세요.');
 const file=staffProfilesPath(dataRoot);
 await mkdir(path.dirname(file),{recursive:true});
 const tmp=file+'.tmp';
 const payload={version:1,updatedAt:new Date().toISOString(),profiles:list};
 await writeFile(tmp,JSON.stringify(payload,null,2),'utf8');
 await rename(tmp,file);
 return list;
}

function buildPresetTextSet(kind){
 const bucket=STAFF_FIT_NOTES_BY_KIND[kind];
 const set=new Set();
 if(!bucket)return set;
 for(const arr of Object.values(bucket)){
  for(const item of arr||[]){
   if(item?.text)set.add(item.text);
  }
 }
 return set;
}

const PRESET_TEXTS_BY_BUCKET={
 top:buildPresetTextSet('top'),
 outer:buildPresetTextSet('outer'),
 bottom_straight:buildPresetTextSet('bottom_straight'),
 bottom_wide:buildPresetTextSet('bottom_wide'),
 bottom_slim:buildPresetTextSet('bottom_slim'),
};

function alignStaffNoteForKind(note,kind,bottomStyle,fitFeel,index,style=''){
 if(!note||!kind)return note;
 const bucketKey=noteBucketKey(kind,bottomStyle);
 const ownSet=PRESET_TEXTS_BY_BUCKET[bucketKey];
 if(ownSet&&ownSet.has(note))return note;
 const isOtherPreset=LEGACY_PRESET_TEXTS.has(note)||Object.entries(PRESET_TEXTS_BY_BUCKET).some(([k,set])=>k!==bucketKey&&set.has(note));
 if(!isOtherPreset)return note;
 const fit=['slim','regular','loose'].includes(fitFeel)?fitFeel:'regular';
 const pool=STAFF_FIT_NOTES_BY_KIND[bucketKey]?.[fit]||STAFF_FIT_NOTES_BY_KIND[bucketKey]?.regular||[];
 if(!pool.length)return note;
 const seed=[...String(style||'')].reduce((acc,ch)=>acc+ch.charCodeAt(0),0);
 return pool[(seed+index)%pool.length].text;
}

function sanitizeStaffReviews(reviews,{kind='',bottomStyle='',fitFeel='regular',gender='unisex',style=''}={}){
 if(!Array.isArray(reviews))return [];
 const out=[];
 for(const item of reviews.slice(0,10)){
  const label=clean(item?.label).slice(0,24);
  if(!label)continue;
  const id=clean(item?.id).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,32);
  const staffGender=['men','women','unisex'].includes(item?.gender)?item.gender:'unisex';
  if(!matchesProductGender({id,label,gender:staffGender},gender))continue;
  const height=clean(item?.height).replace(/[^0-9.~-]/g,'').slice(0,12);
  const weight=clean(item?.weight).replace(/[^0-9.~-]/g,'').slice(0,12);
  const usual=clean(item?.usual).slice(0,28);
  const wornSize=clean(item?.wornSize).slice(0,24);
  const rawNote=clean(item?.note).slice(0,120);
  const note=alignStaffNoteForKind(rawNote,kind,bottomStyle,fitFeel,out.length,style);
  const enabled=item?.enabled===true;
  out.push({id,label,gender:staffGender,height,weight,usual,wornSize,note,enabled});
 }
 return out;
}

function validStyle(style){
 const s=String(style||'').trim();
 if(!/^\d{6}$/.test(s))throw Error('6자리 품번을 확인해 주세요.');
 return s;
}

function configPath(dataRoot,style){
 return path.join(dataRoot,'smartstore-details',validStyle(style),'size-guide.json');
}

export async function readSizeGuideConfig(product,dataRoot){
 if(!product?.style||!/^\d{6}$/.test(String(product.style))||!dataRoot)return null;
 try{
  const saved=JSON.parse(await readFile(configPath(dataRoot,product.style),'utf8'));
  if(saved?.version!==1||String(saved.style)!==String(product.style))return null;
  if(product.sourceUrl&&saved.sourceUrl&&saved.sourceUrl!==product.sourceUrl)return null;
  return saved;
 }catch(e){
  if(e.code==='ENOENT'||e instanceof SyntaxError)return null;
  throw e;
 }
}

function sanitizeRows(rows,fallbackRows){
 if(!Array.isArray(rows)||!rows.length)return fallbackRows;
 const out=[];
 for(const row of rows.slice(0,12)){
  const size=clean(row?.size).slice(0,24);
  const usual=clean(row?.usual).slice(0,40);
  const body=clean(row?.body).slice(0,60);
  if(!size)continue;
  out.push({size,usual:usual||size,body:body||'아래 공식 실측표 참고'});
 }
 return out.length?out:fallbackRows;
}

export async function resolveSizeGuide(product,dataRoot){
 const base=defaultSizeGuide(product);
 const saved=await readSizeGuideConfig(product,dataRoot);
 if(!saved)return base;
 const fitFeel=SIZE_GUIDE_FITS.some(f=>f.key===saved.fitFeel)?saved.fitFeel:base.fitFeel;
 const bottomStyle=base.kind==='bottom'?(BOTTOM_FIT_STYLES.some(s=>s.key===saved.bottomStyle)?saved.bottomStyle:base.bottomStyle):'';
 return {
  ...base,
  enabled:saved.enabled===true,
  customized:true,
  ...(bottomStyle?{bottomStyle}:{}),
  fitFeel,
  usualHeader:typeof saved.usualHeader==='string'&&clean(saved.usualHeader)?clean(saved.usualHeader).slice(0,24):base.usualHeader,
  mannequinNote:typeof saved.mannequinNote==='string'?clean(saved.mannequinNote).slice(0,80):null,
  rows:sanitizeRows(saved.rows,base.rows),
  staffReviews:sanitizeStaffReviews(saved.staffReviews,{kind:base.kind,bottomStyle,fitFeel,gender:base.gender,style:base.style}),
  managerTip:typeof saved.managerTip==='string'?clean(saved.managerTip).slice(0,220):base.managerTip,
  updatedAt:saved.updatedAt||null,
 };
}

export async function saveSizeGuideConfig(product,dataRoot,payload={}){
 const style=validStyle(product?.style);
 const file=configPath(dataRoot,style);
 if(payload.reset===true){
  await rm(file,{force:true});
  return defaultSizeGuide(product);
 }
 const base=defaultSizeGuide(product);
 const fitFeel=SIZE_GUIDE_FITS.some(f=>f.key===payload.fitFeel)?payload.fitFeel:base.fitFeel;
 const bottomStyle=base.kind==='bottom'?(BOTTOM_FIT_STYLES.some(s=>s.key===payload.bottomStyle)?payload.bottomStyle:base.bottomStyle):'';
 const rows=sanitizeRows(payload.rows,base.rows);
 const staffReviews=sanitizeStaffReviews(payload.staffReviews,{kind:base.kind,bottomStyle,fitFeel,gender:base.gender,style});
 const managerTip=typeof payload.managerTip==='string'?clean(payload.managerTip).slice(0,220):base.managerTip;
 const usualHeader=typeof payload.usualHeader==='string'&&clean(payload.usualHeader)?clean(payload.usualHeader).slice(0,24):base.usualHeader;
 const mannequinNote=typeof payload.mannequinNote==='string'?clean(payload.mannequinNote).slice(0,80):null;
 const record={
  version:1,
  style,
  sourceUrl:String(product?.sourceUrl||''),
  enabled:payload.enabled===true,
  ...(bottomStyle?{bottomStyle}:{}),
  fitFeel,
  usualHeader,
  ...(mannequinNote!==null?{mannequinNote}:{}),
  rows,
  staffReviews,
  managerTip,
  updatedAt:new Date().toISOString(),
 };
 await mkdir(path.dirname(file),{recursive:true});
 const tmp=file+'.tmp';
 await writeFile(tmp,JSON.stringify(record,null,2),'utf8');
 await rename(tmp,file);
 return {
  ...base,
  ...record,
  customized:true,
 };
}

function formatStaffSpecs(staff){
 const parts=[];
 if(staff.height)parts.push(`${staff.height}cm`);
 if(staff.weight)parts.push(`${staff.weight}kg`);
 if(staff.usual)parts.push(`평소 ${staff.usual}`);
 return parts.join(' · ');
}

export function staffAvatarVariant(staff,index=0){
 const label=clean(staff?.label);
 const id=clean(staff?.id);
 const gender=staff?.gender||'unisex';
 const isWomen=gender==='women'||/^여|우먼|여성/.test(label)||/female|woman/.test(id);
 if(isWomen){
  if(/2/.test(label)||/2/.test(id))return 'female-2';
  if(/1/.test(label)||/1/.test(id))return 'female-1';
  return index%2===1?'female-2':'female-1';
 }
 if(/매니저|점장|manager/i.test(label)||/manager/i.test(id))return 'male-manager';
 return 'male-staff';
}

export function staffAvatarSvg(staff,{size=74,index=0}={}){
 const variant=staffAvatarVariant(staff,index);
 const s=Math.max(24,Math.min(120,Number(size)||74));
 const clipId=`sg-av-${variant}-${index}`;
 let bg='#f3eee6',ring='#d4c7b4',body='';
 if(variant==='male-manager'){
  // 남매니저: 단정한 가르마 헤어 · 안경 · 차콜 자켓+화이트 셔츠 · 브론즈 매니저 뱃지
  bg='#f3eee6';ring='#d4c7b4';
  body=`
   <path d="M10 69c2-15.5 11.5-23.5 24-23.5s22 8 24 23.5z" fill="#232220"/>
   <path d="M27.5 45.6 34 56l6.5-10.4" fill="#ffffff"/>
   <path d="M32.4 51.4 34 57l1.6-5.6" fill="#7a5c3c"/>
   <rect x="41.5" y="53.2" width="6.8" height="3.3" rx="1.2" fill="#c8a273"/>
   <rect x="29.5" y="39.5" width="9" height="8" rx="3.5" fill="#f0cfb5"/>
   <circle cx="34" cy="30.5" r="11.8" fill="#f5d9c3"/>
   <path d="M22 29c.5-8.5 5.8-13.5 12.6-13.5 6.8 0 11.4 4.4 11.5 12.4-2.2-3.4-5.2-5.2-10-5.4-4.2-.2-8.2 1.2-11.4 4.2-1.1 1-1.9 1.7-2.7 2.3z" fill="#242220"/>
   <path d="M22.2 26.8c.2 1.6.5 3.1.9 4.2m21.8-4.2c-.2 1.6-.5 3.1-.9 4.2" stroke="#242220" stroke-width="1.8" stroke-linecap="round"/>
   <rect x="25.2" y="27.8" width="7.2" height="5.2" rx="2.2" fill="none" stroke="#3c352f" stroke-width="1.4"/>
   <rect x="35.6" y="27.8" width="7.2" height="5.2" rx="2.2" fill="none" stroke="#3c352f" stroke-width="1.4"/>
   <line x1="32.4" y1="30.2" x2="35.6" y2="30.2" stroke="#3c352f" stroke-width="1.3"/>
   <circle cx="28.8" cy="30.4" r="1.2" fill="#1f1d1b"/>
   <circle cx="39.2" cy="30.4" r="1.2" fill="#1f1d1b"/>
   <path d="M30.8 36.2c1.8 1.6 4.6 1.6 6.4 0" fill="none" stroke="#8a5a44" stroke-width="1.5" stroke-linecap="round"/>`;
 }else if(variant==='male-staff'){
  // 남직원: 댄디 내림머리 · 딥 네이비 크루넥 스웨터 · 밝은 미소
  bg='#eef2f6';ring='#c8d2dc';
  body=`
   <path d="M10.5 69c2-15.2 11.2-23.2 23.5-23.2s21.5 8 23.5 23.2z" fill="#2d435c"/>
   <path d="M27.8 46.2c2 3.2 10.4 3.2 12.4 0" fill="none" stroke="#e9eef3" stroke-width="2.2" stroke-linecap="round"/>
   <rect x="29.8" y="39.5" width="8.4" height="7.6" rx="3.4" fill="#efd0b7"/>
   <circle cx="34" cy="30.8" r="11.5" fill="#f6dbc5"/>
   <path d="M22.2 29.8c-.2-8.4 5.2-14.2 12-14.2 6.8 0 11.8 5.2 11.6 13.6-1.5-2.6-3.5-4.3-6.2-5.1-1.3 1.5-3.4 2.3-5.8 2.3-2.9 0-5.4-1.2-7-2.7-2.2 1.2-3.6 3.3-4.6 6.1z" fill="#322a24"/>
   <circle cx="29.6" cy="31.2" r="1.35" fill="#1f1d1b"/>
   <circle cx="38.4" cy="31.2" r="1.35" fill="#1f1d1b"/>
   <path d="M30.5 36.4c2 1.8 5 1.8 7 0" fill="none" stroke="#8a5a44" stroke-width="1.5" stroke-linecap="round"/>`;
 }else if(variant==='female-1'){
  // 여직원 1: 깔끔한 단발 보브컷 · 웜 오트/베이지 니트 · 부드러운 미소
  bg='#f8f2ec';ring='#e0cfbe';
  body=`
   <path d="M20.2 31.5c0-9.6 5.6-16.2 13.8-16.2s13.8 6.6 13.8 16.2c0 6.2-1.4 10.6-3.6 12.8H23.8c-2.2-2.2-3.6-6.6-3.6-12.8z" fill="#3b2c25"/>
   <path d="M11 69c2-15 11-22.8 23-22.8s21 7.8 23 22.8z" fill="#c79e79"/>
   <path d="M28.2 46.5c1.8 3.2 9.8 3.2 11.6 0" fill="#f8f2ec"/>
   <rect x="30.2" y="39.8" width="7.6" height="7.4" rx="3.2" fill="#f2d2bc"/>
   <circle cx="34" cy="31.2" r="10.8" fill="#fae1ce"/>
   <path d="M23.2 29.8c1.6-5.2 5.4-8 10.8-8 5.2 0 9.1 2.7 10.8 7.8-2.4-2.2-5.4-3.4-9.2-3.4-2.8 0-5.4.8-7.4 2.4-1.8-1-3.4-.5-5 1.2z" fill="#3b2c25"/>
   <circle cx="29.8" cy="31.5" r="1.3" fill="#261f1b"/>
   <circle cx="38.2" cy="31.5" r="1.3" fill="#261f1b"/>
   <circle cx="26.8" cy="34.2" r="1.8" fill="#f2b6a8" opacity="0.55"/>
   <circle cx="41.2" cy="34.2" r="1.8" fill="#f2b6a8" opacity="0.55"/>
   <path d="M31 36.2c1.7 1.5 4.3 1.5 6 0" fill="none" stroke="#9e5f50" stroke-width="1.5" stroke-linecap="round"/>`;
 }else{
  // 여직원 2: 자연스러운 긴 헤어 · 딥 로즈/버건디 가디건 · 환한 미소
  bg='#f7f0f1';ring='#dfcad0';
  body=`
   <path d="M19.5 32c0-10 5.8-16.8 14.5-16.8S48.5 22 48.5 32c0 9.4-2 16.5-4.5 20.5H24c-2.5-4-4.5-11.1-4.5-20.5z" fill="#2c2321"/>
   <path d="M11 69c2-15 11-22.8 23-22.8s21 7.8 23 22.8z" fill="#7c3a44"/>
   <path d="M28.5 46.2 34 54.5l5.5-8.3" fill="#faf6f2"/>
   <rect x="30.2" y="39.8" width="7.6" height="7.4" rx="3.2" fill="#f2d2bc"/>
   <circle cx="34" cy="31" r="10.8" fill="#fae1ce"/>
   <path d="M23.2 29.5c1.8-5.4 5.7-8.2 10.8-8.2 5.3 0 9.3 2.9 10.8 8.2-2.6-2.8-6-4.2-10.8-4.2-4.8 0-8.2 1.4-10.8 4.2z" fill="#2c2321"/>
   <circle cx="29.8" cy="31.5" r="1.3" fill="#261f1b"/>
   <circle cx="38.2" cy="31.5" r="1.3" fill="#261f1b"/>
   <circle cx="26.8" cy="34.2" r="1.8" fill="#f0b1a8" opacity="0.55"/>
   <circle cx="41.2" cy="34.2" r="1.8" fill="#f0b1a8" opacity="0.55"/>
   <path d="M30.8 36c1.9 1.7 4.5 1.7 6.4 0" fill="none" stroke="#9e5656" stroke-width="1.5" stroke-linecap="round"/>`;
 }
 return `<svg data-staff-avatar="${variant}" viewBox="0 0 68 68" width="${s}" height="${s}" aria-hidden="true" style="display:block;width:${s}px;height:${s}px;flex-shrink:0;border-radius:50%;overflow:hidden;"><defs><clipPath id="${clipId}"><circle cx="34" cy="34" r="32"/></clipPath></defs><circle cx="34" cy="34" r="32.5" fill="${bg}"/><g clip-path="url(#${clipId})">${body}</g><circle cx="34" cy="34" r="32.2" fill="none" stroke="${ring}" stroke-width="1.8"/></svg>`;
}

export function sizeGuideSection(product,{mannequinNote='',assetBase='',imageUrl=null,usePhotoAvatars=false}={}){
 const guide=product?.smartstoreDetail?.sizeGuide||defaultSizeGuide(product);
 if(!guide||guide.enabled!==true)return '';
 const hasRows=Array.isArray(guide.rows)&&guide.rows.length>0;
 const activeStaff=(Array.isArray(guide.staffReviews)?guide.staffReviews:[])
  .filter(s=>s.enabled===true&&(clean(s.wornSize)||clean(s.note))&&matchesProductGender(s,guide.gender));
 if(!hasRows&&!activeStaff.length)return '';
 const usualHeader=guide.usualHeader||(guide.kind==='bottom'?'평소 허리':'평소 호수');
 const resolvedMannequin=typeof guide.mannequinNote==='string'?guide.mannequinNote:mannequinNote;
 const fitBar=SIZE_GUIDE_FITS.map(item=>{
  const active=item.key===guide.fitFeel;
  return `<div data-fit-step="${esc(item.key)}"${active?' data-fit-active="true"':''} style="text-align:center;padding:16px 10px;font-size:24px;font-weight:${active?'800':'600'};line-height:1.25;letter-spacing:-0.4px;background:${active?'#171717':'#f6f4ef'};color:${active?'#ffffff':'#666'};border:1px solid ${active?'#171717':'#dfd9ce'};">${esc(item.label)}</div>`;
 }).join('');
 const mannequinRow=resolvedMannequin
  ?`<div data-size-guide-mannequin style="display:flex;align-items:baseline;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:20px 24px;background:#faf9f6;border:1px solid #e2ddd3;margin:0 0 28px;"><span style="font-size:22px;font-weight:700;color:#7a5c3c;">매장 마네킹 착용 기준</span><strong style="font-size:26px;font-weight:800;color:#141414;">${esc(resolvedMannequin)}</strong></div>`
  :'';
 const rowsHtml=hasRows
  ?`<table style="width:100%;border-collapse:collapse;border-top:1.5px solid #171717;border-bottom:1.5px solid #171717;">`
   +`<thead><tr style="background:#f6f4ef;border-bottom:1px solid #d8d2c6;"><th scope="col" style="padding:16px 14px;text-align:left;font-size:22px;font-weight:700;color:#555;">사이즈</th><th scope="col" style="padding:16px 14px;text-align:left;font-size:22px;font-weight:700;color:#555;">${esc(usualHeader)}</th><th scope="col" style="padding:16px 14px;text-align:left;font-size:22px;font-weight:700;color:#555;">추천 체형 참고</th></tr></thead>`
   +`<tbody>${guide.rows.map((row,i)=>`<tr style="${i?'border-top:1px solid #e6e2d9;':''}"><th scope="row" style="padding:20px 14px;text-align:left;font-size:30px;font-weight:800;color:#141414;white-space:nowrap;width:120px;">${esc(row.size)}</th><td style="padding:20px 14px;font-size:26px;font-weight:700;color:#7a5c3c;line-height:1.35;">${esc(row.usual)}</td><td style="padding:20px 14px;font-size:25px;font-weight:500;color:#333;line-height:1.4;">${esc(row.body)}</td></tr>`).join('')}</tbody></table>`
  :'';
 const staffHtml=activeStaff.length
  ?`<div data-size-guide-staff style="margin:32px 0 0;border-top:1.5px solid #171717;padding-top:24px;">`
   +`<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px;">`
   +`<div style="font-size:28px;font-weight:800;color:#141414;letter-spacing:-0.5px;">동탄점 매장 스태프 착용 참고</div>`
   +`<span class="ss1-en" style="font-size:20px;font-weight:700;color:#7a5c3c;">STAFF FIT</span></div>`
   +`<div style="display:flex;flex-direction:column;gap:14px;">`
   +activeStaff.map((staff,idx)=>{
    const specs=formatStaffSpecs(staff);
    const rawWorn=clean(staff.wornSize);
    const sizeText=rawWorn?(/착용$/.test(rawWorn)?rawWorn:`${rawWorn} 착용`):'';
    const variant=staffAvatarVariant(staff,idx);
    const photoFile=STAFF_AVATAR_ASSETS[variant];
    const resolvedPhoto=usePhotoAvatars&&assetBase&&photoFile?(typeof imageUrl==='function'?imageUrl(assetBase+photoFile):assetBase+photoFile):'';
    const avatar=resolvedPhoto
     ?`<img data-staff-avatar="${variant}" src="${esc(resolvedPhoto)}" alt="" aria-hidden="true" style="display:block;width:76px;height:76px;flex-shrink:0;border-radius:50%;object-fit:cover;object-position:center 18%;border:2px solid #d8cfc2;background:#f3eee6;">`
     :staffAvatarSvg(staff,{size:74,index:idx});
    return `<div data-staff-review style="padding:22px 24px;background:#f6f4ef;border:1px solid #dfd9ce;">`
     +`<div style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;${staff.note?'margin-bottom:14px;':''}">`
     +`<div style="display:flex;align-items:center;gap:16px;min-width:0;flex:1;">`
     +avatar
     +`<div style="min-width:0;display:flex;flex-direction:column;gap:4px;"><strong style="font-size:27px;font-weight:800;line-height:1.25;color:#141414;">${esc(staff.label)}</strong>${specs?`<span style="font-size:23px;font-weight:600;line-height:1.35;color:#555;">${esc(specs)}</span>`:''}</div>`
     +`</div>`
     +(sizeText?`<span style="display:inline-block;padding:8px 18px;background:#171717;color:#ffffff;font-size:24px;font-weight:800;line-height:1.2;white-space:nowrap;">${esc(sizeText)}</span>`:'')
     +`</div>`
     +(staff.note?`<p style="margin:0;padding-left:92px;font-size:25px;font-weight:500;line-height:1.55;color:#2c2a27;">“${esc(staff.note)}”</p>`:'')
     +`</div>`;
   }).join('')
   +`</div></div>`
  :'';
 const tipHtml=clean(guide.managerTip)
  ?`<div data-size-guide-tip style="margin:22px 0 0;padding:16px 20px;background:#faf9f6;border-left:3px solid #7a5c3c;"><span style="font-size:20px;font-weight:800;color:#7a5c3c;margin-right:10px;">매장 참고</span><span style="font-size:23px;font-weight:500;line-height:1.55;color:#333;">${esc(guide.managerTip)}</span></div>`
  :'';
 return `<section data-size-guide data-size-guide-fit="${esc(guide.fitFeel)}" aria-labelledby="store-size-guide-heading" style="padding:60px 44px;background:#ffffff;border-top:1px solid #ece8df;">`
  +`<div style="display:flex;align-items:baseline;justify-content:space-between;gap:14px;flex-wrap:wrap;padding-bottom:20px;border-bottom:1.5px solid #171717;margin:0 0 32px;">`
  +`<div><div style="font-size:22px;font-weight:700;color:#7a5c3c;margin-bottom:8px;">롯데백화점 동탄점 매니저 가이드</div><h2 id="store-size-guide-heading" style="margin:0;font-size:44px;font-weight:800;line-height:1.28;letter-spacing:-0.9px;color:#141414;">체형별 사이즈 추천</h2></div>`
  +`<span class="ss1-en" style="font-size:22px;font-weight:700;letter-spacing:0.8px;color:#7a5c3c;white-space:nowrap;">SIZE GUIDE</span></div>`
  +`<div style="margin:0 0 24px;"><div style="font-size:22px;font-weight:700;color:#555;margin-bottom:12px;">착용 핏 체감</div><div data-size-guide-fit-bar style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">${fitBar}</div></div>`
  +mannequinRow
  +rowsHtml
  +staffHtml
  +tipHtml
  +`<p style="margin:22px 0 0;font-size:21px;font-weight:500;line-height:1.6;color:#666;">※ 롯데백화점 동탄점 매장 응대 기준 참고 가이드이며, 체형과 선호 핏에 따라 차이가 있을 수 있습니다. 아래 공식 실측표와 함께 확인해 주세요.</p>`
  +`</section>`;
}
