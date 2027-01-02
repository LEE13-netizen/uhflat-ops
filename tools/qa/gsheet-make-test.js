// [청소표 만들기] 버튼(2026-12-24 대표 지시) — 전날 청소표를 복사해 「MMDD 청소표」를 만드는 길(Code.gs makeTick_ → makeReal_)을 값이 남는 가짜 구글 드라이브 · 시트로 끝까지 돌린다.
//   서버 답은 진짜 엔진(clean-make-core)의 writePlan · madeMsg · failOf로 만든다. 값은 모두 가짜.
//   확인: 비번 · 고정 메모가 같은 호수로 · 담당 · 완료는 빔 · 정산 · 린넨 탭 그대로 · 전날 표 그대로 · 같은 이름이 있으면 덮지 않음 · 중간 실패는 만들던 복사본만 휴지통 · 서버 · 로그에 비번 · 메모 · 연락처 · 이름 없음
//   사용: node tools/qa/gsheet-make-test.js <저장소>
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const src = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8');
globalThis.OPS = {}; require(path.join(ROOT, 'js/seocho-ct.js'));
const MK = require(path.join(ROOT, 'supabase/functions/_shared/clean-make-core.js'));
require(path.join(ROOT, 'web/ct-make.js'));
let fail = 0; const ok = (c, m, x) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m + (!c && x !== undefined ? '\n       ' + x : '')); if (!c) fail++; };
const K = s => Date.parse(s + '+09:00'), M = '청소표(본관)', A = '청소표(신관)', clone = x => JSON.parse(JSON.stringify(x));
const colN = L => [...L].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), colL = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

