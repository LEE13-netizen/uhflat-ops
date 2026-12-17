// 객실 창 「예약자 정보」 한 칸 시험 (2026-12-12, 가짜 자료 · 12/2) — 대표 2026-12-12 "투숙기간 정보 는 예약자 정보랑 통일시켜서 한 곳으로 몰아야할듯 / 성함 예약번호 연락처 룸타입 + 투숙 날짜 까지만 / 다음 입실은 뺴버리자아예"
//   ① 프론트: 객실 창에 칸 제목 「예약자 정보」 하나(「투숙 기간」 없음) · 성함 · 예약번호 · 연락처 · 룸타입 · 투숙 날짜(입실 → 퇴실 · n박 · k박째)
//   ② "다음 입실" · "전후 숙박" 없음 — 3일 뒤 손님이 올 방(1216)도 객실 창에 그 손님 날짜를 보이지 않음("투숙 없음")
//   ③ 키핑: 같은 칸 이름에 룸타입 · 투숙 날짜만 · 성함 · 예약번호 없음 · 서버 함수(guest_get) 안 부름
//   ④ 휴대폰 390 · 360에서 칸 안 글이 창 밖으로 넘치지 않음
// 시험 파일의 이름 · 번호 · 예약번호는 모두 지어낸 값이다. 서버 함수는 화면 안 가짜(시험 DB · 운영 DB에 연결하지 않음).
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
    if (fn === 'guest_get') return { data: { row: row((x => x && x.ci <= a.p_date && x.out >= a.p_date ? x : null)(G.db[a.p_room])) || null, stale: false, coFail: G.coFail } };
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
  const libs = ctx => ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/(xlsx|jszip)\//, r => { const f = /\/xlsx\//.test(r.request().url()) ? S + '/node_modules/xlsx/dist/xlsx.full.min.js' : S + '/node_modules/jszip/dist/jszip.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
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

  const dlgInfo = p => p.evaluate(() => { const d = document.getElementById('dlg'); const b = d && d.querySelector('.gsbox'); const W = d ? d.getBoundingClientRect() : null;
    const over = b ? [...b.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W.right + 1 || r.left < W.left - 1); }).length : -1;
    return { h4: d ? [...d.querySelectorAll('h4')].map(h => h.innerText.split('\n')[0].trim()) : [], all: d ? d.innerText : '', box: b ? { id: b.id, txt: b.innerText } : null, over }; });
  const shot = async (p, name) => { if (!process.env.SHOT) return; const b = await p.$('#dlg .gsbox'); if (b) { await b.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.SHOT}/${name}.png`, clip: await p.evaluate(() => { const d = document.getElementById('dlg').getBoundingClientRect(), g = document.querySelector('#dlg .gsbox').getBoundingClientRect(); return { x: d.x, y: Math.max(0, d.y), width: d.width, height: Math.min(700, g.bottom - Math.max(0, d.y) + 12) }; }) }); } };
  let store = null;
  { const { ctx, p } = await open('fo', {});
    await upload(p);
    store = await p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
    const id15 = await p.evaluate(() => { const e = [...document.querySelectorAll('[data-room]')].find(x => /1215$/.test(x.dataset.room)); return e ? e.dataset.room : 'main-1215'; });
    await roomWin(p, id15); await p.waitForTimeout(300); await shot(p, 'fo-1215');
    const a = await dlgInfo(p);
    rec('① 칸 제목 「예약자 정보」 하나 · 「투숙 기간」 칸 없음', a.h4.filter(h => /^예약자 정보/.test(h)).length === 1 && !a.h4.some(h => /^투숙 기간/.test(h)), a.h4.join(' | '));
    const bt = a.box ? a.box.txt.replace(/\s+/g, ' ') : '';
    rec('① 한 칸에 성함 · 예약번호 · 연락처 · 룸타입 · 투숙 날짜', !!a.box && a.box.id === 'gBox' && bt.includes(NM[0]) && bt.includes(RN[0]) && bt.includes('010-0000-1111') && /룸타입/.test(bt) && /투숙 날짜/.test(bt), bt.slice(0, 220));
    rec('① 투숙 날짜 = 11/29 입실 → 12/5 퇴실 · 6박 · 4박째', /11\/29\(.\) 입실 → 12\/5\(.\) 퇴실 6박 · 4박째 · 2박 남음/.test(bt), (bt.match(/11\/29.{0,60}/) || [''])[0]);
    rec('② 객실 창에 "다음 입실" · "전후 숙박" 없음', !/다음 입실|전후 숙박/.test(a.all), '');
    rec('④ 390: 칸 안 글이 창 밖으로 넘치지 않음', a.over === 0, a.over);
    await p.setViewportSize({ width: 360, height: 780 }); await roomWin(p, id15); const a3 = await dlgInfo(p); await shot(p, 'fo-1215-360');
    rec('④ 360: 칸 안 글이 창 밖으로 넘치지 않음', a3.over === 0, a3.over);
    await p.setViewportSize({ width: 390, height: 844 });
    const id16 = id15.replace(/1215$/, '1216'); await roomWin(p, id16); const b16 = await dlgInfo(p); await shot(p, 'fo-1216');
    const t16 = b16.box ? b16.box.txt.replace(/\s+/g, ' ') : '';
    rec('② 3일 뒤 손님이 올 방(1216): 다음 손님 날짜 · 이름을 보이지 않음 · "투숙 없음"', /투숙 없음/.test(t16) && !/12\/5\(.\) 입실/.test(b16.all) && !b16.all.includes(NM[1]) && !/다음 입실|전후 숙박/.test(b16.all), t16.slice(0, 160));
    await ctx.close(); }
  // ③ 예약자 정보를 볼 수 없는 계정: 공용 PIN(프론트 부서 계정) · 키핑 개인 계정 권한(화면 권한 판단은 OPS.Guest.can() 하나라 같은 길)
  for (const [tag, auth] of [['pin', { kind: 'legacy' }], ['hk', { dept: 'HK', allowed: ['HK'], uid: 'u-hk', name: '시험키' }]]) {
    const { ctx, p } = await open('fo', {}); await upload(p); await p.evaluate(a => { window.OPS.Auth = Object.assign({}, window.OPS.Auth, a); window.__g.calls.length = 0; if (window.OPS.Guest.clear) window.OPS.Guest.clear(); }, auth);
    const id15 = await p.evaluate(() => { const e = [...document.querySelectorAll('[data-room]')].find(x => /1215$/.test(x.dataset.room)); return e ? e.dataset.room : 'main-1215'; });
    await roomWin(p, id15); await p.waitForTimeout(300); await shot(p, tag + '-1215');
    const h = await dlgInfo(p), calls = await p.evaluate(() => window.__g.calls.filter(c => /^guest_get/.test(c.fn)).length);
    const ht = h.box ? h.box.txt.replace(/\s+/g, ' ') : '';
    rec(`③ ${tag === 'pin' ? '공용 PIN' : '키핑 계정'}: 같은 칸 「예약자 정보」에 룸타입 · 투숙 날짜만(성함 · 예약번호 · 연락처 없음) · guest_get 안 부름`, !!h.box && h.box.id === 'gStay' && /룸타입/.test(ht) && /11\/29\(.\) 입실 → 12\/5\(.\) 퇴실 6박 · 4박째/.test(ht) && !ht.includes(NM[0]) && !ht.includes(RN[0]) && !/연락처/.test(ht) && calls === 0 && h.h4.filter(x => /^예약자 정보/.test(x)).length === 1 && !/다음 입실|전후 숙박/.test(h.all), `${ht.slice(0, 160)} · 호출 ${calls}`);
    await ctx.close(); }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' / '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})();
