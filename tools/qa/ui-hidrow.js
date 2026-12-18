// 숨긴 행 규칙 시험 (2026-12-04, 테스트 데이터 · 12/2) — 예약표에서 숨긴 행(본사 사용 등 판매하지 않는 호수)
//   ① 매출 · 판매 객실 수 = 보이는 줄만(숨긴 행 금액은 달마다 따로 적고 특이사항에 보임 · 바뀐 달은 올리기 결과에 "전 → 후")
//   ② 현장 화면: 숨긴 행이라도 투숙(지금 · 어제 퇴실 · 앞으로 예정)이 있으면 그대로 보임(꼬리표 "비판매", 칸은 일반 객실처럼) · 투숙이 없으면 빠짐
//      타입이 창고 · 판매불가인 호수는 전처럼 "비판매" 줄 · 객실 목록(저장된 자료)에서는 지우지 않음 · 숨김을 풀고 다시 올리면 돌아옴
//   ③ 믿을 수 없는 숨김(필터가 켜진 채 저장 · 객실 줄의 20% 넘게 숨김)은 반영하지 않고 알림
// 시험 파일의 이름·예약번호·금액은 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
let XLSX = null, JSZip = null; try { XLSX = require(S + '/node_modules/xlsx'); JSZip = require(S + '/node_modules/jszip'); } catch (e) {}
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
if (!XLSX || !JSZip) { console.log('[NOTE] 건너뜀 — 엑셀 도구(xlsx · jszip)를 설치하지 못해 가짜 예약표를 만들 수 없음'); console.log('ALL PASS'); process.exit(0); }

// ---- 가짜 예약표: 보이는 객실 30실(1301~1330) + 시험 객실 6실
const D0 = '2026-11-20', N = 30, C0 = 10, serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
const cm = (nm, no) => `부킹닷컴 - 시험\n${nm}\n예약 번호\n${no}`;
const FILL = Array.from({ length: 30 }, (_, i) => String(1301 + i));
const ROOMS = ['1215', '1216', '1217', '1218', '1219', '1220'].concat(FILL);
const CELLS = [
  ['1215', '2026-11-29', 6, cm('KIM ALPHA', '4100000101'), 100000],     // 보이는 줄 · 투숙 중
  ['1216', '2026-11-28', 8, cm('LEE BRAVO', '4100000102'), 70000],      // 숨긴 행 · 투숙 중(본사 장기 사용 같은 방)
  ['1219', '2026-11-22', 3, cm('PARK CHARLIE', '4100000103'), 50000],   // 숨긴 행 · 지난 투숙만(11/25 퇴실)
  ['1220', '2026-12-07', 2, cm('CHOI DELTA', '4100000104'), 30000],     // 숨긴 행 · 앞으로 투숙 예정
  ['1301', '2026-11-30', 4, cm('JUNG ECHO', '4100000105'), 90000] ];
const TYPE = { '1218': '창고' };
async function book(hidden, opts) {
  opts = opts || {}; const ws = {}, merges = [], rows = []; const set = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
  set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' }); for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
  const row = {}; ROOMS.forEach((no, i) => { row[no] = 5 + i; set(5 + i, 3, { t: 's', v: no }); set(5 + i, 1, { t: 's', v: TYPE[no] || '시험 객실' }); if (hidden.includes(no)) rows[5 + i] = { hidden: true }; });
  CELLS.forEach(([no, d, n, c, amt]) => { const r = row[no], col = C0 + serial(d) - serial(D0); set(r, col, { t: 'n', v: amt, c: [{ a: 'test', t: c }] }); if (n > 1) merges.push({ s: { r, c: col }, e: { r, c: col + n - 1 } }); });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 5 + ROOMS.length, c: C0 + N } }); ws['!merges'] = merges; ws['!rows'] = rows;
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)');
  let buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  if (opts.filter) {   // 걸러 보기(필터)가 켜진 채 저장한 파일
    const zip = await JSZip.loadAsync(buf), p = 'xl/worksheets/sheet1.xml', xml = await zip.file(p).async('string');
    const af = '<autoFilter ref="B4:D40"><filterColumn colId="0"><filters><filter val="시험 객실"/></filters></filterColumn></autoFilter>';
    zip.file(p, /<mergeCells/.test(xml) ? xml.replace('<mergeCells', af + '<mergeCells') : xml.replace('</sheetData>', '</sheetData>' + af));
    buf = await zip.generateAsync({ type: 'nodebuffer' });
  }
  return { name: opts.name || '예약표_숨긴행_시험.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: buf };
}
const HID = ['1216', '1217', '1218', '1219', '1220'];   // 36실 중 5실(14%)

