import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {buildSmartstoreDetail} from '../smartstore-detail.mjs';
import {validateTemplateHeadline,templateHeadlineEdits} from '../smartstore-template-headline.mjs';
import {applyProductEdits} from '../product-edits.mjs';

test('직접 입력 제목은 템플릿 3에서 텍스트로만 반영하고 공식·판매 상품명은 보존한다',()=>{
 const p={style:'123456',name:'판매용 상품명',rawName:'공식 상품명',gender:'남성',colors:[],sizes:[],images:{},templateHeadline:'따뜻한 하루\n<script>문구</script>'};
 const $=load(buildSmartstoreDetail(p).html);
 const titleNode=$('[data-template-main-title]');
 assert.equal(titleNode.find('script').length,0);
 assert.match(titleNode.html(),/따뜻한 하루<br>&lt;script&gt;문구&lt;\/script&gt;/);
 const automatic=load(buildSmartstoreDetail({...p,templateHeadline:''}).html);
 assert(!automatic('[data-template-main-title]').text().includes('따뜻한 하루'));
 assert.equal(p.name,'판매용 상품명');
 assert.equal(p.rawName,'공식 상품명');
 assert.equal(applyProductEdits(p,{style:p.style,fields:{templateHeadline:''}}).templateHeadline,'');
 assert.equal(validateTemplateHeadline('첫 줄\r\n둘째 줄'),'첫 줄\n둘째 줄');
 for(const value of [null,{},'가'.repeat(121)])assert.throws(()=>validateTemplateHeadline(value),/120자/);
});

test('템플릿 3 직접 입력 제목은 저장·복원되며 빈 값 초기화 시 판매/공식 상품명으로 되돌아간다',()=>{
 const original={style:'376923',name:'판매용 제목',rawName:'후드 덕다운 푸퍼',gender:'여성',colors:[],sizes:[],images:{}};
 const custom=templateHeadlineEdits(original,'추운 날에도,\n포근하게');
 assert.equal(custom.templateHeadline,'추운 날에도,\n포근하게');
 assert.equal(custom.templateHeadline3,'추운 날에도,\n포근하게');
 const edited=applyProductEdits(original,{style:original.style,fields:custom});
 const editedHtml=load(buildSmartstoreDetail(edited).html)('[data-template-main-title]').html();
 assert.match(editedHtml,/추운 날에도,<br>포근하게/);
 const reset=applyProductEdits(edited,{style:edited.style,fields:templateHeadlineEdits(edited,'')});
 const resetText=load(buildSmartstoreDetail(reset).html)('[data-template-main-title]').text();
 assert.match(resetText,/판매용 제목/);
 assert.equal(edited.name,original.name);
 assert.equal(edited.rawName,original.rawName);
});
