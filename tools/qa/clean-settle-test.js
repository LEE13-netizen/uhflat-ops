// 청소 정산 자동(0102) 시험 — 지어낸 청소표만. 구글 · Supabase 연결 없음
//   ① 사본 = 원본 ② 같은 가짜 청소표를 "파일 올리기"(settle/clean-calc.js readFile)와 "구글 경로"(Settle.gs csRead_ → 서버 검사 → 화면 fromSheet)로 읽은 건수 · 금액이 0 차이
//   ③ 비번 · 연락처 칸은 요청조차 하지 않음, 보내는 묶음에 메모 · 이름 · 전화 · 비번이 없음 ④ 스크립트 흐름(작년 같은 이름 · 건너뛰기 · 이어서 · 보낼 곳 실패 · 구글 쓰기 0) ⑤ 서버 검사 거절
//   사용: node tools/qa/clean-settle-test.js <저장소> (xlsx가 있는 폴더에서)
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const ROOT = path.resolve(process.argv[2] || '.'), XLSX = require(process.argv[3] ? path.resolve(process.argv[3]) : 'xlsx');
let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log((c ? '[PASS] ' : '[FAIL] ') + m + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 600))); };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
ok(cp.spawnSync(process.execPath, [path.join(ROOT, 'tools/deploy/gsheet-settle-build.js'), ROOT, '--check']).status === 0, '① Settle.gs 청소 엔진 사본 = js/settle/clean.js');

// 화면 쪽(파일 올리기 · 자동 자료 읽기)
const web = { XLSX, console }; web.window = web; vm.createContext(web);
['js/settle/clean.js', 'js/settle/clean-tab.js', 'settle/clean-calc.js'].forEach(f => vm.runInContext(read(f), web));
const C = web.SettleClean, E = web.OPS.Settle.clean;
require(path.join(ROOT, 'supabase/functions/_shared/clean-settle-core.js')); const SRV = globalThis.OPS.CleanSettleCore;

