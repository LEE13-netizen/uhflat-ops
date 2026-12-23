// 2026-12-23 재검수 A16 다시 확인: 업무 검색 — 도어락 비번 보는 곳(볼 사람만) · 감사 로그(못 보는 계정 = 까닭 한 줄). 가짜 자료, 비번 값 없음
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch(), { page: p, log } = await open(b, { role: 'fo' });
  const shut = () => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  const see = v => p.evaluate(v => { OPS.DoorPw = Object.assign({}, OPS.DoorPw, { can: () => v ? { view: true, edit: false, b: null } : null, map: () => ({}), err: () => '' }); }, v);
  const q = async t => { await shut(); await p.evaluate(() => document.getElementById('findBtn').click()); await p.waitForTimeout(150); await p.fill('#findQ', t); await p.waitForTimeout(150);
    return p.evaluate(() => ({ ids: [...document.querySelectorAll('#findList [data-find]')].map(x => x.dataset.find), t: document.getElementById('findList').innerText })); };
  await see(true); let r = await q('도어락 비번');
  rec('① 비번 볼 사람: "도어락 비번" 첫 줄 = 보기(객실 창), 변경 요청도 함께', r.ids[0] === 'doorpw' && r.ids.includes('pwchange'), r.ids.join());
  await p.press('#findQ', 'Enter'); await p.waitForTimeout(500);
  rec('① 누르면 운영판(객실 누르기)', await p.evaluate(() => !!document.querySelector('.rt[data-room]') && !document.getElementById('dlg').open), '');
  r = await q('비번 변경'); rec('① "비번 변경"은 변경 요청이 먼저', r.ids[0] === 'pwchange', r.ids.join());
  await see(false); r = await q('도어락 비번'); rec('② 못 보는 계정: 보기 줄 없음 · 변경 요청만 먼저', !r.ids.includes('doorpw') && r.ids[0] === 'pwchange', r.ids.join());
  for (const t of ['감사 로그', '감사로그', '감사 기록']) { r = await q(t); rec(`③ 못 보는 계정 "${t}" = 결과 없음 + 까닭 한 줄(PIN으로 가지 않음)`, !r.ids.length && /부서장과 SYSTEM OWNER/.test(r.t), r.t); }
  await p.press('#findQ', 'Enter'); rec('③ Enter를 눌러도 옮기지 않음', await p.evaluate(() => document.getElementById('dlg').open), '');
  r = await q('로그인 번호'); rec('③ "로그인 번호"는 그대로 PIN 바꾸기', r.ids[0] === 'set-pin', r.ids.join());
  await shut(); await p.evaluate(() => { const x = document.createElement('button'); x.id = 'auditBtn'; x.textContent = '감사 로그'; x.onclick = () => { window.__aud = 1; }; document.body.appendChild(x); });
  r = await q('감사 로그'); await p.press('#findQ', 'Enter'); await p.waitForTimeout(300);
  rec('④ 볼 수 있는 계정: 첫 줄 = 감사 로그 → 누르면 그 단추와 같게 열림', r.ids[0] === 'audit' && await p.evaluate(() => window.__aud === 1 && !document.getElementById('dlg').open), r.ids.join());
  rec('⑤ 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join());
  await b.close(); const ok = R.length === 11 && R.every(Boolean); console.log(ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})();
