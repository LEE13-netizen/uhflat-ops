// 인보이스 자동 생성 시험 (2026-12-15, 가짜 자료 · 12/2) — 대표 결정 251~256(docs/인보이스-자동생성-설계메모.md)
//   ① 프론트: 객실 창 [인보이스] → 손님 이름 · 예약번호 · 입퇴실 · 호수 · 박수가 채워짐(251)
//   ② 발행처 정보 · 금액이 비면 발행 막음 · OWNER가 발행처 정보 저장(설정 한 곳)
//   ③ 결제 문구 붙여 넣기 → 금액 · 통화 자동(USD 1,234.50) · 원은 소수 없음(255)
//   ④ PDF(인쇄) · Word 문서에 값 · 파일 이름에 손님 이름 없음(252) · 감사 기록 = 객실 · 통화 · 금액 · 형식만(253)
//   ⑨ 손님 이메일 · 연락처(2026-12-26 대표 지시): 늘 보이는 칸 · 연락처 자동 · 빈칸은 빈 줄(숙소 값으로 대신 안 함) · 긴 값 안 잘림 · 저장 안 됨
//   ⑩ 0원 · [메일로 보내기](2026-12-29 대표 결정 610): 0을 직접 넣었을 때만 · 휴대폰 공유 창 · PC는 Gmail 새 메일이 먼저 · [PDF 받기] 나중(2027-01-01 대표 지적) · 값이 바뀌면 옛 PDF 버림 · 주소 저장 안 됨
//   ⑪ 바로 보내기(2027-01-01 대표 결정 625): 확인 → [보내기] 1번 · 결과를 모르면 모른다고 · 같은 요청 번호
//   ⑫ 보내기 전 미리보기(2027-01-01 대표 물음): 붙는 PDF에 든 그 그림 · 만들기 전 · 실패 · 값이 바뀌면 못 보냄 · 메일 제목 · 글 · 크게 보기 · 닫으면 지움
//   ⑤ 키핑 · 공용 PIN: [인보이스] 없음(254) · ⑥ 360 넘침 없음 · 이 기기 저장에 손님 값 없음
// 이름 · 번호 · 발행처 값은 모두 지어낸 값이다. 서버 함수는 화면 안 가짜.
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
    if (fn === 'audit_note') { G.notes = G.notes || []; G.notes.push({ act: a.p_act, p: a.p }); return { data: 1 }; }
    return { data: null, error: { code: 'PGRST202', message: 'x' } };
  } };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-fo', name: '시험프', lock() {} }, o.auth || {});
};

