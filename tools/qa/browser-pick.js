// qa:skip 시험 브라우저 고르기(2026-12-17 전체 자동 점검 — Safari 엔진 점검). 시험 파일은 고치지 않고 이 파일을 먼저 싣는다:
//   QA_BROWSER=webkit NODE_OPTIONS="--require $PWD/tools/qa/browser-pick.js" node tools/qa/ui-invoice.js
//   → 시험이 부르는 playwright.chromium 이 webkit(Safari 엔진)으로 바뀐다. QA_BROWSER가 없거나 chromium이면 아무것도 안 함
if ((process.env.QA_BROWSER || '').toLowerCase() === 'webkit') {
  const pw = require('playwright');
  try { Object.defineProperty(pw, 'chromium', { value: pw.webkit, configurable: true, enumerable: true, writable: true }); }
  catch (e) { pw.chromium = pw.webkit; }
  if (pw.chromium !== pw.webkit) { console.error('browser-pick: webkit으로 바꾸지 못함'); process.exit(3); }
}