// ---- 전날 표(가짜): 실제 1224 청소표와 같은 칸 · 줄 수 한도(본관 1021행 · 신관 160행 17열) ----
const HM = ['', '', '청소기준', 'UH기준', '동', '호수', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'], HA = ['', '', 'UH기준', '호수', '비번', '객실구분', '청소', '', '', '', '', '연락처', '연락수단', '발송확인'];
const mainY = [   // 호수 · 청소 · 메모 · 완료 · 담당 · 연락처 · 수단 · 발송
  [208, '객실청소', '', '완료', '가짜담당', '', '', ''], [1203, '재실청소', '11:00\n★고정메모★\n수건만', '완료', '가짜담당', '010-9999-0001', '문자', '발송완료'], [1204, '전체재실', '', '', '가짜담당', '', '', '발송완료'],
  [1507, '재실청소', '★고정 메모★\n12/20 오후', '완료', '가짜담당', '', '', ''], [1810, '재실청소', '[고정] 창문 열기', '완료', '가짜담당', '', '', '발송완료']];
const annexY = [   // 호수 · 비번 · 청소 · 메모 · 완료 · 담당 · 발송
  [307, '0123', '객실청소', '', '완료', '가짜담당', ''], [308, 4567, '재실청소', '★고정★ 문 앞', '완료', '가짜담당', '발송완료'], [309, '7788*', '전체재실', '', '', '가짜담당', '발송완료'], [310, 9911, '객실청소', '', '', '가짜담당', ''], [401, '', '재실청소', '', '완료', '가짜담당', '발송완료']];
function yFile() {
  const tab = (id, rows, cols) => ({ id, rows, cols, v: {}, bg: {}, hid: {}, filter: null });
  const t = { [M]: tab(0, 1021, 376), [A]: tab(54, 160, 17), 정산: tab(7, 883, 45), 린넨: tab(8, 165, 376) }, put = (T, r, L, x) => { if (x !== '') t[T].v[L + r] = x; };
  HM.forEach((x, i) => put(M, 12, colL(i + 1), x)); HA.forEach((x, i) => put(A, 12, colL(i + 1), x));
  put(M, 2, 'C', 46380); put(A, 2, 'B', 46380); put(M, 11, 'J', '확인담당'); put(M, 11, 'O', '발송완료'); put(M, 10, 'B', '당일'); put(A, 6, 'J', 101);
  mainY.forEach((x, i) => { const r = 13 + i; ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'].forEach((L, j) => put(M, r, L, [x[1] === '객실청소' ? '당일' : '', 1, 2, 'A', x[0], 'B(2인실)', x[1], x[2], x[3], x[4], '', x[5], x[6], x[7]][j])); });
  annexY.forEach((x, i) => { const r = 13 + i; ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'].forEach((L, j) => put(A, r, L, [x[2] === '객실청소' ? '당일' : '', 5, x[0], x[1], 'SD 2인', x[2], x[3], x[4], x[5], '', '', '', x[6]][j])); });
  put(M, 60, 'F', 999); put('정산', 6, 'Z', 12); put('린넨', 8, 'G', 45);   // 60행 = 아래쪽에 남은 옛 줄(지워져야 함)
  t[M].filter = { range: { sheetId: 0, startRowIndex: 11, endRowIndex: 107, startColumnIndex: 1, endColumnIndex: 15 }, criteria: { 7: { hiddenValues: ['재실청소'] } } }; t[M].hid[13] = 1; t[M].bg['L14'] = 'orange';
  return t;
}
// 오늘 만들 줄(서버 writePlan)
const R = (room, kind, memo, extra) => Object.assign({ room: String(room), kind, memo: memo || '', c: 1, u: 2, dong: 'A', label: 'T' + room, today: kind === '객실청소' ? '당일' : '' }, extra);
const ROWS = { main: [R(1203, '객실청소'), R(208, '준비완료'), R(1204, '재실청소', '서버메모'), R(1507, '재실청소'), R(1306, '재실청소'), R(1205, '전체재실')], annex: [R(310, '객실청소'), R(307, '준비완료'), R(309, '재실청소'), R(308, '전체재실'), R(402, '재실청소')] };
const stay = cm => ({ cells: { x: { s: '2026-12-20', e: '2026-12-29', _cm: cm, ids: [] } } });
const STAYS = { main: { rooms: { 1204: stay('라인 ID: fakeline1'), 1507: stay('김가짜 010-1234-5678'), 1306: stay('카톡 아이디: fakekt'), 1205: stay('fake@mail.test') } }, annex: { rooms: { 309: stay('위챗 ID: fakewc'), 308: stay('+81 90 1234 5678'), 402: stay('') } } };

function world(o) {
  o = Object.assign({ now: '2026-12-24T23:05:00', want: 'req', real: true, stays: STAYS, rows: ROWS }, o);
  const props = { SYNC_SECRET: 's'.repeat(64), OPS_TARGETS: 'prod', CLEAN_NIGHT: '' }, log = [], cache = {}, W = { props, log, ops: [], writes: [], marks: [], now: K(o.now), o };
  const F = W.F = {
    TOP: { name: '청소표', parents: ['DRV'], dir: 1 }, Y26: { name: '2026', parents: ['TOP'], dir: 1 }, D12: { name: '12월', parents: ['Y26'], dir: 1, createdTime: '2026-11-30T13:00:00Z' }, TESTD: { name: '시험', parents: ['TOP'], dir: 1 },
    T0: { name: '자동 생성 시험 2026-12-14', parents: ['TESTD'], createdTime: '2026-12-13T00:00:00Z', tabs: {} },
    OLD: { name: '1225 청소표', parents: ['D25'], createdTime: '2025-12-24T15:00:00Z', tabs: {} }, D25: { name: '12월', parents: ['Y25'], dir: 1 }, Y25: { name: '2025', parents: ['TOP'], dir: 1 },
    Y1: { name: '1224 청소표', parents: ['D12'], createdTime: '2026-12-23T18:16:00Z', tabs: yFile() } };
  if (o.files) o.files(F);
  let seq = 0;
  const res = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body || {}) });
  const parse = a => { const m = /^'([^']+)'!([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(a); return { t: m[1], c1: colN(m[2]), r1: +m[3], c2: colN(m[4] || m[2]), r2: +(m[5] || m[3]) }; };
  const grid = (T, g) => { for (const [k, lim] of [['endRowIndex', T.rows], ['endColumnIndex', T.cols], ['endIndex', T.rows]]) if (g[k] > lim) return false; return true; };
  function google(url, q) {
    const du = decodeURIComponent(url), body = q.payload ? JSON.parse(q.payload) : null, meth = q.method || 'get'; let m;
    if (meth !== 'get') W.writes.push(meth + ' ' + url.replace(/https:\/\/[^/]+/, ''));
    if (o.google) { const r = o.google(W, du, meth, body); if (r) return res(r[0], r[1]); }
    if (/drive\/v3\/files\?/.test(url)) {
      const qs = /[?&]q=([^&]*)/.exec(url), s = decodeURIComponent(qs[1]), names = [...s.matchAll(/name = '([^']+)'/g)].map(x => x[1]), has = [...s.matchAll(/name contains '([^']+)'/g)].map(x => x[1]), dir = /folder/.test(s);
      return res(200, { files: Object.entries(F).filter(([, f]) => !f.trashed && !!f.dir === dir && (names.includes(f.name) || has.some(h => f.name.includes(h)))).map(([id, f]) => ({ id, name: f.name, parents: f.parents, createdTime: f.createdTime, modifiedTime: f.modifiedTime || 'm' })) });
    }
    if ((m = /drive\/v3\/files\/([^/?]+)\/copy/.exec(url))) { const id = 'NEW' + (++seq) + 'x'.repeat(20); F[id] = { name: body.name, parents: body.parents, createdTime: new Date(W.now).toISOString(), tabs: clone(F[m[1]].tabs), made: 1 }; W.last = id; return res(200, { id }); }
    if ((m = /drive\/v3\/files\/([^/?]+)\?/.exec(url))) { if (meth === 'patch') { Object.assign(F[m[1]], body); return res(200, {}); } return res(200, { parents: (F[m[1]] || {}).parents || [] }); }
    if ((m = /v4\/spreadsheets\/([^/?:]+)/.exec(url))) {
      const f = F[m[1]], T = f.tabs;
      const read = (a, un) => { const g = parse(a), t = T[g.t]; if (g.r1 > t.rows || g.c1 > t.cols) return null; const out = []; for (let r = g.r1; r <= Math.min(g.r2, t.rows); r++) { const row = []; for (let c = g.c1; c <= Math.min(g.c2, t.cols); c++) { const v = t.v[colL(c) + r]; row.push(v === undefined ? '' : un ? v : String(v)); } while (row.length && row[row.length - 1] === '') row.pop(); out.push(row); } while (out.length && !out[out.length - 1].length) out.pop(); return out; };
      if (/values:batchGet/.test(url)) return res(200, { valueRanges: [...du.matchAll(/ranges=([^&]+)/g)].map(x => { const v = read(x[1], /UNFORMATTED/.test(du)); return v && v.length ? { values: v } : {}; }) });
      if (/values:batchClear/.test(url)) { for (const a of body.ranges) { const g = parse(a), t = T[g.t]; if (g.r2 > t.rows || g.c2 > t.cols) return res(400, {}); for (let r = g.r1; r <= g.r2; r++) for (let c = g.c1; c <= g.c2; c++) delete t.v[colL(c) + r]; } return res(200, {}); }
      if (/values:batchUpdate/.test(url)) { for (const d of body.data) { const g = parse(d.range), t = T[g.t]; d.values.forEach((row, i) => row.forEach((v, j) => { const k = colL(g.c1 + j) + (g.r1 + i); if (g.r1 + i > g.r2 || g.c1 + j > g.c2) throw new Error('범위 밖 값 ' + d.range); if (v === '' || v == null) delete t.v[k]; else t.v[k] = v; })); } return res(200, {}); }
      if (/pixelSize/.test(du)) { if (o.fmtFail) return res(500, {}); const by = {}; [...du.matchAll(/ranges=([^&]+)/g)].forEach(x => { const g = parse(x[1]), t = T[g.t], rows = []; for (let r = g.r1; r <= g.r2; r++) { const vs = []; for (let c = g.c1; c <= g.c2; c++) { const f = (t.f || {})[colL(c) + r]; vs.push(f ? { userEnteredFormat: clone(f) } : {}); } rows.push({ values: vs }); } by[g.t] = { properties: { title: g.t }, data: [{ rowData: rows, rowMetadata: rows.map((_, i) => ({ pixelSize: (t.h || {})[g.r1 + i] || 21 })) }] }; }); return res(200, { sheets: Object.values(by) }); }
      if (/:batchUpdate/.test(url)) { for (const r of body.requests) { const op = Object.keys(r)[0], x = r[op], g = x.range || (x.filter && x.filter.range) || {}, t = Object.values(T).find(z => z.id === (x.dimensions ? x.dimensions.sheetId : g.sheetId !== undefined ? g.sheetId : x.sheetId)); if (!t || !grid(t, g)) return res(400, {});
        if (op === 'repeatCell' && /background/.test(x.fields)) t.bg = {};
        if (op === 'repeatCell' && /fontSize|Alignment|wrapStrategy/.test(x.fields)) { t.f = t.f || {}; const uf = x.cell.userEnteredFormat; for (let r = g.startRowIndex + 1; r <= g.endRowIndex; r++) for (let c = g.startColumnIndex + 1; c <= g.endColumnIndex; c++) { const k = colL(c) + r, z = t.f[k] = t.f[k] || {}; x.fields.split(',').forEach(q => { const w = q.split('.').slice(1); if (w.length === 2) { const T = z.textFormat = z.textFormat || {}, v = (uf.textFormat || {})[w[1]]; if (v === undefined) delete T[w[1]]; else T[w[1]] = v; } else if (uf[w[0]] === undefined) delete z[w[0]]; else z[w[0]] = uf[w[0]]; }); } }
        if (op === 'autoResizeDimensions') { if (o.fitFail) return res(400, {}); const d = x.dimensions, tt = Object.values(T).find(z => z.id === d.sheetId); for (let r = d.startIndex + 1; r <= d.endIndex; r++) delete (tt.h || {})[r]; continue; }
        if (op === 'updateDimensionProperties') t.hid = {}; if (op === 'clearBasicFilter') t.filter = null; if (op === 'setBasicFilter') t.filter = x.filter;
        if (op === 'updateCells') x.rows.forEach((row, i) => row.values.forEach((c, j) => { const b = c.userEnteredFormat.backgroundColor; if (b) t.bg[colL(g.startColumnIndex + 1 + j) + (g.startRowIndex + 1 + i)] = [b.red, b.green, b.blue].map(n => Math.round(n * 255)).join(','); })); } return res(200, {}); }
      if (/\?fields=/.test(url)) return res(200, { sheets: Object.entries(T).map(([title, t]) => ({ properties: { sheetId: t.id, title, gridProperties: { rowCount: t.rows } }, basicFilter: t.filter || undefined })) });
    }
    throw new Error('가짜 구글에 없는 부름 ' + url);
  }
  function server(b) {
    W.ops.push(b); const date = new Date(W.now + 2 * 3600e3 + 864e5).toISOString().slice(0, 10);
    if (o.server) { const r = o.server(W, b); if (r) return r; }
    if (b.step === 'makeq') return { status: 'ok', want: W.marks.length ? (W.marks[W.marks.length - 1].status === 'retry' ? o.want : '') : o.want, real: o.real, date };
    if (b.step === 'make') { const y = b.yfiles[0]; return { status: 'go', real: true, date, ...(o.noshow ? { noshow: o.noshow } : {}), name: MK.fileNameOf(date), template: y.id, folder: y.parents[0], serial: MK.serialOf(date), writes: MK.writePlan(o.rows), main: o.rows.main.length, annex: o.rows.annex.length, carried: 1, resv_at: 'x' }; }
    if (b.step === 'made') { W.marks.push({ status: 'made', msg: MK.madeMsg(b.fid, b.chk), main: b.main, annex: b.annex }); return { status: 'ok', held: false }; }
    if (b.step === 'file') return { status: 'nochange' };
    if (b.step === 'makefail') { const p = MK.failOf(b.code, b.n); W.marks.push(p); return { status: 'ok', held: p.status === 'held' }; }
    return { status: 'plan', q: 'x', fields: 'x' };
  }
  const env = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) }, CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) }, ScriptApp: { getOAuthToken: () => 'g' }, Utilities: {}, console: { log: x => log.push(String(x)), error: x => log.push(String(x)) },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [W.now])); } static now() { return W.now; } },
    UrlFetchApp: { fetch: (url, q) => /supabase\.co/.test(url) ? (r => res(r.code || 200, r))(server(JSON.parse(q.payload))) : google(url, q || {}) } };
  const api = new Function(...Object.keys(env), '__stays', src + '\nresvStays_ = function () { return __stays; };\nreturn { sync, makeTry, fixedOf_, fixedSusp_, makeTick_, PAINT, api11: { naContact_, makeContact_ } };')(...Object.values(env), o.stays);
  W.tick = () => api.makeTick_(props.SYNC_SECRET); return Object.assign(W, api);
}
const asks = W => W.ops.filter(b => b.step === 'makeq').length;
const live = (W, n) => Object.entries(W.F).filter(([, f]) => !f.trashed && f.name === n), rowOf = (t, no, b) => { const L = b === 'main' ? 'F' : 'D'; for (let r = 13; r < 160; r++) if (String(t.v[L + r]) === String(no)) return r; return 0; };
const SECRET = /0123|4567|7788|9911|수건만|창문|서버메모|가짜담당|010-|fakeline|fakewc|fakekt|1234-5678|@mail/;

