// 「재실 청소 요청」 목록 없앰 시험 (2026-12-09 대표 지시 "청소표 제작 확인 되었고 이러면 하단에 재실 청소요청은 따로 필요없어 이중화면이니까")
//   ① 프론트 · 관리: 청소 · 재실 화면에 「재실 청소 요청」 목록(#sv-stay) 없음 · 청소표 카드 · 퇴실 단락은 그대로. 키핑 부서장은 키핑 일 목록(확인 · 린넨 수량 · 더티룸)이라 그대로
//   ② 목록에만 있던 기능이 표 · 방 창에서 됨: 요청 시간 · 종류 · 메모 입력(표 → 방 창), 청소 X, 재실 안내 보냄 · 취소, 청소표 메모, 여러 실 한꺼번에, 요청 없는 재실 보기(「요청 없음」 칩)
//   ③ 요약 숫자 단추(data-svgo)가 죽은 단추가 아님: 재실 숫자는 표를 그 방들로 거르고(걸러진 줄 수 = 숫자), 퇴실 숫자는 퇴실 단락으로 감
//   ④ 방 창에서 적던 요청 시각이 화면이 다시 그려져도 남음 ⑤ 360px 가로 넘침 0 ⑥ 화면 오류 0
// 시험 자료(seed.json)는 지어낸 값이다.
const C = require('./ui-common.js'); const { chromium } = C;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const T = '2026-12-02T10:00:00+09:00', D = '2026-12-02';

