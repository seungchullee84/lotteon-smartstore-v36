/* Hallmark · Editorial Department Store Template 2 · Deep charcoal cover, warm ivory paper, 1px hairline grid, bronze indices, and unified editorial banner and store service footer. */
export const templateTwoCss=`
.ss2{
  width:860px;
  max-width:100%;
  margin:0 auto;
  background:var(--paper);
  color:var(--ink);
  font:500 18px/1.7 'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  word-break:keep-all;
  overflow-wrap:break-word;
  text-align:left;
  overflow-x:clip;
}
.ss2 *,.ss2 *::before,.ss2 *::after{box-sizing:border-box}
.ss2 img{display:block;width:100%;height:auto;max-width:100%;border:0}
.ss2 h1,.ss2 h2,.ss2 h3,.ss2 p,.ss2 figure{margin:0}

/* 1. 상단 공식 로고 헤더 */
.ss2-header{
  display:grid;
  grid-template-columns:minmax(0,1fr) auto auto;
  column-gap:24px;
  align-items:center;
  padding:24px 44px;
  border-bottom:1px solid var(--border);
  background:var(--paper);
}
.ss2-header .ss2-logo{
  grid-column:1;
  grid-row:1;
  width:220px;
  max-width:100%;
  height:36px;
  display:flex;
  align-items:center;
}
.ss2-header .ss2-logo img{width:auto;max-width:100%;height:28px;object-fit:contain}
.ss2-lotte-logo{
  grid-column:2;
  grid-row:1;
  width:190px;
  max-width:100%;
  height:36px;
  display:flex;
  align-items:center;
  justify-content:flex-end;
}
.ss2-lotte-logo img{width:auto;max-width:100%;height:26px;object-fit:contain}
.ss2-header .ss2-meta{
  grid-column:3;
  grid-row:1;
  white-space:nowrap;
  font-size:14px;
  font-weight:700;
  color:var(--accent);
  text-align:right;
}
.ss2-header .ss2-store{
  grid-column:1 / -1;
  grid-row:2;
  font-size:16px;
  color:var(--muted);
  margin:0;
}

/* 2. 하프-다크 에디토리얼 커버 히어로 (상단 타이틀만 딥 차콜 + 사진부터 밝은 아이보리 오버랩) */
.ss2-intro{
  padding:0 0 56px;
  background:var(--paper);
  color:var(--ink);
  text-align:left;
  border-bottom:1px solid var(--border);
}
.ss2-intro-band{
  padding:44px 44px 168px;
  background:var(--opening);
  color:var(--openingInk);
}
.ss2-intro.ss2-no-hero{padding-bottom:0}
.ss2-intro.ss2-no-hero .ss2-intro-band{padding-bottom:52px}
.ss2-intro-topbar{
  display:flex;
  align-items:baseline;
  justify-content:space-between;
  gap:16px;
  padding-bottom:20px;
  margin-bottom:28px;
  border-bottom:1px solid var(--openingRule);
}
.ss2-intro-store{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:18px;
  font-weight:700;
  color:var(--openingMuted);
}
.ss2-product-line{
  display:flex;
  align-items:center;
  justify-content:flex-end;
  gap:12px;
  margin:0;
  padding:0;
  border:0;
}
.ss2-product-line [data-style-number]{
  font-size:17px;
  color:var(--openingMuted);
  font-variant-numeric:tabular-nums;
}
.ss2-intro h1{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:44px;
  line-height:1.28;
  font-weight:800;
  letter-spacing:-0.025em;
  margin:0 0 18px;
  color:var(--openingInk);
  text-wrap:balance;
}
.ss2-intro .ss2-intro-lead{
  margin:0;
  color:var(--openingMuted);
  font-size:22px;
  font-weight:400;
  line-height:1.6;
  max-width:720px;
}
.ss2-hero-wrap{
  padding:0 44px;
  margin-top:-124px;
}
.ss2-hero-frame{
  background:var(--card);
  padding:12px;
  border:1px solid var(--border);
  box-shadow:0 18px 40px rgba(24,23,21,0.12);
}
.ss2-hero-frame>img{
  width:100%;
  height:auto;
  display:block;
}
.ss2-photo-signature{
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:16px;
  font-size:16px;
  color:var(--muted);
  margin-top:16px;
  padding-top:14px;
  border-top:1px solid var(--border);
}
.ss2-photo-signature-empty{display:none}

/* 3. 디자인과 원단의 특징 (에디토리얼 2x2 칼럼) */
.ss2-points{
  margin:0;
  padding:64px 44px;
  background:var(--paper);
  border-bottom:1px solid var(--border);
}
.ss2-section-bar{
  display:flex;
  align-items:baseline;
  justify-content:space-between;
  gap:16px;
  margin-bottom:32px;
}
.ss2-section-title{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:34px;
  line-height:1.32;
  font-weight:800;
  letter-spacing:-0.02em;
  color:var(--ink);
  text-wrap:balance;
}
.ss2-section-index{
  font-family:'Poppins','Pretendard',sans-serif;
  font-size:15px;
  font-weight:700;
  letter-spacing:0.06em;
  color:var(--accent);
  white-space:nowrap;
  font-variant-numeric:tabular-nums;
}
.ss2-point-grid{
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  border-top:1px solid var(--ink);
}
.ss2-point-grid>div{
  padding:32px 28px 32px 0;
  border-bottom:1px solid var(--border);
  min-width:0;
}
.ss2-point-grid>div:nth-child(even){
  padding-left:28px;
  padding-right:0;
  border-left:1px solid var(--border);
}
.ss2-point-num{
  display:block;
  font-family:'Poppins','Pretendard',sans-serif;
  font-size:18px;
  font-weight:700;
  letter-spacing:0.06em;
  color:var(--accent);
  margin-bottom:12px;
}
.ss2-point-grid h3{
  font-size:26px;
  line-height:1.38;
  font-weight:700;
  color:var(--ink);
  margin:0 0 12px;
}
.ss2-point-grid p{
  font-size:21px;
  line-height:1.62;
  color:var(--muted);
  margin:0;
}

/* 4. 컬러 팔레트 */
.ss2-palette{
  margin:0;
  padding:64px 44px;
  background:var(--card);
  border-bottom:1px solid var(--border);
}
.ss2-palette-grid{
  display:grid;
  grid-template-columns:repeat(4,minmax(0,1fr));
  gap:24px 16px;
  align-items:start;
}
.ss2-palette-item{
  color:inherit;
  text-decoration:none;
  min-width:0;
}
.ss2-palette-photo{
  background:var(--paper);
  border:1px solid var(--border);
  overflow:hidden;
}
.ss2-palette-name{
  display:block;
  font-size:20px;
  line-height:1.38;
  font-weight:800;
  letter-spacing:-0.02em;
  color:var(--ink);
  margin-top:14px;
  padding-top:12px;
  border-top:1px solid var(--ink);
}
.ss2-pending{
  aspect-ratio:3 / 4;
  display:flex;
  align-items:center;
  justify-content:center;
  font-size:16px;
  color:var(--muted);
  background:var(--soft);
}
.ss2-source-note{
  font-size:17px;
  line-height:1.65;
  color:var(--muted);
  margin:24px 0 0;
}
.ss2-palette .ss2-source-note{
  margin-top:28px;
  padding-top:16px;
  border-top:1px solid var(--border);
}

/* 5. 매장 마네킹 착용 안내 밴드 */
.ss2-mannequin-band{
  padding:40px 44px;
  background:var(--soft);
  border-bottom:1px solid var(--border);
  text-align:center;
}
.ss2-photo-heading{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:28px;
  font-weight:800;
  letter-spacing:-0.02em;
  color:var(--ink);
  margin:0;
}
.ss2-mannequin-band .ss2-source-note{
  margin:10px 0 0;
  font-size:19px;
}

/* 6. 색상별 에디토리얼 화보 챕터 */
.ss2-color{
  padding:56px 44px 60px;
  background:var(--card);
  border-bottom:1px solid var(--border);
}
.ss2-color:nth-of-type(even){background:var(--paper)}
.ss2-color-head{
  display:flex;
  align-items:baseline;
  gap:16px;
  flex-wrap:wrap;
  padding-bottom:20px;
  margin-bottom:28px;
  border-bottom:1px solid var(--ink);
}
.ss2-color-number{
  font-family:'Poppins','Pretendard',sans-serif;
  font-size:44px;
  line-height:1;
  font-weight:800;
  color:var(--accent);
  font-variant-numeric:tabular-nums;
}
.ss2-color-head h2{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:36px;
  font-weight:800;
  letter-spacing:-0.02em;
  line-height:1.25;
  color:var(--ink);
}
.ss2-caption{
  margin-left:auto;
  font-size:18px;
  line-height:1.5;
  color:var(--muted);
}
.ss2-color-photos{
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:12px;
  align-items:start;
}
.ss2-color-photos figure{min-width:0}
.ss2-color-photos figure:only-child{grid-column:1 / -1}
.ss2-color-photos[data-count-three] figure:first-child{grid-column:1 / -1}
.ss2-color [data-photo-note]{
  font-size:17px !important;
  color:var(--muted);
  text-align:center;
  margin:20px 0 0 !important;
  font-weight:600;
}

/* 7. 주 7일 배송 안내 & 공식 상세 원본 */
.ss2-color+[data-shipping-promo],
[data-folder-photos]+[data-shipping-promo]{padding-top:var(--shipping-gallery-gap,48px)}
[data-shipping-promo]{border-bottom:1px solid var(--border)}

.ss2-official{
  padding:64px 0 0;
  background:var(--card);
}
.ss2-official>.ss2-section-bar{
  padding:0 44px;
  margin-bottom:28px;
}
.ss2-official figure{margin:0}

/* 8. 밝은 에디토리얼 브랜드 필름 구간 */
.ss2-video-title{
  height:176px;
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  gap:12px;
  padding:24px 44px;
  text-align:center;
  background:var(--paper);
  color:var(--ink);
  border-top:2px solid var(--ink);
}
.ss2-video-title p{
  font-size:15px;
  color:var(--accent);
  font-weight:700;
}
.ss2-video-title h2{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:32px;
  line-height:1.35;
  font-weight:800;
  letter-spacing:-0.02em;
  color:var(--ink);
}
.ss2-video{
  padding:0 44px 48px;
  background:var(--paper);
}
.ss2-video video{
  display:block;
  width:100%;
  max-width:720px;
  height:auto;
  object-fit:contain;
  margin:0 auto;
  border:1px solid var(--border);
}

/* 9. 밝은 스톤 아이보리 에디토리얼 스토어 배너 (답답함 0%) */
.ss2-banner{
  display:grid;
  grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);
  align-items:stretch;
  text-decoration:none;
  color:var(--ink);
  background:var(--banner);
  border-top:1px solid var(--ink);
  border-bottom:1px solid var(--border);
}
.ss2-banner-copy{
  padding:48px 40px 48px 44px;
  display:flex;
  flex-direction:column;
  justify-content:center;
}
.ss2-banner-badge{
  display:inline-block;
  width:max-content;
  padding:6px 14px;
  margin-bottom:16px;
  border:1px solid var(--ink);
  color:var(--ink);
  font-size:14px;
  font-weight:700;
}
.ss2-banner-label{
  display:block;
  font-size:15px;
  color:var(--muted);
  margin-bottom:12px;
}
.ss2-banner h2{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:36px;
  line-height:1.36;
  font-weight:800;
  letter-spacing:-0.02em;
  color:var(--ink);
  margin:0 0 28px;
}
.ss2-banner strong{
  font-weight:800;
  color:var(--ink);
  border-bottom:2px solid var(--accent);
  padding-bottom:2px;
}
.ss2-banner-action{
  display:flex;
  justify-content:space-between;
  align-items:center;
  gap:16px;
  background:var(--opening);
  color:var(--openingInk);
  padding:18px 22px;
  font-size:18px;
  font-weight:700;
}
.ss2-banner-action b{font-size:24px;line-height:1;font-weight:400}
.ss2-banner-copy>p{
  font-size:15px;
  color:var(--muted);
  margin-top:16px;
}
.ss2-banner-model{
  background:var(--card);
  padding:16px;
  display:flex;
  align-items:center;
  justify-content:center;
  border-left:1px solid var(--border);
}

/* 10. 1안 에디토리얼 톤 100% 통합 푸터 (혜택·출고·교환반품·매장) */
.ss2-footer{
  padding:64px 44px 0;
  background:var(--paper);
  color:var(--ink);
}
.ss2-footer-intro{
  padding-bottom:28px;
  border-bottom:1px solid var(--ink);
}
.ss2-footer-kicker{
  display:block;
  font-size:15px;
  font-weight:700;
  color:var(--accent);
  margin-bottom:10px;
}
.ss2-service{
  padding:48px 0;
  border-bottom:1px solid var(--border);
}
.ss2-service.ss2-soft{
  margin:0 -44px;
  padding:48px 44px;
  background:var(--soft);
  border-bottom:1px solid var(--border);
}
.ss2-service-head{
  display:flex;
  align-items:baseline;
  justify-content:space-between;
  gap:16px;
  margin-bottom:28px;
}
.ss2-service h2{
  font-family:'Pretendard','Apple SD Gothic Neo','Malgun Gothic',sans-serif;
  font-size:30px;
  line-height:1.38;
  font-weight:800;
  letter-spacing:-0.02em;
  color:var(--ink);
}
.ss2-service-index{
  font-size:15px;
  font-weight:700;
  color:var(--accent);
  white-space:nowrap;
}
.ss2-service-lead{
  font-size:20px;
  line-height:1.7;
  color:var(--muted);
  margin-bottom:28px;
}
.ss2-service-grid{
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:24px;
  border-top:1px solid var(--border);
  padding-top:28px;
}
.ss2-service-grid>div{
  min-width:0;
  padding-right:16px;
  border-right:1px solid var(--border);
}
.ss2-service-grid>div:last-child{padding-right:0;border-right:0}
.ss2-service-grid>div>span,
.ss2-return-row>span{
  display:block;
  font-family:'Poppins','Pretendard',sans-serif;
  font-size:18px;
  font-weight:700;
  color:var(--accent);
}
.ss2-service h3{
  font-size:21px;
  line-height:1.4;
  font-weight:700;
  color:var(--ink);
  margin:12px 0 10px;
}
.ss2-service p{
  font-size:18px;
  line-height:1.68;
  color:var(--muted);
}
.ss2-service small{
  display:block;
  font-size:16px;
  line-height:1.6;
  color:var(--muted);
  margin-top:8px;
}
.ss2-service-note{
  font-size:16px;
  line-height:1.75;
  color:var(--muted);
  margin-top:28px;
  padding-top:20px;
  border-top:1px solid var(--border);
}
.ss2-shipping-steps{
  display:grid;
  grid-template-columns:repeat(3,minmax(0,1fr));
  gap:16px;
  margin-top:28px;
}
.ss2-step-box{
  background:var(--card);
  border:1px solid var(--border);
  border-top:2px solid var(--ink);
  padding:20px 18px;
}
.ss2-step-box small{
  display:block;
  margin:0 0 8px;
  font-size:14px;
  font-weight:700;
  color:var(--accent);
}
.ss2-step-box strong{
  display:block;
  font-size:21px;
  font-weight:700;
  color:var(--ink);
}
.ss2-return-row{
  display:grid;
  grid-template-columns:36px minmax(0,1fr);
  gap:16px;
  padding:24px 0;
  border-top:1px solid var(--border);
}
.ss2-return-row h3{margin-top:0}
.ss2-important{
  background:var(--soft);
  border-left:3px solid var(--accent);
  padding:16px 20px;
  margin-top:16px !important;
  color:var(--ink) !important;
  font-weight:700;
}
.ss2-contact-grid{
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:28px;
  padding-top:28px;
  border-top:1px solid var(--border);
}
.ss2-contact-grid>div{
  background:var(--card);
  border:1px solid var(--border);
  padding:24px;
  min-width:0;
}
.ss2-contact-kicker{
  display:block;
  font-size:13px;
  font-weight:700;
  color:var(--accent);
  margin-bottom:6px;
}
.ss2-contact-grid h3{margin:0 0 12px}
.ss2-contact-grid .ss2-phone{
  font-family:'Poppins','Pretendard',sans-serif;
  font-size:25px;
  font-weight:700;
  line-height:1.35;
  color:var(--ink);
  margin-bottom:10px;
  overflow-wrap:anywhere;
}
.ss2-store-location{border-bottom:0}
.ss2-store-addr{
  font-size:20px;
  color:var(--muted);
  margin:0 0 24px !important;
}
.ss2-store-photo{
  background:var(--card);
  border:1px solid var(--border);
  padding:10px;
}
.ss2-closing{
  margin:0 -44px;
  padding:28px 44px;
  background:var(--opening);
  color:var(--openingMuted);
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:16px;
  font-size:15px;
}

@media(max-width:600px){
  .ss2{width:100%}
  .ss2-header{grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;column-gap:12px;padding:20px}
  .ss2-header .ss2-logo img{height:22px}
  .ss2-lotte-logo img{height:20px}
  .ss2-points,.ss2-palette,.ss2-color,.ss2-footer{padding-left:20px;padding-right:20px}
  .ss2-intro-band{padding:28px 20px 104px}
  .ss2-hero-wrap{padding:0 20px;margin-top:-76px}
  .ss2-banner-model{border-left:0;border-top:1px solid var(--border)}
  .ss2-service.ss2-soft,.ss2-closing{margin-left:-20px;margin-right:-20px;padding-left:20px;padding-right:20px}
  .ss2-intro h1{font-size:30px}
  .ss2-intro .ss2-intro-lead{font-size:17px}
  .ss2-section-title,.ss2-service h2{font-size:24px}
  .ss2-point-grid,.ss2-service-grid,.ss2-shipping-steps,.ss2-contact-grid,.ss2-banner{grid-template-columns:minmax(0,1fr)}
  .ss2-point-grid>div:nth-child(even){padding-left:0;border-left:0}
  .ss2-service-grid>div{padding-right:0;border-right:0;border-bottom:1px solid var(--border);padding-bottom:20px}
  .ss2-service-grid>div:last-child{border-bottom:0;padding-bottom:0}
  .ss2-palette-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 12px}
  .ss2-palette-name{font-size:14px}
  .ss2-color-photos{gap:8px}
  .ss2-official>.ss2-section-bar{padding:0 20px}
  .ss2-banner-copy{padding:32px 20px}
  .ss2-banner h2{font-size:26px}
  [data-shipping-promo] > div:last-child{grid-template-columns:1fr!important}
}
`;