// ---- ① 버튼 한 번: 처음부터 끝까지 ----
{ const W = world(), y0 = JSON.stringify(W.F.Y1), line = W.tick(), got = live(W, '1225 청소표').filter(([id]) => id !== 'OLD');
  ok(/만듦\(본관 6 · 신관 5/.test(line) && got.length === 1 && got[0][1].parents[0] === 'D12', '버튼 요청 → 전날 폴더에 「1225 청소표」 하나(지난해 같은 이름은 막지 않음): ' + line);
  const t = got[0][1].tabs, m = t[M], a = t[A];
  ok(m.v.C2 === MK.serialOf('2026-12-25') && a.v.B2 === MK.serialOf('2026-12-25') && m.v.J11 === '확인담당' && m.v.O11 === '발송완료' && a.v.J6 === 101, '날짜 = 만들 날(본관 C2 · 신관 B2), 12행 위 나머지는 그대로');
  ok(t.정산.v.Z6 === 12 && t.린넨.v.G8 === 45, '정산 · 린넨 탭은 전날 값 그대로(이어 적는 장부)');
  const pw = Object.fromEntries([307, 308, 309, 310, 402].map(n => [n, a.v['E' + rowOf(a, n, 'annex')]]));
  ok(pw[307] === '0123' && pw[308] === 4567 && pw[309] === '7788*' && pw[310] === 9911 && pw[402] === undefined, '신관 비번이 줄 순서가 바뀌어도 같은 호수에(앞자리 0 그대로), 모르는 방만 빈칸');
  const memo = n => m.v['I' + rowOf(m, n, 'main')];
  ok(memo(1203) === undefined && memo(1507) === '★고정 메모★\n12/20 오후' && memo(1204) === '서버메모' && a.v['H' + rowOf(a, 308, 'annex')] === '★고정★ 문 앞', '고정 메모는 연박 방만 표시 줄부터 같은 호수로 · 퇴실 방(1203)은 옮기지 않음 · 그날 메모(11:00)는 옮기지 않음');
  const left = ['J', 'K', 'L'].flatMap(L => Object.keys(m.v).filter(k => k[0] === L && !/[A-Z]{2}/.test(k) && +k.slice(1) >= 13)).concat(['I', 'J', 'K'].flatMap(L => Object.keys(a.v).filter(k => k[0] === L && +k.slice(1) >= 13)));
  ok(!left.length && m.v.F60 === undefined, '완료 · 담당 · 확인은 비움, 아래쪽에 남은 옛 줄도 지움', left.join(','));
  const ct = (T, n, b) => { const r = rowOf(T, n, b), L = b === 'main' ? ['M', 'N', 'O'] : ['L', 'M', 'N']; return L.map(x => T.v[x + r] || '').join('|'); };
  ok(ct(m, 1507, 'main') === '010-1234-5678|문자|' && ct(m, 1204, 'main') === 'fakeline1|라인|발송완료' && ct(m, 1205, 'main') === '||' && ct(m, 1203, 'main') === '||' && ct(a, 309, 'annex') === 'fakewc|위챗2|발송완료' && ct(a, 308, 'annex') === '+819012345678|문자2|발송완료', '연락처(446: 번호 → 문자 · 없으면 아이디 · 이메일 안 넣음 · 퇴실 줄 빈칸) · 발송완료는 이어 묵는 방만', [1507, 1204, 1205, 1203].map(n => ct(m, n, 'main')).concat([309, 308].map(n => ct(a, n, 'annex'))).join(' / '));
  ok([1203, 208, 1204, 1507, 1306, 1205].every((n, i) => rowOf(m, n, 'main') === 13 + i), '본관 줄 순서: 객실 → 준비완료 → 재실(라인 → 문자 → 카톡) → 전체');
  ok(m.bg.H13 === '207,226,243' && m.bg.H15 === '247,202,172' && m.bg.O15 === '247,202,172' && m.bg.N15 === '0,255,0' && m.bg.N16 === '153,153,153' && !m.bg.L14 && a.bg['N' + rowOf(a, 309, 'annex')] === '247,202,172' && a.bg['M' + rowOf(a, 309, 'annex')] === '162,196,201', '색: 청소 칸 · 연락수단 · 발송확인이 지금 칸 자리(본관 N · O, 신관 M · N)에, 전날 담당 줄 색은 지움', JSON.stringify(m.bg).slice(0, 300));
  ok(!Object.keys(m.hid).length && m.filter && !m.filter.criteria, '전날 표에 남은 거르기 · 숨긴 줄을 풂');
  ok(JSON.stringify(W.F.Y1) === y0 && !W.writes.some(x => /Y1/.test(x) && !/\/copy/.test(x)), '전날 청소표는 읽고 복사만 — 한 칸도 바뀌지 않음');
  const back = OPS.CtMake.readSheet([[M, 'main', 14], [A, 'annex', 13]].map(([T, , n]) => Array.from({ length: 160 }, (_, i) => Array.from({ length: n }, (_, j) => { const v = t[T].v[colL(j + 2) + (12 + i)]; return v === undefined ? '' : /[\n"]/.test(v) ? '"' + v + '"' : v; }).join('\t')).join('\n'))[1], 'annex', { rooms: Object.fromEntries([307, 308, 309, 310, 402].map(n => ['annex-' + n, { b: 'annex', no: n }])) });
  ok(back.hdr && !back.colErr && back.n === 5 && back.pw['annex-307'] === '0123', '만든 표를 화면의 칸 확인 규칙(web/ct-make.js)으로 읽어도 맞음', JSON.stringify(back).slice(0, 200));
  const mk = W.ops.find(b => b.step === 'make'), md = MK.readMade(W.marks[0].msg);
  ok(JSON.stringify(mk.ydone) === '{"main":["208","1203","1507","1810"],"annex":["307","308","401"]}' && mk.yid === 'Y1', '서버로는 완료가 찍힌 호수만: ' + JSON.stringify(mk.ydone));
  ok(md && md.f === got[0][0] && md.p.rooms.join() === '402' && md.o.rooms.join() === '1203' && md.l.rooms.join() === '1810' && md.s.rooms.join() === '1507' && md.g.rooms.join() === '999,1810,401' && !md.c && !md.m, '알림: 비번 모르는 방 402 · 퇴실이라 옮기지 않은 고정 메모 1203 · 줄 없는 고정 메모 1810 · 한 번짜리로 보이는 메모 1507 · 전날 표에만 있는 방 999 · 1810 · 401', W.marks[0].msg);
  ok(!SECRET.test(JSON.stringify(W.ops)) && !SECRET.test(W.log.join('\n') + line), '서버로 보낸 것 · 실행 기록에 비번 · 메모 글 · 연락처 · 담당 이름 없음');
  const n = W.writes.length; W.now += 3e5; ok(W.tick() === '' && W.writes.length === n, '만든 뒤 다음 5분 실행은 구글에 아무것도 쓰지 않음'); }

// 642: 노쇼 방은 줄을 그대로 두고 완료 칸에만 「노쇼」 · 서버가 안 보내면 예전과 같음(왼쪽 left 시험) · 다시 읽어 다르면 버림
{ const W = world({ noshow: { main: ['1203'], annex: ['310'] } }); W.tick(); const t = live(W, '1225 청소표').find(([id]) => id !== 'OLD')[1].tabs, m = t[M], a = t[A], col = (T, L) => Object.keys(T.v).filter(k => new RegExp('^' + L + '\\d+$').test(k) && +k.slice(1) >= 13).map(k => k + '=' + T.v[k]).join();
  ok(col(m, 'J') === 'J' + rowOf(m, 1203, 'main') + '=노쇼' && col(a, 'I') === 'I' + rowOf(a, 310, 'annex') + '=노쇼' && col(m, 'K') === '' && col(a, 'J') === '', '노쇼 방만 완료 칸에 「노쇼」(본관 J · 신관 I), 담당 · 다른 방은 빈칸');
  ok(W.marks[0].status === 'made' && m.v['H' + rowOf(m, 1203, 'main')] === '객실청소', '줄 · 청소 종류는 그대로, 만들기 끝');
  const X = world({ noshow: { main: ['1203'], annex: [] }, google: (w, u, me) => { if (me === 'post' && /:batchUpdate/.test(u) && !/values:/.test(u)) delete w.F[w.last].tabs[M].v.J13; } }); X.tick();
  ok(X.marks[0].code === 'verify' && live(X, '1225 청소표').length === 1, '「노쇼」가 안 적혔으면 쓰지 않고 버림'); }

// ---- ② 덮어쓰지 않음 · 실패하면 만들던 것만 버림 ----
// 637: 이름을 조금 다르게 적은 표 — 바탕으로 쓰고, 만들 날짜에 이미 있으면 두 장 만들지 않음
{ for (const nm of ['1224청소표', '1224 청소표(수정)']) { const W = world({ files: F => { F.Y1.name = nm; } }); W.tick(); ok(live(W, '1225 청소표').length === 2 && W.F.Y1.name === nm && !W.F.Y1.trashed && W.marks[0].status === 'made', '전날 표 이름이 「' + nm + '」여도 그것을 바탕으로 만듦(전날 표는 그대로)'); }
  const two = world({ files: F => { F.Y2 = Object.assign(clone(F.Y1), { name: '1224청소표' }); } }); two.tick(); ok(two.ops.find(b => b.step === 'make').yid === 'Y1', '정확한 이름이 있으면 그 표가 바탕');
  const W = world({ google: (w, u, me) => { if (me === 'post' && /values:batchUpdate/.test(u)) w.F.HUMAN = { name: '1225청소표', parents: ['D12'], createdTime: '2026-12-24T14:00:00Z', tabs: { x: 1 } }; } }), line = W.tick();
  ok(/같은 이름이 생김/.test(line) && W.F[W.last].trashed && live(W, '1225 청소표').length === 1 && !W.F.HUMAN.trashed, '만드는 사이 사람이 「1225청소표」로 만들어도 두 장이 되지 않음'); }
{ const human = { name: '1225 청소표', parents: ['D12'], createdTime: '2026-12-24T14:00:00Z', tabs: { x: 1 } };
  const W = world({ google: (w, u, me) => { if (me === 'post' && /values:batchUpdate/.test(u)) w.F.HUMAN = clone(human); } }), line = W.tick();   // 만드는 사이 사람이 만듦
  ok(/같은 이름이 생김/.test(line) && JSON.stringify(W.F.HUMAN) === JSON.stringify(human) && W.F[W.last].trashed && live(W, '1225 청소표').length === 2 && W.marks[0].status === 'held' && W.marks[0].code === 'exists', '만드는 사이 사람이 같은 이름을 만들면 그 파일은 그대로 · 만들던 복사본만 휴지통 · 멈춤(held)');
  const cases = [['값 쓰기 500', (u, m) => m === 'post' && /values:batchUpdate/.test(u) && [500], 'google'], ['색 칠하기 429', (u, m) => m === 'post' && /[a-z0-9]:batchUpdate/i.test(u) && !/values:/.test(u) && [429], 'gquota'], ['이름 바꾸기 403', (u, m, b) => m === 'patch' && b.name && [403], 'google'], ['복사 403', (u, m) => /\/copy/.test(u) && [403, { error: {} }], 'gperm'], ['지우기 400(보호된 칸)', (u, m) => /batchClear/.test(u) && [400], 'google']];
  cases.forEach(([nm, f, code]) => { const w = world({ google: (_w, u, m, b) => f(u, m, b) }); w.tick(); const a = clone(w.marks); w.now += 3e5; w.tick(); w.now += 3e5; const n = w.ops.length; w.tick();
    ok(live(w, '1225 청소표').length === 1 && !live(w, '1225 청소표 만드는 중').length && !w.F.Y1.trashed && a[0].status === 'retry' && a[0].code === code && w.marks[1].status === 'held' && w.marks.length === 2 && !w.ops.slice(n).some(b => b.step === 'make'), nm + ': 남는 파일 없음 · 한 번 더 해 보고 멈춤(' + code + ')', JSON.stringify(w.marks)); });
  const v = world({ google: (w, u, m) => { if (m === 'post' && /:batchUpdate/.test(u) && !/values:/.test(u)) w.F[w.last].tabs[A].v.E14 = 'x'; } }); v.tick();
  ok(v.marks[0].code === 'verify' && v.marks[0].status === 'held' && !live(v, '1225 청소표 만드는 중').length && live(v, '1225 청소표').length === 1, '다시 읽어 비번이 한 칸이라도 다르면 쓰지 않고 버림');
  const c = world({ files: F => { F.Y1.tabs[A].v.E12 = '객실구분'; F.Y1.tabs[A].v.F12 = '비번'; } }); c.tick(); ok(c.marks[0].code === 'cols' && c.marks[0].status === 'held' && !c.writes.length, '전날 표 칸 자리가 다르면 만들지 않음(구글 쓰기 0)');
  const z = world({ files: F => { F.LEFT = { name: '1225 청소표 만드는 중', parents: ['D12'], createdTime: '2026-12-24T13:00:00Z', tabs: {} }; } }); z.tick(); ok(z.F.LEFT.trashed && live(z, '1225 청소표').length === 2, '앞 실행이 끊겨 남은 「만드는 중」은 치우고 새로 만듦');
  const s = world({ server: (w, b) => b.step === 'make' ? { status: 'retry', code: 'stale' } : null }); s.tick(); ok(!s.writes.length, '예약표가 오래됐으면(stale) 구글에 쓰지 않고 다음 실행에');
  const e = world({ server: (w, b) => b.step === 'make' ? Object.assign({ status: 'go', real: true, date: b.date, name: '1224 청소표', template: 'Y1', folder: 'D12', writes: [], main: 0, annex: 0 }) : null }); e.tick(); ok(!e.writes.length && e.marks[0].code === 'script', '서버가 다른 날 이름을 주면 만들지 않음');
  const off = world({ want: '' }); off.tick(); ok(off.ops.length === 1 && !off.writes.length, '요청이 없으면 서버에 짧게 묻기 1번뿐(구글 안 부름)');
  const au = world({ now: '2026-12-25T01:05:00', want: 'auto', real: false, server: (w, b) => b.step === 'make' ? { status: 'go', real: true, date: b.date, name: '1225 청소표', template: 'Y1', folder: 'D12', writes: [], main: 0, annex: 0 } : null }); au.tick();
  ok(!au.writes.length && live(au, '1225 청소표').length === 1 && !au.marks.some(m => m.status === 'made'), '새벽 자동(want = auto) 길은 서버가 실제 이름을 주어도 아무것도 만들지 않음(257 = 가 · 499 = 버튼만)');
  // 묻는 횟수(하루 실행 한도): 하루 288번 → 야간 108번 + 낮 15번이 최대, 만든 뒤에는 멈춤, 꺼져 있으면 밤 10분 · 낮 1시간에 1번
  const dayOf = (o, h0) => { const w = world(Object.assign({ now: '2026-12-24T' + h0 + ':00:30', want: '' }, o)); for (let i = 0; i < 288; i++) { w.tick(); w.now += 3e5; } return asks(w); };
  const nMax = dayOf({}, '07'), nOff = dayOf({ server: (w, b) => b.step === 'makeq' ? { status: 'ok', want: '', off: true } : null }, '07'), nDone = dayOf({ server: (w, b) => b.step === 'makeq' && w.now > K('2026-12-25T00:30:00') ? { status: 'ok', want: '', done: '2026-12-25' } : null }, '07');
  ok(nMax === 123 && nOff <= 70 && nDone <= 47, `하루 묻기: 아무도 안 누름 ${nMax}번(야간 108 + 낮 15) · 00:30에 만든 날 ${nDone}번 · 꺼짐 ${nOff}번`);
  const dy = world({ now: '2026-12-24T14:03:00', want: '' }); dy.tick(); dy.o.want = 'req'; for (let i = 0; i < 11; i++) { dy.now += 3e5; dy.tick(); } const before = dy.writes.length; dy.now += 3e5; dy.tick();
  ok(!before && dy.marks[0] && dy.marks[0].status === 'made', '낮에 누름(14:05) → 15시 첫 실행에 만듦');
  const rt = world({ now: '2026-12-24T14:03:00', google: (w, u, m) => m === 'post' && /:batchUpdate/.test(u) && !/values:/.test(u) ? [500] : null }); rt.tick(); rt.now += 3e5; rt.tick();
  ok(rt.marks.map(m => m.status).join() === 'retry,held', '낮에 구글 오류 → 1시간을 기다리지 않고 5분 뒤 한 번 더');
  const nc = world({ stays: null }); nc.tick(); ok(MK.readMade(nc.marks[0].msg).c && nc.marks[0].status === 'made', '예약표에서 연락처를 못 읽으면 표는 만들고 "연락처 못 넣음"을 알림'); }

// ---- ③ 알림 실패 · 달 바뀜 · 연습 ----
{ let bad = 1; const W = world({ server: (w, b) => b.step === 'made' && bad ? { code: 500 } : null }); let thrown = 0; try { W.tick(); } catch (e) { thrown = 1; }
  const id = W.last; ok(thrown && !W.F[id].trashed && W.F[id].name === '1225 청소표' && !W.marks.length, '만든 뒤 알리기만 실패: 만든 표는 그대로 둠');
  bad = 0; W.now += 3e5; const n = W.writes.length; W.tick(); ok(W.marks.length === 1 && W.marks[0].status === 'made' && W.writes.length === n, '다음 실행이 결과만 다시 알림(다시 만들지 않음)');
  const Y31 = F => { F.Y1.name = '1231 청소표'; F.Y1.createdTime = '2026-12-30T18:00:00Z'; }, Y27 = F => { Y31(F); F.Y27 = { name: '2027', parents: ['TOP'], dir: 1 }; F.D1 = { name: '1월', parents: ['Y27'], dir: 1, createdTime: '2026-12-31T09:00:00Z' }; F.D1OLD = { name: '1월', parents: ['Y26'], dir: 1, createdTime: '2025-12-31T09:00:00Z' }; };
  const a = world({ now: '2026-12-31T23:05:00', files: Y27 }); a.tick(); ok(live(a, '0101 청소표')[0][1].parents[0] === 'D1' && !MK.readMade(a.marks[0].msg).m, '12/31 밤: 새로 만든 2027년 「1월」 폴더에(지난 1월 폴더 아님)');
  const early = world({ now: '2026-12-31T23:05:00', files: F => { Y27(F); F.D1.createdTime = '2026-11-02T00:00:00Z'; F.OLD1 = { name: '1월', parents: ['Y25'], dir: 1, createdTime: '2025-01-01T00:00:00Z' }; } }); early.tick(); ok(live(early, '0101 청소표')[0][1].parents[0] === 'D1', '새 해 폴더를 두 달 전에 미리 만들어 둬도 2027년 「1월」(2026 · 2025년 「1월」 아님)');
  const only = world({ now: '2026-12-31T23:05:00', files: F => { Y27(F); delete F.D1; } }); only.tick(); ok(live(only, '0101 청소표')[0][1].parents[0] === 'D12' && MK.readMade(only.marks[0].msg).m, '2027년 「1월」이 없고 2026년 「1월」만 있으면 고르지 않고 12월 폴더 + 알림');
  const feb = world({ now: '2027-01-31T23:05:00', files: F => { Y27(F); F.Y1.name = '0131 청소표'; F.Y1.createdTime = '2027-01-30T18:00:00Z'; F.Y1.parents = ['D1']; F.D2 = { name: '2월', parents: ['Y27'], dir: 1, createdTime: '2026-12-20T00:00:00Z' }; F.D2OLD = { name: '2월', parents: ['Y26'], dir: 1, createdTime: '2026-01-31T00:00:00Z' }; } }); feb.tick(); ok(live(feb, '0201 청소표')[0][1].parents[0] === 'D2', '1/31 밤: 같은 연도 폴더 안 「2월」(지난해 「2월」 아님)');
  const b = world({ now: '2026-12-31T23:05:00', files: Y31 }); b.tick(); ok(live(b, '0101 청소표')[0][1].parents[0] === 'D12' && MK.readMade(b.marks[0].msg).m, '새 달 폴더가 아직 없으면 전날 폴더에 만들고 알림');
  const t = world({ server: (w, x) => x.step === 'make' && !x.try ? { status: 'none' } : null }); t.makeTry(); const f = t.F[t.last];
  ok(f.name === '자동 생성 시험 2026-12-25 버튼 연습' && f.parents[0] === 'TESTD' && live(t, '1225 청소표').length === 1 && !t.marks.length && !t.ops.some(x => /made|makefail/.test(x.step)) && !SECRET.test(t.log.join()), '연습(makeTry): 시험 폴더에만 · 실제 폴더와 OPS 기록에는 아무것도 없음: ' + t.log.slice(-1)[0]);
  // 맞춰 보기(2026-12-25): 전날 표 · 예약표와 견줘 건수 · 호수만. 일부러 어긋난 자료를 넣어 잡는지 본다
  const S2 = { main: { rooms: {} }, annex: { rooms: {} } }, put = (b, no, ...c) => { S2[b].rooms[no] = { cells: Object.fromEntries(c.map(([s, e, txt], i) => ['c' + i, { s: '2026-12-' + s, e: '2026-12-' + e, ids: [['b', no + 'x' + i].join('')], _cm: 'x', txt }])) }; };
  put('main', 1203, [20, 24]); put('main', 208, [25, 27]); put('main', 1204, [20, 29]); put('main', 1507, [20, 24], [25, 28]); put('main', 1306, [20, 29]); put('main', 999, [20, 29]);   // 1507 = 다른 손님으로 바뀜(표는 재실) · 999 = 표에 없음 · 1205 = 예약표에 없음
  put('annex', 310, [20, 24]); put('annex', 307, [24, 24, 'Miss'], [25, 26]); put('annex', 309, [20, 29]); put('annex', 308, [20, 29]); put('annex', 402, [20, 24]);   // 307 = Miss 뒤 입실 → 준비완료 맞음 · 402 = 나가는데 표는 재실
  const v = world({ stays: S2 }); v.makeTry(); const L = v.log.slice(-1)[0]; console.log(L);
  ok(/본관 방 6 .*예약표와 맞음 4 · 다름 1\(1507 나감\/재실청소\) · 표에 빠짐 1\(999\) · 예약표에는 빈방 1\(1205\)/.test(L) && /신관 방 5 .*비번 4\/4 \/ 예약표와 맞음 4 · 다름 1\(402 나감\/재실청소\) · 표에 빠짐 0 · 예약표에는 빈방 0/.test(L), '맞춰 보기: 일부러 넣은 어긋남을 호수로 찾아냄 · Miss는 빈방으로');
  ok(/본관 방 6 .*고정 메모 1\/1/.test(L) && /신관 방 5 .*고정 메모 1\/1/.test(L) && /비번 모르는 방 1\(402\)/.test(L) && !SECRET.test(L), '맞춰 보기: 고정 메모 · 비번 건수, 글과 번호는 적지 않음');
  const nb = world({ stays: null }); nb.makeTry(); ok(/예약표를 못 읽어 견주지 못함/.test(nb.log.slice(-1)[0]), '맞춰 보기: 예약표를 못 읽으면 맞다고 하지 않음');
  const mm = world({ google: (w, u, m) => { if (m === 'post' && /:batchUpdate/.test(u) && !/values:/.test(u)) { const T = w.F[w.last].tabs[A], r = Object.keys(T.v).find(k => k[0] === 'H' && /★고정★/.test(T.v[k])); T.v[r] = '★고정★ 다른 글'; } } }); mm.tick(); ok(mm.marks[0].code === 'verify' && live(mm, '1225 청소표').length === 1, '다시 읽어 고정 메모가 다르면 쓰지 않고 버림'); }

// ---- ⑨ 계속 묵는 방의 연락처(2026-12-25 연습: 계속 묵는 38실이 빈칸) — 같은 손님이 확실할 때만 전날 표 값을 옮기고, 손님이 바뀐 방에는 절대 옮기지 않는다 ----
{ const cell = (s, e, ids, x) => Object.assign({ s: '2026-12-' + s, e: '2026-12-' + e, ids: ids || [], _cm: 'x' }, x), room = (...c) => ({ cells: Object.fromEntries(c.map((v, i) => ['c' + i, v])) });
  // 만들 날 12/25 · 전날 표 12/24. 본관은 모두 전날 재실 + 연락처 있음(208만 객실청소), 오늘은 모두 재실청소
  const T = [   // 호수 · 예약표 · 옮겨야 하나 · 까닭
    [301, room(cell('20', '29')), 1, '같은 칸'],
    [302, room(cell('20', '24', ['n김가', 'p01000000001']), cell('25', '28', ['n박나', 'p01000000002'])), 0, '어제 퇴실 · 오늘 새 손님'],
    [303, room(cell('20', '23', ['n김가']), cell('24', '28', ['n박나'])), 0, '전날 표를 만든 뒤 어제 손님이 바뀜'],
    [304, room(cell('20', '24', ['n김가', 'b1']), cell('25', '28', ['b1'], { ext: true })), 1, '나뉜 칸 · 예약번호 같음'],
    [305, room(cell('20', '24', ['q김가']), cell('25', '28', ['n김가'])), 1, '나뉜 칸 · 이름 같음'],
    [306, room(cell('20', '24', ['n김가']), cell('25', '28', [], { ext: true })), 1, '연장 칸 · 사람 정보 없음(부딪히지 않음)'],
    [307, room(cell('20', '24', ['n김가']), cell('25', '28', ['n박나'], { ext: true })), 0, '연장이라 적혔지만 이름이 다름'],
    [308, room(cell('20', '24', ['n김가']), cell('25', '28')), 0, '나뉜 칸 · 단서 없음'],
    [309, room(cell('20', '23', ['n김가']), cell('24', '24', [], { txt: 'Miss' }), cell('25', '28', ['n김가'])), 0, '사이에 빈 밤'],
    [310, room(cell('20', '24', ['n김가']), cell('24', '28', ['n김가'])), 0, '칸이 겹침'],
    [311, null, 0, '예약표에 없는 방'],
    [208, room(cell('20', '29')), 0, '전날 줄이 객실청소(나간 손님 번호일 수 있음)'],
    [312, room(cell('24', '29', ['n박나'])), 0, '어제 들어온 손님인데 전날 표는 재실'],
    [313, room(cell('20', '29', [], { _cm: '김가짜 010-9999-0313' })), 1, '둘 다 있고 같음'],
    [314, room(cell('20', '29', [], { _cm: '김가짜 010-1111-2222' })), 1, '둘 다 있고 다름 → 전날 표(na/ 규칙)'],
    [315, room(cell('20', '29', [], { _cm: '라인 ID: fakeline5' })), 2, '전날 칸이 "연락처 없음" → 예약표'] ];
  const S = { main: { rooms: Object.fromEntries(T.filter(t => t[1]).map(t => [t[0], t[1]])) }, annex: { rooms: { 308: room(cell('20', '29')), 309: room(cell('20', '29')), 401: room(cell('20', '24', ['n김가']), cell('25', '29', ['n박나'])) } } };
  const files = F => { const t = F.Y1.tabs; [M, A].forEach(k => Object.keys(t[k].v).forEach(c => { if (+c.replace(/\D/g, '') >= 13) delete t[k].v[c]; }));
    T.forEach(([no], i) => Object.assign(t[M].v, { ['F' + (13 + i)]: no, ['H' + (13 + i)]: no === 208 ? '객실청소' : '재실청소', ['M' + (13 + i)]: no === 315 ? '연락처 없음' : '010-9999-0' + no, ['N' + (13 + i)]: '왓츠앱' }));
    [308, 309, 401].forEach((no, i) => Object.assign(t[A].v, { ['D' + (13 + i)]: no, ['E' + (13 + i)]: '1111', ['G' + (13 + i)]: '재실청소', ['L' + (13 + i)]: 'fakeid' + no, ['M' + (13 + i)]: '카톡2' })); };
  const rows = { main: T.map(t => R(t[0], '재실청소')), annex: [308, 309, 401].map(n => R(n, '재실청소')) };
  const w = world({ files, rows, stays: S }); w.tick(); const t = live(w, '1225 청소표').find(([id]) => id !== 'OLD'), m = t && t[1].tabs[M], a = t && t[1].tabs[A];
  ok(!!m, '⑨ 만들어짐', JSON.stringify(w.marks));
  if (m) { T.forEach(([no, , want, why]) => { const r = rowOf(m, no, 'main'), got = (m.v['M' + r] || '') + '|' + (m.v['N' + r] || ''), exp = want === 1 ? '010-9999-0' + no + '|왓츠앱' : want === 2 ? 'fakeline5|라인' : '|'; ok(r && got === exp, `⑨ ${no} ${want === 1 ? '전날 연락처를 옮김' : want === 2 ? '예약표에서' : '옮기지 않고 비움'} — ${why}`, got); });
    const ax = n => { const r = rowOf(a, n, 'annex'); return (a.v['L' + r] || '') + '|' + (a.v['M' + r] || ''); };
    ok(ax(308) === 'fakeid308|카톡2' && ax(309) === 'fakeid309|카톡2' && ax(401) === '|' && a.bg['M' + rowOf(a, 308, 'annex')], '⑨ 신관: 전날 "카톡2" 그대로(2가 두 번 붙지 않음) + 색, 바뀐 손님은 빈칸', [308, 309, 401].map(ax).join(' '));
    ok(rowOf(m, 315, 'main') === 13, '⑨ 본관 줄 순서(192)는 옮긴 연락수단까지 본 뒤 정함(라인 → 왓츠앱 → 빈칸)');
    ok(!/010-|fakeid|fakeline|왓츠앱|카톡/.test(JSON.stringify(w.ops)) && !/010-|fakeid|fakeline/.test(w.log.join()), '⑨ 서버로 보낸 것 · 로그에 연락처 · 연락수단 없음');
    const k = MK.readMade(w.marks[0].msg).k; ok(k.n === 10 && k.rooms.includes('302') && k.rooms.includes('401'), '⑨ OPS에는 연락처가 빈 방의 호수만', JSON.stringify(k)); }
  const y = world({ files, rows, stays: S }); y.makeTry(); const L = y.log.slice(-1)[0];
  ok(/연락처 빈 재실 10실 \/ 19\(그중 전날 표에 있던 방 9\(/.test(L) && /전날 표에서 옮김 8 · 옮긴 것이 예약표와 다름 1\(314\)/.test(L) && !SECRET.test(L), '⑨ 맞춰 보기: 빈 방 · 그중 전날 표에 있던 방 · 예약표와 다른 방을 건수와 호수로', L.split('\n').find(x => /연락처 빈 재실/.test(x)));
  const n0 = world({ files, rows, stays: null }); n0.tick(); const m0 = live(n0, '1225 청소표').find(([id]) => id !== 'OLD')[1].tabs[M]; ok(!Object.keys(m0.v).some(c => /^[MN]\d+$/.test(c) && +c.slice(1) >= 13) && MK.readMade(n0.marks[0].msg).c, '⑨ 예약표를 못 읽으면 같은 손님인지 모르므로 모두 비우고 알림');
  const yr = world({ files, rows, stays: Object.assign({ old: { main: { rooms: { 301: room(cell('20', '24', ['n김가'])), 302: room(cell('20', '24', ['n김가'])) } }, annex: { rooms: {} } } }, { main: { rooms: { 301: room(cell('25', '29', ['n김가'])), 302: room(cell('25', '29', ['n박나'])) } }, annex: { rooms: {} } }) }); yr.tick(); const my = live(yr, '1225 청소표').find(([id]) => id !== 'OLD')[1].tabs[M];
  ok(my.v['M' + rowOf(my, 301, 'main')] === '010-9999-0301' && !my.v['M' + rowOf(my, 302, 'main')], '⑨ 새해 예약표로 바뀌는 날: 어젯밤은 지난해 예약표에서 찾아 이름이 같을 때만 옮김');
  const vf = world({ files, rows, stays: S, google: (x, u, me) => { if (me === 'post' && /:batchUpdate/.test(u) && !/values:/.test(u)) { const v = x.F[x.last].tabs[M].v, c = Object.keys(v).find(q => q[0] === 'M' && /010-/.test(v[q])); v[c] = '010-9999-9999'; } } }); vf.tick(); ok(vf.marks[0].code === 'verify', '⑨ 다시 읽어 연락처가 다른 호수에 있으면 쓰지 않고 버림', JSON.stringify(vf.marks)); }

// ---- ⑩ 서식 · 줄 높이(2026-12-26 대표 "숫자 위치 당일 옆에 청소기준 자리 랑 사이즈 안맞는거"): 전날 빈칸이던 칸의 작은 글자 · 혼자 높은 줄이 새 줄에 남지 않는다 ----
{ const g = (size, al, ex) => Object.assign({ horizontalAlignment: al, verticalAlignment: 'MIDDLE', textFormat: { fontSize: size, bold: true, fontFamily: 'Calibri' } }, ex);
  const files = F => { const m = F.Y1.tabs[M], a = F.Y1.tabs[A]; m.f = {}; a.f = {}; m.h = { 15: 66 }; a.h = { 14: 66, 17: 40 };
    for (let r = 13; r <= 17; r++) { 'BCDEFGH'.split('').forEach(L => { m.f[L + r] = g(14, 'CENTER'); }); m.f['I' + r] = g(14, 'LEFT', { wrapStrategy: 'WRAP' }); 'BCDEFG'.split('').forEach(L => { a.f[L + r] = g(14, 'CENTER'); }); a.f['H' + r] = g(14, 'LEFT'); a.f['K' + r] = r === 13 ? g(9, 'RIGHT') : {}; }
    m.f.C14 = { verticalAlignment: 'MIDDLE', textFormat: { fontFamily: 'Arial' } }; m.f.C16 = { textFormat: { fontFamily: 'Arial' } }; a.f.H15 = { textFormat: { fontSize: 14, bold: true } }; ['O13', 'O14', 'O15'].forEach(k => { m.f[k] = g(14, 'CENTER'); }); ['O16', 'O17'].forEach(k => { m.f[k] = g(14, 'LEFT'); }); };
  const w = world({ files }), y0 = JSON.stringify(w.F.Y1); w.tick(); const t = live(w, '1225 청소표').find(([id]) => id !== 'OLD')[1].tabs, m = t[M], a = t[A], all = (T, L, n) => Array.from({ length: n }, (_, i) => T.f[L + (13 + i)]);
  ok('BCDEFGH'.split('').every(L => all(m, L, 6).every(f => f && f.textFormat.fontSize === 14 && f.horizontalAlignment === 'CENTER' && f.textFormat.bold && f.textFormat.fontFamily === 'Calibri')), '⑩ 본관 B~H: 만든 줄 모두 글자 14 · 가운데(전날 빈칸이던 청소기준 자리 · 전날보다 늘어난 줄 포함)', JSON.stringify(all(m, 'C', 6)));
  ok(all(m, 'I', 6).every(f => f.horizontalAlignment === 'LEFT' && f.wrapStrategy === 'WRAP') && all(m, 'O', 6).every(f => f.horizontalAlignment === 'CENTER') && all(a, 'H', 5).every(f => f.horizontalAlignment === 'LEFT'), '⑩ 메모 = 왼쪽 · 줄바꿈, 섞여 있던 발송확인 = 많은 쪽 하나로, 신관 비고도');
  ok(all(a, 'K', 5).every(f => !f || (!f.horizontalAlignment && !f.verticalAlignment && !Object.keys(f.textFormat || {}).length)), '⑩ 한 줄만 정해 둔 칸은 모두 기본 서식으로(혼자 다른 크기가 남지도 번지지도 않음)', JSON.stringify(all(a, 'K', 5)));
  ok(!Object.keys(m.h).length && !Object.keys(a.h).length, '⑩ 혼자 높던 줄은 내용에 맞춤으로 되돌림', JSON.stringify([m.h, a.h]));
  ok(JSON.stringify(w.F.Y1) === y0 && w.writes.every(x => !/spreadsheets\/Y1/.test(x)), '⑩ 전날 표의 서식 · 높이는 그대로(읽기만)');
  const y = world({ files }); y.makeTry(); ok(/서식 어긋난 칸 0 · 전날 혼자 높던 줄 3\(내용에 맞춤 200\) · 지금 높이 다른 줄 0/.test(y.log.slice(-1)[0]), '⑩ 맞춰 보기: 다시 읽어 서식 어긋난 칸 · 높이 다른 줄을 셈', y.log.slice(-1)[0].split('\n').slice(-2)[0]);
  const ff = world({ files, fitFail: 1 }); ff.makeTry(); ok(/내용에 맞춤 400\) · 지금 높이 다른 줄 3\(본관 15행 66px, 신관 14행 66px, 신관 17행 40px\)/.test(ff.log.slice(-1)[0]), '⑩ 높이 맞춤이 거절돼도 표는 만들고, 남은 줄을 알림', ff.log.slice(-1)[0].split('\n').slice(-2)[0]);
  const nf = world({ files, fmtFail: 1 }); ok(/만듦\(.*서식 못 맞춤/.test(nf.tick()) && live(nf, '1225 청소표').length === 2, '⑩ 서식을 못 읽어도 표는 만들고 "서식 못 맞춤"을 남김'); }

// 신관 담당 칸(12/26 실제: 137줄 중 33줄만 14 굵게, 나머지는 기본 10) — 정해 둔 줄이 넷 중 하나가 안 돼도 하나로 맞춤
{ const files = F => { const a = F.Y1.tabs[A]; a.f = {}; for (let i = 0; i < 20; i++) { a.v['D' + (13 + i)] = 301 + i; a.v['G' + (13 + i)] = '재실청소'; a.f['J' + (13 + i)] = i % 5 ? { verticalAlignment: 'BOTTOM', textFormat: { fontFamily: 'Arial' } } : { horizontalAlignment: 'CENTER', verticalAlignment: 'MIDDLE', textFormat: { fontSize: 14, bold: true, fontFamily: 'Calibri' } }; } };
  const w = world({ files }); w.makeTry(); const a = w.F[w.last].tabs[A], f = [13, 14, 15, 16, 17].map(r => { const z = a.f['J' + r], x = z.textFormat || {}; return [x.fontSize, x.bold, x.fontFamily, z.horizontalAlignment, z.verticalAlignment].join(' '); });
  ok(f.every(x => x === '14 true Calibri CENTER MIDDLE') && /서식 어긋난 칸 0/.test(w.log.slice(-1)[0]), '⑩ 20줄 중 4줄만 크기를 정해 둔 칸도 14 · 굵게 하나로', f.join(' / ')); }
// 확인 기능이 모든 칸을 셈(12/26: 드문 서식 칸은 세지 않아 "0"으로 나왔음) — 지우기가 듣지 않은 것처럼 만들어 신관 K칸 1을 보고하는지
{ const files = F => { F.Y1.tabs[A].f = { K13: { textFormat: { fontSize: 9 } } }; F.Y1.tabs[A].h = { 14: 66 }; }, w = world({ files, google: (x, u, me, bd) => { if (me === 'post' && /:batchUpdate/.test(u) && /autoResize/.test(JSON.stringify(bd))) x.F[x.last].tabs[A].f.K13 = { textFormat: { fontSize: 9 } }; } });
  w.makeTry(); ok(/서식 어긋난 칸 신관 K칸 1 ·/.test(w.log.slice(-1)[0]), '⑩ 맞춰 보기: 드물게 정해 둔 칸도 셈', w.log.slice(-1)[0].split('\n').slice(-2)[0]); }
// 연락수단 색 = 화면 · na/와 같은 표(12/26 「트립」 한 칸이 색 없이 나옴)
{ const hex = c => '#' + [c.red, c.green, c.blue].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase(), tb = f => eval('(' + /const CONTACT_BG = (\{[^}]*\})/.exec(fs.readFileSync(path.join(ROOT, f), 'utf8'))[1] + ')');
  const mine = Object.fromEntries(Object.entries(world().PAINT.via).map(([k, c]) => [k, hex(c)])), so = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
  ok(so(mine) === so(tb('web/ct-make.js')) && so(mine) === so(tb('na/index.html')), '연락수단 색표가 화면 · na/와 같음(트립 · 익스피디아 · 부킹 · 에어비엔비 · 이메일 포함)', so(mine)); }

// ---- ⑫ 만들기 직전에 전날 표를 한 번 더 OPS로(2026-12-26: 마지막 정시 연동 21시대 뒤에 적은 전체재실 「완료」가 빠짐) ----
{ const RG = { head: ["'청소표(본관)'!A12:R12"], data: ["'청소표(본관)'!F13:J17"] }, need = (w, b) => b.step === 'file' ? { status: 'need', fileId: b.files[0].id, ranges: RG } : b.step === 'data' ? { status: 'ok' } : null, made = w => w.marks.length === 1 && w.marks[0].status === 'made' && live(w, '1225 청소표').length === 2, late = w => MK.readMade(w.marks[0].msg).r;
  const get = (w, u) => /values:batchGet/.test(u) && /F13:J17/.test(u) ? [200, { valueRanges: [{ values: [['호수']] }, { values: [[1203, 'x']] }] }] : null;
  const w = world({ server: need, google: get }), y0 = JSON.stringify(w.F.Y1), line = w.tick(), st = w.ops.map(b => b.step).join();
  ok(st === 'makeq,file,data,make,made' && w.ops[1].files.length === 1 && w.ops[1].files[0].id === 'Y1' && w.ops[2].values.length === 2 && made(w) && !late(w) && /전날 표 다시 읽음/.test(line) && JSON.stringify(w.F.Y1) === y0, '⑫ 순서: 묻기 → 전날 표 보내기(서버가 정한 칸만) → 만들기. 전날 표는 그대로', st + ' ' + line);
  const nc = world(); nc.tick(); ok(nc.ops.map(b => b.step).join() === 'makeq,file,make,made' && !late(nc), '⑫ 마지막 연동 뒤 바뀐 것이 없으면 서버에 한 번만 더 물음(시트를 읽지 않음)');
  [['구글이 읽기를 거절', { server: need, google: (x, u) => /values:batchGet/.test(u) && /F13:J17/.test(u) ? [500, { error: {} }] : null }], ['서버가 반영을 거절', { server: (x, b) => b.step === 'file' ? { status: 'fail', code: 'shrunk' } : null }], ['서버 오류 500', { server: (x, b) => b.step === 'file' ? { code: 500 } : null }]].forEach(([nm, o]) => { const f = world(o), l = f.tick();
    ok(made(f) && late(f) && /다시 못 읽음/.test(l) && !f.ops.some(b => b.step === 'fail'), `⑫ ${nm} → 마지막 연동 값으로 만들고 표시(연동 실패로는 알리지 않음)`, l + JSON.stringify(f.marks)); });
  const CORE = require(path.join(ROOT, 'supabase/functions/_shared/clean-sync-core.js')), pick = t => CORE.pickFile([{ id: 'Y1', name: '1224 청소표', createdTime: '2026-12-23T18:16:00Z' }], K(t));
  ok(pick('2026-12-24T23:05:00').ok && pick('2026-12-25T00:35:00').ok && !pick('2026-12-25T03:05:00').ok, '⑫ 서버(clean-sync-core)는 02시까지 전날 표를 받음 — 그 뒤에는 보내지 않음');
  const early = world({ now: '2026-12-25T00:35:00' }); early.tick(); ok(early.ops.some(b => b.step === 'file') && made(early), '⑫ 00:35에 누름 → 다시 읽음');
  const n3 = world({ now: '2026-12-25T03:05:00', google: (x, u) => null }); n3.tick(); ok(!n3.ops.some(b => b.step === 'file') && made(n3) && !late(n3), '⑫ 03:05에 누름 → 서버를 헛부르지 않음(연동 실패 경고 없음)');
  const n4 = world({ now: '2026-12-25T03:05:00', files: F => { F.Y1.modifiedTime = '2026-12-24T17:30:00Z'; } }); n4.tick(); ok(made(n4) && late(n4), '⑫ 02:30에 고친 표를 03:05에 → 만들고 "다시 못 읽음" 표시');
  const tr = world({ server: need, google: get }); tr.makeTry(); ok(tr.ops.some(b => b.step === 'data') && /전날 표 다시 읽음/.test(tr.log.slice(-1)[0]) && !tr.marks.length, '⑫ 연습(makeTry)도 같은 길로 확인'); }

// ---- ⑪ 연락처 해석 = 야간 검수 na/(결정 446). 규칙 글이 원본과 글자까지 같고, 여러 꼴의 메모에서 na/와 같은 결과 ----
{ const sdb = fs.readFileSync(path.join(ROOT, 'js/settle/sdb.js'), 'utf8'), na = fs.readFileSync(path.join(ROOT, 'na/index.html'), 'utf8'), re = (t, n) => (new RegExp('^(?:const|var) ' + n + ' = (/.*);$', 'm').exec(t) || [])[1];
  ok([['CHANNEL_RE', 'NA_CHANNEL_'], ['MSG_RE', 'NA_MSG_'], ['MSG_KO_RE', 'NA_MSG_KO_']].every(([a, b]) => re(sdb, a) && re(sdb, a) === re(src, b)) && re(na, 'MSG_ID_RE') === re(src, 'NA_MSG_ID_'), '⑪ 규칙 글 4개가 원본(sdb.js · na/index.html)과 같음');
  require(path.join(ROOT, 'js/settle/sdb.js')); const X = OPS.Settle.sdb.extractGuest, ID = eval(re(na, 'MSG_ID_RE')), STD = { whatsapp: '왓츠앱', 와츠앱: '왓츠앱', 왓츠업: '왓츠앱', wechat: '위챗', line: '라인', 카카오톡: '카톡', 카카오: '카톡', kakaotalk: '카톡', kakao: '카톡', telegram: '텔레그램' };
  const naOf = cm => { const g = X(cm); if (g.phone) return [g.phone, '문자']; const q = g.messenger && ID.exec(g.messenger); return q ? [q[2].trim(), STD[q[1].toLowerCase().replace(/\s/g, '')] || q[1]] : ['', '']; };
  const api = world().api11, tail = '\n아고다 - 직원\n1800000101\n투숙객 이름 : FAKE GUEST';
  const T = [['라인2-あいう', 'あいう', '라인'], ['라인: 漢', '漢', '라인'], ['위챗2-漢漢漢', '漢漢漢', '위챗'], ['Wechat2:fakewx999', 'fakewx999', '위챗'], ['카톡2:홍길', '홍길', '카톡'], ['카톡:ab', 'ab', '카톡'], ['라인2-fake name', 'fake name', '라인'], ['왓츠앱-+1 (999) 999-0000', '+1 (999) 999-0000', '왓츠앱'], ['+81 90 9999 0000\n왓츠앱2: Fake One', 'Fake One', '왓츠앱'], ['010-9999-0000\n카톡: 가짜', '010-9999-0000', '문자'], ['라인: .', '', ''], ['카톡: 없음', '', ''], ['위챗2:', '', ''], ['4111 1111 1111 1111', '', ''], ['메모만 있음', '', '']];
  T.forEach(([t, v, k]) => { const a = api.naContact_(t + tail), b = naOf(t + tail); ok(a.join('|') === v + '|' + k && a.join('|') === b.join('|'), `⑪ "${t.split('\n').join(' ⏎ ')}" → ${v ? k + ' · ' + v : '빈칸'} (na/와 같음)`, JSON.stringify([a, b])); });
  ok(api.makeContact_('라인 ID: fakeline1' + tail).join() === 'fakeline1,라인' && api.makeContact_('+81 90 9999 0000' + tail).join() === '+819099990000,문자', '⑪ "ID:" 글자는 떼고, 메신저도 한국 번호도 없으면 해외 번호(446)'); }

// ---- ④ 규칙 사본이 화면과 같은지 · 서버 엔진 ----
{ const W = world(), memos = ['', '11:00~13:00', '★고정메모★\n수건만', 'x\n*청소고정 매일\n12:00', '[고정] a\n오늘만', '고정★ b\n12/3 c', '<고정>\n14시 ~', '<고정>\n매일 14시 ~'];
  ok(memos.every(m => W.fixedOf_(m) === OPS.CtMake.fixedOf(m) && W.fixedSusp_(OPS.CtMake.fixedOf(m)) === (OPS.SeochoCT.fixedSusp(OPS.CtMake.fixedOf(m)).length > 0)), '고정 메모 규칙(표시 · 한 번짜리로 보이는 줄) = 화면과 같음');
  const P = { buildings: [{ id: 'B1', name: '본관' }, { id: 'B2', name: '신관' }], rooms: { 'B1-201': { b: 'B1', no: 201 }, 'B2-201': { b: 'B2', no: 201 }, 'B2-301': { b: 'B2', no: 301 } } };
  ok(JSON.stringify(MK.doneOf({ main: ['201', '999'], annex: ['301'] }, P, true)) === '{"B1":{"B1-201":1},"B2":{"B2-301":1}}' && MK.doneOf({ main: ['201'] }, P, false) === undefined, '완료 호수 → 객실 id(동 구분, 없는 방 버림, 다른 파일이면 안 씀)');
  const many = Array.from({ length: 137 }, (_, i) => String(300 + i)), s = MK.madeMsg('f'.repeat(44), { p: many, o: ['201', 'x', '<b>'], c: 1 }), r = MK.readMade(s);
  ok(s.length <= 300 && r.p.n === 137 && r.p.rooms.length > 20 && r.o.rooms.join() === '201' && r.c, '알림 글은 300자 안: 호수를 줄여도 개수(137)는 그대로, 호수 꼴이 아닌 것은 버림');
  ok(MK.madeMsg('짧음', {}) === '' && MK.readMade('예전 글') === null && MK.readMade('{"f":"javascript:1"}') === null, '파일 id 꼴이 아니면 링크를 만들지 않음'); }
console.log(fail ? `청소표 만들기 버튼 시험: 실패 ${fail}건` : '청소표 만들기 버튼 시험: 통과'); process.exit(fail ? 1 : 0);
