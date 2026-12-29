// 정산 무작위 시험(대표 결정 597) — 결과 · 뜻은 docs/정산-무작위시험-597.md
//   쓰는 법: node settle-fuzz.js <저장소> <xlsx 모듈> <묶음 이름> <시작 씨앗> <몇 번> [--show N] [--sec 초]
//   묶음: clean 틀린 곳 없음 · one 하나씩 · many 2~4개 겹침 · near 뒤 4자리가 같은 예약 · any 직접 확인뿐인 날 · combo · pair 작은 조합 빠짐없이 · 나머지는 settle-fuzz-more.js
//   한 줄 JSON으로 끝난다(조각을 여러 개 동시에 돌려 더한다)
const [, , ROOT, XM, SUITE, FROM, COUNT] = process.argv, opt = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; };
const X = require(XM), F = require('./settle-fuzz-lib.js')(ROOT, X), SHOW = +opt('--show') || 0, SEC = +opt('--sec') || 1e9;
const { rng, gen, ERR, filesOf, sheetOf, bookOf, add } = F, ENAME = Object.keys(ERR), l4 = v => String(v || '').replace(/[^A-Za-z0-9]/g, '').slice(-4);
let w = F.world(); const R = { suite: SUITE, runs: 0, cases: 0, err: {}, viol: {}, samples: [], status: {} }, t0 = Date.now();
const note = (k, seed, txt) => { const v = R.viol[k] = R.viol[k] || { n: 0, seeds: [] }; v.n++; if (v.seeds.length < 12) v.seeds.push(seed); if (R.samples.length < SHOW) R.samples.push(`[${k}] 씨앗 ${seed} — ${txt}`); };
const tally = (e, k) => { const o = R.err[e] = R.err[e] || { 심음: 0 }; o[k] = (o[k] || 0) + 1; };
const chKey = c => w.OPS.Settle.recon.findChannelDef(c) || c;

function calc(c, files, s, picks) { const r = w.SettleDaily.run(files, 0, s, picks), l = w.SettleMonth.load(files, s, picks || null, 0), m = l.errors.length || l.ask ? null : w.SettleMonth.month(c.M, 0); R.runs += 2; return { r, l, m }; }
// 예약표 쪽 정답: 매출로 읽는 칸(숫자이고 색이나 메모가 있음, 하드블럭 색은 메모가 있어야)
const HB = ['FFFF00', 'EAD1DC'], sold = x => typeof x.amt === 'number' && (x.memo || x.color && !HB.includes(x.color));
const nM = (x, M) => { let k = 0; for (let i = 0; i < x.n; i++) if (add(x.d, i).slice(0, 7) === M) k++; return k; };

