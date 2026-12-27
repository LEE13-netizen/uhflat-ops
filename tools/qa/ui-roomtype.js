// 2026-12-19 대표 지적(원문 "그리고 예약자 정보 룸타입 글씨 짤린다", 대표는 Mac Safari): 객실 창 「예약자 정보」 룸타입 · 보관함 「손님」 표 룸타입 칸 — 긴 이름도 잘리지 않고(말줄임 없음) 줄바꿈으로 전부 보임
//   휴대폰 360 · 390, PC 1280 · 1440, 주간 · 다크. 다른 줄(예약자 · 예약번호 · 연락처 · 투숙 날짜)의 이름 칸 정렬 그대로.
//   타입 이름은 지어낸 값(실제 타입 이름은 저장소에 넣지 않음).
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const LONG = ['Deluxe Twin with City View (Non-smoking) — Extra Long Test Type Name', '디럭스 트윈 시티뷰 금연 객실 아주 긴 시험용 타입 이름 테스트', 'SUPERIOR_DOUBLE_CITYVIEW_NONSMOKING/EXTRA-LONG-CODE-NAME-TEST', '디럭스트윈시티뷰금연객실(아주긴시험용타입이름)테스트'];
const KIND = ['영어', '한국어', '띄어쓰기 없는 영문 코드', '띄어쓰기 없는 한국어'];

