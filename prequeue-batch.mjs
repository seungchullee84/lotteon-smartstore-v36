export const MAX_PREQUEUE_BATCH_ITEMS=20;

export function parsePrequeueStyles(input,{maxItems=MAX_PREQUEUE_BATCH_ITEMS}={}){
 const rawTokens=Array.isArray(input)
  ?input.map(x=>String(x??'').trim()).filter(Boolean)
  :String(input??'').split(/[\s,;|/]+/).map(x=>x.trim()).filter(Boolean);

 const seen=new Set();
 const valid=[];
 const invalid=[];
 let duplicateCount=0;

 for(const token of rawTokens){
  const digits=token.replace(/[^0-9]/g,'');
  // Accept pure 6-digit style codes (or tokens wrapped with brackets/quotes like "375908").
  const cleaned=token.replace(/^["'()\[\]#]+|["'()\[\]#]+$/g,'');
  if(/^\d{6}$/.test(cleaned)){
   if(seen.has(cleaned)){duplicateCount++;continue;}
   seen.add(cleaned);
   valid.push(cleaned);
   continue;
  }
  if(/^\d{6}$/.test(digits)&&!/[a-zA-Z]/.test(token)){
   if(seen.has(digits)){duplicateCount++;continue;}
   seen.add(digits);
   valid.push(digits);
   continue;
  }
  invalid.push(token.slice(0,32));
 }

 const truncatedCount=Math.max(0,valid.length-maxItems);
 const styles=valid.slice(0,maxItems);
 return {styles,invalid,duplicateCount,truncatedCount};
}