// ---- 가짜 청소표 ----
const serial = d => (Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5;
let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n, pick = a => a[rnd(a.length)];
const MEMO = ['', '', '14:00', '11~13', '14시 이후', '15~ 화장실 꼼꼼히', '청소 X', '수건만 교체', '14:00 침실 청소 X', '작은방 청소 안함', '노쇼', '이불 추가 요청 14:00', '010-1234-5678 14시', '+82 10 9876 5432', '회신 대기', 0.5, 14, '문고리 수건만', '13:00\n쓰레기 수거', '청소 필요 없음'];
const KINDS = ['객실청소', '객실청소', '객실청소', '재실청소', '재실청소', '전체재실', '전체 재실', '준비완료', '정비X', '객실점검', '', '노쇼'];
// shape: 시기마다 다른 머리글(12월 본관 = 연락처가 청소 칸 5칸 옆) · deliv = 배달 칸이 있는 모양
function grid(b, day, o) {
  const H = b === 'main' ? (o.old ? ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '피난도', '안마의자커버', '에어컨\n리모컨', '연락처', '연락수단', '발송확인'] : ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'])
    : (o.old ? ['', '', '청소기준', 'UH기준', '호수', '비번', '객실구분', '청소', '비고', '', '담당자', '추가', '빨래건조대', '의자', '연락처', '연락수단'] : ['', '', 'UH기준', '호수', '비번', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인']);
  if (o.deliv) { const i = H.indexOf('연락처'); H.splice(i, 0, '배달'); }
  const G = [[], ['', '', { d: o.date || day }, '', '객실청소', 35, '디테일 청소']]; while (G.length < 11) G.push([]); G.push(H);
  const at = n => H.indexOf(n), k = at('청소'), T = b === 'main' ? ['A(4인실)', 'B-1(4인실)', 'B(2인실)', 'C(2인실)', 'D(2인실)', '', '1C'] : ['FS 4인', 'FT 4인', 'ST 2인', 'SD 2인', 'Studio Double', '모름'];
  for (let i = 0; i < o.n; i++) {
    const r = H.map(() => ''); r[at('호수')] = i % 40 === 39 ? 201 : pick([201 + i, String(201 + i)]); r[at('객실구분')] = i % 25 ? T[i % (T.length - 1)] : pick(T); r[k] = pick(KINDS); r[k + 1] = pick(MEMO);
    r[k + 2] = pick(['완료', '', '완료']); r[k + 3] = pick(['김비밀', '박비밀', '']); r[k + 4] = pick(['', '', '추가', '추가건', '확인함']);
    if (at('비번') >= 0) r[at('비번')] = '9911*'; r[at('연락처')] = pick(['010-5555-0000', '']); r[at('연락수단')] = '문자'; if (o.deliv) r[at('배달')] = pick(['', '', 1, 2, 'O']);
    G.push(r); if (i % 30 === 29) G.push(H.map(() => ''));
  }
  return G;
}
// 정산 탭. 실제 모양(10 · 11 · 12월, 2026-12-25 확인) = 같은 날짜 표가 두 벌: 위 = 청소 · 전체 · 재실을 나눈 표, 아래 = 전체를 청소에 합친 표(전체 줄 없음)
//   how: two(실제) · one(나눈 표만) · sum(합친 표만) · full2(나눈 표가 두 벌) · swap(합친 표가 위) · none(표 없음)
function tab(days, cnt, how) {
  how = how || 'two'; const G = [[], [], []];
  const put = split => ['main', 'annex'].forEach(b => { const V = (d, k) => ((cnt[d] || {})[b] || {})[k] || ''; G.push(['', '', ''].concat(days.map(d => ({ d }))), ['', '12월', ''].concat(days.map(() => '화')));
    E.BLDG[b].types.forEach(t => (split ? ['청소', '전체', '재실'] : ['청소', '재실']).forEach(kd => G.push(['', '', `${t}(${kd})`].concat(days.map(d => split || kd === '재실' ? V(d, t + '|' + kd) : (+V(d, t + '|청소') || 0) + (+V(d, t + '|전체') || 0))))));
    G.push(['', '', split || b === 'main' ? '배달(문앞)' : '배달D 재실(더티룸 & 짐옮기기)'].concat(days.map(d => V(d, '배달')))); if (split) G.push(['', '', '나이트'].concat(days.map(d => V(d, 'night')))); G.push([], []); });
  ({ two: [1, 0], one: [1], sum: [0], full2: [1, 1], swap: [0, 1], none: [] })[how].forEach(put);
  const pad = Array(36).fill(''); G.push(pad.concat(['[본관 청소비]']), pad.concat(['A(청소)', 3, 45678, 45679])); return G;
}
const val = v => v && typeof v === 'object' ? serial(v.d) : v;
function toXlsx(sheets) {
  const wb = XLSX.utils.book_new();
  Object.entries(sheets).forEach(([n, G]) => { const ws = XLSX.utils.aoa_to_sheet(G.map(r => r.map(v => { const x = val(v); return x === '' ? null : x; }))); G.forEach((r, i) => r.forEach((v, j) => { if (v && typeof v === 'object') ws[XLSX.utils.encode_cell({ r: i, c: j })].z = 'yyyy-mm-dd'; })); XLSX.utils.book_append_sheet(wb, ws, n); });
  return XLSX.read(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellNF: true });
}
const colN = L => [...L].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
function rangeOf(sheets, a1, asked) {   // values:batchGet 흉내(뒤쪽 빈칸 · 빈 줄은 잘려 옴)
  const m = /^'((?:[^']|'')+)'!([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(a1); if (!m) throw new Error('범위 ' + a1);
  const G = sheets[m[1].replace(/''/g, "'")], c0 = colN(m[2]), c1 = colN(m[4]); if (asked) asked.push([m[1], c0, c1, +m[3], +m[5]]);
  const out = []; for (let r = +m[3] - 1; r < Math.min(+m[5], G.length); r++) { const row = []; for (let c = c0; c <= c1; c++) { const v = val((G[r] || [])[c]); row.push(v === undefined || v === null ? '' : v); } while (row.length && row[row.length - 1] === '') row.pop(); out.push(row); }
  while (out.length && !out[out.length - 1].length) out.pop(); return { values: out };
}
// 스크립트 세계(Code.gs + Settle.gs를 한 프로젝트처럼)
function world(D) {
  const cache = {}, props = { SYNC_SECRET: 's', SETTLE_TARGETS: D.targets || 'staging' }, W = { props, posts: [], google: [], asked: [], log: [], srv: {}, slept: [], reads: [], now: Date.parse(D.now || '2026-12-05T22:10:00+09:00'), slow: D.slow || 0 };
  const res = (c, b) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(b) });
  class FD extends Date { constructor(...a) { super(...(a.length ? a : [W.now])); } static now() { return W.now; } }
  const ctx = { console: { log: m => W.log.push(String(m)), error: m => W.log.push('ERR ' + m) }, Date: FD,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => k in props ? props[k] : null, setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => k in cache ? cache[k] : null, put: (k, v) => { cache[k] = v; } }) }, LockService: {}, Utilities: { sleep: ms => { W.slept.push(ms); W.now += ms; } }, ScriptApp: { getOAuthToken: () => 't', getProjectTriggers: () => [] },
    UrlFetchApp: { fetch(url, o) {
      o = o || {}; const u = decodeURIComponent(url);
      if (/supabase\.co/.test(url)) {
        const k = /vgdav/.test(url) ? 'staging' : 'prod', b = JSON.parse(o.payload); W.posts.push({ k, b }); if (D.dead === k) return res(200, { status: 'fail', code: 'db' });
        const S = W.srv[k] = W.srv[k] || {};
        if (b.step === 'clean-list') { try { SRV.checkList(b, W.now); } catch (e) { return res(200, { status: 'fail', code: 'shape' }); } const kn = {}; Object.keys(S).forEach(d => { if (S[d].every(x => !x.code)) kn[d] = S[d][0].mark; }); return res(200, { status: 'ok', known: kn }); }
        if (b.step === 'clean-put') { try { S[b.date] = SRV.checkDay(b, W.now, 'ROOTROOT'); return res(200, { status: 'ok' }); } catch (e) { W.log.push('거절 ' + e.message); return res(200, { status: 'fail', code: e.code }); } }
        return res(400, {});
      }
      W.google.push({ m: (o.method || 'get').toLowerCase(), u }); W.now += W.slow;
      if (/sheets\.googleapis/.test(url)) { W.reads.push(W.now); if (D.limit && W.reads.filter(t => t > W.now - 60e3).length > D.limit) return res(429, {}); if (D.always429) return res(429, {}); }   // 1분 읽기 한도 흉내
      if (/drive\/v3\/files\?/.test(url)) return res(200, { files: D.files.filter(f => u.includes("name contains '" + f.name.slice(0, 4) + "'") && (!/createdTime > '([^']+)'/.test(u) || f.c > /createdTime > '([^']+)'/.exec(u)[1])).map(f => ({ id: f.id, name: f.name, createdTime: f.c, modifiedTime: f.m, parents: ['MONTHMONTH'] })) });
      if (/drive\/v3\/files\//.test(url)) return res(200, { parents: u.includes('MONTHMONTH') ? ['YEARYEAR'] : u.includes('YEARYEAR') ? ['ROOTROOT'] : [] });
      const id = /spreadsheets\/([^/?]+)/.exec(url)[1], f = D.files.find(x => x.id === id); if (f.err) return res(f.err, {});
      if (/values:batchGet/.test(url)) return res(200, { valueRanges: [...url.matchAll(/ranges=([^&]+)/g)].map(m => rangeOf(f.sheets, decodeURIComponent(m[1]), W.asked)) });
      return res(200, { sheets: Object.keys(f.sheets).map(t => ({ properties: { title: t, gridProperties: { rowCount: 700 } } })) });
    } } };
  ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(read('tools/gsheet-push/Code.gs') + '\n' + read('tools/gsheet-push/Settle.gs'), ctx); W.ctx = ctx; return W;
}
const DAY = i => '2026-12-0' + i, iso = (d, h) => new Date(Date.parse(d + 'T00:00:00+09:00') + h * 3600e3).toISOString();
const files = [], cnt = {}, shapes = [{ old: 1 }, {}, { deliv: 1 }, { old: 1, deliv: 1 }, {}];
shapes.forEach((o, i) => { const d = DAY(i + 1); files.push({ id: 'FILE000' + i, name: '120' + (i + 1) + ' 청소표', c: iso(d, -1), m: iso(d, 20), day: d, sheets: { '청소표(본관)': grid('main', d, Object.assign({ n: 95 }, o)), '청소표(신관)': grid('annex', d, Object.assign({ n: 137 }, o, i === 1 ? { date: DAY(1) } : {})) } }); });
// 정산 탭 = 엔진이 센 값(4일까지만), 3일 본관 A 청소만 1 다르게
const price = { hist: [{ from: '2026-01-01', prices: E.DEFAULT_PRICES }] };
const upload = C.emptyBook(); upload.delivOn = { main: true, annex: true };
files.forEach(f => C.readFile(upload, toXlsx(f.sheets), f.name));
files.slice(0, 4).forEach(f => { cnt[f.day] = {}; ['main', 'annex'].forEach(b => { const c = C.dayCounts(upload, f.day, b), o = cnt[f.day][b] = {}; E.BLDG[b].types.forEach(t => ['청소', '전체', '재실'].forEach(k => { if (c[t][k]) o[t + '|' + k] = c[t][k]; })); const dv = C.delivery(upload, f.day, b); if (b === 'annex' && dv) o['배달'] = dv; }); });
cnt[DAY(4)].annex.night = 2;   // 484: 계산에 안 들어가는 줄
cnt[DAY(3)].main['A|청소'] = (cnt[DAY(3)].main['A|청소'] || 0) + 1;
files.forEach(f => { f.sheets['정산'] = tab(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'], cnt); });
const old = { id: 'OLDFILE1', name: '1201 청소표', c: iso('2025-12-01', -1), m: iso('2025-12-01', 20), sheets: files[0].sheets };

// ② 같은 결과
const W = world({ files: files.concat([old]) }); W.props.CS_QUEUE = '2026-12'; W.props.CS_QVER = 'c3'; W.ctx.cleanSettleNow();
const S = W.srv.staging || {}; ok(Object.keys(S).length === 5 && !W.google.some(g => g.u.includes('OLDFILE1')), '② 5일 모두 저장 · 작년 같은 이름 파일은 열지 않음', [Object.keys(S), W.props.CS_LAST, W.log.slice(0, 5)]);
const auto = C.emptyBook(); auto.delivOn = { main: true, annex: true }; auto.priceHist = price.hist; upload.priceHist = price.hist;
C.fromSheet(auto, { list: { days: Object.keys(S), dup: [], checked_at: '' }, rows: Object.values(S).flat().map(x => ({ date: x.date, bld: x.bld, payload: x.payload || null, src_modified: x.modified, code: x.code || null })) }, '2026-12', Object.keys(S));
const diffs = files.flatMap(f => C.compareDay(auto, upload, f.day).map(x => f.day + JSON.stringify(x)));
ok(!diffs.length, '② 건수 · 배달: 파일 올리기와 0 차이(머리글 모양 4가지 × 2동, 232실 × 5일)', diffs);
const amt = B => files.reduce((a, f) => a + ['main', 'annex'].reduce((q, b) => q + C.dayAmount(B, f.day, b), 0), 0), nAll = files.reduce((a, f) => a + ['main', 'annex'].reduce((q, b) => q + auto.days[f.day][b].list.filter(x => x.status === 'count').length, 0), 0);
ok(amt(auto) === amt(upload) && nAll > 300, '② 금액(기본 단가)도 같음 · 인정 ' + nAll + '건');
const per = (B, d, b) => B.days[d][b].list.filter(x => !x.ready).map(x => [x.room, x.type, x.kind, x.status, x.reason, x.review, x.done, x.deliv].join('|')).join('\n');
ok(files.every(f => ['main', 'annex'].every(b => per(auto, f.day, b) === per(upload, f.day, b))), '② 방마다 종류 · 판정 · 까닭 · 완료 · 배달까지 같음');
const codes = (B, d, b) => B.days[d][b].issues.map(x => x.code + x.room).filter(x => !/^(dmark|other|nodeliv|extra)/.test(x)).sort().join();
ok(files.every(f => ['main', 'annex'].every(b => codes(auto, f.day, b) === codes(upload, f.day, b))), '② 확인 필요 종류 · 호수도 같음');
ok(auto.days[DAY(2)].annex.issues.some(x => x.code === 'dmark') && upload.days[DAY(2)].annex, '② 시트 날짜 칸이 어제인 신관: 파일 이름 날짜로 넣고 "날짜 칸 다름"을 밝힘');
{ const n = []; files.forEach(f => ['main', 'annex'].forEach(b => { const G = f.sheets[b === 'main' ? '청소표(본관)' : '청소표(신관)'], H = G[11], k = H.indexOf('청소'); G.slice(12).forEach((r, i) => { if (r[k + 1] === 0.5 && /재실/.test(r[k])) [auto, upload].forEach(B => { const x = B.days[f.day][b].list.find(y => y.row === i + 13); if (x) n.push(x.reason !== '시간 기입 없음'); }); }); }));
  ok(n.length > 10 && n.every(Boolean), '② 메모가 글자가 아니라 시각 값(12:00)인 재실도 시간으로 읽음 — 자동 · 파일 올리기 모두(' + n.length / 2 + '실)'); }
ok(auto.days[DAY(4)].annex.issues.some(x => x.code === 'extra') && files.flatMap(f => C.needs(auto, f.day)).filter(x => x.code === 'extra').length === 1 && !JSON.stringify(auto.settle.days).includes('extra'), '② (484) 「나이트」 줄에 값이 있는 날: 계산에 넣지 않고 「안 들어간 줄」로 알림');
// 배달: 정산 탭 → 더티룸 표시 → 안 적힘
{ const P = (list, tab) => ({ v: 2, rows: list.length, dcol: 0, dsum: 0, dm: 0, list, iss: [], tab }), T = {}, A = {}; T[DAY(1)] = { 'D|재실': 12 }; T[DAY(2)] = { 'A|청소': 1, 'D|재실': 1 }; A[DAY(1)] = { '배달': 3 }; A[DAY(2)] = { 'FS|청소': 1 };
  const m = [['201', 'D', '재실', 1, '', 0, 1, 0, 13], ['202', 'A', '청소', 1, '', 0, 1, 0, 14]], a = [['301', 'FS', '청소', 1, '', 0, 1, 0, 13]], days = [1, 2, 3, 4].map(DAY), rows = days.flatMap(d => [{ date: d, bld: 'main', payload: P(m, T), src_modified: 'x', code: null }, { date: d, bld: 'annex', payload: P(a, A), src_modified: 'x', code: null }]);
  const B = C.emptyBook(); B.delivOn = { main: true, annex: true }; B.priceHist = price.hist; C.fromSheet(B, { list: { days, dup: [], checked_at: '' }, rows }, '2026-12', days, (d, b) => (d === DAY(2) || d === DAY(3)) && b === 'annex' ? 2 : 0, '2026-12-20');
  const dv = days.map(d => [C.delivery(B, d, 'main'), C.delivery(B, d, 'annex')].join()).join(' '), nd = d => C.needs(B, d).map(x => x.b + ':' + x.code).join();
  ok(dv === '11,3 0,0 0,0 0,0' && C.dayCounts(B, DAY(1), 'main').D['재실'] === 12, '⑤ 배달: 본관 = 탭 D 재실 − 방별(12 − 1) · 신관 = 탭 배달 줄 · 탭이 빈 날은 더티룸 표시를 더하지 않음', dv);
  ok(nd(DAY(1)) === '' && nd(DAY(2)) === 'annex:delivdiff' && nd(DAY(3)) === 'main:nodeliv,annex:nodeliv' && C.needs(B, DAY(3)).some(x => x.b === 'annex' && /더티룸 표시 2\(참고\)/.test(x.text)) && nd(DAY(4)) === 'main:nodeliv,annex:nodeliv', '⑤ 탭에 다른 줄은 적혔는데 배달만 빈칸 = 0건 / 탭이 통째로 빈 날 = 「배달 안 적힘」 · 둘이 다르면 표시', days.map(nd));
  { const N = C.emptyBook(); N.delivOn = { main: true, annex: true }; N.priceHist = price.hist; const T2 = { [DAY(1)]: { 'A|청소': 1 } }; C.fromSheet(N, { list: { days, dup: [], checked_at: '' }, rows: rows.filter(x => x.date === DAY(1)).map(x => x.bld === 'main' ? Object.assign({}, x, { payload: P(m, T2) }) : x) }, '2026-12', days, null, '2026-12-20');
    ok(C.needs(N, DAY(1)).some(x => x.code === 'delivdiff' && /셀 수 없음/.test(x.text)) && C.dayDiff(N, DAY(1), 'main').cells.some(x => x.t === 'D' && x.tool === 1 && x.sheet === 0) && C.delivWhy(N, DAY(1)).includes('다름') && /추정/.test(C.delivWhy(B, DAY(1))), '⑤ 정산 탭 D 재실이 방별보다 적으면 배달 0으로 덮지 않고 「다름」 · 계산한 배달은 「추정」'); }
  B.delivery[DAY(4)] = { main: 2, annex: 0 }; ok(nd(DAY(4)) === '' && C.delivery(B, DAY(4), 'main') === 2, '⑤ 직접 입력(0 포함)이 늘 먼저'); }
const ready = files.flatMap(f => ['main', 'annex'].flatMap(b => auto.days[f.day][b].list.filter(x => x.ready)));
ok(ready.length > 5 && ready.every(x => x.status === 'skip') && !files.some(f => C.needs(auto, f.day).some(x => /준비완료/.test(x.text))), '② 준비완료(결정 455): 0원 · 확인 필요 아님(' + ready.length + '실)');
const td = files.map(f => ['main', 'annex'].map(b => C.dayDiff(auto, f.day, b).cells.length));
ok(JSON.stringify(td) === '[[0,0],[0,0],[1,0],[0,0],[0,0]]' && !C.settleDay(auto, 'main', DAY(5)), '② 정산 탭 대조: 일부러 다르게 한 1칸만 다름 · 빈 날은 비교하지 않음', td);

// 결정 525로 뺀 방을 도로 넣은 건수(= na/ 계산 + 515 · 518) · 그 방이 있는 칸 수
function rawCnt(B, d, b) { const c = JSON.parse(JSON.stringify(B.days[d][b].counts)); B.days[d][b].list.forEach(x => { if (x.reason === C.BLANK.why) c[x.type][x.kind]++; }); return c; }
function blankCells(B, d, b) { return new Set(B.days[d][b].list.filter(x => x.reason === C.BLANK.why).map(x => x.type + x.kind)).size; }
// ⑥ 정산 탭 모양(2026-12-25: 같은 날짜 표 두 벌을 더해 배달 · ◆가 틀림). 두 경로(구글 · 파일 올리기)가 같은 값이고, 모르는 모양은 더하지도 고르지도 않는다
{ const DS = [1, 2, 3, 4, 5, 6].map(DAY), F = how => Object.assign({}, files[0], { sheets: Object.assign({}, files[0].sheets, { '정산': tab(DS, cnt, how) }) });
  const one = how => { const f = F(how), w = world({ files: [f] }); w.props.CS_QUEUE = '2026-12'; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); const S = (w.srv.staging || {})[DAY(1)], B = C.emptyBook(); B.delivOn = { main: true, annex: true };
    const U = C.emptyBook(); U.delivOn = { main: true, annex: true }; const up = C.readFile(U, toXlsx(f.sheets), f.name); if (!S) return { bad: w.log };
    C.fromSheet(B, { list: { days: [DAY(1)], dup: [], checked_at: '' }, rows: S.map(x => ({ date: x.date, bld: x.bld, payload: x.payload, src_modified: 'x', code: null })) }, '2026-12', [DAY(1)], null, '2026-12-20'); return { S, B, U, up }; };
  const exp = b => Object.fromEntries(DS.map(d => [d, Object.fromEntries(Object.entries((cnt[d] || {})[b] || {}).filter(([k, v]) => v && k !== 'night'))]).filter(([, o]) => Object.keys(o).length)), canon = o => JSON.stringify(Object.keys(o).sort().map(d => [d, Object.keys(o[d]).filter(k => k !== 'extra' && o[d][k]).sort().map(k => [k, o[d][k]])]).filter(x => x[1].length));
  const same = r => r.S && r.S.every(x => canon(x.payload.tab) === canon(Object.fromEntries(Object.entries(exp(x.bld)).map(([d, o]) => [d, Object.fromEntries(Object.entries(o).map(([k, v]) => [k.replace('Family Suite', 'FS').replace('Family Twin', 'FT').replace('Standard Twin', 'ST').replace('Studio Double', 'SD'), v]))])))) && ['main', 'annex'].every(b => canon(r.U.settle.days[b]) === canon(exp(b))) && !r.S.some(x => x.payload.odd);
  ['two', 'one', 'swap'].forEach(h => { const r = one(h); ok(same(r) && !r.up.warn.some(x => /탭 모양/.test(x)), '⑥ 정산 탭 ' + { two: '두 벌(실제 모양)', one: '한 벌', swap: '두 벌 · 순서 반대' }[h] + ': 나눈 표 값만, 구글 = 파일 올리기', r.bad || r.S.map(x => x.payload.tab)); });
  { const r = one('two'), T = r.S[1].payload.tab[DAY(4)]; ok(T.extra === 1 && C.dayDiff(r.B, DAY(1), 'annex').cells.length === 0 && C.dayDiff(r.B, DAY(1), 'main').cells.length === 0, '⑥ 두 벌이어도 「나이트」 줄은 그대로 알리고 ◆ 0칸', [T, C.dayDiff(r.B, DAY(1), 'annex')]); }
  ['sum', 'full2'].forEach(h => { const r = one(h), n = r.S && ['main', 'annex'].map(b => C.needs(r.B, DAY(1)).filter(x => x.b === b).map(x => x.code)); ok(r.S && r.S.every(x => !Object.values(x.payload.tab).some(o => Object.keys(o).some(k => k !== 'extra')) && x.payload.odd.length === 6) && n.every(x => x.includes('tabshape') && !x.includes('nodeliv')) && !C.dayDiff(r.B, DAY(1), 'main').cells.length && r.up.warn.some(x => /정산 탭 모양 확인/.test(x)) && !Object.keys(r.U.settle ? r.U.settle.days.main : {}).length, '⑥ 정하지 못하는 모양(' + { sum: '합친 표만', full2: '나눈 표가 두 벌' }[h] + '): 숫자를 읽지 않고 「탭 모양 확인」', r.bad || [r.S.map(x => [x.payload.tab, x.payload.odd]), n, r.up.warn]); });
  { const r = one('none'); ok(r.S && r.S.every(x => !Object.keys(x.payload.tab).length && !x.payload.odd) && C.needs(r.B, DAY(1)).filter(x => x.code === 'nodeliv').length === 2, '⑥ 빈 탭: 값도 모양 확인도 없음 → 「배달 안 적힘」', r.bad || r.S.map(x => x.payload.tab)); }
  // 옛 판(v1) 자료: 두 배일 수 있는 탭 값은 쓰지 않음(되돌려 계산하지도 않음). 방별 건수는 그대로
  { const r = one('two'), rows = r.S.map(x => ({ date: x.date, bld: x.bld, payload: Object.assign({}, x.payload, { v: 1, tab: Object.fromEntries(Object.entries(x.payload.tab).map(([d, o]) => [d, Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * 2]))])) }), src_modified: 'x', code: null })), B = C.emptyBook(); B.delivOn = { main: true, annex: true };
    C.fromSheet(B, { list: { days: [DAY(1)], dup: [], checked_at: '' }, rows }, '2026-12', [DAY(1)], null, '2026-12-20'); const nd = C.needs(B, DAY(1)).map(x => x.code);
    ok(!B.settle && nd.filter(x => x === 'reread').length === 2 && !nd.includes('extra') && C.delivery(B, DAY(1), 'main') === 0 && C.delivWhy(B, DAY(1)).includes('다시 읽는 중') && !C.dayDiff(B, DAY(1), 'main').cells.length && JSON.stringify(B.days[DAY(1)].main.counts) === JSON.stringify(rawCnt(r.B, DAY(1), 'main')), '⑥ 옛 판 자료: 배달 「다시 읽는 중」 · ◆ 없음 · 방별 건수는 완료 빈칸을 빼기 전(525 전)과 같음', nd);
    B.delivery[DAY(1)] = { main: 1, annex: 0 }; ok(!C.needs(B, DAY(1)).some(x => x.code === 'reread') && C.delivery(B, DAY(1), 'main') === 1, '⑥ 옛 판 자료여도 직접 입력은 먼저'); } }