// 결과 하나를 정답과 맞춘다 → 틀린 점을 note로
function check(c, y, seed, o) {
  o = o || {}; const { r, m } = y, E = c.bk.filter(b => b.err.length), names = E.map(b => b.err.join('+')).join(' · ') || '없음', dayE = E.filter(b => !b.monthOnly), all = c.bk;
  if (r.errors.length || !m) { note('읽기 오류', seed, (r.errors || []).join() + ' ' + (y.l && y.l.errors.join())); return; }
  const P = r.problems.map(p => ({ d: p.date, room: p.room, l: l4(p.resNo), s: p.sheetAmount, p: p.platformAmount, soft: p.soft, t: p.reason, st: p.status })), Q = m.problems.map(p => ({ d: p.checkin, room: p.rooms, l: l4(p.resNo), s: p.sheet, p: p.plat, diff: p.diff, soft: p.soft, t: p.why, st: p.label }));
  // 문제 한 줄이 어느 예약 것인가: 번호 뒤 4자리 또는 같은 방 · 숙박 앞뒤 하루
  const rn = x => (x.bld === 'annex' ? '3' : '') + x.room, mine = (b, q) => { const L = [b.no, b.sheetNo, b.oldNo].filter(Boolean).map(l4), rs = String(q.room || '').split('·'); return q.l && L.includes(q.l) || b.cells.some(x => rs.includes(rn(x)) && q.d >= add(x.d, -1) && q.d <= add(x.d, x.n)); };
  const W = [r.J ? r.J.why : '', m.J ? m.J.why : ''], k = r.status + ' / ' + m.status; R.status[k] = (R.status[k] || 0) + 1;
  const brief = b => `${b.p}(${b.kind}) ${b.no}${b.sheetNo ? '→' + b.sheetNo : ''} ${b.bld} ${b.ci}~${b.co} 정답 ${b.total} [${b.err}] 칸 ${b.cells.map(x => x.bld[0] + x.room + '@' + x.d + 'x' + x.n + '=' + x.amt).join(' ')} 줄 ${b.rows.map(t => t.no + '=' + t.amt + (t.st === 'cxl' ? '취소' : '')).join(' ')}`;
  const txt = () => `${E.map(brief).join(' ;; ')} ||| ${c.M} ${c.plats.join('+')} · 심은 것: ${names} · 일일 ${r.status} ${W[0]} · 월 ${m.status} ${W[1]} · 일일 줄 ${JSON.stringify(P)} · 월 줄 ${JSON.stringify(Q)}`.slice(0, 2600);
  // 가장 나쁜 것: 틀렸는데 정상 완료
  if (dayE.length && r.status === '정상 완료') note('일일: 틀렸는데 정상 완료 — ' + dayE.map(tagB).sort().join(' + '), seed, txt());
  const inMon = b => b.ci.slice(0, 7) === c.M || !b.soft && !b.wrongCh && b.d !== 0;   // 지난달 체크인 예약의 메모 글자만 틀린 것은 체크인한 달에서 본다
  if (E.some(inMon) && m.status === '정상 완료') note('월: 틀렸는데 정상 완료 — ' + E.filter(inMon).map(tagB).sort().join(' + '), seed, txt());
  if (!E.length && !o.known) { if (r.status !== '정상 완료') note((r.problems.length ? '일일 헛경고: ' : '일일: 맞는데 확인 대기: ') + kindTxt(c, P, W[0]), seed, txt()); if (m.status !== '정상 완료') note((m.problems.length ? '월 헛경고: ' : '월: 맞는데 확인 대기: ') + kindTxt(c, Q, W[1]), seed, txt()); }
  // 하나하나: 찾음 / 대조 못 함으로만 막음 / 놓침
  E.forEach(b => { const inD = P.some(q => mine(b, q)), inQ = Q.some(q => mine(b, q)), e = b.err.join('+'); tally(e, '심음');
    tally(e, b.monthOnly ? '일일은 해당 없음' : inD ? '일일 찾음' : r.status === '정상 완료' ? '일일 놓침' : '일일 막기만'); tally(e, inQ ? '월 찾음' : m.status === '정상 완료' ? '월 놓침' : '월 막기만');
    if (!inD && !b.monthOnly && r.status !== '정상 완료' && r.problems.length && !waitFor(b, r, m)) note('일일: 다른 줄에 가려 이 예약은 안 보임 — ' + e, seed, txt());
    if (inMon(b) && !inQ && m.status !== '정상 완료' && m.problems.length && !waitFor(b, r, m)) note('월: 다른 줄에 가려 이 예약은 안 보임 — ' + e, seed, txt()); });
  // 헛경고: 정상 예약에 붙은 줄
  if (E.length) { P.forEach(q => { if (!E.some(b => mine(b, q))) note('일일 헛경고(틀린 예약과 함께): 심은 것 ' + names, seed, JSON.stringify(q) + ' ' + txt()); }); Q.forEach(q => { if (!E.some(b => mine(b, q))) note('월 헛경고(틀린 예약과 함께): 심은 것 ' + names, seed, JSON.stringify(q) + ' ' + txt()); }); }
  // 날마다: 틀린 예약이 있는 날이 「일치」로 보이면 안 됨
  const led = w.SettleLedger.sheetByCheckin(r.book, r.range.from, r.range.to, chKey), dl = w.SettleDirect.list(r.book, { from: r.range.from, to: r.range.to }, chKey), ds = w.SettleDirect.state(dl, []), day = d => w.SettleDayState.of({ d, r, bld: 'all', issues: [], led: led[d], direct: ds });
  dayE.forEach(b => { const D = [...new Set([b.ci].concat(b.cells.map(x => x.d)))].filter(d => d >= r.range.from && d <= r.range.to), S = D.map(d => day(d).k); if (S.length && S.every(k => k === 'ok' || k === 'none')) note('틀린 날이 「일치」 — ' + tagB(b), seed, D.join() + ' ' + S.join() + ' ' + txt()); });
  if (!E.length && !o.known) { all.filter(b => !b.gone && b.rows.length).forEach(b => { if (b.ci < r.range.from || b.ci > r.range.to) return; const s = day(b.ci); if (s.k !== 'ok' && !(s.k === 'left' && s.dxo)) note('맞는 날이 「일치」가 아님: ' + s.why.join().replace(/\d+/g, 'n').slice(0, 60), seed, b.ci + ' ' + s.text + ' ' + s.why.join() + ' ' + txt()); }); }
  // 직접 확인 목록 = 정답 목록(플랫폼을 잘못 적은 예약은 뺌)
  if (!E.some(b => b.wrongCh)) { const D0 = all.filter(b => b.kind === 'direct' && b.ci >= r.range.from && b.ci <= r.range.to).map(b => b.ch + b.ci + b.total).sort().join(), D1 = dl.map(b => b.ch + b.d + b.amt).sort().join(); if (D0 !== D1) note('직접 확인 목록이 다름', seed, D0 + ' ≠ ' + D1); if (dl.length && w.SettleDirect.open(ds) !== dl.length) note('직접 확인 전인데 끝난 것으로 셈', seed, ''); }
  money(c, y, seed, E, txt, P, Q, mine);
}
const tagB = b => `${b.err.join('+')}[${b.ch}${b.wrongCh ? '→' + b.wrongCh : ''}${b.ci.slice(0, 7) !== add(b.co, -1).slice(0, 7) ? ' · 달 걸침' : ''}]`;   // 어느 플랫폼에서 난 것인지
const waitFor = (b, r, m) => b.err.includes('확정과 취소가 함께') && /상태|취소/.test(r.J.why + m.J.why) || (r.miss || []).concat(m.miss || []).some(x => b.cells.some(q => q.d === x.d)) || (r.uns || []).some(x => b.cells.some(q => q.d === x.d)) || (m.lacks || []).some(x => l4(x.resNo) === l4(b.no) || l4(x.resNo) === l4(b.sheetNo)) || b.rows.some(t => t.amt === null || t.no === null || t.badCi !== undefined || t.stTxt !== undefined || typeof t.amt === 'string');
const kindTxt = (c, P, why) => (P.length ? P.map(q => String(q.t).replace(/[\d,.…]+/g, 'n').slice(0, 70)).sort()[0] : why.replace(/\([^)]*\)/g, '').replace(/[\d,.]+/g, 'n').slice(0, 90));

