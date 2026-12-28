// 2026-12-07 ERR-029 예약표 올리기 확인 창(3단계 안전 P1).
//   오늘 재실 · 퇴실이 크게 줄거나(5실 이상 · 30% 이상) 진행 기록이 있는 객실이 빠지면 "전 → 후" 숫자를 보여 주고 한 번 묻는다.
//   취소(단추 · Esc)하면 아무것도 저장하지 않는다. 평소처럼 조금 바뀌는 올리기는 묻지 않는다(누르는 횟수 그대로).
//   시험 파일의 이름 · 예약번호는 모두 지어낸 값이다.
const { chromium, devices } = require('playwright'); const fs = require('fs'); const S = process.env.S;
let XLSX; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) { console.log('[NOTE] 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못해 가짜 예약표를 만들 수 없음'); process.exit(0); }
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const D0 = '2026-11-20', N = 30, C0 = 10;
const serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
function book(rooms, cells) {
  const ws = {}, merges = []; const set = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
  set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' });
  for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
  const row = {}; rooms.forEach((no, i) => { row[no] = 5 + i; set(5 + i, 3, { t: 's', v: no }); });
  cells.forEach(([no, d, n, cm]) => { const r = row[no], c = C0 + serial(d) - serial(D0); const x = { t: 'n', v: 100000 }; if (cm) x.c = [{ a: 'test', t: cm }]; set(r, c, x); if (n > 1) merges.push({ s: { r, c }, e: { r, c: c + n - 1 } }); });
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 5 + rooms.length, c: C0 + N } }); ws['!merges'] = merges;
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
const cm = (nm, no) => `부킹닷컴 - 시험\n${nm}\n예약 번호\n${no}`;
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
// 잘못 고른 파일 흉내: 객실 4개뿐(재실 2 · 퇴실 1 · 입실 1)
const SMALL = { name: '예약표_엉뚱한파일_시험.xlsx', mimeType: MIME, buffer: book(['1215', '1216', '1217', '1218'], [
  ['1215', '2026-11-30', 6, cm('KIM ALPHA', '4100000001')], ['1216', '2026-12-01', 5, cm('LEE BRAVO', '4100000002')],
  ['1217', '2026-11-29', 3, cm('PARK CHARLIE', '4100000003')], ['1218', D, 3, cm('CHOI DELTA', '4100000004')]]) };
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 260)}`); };
const until = async (page, read, ok, ms = 8000) => { const t0 = Date.now(); for (;;) { const v = await read(page); if (ok(v) || Date.now() - t0 > ms) return v; await page.waitForTimeout(80); } };
(async () => {
  const b = await chromium.launch();
  const init = s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, typeof s[c] === 'string' ? s[c] : JSON.stringify(s[c])); };
  const mk = async (mobile) => { const ctx = await b.newContext(mobile ? { ...devices['iPhone 13'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, seed); await require('./ui-common.js').localLibs(ctx); return ctx; };
  const errs = [];
  const open = async (ctx, hhmm = '10:00') => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('브라우저 기본 창: ' + d.message().slice(0, 60)); d.accept(); });
    await p.clock.install({ time: new Date(`${D}T${hhmm}:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600); return p; };
  const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(450); };
  const doc = p => p.evaluate(d => (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'))[d] || {}, D);
  const cnt = d => { const c = { stay: 0, out: 0, inn: 0 }; Object.values(d.rooms || {}).forEach(x => { if (x.stay === '연박') c.stay++; if (x.stay === '퇴실' || x.stay === '퇴실·입실') c.out++; if (x.stay === '입실' || x.stay === '퇴실·입실') c.inn++; }); return c; };
  const ask = p => p.evaluate(() => { const d = document.getElementById('dlg'), T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; if (!d.open || !document.getElementById('rvGo')) return null;
    const bt = id => { const r = document.getElementById(id).getBoundingClientRect(); return { y: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width) }; };
    return { h: T(d.querySelector('h3')), file: T(d.querySelector('.meta')), nums: [...d.querySelectorAll('.rvd div')].map(x => T(x.querySelector('span')) + ' ' + T(x.querySelector('b')) + (x.classList.contains('dn') ? ' ▼' : '')), lost: T(d.querySelector('.rvl')), go: T(document.getElementById('rvGo')), no: T(document.getElementById('rvNo')), bGo: bt('rvGo'), bNo: bt('rvNo'), over: d.scrollWidth - d.clientWidth }; });
  const msg = p => p.evaluate(() => (document.getElementById('rMsg') || {}).textContent || '');
  const send = async (p, f) => { await tab(p, 'svc'); await p.setInputFiles('#rFile', [f]); };

  // ---- 1) 계산 한 곳(OPS.Rooms.dayDiff): 문턱
  { const ctx = await mk(); const p = await open(ctx);
    const u = await p.evaluate(() => { const F = (n, s) => Object.fromEntries(Array.from({ length: n }, (_, i) => [s + i, { stay: s }])), J = (...a) => Object.assign({}, ...a), DD = window.OPS.Rooms.dayDiff;
      return { small: DD(J(F(49, '연박'), F(43, '퇴실')), J(F(47, '연박'), F(41, '퇴실'))).big, zero: DD(J(F(49, '연박'), F(43, '퇴실')), {}), few: DD(F(4, '연박'), {}).big, p30: DD(F(20, '연박'), F(14, '연박')).big, p29: DD(F(20, '연박'), F(15, '연박')).big, none: DD(null, F(40, '연박')).big, up: DD(F(10, '퇴실'), F(30, '퇴실')).big,
        lost: DD({ a: { stay: '퇴실' }, b: { stay: '연박' }, c: { stay: '공실' } }, { a: { stay: '공실' }, b: { stay: '연박' } }, ['a', 'b', 'c']).lost, mix: DD({ x: { stay: '퇴실·입실' } }, {}).before }; });
    rec('세기: 조금 바뀌면 big 아님 · 49→0 · 43→0은 big', u.small === false && u.zero.big === true && u.zero.before.stay === 49 && u.zero.before.out === 43 && u.zero.after.stay === 0, JSON.stringify({ small: u.small, zero: u.zero.big, before: u.zero.before }));
    rec('세기 문턱: 5실 미만은 묻지 않음 · 20→14(30%)는 묻고 20→15(25%)는 안 묻음 · 처음 올리기 · 늘어나는 것은 안 묻음', u.few === false && u.p30 === true && u.p29 === false && u.none === false && u.up === false, JSON.stringify({ few: u.few, p30: u.p30, p29: u.p29, none: u.none, up: u.up }));
    rec('세기: 진행 기록 객실이 재실 · 퇴실에서 빠지면 lost · 퇴실·입실은 퇴실과 입실 양쪽에 셈', u.lost.join() === 'a' && u.mix.out === 1 && u.mix.inn === 1, JSON.stringify({ lost: u.lost, mix: u.mix }));

    // ---- 2) 엉뚱한 파일: 확인 창 → 취소 = 그대로
    const d0 = await doc(p), c0 = cnt(d0), raw0 = JSON.stringify(d0);
    await p.evaluate(async D => { window.__guardRole = 'FO'; const id = Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms).find(([i, x]) => /퇴실/.test(x.stay || '') && !/^main-121[5-8]$/.test(i))[0]; window.__lostId = id;
      await window.OPS.Svc.checkout(D, id, null, { role: 'FO', name: '이프론', uid: 'u-f' }, { no: id.split('-')[1], b: id.split('-')[0] }); window.__guardRole = ''; }, D);
    await p.reload(); await p.waitForTimeout(700); const lostNo = await p.evaluate(() => window.__lostId || '');   // 새로 고친 뒤에는 비어 있어도 됨(아래에서 다시 읽음)
    const lostId = lostNo || await p.evaluate(D => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')).filter(x => x.co).map(x => x.roomId)[0], D);
    await send(p, SMALL); const a1 = await until(p, ask, v => !!v);
    rec('엉뚱한 파일(4실)을 올리면 확인 창: 제목 + 파일 이름', !!a1 && /크게 바뀝니다/.test(a1.h) && a1.file === SMALL.name, a1 ? a1.h + ' | ' + a1.file : '창 없음');
    rec(`숫자 전 → 후: 재실 ${c0.stay} → 2 · 퇴실 ${c0.out} → 1 (줄어드는 칸 표시)`, !!a1 && a1.nums[0] === `재실 ${c0.stay} → 2 ▼` && a1.nums[1] === `퇴실 ${c0.out} → 1 ▼` && /^입실 \d+ → 1/.test(a1.nums[2]), a1 ? a1.nums.join(' | ') : '');
    rec('진행 기록(퇴실 완료)이 있는데 빠지는 객실을 목록으로', !!a1 && /빠지는 객실 1/.test(a1.lost) && a1.lost.includes(String(lostId).split('-')[1]), a1 ? a1.lost : '');
    rec('단추 2개: "취소" · "올리기"(동사) · 브라우저 기본 확인 창 아님', !!a1 && a1.no === '취소' && a1.go === '올리기' && !errs.some(e => /기본 창/.test(e)), a1 ? a1.no + ' / ' + a1.go : '');
    const mid = JSON.stringify(await doc(p));
    rec('확인을 기다리는 동안 아직 저장 안 됨', mid === raw0, mid === raw0 ? '그대로' : '바뀜');
    await p.click('#rvNo'); await p.waitForTimeout(600);
    const m1 = await until(p, msg, v => /취소/.test(v), 3000), d1 = await doc(p);
    rec('취소: 객실 상태 그대로 · 안내 "올리기를 취소했습니다. 바뀐 것은 없습니다."', JSON.stringify(d1) === raw0 && /올리기를 취소했습니다\. 바뀐 것은 없습니다/.test(m1), m1);
    // Esc 로 닫아도 취소
    await send(p, SMALL); await until(p, ask, v => !!v); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    rec('Esc 로 닫아도 취소(저장 안 됨)', JSON.stringify(await doc(p)) === raw0 && /취소했습니다/.test(await msg(p)), (await msg(p)).slice(0, 60));

    // ---- 3) 올리기 → 반영 · 같은 파일을 다시 올리면 묻지 않음
    await send(p, SMALL); await until(p, ask, v => !!v); await p.click('#rvGo');
    const d2 = await until(p, doc, v => v.src && v.src.reservation && v.src.reservation.file === SMALL.name), c2 = cnt(d2);
    rec('올리기: 새 예약표 반영(재실 2 · 퇴실 1)', c2.stay === 2 && c2.out === 1 && d2.src.reservation.file === SMALL.name, JSON.stringify(c2));
    await p.waitForTimeout(800); const at2 = d2.src.reservation.at;
    await p.clock.fastForward(60000); await send(p, SMALL);
    const d3 = await until(p, doc, v => v.src && v.src.reservation && v.src.reservation.at !== at2, 8000);
    rec('같은 파일을 다시 올리면(바뀌는 것 없음) 확인 창 없이 바로 반영', d3.src.reservation.at !== at2 && !(await ask(p)), d3.src.reservation.at !== at2 ? '바로 반영' : '반영 안 됨(창이 떴을 수 있음)');
    await ctx.close(); }

  // ---- 4) 휴대폰: 실행 단추가 아래 · 48px 이상 · 넘침 없음
  { const ctx = await mk(true); const p = await open(ctx);
    await send(p, SMALL); const a = await until(p, ask, v => !!v);
    rec('휴대폰: "올리기"가 "취소" 아래 · 단추 48px 이상 · 가로 넘침 없음', !!a && a.bGo.y > a.bNo.y && a.bGo.h >= 48 && a.bNo.h >= 48 && a.over <= 0, a ? JSON.stringify({ go: a.bGo, no: a.bNo, over: a.over }) : '창 없음');
    await p.click('#rvNo'); await ctx.close(); }

  if (errs.length) { console.log('errors', errs); R.push(false); }
  await b.close();
  console.log(`\n예약표 올리기 확인 창(ERR-029): ${R.filter(Boolean).length}/${R.length} 통과`);
  if (R.some(x => !x)) process.exitCode = 1;
})();