async function prep(page, type) {
  // 객실 정보(속성 문서)의 방 하나 타입을 긴 이름으로 → 다시 읽기
  const id = await page.evaluate(t => { const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')); const M = P.main || P; const id = Object.keys(M.rooms).find(k => /^main-/.test(k)) || Object.keys(M.rooms)[0]; M.rooms[id].type = t; localStorage.setItem('opsFrame:v1:property', JSON.stringify(P)); return id; }, type);
  await page.reload(); await page.waitForTimeout(700);
  const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(400); }
  // 프론트 개인 계정 + 가짜 서버(guest_get): 예약자 · 예약번호 · 연락처가 있는 「예약자 정보」 칸(gBox) — 운영 프론트 화면과 같은 길
  await page.evaluate(id => {
    const row = { room: id, ci: '2026-12-01', out: '2026-12-04', name: 'FAKEGUEST LONGNAME TESTER', resNo: 'ZZ9000123456', phone1: '01000001111', phone1Src: 'resv', phone2: null, phone2Src: null, version: 1 };
    const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
    window.OPS.SB = { from: () => q, rpc: async (fn, a) => fn === 'guest_get' ? { data: { row: a.p_room === id ? row : null, stale: false } } : fn === 'guest_board' ? { data: { rows: [] } } : { data: null, error: { code: 'PGRST202', message: 'x' } } };
    window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-fo', name: '시험프', lock() {} }, {});
    if (window.OPS.Guest && window.OPS.Guest.clear) window.OPS.Guest.clear();
  }, id);
  return id;
}
async function win(page, id) {
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await go(page, 'board'); await page.waitForTimeout(300);
  await page.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector(`[data-room="${x}"]`); if (e) e.click(); }, id); await page.waitForTimeout(1200);
  return page.evaluate(() => {
    const d = document.getElementById('dlg'), b = d && d.querySelector('#gBox'); if (!b) return { nobox: d ? [...d.querySelectorAll('.gsbox')].map(x => x.id).join() : 'nodlg' };
    const rows = [...b.querySelectorAll('.gl')], tp = rows.find(r => /룸타입|Room type/i.test((r.querySelector('.gk') || {}).textContent || ''));
    if (!tp) return { none: true };
    const v = tp.querySelector('.gk').nextElementSibling, s = getComputedStyle(v), W = b.getBoundingClientRect();
    const cut = v.scrollWidth > v.clientWidth + 1 || v.scrollHeight > v.clientHeight + 1 || s.textOverflow === 'ellipsis' && s.overflow !== 'visible' || s.whiteSpace === 'nowrap';
    const out = [...b.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > W.right + 1 || r.left < W.left - 1); }).length;
    // 위쪽 칸(overflow 가림)이 글을 잘라 먹는지: 값 칸의 네 모서리가 가리는 조상 안에 있는가
    const vr = v.getBoundingClientRect(); let clip = 0; for (let e = v.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) { const r = e.getBoundingClientRect(); if (/hidden|clip/.test(cs.overflowX) && (vr.right > r.right + 1 || vr.left < r.left - 1)) clip++; if (/hidden|clip/.test(cs.overflowY) && (vr.bottom > r.bottom + 1 || vr.top < r.top - 1)) clip++; } }
    const lx = rows.map(r => Math.round(r.querySelector('.gk').nextElementSibling ? r.querySelector('.gk').nextElementSibling.getBoundingClientRect().left : -1));
    return { clip, txt: v.textContent, full: v.innerText.replace(/\s+/g, ' ').trim(), cut, out, lines: Math.round(v.getBoundingClientRect().height / parseFloat(s.lineHeight || 20)), lx: [...new Set(lx)], ws: s.whiteSpace, to: s.textOverflow };
  });
}
(async () => {
  const b = await chromium.launch();
  const V = [['휴대폰 360', 360, 740], ['휴대폰 390', 390, 844], ['PC 1280', 1280, 800], ['PC 1440', 1440, 900]];
  for (const theme of ['day', 'night']) {
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    await page.evaluate(t => { try { localStorage.setItem('opsFrameUi:theme', t); } catch (e) {} }, theme);
    for (const [ti, type] of LONG.entries()) {
      const id = await prep(page, type);
      for (const [tag, w, h] of V) {
        await page.setViewportSize({ width: w, height: h });
        const a = await win(page, id);
        if (process.env.SHOT && ti === 2 && theme === 'day') { await page.screenshot({ path: `${process.env.SHOT}-${w}.png` }); }
        const ok = a && !a.none && a.full.includes(type) && !a.cut && !a.clip && a.out === 0 && a.lx.length === 1;
        rec(`${theme === 'day' ? '주간' : '다크'} · ${tag} · ${KIND[ti]} 긴 타입: 전부 보임(잘림 · 말줄임 0) · 창 밖 넘침 0 · 값 칸 왼쪽 정렬 같음`, ok, JSON.stringify(a));
      }
    }
    rec(`${theme === 'day' ? '주간' : '다크'}: 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ').slice(0, 200));
    await ctx.close();
  }
  // 보관함 「손님」 표: 룸타입 칸 = 말줄임 없음 · 줄바꿈(칸 너비 그대로, 최대 3줄) · 손님 창에 룸타입 전체
  for (const [tag, w, h] of [['PC 1280', 1280, 800], ['휴대폰 360', 360, 740]]) {
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00' });
    await page.evaluate(t => { const P = JSON.parse(localStorage.getItem('opsFrame:v1:property')); const M = P.main || P; const id = Object.keys(M.rooms).find(k => /^main-/.test(k)); M.rooms[id].type = t; localStorage.setItem('opsFrame:v1:property', JSON.stringify(P)); localStorage.setItem('qa.gbRoom', id); }, LONG[2]);
    await page.reload(); await page.waitForTimeout(700);
    { const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(400); } }
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => {
      const id = localStorage.getItem('qa.gbRoom'), row = { room: id, ci: '2026-12-01', out: '2026-12-04', nights: 3, name: '가짜손님하나', resLast4: '0001', platform: '플랫폼가', state: 'stay', hasPhone: true, sheetPos: null };
      const full = Object.assign({}, row, { resNo: 'ZZ-5000001', phone1: '01000005001', phone1Src: 'resv', phone2: null, version: 1, gone: false, phoneGone: false });
      const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
      window.OPS.SB = { from: () => q, async rpc(fn, a) { if (fn === 'guest_search') return { data: { rows: [row], more: false, total: 1, offset: 0, stale: false }, error: null }; if (fn === 'guest_get') return { data: { row: full, stale: false, coFail: 0 }, error: null }; return { data: null, error: { code: 'PGRST202', message: 'x' } }; } };
      window.OPS.Auth = { kind: 'personal', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-fo', name: '시험프', lock() {} };
      if (window.OPS.Guest) window.OPS.Guest.clear();
    });
    await go(page, 'rooms'); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    { const g = page.locator('#view [data-ak="guest"]'); if (await g.count()) { await g.click(); await page.waitForTimeout(700); } }
    const t = await page.evaluate(() => { const td = document.querySelector('#view table.gt td.gty'); if (!td) return null; const sp = td.querySelector('span'), cs = sp ? getComputedStyle(sp) : null, lh = cs ? parseFloat(cs.lineHeight) || 18 : 18;
      return { txt: td.innerText.trim(), title: sp ? sp.title : '', ell: /…/.test(td.textContent) || getComputedStyle(td).textOverflow === 'ellipsis', ws: getComputedStyle(td).whiteSpace, lines: sp ? Math.round(sp.getBoundingClientRect().height / lh) : 0, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    await page.evaluate(() => { const r = document.querySelector('#view table.gt tr.grow'); if (r) r.click(); }); await page.waitForTimeout(700);
    const det = await page.evaluate(() => (document.querySelector('#dlg[open] #gwBox') || {}).innerText || '');
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-gbook-${w}.png` });
    rec(`손님 표 · ${tag}: 룸타입 칸 말줄임 없음 · 줄바꿈 · 3줄 이하 · 넘침 0 · 손님 창에 룸타입 전체`, t && !t.ell && t.ws === 'normal' && t.lines >= 1 && t.lines <= 3 && t.title === LONG[2] && t.over <= 0 && det.includes('룸타입') && det.includes(LONG[2]), JSON.stringify({ t, det: det.slice(0, 160) }));
    rec(`손님 표 · ${tag}: 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ').slice(0, 200));
    await ctx.close();
  }
  await b.close();
  const ok = R.filter(Boolean).length; console.log(`\n예약자 정보 룸타입 잘림: ${ok}/${R.length} 통과`); process.exit(ok === R.length ? 0 : 1);
})();