function money(c, { r, m }, seed, E, txt, P, Q, mine) {
  const cells = [].concat(...c.bk.map(b => b.cells.map(x => Object.assign({ b }, x)))), near = (a, b, t) => Math.abs(a - b) <= (t || 0.01), misc = b => c.misc[b].reduce((s, x) => s + x[1], 0);
  const inR = d => d >= r.range.from && d <= r.range.to, B0 = Object.values(r.byDate).flatMap(o => Object.entries(o)), sum = (L, f) => L.reduce((s, x) => s + f(x), 0);
  // ① 일일 「예약표」 합 = 칸 합 + 기타 결제
  { const a = sum(B0, x => x[1].sheet), t = sum(cells.filter(x => sold(x) && inR(x.d)), x => x.amt) + sum(c.misc.main.concat(c.misc.annex).filter(x => inR(x[0])), x => x[1]); if (!near(a, t)) note('금액: 일일 예약표 합', seed, `화면 ${a} · 정답 ${t} · ${txt()}`); }
  ['main', 'annex'].forEach(b => { const a = sum(Object.values(w.SettleLedger.sheetByCheckin(r.book, r.range.from, r.range.to, chKey, b)).flatMap(o => Object.values(o)), x => x.sheet), t = sum(cells.filter(x => x.bld === b && sold(x) && inR(x.d)), x => x.amt) + sum(c.misc[b].filter(x => inR(x[0])), x => x[1]); if (!near(a, t)) note('금액: 일일 동별 예약표 합', seed, `${b} 화면 ${a} · 정답 ${t}`); });
  // ② 월 합계(그 달 밤) = 칸 금액 × 그 달 밤 ÷ 박수
  { const S = w.SettleSheet.amounts(m.book, c.M, 'all'), hid = c.hid || {}, t = sum(cells.filter(x => sold(x) && !(hid[x.bld] || []).includes(x.room)), x => x.amt * nM(x, c.M) / x.n) + misc('main') + misc('annex'); if (!near(S.total, t, 0.02)) note('금액: 월 예약표 합', seed, `화면 ${S.total} · 정답 ${t}`); if (!near(S.misc.total, misc('main') + misc('annex'))) note('금액: 월 기타 결제', seed, `${S.misc.total} · ${misc('main') + misc('annex')}`); }
  // ③ 플랫폼 파일 합(플랫폼마다). 익스는 요율을 예약표로 정하므로 맞는 예약만 있을 때만 본다
  const okRow = t => t.no !== null && typeof t.amt === 'number' && t.badCi === undefined && t.st !== 'cxl' && t.stTxt === undefined;
  if (!E.some(b => b.err.includes('확정과 취소가 함께') || b.rows.some(t => t.st !== 'cxl' && !okRow(t)))) [...new Set(c.plats.map(F.asOf))].forEach(ch => { const L = c.bk.filter(b => b.ch === ch && b.rows.length && !b.gone && inR(b.ci)); if (ch === '익스피디아' && E.some(b => b.ch === ch)) return;
    const t = sum(L, b => (b.rows.some(okRow) ? b.total : 0)), a = sum(B0.filter(x => x[0] === ch), x => x[1].platform), tol = E.length && /부킹|웹베즈/.test(ch) ? L.length : 0.01; if (!near(a, t, tol)) note('금액: 일일 플랫폼 파일 합', seed, `${ch} 화면 ${a} · 정답 ${t} · ${txt()}`);
    if (!E.length) { const C = m.channels.find(x => x.channel === ch), cM = sum(L.concat(c.bk.filter(b => b.ch === ch && b.rows.length && !b.gone && !inR(b.ci))), b => b.cells.reduce((s, x) => s + (x.d.slice(0, 7) === c.M ? x.amt : 0), 0)); if (C && (!near(C.sheet_total, cM) || !near(C.platform_total, cM, L.length * 2))) note('금액: 월 플랫폼 줄', seed, `${ch} 예약표 ${C.sheet_total} · 파일 ${C.platform_total} · 정답 ${cM} · ${txt()}`); } });
  // ④ 차이 금액 = 심은 금액(한 예약에 하나만 심었고 줄이 하나일 때)
  E.forEach(b => { if (b.err.length !== 1 || b.d === null || b.d === undefined || b.monthOnly || b.ch === '익스피디아' && b.err[0] !== '수수료를 안 뺌') return; const f = P.filter(q => mine(b, q)); if (!f.length || E.some(x => x !== b && f.some(q => mine(x, q)))) return;
    const v = sum(f, q => (q.s || 0) - (q.p || 0)), tol = /부킹|웹베즈/.test(b.ch) ? 1.01 : b.ch === '익스피디아' ? Math.abs(b.raw) * 0.07 + 30 : 0.01, e0 = b.err[0], want = e0 === '금액을 글자로 적음' || e0 === '확정과 취소가 함께' || e0 === '파일 상태를 모름' ? null : e0 === '메모 없음(색만)' || e0 === '색도 메모도 없음' ? -b.total : b.d, tagN = ` · 예약표 ${b.cells.length}칸 · 파일 ${b.rows.length}줄`; if (want !== null && !near(v, want, tol)) note('금액: 일일 차이가 심은 금액과 다름 — ' + e0 + tagN, seed, `화면 ${v} · 정답 ${want} · ${txt()}`);
    // 월은 그 달 몫만 보이므로 달을 걸치지 않은 예약만
    const g = Q.filter(q => mine(b, q)); if (g.length && b.cells.concat([{ d: b.ci, n: b.n }]).every(x => nM(x, c.M) === x.n)) { const u = sum(g, q => (q.st === '일일 대조에서 다름' ? 0 : q.diff)); if (want !== null && !g.some(q => q.st === '일일 대조에서 다름') && !near(u, want, tol)) note('금액: 월 차이가 심은 금액과 다름 — ' + e0 + tagN, seed, `화면 ${u} · 정답 ${want} · ${txt()}`); } });
}