// ⑧ 완료 칸 글(결정 515 · 518): 두 경로 같음, 다른 글자 · 빈칸은 예전 그대로 세고 무슨 글인지만 보임
{ const word = W2 => { const f = JSON.parse(JSON.stringify(files[0])), G = f.sheets['청소표(신관)'], H = G[11], k = H.indexOf('청소'), at = n => H.indexOf(n), rows = []; let i = 0;
    for (let r = 12; r < G.length && i < W2.length; r++) if (G[r][at('호수')] && G[r][at('객실구분')] === 'FS 4인') { G[r][k] = '객실청소'; G[r][k + 1] = ''; G[r][k + 2] = W2[i++]; for (let q = 3; q < 6; q++) G[r][k + q] = ''; rows.push(r + 1); }
    const w = world({ files: [f] }); w.props.CS_QUEUE = '2026-12'; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); const S = w.srv.staging[DAY(1)], B = C.emptyBook(), U = C.emptyBook(); [B, U].forEach(x => { x.priceHist = price.hist; }); C.readFile(U, toXlsx(f.sheets), f.name);
    C.fromSheet(B, { list: { days: [DAY(1)], dup: [], checked_at: '' }, rows: S.map(x => ({ date: x.date, bld: x.bld, payload: x.payload, src_modified: 'x', code: null })) }, '2026-12', [DAY(1)], null, '2026-12-20');
    const line = X => rows.map(r => X.days[DAY(1)].annex.list.find(x => x.row === r)), codes = X => { const L = line(X).map(x => x.room); return C.needs(X, DAY(1)).filter(x => x.b === 'annex' && L.includes(x.room)); };
    return { n: i, B, U, S, line, codes, amt: X => C.dayAmount(X, DAY(1), 'annex') }; };
  const CT = web.OPS.Settle.cleanTab, OM = CT.OMITS.map(x => x.code), chk = (W2, want, marks, name) => { const r = word(W2), st = X => r.line(X).map(x => x.status === 'count' ? '' : (CT.OMITS.find(o => o.why === x.reason) || {}).code || '?').join(), nd = X => r.codes(X).filter(x => OM.includes(x.code)).map(x => x.code).join(), mk = X => r.line(X).map(x => x.done ? 'v' : x.mark || 0).join();
    ok(r.n === W2.length && st(r.B) === want && st(r.U) === want && nd(r.B) === want.split(',').filter(Boolean).join() && nd(r.U) === nd(r.B) && r.amt(r.B) === r.amt(r.U) && (!marks || (mk(r.B) === marks && mk(r.U) === marks)), '⑧ ' + name, [r.n, st(r.B), st(r.U), nd(r.B), mk(r.B), mk(r.U)]); return r; };
  const a = chk(['누락', ' 누락 ', '누락 확인', '누락\n재방문', '완료 누락분', '수건 누락', '미퇴실', '연장', '', '완료'], 'omit,omit,omit,omit,,,stay,,,', null, '「누락 · 미퇴실」로 시작하면 뺌 · "완료"가 함께 있거나 다른 글자 · 빈칸은 예전대로 셈 · 두 경로 같음');
  chk(['청소취소', '청소 취소', '청소 X', '청소x', '입실금지', '객실차감', '청소취소 배달만', '미퇴실 → 완료', '청소 확인', '취소'], 'canc,canc,clnx,clnx,noin,cut,dlv,,,', null, '청소취소 · 청소 X · 입실금지 · 객실차감은 뺌, 「배달만」은 따로 물음(결정 518)');
  const m = chk(['확인', '후배정', '프론트완', '연박', '정상', '김가나 010', '', '완료'], ',,,,,,,', '2,3,4,5,6,9,0,v', '묻지 않은 글은 그대로 세고 정해 둔 번호로만 보냄');
  ok(!/김가나|후배정/.test(JSON.stringify(m.S)), '⑧ 완료 칸 글자는 보내지 않음');
  const a0 = a.amt(a.B), x = a.codes(a.B)[0]; { const base = C.omitted(a.B, DAY(1), 'annex', 'Family Suite', '청소'); a.B.ovr[C.rkey(DAY(1), 'annex', x.room)] = 'count'; ok(base === 5 && C.omitted(a.B, DAY(1), 'annex', 'Family Suite', '청소') === 4 && a.amt(a.B) > a0 && !a.codes(a.B).some(y => y.room === x.room), '⑧ 판정 상세에서 [인정]하면 금액에 들어가고 목록 · 뺀 수에서 빠짐', base); }
  // 본관 D 재실: 완료 칸 글로 뺀 방을 배달(추정)로 지어내지 않는다
  const dv = tab => { const B = C.emptyBook(); B.delivOn = { main: true, annex: true }; C.fromSheet(B, { list: { days: [DAY(1)], dup: [], checked_at: '' }, rows: [{ date: DAY(1), bld: 'main', src_modified: 'x', code: null, payload: { v: 2, rows: 3, dcol: 0, dsum: 0, dm: 0, list: [['1301', 'D', '재실', 1, '', 0, 1, 0, 13], ['1302', 'D', '재실', 0, 'canc', 0, 0, 0, 14]], iss: [['canc', '1302', 14]], tab: { [DAY(1)]: { 'D|재실': tab } } } }] }, '2026-12', [DAY(1)], null, '2026-12-20'); return [C.delivery(B, DAY(1), 'main'), C.dayDiff(B, DAY(1), 'main').cells.length, !!B.days[DAY(1)].main.delivNeg]; };
  ok(JSON.stringify([dv(4), dv(2), dv(1), dv(0)]) === '[[2,1,false],[0,1,false],[0,0,false],[0,1,true]]', '⑧ 본관 배달(추정)에 뺀 방 몫을 넣지 않고 ◆로 남김', [dv(4), dv(2), dv(1), dv(0)]); }
