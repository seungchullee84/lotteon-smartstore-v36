import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDetailContent,officialDetailKeys} from '../detail-html.mjs';

test('롯데ON 상세는 원본에 포함된 표만 제외하고 고유한 표는 남긴다',()=>{
  const images={detail:'detail.jpg',size:'size.jpg',check:'check.jpg',info:'info.jpg'};
  assert.deepEqual(officialDetailKeys(images,['size','info']),['detail','check']);
  assert.deepEqual(buildDetailContent(images,[],{},null,['size','info']).sources,['detail.jpg','check.jpg']);
  assert.deepEqual(buildDetailContent({...images,detail:null},[],{},null,['size','info']).sources,['size.jpg','check.jpg','info.jpg']);
});
test('기존 상세 이미지가 있으면 색상별 사진이 준비되어 있어도 원본만 사용',()=>{
  assert.deepEqual(buildDetailContent({detail:'original.jpg',main:'main.jpg',info:'info.jpg'},['블랙'],{'블랙':['black1.jpg','black2.jpg']},'original.jpg').sources,['original.jpg','info.jpg']);
});
test('발견한 원본 상세 이미지를 불러오지 못하면 임의 대체하지 않고 중단',()=>{
  assert.throws(()=>buildDetailContent({main:'main.jpg'},['블랙'],{'블랙':['black1.jpg','black2.jpg']},'original.jpg'),/대체하지 않고 중단/);
});
test('입력한 색상 순서대로 색상명과 사진 두 장을 배치',()=>{
  const result=buildDetailContent({main:'main.jpg',info:'info.jpg'},['02브라운','01블랙'],{'01블랙':['b1.jpg','b2.jpg','b3.jpg'],'02브라운':['r1.jpg','r2.jpg']});
  assert.deepEqual(result.sources,['r1.jpg','r2.jpg','b1.jpg','b2.jpg','info.jpg']);
  assert.ok(result.html.indexOf('02브라운')<result.html.indexOf('01블랙'));
  assert.ok(!result.html.includes('b3.jpg'));
});
test('상세 이미지가 없으면 대표컷과 추가컷 뒤에 고시 이미지를 배치',()=>{
  const images={main:'main.jpg',extra1:'extra1.jpg',extra2:'extra2.jpg',size:'size.jpg',check:'check.jpg',info:'info.jpg'};
  const result=buildDetailContent(images);
  assert.deepEqual(result.sources,Object.values(images));
  assert.equal((result.html.match(/<img /g)||[]).length,6);
});
test('기존 상세 이미지가 있으면 대표사진을 중복 추가하지 않음',()=>{
  assert.deepEqual(buildDetailContent({detail:'detail.jpg',main:'main.jpg',extra1:'extra.jpg',info:'info.jpg'}).sources,['detail.jpg','info.jpg']);
});
test('중복 사진은 한 번만 넣고 주소 속성은 이스케이프',()=>{
  const result=buildDetailContent({main:'a.jpg?x=1&y="2"',extra1:'a.jpg?x=1&y="2"',info:'info.jpg'});
  assert.equal(result.sources.length,2);assert.match(result.html,/&amp;y=&quot;2&quot;/);
});
test('롯데ON 상품 정보 전달 시 이미지 alt·최상단 공식 매장 바·최하단 스펙 및 Q&A를 추가하고 이미지 개수는 유지한다',()=>{
  const images={detail:'detail.jpg',info:'info.jpg'};
  const product={
    style:'375908',
    name:'여성 패딩 경량 퀼팅 라운드 자켓 겨울 375908',
    rawName:'여성 경량 패딩 자켓',
    material:'겉감: 나일론 100% / 충전재: 폴리에스터 100%',
    colors:['09블랙','01아이보리'],
    sizes:['XS','S','M','L'],
    country:'미얀마',
    manufactured:'2026-09',
    washing:'손세탁, 표백제 금지',
  };
  const result=buildDetailContent(images,product.colors,{},'detail.jpg',[],product);
  assert.deepEqual(result.sources,['detail.jpg','info.jpg']);
  assert.equal((result.html.match(/<img /g)||[]).length,2,'추가 이미지 태그가 생기지 않아야 합니다');
  assert.match(result.html,/alt="지오다노 여성 패딩 경량 퀼팅 라운드 자켓 겨울 375908 공식 상세 이미지"/);
  assert.match(result.html,/data-lotte-top-banner="1"/);
  assert.match(result.html,/롯데백화점 동탄점 · 지오다노 공식 매장 검수 출고/);
  assert.match(result.html,/data-lotte-bottom-seo="1"/);
  assert.match(result.html,/공식 상품 스펙/);
  assert.match(result.html,/자주 묻는 질문/);
  assert.equal(result.html.split('자주 묻는 질문')[1].includes('375908'),false,'Q&A 영역에는 품번이 노출되지 않아야 합니다');
});
