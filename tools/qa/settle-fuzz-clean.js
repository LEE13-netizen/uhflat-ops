// 청소 정산 무작위 시험(대표 결정 597) — 지어낸 청소표만. 결과는 docs/정산-무작위시험-597.md
//   쓰는 법: node settle-fuzz-clean.js <저장소> <xlsx 모듈> <count | path | phone | label> <시작 씨앗> <몇 번> [--show N] [--sec 초]
//   count = 정답지(결정만 보고 센 값)와 건수 · 금액 · 확인 필요를 견줌 / path = 뜻이 애매한 메모까지 섞어 「파일 올리기」와 「구글 자동」(진짜 Code.gs + Settle.gs + 서버 검사)이 같은지
//   정답 규칙: 객실청소 = 센다 / 재실 · 전체재실 = 요청 시간이 있고(525) 완료 칸이 빈칸이 아니면 센다, 시간이 없으면 「추가」 표시가 있을 때만 / 완료 칸이 누락(515) · 청소취소 · 청소 X · 입실금지 · 객실차감 · 미퇴실(518)이면 뺀다 / 준비완료(455)는 0원 / 본관 배달은 D 재실 단가
const [, , ROOT, XM, SUITE, FROM, COUNT] = process.argv, opt = k => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; }, SHOW = +opt('--show') || 0, SEC = +opt('--sec') || 1e9;
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require(XM);
// 가짜 구글 · 서버 세계는 clean-settle-test.js 것을 그대로 쓴다(앞부분의 함수만)
const src = fs.readFileSync(path.join(__dirname, 'clean-settle-test.js'), 'utf8'), cut = src.indexOf('const DAY = i =>'); if (cut < 0) throw Error('clean-settle-test.js 모양이 바뀜');
const A = src.indexOf('// 화면 쪽'), head = "const fs = require('fs'), path = require('path'), vm = require('vm'); const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');\n";
const T = new Function('require', 'ROOT', 'XLSX', head + src.slice(A, cut) + '\nreturn { C, E, SRV, serial, tab, toXlsx, world };')(require, path.resolve(ROOT), XLSX), { C, E } = T;
const rng = seed => { let a = seed >>> 0; const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)); r.pick = a => a[Math.floor(r() * a.length)]; r.p = x => r() < x; return r; };
const R = { suite: '청소-' + SUITE, cases: 0, runs: 0, rooms: 0, viol: {}, samples: [], status: {}, err: {} }, t0 = Date.now(), J = JSON.stringify;
const note = (k, seed, t) => { const v = R.viol[k] = R.viol[k] || { n: 0, seeds: [] }; v.n++; if (v.seeds.length < 12) v.seeds.push(seed); if (R.samples.length < SHOW) R.samples.push(`[${k}] 씨앗 ${seed} — ${t}`); };
const TYPES = { main: [['A(4인실)', 'A'], ['B-1(4인실)', 'B-1'], ['B(2인실)', 'B'], ['C(2인실)', 'C'], ['D(2인실)', 'D']], annex: [['FS 4인', 'Family Suite'], ['FT 4인', 'Family Twin'], ['ST 2인', 'Standard Twin'], ['SD 2인', 'Studio Double'], ['Family Suite', 'Family Suite'], ['Standard Twin', 'Standard Twin']] };
const TIME = ['14:00', '11~13', '14시 이후', '15~ 화장실 꼼꼼히', '10-1630', '11:00~18:00', 0.5, '14:00 이불 추가', '14시 010-1234-5678', '13:00\n쓰레기 수거'], NOTIME = ['', '', '화장실 꼼꼼히', '휴지 부탁', '회신 대기'], VAGUE = ['010-1234-5678 14시', '청소 X', '수건만 교체', '14:00 침실 청소 X', '작은방 청소 안함', '노쇼', '문고리 수건만', '청소 필요 없음', 14, 46341, '1105호 14:00', '전화 후 방문'];
const OMIT = ['누락', '청소취소', '청소 X', '입실금지', '객실차감', '미퇴실', '누락 (확인)', ' 청소취소 '], OTHER = ['확인', '후배정', '프론트완', '연박', '정상', '김직원'];
function make(seed, vague) {
  const r = rng(seed), day = '2026-12-0' + r.int(1, 5), sheets = {}, truth = {}, list = [];
  const P = { main: {}, annex: {} }; for (const b of ['main', 'annex']) { E.BLDG[b].types.forEach(t => { P[b][t] = { 청소: r.int(10, 60) * 1000 + r.pick([0, 0, 500, 50]), 재실: r.int(5, 40) * 1000 + r.pick([0, 0, 500]) }; }); P[b].관리비 = 0; } P.annex.배달 = r.int(3, 20) * 1000;
  for (const b of ['main', 'annex']) {
    const old = r.p(0.4), dv = r.p(0.4), H = b === 'main' ? (old ? ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '피난도', '연락처', '연락수단'] : ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '연락처', '연락수단']) : (old ? ['', '', '청소기준', 'UH기준', '호수', '비번', '객실구분', '청소', '비고', '', '담당자', '추가', '의자', '연락처'] : ['', '', 'UH기준', '호수', '비번', '객실구분', '청소', '', '', '', '', '연락처', '연락수단']);
    if (dv) H.splice(H.indexOf('연락처'), 0, '배달'); const k = H.indexOf('청소'), G = [[], ['', '', { d: day }]]; while (G.length < 11) G.push([]); G.push(H);
    const cnt = {}, ask = []; E.BLDG[b].types.forEach(t => { cnt[t] = { 청소: 0, 전체: 0, 재실: 0 }; }); let deliv = 0, omits = 0; const n = r.int(1, 45);
    for (let i = 0; i < n; i++) {
      const row = H.map(() => ''), room = 201 + i, [lab, ty] = r.pick(TYPES[b]), kind = r.pick(['객실청소', '객실청소', '재실청소', '재실청소', '전체재실', '전체 재실', '준비완료', '정비X', '']), K = { 객실청소: '청소', 재실청소: '재실', 전체재실: '전체', '전체 재실': '전체' }[kind];
      const isT = r.p(0.6), memo = vague && r.p(0.4) ? r.pick(VAGUE) : isT ? r.pick(TIME) : r.pick(NOTIME), q = r(), done = q < 0.6 ? r.pick(['완료', '완료 ', '완료(확인)']) : q < 0.75 ? '' : q < 0.9 ? r.pick(OMIT) : r.pick(OTHER), addM = r.p(0.12) ? r.pick(['추가', '추가건']) : '';
      row[H.indexOf('호수')] = r.p(0.5) ? room : String(room); row[H.indexOf('객실구분')] = lab; row[k] = kind; row[k + 1] = memo; row[k + 2] = done; if (b === 'main' || !old) row[k + 4] = addM; else row[k + 4] = addM;
      if (H.indexOf('비번') >= 0) row[H.indexOf('비번')] = '9911*'; row[H.indexOf('연락처')] = '010-5555-0000'; if (dv && r.p(0.15)) { const v = r.int(1, 2); row[H.indexOf('배달')] = v; deliv += v; }
      G.push(row); if (r.p(0.05)) G.push(H.map(() => ''));
      const om = OMIT.map(x => x.replace(/\s/g, '')).includes(done.replace(/\s/g, '')); let c = 0; if (K === '청소') c = om ? 0 : 1; else if (K) { if (om) c = 0; else if (isT) c = done === '' ? 0 : 1; else c = addM ? 1 : 0; }
      if (c) cnt[ty][K]++; if (K && om && (K === '청소' || isT || addM)) ask.push(room); if (K && K !== '청소' && isT && done === '') ask.push(room); list.push([b, room, ty, kind, memo, done, addM, c]); R.rooms++;
    }
    if (b === 'main') cnt.D.재실 += deliv; sheets[b === 'main' ? '청소표(본관)' : '청소표(신관)'] = G; truth[b] = { cnt, ask, amt: E.BLDG[b].types.reduce((s, t) => s + (cnt[t].청소 + cnt[t].전체) * P[b][t].청소 + cnt[t].재실 * P[b][t].재실, 0) + (b === 'annex' ? deliv * P.annex.배달 : 0) };
  }
  return { day, sheets, truth, list, prices: [{ from: '2026-01-01', prices: P }], name: day.slice(5, 7) + day.slice(8) + ' 청소표' };
}
const book = () => { const B = C.emptyBook(); B.delivOn = { main: true, annex: true }; return B; };
const upload = m => { const B = book(); C.readFile(B, T.toXlsx(m.sheets), m.name); B.priceHist = m.prices; R.runs++; return B; };
function count(seed) {
  const m = make(seed, false), B = upload(m); for (const b of ['main', 'annex']) { const t = m.truth[b], c = C.dayCounts(B, m.day, b), show = () => J(m.list.filter(x => x[0] === b)).slice(0, 2500); if (!c) { note('하루를 못 읽음', seed, b); continue; }
    if (J(c) !== J(t.cnt) && E.BLDG[b].types.some(ty => ['청소', '전체', '재실'].some(k => c[ty][k] !== t.cnt[ty][k]))) { const L = B.days[m.day][b].list, bad = m.list.filter(x => x[0] === b && x[3] && (L.find(q => +q.room === x[1]) || {}).status !== undefined && ((L.find(q => +q.room === x[1]).status === 'count') !== !!x[7])).map(x => J(x) + ' → ' + J((q => [q.status, q.reason])(L.find(q => +q.room === x[1])))); note('건수가 다름: ' + ((bad[0] || '').replace(/^\["\w+",\d+,"[^"]+",/, '[').slice(0, 120) || J(E.BLDG[b].types.map(ty => ['청소', '전체', '재실'].map(k => c[ty][k] - t.cnt[ty][k])))) || J(E.BLDG[b].types.map(ty => ['청소', '전체', '재실'].map(k => c[ty][k] - t.cnt[ty][k]))), seed, (c && J(C.delivery(B, m.day, b))) + bad.slice(0, 5).join(' ;; ') + show()); }
    else if (Math.abs(C.dayAmount(B, m.day, b) - t.amt) > 0.001) note('금액이 다름', seed, `${b} 화면 ${C.dayAmount(B, m.day, b)} · 정답 ${t.amt}`);
    const need = new Set(C.needs(B, m.day).filter(x => x.b === b).map(x => +x.room)), blank = C.needs(B, m.day).some(x => x.b === b && x.code === 'blankday'); if (!blank) t.ask.forEach(rm => { if (!need.has(rm)) note('뺐는데 「확인 필요」에 없음', seed, J(m.list.find(x => x[0] === b && x[1] === rm))); }); }
}
// 전화번호 바로 뒤에 시간을 적은 메모(따로 봄): 시간이 있으니 세야 하는데 번호를 가리면서 시간 앞 숫자까지 지워지는지
function phone(seed) { const m = make(seed, false); let k = 0; m.list.forEach(x => { if (/재실/.test(x[3]) && /완료/.test(x[5]) && k < 1) { const G = m.sheets[x[0] === 'main' ? '청소표(본관)' : '청소표(신관)'], H = G[11], c = H.indexOf('청소'), row = G.slice(12).find(q => +q[H.indexOf('호수')] === x[1]); row[c + 1] = rng(seed).pick(['010-1234-5678 14시', '010-1234-5678 14:00', '01012345678 11~13', '010-1234-5678 / 14시', '+82 10 1234 5678 15:00']); x[4] = row[c + 1]; k = x; } }); if (!k) return; const B = upload(m), q = B.days[m.day][k[0]].list.find(z => +z.room === k[1]); R.err[k[4]] = R.err[k[4]] || { 심음: 0, 셈: 0, '확인 필요에 보임': 0 }; R.err[k[4]].심음++; if (q.status === 'count') R.err[k[4]].셈++; else if (C.needs(B, m.day).some(z => +z.room === k[1])) R.err[k[4]]['확인 필요에 보임']++; }
// 객실구분을 약자(SD 2인) 대신 이름 그대로 적은 방: 어느 종류로 세는지
function label(seed) { const r = rng(seed), [lab, ty] = r.pick([['Family Suite', 'Family Suite'], ['Family Twin', 'Family Twin'], ['Standard Twin', 'Standard Twin'], ['Studio Double', 'Studio Double'], ['A', 'A'], ['b-1 (4인실)', 'B-1'], ['D (2인실)', 'D']]), b = E.BLDG.annex.types.includes(ty) ? 'annex' : 'main', m = make(seed, false), G = m.sheets[b === 'main' ? '청소표(본관)' : '청소표(신관)'], H = G[11], row = G[12]; row[H.indexOf('객실구분')] = lab; row[H.indexOf('청소')] = '객실청소'; const q = upload(m).days[m.day][b].list.find(z => +z.room === +row[H.indexOf('호수')]); const e = R.err['객실구분 「' + lab + '」'] = R.err['객실구분 「' + lab + '」'] || { 심음: 0, 맞음: 0 }; e.심음++; if (q && q.type === ty) e.맞음++; else e['→ ' + (q ? q.type : '없음')] = (e['→ ' + (q ? q.type : '없음')] || 0) + 1; }
function pathCmp(seed) {
  const L = [0, 1, 2, 3].map(i => make(seed * 4 + i, true)).filter((m, i, a) => a.findIndex(x => x.day === m.day) === i), iso = (d, h) => new Date(Date.parse(d + 'T00:00:00+09:00') + h * 3600e3).toISOString(), F = L.map((m, i) => ({ id: 'FILE' + (1000 + i), name: m.name, c: iso(m.day, -1), m: iso(m.day, 20), sheets: m.sheets }));
  const W = T.world({ files: F }); W.props.CS_QUEUE = '2026-12'; W.props.CS_QVER = 'c3'; W.ctx.cleanSettleNow(); const S = W.srv.staging || {}; if (Object.keys(S).length !== L.length) { note('구글 자동이 하루를 빠뜨림', seed, J([Object.keys(S), L.map(m => m.day), W.log.slice(0, 4)])); return; }
  const B = book(); B.priceHist = L[0].prices; C.fromSheet(B, { list: { days: Object.keys(S), dup: [], checked_at: '' }, rows: Object.values(S).flat().map(x => ({ date: x.date, bld: x.bld, payload: x.payload || null, src_modified: x.modified, code: x.code || null })) }, '2026-12', Object.keys(S)); R.runs++;
  L.forEach(m => { const U = upload(m); U.priceHist = B.priceHist; const d = C.compareDay(B, U, m.day); if (d.length) note('파일 올리기와 구글 자동의 건수가 다름', seed, m.day + J(d)); for (const b of ['main', 'annex']) { if (C.dayAmount(B, m.day, b) !== C.dayAmount(U, m.day, b)) note('파일 올리기와 구글 자동의 금액이 다름', seed, m.day + b); const per = Q => Q.days[m.day][b].list.filter(x => !x.ready).map(x => [x.room, x.type, x.kind, x.status, x.reason, x.done].join('|')).join('\n'); if (per(B) !== per(U)) note('파일 올리기와 구글 자동의 방별 판정이 다름', seed, m.day + b); } });
}
for (let i = 0, seed = +FROM; i < +COUNT && Date.now() - t0 < SEC * 1000; i++, seed++) { R.cases++; try { (SUITE === 'path' ? pathCmp : SUITE === 'phone' ? phone : SUITE === 'label' ? label : count)(seed); } catch (e) { note('시험이 멈춤: ' + String(e.message).slice(0, 80), seed, String(e.stack).slice(0, 400)); } }
R.sec = Math.round((Date.now() - t0) / 100) / 10; if (SHOW) R.samples.forEach(x => console.error(x)); delete R.samples; console.log(J(R));
