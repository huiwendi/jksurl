// ============================================================
// config.js - 프론트엔드 설정 (GitHub Pages 에 함께 배포됨)
// ※ API_URL / API_KEY 는 브라우저에 노출되는 공개 값입니다.
//    실제 비밀(수신자 목록, 메일 발송 권한)은 Google Apps Script 쪽에만 있습니다.
// ============================================================

var CONFIG = {
  // Google Apps Script 웹앱 배포 URL
  API_URL: 'https://script.google.com/macros/s/AKfycbyJ65PS1DQCc0C5wL892I3juYPtInlMi1mltmgmMHbOhAChkqUvIc7Y-mx7wvhr9Voq/exec',
  // 관리자 액션 인증용 공유 키 (api.gs 의 API_KEY 와 일치해야 함)
  API_KEY: 'jksurl-customer-2025',
  // 재고 목록 전용: 자체 서버(서울) 직결. 실패하면 자동으로 GAS 로 폴백.
  //   비워 두면 예전처럼 GAS 만 쓴다.
  INV_URL: 'https://jks.jks2000.top/jksapi/inventory',
  // 주문 목록/상세 미러(읽기 전용). 실패하면 자동으로 GAS 로 폴백.
  ORD_URL: 'https://jks.jks2000.top/jksapi'
};
