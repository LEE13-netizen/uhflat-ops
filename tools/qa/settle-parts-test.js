// 결정 592 · DB 규칙 0114 — 정산 화면이 예약표 묶음을 나눠 받기(settle/sheet-mode.js fetch · memo · widen, settle/settle-store.js sheetRead)
//   처음에는 금액 쪽만 · 파일을 대조하기 전에 메모 · 그 사이 바뀌었으면 둘 다 다시 · 못 받으면 멈춤(메모 없이 대조하지 않음) · 규칙 전 서버에서는 예전 읽기
//   사용: node tools/qa/settle-parts-test.js <저장소>
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = process.argv[2] || path.join(__dirname, '..', '..');
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log(`[${c ? 'PASS' : 'FAIL'}] ${t}`); };
const W = { console, setTimeout, Date, Math, JSON, Promise, URLSearchParams }; W.window = W; W.globalThis = W; vm.createContext(W);
for (const f of ['settle/sheet-mode.js', 'settle/sheet-sync.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), W);
const SS = W.SettleSheet, clone = x => JSON.parse(JSON.stringify(x));
const whole = (ym, amt) => ({ v: 2, ym, cells: [[ym + '-01', 201, amt, '아고다', 'R1', 0, 0, 'g1']], nights: [[ym + '-01', 201, 'sold', amt, '아고다', 0, ym + '-01', 1, 'R1']], r4: { R1: '0001' }, memo: { g1: { h: 'abcdefgh', b: 'abcdefgh', o: 0, pay: '', rate: '', t: '', x: '' } }, tk: '', rmap: { k: 'R1' } });
// 서버 흉내: rows[ym] = [{ bld, whole, bfp, fp }], reads = 부른 것
const server = rows => { const S = { reads: [], api: {} }; S.api.sheetSalt = async () => 'salt';
  S.api.sheetRead = async (ym, want) => { S.reads.push(ym + ':' + (want || ['all']).join('+')); if (S.hook) S.hook(ym, want); return (rows[ym] || []).map(r => { const p = clone(r.whole), M = ['memo', 'tk', 'rmap']; Object.keys(p).forEach(k => { if (!(want || ['base', 'memo']).includes(M.includes(k) ? 'memo' : 'base')) delete p[k]; }); return { bld: r.bld, payload: p, synced_at: '2026-12-28T00:00:00Z', fp: r.fp, base_fp: r.bfp }; }); }; return S; };
const mk = () => ({ '2026-11': [{ bld: 'main', whole: whole('2026-11', 100), bfp: 'b11', fp: 'f11' }], '2026-12': [{ bld: 'annex', whole: whole('2026-12', 200), bfp: 'b12a', fp: 'f12a' }, { bld: 'main', whole: whole('2026-12', 300), bfp: 'b12', fp: 'f12' }] });
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
(async () => {
  { const D = mk(), S = server(D), y = await SS.fetch(S, ['2026-11', '2026-12']);
    ok(y.ok && y.parts.length === 3 && y.parts.every(p => !p.payload.memo && !p.payload.rmap && p.payload.cells.length) && S.reads.join() === '2026-11:base,2026-12:base', '처음에는 금액 쪽만 받음: ' + S.reads.join());
    ok(SS.amounts(y.parts, '2026-12', 'all').total === 500, '메모 없이도 금액 합계가 나옴');
    let threw = ''; try { W.SettleSync.build(y.parts, 'salt', []); } catch (e) { threw = e.message; } ok(/메모 자료가 아직/.test(threw), '메모를 받기 전에는 대조가 멈춤(거짓 불일치 없음)');
    S.reads.length = 0; const ch = await SS.memo(S, y);
    ok(ch === false && S.reads.join() === '2026-11:memo,2026-12:memo' && y.parts.every(p => same(p.payload, D[p.ym].find(r => r.bld === p.bld).whole)), '파일을 대조하기 전에 메모만 더 받아 원래 묶음과 같아짐: ' + S.reads.join());
    S.reads.length = 0; ok(await SS.memo(S, y) === false && !S.reads.length, '한 번 받은 메모는 다시 받지 않음');
    ok(!!W.SettleSync.build(y.parts, 'salt', []).inputs, '메모를 받은 뒤에는 대조가 됨'); }
  { const D = mk(), S = server(D), y = await SS.fetch(S, ['2026-11', '2026-12']); D['2026-12'][1] = { bld: 'main', whole: whole('2026-12', 999), bfp: 'NEW', fp: 'fNEW' }; S.reads.length = 0;
    const ch = await SS.memo(S, y);
    ok(ch === true && S.reads.join() === '2026-11:memo,2026-12:memo,2026-12:base+memo' && SS.amounts(y.parts, '2026-12', 'main').total === 999 && y.parts.length === 3 && y.fps.includes('2026-12:main:fNEW') && !y.fps.some(f => /f12$/.test(f)), '그 사이 금액이 바뀌었으면 그 달을 둘 다 다시 받고 화면도 다시 그림(다른 때 것을 섞지 않음)'); }
  { const D = mk(), S = server(D), y = await SS.fetch(S, ['2026-12']); D['2026-12'].pop(); const ch = await SS.memo(S, y); ok(ch === true && y.parts.length === 1, '한 동이 없어졌으면 있는 그대로 다시'); }
  { const D = mk(), S = server(D), y = await SS.fetch(S, ['2026-12']); S.hook = (ym, w) => { if (w.includes('memo')) throw new Error('끊김'); }; let e1 = ''; try { await SS.memo(S, y); } catch (e) { e1 = e.message; } ok(e1 === '끊김' && y.parts.every(p => !p.payload.memo), '메모를 못 받으면 던짐(조용히 넘어가지 않음)'); S.hook = null; ok(await SS.memo(S, y) === false && y.parts.every(p => p.payload.memo), '다시 하면 이어서 받음'); }
  { const D = mk(), S = server(D), y = await SS.fetch(S, ['2026-12']); await SS.memo(S, y); S.reads.length = 0; const w = await SS.widen(S, y, { '2026-12': 5 }); ok(w && S.reads.includes('2026-11:base+memo') && y.parts.every(p => p.payload.memo), '달을 더 받을 때는 메모까지 한 번에: ' + S.reads.join()); }
  // 저장 창구: 새 함수 → 없으면 예전 읽기
  { const calls = [], src = fs.readFileSync(path.join(ROOT, 'settle/settle-store.js'), 'utf8'), i = src.indexOf('async sheetRead(ym, want) {'), j = src.indexOf('\n      },', i);
    const run = rpc => vm.runInContext(`(function (sb, korErr) { return ({ ${src.slice(i, j)} } }).sheetRead; })`, W)({ rpc: async (n, a) => { calls.push(n); return rpc(n, a); } }, e => new Error('한국어 ' + e.code));
    const N = run((n, a) => ({ data: [{ bld: 'main', synced_at: 's', fp: 'f', base_fp: 'b', base: a.p_want.includes('base') ? { cells: [1] } : null, memo: a.p_want.includes('memo') ? { memo: { g: 1 }, rmap: {} } : null }] }));
    const a = (await N('2026-12', ['base']))[0], b = (await N('2026-12', ['memo']))[0], c = (await N('2026-12'))[0];
    ok(JSON.stringify(a.payload) === '{"cells":[1]}' && JSON.stringify(b.payload) === '{"memo":{"g":1},"rmap":{}}' && c.payload.cells && c.payload.memo && a.base_fp === 'b' && calls.every(x => x === 'settle_sheet_parts'), '저장 창구: 받은 조각만 payload에'); calls.length = 0;
    const O = run(n => n === 'settle_sheet_parts' ? { error: { code: 'PGRST202' } } : { data: [{ bld: 'main', payload: { cells: [1], memo: {} } }] }); const o = (await O('2026-12', ['base']))[0];
    ok(o.payload.memo && calls.join() === 'settle_sheet_parts,settle_sheet_read', '규칙을 적용하기 전 서버: 예전 읽기로');
    calls.length = 0; let er = ''; try { await run(() => ({ error: { code: '42501' } }))('2026-12'); } catch (e) { er = e.message; } ok(er === '한국어 42501' && calls.length === 1, '권한 없음은 예전 읽기로 돌아가지 않고 그대로 알림'); }
  console.log(bad ? 'SOME FAIL' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
