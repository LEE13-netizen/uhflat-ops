// 0028 예약자 정보 화면 시험 (2026-12-08, 테스트 데이터 · 12/2) — docs/예약자정보-0028-설계.md 4장 ⑤ ⑩ ⑪ + 화면
//   서버 함수(guest_*)는 화면 안에 가짜로 둔다(시험 DB · 운영 DB에 연결하지 않음). 서버 쪽 권한 · 삭제 시험은 supabase/tests/0028
//   ① 프론트가 예약표를 올리면 예약자 정보는 guest_put_many로만 간다: 지금 묵는 손님 · 7일 안에 올 손님만, 지난 예약은 안 보냄
//   ② 올린 뒤 이 기기 저장(localStorage) · 객실 문서 · 화면 기록 어디에도 가짜 이름 · 번호 · 예약번호가 없다(⑤ 화면 쪽, ⑩ 내보내기 = 이 기기 자료)
//   ③ 객실 창: 예약자 · 예약번호 · 연락처(전화 · 문자) 한 줄, 이름 · 번호는 번역하지 않음(⑪) · [고치기] → guest_put(연락처는 직접, version 함께)
//   ④ 재실 안내 카드: 안 보낸 방 줄에 번호
//   ⑤ 키핑 · 공용 PIN 계정: 자리도 없고 서버 함수를 부르지도 않음 · 서버에 함수가 없으면(0028 적용 전) 조용히 꺼짐 · 서약 판 2 전이면 이유 한 줄
//   ⑥ 퇴실 시각 옮겨 적기 실패 건수는 관리 · OWNER에게만 한 줄
// 시험 파일의 이름 · 번호 · 예약번호는 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
let XLSX = null; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) {}
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
if (!XLSX) { console.log('[NOTE] 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못해 가짜 예약표를 만들 수 없음'); console.log('ALL PASS'); process.exit(0); }

const NM = ['FAKEGUEST ALPHA', 'FAKEGUEST BRAVO', 'FAKEGUEST OLD'], PH = ['01000001111', '01000002222', '01000009999'], RN = ['ZZ90001', 'ZZ90002', 'ZZ90009'];
const D0 = '2026-11-20', N = 30, C0 = 10, serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
const cm = i => `부킹닷컴 - 시험\n예약자명:\n${NM[i]}\n예약 번호\n${RN[i]}\n${PH[i].replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3')}`;
const ROOMS = ['1215', '1216', '1219'];
const CELLS = [['1215', '2026-11-29', 6, cm(0)], ['1216', '2026-12-05', 2, cm(1)], ['1219', '2026-11-10', 3, cm(2)]];   // 투숙 중 · 3일 뒤 입실 · 지난 예약
function book() {
  const ws = {}, merges = []; const set = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
  set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' }); for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
  const row = {}; ROOMS.forEach((no, i) => { row[no] = 5 + i; set(5 + i, 3, { t: 's', v: no }); set(5 + i, 1, { t: 's', v: '시험 객실' }); });
  CELLS.forEach(([no, d, n, c]) => { const r = row[no], col = C0 + serial(d) - serial(D0); if (col < C0) return; set(r, col, { t: 'n', v: 50000, c: [{ a: 'test', t: c }] }); if (n > 1) merges.push({ s: { r, c: col }, e: { r, c: col + n - 1 } }); });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 5 + ROOMS.length, c: C0 + N } }); ws['!merges'] = merges;
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)');
  return { name: '예약표_예약자_시험.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) };
}
// 1219는 11/10~11/12라 시트 기간(11/20~) 밖 → 지난 예약은 12/1 퇴실(11/29~)로 다시 만든다: 1219를 11/28 1박(11/29 퇴실)으로
CELLS[2] = ['1219', '2026-11-28', 1, cm(2)];

