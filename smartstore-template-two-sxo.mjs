import {load} from 'cheerio';
import {templateMainHeadline} from './smartstore-template-headline.mjs';
import {sellingPointIntro} from './smartstore-selling-points.mjs';

// Template 2 editorial magazine normalization: preserve source images, seller data and section contracts.
export function templateTwoSxoBody(html,product,name,points=[]){
 const $=load(html,null,false);
 const title=templateMainHeadline(product,name,2);
 const heading=$('[data-template-main-title]');
 heading.text(title).attr('data-template-default-title',name);
 $('.ss2-kicker,.ss2-description,.ss2-product-line>span').remove();
 const lead=sellingPointIntro(points);
 if(lead)$('<p class="ss2-intro-lead" data-intro-lead></p>').text(lead).insertAfter(heading);
 $('.ss2-photo-signature').each((_,node)=>{
  const n=$(node);n.find('span').first().remove();
 });
 $('.ss2-points').insertAfter('[data-product-intro]');
 $('[data-top-shipping-strip]').insertAfter('[data-product-intro]');
 $('[data-brand-video-heading], [data-brand-video]').insertBefore('[data-store-banner]');
 const paletteCount=$('.ss2-palette-grid .ss2-palette-item').length;
 const paletteCols=Math.min(4,Math.max(1,paletteCount));
 $('.ss2-palette-grid').attr('data-palette-cols',String(paletteCols)).attr('style',`--columns:${paletteCols}`);
 $('.ss2-palette .ss2-section-title').text('색상, 한눈에 비교해 보세요.');
 $('.ss2-detail-bridge').remove();
 return $.html();
}

export const templateTwoSxoCss=`
.ss2-color:nth-of-type(even)+[data-shipping-promo]{--shipping-start:var(--paper)}
.ss2-color:nth-of-type(odd)+[data-shipping-promo]{--shipping-start:var(--card)}
.ss2-intro+[data-shipping-promo],.ss2-points+[data-shipping-promo]{--shipping-start:var(--paper)}
`;
