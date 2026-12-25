const routes={'smartstore-template-headline':'smartstore','smartstore-inline-edit':'smartstore','smartstore-inline-photo':'smartstore','smartstore-combine-photos':'smartstore',open:'lotte',run:'lotte','smartstore-template':'smartstore','smartstore-open':'smartstore','smartstore-plan':'smartstore','smartstore-test':'smartstore','smartstore-auto':'smartstore','smartstore-detail-only':'smartstore','smartstore-import-photos':'smartstore','smartstore-import-photos-apply':'smartstore','smartstore-tags-validate':'smartstore','smartstore-tags':'smartstore','smartstore-tags-remove':'smartstore','smartstore-tags-search':'smartstore','smartstore-tags-selection':'smartstore','smartstore-tags-selected':'smartstore','smartstore-optimize-title':'smartstore','smartstore-ai-settings':'smartstore'};
export function requireChannel(endpoint,channel){
 const expected=endpoint==='smartstore-two-choice-upload'?'smartstore':routes[endpoint];
 // Older open tabs omit channel; their endpoint already fixes the destination.
 if(expected&&channel!==undefined&&channel!==expected)throw Error('선택한 판매채널과 실행 요청이 다릅니다. 화면을 새로고침하고 판매채널을 확인해 주세요.');
 return expected;
}