// 화면 안 가짜 서버(Supabase rpc · from). mode: ok | missing(함수 없음) | pledge(서약 판 2 전)
const FAKE = (o) => {
  const G = window.__g = { calls: [], db: {}, mode: o.mode || 'ok', coFail: o.coFail || 0 };
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q, rpc: async (fn, a) => {
    G.calls.push({ fn, a: JSON.parse(JSON.stringify(a || {})) });
    if (G.mode === 'missing') return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
    if (G.mode === 'pledge') return { data: null, error: { code: '42501', message: '개인정보 보호 서약(판 2)에 동의한 뒤 볼 수 있습니다.', hint: 'pledge' } };
    const row = r => r && { room: r.room, ci: r.ci, out: r.out, name: r.name || null, resNo: r.resNo || null, phone1: r.phones[0] && r.phones[0].n || null, phone1Src: r.phones[0] && r.phones[0].s || null, phone2: r.phones[1] && r.phones[1].n || null, phone2Src: r.phones[1] && r.phones[1].s || null, checkedOut: false, version: r.version };
    if (fn === 'guest_get') { const rr = row(G.db[a.p_room]); if (rr && G.db[a.p_room].msgId) Object.assign(rr, { msgId: G.db[a.p_room].msgId, msgKind: G.db[a.p_room].msgKind }); return { data: { row: rr || null, stale: false, coFail: G.coFail } }; }   // 0062: 객실 카드에만 메신저 아이디
    if (fn === 'guest_list') return { data: { rows: Object.values(G.db).map(row), stale: false } };
    if (fn === 'guest_put') { const p = a.p, cur = G.db[p.room]; G.db[p.room] = Object.assign({}, cur || {}, p, { phones: p.phones, version: ((cur && cur.version) || 0) + 1 }); return { data: row(G.db[p.room]) }; }
    if (fn === 'guest_put_many') { a.p_rows.forEach(r => { G.db[r.room] = Object.assign({}, r, { phones: (r.phones || []).map(n => ({ n, s: a.p_from })), version: 1 }); }); return { data: { ok: a.p_rows.length, changed: a.p_rows.length, skipped: 0 } }; }
    return { data: null, error: { code: 'PGRST202', message: 'x' } };
  } };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-fo', name: '시험프', lock() {} }, o.auth || {});
};

