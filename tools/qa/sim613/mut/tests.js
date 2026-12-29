// 결정 613 ⑦ 시험의 시험: run-all "base" 단계의 node 시험 목록(run-all.sh에서 뽑음 — 이름 · 인자 · 엑셀 도구가 있어야 하는지)
//   R = 저장소 사본, X = xlsx 폴더, F = 가짜 자료 폴더(gen-fx.sh)
const X = ['$X'], q = (n, ...a) => ({ n, f: 'tools/qa/' + n + '.js', a: a.length ? a : ['$R'] });
module.exports = [
  { n: 'ops-day-sim', f: 'tools/sim/ops-day-sim.js', a: ['hybrid', '7', 'smart', 'urgent', 'normal'], chk: o => { const d = JSON.parse(o); return d.lostUpdates.count === 0 && d.errorCount === 0; } },
  { n: 'hotspot-sim', f: 'tools/sim/hotspot-sim.js', a: ['50', '2000', '7'], chk: o => { const c = JSON.parse(o).cases; return c['1 퇴실 완료 동시']['비번변경업무'] === 1 && !c['3 반대 동작 동시(입실 가능 vs 퇴실 취소)']['모순상태'] && c['6 업무 상태 동시 변경(시설)']['이력과맞지않는변경'] === 0 && Object.values(c).every(v => v['모든화면일치'] !== false); } },
  ...['ww-test', 'store-page-test', 'hub-rt-test', 'rt-channel-test', 'desk-race-test', 'avail-test', 'tetris-test', 'store-merge-test', 'svc-stage-test', 'saveerr-test', 'webpush-test', 'push-kind-test', 'push-send-run-test',
    'chat-ai-test', 'kakao-replay-test', 'qty-big-test', 'chat-rooms-same-test', 'chat-sos-same-test', 'chat-answer-test', 'chat-reads-test', 'chat-aimake-test', 'search-test', 'room-stay-test', 'insp-test',
    'clean-sheet-parse-test', 'gsheet-adapter-test', 'gsheet-core-test', 'gsheet-bundle-test', 'gsheet-push-test', 'gsheet-make-test', 'gsheet-ledger-test', 'gsheet-budget-test', 'gsheet-push-year-test', 'gsheet-invoice-test',
    'gsheet-yearroll-test', 'clean-make-test', 'clean-settle-test', 'ct-make-test', 'gsheet-resv-test', 'settle-test', 'settle-trip-days-test', 'sameday-test', 'stayfix-test', 'memo-words-test', 'sheet-memo-test', 'req-latest-test',
    'settle-db-recon-test', 'papa-core-test', 'gsheet-papa-test', 'settle-parts-test', 'settle-notes-test', 'na-store-test'].map(n => q(n)),
  q('tetris-sweep', 'all', '3', '4', '0', '1'), Object.assign(q('tetris-sweep', 'mix', '10000', '1'), { n: 'tetris-sweep-mix' }),
  q('resv-bundle-test', '$R', '$W'), { n: 'gsheet-push-build', f: 'tools/deploy/gsheet-push-build.js', a: ['$R', '--check'] },
  q('gsheet-settle-test', '$R', '$X', '$F/stfx/예약표_시험.xlsx'), q('settle-sync-test', '$R', '$X', '$F/ssfx'),
  ...['settle-same-sheet-test', 'settle-infile-test', 'settle-two-files-test', 'settle-direct-test', 'settle-sales-same-test', 'settle-nov-files-test', 'settle-fee-test', 'settle-soft-test', 'settle-wings-test', 'settle-edge-test',
    'settle-linkpay-test', 'settle-month-cross-test', 'settle-fix597-test', 'settle-fuzz-short', 'settle-verdict-test', 'settle-parity'].map(n => q(n, '$R', '$X')),
];