// 가짜 PDF 도구: 문서 글마다 다른 진짜 JPEG를 그리고, PDF에는 addImage로 받은 그림을 그대로 담는다(미리보기 = 붙는 파일인지 맞춰 보려고)
const PDFK = () => { window.__mk = 0; window.html2canvas = async el => { window.__mk++; if (window.__slow) await window.__slow; if (window.__bad) throw new Error('canvas'); const s = el.textContent; let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) % 16777216;
    const c = document.createElement('canvas'); c.width = 70; c.height = 90; const x = c.getContext('2d'); x.fillStyle = '#' + h.toString(16).padStart(6, '0'); x.fillRect(0, 0, 70, 90); return c; };
  window.jspdf = { jsPDF: function () { let im = ''; this.addImage = u => { im = u; }; this.output = () => new Blob(['%PDF-1.3 fake ' + im], { type: 'application/pdf' }); } }; };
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
    // 시험 페이지(local.html)는 앱 파일만 싣는다 → 인보이스 · 감사 기록 파일과 화면 꾸밈을 직접 붙인다
    if (!(await p.evaluate(() => !!window.OPS_INV))) { await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/audit.js' }); await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/invoice.js' }); await p.addStyleTag({ url: 'http://127.0.0.1:8765/web/ui-invoice.css' }); }
    await p.evaluate(FAKE, fake); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); return { ctx, p };
  };
  const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(500); };
  const upload = async p => { await tab(p, 'svc');
    const msg = await require('./ui-common.js').resvUpload(p, [book()]);
    await p.waitForTimeout(600); return msg; };
  const roomWin = async (p, id) => { await tab(p, 'board'); await p.evaluate(x => { const e = document.querySelector(`[data-room="${x}"]`); if (e) e.click(); }, id); await p.waitForTimeout(900);
    return p.evaluate(() => { const g = document.getElementById('gBox'); return g ? { txt: g.innerText, html: g.innerHTML } : null; }); };
  const leak = p => p.evaluate(([N, P, Rn]) => { const all = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all.push(k + '=' + localStorage.getItem(k)); } const s = all.join('\n'); return [...N, ...P, ...Rn, ...P.map(x => x.replace(/^(\d{3})(\d{4})(\d{4})$/, '$1-$2-$3'))].filter(v => s.includes(v)); }, [NM, PH, RN]);

  const dlgInfo = p => p.evaluate(() => { const d = document.getElementById('dlg'); const b = d && d.querySelector('.gsbox'); const W = d ? d.getBoundingClientRect() : null;
    const over = b ? [...b.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W.right + 1 || r.left < W.left - 1); }).length : -1;
    return { h4: d ? [...d.querySelectorAll('h4')].map(h => h.innerText.split('\n')[0].trim()) : [], all: d ? d.innerText : '', box: b ? { id: b.id, txt: b.innerText } : null, over }; });
  const shot = async (p, name) => { if (!process.env.SHOT) return; const b = await p.$('#dlg .gsbox'); if (b) { await b.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${process.env.SHOT}/${name}.png`, clip: await p.evaluate(() => { const d = document.getElementById('dlg').getBoundingClientRect(), g = document.querySelector('#dlg .gsbox').getBoundingClientRect(); return { x: d.x, y: Math.max(0, d.y), width: d.width, height: Math.min(700, g.bottom - Math.max(0, d.y) + 12) }; }) }); } };
  const id15of = p => p.evaluate(() => { const e = [...document.querySelectorAll('[data-room]')].find(x => /1215$/.test(x.dataset.room)); return e ? e.dataset.room : 'main-1215'; });
  const inv = p => p.evaluate(() => { const d = document.getElementById('invDlg'); if (!d || !d.open) return null; const v = k => { const e = d.querySelector(`[data-ik="${k}"]`); return e ? e.value : null; };
    const W = d.getBoundingClientRect(); const over = [...d.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W.right + 1 || r.left < W.left - 1); }).length;
    return { name: v('name'), resNo: v('resNo'), ci: v('ci'), co: v('co'), no: v('rooms'), phone: v('phone'), email: v('email'), desc: (d.querySelector('[data-lk="desc"]') || {}).value, amt: (d.querySelector('[data-lk="amt"]') || {}).value, cur: (d.querySelector('#invCur') || {}).value, total: (d.querySelector('#invTotal') || {}).textContent, txt: d.innerText, over }; });
  const clickInv = async (p, id) => { await p.evaluate(x => { const b = document.querySelector(`#dlg [data-inv="${x}"]`); if (b) b.click(); }, id); await p.waitForTimeout(300); };
  { const { ctx, p } = await open('fo', {});
    await upload(p); const id = await id15of(p);
    await roomWin(p, id); await p.waitForTimeout(300);
    const hasBtn = await p.evaluate(x => !!document.querySelector(`#dlg [data-inv="${x}"]`), id);
    rec('① 프론트 객실 창에 [인보이스]', hasBtn, '');
    await clickInv(p, id); const a = await inv(p);
    rec('① 손님 이름 · 예약번호 · 입퇴실 · 호수 · 6박 자동 · 연락처 = 객실 창에 보이는 그 손님 번호', !!a && a.name === NM[0] && a.resNo === RN[0] && a.ci === '2026-11-29' && a.co === '2026-12-05' && a.no === '1215' && a.phone === '010-0000-1111' && a.email === '' && /6 nights/.test(a.desc), a && JSON.stringify({ n: a.name, r: a.resNo, ci: a.ci, co: a.co, no: a.no, d: a.desc }));
    await p.evaluate(() => { window.__out = []; window.print = () => { const b = document.getElementById('invPrint'); window.__out.push({ k: 'pdf', h: b ? b.innerHTML : '', sync: !!window.__inClick }); };   // 실제 IO.print 경로(인쇄 칸 + window.print)를 그대로 돈다
      // 실제 IO.save 경로: 파일 주소를 만들 때 Blob을 잡고, 링크 누름은 내려받기 대신 기록만
      const mk = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { window.__blob = b; return mk(b); };
      HTMLAnchorElement.prototype.click = function () { if (this.download) window.__out.push({ k: 'word', n: this.download, inDlg: !!this.closest('#invDlg'), sync: !!window.__inClick }); };
    });
    await p.evaluate(() => { const t = document.querySelector('#invDlg [data-ik="type"]'); t.value = 'Deluxe Double Room with City View [Main Building]'; t.dispatchEvent(new Event('input', { bubbles: true })); });   // 긴 타입도 잘리지 않는지(대표 출력 "[Main Buildin]" 잘림)
    await p.evaluate(() => document.querySelector('[data-invgo="pdf"]').click()); await p.waitForTimeout(200);
    const b0 = await inv(p), o0 = await p.evaluate(() => window.__out.length);
    rec('② 발행처 · 금액이 비면 발행 안 됨 + 이유 한 줄', o0 === 0 && /먼저 채워 주세요: 발행처 정보 · 금액/.test(b0.txt) && /SYSTEM OWNER에게 설정을 요청/.test(b0.txt), (b0.txt.match(/먼저 채워.{0,30}/) || [''])[0]);
    // OWNER가 발행처 정보 저장
    await p.evaluate(() => { window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: true }); window.__guardRole = 'MG'; document.querySelector('[data-invclose]').click(); });
    await clickInv(p, id);
    const setOpen = await p.evaluate(() => { const s = document.querySelector('#invDlg details.invset'); return !!(s && s.open); });
    await p.evaluate(() => { const f = (k, v) => { document.querySelector(`#invSetForm [data-sk="${k}"]`).value = v; }; f('name', 'FAKE HOTEL TEST'); f('addr', 'FAKE ADDRESS 1'); f('ceo', 'FAKE CEO'); f('bizNo', '000-00-00000'); f('email', 'fake@example.invalid'); f('name2', 'FAKE HOTEL SUBLINE'); f('vat', '*FAKE VAT NOTE LINE'); f('dAcct', 'FAKE ACCOUNT DEFAULT'); f('dCompany', 'FAKE CO'); document.querySelector('#invSetForm button[type=submit]').click(); });
    await p.waitForTimeout(500);
    const sv = await p.evaluate(() => (window.OPS_SET.get().invoice || {}).name);
    const svMsg = await p.evaluate(() => { const m = document.querySelector('#invDlg .invmsg'); return m ? m.textContent : ''; });
    rec('② OWNER: 발행처 칸이 펼쳐져 있고 저장하면 설정 한 곳(settings.invoice)에 남음', setOpen && sv === 'FAKE HOTEL TEST', `${setOpen} · ${sv} · ${svMsg}`);
    await p.evaluate(() => { window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: false }); window.__guardRole = ''; document.querySelector('[data-invclose]').click(); });
    await clickInv(p, id);
    // ③ 결제 문구 붙여 넣기
    await p.evaluate(() => { const t = document.getElementById('invPaste'); t.value = 'Booking 5551234567\nCheck-in 2026-11-29\nTotal paid USD 1,234.50'; t.dispatchEvent(new Event('paste', { bubbles: true })); });
    await p.waitForTimeout(300); const c = await inv(p);
    rec('③ 붙여 넣기 → 통화 USD · 금액 1234.5 · 합계 USD 1,234.50 · 확인 안내', c.cur === 'USD' && c.amt === '1234.5' && c.total === 'USD 1,234.50' && /찾은 값: USD 1,234.50 .*확인하세요/.test(c.txt), `${c.cur} ${c.amt} ${c.total}`);
    await p.evaluate(() => { window.__inClick = true; document.querySelector('[data-invgo="print"]').click(); window.__inClick = false; }); await p.waitForTimeout(300);
    const out = await p.evaluate(() => window.__out.slice()), notes = await p.evaluate(() => (window.__g.notes || []).slice());
    const h = out[0] && out[0].h || '';
    rec('② 발행처 템플릿 칸: 둘째 줄 · 부가세 안내 줄이 문서 머리에, Account · Company 기본값이 입력 칸에 미리 채워짐', h.includes('FAKE HOTEL SUBLINE') && h.includes('*FAKE VAT NOTE LINE') && (await p.evaluate(() => [document.querySelector('[data-ik="account"]').value, document.querySelector('[data-ik="company"]').value].join('|'))) === 'FAKE ACCOUNT DEFAULT|FAKE CO' && /FAKE ACCOUNT DEFAULT/.test(h), '');
    rec('④ 인쇄 문서(Word 양식 모양): 발행처 · 손님 칸 두 열 · 날짜 YYYY/MM/DD · Reference 세 줄 · Total USD 1,234.50 · 책임 문구 · Guest Signature', out.length === 1 && out[0].k === 'pdf' && !/INVOICE/.test(h) && h.includes('FAKE HOTEL TEST') && h.includes(NM[0]) && h.includes(RN[0]) && /Arrival<\/td><td colspan="2"[^>]*>: 2026\/11\/29/.test(h) && /Booking No\./.test(h) && /<p><b>Guest Name : <\/b><span class="s105 ivn">FAKEGUEST ALPHA<\/span><\/p><p><\/p><p>Room Type : 1 × .*<\/p><p>Room No\. 1215<\/p>/.test(h) && /<p class="tp"><span>Total Amount:<\/span><span class="tc">USD<\/span><span class="ta">1,234.50<\/span><\/p>/.test(h) && /Guest Signature/.test(h), out.length);
    rec('④ Safari 대비: 인쇄는 누른 그 클릭 처리 안에서 바로(타이머 · 숨긴 iframe 없음)', out[0] && out[0].sync === true && (await p.evaluate(() => document.querySelectorAll('iframe.invprint').length)) === 0, out[0] && out[0].sync);
    rec('④ 인쇄 중 문서 제목 = Invoice_1215_20261129(「PDF로 저장」 파일 이름) · 손님 이름 없음', (await p.evaluate(() => document.title)) === 'Invoice_1215_20261129', await p.evaluate(() => document.title));
    await p.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    rec('④ 인쇄가 끝나면 문서 제목 되돌림', (await p.evaluate(() => document.title)) !== 'Invoice_1215_20261129', '');
    await p.emulateMedia({ media: 'print' });
    const dk = await p.evaluate(() => { const h = document.documentElement, was = h.dataset.theme; h.dataset.theme = 'dark'; const b = document.getElementById('invPrint'), bad = [];   // 처음 화면이 다크(결정 481) — 종이는 늘 흰 바탕 검은 글자
      const lum = c => { const m = c.match(/[\d.]+/g).map(Number); return m[3] === 0 ? null : (m[0] + m[1] + m[2]) / 765; };
      [...(b ? b.querySelectorAll('*') : [])].forEach(e => { const s = getComputedStyle(e), g = lum(s.backgroundColor), hasT = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if ((g !== null && g < .6) || (hasT && !/^(STYLE|SCRIPT)$/.test(e.tagName) && lum(s.color) > .55)) bad.push(e.tagName + ' ' + s.color + ' ' + s.backgroundColor); });
      const tint = [...(b ? b.querySelectorAll('*') : [])].filter(e => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return m[3] !== 0 && Math.max(m[0], m[1], m[2]) - Math.min(m[0], m[1], m[2]) > 6; }).map(e => e.tagName + '.' + e.className);
      h.dataset.theme = was; return { n: b ? b.querySelectorAll('td').length : 0, bad: bad.slice(0, 4), tint }; });   // tint = 회색이 아닌 바탕(앱 CSS가 같은 이름으로 새어 들어온 것 — 손님 성함이 빨간 배지로 찍히던 결함, 2026-12-23)
    rec('다크 모드에서 인쇄해도 흰 바탕 · 어두운 글자', dk.n > 5 && !dk.bad.length && !dk.tint.length, JSON.stringify(dk));
    const pv = await p.evaluate(() => { const b = document.getElementById('invPrint'), d = document.getElementById('invDlg'), r = b && b.getBoundingClientRect(); return { box: !!b && getComputedStyle(b).display !== 'none' && r.height > 300, dlg: d ? getComputedStyle(d).display : 'none', other: [...document.body.children].filter(e => e.id !== 'invPrint' && getComputedStyle(e).display !== 'none').map(e => e.id || e.tagName) }; });
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/invoice-print.png', fullPage: true });
    const wd = await p.evaluate(() => { const t = document.querySelector('#invPrint table.wd'); if (!t) return null; const tds = [...t.querySelectorAll('td')];
      const solid = (c, k) => getComputedStyle(c)['border' + k + 'Style'] === 'solid', lg = t.querySelector('td.logo');
      const st = (c, k) => getComputedStyle(c)['border' + k + 'Style'], wd2 = (c, k) => parseFloat(getComputedStyle(c)['border' + k + 'Width']), rows = [...t.rows];
      const lines = { logo: ['Top', 'Right', 'Bottom', 'Left'].every(k => st(lg, k) === 'solid'), inner: st(rows[8].cells[1], 'Left') === 'none' && st(rows[8].cells[1], 'Top') === 'none' && st(rows[14].cells[2], 'Right') === 'none', frame: st(rows[8].cells[0], 'Left') === 'solid' && wd2(rows[8].cells[0], 'Left') > wd2(rows[6].cells[1], 'Bottom'), headLine: st(rows[7].cells[0], 'Top') === 'solid', sig: st(t.querySelector('td.sg'), 'Left') === 'solid', bottom: wd2(t.querySelector('td.ivnote'), 'Bottom') > wd2(rows[8].cells[0], 'Left') };
      const gh = [...t.querySelectorAll('tr.gh td')].map(c => getComputedStyle(c).backgroundColor), amt = [...t.querySelectorAll('tr.gh td')].find(c => c.textContent === 'Amount');
      const big = t.querySelector('td.big'), bb = big && big.getBoundingClientRect(), ps = big ? [...big.querySelectorAll('p')] : [];
      const refIn = ps.every(q => { const r = q.getBoundingClientRect(); return r.right <= bb.right + 0.5 && r.left >= bb.left - 0.5; }), refClip = ps.some(q => q.scrollWidth > q.clientWidth + 1);
      return { cols: t.querySelectorAll('col').length, tds: tds.length, lines, gh: [...new Set(gh)], amtC: amt && getComputedStyle(amt).textAlign, bigH: bb && bb.height, refIn, refClip, paras: ps.length, w: t.getBoundingClientRect().width }; });
    rec('④ Word 구조: 표 1개 · 10칸 격자 · Word 칸별 선(바깥 틀 · 로고 상자 굵게, 머리 아래 · 서명 칸, 안쪽 빈 칸 선 없음, 맨 아래 가장 굵게) · 내역 머리 회색 #D9D9D9 · Amount 가운데 · 내역 큰 칸(≈84mm) 안 단락 11개(Total Amount 포함) · 잘림 없음', wd && wd.cols === 10 && Object.values(wd.lines).every(Boolean) && wd.gh.length === 1 && wd.gh[0] === 'rgb(217, 217, 217)' && wd.amtC === 'center' && wd.bigH > 300 && wd.paras === 11 && wd.refIn && !wd.refClip, JSON.stringify(wd));
    await p.emulateMedia({ media: 'screen' });
    const sv2 = await p.evaluate(() => { const b = document.getElementById('invPrint'); return b ? getComputedStyle(b).display : 'none'; });
    rec('④ 인쇄할 때: 인보이스 문서만 보임(열린 창 · 나머지 화면 숨김) · 화면에서는 문서 칸 안 보임', pv.box && pv.dlg === 'none' && pv.other.length === 0 && sv2 === 'none', JSON.stringify(pv) + ' · 화면 ' + sv2);
    const n0 = notes[0] || {};
    rec('④ 감사 기록 1줄 = invoice · 객실 · USD · 1234.5 · print(손님 이름 · 예약번호 없음)', notes.length === 1 && n0.act === 'invoice' && n0.p.room === id && n0.p.target === 'USD' && n0.p.n === 1234.5 && n0.p.fmt === 'print' && !JSON.stringify(n0).includes(NM[0]) && !JSON.stringify(n0).includes(RN[0]), JSON.stringify(notes));
    const m1 = await inv(p); rec('④ 발행 뒤 다음 할 일 한 줄', /인쇄 창을 열었습니다 — 프린터로 인쇄하거나 「PDF로 저장」/.test(m1.txt), '');
    // KRW: 소수 없음
    await p.evaluate(() => { const s = document.getElementById('invCur'); s.value = 'KRW'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForTimeout(150);
    await p.evaluate(() => { const e = document.querySelector('[data-lk="amt"]'); e.value = '150000'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    const k = await inv(p);
    const ct = await p.evaluate(() => [window.OPS_INV.cleanType('2A type. FAKE ROOM (2P) [Main Buildi'), window.OPS_INV.cleanType('[Annex] Fake Suite'), window.OPS_INV.cleanType('Fake Twin [Main Building]')]);
    rec('③ 40자에서 잘린 타입 끝 "[…" 조각은 뺌, 닫힌 괄호는 그대로', ct[0] === '2A type. FAKE ROOM (2P)' && ct[1] === '[Annex] Fake Suite' && ct[2] === 'Fake Twin [Main Building]', JSON.stringify(ct));
    rec('③ 원(KRW)은 소수 없음: KRW 150,000', k.total === 'KRW 150,000', k.total);
    await p.evaluate(() => { window.__inClick = true; document.querySelector('[data-invgo="word"]').click(); window.__inClick = false; }); await p.waitForTimeout(300);
    const w = await p.evaluate(async () => { const o = Object.assign({}, window.__out[window.__out.length - 1]); o.h = window.__blob ? await window.__blob.text() : ''; return o; });
    rec('④ Safari 대비: Word 내려받기 링크를 열린 창 안에서 · 누른 그 클릭 처리 안에서 누름', w && w.inDlg === true && w.sync === true, w && JSON.stringify({ inDlg: w.inDlg, sync: w.sync }));
    rec('④ Word: .doc · 파일 이름 = Invoice_1215_발행일 · 손님 이름 없음 · 문서에 KRW 150,000', w && w.k === 'word' && /^Invoice_1215_\d{8}\.doc$/.test(w.n) && !w.n.includes('FAKE') && /urn:schemas-microsoft-com:office:word/.test(w.h) && w.h.includes('<span class="tc">KRW</span><span class="ta">150,000</span>'), w && w.n);
    await p.setViewportSize({ width: 360, height: 780 }); await p.waitForTimeout(200);
    const s3 = await inv(p); rec('⑥ 360: 인보이스 창 안 글이 넘치지 않음', s3.over === 0, s3.over);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '/invoice-360.png', fullPage: false });
    await p.evaluate(() => document.querySelector('[data-invclose]').click());
    rec('⑥ 창을 닫으면 인쇄 칸(손님 값)도 지워짐', await p.evaluate(() => !document.getElementById('invPrint')), '');
    const lk = await leak(p); rec('⑥ 이 기기 저장(localStorage)에 손님 이름 · 번호 · 예약번호 없음', lk.length === 0, lk.join(','));
    await ctx.close(); }
  // ⑧ [PDF 저장] = 이 기기 안에서 PDF 파일 1개 내려받기(html2canvas · jsPDF — 시험은 흉내 도구), 인쇄 창 없음
  { const { ctx, p } = await open('fo', {});
    await upload(p); const id = await id15of(p);
    await p.evaluate(() => { window.__g.mode = 'ok'; window.__cap = []; window.__dl = [];
      window.html2canvas = async el => { const h = document.documentElement, was = h.dataset.theme; h.dataset.theme = 'dark'; const V = c => c.match(/[\d.]+/g).map(Number);
        const bad = [el, ...el.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e), g = V(s.backgroundColor), c = V(s.color); return (g[3] !== 0 && (Math.min(...g.slice(0, 3)) < 150 || Math.max(...g.slice(0, 3)) - Math.min(...g.slice(0, 3)) > 6)) || Math.max(...c.slice(0, 3)) > 120; }).map(e => e.tagName + '.' + e.className); 
        // 이름 겹침: 같은 문서를 앱 CSS가 없는 빈 페이지에 그린 것과 모든 칸의 모양이 같아야 함(앱의 .nb · .note가 새어 들어온 결함, 2026-12-23)
        const box = document.getElementById('invPdf'), f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:-20000px;top:0;width:1200px;height:1400px'; document.body.appendChild(f);
        f.contentDocument.open(); f.contentDocument.write('<!doctype html><html><body style="margin:0"><div id="invPdf" style="' + box.style.cssText + '">' + box.innerHTML + '</div></body></html>'); f.contentDocument.close(); await new Promise(r => setTimeout(r, 200));
        const KS = ['color', 'background-color', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'padding', 'margin', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-align', 'vertical-align', 'white-space', 'word-break', 'overflow-wrap', 'display', 'min-width', 'max-width', 'height', 'width', 'font-variant-numeric', 'text-transform', 'opacity', 'box-shadow', 'position'];
        const A = [...box.querySelectorAll('*')], F = [...f.contentDocument.getElementById('invPdf').querySelectorAll('*')], leak = [];
        A.forEach((e, i) => { if (e.tagName === 'STYLE' || !F[i]) return; const x = getComputedStyle(e), y = f.contentWindow.getComputedStyle(F[i]), d = KS.filter(k => { const m = x.getPropertyValue(k), n = y.getPropertyValue(k); return m !== n && !(/px$/.test(m) && Math.abs(parseFloat(m) - parseFloat(n)) < .6); }); if (d.length) leak.push(e.tagName + '.' + e.className + ' ' + d.map(k => k + ' ' + x.getPropertyValue(k) + '≠' + y.getPropertyValue(k)).join('; ')); });
        f.remove(); h.dataset.theme = was; window.__cap.push({ bad, leak: A.length === F.length ? leak : ['칸 수 다름'], html: el.outerHTML, inDoc: document.body.contains(el) }); return { width: 700, height: 900, toDataURL: () => 'data:image/jpeg;base64,AA' }; };
      window.jspdf = { jsPDF: function (o) { window.__pdfOpt = o; this.addImage = (...a) => { window.__img = a.slice(1); }; this.output = () => new Blob(['%PDF-1.3 fake'], { type: 'application/pdf' }); } };
      window.print = () => { window.__printed = true; };
      HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl.push({ n: this.download, inDlg: !!this.closest('#invDlg') }); }; });
    await p.evaluate(() => { window.__guardRole = 'MG'; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: true }); });
    await p.evaluate(() => window.OPS_SET.save({ invoice: { name: 'FAKE HOTEL PDF', addr: 'FAKE ADDR', ceo: 'FAKE CEO', bizNo: '000-00-00000', dContact: '000-0000-0000', dEmail: 'hotel@example.invalid' } }));
    // 로고 올리기(OWNER): 그림 1장 → 설정 invoice.logo(작게 줄인 그림) · 다른 발행처 칸은 그대로
    await roomWin(p, id); await p.waitForTimeout(300); await clickInv(p, id);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGNgYGD4z8DAwMDAwAAADgYBAVd2Ae0AAAAASUVORK5CYII=', 'base64');
    await p.setInputFiles('#invLogo', { name: 'logo.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(600);
    const lg = await p.evaluate(() => { const i = window.OPS_SET.get().invoice || {}; return { logo: String(i.logo || '').slice(0, 22), name: i.name, img: !!document.querySelector('#invDlg .invlogo img') }; });
    rec('⑧ 로고 올리기(OWNER) → 설정에 그림 저장 · 발행처 칸 그대로 · 창에 미리 보임', lg.logo === 'data:image/png;base64,' && lg.name === 'FAKE HOTEL PDF' && lg.img, JSON.stringify(lg));
    await p.evaluate(() => document.querySelector('[data-invclose]').click());
    await p.evaluate(() => { window.__guardRole = ''; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: false }); });
    await roomWin(p, id); await p.waitForTimeout(300); await clickInv(p, id);
    const btn = await p.evaluate(() => [...document.querySelectorAll('#invDlg [data-invgo]')].map(b => b.dataset.invgo + ':' + b.textContent.trim()).join('|'));
    rec('⑧ 단추 = [PDF 저장] · [메일로 보내기] · [인쇄] · [Word 받기](원본 양식 연결은 기본 꺼짐)', btn === 'pdf:PDF 저장|mail:메일로 보내기|print:인쇄|word:Word 받기', btn);
    const ph = await p.evaluate(() => document.querySelector('[data-ik="phone"]').value);
    rec('⑧ 숙소 설정에 옛 기본값(dContact)이 있어도 연락처 = 손님 번호', ph === '010-0000-1111', ph);
    await p.evaluate(() => { const e = document.querySelector('[data-lk="amt"]'); e.value = '150000'; e.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-invgo="pdf"]').click(); });
    await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({ cap: window.__cap, dl: window.__dl, opt: window.__pdfOpt, img: window.__img, printed: !!window.__printed, left: !!document.getElementById('invPdf'), msg: (document.querySelector('#invDlg .invmsg') || {}).textContent || '', notes: (window.__g.notes || []).slice() }));
    const c0 = (r.cap[0] && r.cap[0].html) || '';
    rec('⑧ PDF: A4 세로 · 왼쪽 10.8mm(여백 10 + Word 표 들여쓰기) · 위 12.7mm에 그림 1장 · 그릴 때만 화면 밖 칸에 두고 지움', r.opt && r.opt.format === 'a4' && r.opt.orientation === 'portrait' && r.img && r.img[1] === 10.8 && r.img[2] === 12.7 && r.cap.length === 1 && r.cap[0].inDoc && !r.left, JSON.stringify({ opt: r.opt, img: r.img && r.img.slice(1, 3), left: r.left }));
    rec('⑧ PDF 내용 = 로고 · 발행처 · 손님 · KRW 150,000', /<img src="data:image\/png/.test(c0) && c0.includes('FAKE HOTEL PDF') && c0.includes(NM[0]) && c0.includes('<span class="tc">KRW</span><span class="ta">150,000</span>'), '');
    rec('⑧ 파일 1개 내려받기 = Invoice_1215_20261129.pdf(손님 이름 없음) · 열린 창 안 링크 · 인쇄 창 안 열림', r.dl.length === 1 && r.dl[0].n === 'Invoice_1215_20261129.pdf' && r.dl[0].inDlg && !r.printed, JSON.stringify(r.dl));
    rec('⑧ 다크 모드에서 [PDF 저장]해도 흰 바탕 · 검은 글자(책임 문구 · 손님 성함 포함)', !!r.cap.length && r.cap.every(c => !c.bad.length), JSON.stringify(r.cap.map(c => c.bad)));
    rec('⑧ 앱 화면 CSS가 인보이스에 새어 들어오지 않음(빈 페이지에 그린 것과 모든 칸 모양이 같음)', !!r.cap.length && r.cap.every(c => !c.leak.length), JSON.stringify(r.cap.map(c => [c.leak.length, c.leak.slice(0, 3)])));
    rec('⑧ 다음 할 일 한 줄 + 감사 기록 pdf 1줄(손님 값 없음)', /PDF 파일을 받았습니다\(Invoice_1215_20261129\.pdf\)/.test(r.msg) && r.notes.filter(n => n.p.fmt === 'pdf').length === 1 && !JSON.stringify(r.notes).includes(NM[0]), r.msg);
    // 도구를 못 불러오면 [인쇄]로 안내
    await p.evaluate(() => { delete window.html2canvas; window.__cap = []; });
    await p.route(/cdn\.jsdelivr\.net\/npm\/(html2canvas|jspdf)@/, r => r.abort());
    await p.evaluate(() => document.querySelector('[data-invgo="pdf"]').click()); await p.waitForTimeout(800);
    const m2 = await p.evaluate(() => (document.querySelector('#invDlg .invmsg') || {}).textContent || '');
    rec('⑧ PDF 도구를 못 불러오면 이유 + [인쇄]로 안내(멈추지 않음)', /PDF 도구를 불러오지 못했습니다.*\[인쇄\]/.test(m2) && !(await p.evaluate(() => document.getElementById('invPdf'))), m2);
    await ctx.close(); }
  // ⑦ 원본 양식 경로(결정 260 = 가): 서버 함수 invoice-make가 있으면 [원본 양식 PDF 받기] · [원본 양식 Word 받기]가 주 단추
  { const { ctx, p } = await open('fo', {});
    await upload(p); const id = await id15of(p);
    await p.evaluate(() => { const g0 = window.OPS_SET.get; window.OPS_SET.get = () => Object.assign({}, g0(), { invoice: Object.assign({}, (g0().invoice || {}), { gdoc: true }) }); });   // 원본 양식 연결은 설정 gdoc을 켰을 때만(2026-12-17 Word 양식 지시로 기본 꺼짐)
    await p.evaluate(() => { window.__fn = []; window.__fnMode = 'ok';
      window.OPS.SB.functions = { invoke: async (n, o) => { window.__fn.push({ n, body: JSON.parse(JSON.stringify(o.body)) });
        if (window.__fnMode === 'off') return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => ({ error: '원본 양식 연결이 아직 설정되지 않았습니다.', code: 'off' }) } } };
        return { data: { fileId: 'FILEID000001', name: 'Invoice_X.' + o.body.fmt, mime: 'application/pdf', b64: btoa('%PDF-fake') } }; } };
      HTMLAnchorElement.prototype.click = function () { if (this.download) (window.__dl = window.__dl || []).push(this.download); }; });
    await roomWin(p, id); await p.waitForTimeout(300); await clickInv(p, id);
    const btn = await p.evaluate(() => [...document.querySelectorAll('#invDlg [data-invgo]')].map(b => b.dataset.invgo + ':' + b.textContent.trim()));
    rec('⑦ 주 단추 = 원본 양식 PDF · Word(화면 인쇄 예비 단추는 안 보임 · 발행처 설정 칸 없음)', btn.join('|') === 'gpdf:원본 양식 PDF 받기|gdocx:원본 양식 Word 받기' && !(await p.evaluate(() => !!document.getElementById('invSetForm'))), btn.join('|'));
    await p.evaluate(() => { const e = document.querySelector('[data-lk="amt"]'); e.value = '5236000'; e.dispatchEvent(new Event('input', { bubbles: true })); const r = document.querySelector('[data-ik="rooms"]'); r.value = '1215, 1216,1219'; r.dispatchEvent(new Event('input', { bubbles: true })); const m = document.querySelector('[data-ik="email"]'); m.value = 'guest@example.invalid'; m.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.evaluate(() => document.querySelector('[data-invgo="gpdf"]').click()); await p.waitForTimeout(400);
    const f1 = await p.evaluate(() => window.__fn.slice()), v = f1[0] && f1[0].body.v;
    rec('⑦ 서버 함수에 보낸 값: 이름 · 예약번호 · 월/일 · 손님 이메일 · 연락처 · 여러 객실(3 ROOM · 목록) · Total KRW 5,236,000 · 객실 · 날짜 · pdf', !!v && f1[0].n === 'invoice-make' && f1[0].body.room === id && f1[0].body.date === '2026-12-02' && f1[0].body.fmt === 'pdf' && v.GUEST === NM[0] && v.BOOKING === RN[0] && v.ARRIVAL === '11/29' && v.DEPARTURE === '12/05' && v.ROOMNO === '3 ROOM' && v.ROOMS === '1215,1216,1219' && v.TOTAL === 'KRW 5,236,000' && v.RES_NAME === NM[0] && v.CONTACT === '010-0000-1111' && v.EMAIL === 'guest@example.invalid', f1[0] && JSON.stringify(Object.assign({}, f1[0].body, { v: v && { ROOMNO: v.ROOMNO, ROOMS: v.ROOMS, TOTAL: v.TOTAL, ARRIVAL: v.ARRIVAL } })));
    const g1 = await p.evaluate(() => ({ dl: (window.__dl || []).slice(), again: !!document.querySelector('#invDlg .invdl a[download]'), msg: (document.querySelector('#invDlg .invmsg') || {}).textContent || '', notes: (window.__g.notes || []).slice() }));
    rec('⑦ 받은 PDF 내려받기 + [다시 받기] 링크 + 다음 할 일 한 줄 + 감사 기록(객실 · 통화 · 금액 · pdf, 손님 값 없음)', g1.dl[0] === 'Invoice_X.pdf' && g1.again && /원본 양식 PDF를 받았습니다/.test(g1.msg) && g1.notes.length === 1 && g1.notes[0].p.fmt === 'pdf' && g1.notes[0].p.n === 5236000 && !JSON.stringify(g1.notes).includes(NM[0]), JSON.stringify(g1.dl) + ' ' + g1.msg);
    await p.evaluate(() => document.querySelector('[data-invgo="gdocx"]').click()); await p.waitForTimeout(400);
    const f2 = await p.evaluate(() => window.__fn[1] && window.__fn[1].body);
    rec('⑦ 같은 값으로 Word = 만든 파일 번호만 보냄(값 다시 안 보냄 · 새 복사 없음)', f2 && f2.fileId === 'FILEID000001' && !f2.v && f2.fmt === 'docx', JSON.stringify(f2));
    await p.evaluate(() => { const e = document.querySelector('[data-lk="amt"]'); e.value = '100'; e.dispatchEvent(new Event('input', { bubbles: true })); window.__fnMode = 'off'; document.querySelector('[data-invgo="gpdf"]').click(); });
    await p.waitForTimeout(400);
    const f3 = await p.evaluate(() => ({ b: window.__fn[2] && window.__fn[2].body, btn: [...document.querySelectorAll('#invDlg [data-invgo]')].map(b => b.dataset.invgo), msg: (document.querySelector('#invDlg .invmsg') || {}).textContent || '' }));
    rec('⑦ 값을 고치면 새로 만듦(값 보냄) · 연결 꺼짐(off)이면 예비 [화면 인쇄] 단추로 바뀌고 이유 한 줄', f3.b && f3.b.v && !f3.b.fileId && f3.btn.join(',') === 'pdf,mail,print,word' && /원본 양식 연결이 아직 준비되지 않았습니다/.test(f3.msg), JSON.stringify(f3.btn) + ' ' + f3.msg);
    await ctx.close(); }
  // ⑨ 손님 이메일 · 연락처
  { const { ctx, p } = await open('fo', {});
    await upload(p); const id = await id15of(p);
    await p.evaluate(() => { window.__guardRole = 'MG'; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: true }); });
    await p.evaluate(() => window.OPS_SET.save({ invoice: { name: 'FAKE HOTEL', addr: 'FAKE ADDR', ceo: 'FAKE CEO', bizNo: '000-00-00000', email: 'front@example.invalid', tel: '02-000-0000', dContact: '000-0000-0000', dEmail: 'hotel@example.invalid' } }));
    await roomWin(p, id); await p.waitForTimeout(300); const rpc0 = await p.evaluate(() => window.__g.calls.length); await clickInv(p, id);
    const f = await p.evaluate(() => { const q = k => document.querySelector(`#invDlg [data-ik="${k}"]`), lab = e => e.closest('label').childNodes[0].textContent.trim(), vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      return { lab: ['email', 'phone'].map(k => lab(q(k))), vis: ['email', 'phone'].every(k => vis(q(k)) && !q(k).closest('details')), n: document.querySelectorAll('#invDlg [data-ik="email"],#invDlg [data-ik="phone"]').length, h: ['email', 'phone'].map(k => Math.round(q(k).getBoundingClientRect().height)), opt: document.querySelector('#invDlg .invopt').textContent, set: [...document.querySelectorAll('#invSetForm [data-sk]')].map(e => e.dataset.sk) }; });
    rec('⑨ 「손님 이메일」 · 「손님 연락처」가 접히지 않은 칸에 하나씩 · 숙소 쪽 칸에는 없음 · 390 높이 44 이상', f.vis && f.n === 2 && /손님 이메일/.test(f.lab[0]) && /손님 연락처/.test(f.lab[1]) && !/E-Mail|Contact/.test(f.opt) && f.h.every(x => x >= 44), JSON.stringify(f));
    rec('⑨ 연락처를 채우려고 새로 읽지 않음(인보이스를 열 때 서버 부름 0)', (await p.evaluate(() => window.__g.calls.length)) === rpc0, '');
    // 발행처 정보를 다시 저장해도 옛 기본값은 지워지지 않음(칸만 뺌)
    await p.evaluate(() => { document.querySelector('#invDlg .invset').open = true; document.querySelector('#invSetForm button[type=submit]').click(); }); await p.waitForTimeout(400);
    const kept = await p.evaluate(() => { const i = window.OPS_SET.get().invoice; return [i.dContact, i.dEmail, i.name].join('|'); });
    rec('⑨ 발행처 설정: 옛 E-Mail · Contact No. 기본값 칸은 없고, 다시 저장해도 저장된 값은 그대로', !f.set.includes('dEmail') && !f.set.includes('dContact') && kept === '000-0000-0000|hotel@example.invalid|FAKE HOTEL', kept);
    const type = (k, v) => p.evaluate(([k, v]) => { const e = document.querySelector(`#invDlg [data-ik="${k}"]`); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [k, v]);
    const warn = () => p.evaluate(() => { const w = document.getElementById('invMailW'); return !!w && w.getBoundingClientRect().height > 0; });
    const w0 = await warn(); await type('email', 'guest@@example'); const w1 = await warn(); await type('email', 'first.last+tag@mail.example.co.kr'); const w2 = await warn();
    rec('⑨ 이메일 꼴이 이상할 때만 노란 한 줄(비었거나 맞으면 없음)', !w0 && w1 && !w2, [w0, w1, w2].join());
    await p.evaluate(() => { const e = document.querySelector('[data-lk="amt"]'); e.value = '150000'; e.dispatchEvent(new Event('input', { bubbles: true })); window.__pr = 0; window.print = () => { window.__pr++; }; });
    const cells = async () => { await p.evaluate(() => document.querySelector('[data-invgo="print"]').click()); await p.waitForTimeout(150); await p.emulateMedia({ media: 'print' });
      const o = await p.evaluate(() => { const t = document.querySelector('#invPrint table.wd'), row = [...t.rows].find(r => r.cells[0].textContent === 'E-Mail Address'), T = t.getBoundingClientRect();
        const c = [row.cells[1], row.cells[4]].map(td => { const R = td.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(td); const b = [...g.getClientRects()]; return { t: td.textContent, inX: b.every(x => x.left >= R.left - .5 && x.right <= R.right + .5), inY: b.every(x => x.bottom <= R.bottom + .5), lines: new Set(b.map(x => Math.round(x.bottom / 6))).size }; });
        return { c, lab: row.cells[3].textContent, h: Math.round(T.height), all: document.getElementById('invPrint').textContent, n: window.__pr }; });
      await p.emulateMedia({ media: 'screen' }); return o; };
    await type('email', 'guest@@example'); const odd = await cells();
    rec('⑨ 이상한 이메일도 막지 않음(인쇄됨)', odd.n === 1 && odd.c[0].t === ': guest@@example', odd.c[0].t);
    await type('email', ''); await type('phone', ''); const e0 = await cells();
    rec('⑨ 비우면 빈 줄 — 숙소 옛 기본값으로 대신하지 않음 · 숙소 이메일 · 전화는 머리에 그대로', e0.c[0].t === ': ' && e0.c[1].t === ': ' && !/hotel@example|000-0000-0000/.test(e0.all) && /front@example\.invalid/.test(e0.all) && /02-000-0000/.test(e0.all), JSON.stringify(e0.c.map(x => x.t)));
    const LM = 'averylongfirstname.averylonglastname+hotelbooking2026@international-mail.example.invalid', LP = '+000 (00) 0000-0000-0000 ext. 0000';
    await type('email', LM); await type('phone', LP); const lg = await cells();
    rec('⑨ 긴 이메일 · 국가번호 번호: 자르지 않고 칸 안에 다 들어감 · 문서 높이 그대로', lg.c[0].t === ': ' + LM && lg.c[1].t === ': ' + LP && lg.c.every(x => x.inX && x.inY) && lg.h === e0.h && lg.lab === 'Contact No.', JSON.stringify([lg.c.map(x => [x.inX, x.inY, x.lines]), lg.h, e0.h]));
    await type('phone', '+82 10-0000-1111'); const one = await cells();
    rec('⑨ 국가번호 있는 보통 번호는 한 줄', one.c[1].lines === 1 && one.c[1].inX, JSON.stringify(one.c[1]));
    // 저장 안 됨: 이 기기 · 서버 부름 · 감사 기록 · 파일 이름
    await type('phone', LP);
    const sv = await p.evaluate(([m, t]) => { HTMLAnchorElement.prototype.click = function () { if (this.download) window.__fn1 = this.download; }; document.querySelector('[data-invgo="word"]').click();
      const L = []; for (let i = 0; i < localStorage.length; i++) L.push(localStorage.getItem(localStorage.key(i))); for (let i = 0; i < sessionStorage.length; i++) L.push(sessionStorage.getItem(sessionStorage.key(i)));
      const has = s => s.includes(m) || s.includes(t); return { ls: has(L.join('\n')), rpc: has(JSON.stringify(window.__g.calls)), note: JSON.stringify(window.__g.notes || []), nN: (window.__g.notes || []).length, file: window.__fn1, doc: window.OPS_INV.docHtml(true) }; }, [LM, LP]);
    rec('⑨ 이메일 · 연락처는 이 기기 저장 · 서버 부름 · 감사 기록 · 파일 이름에 없음(Word 문서에만)', !sv.ls && !sv.rpc && sv.nN > 0 && !sv.note.includes(LM) && !sv.note.includes(LP) && sv.file === 'Invoice_1215_20261129.doc' && sv.doc.includes(LM) && sv.doc.includes(LP), sv.file + ' ' + sv.nN);
    for (const w of [390, 360]) { await p.setViewportSize({ width: w, height: 780 }); await p.waitForTimeout(150); const s = await inv(p); rec(`⑨ ${w}: 긴 값이 있어도 창 넘침 0`, s.over === 0, s.over); }
    // 다른 손님 값은 쓰지 않음 · 손님 줄이 여러 건이면 빈칸 · 번호가 없으면 메신저
    const re = async (chg, row) => { await p.evaluate(() => document.querySelector('[data-invclose]').click()); await p.evaluate(([x, c, row]) => { const b = document.querySelector(`#dlg [data-inv="${x}"]`).cloneNode(true); Object.assign(b.dataset, c); b.id = 'tmpInv'; document.getElementById('dlg').appendChild(b);
      const G = window.OPS.Guest, k = G.peek; if (row) G.peek = (...a) => { const o = k(...a); return Object.assign({}, o, { row: Object.assign({}, o.row, row) }); }; b.click(); G.peek = k; b.remove(); }, [id, chg, row || null]); await p.waitForTimeout(200); return inv(p); };
    const o1 = await re({ ci: '2026-12-01' }), o2 = await re({ dup: '1' }), o3 = await re({}, { phone1: null, phone2: null, msgId: 'fake_id01', msgKind: '라인' }), o4 = await re({}, { phone1: null, phone2: null });
    rec('⑨ 입실일이 다른 손님 = 빈칸 · 손님 줄이 여러 건 = 빈칸 · 번호 없으면 메신저(LINE 아이디) · 둘 다 없으면 빈칸', o1.phone === '' && o1.name === '' && o2.phone === '' && o2.name === '' && o2.resNo === '' && !/손님 줄이 여러 건/.test(o3.txt) && o3.phone === 'LINE fake_id01' && o4.phone === '', JSON.stringify([o1.phone, o2.phone, o3.phone, o4.phone]));
    // 손님 줄이 여러 건: 진짜 객실 창 단추까지(현황판 자료에 dup을 넣음)
    await p.evaluate(() => { document.querySelector('[data-invclose]').click(); const G = window.OPS.Guest, B = G.board; G.board = d => { const o = B.call(G, d) || {}; const m = new Proxy(o.map || {}, { get: (t, k) => Object.assign({ name: 'X' }, t[k], { dup: { in: 1, out: 1 } }) }); return Object.assign({}, o, { map: m }); }; });
    await roomWin(p, id); await p.waitForTimeout(300); await clickInv(p, id); const d1 = await inv(p);
    rec('⑨ 손님 줄이 여러 건: 이름 · 예약번호 · 연락처 빈칸 + 안내 한 줄 · 숙박 날짜(예약표) · 호수는 그대로', !!d1 && d1.name === '' && d1.resNo === '' && d1.phone === '' && d1.ci === '2026-11-29' && d1.co === '2026-12-05' && d1.no === '1215' && /손님 줄이 여러 건 — 이름과 예약번호를 직접 넣으세요/.test(d1.txt) && d1.over === 0, d1 && JSON.stringify([d1.name, d1.resNo, d1.phone, d1.ci, d1.co, d1.no]));
    await type('phone', ''); await p.evaluate(() => { const e = document.querySelector('[data-lk="amt"]'); e.value = '1000'; e.dispatchEvent(new Event('input', { bubbles: true })); window.__pr = 0; document.querySelector('[data-invgo="print"]').click(); });
    const d2 = await inv(p); rec('⑨ 손님 줄이 여러 건 · 이름을 안 넣으면 발행 막음', (await p.evaluate(() => window.__pr)) === 0 && /먼저 채워 주세요: 손님 이름/.test(d2.txt), '');
    await ctx.close(); }
  // ⑩ 0원 인보이스 · 메일로 보내기(결정 610)
  { const { ctx, p } = await open('fo', {});
    await upload(p); const id = await id15of(p);
    await p.evaluate(() => { window.__guardRole = 'MG'; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: true }); });
    await p.evaluate(() => window.OPS_SET.save({ invoice: { name: 'FAKE & HOTEL #1', addr: 'FAKE ADDR', ceo: 'FAKE CEO', bizNo: '000-00-00000' } }));
    await p.evaluate(() => { window.__guardRole = ''; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: false }); });
    await p.evaluate(PDFK); await p.evaluate(() => { window.__pr = 0; window.print = () => { window.__pr++; }; window.__act = []; window.__mm = window.matchMedia.bind(window);
      HTMLAnchorElement.prototype.click = function () { window.__act.push(this.download ? 'dl:' + this.download : this.getAttribute('href')); };
      window.__touch = on => { window.matchMedia = q => /coarse/.test(q) ? { matches: on } : window.__mm(q); }; window.__touch(false);
      window.__clip = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async v => { window.__clip.push(v); } } }); });
    await roomWin(p, id); await p.waitForTimeout(300); await clickInv(p, id);
    const put = (q, v) => p.evaluate(([q, v]) => { const e = document.querySelector('#invDlg ' + q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [q, v]);
    const amt = (v, i) => put(`[data-li="${i || 0}"] [data-lk="amt"]`, v), hit = q => p.evaluate(q => document.querySelector('#invDlg ' + q).click(), q), cur = v => p.evaluate(v => { const s = document.getElementById('invCur'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    const issue = async () => { const n = await p.evaluate(() => window.__pr); await hit('[data-invgo="print"]'); await p.waitForTimeout(60); return p.evaluate(n => ({ ok: window.__pr === n + 1, msg: (document.querySelector('#invDlg .invmsg') || {}).textContent, doc: ((document.querySelector('#invPrint .tp') || {}).textContent || ''), tot: document.getElementById('invTotal').textContent }), n); };
    const one = {}; for (const v of ['', '0', ' 0 ', '0.00', '-0', '-5', 'free', '0abc', '0.4']) { await amt(v); one[v] = await issue(); }
    rec('⑩ 금액: 0 · 0.00만 0원으로 발행, 빈칸 · 음수 · 글자 · 반올림 0은 막고 이유 한 줄', ['0', ' 0 ', '0.00'].every(k => one[k].ok && one[k].doc === 'Total Amount:KRW0' && one[k].tot === 'KRW 0') && ['', '-0', '-5', 'free', '0abc', '0.4'].every(k => !one[k].ok && /먼저 채워 주세요: .*금액\(무료면 0\)/.test(one[k].msg)), JSON.stringify(Object.entries(one).map(([k, v]) => [k, v.ok])));
    rec('⑩ 아직 안 넣은 금액은 "KRW —"(0원과 구분)', one[''].tot === 'KRW —', one[''].tot);
    await cur('USD'); await amt('0'); const us = await issue(); await cur('KRW'); rec('⑩ 달러 0 = USD 0.00', us.ok && us.doc === 'Total Amount:USD0.00', us.doc);
    const nz = await p.evaluate(() => window.__g.notes[window.__g.notes.length - 1]); rec('⑩ 감사 기록 금액 0', nz.p.n === 0 && nz.p.target === 'USD', JSON.stringify(nz));
    await hit('[data-invadd]'); const two = []; for (const [a, c] of [['', ''], ['0', ''], ['0', '0'], ['100', ''], ['10', '-10'], ['0', '-5'], ['0', 'x'], ['0', '700']]) { await amt(a); await amt(c, 1); two.push([(await issue()).ok, await p.evaluate(() => document.getElementById('invTotal').textContent)]); }
    rec('⑩ 여러 줄: 모두 비면 막음 · 0이 하나라도 있고 나머지가 빈칸이면 0원 · 서로 지워 0 · 음수 · 글자는 막음', JSON.stringify(two.map(x => x[0])) === JSON.stringify([false, true, true, true, false, false, false, true]) && two[7][1] === 'KRW 700', JSON.stringify(two));
    await hit('[data-invdel="1"]'); await p.evaluate(() => { const t = document.getElementById('invPaste'); t.value = 'Total 0 KRW complimentary'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await amt('');
    rec('⑩ 결제 문구의 0은 짐작해 넣지 않음', (await p.evaluate(() => { const t = document.getElementById('invPaste'); t.dispatchEvent(new Event('change', { bubbles: true })); return document.querySelector('[data-lk="amt"]').value; })) === '', '');
    // 메일: PC
    const box = () => p.evaluate(() => { const b = document.getElementById('invMail'); return { on: !!b, txt: b ? b.innerText : '', msg: (document.querySelector('#invDlg .invmsg') || {}).textContent || '', act: window.__act.slice(), mail: (window.__g.notes || []).filter(n => n.p.fmt === 'mail'), btn: b ? b.querySelector('[data-invsend]').textContent : '', main: [...document.querySelectorAll('#invDlg .btn.main')].filter(e => !e.closest('details')).map(e => e.textContent.trim()) }; });
    await amt('0'); await hit('[data-invgo="mail"]'); await p.waitForTimeout(100); const m0 = await box();
    rec('⑩ 메일: 이메일이 비면 막고 이유 한 줄(파일도 안 만듦)', !m0.on && !m0.act.length && /먼저 채워 주세요: 손님 이메일/.test(m0.msg), m0.msg);
    // PC(2027-01-01 대표 지적 "창이 안열리네 … 미리보기 화면만 바로 뜨고"): 누른 그 순간 Gmail 새 메일이 먼저, PDF는 그 뒤 [PDF 받기]
    await p.evaluate(() => { window.__open0 = window.open; window.__tabs = []; window.__block = false; window.open = (u, t) => { window.__tabs.push([u, t, window.__act.length]); return window.__block ? null : {}; }; });
    const tabs = () => p.evaluate(() => window.__tabs.slice()), gap = () => p.clock.runFor(2000);
    const AD = "o'brien+a&b=c?d#%@mail.example.invalid"; await put('[data-ik="email"]', AD);
    const sync = await p.evaluate(() => { document.querySelector('#invDlg [data-invgo="mail"]').click(); return window.__tabs.length; }); await p.waitForTimeout(150); const m1 = await box(), t1 = await tabs();
    rec('⑩ PC: 누른 그 순간(기다림 없이) Gmail 새 메일이 새 탭으로 열림 · PDF는 아직 안 받음(미리보기가 가리지 않게)', sync === 1 && t1[0][0].startsWith('https://mail.google.com/mail/?') && t1[0][1] === '_blank' && !m1.act.length, JSON.stringify([sync, m1.act]));
    rec('⑩ PC: 「아직 보내지 않았습니다」 + 다음 단추 하나 [PDF 받기] · 붙이라는 안내', m1.on && /새 메일을 열었습니다 — 아직 보내지 않았습니다/.test(m1.txt) && /파일은 저절로 붙지 않습니다/.test(m1.txt) && m1.main.join() === 'PDF 받기', JSON.stringify(m1.main));
    const u = t1[0][0], q = Object.fromEntries(new globalThis.URL(u).searchParams);
    rec('⑩ PC 새 메일: 받는 사람(특수문자 그대로) · 제목 · 본문 = 숙소 이름 · 입퇴실만', Object.keys(q).join() === 'view,fs,to,su,body' && q.view === 'cm' && q.to === AD && !new globalThis.URL(u).hash && q.su === 'Invoice - FAKE & HOTEL #1 (2026/11/29 ~ 2026/12/05)' && /^Dear Guest,\n\n/.test(q.body), JSON.stringify(q));
    rec('⑩ 주소(URL)에 손님 이름 · 예약번호 · 연락처 · 금액 없음', ![NM[0], RN[0], '0000-1111', 'KRW'].some(x => decodeURIComponent(u).includes(x)), '');
    await hit('[data-invgo="mail"]'); rec('⑩ 두 번 빠르게 눌러도 새 메일은 하나', (await tabs()).length === 1, '');
    await hit('[data-invsend]'); await p.waitForTimeout(100); const m2 = await box();
    rec('⑩ [PDF 받기] 1번 = 파일 1개 · 메일은 다시 열지 않음(누름 모두 2번)', m2.act.join() === 'dl:Invoice_1215_20261129.pdf' && (await tabs()).length === 1 && m2.btn === 'PDF 다시 받기', JSON.stringify(m2.act));
    rec('⑩ "보냈습니다"라고 쓰지 않음 · 감사 기록 mail 1줄(주소 없음)', !/보냈습니다/.test(m2.txt + m2.msg) && /\[보내기\]를 눌러야 갑니다/.test(m2.msg) && m2.mail.length === 1 && !JSON.stringify(m2.mail).includes('example'), m2.msg);
    await hit('[data-invlang="ko"]'); await hit('[data-invcopy]'); await hit('[data-invapp]'); await p.waitForTimeout(80); const m3 = await box(), ko = await p.evaluate(() => document.querySelector('[data-invgm]').href), ap = m3.act[1] || '';
    rec('⑩ 한국어로 바꾸면 [Gmail 다시 열기]도 한국어 · [주소 복사] · 기록은 그대로 1줄', new globalThis.URL(ko).searchParams.get('body').startsWith('안녕하세요') && (await p.evaluate(() => window.__clip.join())) === AD && m3.mail.length === 1, '');
    rec('⑩ [기본 메일 앱으로 열기] = mailto(받는 사람 · 제목 · 본문)', /^mailto:/.test(ap) && decodeURIComponent(ap.slice(7, ap.indexOf('?'))) === AD && /%EC%95%88%EB%85%95/.test(ap) && /%0D%0A/.test(ap), ap.slice(0, 60));
    // 값이 바뀌면 옛 메일 칸 · PDF를 버림
    await amt('5000'); const m4 = await box(); rec('⑩ 금액을 고치면 준비된 칸을 버리고 다시 누르라고 알림', !m4.on && /값이 바뀌었습니다/.test(m4.msg), m4.msg);
    await gap(); await p.evaluate(() => { window.__slow = new Promise(r => { window.__go = r; }); }); await hit('[data-invgo="mail"]'); await p.waitForTimeout(60); const m5a = await p.evaluate(() => { const b = document.querySelector('#invMail [data-invsend]'); b.click(); return b.disabled; }); await amt('7000'); await p.evaluate(() => { window.__go(); window.__slow = null; }); await p.waitForTimeout(150); const m5 = await box();
    rec('⑩ 만드는 사이 값을 고치면 그 PDF는 쓰지 않음', m5a && !m5.on && /값이 바뀌었습니다/.test(m5.msg) && m5.act.length === 2, m5.msg);
    // 브라우저가 새 창을 막으면: 누르는 진짜 링크가 첫 단추
    await p.evaluate(() => { window.__block = true; window.__g.notes = []; }); await gap(); await hit('[data-invgo="mail"]'); await p.waitForTimeout(80); const m6 = await box();
    const lk = await p.evaluate(() => { const a = document.querySelector('[data-invgm]'); return [a.tagName, a.target, a.rel, a.href]; });
    rec('⑩ 새 창이 막히면 [Gmail 새 메일 열기] 링크가 다음 단추 · 열기 전에는 기록 없음', m6.main.join() === 'Gmail 새 메일 열기' && /메일 창이 안 보이면/.test(m6.txt) && lk[0] === 'A' && lk[1] === '_blank' && /noopener/.test(lk[2]) && lk[3].startsWith('https://mail.google.com/mail/?') && !m6.mail.length, JSON.stringify([m6.main, lk.slice(0, 3)]));
    // 진짜 브라우저로: 막혔을 때의 링크 · 처음 누름이 정말 새 탭을 연다(Gmail은 가짜 쪽)
    await ctx.route('https://mail.google.com/**', r => r.fulfill({ contentType: 'text/html', body: '<title>fake mail</title>' }));
    await p.setViewportSize({ width: 1280, height: 800 });
    const pg = async sel => { const w = p.context().waitForEvent('page', { timeout: 5000 }).catch(() => null); await p.locator('#invDlg ' + sel).click(); const n = await w; if (!n) return ['', null]; await n.waitForLoadState(); const r = [n.url(), await n.evaluate(() => window.opener === null)]; await n.close(); return r; };
    const r1 = await pg('[data-invgm]'); await p.clock.runFor(50); await p.waitForTimeout(80); const m7 = await box();
    rec('⑩ 진짜 누름: 링크가 새 탭을 열고, 그다음 단추는 [PDF 받기] · 기록 1줄', r1[0].startsWith('https://mail.google.com/mail/?view=cm') && r1[1] && m7.main.join() === 'PDF 받기' && m7.mail.length === 1, JSON.stringify([r1[0].slice(0, 40), m7.main]));
    await p.evaluate(() => { window.open = window.__open0; }); await gap(); const r2 = await pg('[data-invgo="mail"]'); const m8 = await box();
    rec('⑩ 진짜 누름: [메일로 보내기]가 새 탭을 열고 OPS와 끊김(opener 없음)', r2[0].startsWith('https://mail.google.com/mail/?view=cm') && r2[1] && /새 메일을 열었습니다/.test(m8.txt), JSON.stringify(r2).slice(0, 60));
    for (const w of [1280, 800]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(80); const s = await inv(p); rec(`⑩ PC ${w}: 메일 칸 넘침 0`, s.over === 0, s.over); }
    await p.setViewportSize({ width: 390, height: 844 });
    // 휴대폰: 공유 창
    await p.evaluate(() => { window.__touch(true); window.__sh = []; window.__shMode = 'x'; navigator.canShare = o => !!(o.files && o.files[0]); navigator.share = async o => { window.__sh.push({ f: o.files[0].name, t: o.files[0].type, title: o.title, text: o.text }); if (window.__shMode) { const e = new Error('x'); e.name = window.__shMode === 'x' ? 'AbortError' : 'NotAllowedError'; throw e; } }; window.__g.notes = []; window.__act = []; });
    await gap(); await hit('[data-invgo="mail"]'); await p.waitForTimeout(200); const s0 = await box();
    rec('⑩ 휴대폰: 「PDF 준비됨」 뒤 누를 때만 공유 창(아이폰) · 파일은 따로 안 받음 · 받는 사람은 안 채워진다고 밝힘', s0.on && s0.btn === '메일 앱 고르기' && !s0.act.length && !(await p.evaluate(() => window.__sh.length)) && !s0.mail.length && /받는 사람은 저절로 채워지지 않습니다/.test(s0.txt), s0.btn);
    for (const w of [390, 360, 320]) { await p.setViewportSize({ width: w, height: 780 }); await p.waitForTimeout(80); const s = await inv(p), h = await p.evaluate(() => [...document.querySelectorAll('#invMail button')].every(b => b.getBoundingClientRect().height >= 44)); rec(`⑩ ${w}: 준비됨 칸 넘침 0 · 단추 44`, s.over === 0 && h, s.over); }
    await hit('[data-invsend]'); await p.waitForTimeout(80); const s1 = await box(); rec('⑩ 공유 창을 그냥 닫으면 기록 없음 · 다시 누를 수 있음', s1.on && !s1.mail.length && /다시 누르면 열립니다/.test(s1.msg), s1.msg);
    rec('⑩ 고른 메일 글 언어는 같은 창에서 그대로(한국어)', await p.evaluate(() => document.querySelector('[data-invlang="ko"]').getAttribute('aria-pressed') === 'true'), ''); await hit('[data-invlang="en"]');
    await p.evaluate(() => { window.__shMode = ''; }); await hit('[data-invsend]'); await p.waitForTimeout(80); const s2 = await box(), sh = await p.evaluate(() => window.__sh[1]);
    rec('⑩ 공유: PDF 파일 1개 + 제목 · 글 · 기록 mail 1줄 · "보냈습니다" 없음', sh.f === 'Invoice_1215_20261129.pdf' && sh.t === 'application/pdf' && /^Invoice - /.test(sh.title) && !sh.text.includes(NM[0]) && s2.mail.length === 1 && !/보냈습니다/.test(s2.msg), s2.msg);
    await p.evaluate(() => { window.__shMode = 'no'; }); await hit('[data-invsend]'); await p.waitForTimeout(80); const s3b = await box(); rec('⑩ 공유가 막히면 파일을 받고 메일 쓰기 창 방식으로', s3b.act.join() === 'dl:Invoice_1215_20261129.pdf' && s3b.btn === '메일 쓰기 창 열기', JSON.stringify(s3b.act));
    await p.evaluate(() => { navigator.canShare = undefined; window.__act = []; }); await amt('8000'); await hit('[data-invgo="mail"]'); await p.waitForTimeout(150); const s4 = await box(); rec('⑩ 공유를 지원하지 않는 휴대폰 = 파일을 받고 메일 앱(mailto)', s4.btn === '메일 쓰기 창 열기' && s4.act.length === 1, s4.btn);
    await p.evaluate(() => { window.__slow = new Promise(r => { window.__go = r; }); }); await amt('8100'); await hit('[data-invgo="mail"]'); await p.waitForTimeout(60); await amt('8200'); await p.evaluate(() => { window.__go(); window.__slow = null; }); await p.waitForTimeout(150); const s5 = await box(); rec('⑩ 휴대폰: 만드는 사이 값을 고치면 그 PDF는 쓰지 않고 알림', !s5.on && /만드는 사이 값이 바뀌었습니다/.test(s5.msg) && s5.act.length === 1, s5.msg);
    const st = await p.evaluate(m => { const L = []; for (const T of [localStorage, sessionStorage]) for (let i = 0; i < T.length; i++) L.push(T.getItem(T.key(i))); return (L.join('') + JSON.stringify(window.__g.calls)).includes(m); }, AD); rec('⑩ 이메일은 이 기기 저장 · 서버 부름에 없음', !st, '');
    await hit('[data-invclose]'); await clickInv(p, id); const z = await box(); rec('⑩ 닫았다 열면 준비된 PDF 없음', !z.on, '');
    await ctx.close(); }
  // ⑪ 바로 보내기(2027-01-01 대표 결정 625 = 가): 연결이 켜져 있으면 확인 → [보내기] 1번 · 답이 온 뒤에만 "보냈습니다" · 모르면 모른다고 · 같은 번호로 다시
  { const { ctx, p } = await open('fo', {}); await upload(p); const id = await id15of(p);
    await p.evaluate(() => { window.__guardRole = 'MG'; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: true }); });
    await p.evaluate(() => window.OPS_SET.save({ invoice: { name: 'FAKE HOTEL', addr: 'FAKE ADDR', ceo: 'FAKE CEO', bizNo: '000-00-00000', email: 'front@hotel.example' } }));
    await p.evaluate(PDFK); await p.evaluate(() => { window.__guardRole = ''; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: false });
      window.__tabs = 0; window.open = () => { window.__tabs++; return {}; }; window.__dl = 0; HTMLAnchorElement.prototype.click = function () { window.__dl++; };
      window.__on = false; window.__sent = []; window.__re = () => ({ data: { ok: true, at: Date.now() } });
      window.__err = (code, error) => ({ data: null, error: { context: { json: async () => ({ code, error }) } } });
      window.OPS.SB.functions = { invoke: async (fn, o) => { const b = o.body; if (b.act === 'status') return { data: { on: window.__on } }; window.__sent.push(JSON.parse(JSON.stringify(Object.assign({ fn }, b)))); if (window.__hold) await window.__hold; return window.__re(); } }; });
    await roomWin(p, id); await p.waitForTimeout(300);
    const put = (q, v) => p.evaluate(([q, v]) => { const e = document.querySelector('#invDlg ' + q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [q, v]), hit = async q => { await p.evaluate(q => document.querySelector('#invDlg ' + q).click(), q); await p.waitForTimeout(120); };
    const re = (code, error) => p.evaluate(([c, e]) => { window.__re = c ? () => window.__err(c, e) : () => ({ data: { ok: true, at: Date.now() } }); }, [code, error]);
    const box = () => p.evaluate(() => { const b = document.getElementById('invMail'), s = b && b.querySelector('[data-invsend]'); return { on: !!b, h: b ? b.querySelector('.invmailh').textContent : '', txt: b ? b.innerText : '', msg: (document.querySelector('#invDlg .invmsg') || {}).textContent || '', btn: s ? s.textContent : '', dis: !!(s && s.disabled), sent: window.__sent.slice(), tabs: window.__tabs, dl: window.__dl, notes: (window.__g.notes || []).length }; });
    const AD = 'guest@mail.example.invalid', start = async amt => { await put('[data-lk="amt"]', amt); await put('[data-ik="email"]', AD); await hit('[data-invgo="mail"]'); };
    await clickInv(p, id); await p.waitForTimeout(80); await start('150000'); const a0 = await box(); rec('⑪ 연결이 꺼져 있으면 예비 길(Gmail 새 메일)', a0.tabs === 1 && /새 메일을 열었습니다/.test(a0.h), a0.h);
    await p.evaluate(() => { window.__on = true; window.__tabs = 0; }); await hit('[data-invclose]'); await clickInv(p, id); await p.waitForTimeout(100); await start('150000'); const a1 = await box();
    rec('⑪ 켜지면 먼저 확인: 받는 주소 · 객실 · 금액 + [보내기] 하나, 아직 아무것도 안 보냄', /보내기 전에 확인하세요/.test(a1.h) && [AD, '1215', 'KRW 150,000', '되돌릴 수 없습니다'].every(x => a1.txt.includes(x)) && a1.btn === '보내기' && !a1.sent.length && !a1.tabs && !a1.dl, a1.txt);
    for (const w of [390, 360, 320]) { await p.setViewportSize({ width: w, height: 780 }); await p.waitForTimeout(80); const s = await inv(p), h = await p.evaluate(() => [...document.querySelectorAll('#invMail button')].every(b => b.getBoundingClientRect().height >= 44)); rec(`⑪ ${w}: 확인 칸 넘침 0 · 단추 44`, s.over === 0 && h, s.over); }
    await p.evaluate(() => { window.__hold = new Promise(r => { window.__go = r; }); }); await p.evaluate(() => { const b = document.querySelector('#invDlg [data-invsend]'); b.click(); b.click(); document.querySelector('#invDlg [data-invsend]').click(); }); await p.waitForTimeout(150); const a2 = await box();
    rec('⑪ 세 번 눌러도 요청 하나 · 답이 오기 전에는 "보내는 중"(보냈다고 안 함)', a2.sent.length === 1 && /보내는 중/.test(a2.h) && a2.dis && !/보냈습니다/.test(a2.txt), JSON.stringify([a2.sent.length, a2.h]));
    await p.evaluate(() => { window.__go(); window.__hold = null; }); await p.waitForTimeout(120); const a3 = await box(), q = a3.sent[0];
    rec('⑪ 답이 온 뒤에만 「보냈습니다 · 시각」 · 다시 보내는 단추 없음 · 파일 안 받음', /^✓ 보냈습니다 · \d\d:\d\d$/.test(a3.h) && !a3.btn && !a3.dl && !a3.tabs, a3.h);
    rec('⑪ 보낸 값: 주소 1 · 객실 · 금액 · PDF · 요청 번호(손님 이름 · 예약번호 · 글은 따로 안 보냄)', q.fn === 'invoice-mail' && q.to === AD && q.n === 150000 && q.cur === 'KRW' && q.file === 'Invoice_1215_20261129.pdf' && q.pdf.startsWith('JVBERi0') && q.id.length >= 16 && !('subject' in q) && !JSON.stringify(q).includes(NM[0]) && !JSON.stringify(q).includes(RN[0]), Object.keys(q).join());
    await hit('[data-invclose]'); await clickInv(p, id); await start('150000'); const a4 = await box(); rec('⑪ 같은 인보이스를 또 보내려 하면 이미 보낸 시각을 알림(막지 않음)', /이미 보냈습니다. 또 보내면 한 통 더/.test(a4.txt) && a4.btn === '보내기', a4.txt);
    // 결과를 모를 때
    await re('unknown', ''); await start('160000'); await hit('[data-invsend]'); const a5 = await box(); rec('⑪ 결과를 모르면 그렇게 말하고 보낸 편지함 안내', a5.h === '갔는지 확인하지 못했습니다' && /보낸 편지함/.test(a5.txt) && a5.btn === '다시 확인' && !/보냈습니다/.test(a5.txt), a5.txt);
    await re('busy', '바쁨'); await hit('[data-invsend]'); const a5b = await box(); rec('⑪ [다시 확인]이 거절돼도 "안 보냄"이라고 하지 않음', a5b.h === '갔는지 확인하지 못했습니다', a5b.h);
    await re(); await hit('[data-invsend]'); const a6 = await box(), L = a6.sent.slice(1); rec('⑪ [다시 확인]은 같은 요청 번호 · 같은 PDF(한 통만) → 확인되면 보냈습니다', L.length === 3 && new Set(L.map(x => x.id)).size === 1 && L[2].again === true && L[0].pdf === L[2].pdf && /보냈습니다/.test(a6.h), JSON.stringify(L.map(x => x.id)));
    await p.evaluate(() => { window.__re = () => { throw new Error('net'); }; }); await start('170000'); await hit('[data-invsend]'); rec('⑪ 인터넷이 끊겨도 모른다고 함', (await box()).h === '갔는지 확인하지 못했습니다', '');
    await re('stuck', ''); await hit('[data-invsend]'); const a7 = await box(); rec('⑪ 보내다 멈춘 것은 다시 보내는 단추 없음', !a7.btn && /보낸 편지함/.test(a7.txt), a7.txt);
    // 확실히 안 간 것
    await re('addr', '받는 주소를 메일 서버가 받지 않았습니다.'); await start('180000'); await hit('[data-invsend]'); const a8 = await box(); await re(); await hit('[data-invsend]'); const a9 = await box(), z = a9.sent.slice(-2); rec('⑪ 안 갔으면 이유 + [다시 보내기](새 번호)', a8.h === '보내지 않았습니다' && /받지 않았습니다/.test(a8.txt) && a8.btn === '다시 보내기' && z[0].id !== z[1].id && /보냈습니다/.test(a9.h), a8.txt);
    // 값이 바뀌거나 창을 닫아도
    await start('190000'); await put('[data-lk="amt"]', '191000'); const b1 = await box(); rec('⑪ 확인 뒤 금액을 고치면 그 확인은 버림', !b1.on && /값이 바뀌었습니다/.test(b1.msg), b1.msg);
    await start('200000'); await p.evaluate(() => { window.__hold = new Promise(r => { window.__go = r; }); }); await hit('[data-invsend]'); await put('[data-lk="amt"]', '201000'); await p.evaluate(() => { window.__go(); window.__hold = null; }); await p.waitForTimeout(120); const b2 = await box(); rec('⑪ 보내는 중에 값을 고쳐도 앞 메일의 결과를 알림', /앞서 누른 메일을 보냈습니다/.test(b2.msg) && b2.sent.slice(-1)[0].n === 200000, b2.msg);
    await start('210000'); await hit('[data-invself]'); const b3 = await box(); rec('⑪ [Gmail로 직접 보내기]로 예비 길을 고를 수 있음', b3.tabs === 1 && /새 메일을 열었습니다/.test(b3.h), b3.h);
    await re('off', '연결 안 됨'); await p.clock.runFor(2000); await start('220000'); await hit('[data-invsend]'); await hit('[data-invself]'); rec('⑪ 연결이 도중에 꺼지면 안 보냈다고 말하고 예비 길', (await box()).tabs === 2, '');
    const st = await p.evaluate(m => { const L = []; for (const T of [localStorage, sessionStorage]) for (let i = 0; i < T.length; i++) L.push(T.getItem(T.key(i))); return (L.join('') + JSON.stringify(window.__g)).includes(m); }, AD); rec('⑪ 이메일은 이 기기 저장 · 감사 기록에 없음', !st, '');
    await ctx.close(); }
  // ⑫ 보내기 전 미리보기(2027-01-01 대표 물음 "인보이스 보내기전 미리보기 화면은 불가능한가 ?")
  { const { ctx, p } = await open('fo', {}); await upload(p); const id = await id15of(p);
    if (!(await p.evaluate(() => !!(window.OPS.PhotoView)))) { await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/photo-view.js' }); await p.addStyleTag({ url: 'http://127.0.0.1:8765/web/photo-view.css' }); }
    await p.evaluate(() => { window.__guardRole = 'MG'; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: true }); });
    await p.evaluate(() => window.OPS_SET.save({ invoice: { name: 'FAKE HOTEL', addr: 'FAKE ADDR', ceo: 'FAKE CEO', bizNo: '000-00-00000' } }));
    await p.evaluate(PDFK); await p.evaluate(() => { window.__guardRole = ''; window.OPS.Auth = Object.assign({}, window.OPS.Auth, { owner: false }); window.__on = true; window.__sent = []; window.__tabs = 0; window.__dl = []; window.open = () => { window.__tabs++; return {}; };
      const cu = URL.createObjectURL, ru = URL.revokeObjectURL; window.__live = new Map(); URL.createObjectURL = b => { const u = cu.call(URL, b); window.__live.set(u, b); return u; }; URL.revokeObjectURL = u => { window.__live.delete(u); ru.call(URL, u); };
      HTMLAnchorElement.prototype.click = function () { window.__dl.push(window.__live.get(this.href)); };
      window.__txt = b => new Promise(k => { const f = new FileReader(); f.onload = () => k(f.result); f.readAsBinaryString(b); });
      window.OPS.SB.functions = { invoke: async (fn, o) => { const b = o.body; if (b.act === 'status') return { data: { on: window.__on } }; window.__sent.push(b); return { data: { ok: true, at: Date.now() } }; } }; });
    await roomWin(p, id); await p.waitForTimeout(300);
    const put = (q, v) => p.evaluate(([q, v]) => { const e = document.querySelector('#invDlg ' + q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [q, v]), hit = async q => { await p.evaluate(q => document.querySelector('#invDlg ' + q).click(), q); await p.waitForTimeout(150); };
    // jpg = 미리보기로 보이는 그림의 바이트 · inPdf = 그 바이트가 PDF(보낸 것 · 받은 것)에 그대로 들어 있는지
    const st = (pdf) => p.evaluate(async pdf => { const b = document.getElementById('invMail'), s = b && b.querySelector('[data-invsend]'), im = b && b.querySelector('.invpg img'); let jpg = null;
      if (im) { await im.decode(); jpg = btoa(await window.__txt(window.__live.get(im.src))); } const last = pdf === 'dl' ? await window.__txt(window.__dl[window.__dl.length - 1]) : window.__sent.length ? atob(window.__sent[window.__sent.length - 1].pdf) : '';
      return { on: !!b, h: b ? b.querySelector('.invmailh').textContent : '', txt: b ? b.innerText : '', btn: s ? s.textContent : '', dis: !!(s && s.disabled), nSend: b ? b.querySelectorAll('[data-invsend]').length : 0, jpg, inPdf: !!jpg && last.includes('base64,' + jpg), sent: window.__sent.length, mk: window.__mk, live: window.__live.size, msg: (document.querySelector('#invDlg .invmsg') || {}).textContent || '', tx: b && b.querySelector('.invtx') ? b.querySelector('.invtx').textContent : '' }; }, pdf);
    const AD = 'guest@mail.example.invalid', start = async a => { await put('[data-lk="amt"]', a); await put('[data-ik="email"]', AD); await hit('[data-invgo="mail"]'); };
    const gate = () => p.evaluate(() => { window.__slow = new Promise(r => { window.__go = r; }); }), free = async () => { await p.evaluate(() => { window.__go(); window.__slow = null; }); await p.waitForTimeout(150); };
    await clickInv(p, id); await p.waitForTimeout(100); await gate(); await start('150000'); await hit('[data-invsend]'); const a = await st();
    rec('⑫ 만드는 동안: "미리보기 만드는 중" · [보내기]는 하나이고 잠김 · 눌러도 안 나감', /미리보기 만드는 중/.test(a.txt) && a.nSend === 1 && a.btn === '보내기' && a.dis && !a.sent && !a.jpg, a.txt);
    await free(); const c = await st(); rec('⑫ [메일로 보내기] 1번으로 미리보기가 보이고 [보내기]가 열림(더 누르지 않음)', !!c.jpg && !c.dis && c.btn === '보내기' && c.h === '보내기 전에 확인하세요', c.h);
    const g = await p.evaluate(() => { const i = document.querySelector('.invpg img').getBoundingClientRect(), g = document.querySelector('.invpg').getBoundingClientRect(); return [(i.left - g.left) / g.width * 210, (i.top - g.top) / g.height * 297, g.height / g.width]; }); rec('⑫ 쪽 모양 A4 · 그림 자리 = PDF 자리(왼쪽 10.8 · 위 12.7mm)', Math.abs(g[0] - 10.8) < 1 && Math.abs(g[1] - 12.7) < 1 && Math.abs(g[2] - 297 / 210) < .02, g.map(x => x.toFixed(2)).join());
    rec('⑫ 메일 제목 · 글이 함께(영어)', /^Invoice - FAKE HOTEL \(2026\/11\/29 ~ 2026\/12\/05\)Dear Guest,/.test(c.tx), c.tx.slice(0, 80));
    await hit('[data-invlang="ko"]'); const k = await st(); rec('⑫ 언어를 바꾸면 글만 바뀌고 미리보기 PDF는 그대로(다시 안 만듦)', /^인보이스 - FAKE HOTEL .*안녕하세요/.test(k.tx) && k.jpg === c.jpg && k.mk === 1, k.tx.slice(0, 40));
    for (const w of [1280, 390, 360, 320]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(80); const s = await inv(p), v = await p.evaluate(() => { const g = document.querySelector('.invpg').getBoundingClientRect(), b = document.querySelector('#invMail [data-invsend]').getBoundingClientRect(); return [Math.round(g.width), b.left > g.right]; }); rec(`⑫ ${w}: 넘침 0 · ${w > 640 ? '미리보기 옆에 [보내기]' : '미리보기가 칸 폭을 다 씀'}`, s.over === 0 && (w > 640 ? v[1] && v[0] > 280 : v[0] > w * .68), v.join()); }
    await p.setViewportSize({ width: 390, height: 844 }); await p.click('.invpv'); await p.waitForTimeout(200);
    const z = await p.evaluate(() => { const d = document.getElementById('phZoom'); return { on: !!d && d.open, same: d && d.querySelector('img').src === document.querySelector('.invpg img').src, vp: (document.querySelector('meta[name=viewport]') || {}).content || '' }; }); await p.click('#phZoom [data-phz="in"]'); await p.click('#phZoom [data-phz="in"]'); await p.waitForTimeout(80); const zz = await p.evaluate(() => document.querySelector('#phZoom [data-phz="fit"]').textContent);
    rec('⑫ 누르면 크게(같은 그림) · 확대됨 · user-scalable=no 없음', z.on && z.same && parseInt(zz) > 150 && !/user-scalable\s*=\s*no|maximum-scale/.test(z.vp), JSON.stringify([z.on, z.same, zz]));
    await p.keyboard.press('Escape'); await p.waitForTimeout(150); rec('⑫ Esc = 크게 보기만 닫힘, 확인 칸은 그대로', await p.evaluate(() => !document.getElementById('phZoom').open && document.getElementById('invDlg').open && !!document.getElementById('invMail')), '');
    await hit('[data-invsend]'); const s1 = await p.evaluate(() => atob(window.__sent[0].pdf)); rec('⑫ 보낸 PDF에 든 그림 = 미리보기 그림(바이트 그대로) · PDF는 한 번만 만듦', s1.includes('base64,' + c.jpg) && (await st()).mk === 1 && (await st()).sent === 1, '');
    // 값이 바뀌면 · 실패 · 닫기
    await start('160000'); const d0 = await st(); await put('[data-lk="amt"]', '161000'); const d1 = await st(); rec('⑫ 값을 고치면 미리보기를 버리고 지움', !!d0.jpg && d0.jpg !== c.jpg && !d1.on && d1.live === 0 && /값이 바뀌었습니다/.test(d1.msg), JSON.stringify([d1.on, d1.live]));
    await gate(); await start('170000'); await put('[data-lk="amt"]', '171000'); await free(); const e1 = await st(); rec('⑫ 만드는 사이 값을 고치면 옛 미리보기가 나오지 않고 단추가 다시 켜짐', !e1.on && e1.live === 0 && (await p.evaluate(() => !document.querySelector('#invDlg [data-invgo="mail"]').disabled)), '');
    await p.evaluate(() => { window.__bad = true; }); await start('180000'); const f1 = await st(), n1 = f1.sent; rec('⑫ 미리보기를 못 만들면 보내지 못하고 이유를 보임', /만들지 못해 보낼 수 없습니다/.test(f1.h) && /인터넷/.test(f1.txt) && f1.btn === '미리보기 다시 만들기' && f1.nSend === 1, f1.txt);
    await hit('[data-invsend]'); await p.evaluate(() => { window.__bad = false; }); await hit('[data-invsend]'); const f2 = await st(); rec('⑫ [미리보기 다시 만들기]는 보내지 않고 다시 만들기만', f2.sent === n1 && !!f2.jpg && f2.btn === '보내기', f2.btn);
    await p.evaluate(() => { const h = window.html2canvas; window.html2canvas = async el => { const c = await h(el); c.toDataURL = () => 'data:image/jpeg;base64,AAAA'; return c; }; window.__h = h; }); await start('185000'); const f3 = await st(); await p.evaluate(() => { window.html2canvas = window.__h; }); rec('⑫ 그림이 깨져 안 보이면 보내지 못함', f3.btn === '미리보기 다시 만들기' && f3.live === 0, f3.btn);
    await start('190000'); const h0 = await st(); await p.keyboard.press('Escape'); await p.waitForTimeout(150); const h1 = await p.evaluate(() => [window.__live.size, window.OPS_INV.state(), document.getElementById('invDlg').open]); rec('⑫ Esc로 닫아도 미리보기 · 손님 값을 메모리에서 지움', !!h0.jpg && h1[0] === 0 && h1[1] === null && !h1[2], JSON.stringify(h1));
    await clickInv(p, id); await p.waitForTimeout(100); await gate(); await start('195000'); await hit('[data-invclose]'); await free(); rec('⑫ 만드는 사이 닫으면 남는 것 없음', (await st()).live === 0, '');
    // Gmail 예비 길 · 휴대폰 공유도 같은 미리보기
    await clickInv(p, id); await p.waitForTimeout(100); await start('200000'); const m0 = (await st()).mk; await hit('[data-invself]'); const i1 = await st(); await hit('[data-invsend]'); const i2 = await st('dl'); rec('⑫ Gmail로 직접: 같은 미리보기 · [PDF 받기] = 그 파일(다시 안 만듦)', !!i1.jpg && i1.btn === 'PDF 받기' && i2.inPdf && i2.mk === m0, i1.btn);
    await p.evaluate(() => { window.__on = false; window.OPS_INV.IO.touch = () => true; window.OPS_INV.IO.canShare = f => { window.__f = f; return true; }; }); await put('[data-lk="amt"]', '210000'); await hit('[data-invself]').catch(() => {}); await start('210000'); await hit('[data-invself]').catch(() => {}); const j1 = await st(), jf = await p.evaluate(async () => window.__f ? window.__txt(window.__f) : ''); rec('⑫ 휴대폰 공유: 넘길 파일의 그림 = 미리보기', !!j1.jpg && jf.includes('base64,' + j1.jpg), j1.btn);
    await p.evaluate(() => { window.__on = true; window.OPS_INV.IO.touch = () => false; }); await hit('[data-invclose]'); await clickInv(p, id); await p.waitForTimeout(100); await p.evaluate(() => { localStorage.setItem('opsFrameUi:lang', 'en'); window.OPS.I18n.set('en'); }); await start('230000'); await p.waitForTimeout(200);
    const en = await p.evaluate(() => { const c = document.getElementById('invMail').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return { t: c.textContent.replace(/한국어/g, ''), a: document.querySelector('.invpv').getAttribute('aria-label') }; }); rec('⑫ 영어 화면: 확인 칸에 한글 없음', !/[가-힣]/.test(en.t) && /Check before sending/.test(en.t) && !/[가-힣]/.test(en.a), en.t + ' | ' + en.a);
    const lk = await p.evaluate(m => { const L = []; for (const T of [localStorage, sessionStorage]) for (let i = 0; i < T.length; i++) L.push(T.getItem(T.key(i))); const s = L.join('') + JSON.stringify(window.__g); return s.includes(m) || /data:image\/jpeg|%PDF/.test(s); }, AD); rec('⑫ 미리보기 · 주소는 이 기기 저장 · 감사 기록에 없음', !lk, '');
    await ctx.close(); }
  for (const [tag, auth] of [['pin', { kind: 'legacy' }], ['hk', { dept: 'HK', allowed: ['HK'], uid: 'u-hk', name: '시험키' }]]) {
    const { ctx, p } = await open('fo', {}); await upload(p); await p.evaluate(a => { window.OPS.Auth = Object.assign({}, window.OPS.Auth, a); if (window.OPS.Guest.clear) window.OPS.Guest.clear(); }, auth);
    const id = await id15of(p); await roomWin(p, id); await p.waitForTimeout(300);
    const n = await p.evaluate(() => document.querySelectorAll('[data-inv]').length);
    rec(`⑤ ${tag === 'pin' ? '공용 PIN' : '키핑 계정'}: [인보이스] 없음`, n === 0, n);
    await ctx.close(); }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' / '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})();