// ⑨ 대표 결정 525 = 가("확인 전엔 빼기"): 요청 시간이 있어 세던 재실 · 전체 중 완료 칸이 빈칸인 방은 뺌. na/ 계산과 다른 것은 이 결정 때문(515 · 518과 같은 갈래)
{ const why = C.BLANK.why, all = files.flatMap(f => ['main', 'annex'].map(b => ({ f, b })));
  const pure = f => { const w = toXlsx(f.sheets); C.scrub(w); web.OPS.Settle.cleanTab.names(w.Sheets['청소표(신관)'], 'annex', XLSX); const r = E.readWorkbook(w); ['main', 'annex'].forEach(b => web.OPS.Settle.cleanTab.omit(w.Sheets['청소표(' + (b === 'main' ? '본관' : '신관') + ')'], r[b], XLSX)); return r; };
  const bad = [], n = { off: 0 }; files.forEach(f => { const P = pure(f); ['main', 'annex'].forEach(b => { const U = upload.days[f.day][b]; if (JSON.stringify(rawCnt(upload, f.day, b)) !== JSON.stringify(P[b].counts)) bad.push(f.day + b); U.list.forEach((x, i) => { const p = P[b].list[i], want = p.status === 'count' && p.kind !== '청소' && ['재실', '전체'].includes(p.kind) && !p.done && p.mark === 0 && p.reason !== '추가건 표시(시간 없음)'; if ((x.reason === why) !== want || (!want && x.status !== p.status)) bad.push([f.day, b, x.room]); if (want) n.off++; }); }); });
  { const x = files.flatMap(f => { const G = f.sheets['청소표(신관)'], c = G[11].indexOf('객실구분'); return G.slice(12).map((r, i) => (r[c] === 'Studio Double' ? [auto, upload].map(B => (B.days[f.day].annex.list.find(y => y.row === i + 13) || {}).type) : null)).filter(Boolean); }).flat().filter(Boolean); ok(x.length > 20 && x.every(t => t === 'Studio Double'), '⑨ 객실구분을 「Studio Double」로 풀어 적어도 Standard Twin으로 세지 않음 — 자동 · 파일 올리기(' + x.length + ')'); }
  ok(!bad.length && n.off > 20, '⑨ na/ 계산(+ 515 · 518)과 다른 방 = 완료 빈칸인 재실 · 전체뿐(' + n.off + '실)', bad.slice(0, 5));
  ok(all.every(({ f, b }) => [auto, upload].every(B => { const L = B.days[f.day][b].list.filter(x => x.reason === why), I = C.needs(B, f.day).filter(x => x.b === b && x.code === 'blank'); return L.length === I.length && L.every((x, i) => x.status === 'skip' && I[i].room === x.room && I[i].type === x.type && I[i].kind === x.kind); })), '⑨ 뺀 방은 모두 「확인 필요」에 호수 · 객실구분 · 종류로(두 경로 같음)');
  const P2 = (list, tab, v) => ({ v: v || 2, rows: list.length, dcol: false, dsum: 0, dm: 0, list, iss: [], tab: tab || {} }), L0 = [['1301', 'A', '재실', 1, '', 0, 0, 0, 13], ['1302', 'A', '전체', 1, 'part', 1, 0, 0, 14], ['1303', 'A', '재실', 1, 'add', 0, 0, 0, 15], ['1304', 'A', '재실', 1, '', 0, 3, 0, 16], ['1305', 'A', '재실', 1, '', 0, 1, 0, 17], ['1306', 'A', '청소', 1, '', 0, 0, 0, 18], ['1307', 'A', '재실', 0, 'time', 0, 0, 0, 19]];
  const mk = (list, tab, v, today, bk) => { const B = bk || C.emptyBook(); B.delivOn = { main: true, annex: true }; B.priceHist = price.hist; C.fromSheet(B, { list: { days: [DAY(1)], dup: [], checked_at: '' }, rows: [{ date: DAY(1), bld: 'main', src_modified: 'x', code: null, payload: P2(list, tab, v) }] }, '2026-12', [DAY(1)], null, today || '2026-12-20'); return B; }, tabA = { [DAY(1)]: { 'A|재실': 4, 'A|전체': 1, 'A|청소': 1 } };
  const a = mk(L0, tabA), c = C.dayCounts(a, DAY(1), 'main').A, nd = C.needs(a, DAY(1)).filter(x => x.code === 'blank');
  ok(c['재실'] === 3 && c['전체'] === 0 && c['청소'] === 1 && nd.map(x => x.room).join() === '1301,1302', '⑨ 그대로 세는 것: 시간 없는 추가건 · 다른 글 · 완료 · 객실청소 빈칸 / 빼는 것: 빈칸 재실 · 전체', [c, nd.map(x => x.room)]);
  ok(C.dayDiff(a, DAY(1), 'main').cells.length === 2 && C.cellNote(a, DAY(1), 'main', 'A', '재실') === '완료 안 적혀 뺀 방 1실(1301호)' && C.cellNote(a, DAY(1), 'main', 'A', '청소') === '완료 안 적힌 방(셌음) 1실(1306호)', '⑨ 정산 탭과 다른 칸 옆에 그 방 호수', [C.cellNote(a, DAY(1), 'main', 'A', '재실'), C.cellNote(a, DAY(1), 'main', 'A', '청소')]);
  const m0 = C.dayAmount(a, DAY(1), 'main'); a.ovr[C.rkey(DAY(1), 'main', '1301')] = 'count'; ok(C.dayAmount(a, DAY(1), 'main') > m0 && C.needs(a, DAY(1)).filter(x => x.code === 'blank').length === 1 && C.dayCounts(a, DAY(1), 'main').A['재실'] === 4 && C.localEdits(a, [DAY(1)]).n === 1, '⑨ [인정]하면 세고 목록에서 빠짐(이 기기에서 바꾼 값으로 밝힘)');
  const dn = mk(L0.map(x => x[0] === '1301' ? x.map((v, i) => i === 6 ? 1 : v) : x), tabA); ok(C.dayCounts(dn, DAY(1), 'main').A['재실'] === 4, '⑨ 청소표에 「완료」를 적으면 다음 읽기 때 저절로 셈');
  const td = mk(L0, tabA, 2, DAY(1)), tn = C.needs(td, DAY(1)); ok(C.dayCounts(td, DAY(1), 'main').A['재실'] === 3 && !tn.some(x => x.code === 'blank') && tn.filter(x => x.code === 'today').length === 1 && /2실은 아직 안 셈/.test(tn.find(x => x.code === 'today').text), '⑨ 오늘 표는 방마다 묻지 않고 한 줄로', tn.map(x => x.text));
  const v1 = mk(L0, tabA, 1); ok(C.dayCounts(v1, DAY(1), 'main').A['재실'] === 4 && !C.needs(v1, DAY(1)).some(x => x.code === 'blank'), '⑨ 빈칸과 다른 글을 구분 못 하는 옛 판 자료는 그대로');
  const D = [['1401', 'D', '재실', 1, '', 0, 1, 0, 13], ['1402', 'D', '재실', 1, '', 0, 0, 0, 14]], dv = t => { const B = mk(D, { [DAY(1)]: { 'D|재실': t } }); return [C.delivery(B, DAY(1), 'main'), C.dayDiff(B, DAY(1), 'main').cells.length]; };
  ok(JSON.stringify([dv(1), dv(2), dv(4)]) === '[[0,0],[0,1],[2,1]]', '⑨ 본관 배달(추정)에 뺀 방 몫을 넣지 않음', [dv(1), dv(2), dv(4)]);
  // 완료를 통째로 안 적은 날: 525대로 빼되 「확인 필요」는 한 줄(방마다 쏟아지지 않게)
  const LW = []; for (let k = 0; k < 20; k++) LW.push([String(1201 + k), 'A', '청소', 1, '', 0, 0, 0, 13 + k]); for (let k = 0; k < 5; k++) LW.push([String(1301 + k), 'A', '재실', 1, '', 0, 0, 0, 40 + k]);
  const lw = mk(LW, tabA), ln = C.needs(lw, DAY(1)).filter(x => /blank/.test(x.code)), lc = C.dayCounts(lw, DAY(1), 'main').A;
  ok(ln.length === 1 && ln[0].code === 'blankday' && /는 완료를 적지 않은 표 — 재실 · 전체 5실 뺌, 청소표에 「완료」를 적으면 저절로 셈$/.test(ln[0].text) && C.needCount(ln) === 1 && lc['재실'] === 0 && lc['청소'] === 20, '⑨ 완료를 통째로 안 적은 날은 한 줄로 묶음(5실 빼고 객실청소는 그대로)', [ln, lc]);
  C.dayCounts(lw, DAY(1), 'main'); LW.slice(20).forEach(x => { lw.ovr[C.rkey(DAY(1), 'main', x[0])] = 'count'; }); ok(!C.needs(lw, DAY(1)).some(x => /blank/.test(x.code)), '⑨ 다 [인정]하면 그 줄도 사라짐');
  ok(/blank-20261226/.test(C.ENGINE_VER), '⑨ 저장 실행의 엔진 판 이름이 예전과 다름', C.ENGINE_VER); }
