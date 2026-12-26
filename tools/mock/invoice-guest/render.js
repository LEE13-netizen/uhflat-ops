// 인보이스 손님 이메일 · 연락처 칸 — 창과 출력물 그림(2026-12-26 대표 지시). 값은 모두 지어낸 것
//   진짜 web/invoice.js를 시험 페이지에 띄워 찍는다. 출력물은 진짜 html2canvas · jsPDF([PDF 저장]) · 인쇄 · Word 파일(LibreOffice로 그림)
//   사용: S=<run-all 기록 폴더> LIB=<html2canvas · jspdf가 있는 node_modules> OUT=<폴더> [OLD=<예전 invoice.js>] node render.js  (시험 서버 8765가 S/site를 보여 주고 있어야 함)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const { S, LIB, OUT, OLD } = process.env, URL0 = 'http://127.0.0.1:8765/local.html#fo', REPO = path.join(__dirname, '../../..');
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const ISS = { name: 'SAMPLE HOTEL SEOUL', name2: 'Sample Hotel · 샘플호텔', addr: '00, Sample-ro, Sample-gu, Seoul, Korea', email: 'front@hotel.example', tel: '02-000-0000', fax: '02-000-0001', ceo: '대표자 홍길동', bizNo: '000-00-00000', vat: '*부가세 안내 줄(가짜)', dAcct: 'SAMPLE ACCOUNT', dCompany: 'SAMPLE CO', dAddr: '-', dEmail: 'front@hotel.example', dContact: '02-000-0000', note: 'I agree that my liability for this bill is not waived. (sample text)' };
const LONG = { email: 'averylongfirstname.averylonglastname+hotelbooking2026@international-mail.example', phone: '+000 (00) 0000-0000-0000 ext. 0000' };
(async () => {
  const b = await chromium.launch();
  const mk = async (w, h, theme, js, scale) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale || 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul', acceptDownloads: true });
    await ctx.addInitScript(([s, t]) => { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', t); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, [seed, theme]);
    const p = await ctx.newPage(); await p.clock.install({ time: new Date('2026-12-02T09:10:00+09:00') }); await p.goto(URL0); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(400);
    await p.addScriptTag({ path: js }); await p.addStyleTag({ path: REPO + '/web/ui-invoice.css' });
    for (const f of ['html2canvas/dist/html2canvas.min.js', 'jspdf/dist/jspdf.umd.min.js']) await p.addScriptTag({ path: LIB + '/' + f });
    await p.evaluate(iss => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const g0 = OPS_SET.get; OPS_SET.get = () => Object.assign({}, g0(), { invoice: iss });
      const show = OPS.Guest.show; OPS.Guest = { can: () => true, show, peek: () => ({ row: { ci: '2026-11-29', out: '2026-12-05', name: 'SAMPLE GUEST', resNo: 'ZZ90001', phone1: '01000001111' } }) };
      const x = document.createElement('div'); x.id = 'tmpB'; x.innerHTML = OPS_INV.btn('main-1215', { start: '2026-11-29', co: '2026-12-05' }, { no: '1215', type: 'Sample Double Room', date: '2026-12-02' }); document.body.appendChild(x); x.firstElementChild.click(); x.remove(); }, ISS);
    const set = (q, v) => p.evaluate(([q, v]) => { const e = document.querySelector('#invDlg ' + q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [q, v]);
    await set('[data-lk="amt"]', '1234500'); return { ctx, p, set };
  };
  const NEW = REPO + '/web/invoice.js';
  const win = async (n, w, h, theme, js, mail) => { const { ctx, p, set } = await mk(w, h, theme, js); if (mail) await set('[data-ik="email"]', mail);
    await p.evaluate(() => { document.activeElement.blur(); document.getElementById('invDlg').scrollTop = 0; }); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/${n}.png` }); await ctx.close(); };
  const doc = async (n, v) => { const { ctx, p, set } = await mk(1440, 900, 'dark', NEW);
    await set('[data-ik="email"]', v.email); if (v.phone != null) await set('[data-ik="phone"]', v.phone);
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-invgo="pdf"]')]); await d.saveAs(`${OUT}/raw/${n}-pdf.pdf`);
    await p.evaluate(() => { window.print = () => {}; }); await p.click('[data-invgo="print"]'); await p.pdf({ path: `${OUT}/raw/${n}-print.pdf`, preferCSSPageSize: true, printBackground: true });
    const [e] = await Promise.all([p.waitForEvent('download'), p.click('[data-invgo="word"]')]); await e.saveAs(`${OUT}/raw/${n}-word.doc`); await ctx.close(); };
  fs.mkdirSync(OUT + '/raw', { recursive: true });
  await Promise.all([
    win('window-pc-dark', 1440, 900, 'dark', NEW, 'guest@mail.example'), win('window-pc-day', 1440, 900, 'day', NEW, 'guest@mail.example'),
    win('window-phone-dark', 390, 844, 'dark', NEW, 'guest@mail.example'), win('window-phone-warn', 390, 844, 'dark', NEW, 'guest@mail'),
    OLD ? win('window-pc-dark-before', 1440, 900, 'dark', OLD) : null,
    doc('normal', { email: 'guest@mail.example' }), doc('long', LONG), doc('blank', { email: '', phone: '' })]);
  await b.close();
})();
