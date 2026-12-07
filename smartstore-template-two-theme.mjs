import {officialTemplateTitle} from './smartstore-template-title.mjs';

const palettes={
 women:{
  paper:'#faf8f4',
  card:'#fdfcf9',
  opening:'#181715',
  openingInk:'#faf8f4',
  openingMuted:'#cdc7bc',
  openingRule:'#35322d',
  soft:'#f1eee7',
  alternate:'#fdfcf9',
  banner:'#181715',
  ink:'#181715',
  muted:'#625d55',
  accent:'#8c6a43',
  button:'#8c6a43',
  border:'#ddd8ce'
 },
 men:{
  paper:'#faf8f4',
  card:'#fdfcf9',
  opening:'#16181b',
  openingInk:'#f7f8fa',
  openingMuted:'#c3cad2',
  openingRule:'#30353c',
  soft:'#efeff0',
  alternate:'#fdfcf9',
  banner:'#16181b',
  ink:'#18191c',
  muted:'#5a6068',
  accent:'#4a5d6e',
  button:'#364654',
  border:'#d8dce0'
 },
 neutral:{
  paper:'#faf8f4',
  card:'#fdfcf9',
  opening:'#191817',
  openingInk:'#faf8f4',
  openingMuted:'#ccc7be',
  openingRule:'#36332f',
  soft:'#f2efe9',
  alternate:'#fdfcf9',
  banner:'#191817',
  ink:'#191817',
  muted:'#635e57',
  accent:'#706558',
  button:'#544c42',
  border:'#ddd8cf'
 }
};

export function templateTwoTheme(product){
 const gender=String(product?.gender||'').trim();
 const key=/^(여성|여자|WOMEN|WOMAN|FEMALE)$/i.test(gender)?'women':/^(남성|남자|MEN|MAN|MALE)$/i.test(gender)?'men':'neutral';
 return {key,...palettes[key],needsGenderReview:key==='neutral'&&!/^(공용|남녀공용|유니섹스|UNISEX)$/i.test(gender)};
}

export function templateTwoHeadline(product,points=[]){
 const supported=points.filter(point=>point.evidence?.trim());
 const evidence=supported.map(point=>point.evidence).join(' ');
 if(/레이어드/.test(evidence)&&/단독/.test(evidence)&&/편안|부담.*착용/.test(evidence))return ['단독으로도,','겹쳐 입어도','편안하게.'];
 return [supported[0]?.title||officialTemplateTitle(product)];
}
