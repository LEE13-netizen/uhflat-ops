// 정답을 손으로 적은 표 시험: 예약표 메모의 메신저 아이디(대표 결정 638 「위챗 477」 · 「카톡 jiny」) — 메모에서 고른 값 · 스크립트 규칙 = 서버 규칙 · 청소표([청소표 만들기])와 같은 값 · 옛 판과 섞여도 안 멈춤. DB와의 비교는 sql/msgid-shape-table.js
const fs = require('fs'), ROOT = process.argv[2] || require('path').resolve(__dirname, '../../..');
globalThis.window = globalThis; require(ROOT + '/js/seocho-ct.js'); require(ROOT + '/js/rooms.js'); const CORE = require(ROOT + '/supabase/functions/_shared/resv-sync-core.js'), CT = OPS.SeochoCT, { SHAPE, KINDS, MEMO } = require('../msgid-cases.js');
let n = 0, fail = 0; const eq = (m, g, x) => { n++; if (JSON.stringify(g) !== JSON.stringify(x)) { fail++; console.log('[FAIL] ' + m + ': ' + JSON.stringify(g) + ' ≠ ' + JSON.stringify(x)); } };
const stub = { getProperty: () => null, setProperty() {} }, src = fs.readFileSync(ROOT + '/tools/gsheet-push/Code.gs', 'utf8');
const GS = new Function('PropertiesService', 'CacheService', 'LockService', 'Utilities', 'ScriptApp', 'console', 'UrlFetchApp', src + '\nreturn { msgOk_, makeContact_, CT_, MSG_KINDS_ };')({ getScriptProperties: () => stub }, {}, {}, {}, {}, { log() {} }, {});
SHAPE.forEach(([v, w]) => { eq('모양(스크립트) ' + JSON.stringify(v), GS.msgOk_(v, '위챗'), !!w); eq('모양(서버) ' + JSON.stringify(v), CORE.msgOk({ id: v, kind: '위챗' }), !!w); });
KINDS.forEach(([k, w]) => { eq('종류 ' + k, [GS.msgOk_('jiny', k), CORE.msgOk({ id: 'jiny', kind: k })], [!!w, !!w]); });
eq('글자가 아닌 값', [GS.msgOk_(477, '위챗'), CORE.msgOk({ id: 477, kind: '위챗' }), CORE.msgOk(null), CORE.msgOk({ id: '477', kind: '위챗', memo: 'x' })], [false, false, false, false]);
// 지금까지 받던 것은 하나도 빠지지 않아야 한다(이미 저장된 줄의 표 검사가 다시 돌 때 멈추지 않게)
{ const old = v => /^[A-Za-z][A-Za-z0-9_.-]{2,29}$/.test(v) && !/[0-9]{8}/.test(v), A = 'abzABZ019_.-'; let s = 7, bad = 0, seen = 0; const r = k => (s = (s * 48271) % 2147483647) % k;
  for (let i = 0; i < 20000; i++) { let v = ''; for (let j = 2 + r(31); j > 0; j--) v += A[r(A.length)]; if (old(v)) { seen++; if (!CORE.msgOk({ id: v, kind: '라인' })) bad++; } } eq('옛 규칙으로 받던 값은 모두 받음(무작위 ' + (seen > 1000) + ')', [bad, seen > 1000], [0, true]); ['none', 'sent', 'check', 'room'].forEach(v => eq('옛 줄에 있을 수 있는 낱말도 표 검사는 통과: ' + v, CORE.msgOk({ id: v, kind: '라인' }), true)); }
MEMO.forEach(([nm, cm, v, k, no]) => { const a = CT.msgOf(cm, no), b = GS.CT_.msgOf(cm, no), x = v ? { id: v, kind: k } : null; eq('메모: ' + nm, a, x); eq('스크립트 사본: ' + nm, b, x);
  if (v && !/010-/.test(cm)) { const m = GS.makeContact_(cm); if (!/^(예전부터|첫 줄이)/.test(nm)) eq('청소표와 같은 값: ' + nm, [String(m[0]).startsWith(v), m[1]], [true, k]); } });
eq('청소표: 대표 예시는 글자 그대로', [GS.makeContact_(MEMO[0][1]), GS.makeContact_('위챗477' + '\n아고다 - 직원갑'), GS.makeContact_('위챗2 477\n아고다 - 직원갑')], [['477', '위챗'], ['477', '위챗'], ['477', '위챗']]);
eq('청소표: 메신저 줄의 전화 첫 자리를 먹지 않음', GS.makeContact_('왓츠앱 010-9999-0000\n아고다 - 직원갑')[0], '010-9999-0000'); eq('청소표: 메신저 줄의 카드 꼴은 안 받음', GS.makeContact_('카톡 4111 1111 1111 1111\n아고다 - 직원갑'), ['', '']);
// 전화 · 이름 · 청소표 대조가 쓰는 contactOf는 그대로
eq('contactOf는 안 바뀜', [CT.contactOf('위챗 477').idList.length, CT.contactOf('위챗 477').kind, CT.contactOf('LINE ID: fakeline01').cell], [0, 'none', 'fakeline01']);
// 옛 판과 섞일 때: 옛 서버 규칙이면 그 칸만 null, 새 서버는 안 받는 꼴을 null로 — 결과 전체는 받는다
{ const W = id => ({ main: { rooms: { '701': { cells: { '2026-12-12': { s: '2026-12-12', e: '2026-12-13', ch: '아고다', g: { name: '가짜', resNo: 'AG10001', phones: [], msg: { id, kind: '위챗' } } } } } } } }), g = id => CORE.clean(W(id)).main.rooms['701'].cells['2026-12-12'].g;
  eq('서버 검사', [g('477').msg, g('안내 완료').msg, g('안내 완료').name], [{ id: '477', kind: '위챗' }, null, '가짜']); }
console.log(fail ? '실패 ' + fail + ' / ' + n : '통과 ' + n); process.exit(fail ? 1 : 0);
