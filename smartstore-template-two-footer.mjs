export function templateTwoFooter(photo){
 return `<div data-store-footer class="ss2-footer">
<div class="ss2-footer-intro">
 <span class="ss2-footer-kicker">STORE SERVICE &amp; GUIDE</span>
 <h2 class="ss2-section-title">구매 혜택부터 배송·교환까지</h2>
</div>
<section class="ss2-service">
 <div class="ss2-service-head">
  <h2>동탄롯데 지오다노에서<br>구매하면 좋은 이유.</h2>
  <span class="ss2-service-index">01 / 03</span>
 </div>
 <div class="ss2-service-grid">
  <div><span>01</span><h3>넉넉하게 준비한 물량</h3><p>원하는 상품을 고르는 즐거움,<br>넉넉한 물량으로 준비합니다.</p></div>
  <div><span>02</span><h3>5만명 이상이 관심등록한 스토어</h3><p>5만명 이상 스토어 관심등록고객이 있는 신뢰있는 스토어</p></div>
  <div><span>03</span><h3>실시간 문의 관리</h3><p>답답한 기다림은 잊으세요.<br>궁금한 점은 편하게 물어보세요.</p></div>
 </div>
 <div class="ss2-service-note">※ 물량·지역에 따라 배송이 지연되는 경우가 발생할 수 있습니다.<br>※ 문의는 매장 상담시간 내 순차적으로 답변드립니다.</div>
</section>
<section class="ss2-service ss2-soft">
 <div class="ss2-service-head">
  <h2>롯데백화점<br>정품 상품 출고 안내</h2>
  <span class="ss2-service-index">AUTHENTIC</span>
 </div>
 <p class="ss2-service-lead">고객님께서 주문하신 롯데백화점 정품 상품이 꼼꼼한 검수를 거쳐 안전하고 신속하게 출고됩니다.</p>
 <div class="ss2-shipping-steps">
  <div class="ss2-step-box"><small>STEP 01</small><strong>정품 상품</strong></div>
  <div class="ss2-step-box"><small>STEP 02</small><strong>꼼꼼한 검수</strong></div>
  <div class="ss2-step-box"><small>STEP 03</small><strong>안전한 출고</strong></div>
 </div>
</section>
<section class="ss2-service" data-returns-guide>
 <div class="ss2-service-head">
  <h2>교환 &amp; 반품 안내</h2>
  <span class="ss2-service-index">EXCHANGE &amp; RETURN</span>
 </div>
 <div class="ss2-return-row"><span>01</span><div><h3>빠른 상품 교환 팁</h3><p>기존 상품 반품 후 재주문하시면 가장 빠르게 받아보실 수 있습니다.</p><p class="ss2-important">교환/반품 비용 : 왕복 6,000원 동일<br>일반 교환 시 5~8일 소요</p></div></div>
 <div class="ss2-return-row"><span>02</span><div><h3>비용 처리 방법</h3><p>환불금 차감 방식을 추천합니다.</p><small>계좌 입금 시 확인 지연 가능성</small></div></div>
 <div class="ss2-contact-grid">
  <div><span class="ss2-contact-kicker">CUSTOMER CARE</span><h3>상담 안내</h3><p class="ss2-phone">031-8036-3539</p><p>평일　10:30 ~ 20:00<br>주말　10:30 ~ 20:30</p><small>매장 업무 및 응대로 답변이 늦어질 수 있습니다.</small></div>
  <div><span class="ss2-contact-kicker">DELIVERY INFO</span><h3>배송 안내</h3><p class="ss2-phone">평균 2~5일 소요</p><p>백화점 매장 직접 출고 상품으로 재고 품절 시 수급에 시간이 걸릴 수 있습니다.</p></div>
 </div>
</section>
<section class="ss2-service ss2-store-location">
 <div class="ss2-service-head">
  <h2>지오다노<br>롯데백화점 동탄점</h2>
  <span class="ss2-service-index">OFFICIAL STORE</span>
 </div>
 <p class="ss2-store-addr">경기도 화성시 동탄역로 160, 지하 1층 지오다노</p>
 <div class="ss2-store-photo">${photo('store.jpg','매장 안내')}</div>
</section>
<div class="ss2-closing"><span>GIORDANO</span><span>롯데백화점 동탄점 공식 매장</span></div>
</div>`;
}