// ⑩ 메모 가리기: "13-21 1208"처럼 시간 뒤에 호수가 띄어쓰기로 이어져도 시간은 남고(요청 시간이 사라져 방이 빠지던 버그), 실제 전화번호는 숫자 하나도 새지 않는다. 세 곳이 같은 식
{ require(path.join(ROOT, 'supabase/functions/_shared/clean-adapter.js'));
  const F = [C.maskMemo, W.ctx.csMask_, Object.values(globalThis.OPS).find(x => x && x.maskPhone).maskPhone], same = v => { const r = F.map(f => f(v)); return r.every(x => x === r[0]) ? r[0] : 'DIFF ' + r.join(' / '); };
  const T = { '13-21 1208, 1507 같이': '13-21 (연락처), 1507 같이', '11-15 1203': '11-15 (연락처)', '9 - 12 803호': '9 - 12 803호', '11~15 1203호': '11~15 1203호', '13-21, 1208': '13-21, 1208', '11-17': '11-17', '11:00-18:00 1203': '11:00-18:00 1203' };
  const t = Object.entries(T).filter(([k, v]) => same(k) !== v).map(([k]) => [k, same(k)]); ok(!t.length, '⑩ 시간 + 호수: 시간은 남고 세 곳이 같음', t);
  const P = ['010-1234-5678', '010 1234 5678', '01012345678', '010.1234.5678', '(010) 1234-5678', '02-123-4567', '02 1234 5678', '02-1234-5678', '031 123 4567', '+82 10 1234 5678', '+82-10-1234-5678', '82-10 1234 5678', '82 10-1234-5678', '10-1234-5678', '1588-1234', '+1 212 555 0123', '+81 90-1234-5678', '1-21 2555 0123', '4-15 5123 4567'];
  const lead = v => (/^(\d{1,2})\s*-\s*(\d{1,2}) /.exec(v) || [''])[0], leak = P.concat(P.map(v => v + ' 14시'), P.map(v => '연락 ' + v)).filter(v => { const r = same(v), d = r.replace(' 14시', '').replace(/\D/g, ''); return /^DIFF/.test(r) || !r.includes('(연락처)') || d.length > lead(v.replace('연락 ', '')).replace(/\D/g, '').length || d.length > 4; });
  ok(!leak.length, '⑩ 실제 번호(010 · 02 · +82 · 해외 · 띄어쓰기 · 하이픈 · 붙임)는 그대로 가려짐', leak.map(v => [v, same(v)]));
  const kr = P.filter(v => /^(\(?0|\+|82|10-|1588)/.test(v)), k = kr.filter(v => /\d/.test(same(v))); ok(kr.length > 14 && !k.length, '⑩ 국내 · 국가번호 꼴은 숫자가 하나도 안 남음', k);
  const u = kr.map(v => '11-15 ' + v).filter(v => !/^(11-15 )?\(?\+?\(연락처\)$/.test(same(v))); ok(!u.length, '⑩ 시간 뒤에 전화가 와도 번호는 가려짐', u.map(v => [v, same(v)]));
  const g = JSON.parse(JSON.stringify(files[0])), S0 = g.sheets['청소표(본관)'], H = S0[11], at = H.indexOf('청소'), r = S0.slice(12).find(x => /재실/.test(x[at])); r[at] = '재실청소'; r[at + 1] = '13-21 1208, 1507 같이'; const n = S0.indexOf(r) + 1;
  const w = world({ files: [g] }); w.props.CS_QUEUE = '2026-12'; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); const a = (Object.values(w.srv.staging || {}).flat().find(x => x.bld === 'main') || { payload: { list: [] } }).payload.list.find(x => x[8] === n);
  const B = C.emptyBook(); C.readFile(B, toXlsx(g.sheets), g.name || '1201 청소표.xlsx'); const b = Object.values(B.days)[0] && Object.values(B.days)[0].main.list.find(x => x.row === n);
  ok(a && a[4] !== 'time' && b && b.reason !== '시간 기입 없음', '⑩ 그 메모가 있는 재실 방은 시간이 있는 것으로 읽음 — 자동 · 파일 올리기 모두', [a, b]);
  const ser = d => (Date.parse(d + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5, MD = { '2026-11-15': '11-15', '2026-10-12': '10-12', '2026-09-18': '9-18', '2026-08-22': '8-22', '2026-12-22': '12-22', '2026-01-15': '', '2026-07-15': '', '2026-12-24': '', '2026-11-23': '', '2026-12-03': '', '2026-12-25': '', '2026-12-12': '' };
  ok(Object.entries(MD).every(([k, v]) => C.memoMd(ser(k)) === v && W.ctx.csMd_(ser(k)) === v) && [0.5, 3, 1208, 46341.5].every(v => C.memoMd(v) === '' && W.ctx.csMd_(v) === ''), '⑩ 시트가 날짜로 바꾼 "11-15": 시작 8~12 · 끝 22 이하 · 시작 < 끝만 시간으로 되돌림(그 밖의 날짜 · 수는 그대로)');
  { r[at + 1] = ser('2026-11-15'); const w2 = world({ files: [g] }); w2.props.CS_QUEUE = '2026-12'; w2.props.CS_QVER = 'c3'; w2.ctx.cleanSettleNow(); const p = Object.values(w2.srv.staging || {}).flat().find(x => x.bld === 'main').payload, a2 = p.list.find(x => x[8] === n), B2 = C.emptyBook(); C.readFile(B2, toXlsx(g.sheets), g.name); const b2 = Object.values(B2.days)[0].main.list.find(x => x.row === n), D1 = Object.keys(B2.days)[0], A2 = C.emptyBook(); C.fromSheet(A2, { list: { days: [D1], dup: [], checked_at: '' }, rows: w2.srv.staging[D1].map(x => ({ date: x.date, bld: x.bld, payload: x.payload, src_modified: x.modified, code: null })) }, D1.slice(0, 7), [D1], null, '2026-12-20');
    const q = B => C.needs(B, D1).filter(x => x.code === 'datetime').map(x => x.b + x.room + '@' + x.row).join(), key = C.rkey(D1, 'main', String(a2[0])); ok(q(A2) === 'main' + a2[0] + '@' + n && q(B2) === q(A2), '⑩ 되돌려 센 방은 「확인 필요」에 까닭과 함께 — 자동 · 파일 올리기 같음, 14:00 꼴 시각 값은 묻지 않음', [q(A2), q(B2)]);
    A2.ovr[key] = 'skip'; ok(q(A2) === '', '⑩ 판정 상세에서 정하면 목록에서 빠짐');
    ok(a2[4] !== 'time' && b2.reason !== '시간 기입 없음' && p.iss.some(x => x[0] === 'timeval' && x[2] === n), '⑩ 날짜 값이 된 시간 메모도 읽음 — 자동 · 파일 올리기 모두', [a2, b2]); }
  ok(!/1208|1507/.test(JSON.stringify(w.posts.map(p => p.b.parts && p.b.parts.main && p.b.parts.main.list.find(x => x[8] === n)))), '⑩ 메모 글은 여전히 보내지 않음'); }
// 2026-12-28: 뒤 시각을 네 자리로 붙인 "10-1630"(신관 12/4) — 자동 · 파일 올리기가 같은 식, 다시 읽기는 그날만 한 번
{ const T = { '10-1630': '10-16:30', '10~1630 부탁': '10~16:30 부탁', '청소 9 - 1400': '청소 9-14:00', '10-1613': '10-1613', '10-1625': '10-1625', '16-1000': '16-1000', '3-1430': '3-1430', '010-1630': '010-1630', '10-1630-22': '10-1630-22', '10-16300': '10-16300', '10-2400': '10-2400', '11-15': '11-15', '10:00-16:30': '10:00-16:30' };
  ok(Object.entries(T).every(([k, v]) => C.memoHm(k) === v && W.ctx.csHm4_(k) === v), '⑩ "10-1630"만 시간으로(정시 · 30분, 시작 < 끝), 호수 · 전화 조각은 그대로', Object.keys(T).map(k => [k, C.memoHm(k), W.ctx.csHm4_(k)]));
  const g = JSON.parse(JSON.stringify(files[3])), S0 = g.sheets['청소표(신관)'], H = S0[11], at = H.indexOf('청소'), r = S0.slice(12).find(x => x[at] === '전체재실'); r[at + 1] = '10-1630'; r[at + 2] = '완료'; const n = S0.indexOf(r) + 1;
  const w = world({ files: [files[1], g] }); w.props.CS_QUEUE = ''; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); const a = w.srv.staging[DAY(4)][1].payload.list.find(x => x[8] === n), B = C.emptyBook(); C.readFile(B, toXlsx(g.sheets), g.name); const b = B.days[DAY(4)].annex.list.find(x => x.row === n);
  ok(a[3] === 1 && b.status === 'count', '⑩ 그 방을 셈 — 자동 · 파일 올리기 같음', [a, b]);
  const puts = f => { const p = w.posts.length; w.ctx[f](); return w.posts.slice(p).filter(x => x.b.step === 'clean-put').map(x => x.b.date).join(); }; w.now += 3600e3;
  const x = puts('cleanSettleFix'), y = puts('cleanSettleNow'); ok(x === DAY(4) && y === '' && w.props.CS_AGAIN === '', '④ cleanSettleFix: 12/4만 한 번 다시 읽고 그 뒤에는 다시 읽지 않음', [x, y, w.props.CS_AGAIN]); }
// ⑦ 판을 올리면 끝난 달도 다시 · 1분 읽기 한도
{ const w = world({ files }); w.props.CS_QUEUE = ''; w.ctx.csTick_(); ok(w.props.CS_QVER === 'c3' && w.props.CS_QUEUE === '' && Object.keys(w.srv.staging).length === 5, '⑦ 옛 판에서 끝난 달(줄이 빔)도 새 판이면 처음부터 다시 줄 세움', [w.props.CS_QUEUE, w.props.CS_QVER]); }
{ const many = Array.from({ length: 31 }, (_, i) => { const d = '2026-10-' + String(i + 1).padStart(2, '0'); return { id: 'OCTFILE' + i, name: '10' + d.slice(8) + ' 청소표', c: iso(d, -1), m: iso(d, 20), sheets: files[1].sheets }; });
  const run = D => { const w = world(Object.assign({ files: many, slow: 300 }, D)); w.props.CS_QUEUE = '2026-10'; w.props.CS_QVER = 'c3'; w.ctx.csTick_(); return w; };
  const a = run({ limit: 60 }); ok(Object.keys(a.srv.staging).length === 31 && !a.log.some(x => /429/.test(x)) && !a.slept.includes(61e3) && a.props.CS_QUEUE === '', '⑦ 한 달 31개를 한도(1분 60번) 안에서 429 없이 한 번에', [Object.keys(a.srv.staging || {}).length, a.props.CS_LAST, a.log.slice(0, 3)]);
  const b = run({ limit: 40 }); ok(b.log.some(x => /429/.test(x)) && b.slept.includes(61e3) && Object.keys(b.srv.staging).length > 20, '⑦ 다른 연동과 겹쳐 걸리면 61초 쉬고 이어서', [Object.keys(b.srv.staging || {}).length, b.props.CS_LAST]);
  const c = run({ always429: 1 }); ok(c.slept.filter(x => x === 61e3).length === 1 && c.reads.length === 2 && c.props.CS_QUEUE === '2026-10', '⑦ 쉬어도 안 되면 그만두고 달은 남겨 다음 시간에', [c.reads.length, c.slept, c.props.CS_QUEUE]); }

// ③ 읽지 않는 칸 · 보내지 않는 값
const W1 = files.map(f => { const w = world({ files: [f] }); w.ctx.cleanSettleDry('2026-12'); return { f, asked: w.asked, posts: w.posts, log: w.log }; });
const leak = W1.flatMap(({ f, asked }) => asked.filter(a => a[3] >= 13).flatMap(([n, c0, c1]) => f.sheets[n][11].slice(c0, c1 + 1).filter(h => /비번|연락|발송/.test(h))));
ok(!leak.length && W1.every(x => x.asked.some(a => a[3] === 13)), '③ 본문에서 비번 · 연락처 · 연락수단 · 발송확인 칸은 요청하지 않음', leak);
const sent = JSON.stringify(W.posts.filter(p => p.b.step === 'clean-put').map(p => [p.b.parts, p.b.codes]));
ok(!/비밀|9911|010|5678|침실|화장실|꼼꼼|이불|문고리|확인함|객실점검|모름|45678|메모|1C/.test(sent), '③ 보낸 묶음에 이름 · 비번 · 전화 · 메모 · 모르는 종류의 글자 · 금액이 없음', sent.match(/비밀|9911|010|5678|침실|화장실|이불|객실점검|45678|1C/));
ok(W1.every(x => !x.posts.length) && ['main', 'annex'].every(b => W1[0].log.join().includes(b + ': 청소표') && new RegExp(b + ': 청소표 \\d+ · 다른 칸 ' + blankCells(auto, DAY(1), b)).test(W1[0].log.join())) && /비교표\][\s\S]*annex FS\|청소: \d+ \/ 0/.test(W1[0].log.join()) && /^▶ 합계 2026-12: 같은 날 \d\/2\(날짜 × 동\) · 다른 칸 \d+$/.test(W1[0].log[W1[0].log.length - 1]), '③ cleanSettleDry는 보내지 않고 건수만 찍음(다른 칸 = 화면에서만 빼는 완료 빈칸 방, 525)', W1[0].log);
ok(W.google.every(g => g.m === 'get'), '③ 구글에는 읽기 요청만(쓰기 0)');
{ const f = JSON.parse(JSON.stringify(files[1])), H = f.sheets['청소표(신관)'][11]; H[8] = '연락처'; const w = world({ files: [f] }); w.props.CS_QUEUE = ''; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); const r = w.srv.staging[DAY(2)]; ok(r[1].code === 'header' && !r[1].payload && r[0].payload, '③ 완료 자리에 연락처가 오면 그 동은 읽지 않고 멈춤(다른 동은 저장)', r.map(x => x.code)); }

