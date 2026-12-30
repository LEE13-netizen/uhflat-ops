// 화면 시험이 시계를 정해 두는지(대표 결정 621 — 오후 3시 뒤에만 실패하던 시험이 배포를 막은 뒤). 시험을 돌리지 않고 글자로만 본다
//   시계 정하기 = ui-common.js의 open(기본 12/2 08:00, ui-doneflow · known도 이것을 씀) · page.clock.install · setFixedTime. 새 시험이 셋 다 없으면 실패
//   아래 목록 = 시계를 정하지 않았지만 2026-12-31에 여섯 시각(00:10 · 09:00 · 15:30 · 21:00 · 23:50 · 1월 1일 00:10)으로 돌려 확인한 것. 늘리기 전에 bash tools/qa/clock-times.sh <이름>
const fs = require('fs'), path = require('path'), Q = __dirname;
const SEEN = new Set(`ui-auth-tab ui-boot-cover ui-chatdata ui-chatparse ui-en-insp ui-first-lib ui-pin-simple ui-pledge ui-push ui-pwa ui-settle-bld ui-settle-clean-drive ui-settle-clean-gap ui-settle-clean-local ui-settle-db-files ui-settle-db-gone ui-settle-db-recon ui-settle-db-unread ui-settle-selfcheck ui-settle-sync ui-sos`.split(/\s+/));
const T = fs.readdirSync(Q).filter(n => /^ui-.*\.js$/.test(n)).map(n => [n.slice(0, -3), fs.readFileSync(path.join(Q, n), 'utf8')]).filter(([, s]) => !/^.*qa:skip/.test(s.split('\n')[0]) || /^\/\/ qa:skip.*따로/.test(s.split('\n')[0]));
const pin = s => /clock\.(install|setFixedTime|setSystemTime)|require\(['"][^'"]*(ui-common|ui-doneflow)|QA_DIR \+ '\/known\/run/.test(s), bad = T.filter(([n, s]) => !pin(s) && !SEEN.has(n)).map(x => x[0]), old = [...SEEN].filter(n => !T.some(x => x[0] === n && !pin(x[1])));
if (T.length < 200) { console.log('[FAIL] 화면 시험을 찾지 못함: ' + T.length); process.exit(1); }
bad.forEach(n => console.log(`[FAIL] ${n}: 시계를 정하지 않은 화면 시험 — ui-common.js의 open을 쓰거나 page.clock.install로 시각을 정하세요`));
old.forEach(n => console.log(`[FAIL] ${n}: clock-pin-test.js 목록에 있지만 이제 시계를 정하거나 없는 시험 — 목록에서 빼세요`));
console.log(`   화면 시험 ${T.length}개 중 시계를 정한 것 ${T.length - SEEN.size}개 · 여섯 시각으로 확인한 것 ${SEEN.size}개`); process.exit(bad.length + old.length ? 1 : 0);
