import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePrequeueStyles,MAX_PREQUEUE_BATCH_ITEMS} from '../prequeue-batch.mjs';

test('쉼표·공백·줄바꿈·괄호로 섞인 다중 품번에서 6자리만 순서대로 중복 제거 추출한다',()=>{
 const res=parsePrequeueStyles('375908, 026982\n416972  375908\t#056940  abc123  12345  1234567');
 assert.deepEqual(res.styles,['375908','026982','416972','056940']);
 assert.equal(res.duplicateCount,1);
 assert.deepEqual(res.invalid,['abc123','12345','1234567']);
 assert.equal(res.truncatedCount,0);
});

test('최대 20개 상한을 초과한 품번은 안전하게 잘라내고 보류 건수를 알린다',()=>{
 const many=Array.from({length:25},(_,i)=>String(100000+i));
 const res=parsePrequeueStyles(many);
 assert.equal(res.styles.length,MAX_PREQUEUE_BATCH_ITEMS);
 assert.equal(res.truncatedCount,5);
 assert.equal(res.invalid.length,0);
});

test('빈 입력이나 잘못된 문자열만 넣으면 유효 품번 0건을 반환한다',()=>{
 const res=parsePrequeueStyles('hello world 123');
 assert.deepEqual(res.styles,[]);
 assert.deepEqual(res.invalid,['hello','world','123']);
});