// 2026-12-28: 신관 9/19 · 9/20 모양 — 「객실구분」이 「타입」, 메모 · 완료 칸 이름이 비어 있음. 이름만 바꾼 표는 원래 표와 결과가 같아야 한다
{ const f = JSON.parse(JSON.stringify(files[1])), H = f.sheets['청소표(신관)'][11], i = H.indexOf('객실구분'), pack = (g, h) => { const w = world({ files: [g] }); w.props.CS_QUEUE = ''; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); return [w.srv.staging[DAY(2)][1], w]; };
  H[i] = '타입'; H[i + 2] = ''; const [x, w] = pack(f), [y] = pack(files[1]); ok(i > 0 && !x.code && x.payload.list.length && JSON.stringify(x.payload) === JSON.stringify(y.payload), '③ 머리글이 「타입」이어도 「객실구분」과 똑같이 읽음', [x.code, i]);
  ok(!/9911|비밀|010-5555/.test(JSON.stringify(w.posts)) && w.google.every(g => g.m === 'get'), '③ 「타입」 표에서도 비번 · 연락처 · 이름을 보내지 않고 구글은 읽기만');
  H[i] = '방 종류'; ok(pack(f)[0].code === 'header', '③ 모르는 이름이면 예전처럼 멈춤');
  H[i] = '객실구분'; H[0] = '타입'; ok(JSON.stringify(pack(f)[0].payload) === JSON.stringify(y.payload), '③ 「객실구분」이 있으면 다른 「타입」 칸은 보지 않음'); }