(async () => {
  const b = await chromium.launch();
  const svcDoc = (p, id) => p.evaluate(([D, id]) => { const a = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'); return a[D + '__' + id] || null; }, [D, id]);
  const mk = async (role, w = 360, h = 780, head) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    if (head) await ctx.addInitScript(() => { try { localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} });
    // C.open은 keep 문맥을 받으면 초기화를 하지 않는다 → 폭을 정하려고 같은 초기화를 여기서 한다
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, JSON.parse(require('fs').readFileSync(C.S + '/data/seed.json', 'utf8')));
    const r = await C.open(b, { role, time: T, keep: ctx });
    await r.page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await r.page.waitForTimeout(700);
    return r;
  };
  const errs = [];
  const look = p => p.evaluate(() => ({ stay: document.querySelectorAll('#sv-stay').length, ct: document.querySelectorAll('#ctCard').length, out: document.querySelectorAll('#sv-out').length,
    h2: [...document.querySelectorAll('#view h2')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(t => /재실 청소/.test(t)), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));

  // ---------- ① 누가 무엇을 보나 ----------
  const fo = await mk('fo'); fo.page.on('pageerror', e => errs.push(e.message));
  const f0 = await look(fo.page);
  rec('① 프론트: 「재실 청소 요청」 목록 없음 · 청소표 카드 · 퇴실 목록도 없음(2026-12-12 통일 2단계 — 퇴실 단추는 표 줄)', f0.stay === 0 && f0.ct === 1 && f0.out === 0 && !f0.h2.length, JSON.stringify(f0));
  const mg = await mk('mg'); mg.page.on('pageerror', e => errs.push(e.message));
  const m0 = await look(mg.page);
  rec('① 관리자: 「재실 청소 요청」 목록 없음 · 청소표 카드 · 퇴실 목록도 없음(통일 2단계)', m0.stay === 0 && m0.ct === 1 && m0.out === 0 && !m0.h2.length, JSON.stringify(m0));
  const hk = await mk('hk', 360, 780, true); hk.page.on('pageerror', e => errs.push(e.message));
  await hk.page.evaluate(() => sessionStorage.setItem('ops.workB:HK', 'main')); await hk.page.reload(); await hk.page.waitForTimeout(800);   // 근무 동 = 본관
  await hk.page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await hk.page.waitForTimeout(700);
  // 2026-12-21 대표 지시(「청소 · 재실」 한 화면 = 청소표 표 하나): 키핑 부서장도 아래 「퇴실 청소 · 재실 청소」 목록 없음 — 재실 줄의 [청소 완료] 등은 표 줄에서(ui-ct-one)
  const h0 = await hk.page.evaluate(() => ({ ct: document.querySelectorAll('#ctCard').length, stay: document.querySelectorAll('#sv-stay, #sv-out').length, done: document.querySelectorAll('#ctCard [data-svc]').length }));
  rec('① 키핑 부서장: 청소표 카드 하나(아래 퇴실 · 재실 목록 없음) · 표 줄에 단계 단추', h0.ct === 1 && h0.stay === 0 && h0.done > 0, JSON.stringify(h0));
  const fm = await mk('fm'); fm.page.on('pageerror', e => errs.push(e.message));
  // 2026-12-12 대표 지시(청소 · 재실 폼 통일 · #379): 시설도 같은 청소표 표를 보기만 — 예전 재실 목록 없음 · 표 안 기록 단추(단계 · 메모 · 요청) 0
  const s0 = await fm.page.evaluate(() => { const c = document.getElementById('ctCard'); return { ct: c ? 1 : 0, rows: c ? c.querySelectorAll('tbody tr').length : 0, stay: document.querySelectorAll('#sv-stay .srow').length,
    btn: c ? c.querySelectorAll('[data-svc], [data-stepreq], [data-ctmemo], [data-bulk]').length : -1 }; });
  rec('① 시설(보기만): 같은 청소표 표(줄 있음) · 예전 재실 목록 없음 · 기록 단추 0', s0.ct === 1 && s0.rows > 0 && s0.stay === 0 && s0.btn === 0, JSON.stringify(s0));

  const p = fo.page;
  // ---------- ③ 요약 숫자 단추 ----------
  const keys = await p.evaluate(() => [...document.querySelectorAll('#view [data-svgo]')].map(e => ({ k: e.dataset.svgo, n: +((e.querySelector('b') || {}).textContent || 0), dis: e.disabled })));
  const dead = [];
  for (const k of keys) {
    if (k.dis) continue;
    await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector(`#view [data-svgo="${x}"]`).click(); }, k.k); await p.waitForTimeout(500);
    const r = await p.evaluate(x => { const on = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); return { f: on ? on.dataset.ctf : '', rows: document.querySelectorAll('#ctCard tr[data-ctrow]').length, jump: !!document.querySelector('.jump') }; }, k.k);
    const stayKey = /^(stay|sNo|sReq|sX|sDone|sRule|force|ack|out|oPre|oIng|oRdy|oExt)$/.test(k.k);   // 2026-12-12 통일 2단계: 퇴실 숫자도 표를 거름
    const ok = stayKey ? r.f === k.k && r.rows === k.n : r.jump;
    if (!ok) dead.push(`${k.k}(${k.n}): ${JSON.stringify(r)}`);
    if (stayKey) await p.evaluate(x => { const c = document.querySelector(`#ctCard [data-ctf="${x}"][aria-pressed="true"]`); if (c) c.click(); }, k.k);
    await p.waitForTimeout(300);
  }
  rec('③ 요약 숫자 단추가 모두 동작(재실 · 퇴실 모두 표가 그 방으로 걸러지고 줄 수 = 숫자)', keys.filter(k => !k.dis).length >= 4 && !dead.length, `눌러 본 단추 ${keys.filter(k => !k.dis).map(k => k.k + k.n).join(',')} · 문제 ${dead.join(' | ')}`);

  // ---------- ② 「요청 없음」 칩 → [요청 입력] → 방 창 입력 칸 ----------
  const nreq = await p.evaluate(() => { const c = document.querySelector('#ctCard [data-ctf="nreq"]'); return c ? +c.querySelector('b').textContent : -1; });
  await p.evaluate(() => document.querySelector('#ctCard [data-ctf="nreq"]').click()); await p.waitForTimeout(400);
  const A = await p.evaluate(() => { const b = document.querySelector('#ctCard tr[data-ctrow] [data-stepreq]'); return b ? b.dataset.stepreq : ''; });
  const nRows = await p.evaluate(() => document.querySelectorAll('#ctCard tr[data-ctrow]').length);
  rec('② 표의 「요청 없음」 칩: 청소표에 없는 재실이 표에 나오고 줄마다 [요청 입력]', nreq > 0 && nRows === nreq && !!A, `칩 ${nreq} · 줄 ${nRows} · 첫 방 ${A}`);
  await p.evaluate(id => document.querySelector(`#ctCard [data-stepreq="${id}"]`).click(), A); await p.waitForTimeout(500);
  const e0 = await p.evaluate(id => { const d = document.getElementById('dlg'); const f = document.getElementById('rf-' + id + '-t'); return { open: d.open, ed: !!d.querySelector('.sedit.req'), focus: document.activeElement === f, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, dw: d.scrollWidth - d.clientWidth }; }, A);
  rec('② [요청 입력] 1번 → 방 창이 열리고 요청 칸이 펼쳐짐(외출 시각에 커서) · 360px 넘침 0', e0.open && e0.ed && e0.focus && e0.over <= 0 && e0.dw <= 0, JSON.stringify(e0));
  await C.setTime(p, 'rf-' + A, '10:00'); await C.setTime(p, 'rt-' + A, '12:00');
  await p.evaluate(id => { const k = [...document.querySelectorAll(`#dlg input[name="rk-${CSS.escape(id)}"]`)].find(x => x.value === '쓰레기 수거'); if (k) k.click(); }, A);
  await p.fill('#rm-' + A, '생수 2');
  await p.evaluate(id => document.querySelector(`#dlg [data-svc="req"][data-id="${id}"]`).click(), A); await p.waitForTimeout(700);
  const dA = await svcDoc(p, A), dlgA = await p.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, ed: !!d.querySelector('.sedit.req'), info: (d.querySelector('.stayinfo') || {}).textContent || '' }; });
  rec('② 방 창에서 요청 저장(시간 · 종류 · 메모) → 기록됨 · 창은 그대로 · 칸은 닫히고 요청 시간 · 종류가 보임(메모 본문은 청소표에서 — 2026-12-20)', dA && dA.reply && dA.reply.type === 'time' && dA.reply.window === '10:00~12:00' && (dA.reply.kinds || []).includes('쓰레기 수거') && dA.reply.items === '생수 2' && dlgA.open && !dlgA.ed && /10:00~12:00/.test(dlgA.info) && /쓰레기 수거/.test(dlgA.info) && !/생수 2/.test(dlgA.info), JSON.stringify(dA && dA.reply) + ' · ' + JSON.stringify(dlgA));
  const inT = await C.ctRowsBy(p, 'sReq');
  rec('② 저장한 방이 표(청소 요청)에 시간과 함께 나옴', inT.some(x => x.id === A && /10:00~12:00/.test(x.t)), (inT.find(x => x.id === A) || {}).t);

  // 재실 안내 보냄 · 취소(방 창)
  const B = (await C.ctRowsBy(p, 'sNo'))[0].id;
  await p.evaluate(id => document.querySelector(`#ctCard tr[data-ctrow="${id}"] .ctroom`).click(), B); await p.waitForTimeout(500);
  await p.evaluate(id => document.querySelector(`#dlg [data-svc="send"][data-id="${id}"]`).click(), B); await p.waitForTimeout(600);
  const sB = await svcDoc(p, B), iB = await p.evaluate(() => (document.querySelector('#dlg .racts') || {}).textContent || '');
  await p.evaluate(id => { const x = document.querySelector(`#dlg [data-svc="unsend"][data-id="${id}"]`); if (x) x.click(); }, B); await p.waitForTimeout(600);
  const uB = await svcDoc(p, B);
  rec('② 방 창에서 재실 안내 [보냄] → 누가 · 언제 · 수단 기록 · 창에 "안내 보냄" · [취소]도 됨', sB && sB.sent && sB.sent.at && /안내 보냄/.test(iB) && !(uB && uB.sent), `보냄 ${JSON.stringify(sB && sB.sent)} · 창 ${iB.slice(0, 60)} · 취소 뒤 ${JSON.stringify(uB && uB.sent)}`);

  // 청소 X(방 창)
  const Cc = (await C.ctRowsBy(p, 'sNo'))[1].id;
  const okX = await C.openStayReq(p, Cc);
  await p.evaluate(id => document.querySelector(`#dlg [data-svc="refuse"][data-id="${id}"]`).click(), Cc); await p.waitForTimeout(600);
  const dC = await svcDoc(p, Cc), xr = await C.ctRowsBy(p, 'sX');
  rec('② 방 창에서 청소 X → 기록 · 표(청소 X)에 "청소 X"로 나옴', okX && dC && dC.reply && dC.reply.type === 'refuse' && xr.some(x => x.id === Cc && /청소 X/.test(x.t)), JSON.stringify(dC && dC.reply) + ' · ' + ((xr.find(x => x.id === Cc) || {}).t || ''));

  // 청소표 메모(표)
  await p.evaluate(() => { const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await p.waitForTimeout(300);
  await p.evaluate(id => { const m = [...document.querySelectorAll(`#ctCard [data-ctmemo="${id}"]`)].find(e => e.offsetParent); m.click(); }, A); await p.waitForTimeout(400);
  await p.fill('#ctmi', '창가 쪽 먼저'); await p.evaluate(() => document.querySelector('#ctmf button[type=submit]').click()); await p.waitForTimeout(600);
  const mA = await svcDoc(p, A);
  rec('② 청소 요청 메모: 표 줄에서 적고 저장', mA && mA.memo && mA.memo.text === '창가 쪽 먼저', JSON.stringify(mA && mA.memo));

  // 여러 실 한꺼번에(표)
  await p.evaluate(() => document.querySelector('#ctCard [data-bulk="on"]').click()); await p.waitForTimeout(400);
  const bk = await p.evaluate(() => [...document.querySelectorAll('#ctCard [data-bulkid]')].map(e => e.dataset.bulkid));
  const pick2 = bk.filter(x => x !== A && x !== Cc).slice(0, 2);
  for (const id of pick2) { await p.locator(`[data-bulkid="${id}"]`).check(); await p.waitForTimeout(150); }
  await C.setTime(p, 'bkF', '13:00'); await C.setTime(p, 'bkT', '15:00');
  await p.evaluate(() => document.querySelector('.bulkbar [data-bulk="req"]').click()); await p.waitForTimeout(900);
  const bd = await Promise.all(pick2.map(id => svcDoc(p, id)));
  await p.evaluate(() => { const e = document.querySelector('[data-bulk="off"]'); if (e) e.click(); }); await p.waitForTimeout(300);
  rec('② 재실 여러 실 한꺼번에 입력(표 아래): 고른 2실 13:00~15:00 저장', bk.length > 2 && bd.every(d => d && d.reply && d.reply.window === '13:00~15:00'), `고를 수 있는 방 ${bk.length} · ${bd.map(d => d && d.reply && d.reply.window).join(',')}`);

  // ④ 적던 요청 시각이 화면이 다시 그려져도 남음
  const Dd = (await C.ctRowsBy(p, 'sNo'))[0].id;
  await C.openStayReq(p, Dd); await C.typeTime(p, 'rf-' + Dd, '1030', false);
  await p.evaluate(() => { const x = document.createElement('button'); x.type = 'button'; x.dataset.ctv = 'table'; document.getElementById('view').appendChild(x); x.click(); }); await p.waitForTimeout(500);
  const kept = await p.evaluate(id => ({ t: (document.getElementById('rf-' + id + '-t') || {}).value, ed: !!document.querySelector('#dlg[open] .sedit.req') }), Dd);
  rec('④ 방 창에서 치던 외출 시각이 다시 그려져도 남음', kept.ed && /^10:?30$/.test(String(kept.t).replace(/\s/g, '')), JSON.stringify(kept));
  await p.evaluate(() => document.getElementById('dlg').close());

  // ⑤ 360px 넘침
  const f1 = await look(p);
  rec('⑤ 360px 프론트 청소 · 재실 화면 가로 넘침 0', f1.over <= 0, `넘침 ${f1.over}px`);
  const hgt = await p.evaluate(() => document.getElementById('view').scrollHeight);
  console.log(`[NOTE] [측정] 360px 프론트 청소 · 재실 화면 높이 ${hgt}px`);
  rec('⑥ 화면 오류 0', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