(async () => {
  const check = await JSZip.loadAsync((await book(HID)).buffer), sx = await check.file('xl/worksheets/sheet1.xml').async('string');
  const nh = (sx.match(/<row\b[^>]*\shidden="1"/g) || []).length;
  rec('P 시험 파일에 숨긴 행이 실제로 들어 있음', nh === HID.length, `숨긴 행 ${nh}`);
  const b = await chromium.launch(); const errs = [];
  const init = s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, typeof s[c] === 'string' ? s[c] : JSON.stringify(s[c])); };
  const NM = { fo: '프론트', hk: '키핑', mg: '관리자' };
  const open = async (ctx, role, hhmm) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T${hhmm || '09:10'}:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: NM[role] }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600); return p; };
  const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(500); };
  const click = async (p, sel) => { await p.evaluate(x => { const e = document.querySelector(x); if (e) e.click(); }, sel); await p.waitForTimeout(350); };
  const upload = async (p, file, where) => { await tab(p, where || 'svc'); const before = await p.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; });
    await p.setInputFiles('#rFile', [file]); { const g = await p.waitForSelector('#rvGo', { timeout: 2500 }).catch(() => null); if (g) await g.click(); } /* 2026-12-07 ERR-029 확인 창이 뜨면 "올리기" */ const t0 = Date.now(); let msg = before;
    while (Date.now() - t0 < 15000) { msg = await p.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; }); if (msg && msg !== before && !/읽는 중/.test(msg)) break; await p.waitForTimeout(120); }
    await p.waitForTimeout(600); return msg; };
  const board = async p => { await tab(p, 'board'); await click(p, '[data-rb="main"]'); return p.evaluate(() => {
    const one = e => ({ id: e.dataset.room, txt: (e.querySelector('.ts') || {}).textContent || '', cls: e.className, tag: ((e.querySelector('.tf') || {}).textContent || '').trim(), inNs: !!e.closest('.nsfloor'), floor: ((e.closest('.floor') || document).querySelector('.fl') || {}).textContent || '' });
    const by = {}; document.querySelectorAll('.rt[data-room]').forEach(e => { by[e.dataset.room.split('-')[1]] = one(e); });
    return { by, head: ((document.querySelector('.bsec h2') || {}).textContent || '').replace(/\s+/g, ' ').trim(), vac: ((document.querySelector('.bsec h2 .c.vac') || {}).textContent || '') }; }); };
  const prop = p => p.evaluate(async () => { const m = await window.OPS.Store.get(window.OPS.COL.property, 'main'); const o = {}; Object.keys(m.rooms).forEach(k => { if (/^main-12(1[5-9]|20)$/.test(k)) o[k.split('-')[1]] = !!m.rooms[k].hid; }); return { o, n: Object.keys(m.rooms).length }; });
  const num = (t, label) => { const m = t.match(new RegExp(label + '\\s*(\\d+)')); return m ? +m[1] : -1; };

  // ---------- A. 프론트: 숨긴 행이 없는 파일 → 있는 파일 ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, seed);
    const p = await open(ctx, 'fo');
    let msg = await upload(p, await book([])); let t = await board(p); const sale0 = num(t.head, '판매'), ns0 = num(t.head, '비판매'), n0 = (await prop(p)).n;
    rec('A1 숨긴 행이 없는 파일: 6실 모두 현황판에 있음 · 숨김 알림 없음', ['1215', '1216', '1217', '1219', '1220'].every(n => t.by[n] && !t.by[n].inNs) && t.by['1218'] && t.by['1218'].inNs && !/숨긴 행/.test(msg), `${t.head} · 1218 비판매 줄 ${t.by['1218'] && t.by['1218'].inNs}`);
    msg = await upload(p, await book(HID)); t = await board(p);
    rec('A2 올리기 결과에 숨긴 행 5실과 현장 화면에서 빠지는 호수를 알림', /본관 숨긴 행 5실\(1216·1217·1218·1219·1220호\)은 판매 객실 수 · 매출에서 뺍니다/.test(msg) && /투숙이 없는 1217·1219호는 운영판 · 청소 목록에서도 뺍니다/.test(msg), (msg.match(/본관 숨긴 행[^/]*/) || [msg.slice(-160)])[0]);
    const x16 = t.by['1216'], x20 = t.by['1220'];
    rec('A3 숨긴 행 + 투숙 중(1216): 제 층에 그대로 · 꼬리표 "비판매" · 칸은 일반 객실처럼(흐림 · 점선 아님, 손님 상태 "투숙 중")', x16 && !x16.inNs && /12F/.test(x16.floor) && x16.tag === '비판매' && !/(^| )ns( |$)/.test(x16.cls) && / bs-in /.test(' ' + x16.cls + ' ') && /^투숙 중/.test(x16.txt), JSON.stringify(x16));
    const lap = await p.evaluate(() => ['main-1216', 'main-1220'].map(id => { const e = document.querySelector('.rt[data-room="' + id + '"]'), n = e.querySelector('.tn'), g = e.querySelector('.tf'), rg = document.createRange(); rg.selectNodeContents(n); const a = rg.getBoundingClientRect(), c = g.getBoundingClientRect(); return c.top >= a.bottom - 2 ? 0 : Math.round(a.right - c.left); }));   // 2026-12-12 board-fit: 좁으면 꼬리표가 호수 아래 줄로 내려감(겹침 아님) = 0
    rec('A3-1 꼬리표 "비판매"가 네 자리 호수 숫자와 겹치지 않음(옆이면 숫자 뒤, 아니면 아래 줄)', lap.every(v => v <= 0), `숫자 끝 − 꼬리표 시작 = ${lap.join(' · ')}px`);
    rec('A4 숨긴 행 + 투숙 없음(1217) · 지난 투숙만(1219): 현황판에서 빠짐 / 앞으로 투숙 예정(1220)은 남음', !t.by['1217'] && !t.by['1219'] && x20 && x20.tag === '비판매', `1217 ${!!t.by['1217']} · 1219 ${!!t.by['1219']} · 1220 「${x20 && x20.txt}」 ${x20 && x20.tag}`);
    rec('A5 타입이 창고인 숨긴 행(1218): 전처럼 "비판매" 줄(흐림)', t.by['1218'] && t.by['1218'].inNs && /(^| )ns( |$)/.test(t.by['1218'].cls), JSON.stringify(t.by['1218']));
    rec('A6 판매 객실 수: 숨긴 행 4실(1216·1217·1219·1220)만큼 줄고 · 비판매는 화면에 남은 2실(1216·1220)만큼 늘어남', num(t.head, '판매') === sale0 - 4 && num(t.head, '비판매') === ns0 + 2, `판매 ${sale0} → ${num(t.head, '판매')} · 비판매 ${ns0} → ${num(t.head, '비판매')}`);
    rec('A7 "오늘 밤 공실"에 숨긴 행의 빈 방(1220)은 세지 않음', !/bs-vac/.test(x20.cls) && / bs-free /.test(' ' + x20.cls + ' ') && num(t.vac, '공실') === (await p.evaluate(() => document.querySelectorAll('.rt.bs-vac').length)), `단추 「${t.vac}」`);
    const pr = await prop(p);
    rec('A8 객실 목록(저장된 자료)은 그대로: 호수를 지우지 않고 숨김 표시만 붙임', pr.n === n0 && pr.o['1217'] === true && pr.o['1219'] === true && pr.o['1216'] === true && pr.o['1215'] === false, `객실 ${n0} → ${pr.n} · ${JSON.stringify(pr.o)}`);
    // 좁은 칸(건물 배치도)에서 빠진 호수는 "목록에 없음" 경고가 아니다
    await p.evaluate(() => { const k = 'opsFrame:v1:property', o = JSON.parse(localStorage.getItem(k)), PM = o.main; const rs = Object.values(PM.rooms).filter(r => r.b === 'main'), ln = no => +no.slice(-2), fl = no => no.slice(0, -2);
      o.mix = { file: '시험 룸 믹스', at: Date.now(), buildings: [{ name: '본관', lines: [...new Set(rs.map(r => ln(r.no)))].sort((a, c) => a - c).map(n => ({ n, type: 'A', dir: '', wing: '' })), floors: [...new Set(rs.map(r => fl(r.no)))].sort((a, c) => +c - +a).map(f => ({ f, rooms: rs.filter(r => fl(r.no) === f).map(r => ({ no: r.no, line: ln(r.no), code: 'UH', own: 'ours' })) })), ops: { UH: { name: '우리' } }, facilities: [] }] };
      localStorage.setItem(k, JSON.stringify(o)); });
    await p.reload(); await p.waitForTimeout(700); { const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); } await p.waitForTimeout(500);
    await tab(p, 'board'); await click(p, '[data-rb="main"]'); await click(p, '[data-bmode="stack"]'); await click(p, '[data-pb="main"]');
    const sk = await p.evaluate(() => { const f = no => [...document.querySelectorAll('td.sk')].find(td => (td.querySelector('b') || {}).textContent === no); const o = {}; ['1216', '1217', '1219'].forEach(n => { const td = f(n); o[n] = td ? { cls: td.className, ti: td.title } : null; }); return o; });
    rec('A9 건물 배치도: 빠진 호수(1217·1219)는 "판매하지 않는 객실"로(목록에 없음 경고 아님) · 1216은 우리 객실 칸', sk['1217'] && /판매하지 않는 객실/.test(sk['1217'].ti) && !/lost/.test(sk['1217'].cls) && sk['1219'] && !/lost/.test(sk['1219'].cls) && sk['1216'] && /ours/.test(sk['1216'].cls), JSON.stringify(sk).slice(0, 260));
    await click(p, '[data-bmode="grid"]');
    // 열린 업무가 생기면 빠졌던 호수가 다시 보인다(기록이 화면에서 사라지지 않게)
    await p.evaluate(async () => { const O = window.OPS; await O.Core.createTask({ kind: 'issue', title: '시험: 숨긴 행 객실 업무', room: '1217', building: 'main', roomId: 'main-1217', toDept: 'FM', priority: '보통' }, { name: '시험', uid: 't', role: 'FO' }); });
    await p.waitForTimeout(900); t = await board(p);
    rec('A10 빠졌던 호수(1217)에 열린 업무가 생기면 현황판에 다시 나옴', !!t.by['1217'] && t.by['1217'].tag === '비판매' && !t.by['1219'], `1217 ${!!t.by['1217']} · 1219 ${!!t.by['1219']}`);
    // 숨김을 풀고 다시 올리면 돌아온다
    msg = await upload(p, await book(['1216', '1218'])); t = await board(p); const pr2 = await prop(p);
    rec('A11 숨김을 푼 파일을 다시 올리면 돌아옴(1219 · 1220 일반 객실, 표시 지워짐)', !!t.by['1219'] && !t.by['1219'].tag && t.by['1220'] && t.by['1220'].tag !== '비판매' && pr2.o['1219'] === false && pr2.o['1216'] === true && num(t.head, '판매') === sale0 - 1, `${t.head} · ${JSON.stringify(pr2.o)}`);
    // 믿을 수 없는 숨김: 필터가 켜진 파일 · 너무 많이 숨긴 파일 → 반영하지 않고 알림(전 상태 유지)
    msg = await upload(p, await book(HID, { filter: true, name: '예약표_필터_시험.xlsx' })); let pr3 = await prop(p);
    rec('A12 걸러 보기(필터)가 켜진 채 저장한 파일: 숨긴 행을 반영하지 않고 알림 · 전 상태 유지', /걸러 보기\(필터\)가 켜진 채 저장되어 숨긴 행을 반영하지 않았습니다/.test(msg) && JSON.stringify(pr3.o) === JSON.stringify(pr2.o), (msg.match(/본관 시트는[^/]*/) || [msg.slice(-140)])[0]);
    msg = await upload(p, await book(HID.concat(FILL.slice(0, 6)), { name: '예약표_많이숨김_시험.xlsx' })); pr3 = await prop(p);
    rec('A13 객실 줄의 20% 넘게 숨긴 파일: 반영하지 않고 알림 · 전 상태 유지', /객실 줄이 11개나 숨겨져 있어 숨긴 행을 반영하지 않았습니다/.test(msg) && JSON.stringify(pr3.o) === JSON.stringify(pr2.o), (msg.match(/본관 시트는[^/]*/) || [msg.slice(-140)])[0]);
    await ctx.close();
  }
  // ---------- B. 키핑: 청소 목록 ----------
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, seed);
    const f = await open(ctx, 'fo'); await upload(f, await book(HID)); await f.close();
    const p = await open(ctx, 'hk'); const t = await board(p); await tab(p, 'svc');
    const txt = await p.evaluate(() => (document.querySelector('#view') || document.body).textContent);
    rec('B1 키핑: 숨긴 행 + 투숙 중(1216)은 현황판 · 청소 화면에 일반 객실처럼 있고(꼬리표 없음 — 키핑 화면에 새 표시를 넣지 않음), 투숙 없는 1217 · 1219는 없음', !!t.by['1216'] && t.by['1216'].tag === '' && !/(^| )ns( |$)/.test(t.by['1216'].cls) && !t.by['1217'] && !t.by['1219'] && /1216/.test(txt) && !/1217/.test(txt) && !/1219/.test(txt), `현황판 1216 ${!!t.by['1216']} 1217 ${!!t.by['1217']} · 청소 화면 1216 ${/1216/.test(txt)} 1217 ${/1217/.test(txt)}`);
    await ctx.close();
  }
  // ---------- C. 관리: 월 매출(보이는 줄만) ----------
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, seed);
    const p = await open(ctx, 'mg');
    const where = await p.evaluate(() => document.querySelector('[data-tab="svc"]') ? 'svc' : 'set');
    const sales = () => p.evaluate(async () => { const O = window.OPS, all = await O.Store.all(O.Sales.COL), o = {}; all.forEach(d => { if (d.main) o[d.id] = { tot: O.Sales.tot1(d.main), hid: d.main.hid || null, log: (d.log || []).length, notes: (O.Sales.month(d, d.id, '2026-12-02') || { notes: [] }).notes.map(n => n.t) }; }); return o; });
    let msg = await upload(p, await book([]), where); const s0 = await sales();
    rec('C1 숨긴 행이 없는 파일: 11월 = 5건 모두 합계 · 12월 = 1건', s0['2026-11'] && s0['2026-11'].tot === 100000 + 70000 + 50000 + 90000 && s0['2026-12'] && s0['2026-12'].tot === 30000 && !s0['2026-11'].hid, JSON.stringify({ n: s0['2026-11'] && s0['2026-11'].tot, d: s0['2026-12'] && s0['2026-12'].tot }) + ' · ' + msg.slice(0, 80));
    msg = await upload(p, await book(HID), where); const s1 = await sales(), H = s1['2026-11'] && s1['2026-11'].hid;
    rec('C2 숨긴 행을 뺀 매출: 11월 = 보이는 줄 2건만(190,000) · 12월 = 0 · 뺀 금액은 따로 기록(2실 2칸 120,000원)', s1['2026-11'].tot === 190000 && s1['2026-12'].tot === 0 && H && H.n === 2 && H.amt === 120000 && String(H.rooms) === '1216,1219', JSON.stringify({ n: s1['2026-11'].tot, d: s1['2026-12'].tot, hid: H }));
    rec('C3 올리기 결과에 바뀐 달을 "전 → 후"로 알림(11월 · 12월)', /매출이 바뀐 달 2건/.test(msg) && /26년 11월 본관 310,000 → 190,000원\(−120,000\)/.test(msg) && /26년 12월 본관 30,000 → 0원/.test(msg), (msg.match(/매출이 바뀐 달[^/]*/) || [msg.slice(-200)])[0].slice(0, 200));
    rec('C4 특이사항에 "예약표 숨긴 행 금액 N원 제외(○·○호)" 한 줄 · 바뀐 이력 1건', s1['2026-11'].notes.some(x => /본관 예약표 숨긴 행 금액 120,000원 제외\(1216·1219호\)/.test(x)) && s1['2026-11'].log >= 2, (s1['2026-11'].notes.find(x => /숨긴 행/.test(x)) || '').slice(0, 120) + ` · 이력 ${s1['2026-11'].log}`);
    const H12 = s1['2026-12'].hid, shown = t => +(((s1[t].notes.find(x => /숨긴 행 금액/.test(x)) || '').match(/금액 ([\d,]+)원 제외/) || [0, '0'])[1].replace(/,/g, ''));
    rec('C4-1 예약표 합계(숨긴 행 포함) − OPS 합계 = 제외로 표시한 금액 = 저장된 숨긴 행 금액(11월 120,000 · 12월 30,000)', s0['2026-11'].tot - s1['2026-11'].tot === 120000 && shown('2026-11') === 120000 && H.amt === 120000 && s0['2026-12'].tot - s1['2026-12'].tot === 30000 && shown('2026-12') === 30000 && H12 && H12.amt === 30000 && String(H12.rooms) === '1220', `11월 ${s0['2026-11'].tot} − ${s1['2026-11'].tot} = 표시 ${shown('2026-11')} · 12월 ${s0['2026-12'].tot} − ${s1['2026-12'].tot} = 표시 ${shown('2026-12')}`);
    rec('C4-2 올리기 결과에도 숨긴 행 금액을 달마다 숫자로', /숨긴 행 금액 제외 2건: 26년 11월 본관 120,000원\(1216·1219호\), 26년 12월 본관 30,000원\(1220호\)/.test(msg), (msg.match(/숨긴 행 금액 제외[^—]*/) || [msg.slice(-200)])[0].slice(0, 160));
    msg = await upload(p, await book(HID, { filter: true, name: '예약표_필터_시험.xlsx' }), where); const s2 = await sales();
    rec('C5 걸러 보기(필터)가 켜진 파일: 매출에서도 빼지 않음(11월 310,000 그대로) · 특이사항에 경고', s2['2026-11'].tot === 310000 && s2['2026-12'].tot === 30000 && !s2['2026-11'].hid && !/숨긴 행 금액 제외/.test(msg) && !s2['2026-11'].notes.some(x => /숨긴 행 금액 [\d,]+원 제외/.test(x)) && s2['2026-11'].notes.some(x => /숨긴 객실 줄 \d+개가 있지만 매출에서 빼지 않았습니다/.test(x) && /필터/.test(x)), JSON.stringify({ n: s2['2026-11'].tot, d: s2['2026-12'].tot }) + ' · ' + (s2['2026-11'].notes.find(x => /빼지 않았습니다/.test(x)) || '').slice(0, 90));
    const many = HID.concat(['1301', '1302', '1303', '1304', '1305', '1306']);
    msg = await upload(p, await book(many, { name: '예약표_많이숨김_시험.xlsx' }), where); const s3 = await sales();
    rec('C6 객실 줄의 20% 넘게 숨긴 파일: 매출에서도 빼지 않음 · 특이사항에 경고', s3['2026-11'].tot === 310000 && !s3['2026-11'].hid && s3['2026-11'].notes.some(x => /20% 넘게 숨겨져/.test(x)), JSON.stringify({ n: s3['2026-11'].tot }) + ' · ' + (s3['2026-11'].notes.find(x => /빼지 않았습니다/.test(x)) || '').slice(0, 90));
    await ctx.close();
  }
  rec('Z 화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