// ④ 흐름
{ const n = W.posts.length, g = W.google.length; W.ctx.cleanSettleNow(); ok(W.posts.length === n + 2 && !W.google.slice(g).some(x => /spreadsheets/.test(x.u)), '④ 바뀐 것이 없으면 목록만(이번 달 · 10일까지는 지난달도) — 시트를 열지 않음');
  files[4].m = iso(DAY(5), 22); W.now += 3600e3; const p = W.posts.length; W.ctx.cleanSettleNow(); ok(W.posts.slice(p).filter(x => x.b.step === 'clean-put').map(x => x.b.date).join() === DAY(5), '④ 수정 시각이 바뀐 날만 다시 읽음'); }
{ const w = world({ files, slow: 40e3, now: '2026-12-05T13:10:00+09:00' }); w.ctx.csTick_(); const a = Object.keys(w.srv.staging || {}).length, q = w.props.CS_QUEUE; w.now += 3600e3; w.slow = 0; w.ctx.csTick_(); w.now += 3600e3; const n = w.posts.length; w.ctx.csTick_();
  ok(a > 0 && a < 5 && q === undefined && Object.keys(w.srv.staging).length === 5 && w.props.CS_QUEUE === '' && w.posts.length === n, '④ 처음 채우기: 4분에서 멈추고 다음 시간에 이어서 → 끝나면 정기 시각(9 · 22시)까지 쉼', [a, q, w.props.CS_QUEUE, w.props.CS_LAST]); }
{ const S = (d, t) => { const f = JSON.parse(JSON.stringify(files[1])), D = '2026-09-' + d; Object.assign(f, { id: 'SEPT00' + d, name: '09' + d + ' 청소표', c: iso(D, -1), m: iso(D, 20) }); if (t) { const H = f.sheets['청소표(신관)'][11]; H[H.indexOf('객실구분')] = '방 종류'; } return f; };
  const f = S('19', 1), w = world({ files: [f, S('21')] }); w.props.CS_QUEUE = '2026-09'; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); const a = w.srv.staging['2026-09-19'][1].code, q = w.props.CS_QUEUE;
  f.sheets['청소표(신관)'][11] = f.sheets['청소표(신관)'][11].map(x => x === '방 종류' ? '타입' : x); w.now += 3600e3; const p = w.posts.length; w.ctx.cleanSettleFix();
  ok(a === 'header' && q === '' && !w.srv.staging['2026-09-19'][1].code && w.posts.slice(p).filter(x => x.b.step === 'clean-put').map(x => x.b.date).join() === '2026-09-19' && w.props.CS_QUEUE === '', '④ cleanSettleFix: 9월이 끝난 뒤에도 못 읽은 날만 다시 읽고(다 읽힌 날은 열지 않음) 줄을 비움', [a, q, w.props.CS_QUEUE, w.props.CS_LAST]); }
{ const w = world({ files, targets: 'staging,prod', dead: 'prod' }); w.ctx.cleanSettleNow(); ok(Object.keys(w.srv.staging).length === 5 && /2026-12/.test(w.props.CS_QUEUE === undefined ? '2026-12' : w.props.CS_QUEUE), '④ 운영이 아직 준비 안 됨: 시험은 저장, 달은 남겨 두어 나중에 저절로 채움'); }
{ const w = world({ files }); const h = Math.floor(w.now / 36e5), b = {}; for (let i = 0; i < 20; i++) b[h - i] = 4.1 * 6e4; w.props.USE24_ON = '1'; w.props.USE24_resv = JSON.stringify(b); w.ctx.csTick_(); ok(!w.posts.length, '④ 지난 24시간 실행이 한도(84분)에 가까우면 채우지 않음(81분을 넘으면)'); }
{ const w = world({ files: files.slice(0, 2).concat([Object.assign({}, files[2], { err: 500 }), Object.assign({}, files[3], { err: 403 }), files[4], Object.assign({}, files[4], { id: 'DUPDUP12' })]) }); w.props.CS_QUEUE = '2026-12'; w.props.CS_QVER = 'c3'; w.ctx.cleanSettleNow(); const s = w.srv.staging, L = w.posts[0].b;
  ok(!s[DAY(3)] && s[DAY(4)][0].code === 'gperm' && !s[DAY(5)] && L.dup.join() === DAY(5) && w.props.CS_QUEUE === '2026-12', '④ 잠깐 오류는 다음에 다시 · 권한 없음은 까닭 저장 · 같은 이름 2개는 읽지 않고 알림', [Object.keys(s), L.dup, w.props.CS_QUEUE]); }
{ const c = read('tools/gsheet-push/Code.gs'), i = c.indexOf('// ---- 청소 정산: 드라이브'), j = c.indexOf('function status()'); const part = c.slice(i, j) + read('tools/gsheet-push/Settle.gs').split('청소 정산 — 구글 청소표에서 자동')[1]; ok(i > 0 && !/SpreadsheetApp|DriveApp|batchUpdate|method: '(post|put|patch|delete)'|files\/.*copy/i.test(part), '④ 이 기능 코드에 구글 쓰기 호출 없음'); }