const mode = { file: ['xlsx', 'csv'] }, base = (c, md, s2) => { const s = sheetOf(bookOf(c), c.months); return calc(c, filesOf(c, md || 'fast'), s2 || s); };
const plan = {
  clean: seed => { const c = gen(seed, {}); check(c, base(c), seed); },
  one: seed => { const e = ENAME[seed % ENAME.length], c = gen(seed, { errs: [e] }); if (!c.bk.some(b => b.err.length)) { R.skip = (R.skip || 0) + 1; return; } check(c, base(c), seed); },
  many: seed => { const r = rng(seed ^ 0x9e3779b9), c = gen(seed, { n: r.int(4, 12), errs: Array.from({ length: r.int(2, 4) }, () => r.pick(ENAME)) }); check(c, base(c), seed); },
  near: seed => { const r = rng(seed ^ 0x77777777), c = gen(seed, { n: r.int(4, 10), near: true, plats: r.pick([null, ['아고다'], ['야놀자', '아고다']]) || undefined, errs: r.p(0.3) ? [] : Array.from({ length: r.int(1, 2) }, () => r.pick(ENAME)) }); check(c, base(c), seed); },
  any: seed => { const c = gen(seed, { directAny: true, direct: 2, nonplat: 0 }); check(c, base(c), seed); }
};
// 작은 조합 빠짐없이: 플랫폼 × 숙박 꼴 × 틀림(없음 포함) / 두 가지 틀림의 모든 짝
const KIND = ['one', 'multi', 'cross', 'rates', 'rooms', 'rooms2', 'move', 'parts', 'partsNoMemo', 'partsNoNo', 'rebook', 'refund', 'prev', 'jitter'], EN0 = [null].concat(ENAME);
plan.combo = seed => { const k = seed % (F.PLAT.length * KIND.length * EN0.length), p = F.PLAT[k % F.PLAT.length], k2 = Math.floor(k / F.PLAT.length), kd = KIND[k2 % KIND.length], e = EN0[Math.floor(k2 / KIND.length)], c = gen(seed, { n: 1, plats: [p], kinds: [kd], errs: e ? [e] : [], direct: 0, nonplat: 0 }); if (e && !c.bk.some(b => b.err.length)) { R.skip = (R.skip || 0) + 1; return; } check(c, base(c), seed); };
plan.pair = seed => { const k = seed % (ENAME.length * ENAME.length), a = ENAME[k % ENAME.length], b = ENAME[Math.floor(k / ENAME.length)], r = rng(seed), c = gen(seed, { n: 3, plats: [r.pick(F.PLAT)], errs: [a, b], direct: 0, nonplat: 0 }); check(c, base(c), seed); };
const briefB = b => `${b.p || b.ch}(${b.kind}) ${b.no}${b.sheetNo ? '→' + b.sheetNo : ''} ${b.bld} ${b.ci}~${b.co} 정답 ${b.total} [${b.err}] 칸 ${b.cells.map(x => x.bld[0] + x.room + '@' + x.d + 'x' + x.n + '=' + x.amt).join(' ')} 줄 ${b.rows.map(t => t.no + '=' + t.amt + (t.st === 'cxl' ? '취소' : '')).join(' ')}`;
Object.assign(plan, require('./settle-fuzz-more.js')(F, { note, tally, base, chKey, l4, R, sold, tagB, w: () => w, world: () => { w = F.world(); }, calc, pick: (c, f, s, p) => calc(c, f, s, p), txt: c => c.bk.filter(b => b.err.length || c.bk.length < 9).map(briefB).join(' ;; ').slice(0, 1800) }));
(async () => { for (let i = 0, seed = +FROM; i < +COUNT && Date.now() - t0 < SEC * 1000; i++, seed++) { F.clearReg(); R.cases++; try { await plan[SUITE](seed); } catch (e) { note('시험이 멈춤: ' + String(e && e.message || e).slice(0, 80), seed, String(e && e.stack || '').split('\n').slice(0, 4).join(' ')); } }
R.sec = Math.round((Date.now() - t0) / 100) / 10;
if (SHOW) { R.samples.forEach(x => console.error(x)); delete R.samples; } console.log(JSON.stringify(R)); })();
