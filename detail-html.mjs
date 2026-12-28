import {sanitizeNaverWashingText} from './notice.mjs';

export function officialDetailKeys(images,embedded=[]){
  const seen=new Set();
  return ['detail','size','check','info'].filter(key=>{
    const src=images[key];
    if(!src||seen.has(src)||(images.detail&&key!=='detail'&&embedded.includes(key)))return false;
    seen.add(src);
    return true;
  });
}

const escapeHtml=value=>String(value??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const cleanInline=value=>String(value??'').replace(/브러[시쉬]드|\bBRUSHED\b/gi,'기모').replace(/\s+/g,' ').trim();
const cleanColorName=value=>cleanInline(String(value??'').replace(/^\d+\s*/,''));

function summarizeLotteMaterial(material){
  const clean=cleanInline(material);
  if(!clean)return '';
  if(clean.length<=34)return `${clean} 소재`;
  const fibers=[];
  for(const [re,label] of [
    [/캐시미어/,'캐시미어'],
    [/메리노울/,'메리노울'],
    [/(?<![가-힣])(?:울|모)(?:\s*\d|%|$|\s)/,'울'],
    [/린넨|리넨/,'린넨'],
    [/나일론/,'나일론'],
    [/면|코튼/,'면'],
    [/레이온/,'레이온'],
    [/모달/,'모달'],
    [/아크릴/,'아크릴'],
    [/충전재|다운|오리털|거위털/,'충전재'],
    [/폴리에스터/,'폴리에스터'],
    [/폴리우레탄|스판/,'스판'],
  ]){
    if(re.test(clean)&&!fibers.includes(label))fibers.push(label);
    if(fibers.length>=3)break;
  }
  return fibers.length?`${fibers.join('·')} 소재`:`${clean.slice(0,32).trimEnd()} 소재`;
}

export function buildLotteDetailTextBlocks(product){
  if(!product||typeof product!=='object')return {topHtml:'',bottomHtml:'',altBase:''};
  const style=cleanInline(product.style);
  const rawTitle=cleanInline(product.name||product.rawName||'');
  const titleNoStyle=style?cleanInline(rawTitle.replace(new RegExp(`\\b${style}\\b`,'g'),'')):rawTitle;
  const isGiordano=!product.sourceBrand||/지오다노|giordano/i.test(String(product.sourceBrand));
  const brandLabel=isGiordano?'지오다노':cleanInline(product.sourceBrand);
  const altBase=cleanInline([brandLabel&&!titleNoStyle.includes(brandLabel)?brandLabel:'',titleNoStyle||rawTitle,style].filter(Boolean).join(' '));

  const material=cleanInline(product.material||'');
  const country=cleanInline(product.country||product.origin||'');
  const manufactured=cleanInline(product.manufactured||product.manufactureDate||'');
  const washing=sanitizeNaverWashingText(cleanInline(product.washing||product.care||''));
  const colors=[...new Set((Array.isArray(product.colors)?product.colors:[]).map(cleanColorName).filter(Boolean))];
  const sizes=[...new Set((Array.isArray(product.sizes)?product.sizes:[]).map(cleanInline).filter(Boolean))];

  // 2. 최상단 초슬림 백화점 공식 매장 안내 바
  const summaryBits=[];
  if(titleNoStyle)summaryBits.push(titleNoStyle);
  if(material)summaryBits.push(summarizeLotteMaterial(material));
  if(colors.length)summaryBits.push(`색상 ${colors.length}종`);
  if(sizes.length)summaryBits.push(`사이즈 ${sizes.join('·')}`);
  const headerKicker=isGiordano
    ?'롯데백화점 동탄점 · 지오다노 공식 매장 검수 출고'
    :`롯데백화점 공식 매장 · ${brandLabel||'정품'} 검수 출고`;
  const topHtml=summaryBits.length
    ?`<div data-lotte-top-banner="1" style="margin:0 auto 18px;padding:14px 18px;background:#faf9f6;border-top:2px solid #222;border-bottom:1px solid #e5e2da;text-align:center;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;line-height:1.55">`
      +`<p style="margin:0 0 4px;font-size:12px;font-weight:700;letter-spacing:0.4px;color:#6b5b4b">${escapeHtml(headerKicker)}</p>`
      +`<p style="margin:0;font-size:14px;font-weight:500;color:#222;word-break:keep-all">${escapeHtml(summaryBits.join(' · '))}</p>`
      +`</div>`
    :'';

  // 3. 최하단 공식 스펙 테이블 & 백화점 Q&A 블록
  const specRows=[];
  if(material){
    const matHtml=material.split(/\s*\/\s*/).map(escapeHtml).join('<br>');
    specRows.push(['소재',matHtml]);
  }
  if(colors.length){
    specRows.push([`색상 (${colors.length}종)`,escapeHtml(colors.join(', '))]);
  }
  if(sizes.length){
    specRows.push(['사이즈',escapeHtml(sizes.join(', '))]);
  }
  const mfgParts=[];
  if(country)mfgParts.push(`제조국 ${country}`);
  if(manufactured)mfgParts.push(`제조년월 ${manufactured}`);
  if(mfgParts.length){
    specRows.push(['제조 정보',escapeHtml(mfgParts.join(' / '))]);
  }
  if(washing){
    specRows.push(['세탁·관리',escapeHtml(washing)]);
  }

  const qaItems=[];
  if(isGiordano){
    qaItems.push(['Q. 정품인가요? 어디에서 출고되나요?','A. 네, 롯데백화점 동탄점 지오다노 공식 매장에서 직접 검수 후 출고되는 100% 정품입니다.']);
  }
  const factPool=`${rawTitle} ${product.rawName||''} ${material}`
    .replace(/버튼\s*다운|button[-\s]*down/gi,'버튼셔츠')
    .replace(/비\s*기모|노\s*기모|무\s*기모|기모\s*(?:없[는음]|미포함|제외)/g,' ');
  const isAccessory=/벨트|우산|머플러|목도리|모자|볼캡|비니|장갑|양말|가방|토트백|에코백|백팩/.test(`${rawTitle} ${product.rawName||''}`);
  const isUmbrella=/우산/.test(`${rawTitle} ${product.rawName||''}`);
  const isWinter=/기모|패딩|다운|플리스|후리스|코듀로이|골덴|캐시미어|메리노울|발열|(?<![가-힣])울\s*\d|(?<![가-힣])모\s*\d/.test(factPool);
  const isSummer=!isWinter&&/반팔|민소매|나시|반바지|버뮤다|린넨|냉감|쿨/.test(factPool);
  if(material){
    const matShort=summarizeLotteMaterial(material);
    const featureHint=isAccessory
      ?'로'
      :(/기모/.test(factPool)
        ?'에 기모 가공을 더해'
        :/경량/.test(factPool)
          ?'의 경량 사양으로'
          :/린넨/.test(factPool)
            ?'의 통기성 있는 원단으로'
            :/냉감/.test(factPool)
              ?'의 냉감 원단으로'
              :'로');
    const seasonHint=isUmbrella
      ?'비 오는 날 가볍고 편하게 사용하기 좋습니다.'
      :isAccessory
        ?'일상에서 부담 없이 활용하기 좋습니다.'
        :isWinter
          ?'겨울철 따뜻하고 편안하게 착용하기 좋습니다.'
          :isSummer
            ?'여름철 쾌적하게 착용하기 좋습니다.'
            :'일상에서 편안하게 활용하기 좋습니다.';
    qaItems.push(['Q. 어떤 계절과 소재의 상품인가요?',`A. ${matShort}${featureHint} ${seasonHint}`]);
  }
  if(colors.length||sizes.length){
    const parts=[];
    if(colors.length){
      parts.push(colors.length>=5
        ?`총 ${colors.length}가지 색상(${colors[0]} 외 ${colors.length-1}종)`
        :`${colors.join(', ')} 총 ${colors.length}가지 색상`);
    }
    if(sizes.length)parts.push(`${sizes.join(', ')} 사이즈`);
    qaItems.push(['Q. 색상과 사이즈 구성은 어떻게 되나요?',`A. ${parts.join('과 ')}로 구성되어 있습니다.`]);
  }
  if(washing){
    qaItems.push(['Q. 세탁 및 관리는 어떻게 하나요?',`A. 공식 취급 기준은 ${washing}이며, 제품 안쪽 케어라벨 안내에 따라 관리하시면 오래 깔끔하게 사용하실 수 있습니다.`]);
  }
  if(isGiordano){
    qaItems.push(['Q. 오늘 주문하면 언제 발송되나요?','A. 평일·토·일·공휴일(주 7일) 모두 오전 11시 30분 전까지 결제하시면 롯데백화점 동탄점 매장에서 당일 직출고됩니다. (백화점 정기휴무일 제외 · 매장 재고 소진 시 2~3일 소요)']);
  }
  const unusedLabel=isAccessory?'미사용·택 미제거':'미착용·택 미제거';
  const storeLine=isGiordano
    ?' 오프라인 매장: 경기도 화성시 동탄역로 160 롯데백화점 동탄점 지하 1층 지오다노 · 031-8036-3539 (평일 10:30~20:00 · 주말 10:30~20:30)'
    :'';
  qaItems.push(['Q. 교환·반품이나 매장 상담은 어떻게 하나요?',`A. 상품 수령 후 ${unusedLabel} 상태에 한해 롯데ON 주문 내역에서 간편하게 접수하실 수 있습니다.${storeLine}`]);

  const specSection=specRows.length
    ?`<div style="margin-bottom:28px">`
      +`<p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#111;border-bottom:2px solid #222;padding-bottom:8px">공식 상품 스펙</p>`
      +`<table style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.65;color:#222"><tbody>`
      +specRows.map(([k,v])=>`<tr><th style="width:120px;padding:10px 12px;text-align:left;vertical-align:top;background:#faf9f6;border-bottom:1px solid #ece9e2;font-weight:600;color:#444">${escapeHtml(k)}</th><td style="padding:10px 12px;text-align:left;border-bottom:1px solid #ece9e2;word-break:keep-all">${v}</td></tr>`).join('')
      +`</tbody></table></div>`
    :'';

  const qaSection=qaItems.length
    ?`<div>`
      +`<p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#111;border-bottom:2px solid #222;padding-bottom:8px">자주 묻는 질문 (Q&amp;A)</p>`
      +qaItems.map(([q,a])=>`<div style="margin:0 0 14px;padding:12px 14px;background:#faf9f6;border-radius:6px"><p style="margin:0 0 4px;font-size:14px;font-weight:700;color:#1a1a1a">${escapeHtml(q)}</p><p style="margin:0;font-size:14px;color:#444;line-height:1.65;word-break:keep-all">${escapeHtml(a)}</p></div>`).join('')
      +`</div>`
    :'';

  const bottomHtml=(specSection||qaSection)
    ?`<div data-lotte-bottom-seo="1" style="margin:36px auto 12px;padding:24px 20px;border-top:1px solid #e5e2da;text-align:left;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif">${specSection}${qaSection}</div>`
    :'';

  return {topHtml,bottomHtml,altBase};
}

export function buildDetailContent(images,colors=[],colorImages={},originalDetailUrl=null,embedded=[],product=null){
  if(originalDetailUrl&&!images.detail)throw Error('기존 상세 이미지가 있지만 불러오지 못했습니다. 대표컷·추가컷으로 대체하지 않고 중단합니다.');
  const keys=images.detail?officialDetailKeys(images,embedded):['main','extra1','extra2','size','check','info'];
  const {topHtml,bottomHtml,altBase}=buildLotteDetailTextBlocks(product);
  const photo=(src,altSuffix='')=>{
    const altText=altBase?cleanInline([altBase,altSuffix,'공식 상세 이미지'].filter(Boolean).join(' ')):'';
    return `<img src="${escapeHtml(src)}" style="display:block;width:100%;max-width:100%;height:auto;margin:0 auto" alt="${escapeHtml(altText)}">`;
  };
  const groups=!images.detail?colors.map(color=>({color,urls:[...new Set(colorImages[color]||[])].slice(0,2)})).filter(g=>g.urls.length):[];
  let sources,body;
  if(groups.length){
    const notices=[...new Set(['size','check','info'].map(k=>images[k]).filter(Boolean))];
    sources=[...groups.flatMap(g=>g.urls),...notices];
    body=groups.map(g=>`<h2 style="margin:64px 0 24px;font-size:24px;font-weight:500;letter-spacing:1px;color:#222">${escapeHtml(g.color)}</h2>`+g.urls.map(u=>photo(u,cleanColorName(g.color))).join('')).join('')+notices.map(u=>photo(u,'정보고시')).join('');
  }else{
    sources=[...new Set(keys.map(key=>images[key]).filter(Boolean))];
    body=sources.map(u=>photo(u)).join('');
  }
  const html='<div style="text-align:center;max-width:900px;margin:0 auto">'+topHtml+body+bottomHtml+'</div>';
  return {html,sources};
}