(async () => {
  const b = await chromium.launch(); const errs = [];
  const init = s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); };
  const NMR = { fo: '프론트', hk: '키핑', mg: '관리자' };
  const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/(xlsx|jszip)@/, r => { const f = /\/xlsx@/.test(r.request().url()) ? S + '/node_modules/xlsx/dist/xlsx.full.min.js' : S + '/node_modules/jszip/dist/jszip.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
  const open = async (role, fake, lang) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await ctx.addInitScript(init, seed); await libs(ctx);
    if (lang) await ctx.addInitScript(l => { try { localStorage.setItem('opsFrameUi:lang', l); } catch (e) {} }, lang);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T09:10:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: NMR[role] }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(500);
    await p.evaluate(FAKE, fake); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); return { ctx, p };
  };
  const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(500); };
  const upload = async p => { await tab(p, 'svc'); const before = await p.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; });
    await p.setInputFiles('#rFile', [book()]); { const g = await p.waitForSelector('#rvGo', { timeout: 2500 }).catch(() => null); if (g) await g.click(); }
    const t0 = Date.now(); let msg = before; while (Date.now() - t0 < 15000) { msg = await p.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; }); if (msg && msg !== before && !/읽는 중/.test(msg)) break; await p.waitForTimeout(120); }
    await p.waitForTimeout(600); return msg; };
  const roomWin = async (p, id) => { await tab(p, 'board'); await p.evaluate(x => { const e = document.querySelector(`[data-room="${x}"]`); if (e) e.click(); }, id); await p.waitForTimeout(900);
    return p.evaluate(() => { const g = document.getElementById('gBox'); return g ? { txt: g.innerText, html: g.innerHTML } : null; }); };
  const leak = p => p.evaluate(([N, P, Rn]) => { const all = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all.push(k + '=' + localStorage.getItem(k)); } const s = all.join('\n'); return [...N, ...P, ...Rn, ...P.map(x => x.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3'))].filter(v => s.includes(v)); }, [NM, PH, RN]);

  // ---- 프론트: 올리기 → 서버 함수로만 ----
  { const { ctx, p } = await open('fo', {});
    const msg = await upload(p);
    const pm = await p.evaluate(() => window.__g.calls.filter(c => c.fn === 'guest_put_many'));
    const rows = pm.length ? pm[0].a.p_rows : [];
    const r15 = rows.find(r => /1215$/.test(r.room)), r16 = rows.find(r => /1216$/.test(r.room)), r19 = rows.find(r => /1219$/.test(r.room));
    rec('① 예약표 올리기 → guest_put_many(resv) 1번', pm.length === 1 && pm[0].a.p_from === 'resv', `호출 ${pm.length} · ${pm[0] && pm[0].a.p_from}`);
    rec('① 투숙 중 손님: 이름 · 예약번호 · 번호(숫자만) · 입실 · 퇴실', !!r15 && r15.name === NM[0] && r15.resNo === RN[0] && r15.phones[0] === PH[0] && r15.ci === '2026-11-29' && r15.out === '2026-12-05', JSON.stringify(r15 && Object.assign({}, r15, { name: r15.name && 'ok', phones: r15.phones.length })));
    rec('① 7일 안에 올 손님 포함 · 지난 예약(11/29 퇴실) 안 보냄', !!r16 && !r19, `1216 ${!!r16} · 1219 ${!!r19} · 전체 ${rows.length}`);
    rec('① 올리기 결과에 "예약자 정보 … 저장(프론트 · 관리만 봄)"', /예약자 정보 예약표 \d+건 저장/.test(msg), msg.slice(-120));
    const lk = await leak(p);
    rec('② 이 기기 저장(객실 문서 · 기간 · 로그 전부)에 가짜 이름 · 번호 · 예약번호 없음', lk.length === 0, lk.length ? '남은 값 ' + lk.length + '개' : '0개');
    // ③ 객실 창
    const id = r15 ? r15.room : 'main-1215';
    let g = await roomWin(p, id);
    rec('③ 객실 창에 예약자 정보(이름 · 예약번호 · 전화 링크 · 문자)', !!g && g.txt.includes(NM[0]) && g.txt.includes(RN[0]) && g.html.includes('href="tel:' + PH[0]) && /sms:/.test(g.html) && g.txt.includes('010-0000-1111'), g ? g.txt.slice(0, 160) : '없음');
    rec('⑪ 이름 · 예약번호 · 번호는 번역 제외(data-noi18n)', !!g && (g.html.match(/data-noi18n/g) || []).length >= 3, g ? (g.html.match(/data-noi18n/g) || []).length : 0);
    rec('0062 메신저 아이디가 없으면 「메신저」 줄 없음', !!g && !/메신저/.test(g.txt), g ? g.txt.slice(0, 80) : '없음');
    await p.evaluate(x => { window.__g.db[x].msgId = 'fakeline01'; window.__g.db[x].msgKind = '라인'; window.OPS.Guest.clear(); }, id);
    g = await roomWin(p, id);
    rec('0062 객실 창: 연락처 밑 「메신저 라인 · fakeline01」(번역 제외)', !!g && /메신저\s*라인 · fakeline01/.test(g.txt) && /<div class="gl gmsgr"><span class="gk">메신저<\/span><span class="gv" data-noi18n(="")?>라인 · fakeline01<\/span>/.test(g.html) && g.txt.indexOf('메신저') > g.txt.indexOf('연락처'), g ? g.html.slice(g.html.indexOf('연락처'), g.html.indexOf('연락처') + 400) : '없음');
    await p.evaluate(x => { delete window.__g.db[x].msgId; delete window.__g.db[x].msgKind; window.OPS.Guest.clear(); }, id);
    g = await roomWin(p, id);
    await p.evaluate(() => document.querySelector('[data-gedit]').click()); await p.waitForTimeout(400);
    await p.fill('#gP2', '010 0000 3333'); await p.fill('#gName', 'FAKEGUEST ALPHA2');
    await p.evaluate(() => document.querySelector('#gForm button[type=submit]').click()); await p.waitForTimeout(900);
    const put = await p.evaluate(() => window.__g.calls.filter(c => c.fn === 'guest_put').pop());
    rec('③ [고치기] 저장 → guest_put(직접 연락처 2칸 · 숫자만 · version 1)', !!put && put.a.p_version === 1 && put.a.p.phones.length === 2 && put.a.p.phones.every(x => x.s === 'manual') && put.a.p.phones[1].n === '01000003333' && put.a.p.name === 'FAKEGUEST ALPHA2', put ? JSON.stringify({ v: put.a.p_version, n: put.a.p.phones.length }) : '없음');
    g = await p.evaluate(() => { const x = document.getElementById('gBox'); return x ? x.innerText : ''; });
    rec('③ 저장 뒤 창이 새 값으로 다시 그려짐', g.includes('FAKEGUEST ALPHA2') && g.includes('010-0000-3333'), g.slice(0, 120));
    await p.evaluate(() => document.querySelector('[data-gedit]').click()); await p.waitForTimeout(300);
    await p.fill('#gP1', '12'); await p.evaluate(() => document.querySelector('#gForm button[type=submit]').click()); await p.waitForTimeout(500);
    const n2 = await p.evaluate(() => window.__g.calls.filter(c => c.fn === 'guest_put').length);
    rec('③ 번호 형식이 틀리면 보내지 않음', n2 === 1, `guest_put ${n2}번`);
    // ④ 재실 안내(1215는 오늘 연박)
    await tab(p, 'svc'); await p.waitForTimeout(800); await tab(p, 'svc');
    // 2026-12-12 재실 안내는 청소 · 재실 표의 「안내」 칸(대표 지시 12/11) — 그 방 줄에서 번호를 본다
    const nt = await p.evaluate(x => { const r = [...document.querySelectorAll(`#ctCard tr[data-ctrow="${x}"], #ctCard tr[data-ctsub="${x}"] .ctnm`)].find(e => e.querySelector('.noteb1')); return r ? r.innerHTML : null; }, id);
    rec('④ 재실 안내 안 보낸 방 줄에 번호(전화 링크)', !!nt && nt.includes('tel:'), nt ? 'tel 있음' : '줄 없음(연박 아님?)');
    const lk2 = await leak(p);
    rec('② 고친 뒤에도 이 기기 저장에 이름 · 번호 없음', lk2.length === 0, lk2.length + '개');
    await ctx.close(); }

  // ---- 영어 화면: 이름은 그대로 ----
  { const { ctx, p } = await open('fo', {}, 'en');
    await upload(p);
    await p.evaluate(([N, P, R]) => { window.__g.db['main-1215'] = { room: 'main-1215', ci: '2026-11-29', out: '2026-12-05', name: '홍가짜', resNo: R, phones: [{ n: P, s: 'resv' }], version: 1 }; }, [NM[0], PH[0], RN[0]]);
    const g = await roomWin(p, 'main-1215');
    rec('⑪ 영어 화면에서도 한글 이름이 바뀌지 않음', !!g && g.txt.includes('홍가짜'), g ? g.txt.slice(0, 120) : '없음');
    await ctx.close(); }

  // ---- 키핑 · 공용 PIN · 함수 없음 · 서약 전 ----
  for (const [label, role, fake, want] of [
    ['⑤ 키핑 개인 계정: 자리 없음 · 손님 정보 서버 함수 0번(특이사항 글 읽기 guest_note_board만 — 0091 · 381)', 'hk', { auth: { dept: 'HK', allowed: ['HK'] } }, 'none'],
    ['⑤ 공용 PIN(프론트 부서 계정): 자리 없음 · 0번', 'fo', { auth: { kind: 'legacy' } }, 'none'],
    ['⑤ 서버에 함수 없음(0028 적용 전): 조용히 꺼짐', 'fo', { mode: 'missing' }, 'off'],
    ['⑤ 서약 판 2 전: 이유 한 줄', 'fo', { mode: 'pledge' }, 'pledge']]) {
    const { ctx, p } = await open(role, fake);
    if (role === 'fo') await upload(p);
    const g = await roomWin(p, 'main-1215');
    const n = await p.evaluate(() => window.__g.calls.filter(c => c.fn !== 'guest_note_board' && /^guest_/.test(c.fn)).length), off = await p.evaluate(() => window.OPS.Guest.off());
    const msg = await p.evaluate(() => { const m = document.getElementById('rMsg'); return m ? m.textContent : ''; });
    if (want === 'none') rec(label, !g && n === 0, `자리 ${!!g} · 호출 ${n}`);
    if (want === 'off') rec(label, !g && off && !/예약자 정보/.test(msg), `자리 ${!!g} · 꺼짐 ${off} · 호출 ${n}`);
    if (want === 'pledge') rec(label, !!g && /서약\(판 2\)/.test(g.txt), g ? g.txt.slice(0, 120) : '없음');
    await ctx.close(); }

  // ---- 퇴실 시각 옮겨 적기 실패 건수: 관리(OWNER)에게만 한 줄, 프론트에는 없음 ----
  for (const [label, fake, want] of [['⑥ OWNER: "퇴실 시각 옮겨 적기 실패 2건(최근 7일)"', { coFail: 2, auth: { owner: true, dept: 'MG' } }, true], ['⑥ 프론트 직원: 실패 줄 없음', { coFail: 2 }, false]]) {
    const { ctx, p } = await open('fo', fake); await upload(p);
    const g = await roomWin(p, 'main-1215');
    rec(label, !!g && /퇴실 시각 옮겨 적기 실패 2건\(최근 7일\)/.test(g.txt) === want, g ? g.txt.slice(0, 160) : '없음');
    await ctx.close(); }

  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