// ⑤ 서버 검사
const good = W.posts.find(p => p.b.step === 'clean-put' && p.b.date === DAY(1)).b, NOW = W.now, tryIt = f => { const b = JSON.parse(JSON.stringify(good)); f(b); try { SRV.checkDay(b, NOW, 'ROOTROOT'); return 'ok'; } catch (e) { return e.code || 'err'; } };
ok(tryIt(() => {}) === 'ok' && tryIt(b => { b.parts.main.v = 1; }) === 'ok' && tryIt(b => { b.parts.main.odd = [DAY(6)]; }) === 'ok' && good.parts.main.v === 2, '⑤ 바른 묶음은 통과 · 옛 판(1)도 통과');
const cases = { '모르는 칸': b => { b.parts.main.memo = 1; }, '방 줄에 글': b => { b.parts.main.list[0][4] = '14시 요청'; }, '호수 자리 이름': b => { b.parts.main.list[0][0] = '김비밀'; }, '전화': b => { b.parts.main.iss[0][1] = '01012345678'; }, '모르는 구분': b => { b.parts.annex.list[0][1] = 'VIP'; }, '정산 탭 모양 날짜(다른 달)': b => { b.parts.main.odd = ['2026-11-30']; }, '정산 탭 모양에 글': b => { b.parts.main.odd = ['메모']; }, '값도 있고 모양 확인도': b => { b.parts.main.odd = [DAY(1)]; }, '정산 탭 금액': b => { b.parts.main.tab[DAY(1)]['A|청소'] = 45678; }, '정산 탭 다른 달': b => { b.parts.main.tab['2026-11-30'] = {}; }, '내일': b => { b.date = '2026-12-07'; }, '자료와 까닭 둘 다': b => { b.codes = { main: 'tab' }; }, '한 동 없음': b => { delete b.parts.annex; } };
Object.entries(cases).forEach(([k, f]) => ok(tryIt(f) === 'shape', '⑤ 거절: ' + k, tryIt(f)));
ok(tryIt(b => { b.chain = ['OTHER123']; }) === 'folder', '⑤ 거절: 청소표 폴더 밖 파일');
console.log(bad ? 'SOME FAIL ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
