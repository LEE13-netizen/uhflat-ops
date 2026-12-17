// 2026-12-14 대표 결정 234 = 가 [린넨 추가 기입] — DB 변경 없음(청소 기록 문서 안 lnAdd 칸, 청소 단계 칸이 아니라 0053 · 0059 담당 검사 밖)
//   ① 키핑 전체 화면: 청소를 시작한 방 줄에 [＋ 린넨] · 시작 전 방에는 없음
//   ② [＋ 린넨] → 창(8품목 0~10) · 아무것도 안 누르면 [저장] 막힘 → 퀸 커버 1 · 베개 커버 2 → [저장] = lnAdd 한 줄(누가 · 언제) · 이력 "린넨 추가 기입 (…)"
//   ③ 두 번째 기입 = 앞에 덧붙음(앞 줄 그대로) · 창에 "이 방 오늘 추가 기입 1번"
//   ④ 재고 화면 「오늘 객실 투입」에 추가 기입이 더해짐 · "추가 기입 2번"
//   ⑤ 하루 마감 칸(snapFields): 추가 기입 = 투입 · 걷음 둘 다(교체), 침구류 합(장)에도
//   ⑥ 프론트 화면에는 단추 없음(키핑 몫)
//   시험 자료는 지어낸 값
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept;
    const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, { no: id.split('-')[1], b: id.split('-')[0] }); else await S[fn](D, id, cur, w, ...a);
  }
  window.__guardRole = '';
}, [D, steps]);
const dlgOf = page => page.evaluate(() => { const d = document.getElementById('dlg'), ok = d.querySelector('[data-lnadd-ok]'); return { open: d.open, t: d.textContent.replace(/\s+/g, ' '), rows: d.querySelectorAll('.lncr').length, ok: ok ? { dis: ok.disabled, t: ok.textContent.trim() } : null }; });
const logOf = d => (d && d.log || []).map(x => x.what || x.t || x.text || JSON.stringify(x)).join(' | ');
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
  const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(); }, D);
  const [O1, O2] = info.filter(x => x.startsWith('main-'));   // 화면 기본 = 본관
  rec('⓪ 시험 자료: 퇴실 2', !!(O1 && O2), [O1, O2].join(','));
  await prep(page, [['FO', 'checkout', O1], ['HK', 'start', O1], ['FO', 'checkout', O2]]);
  await page.reload(); await page.waitForTimeout(900); await closeDlg(page);
  await go(page, 'svc'); await page.waitForTimeout(700);

  const btn = id => page.locator(`.srow [data-lnadd="${id}"]`);
  rec('① 청소 시작한 방 줄에 [＋ 린넨] · 시작 전 방에는 없음', (await btn(O1).count()) === 1 && (await btn(O2).count()) === 0, `${await btn(O1).count()} / ${await btn(O2).count()}`);

  await btn(O1).click(); await page.waitForTimeout(300);
  let g = await dlgOf(page);
  rec('②-1 창: 8품목 줄 · 아무것도 안 누르면 [저장] 막힘', g.open && g.rows === 8 && g.ok && g.ok.dis && /린넨 추가 기입/.test(g.t), `${g.rows} · ${g.ok && g.ok.t}`);
  await page.locator('#dlg [data-lnadd-n="mq.1"]').click(); await page.locator('#dlg [data-lnadd-n="pc.2"]').click(); await page.waitForTimeout(150);
  g = await dlgOf(page);
  rec('②-2 퀸 커버 1 · 베개 커버 2 → [저장 (3장)] 켜짐', g.ok && !g.ok.dis && /저장 \(3장\)/.test(g.ok.t), g.ok && g.ok.t);
  await page.locator('#dlg [data-lnadd-ok]').click(); await page.waitForTimeout(600);
  let d = await svcDoc(page, O1);
  const a0 = d && d.lnAdd && d.lnAdd[0];
  rec('②-3 저장 = lnAdd 한 줄(퀸 커버 1 · 베개 커버 2 · 나머지 0 · 누가 · 언제) · 이력 "린넨 추가 기입 (퀸커버1 베개2)" · 청소 단계는 그대로', a0 && a0.mq === 1 && a0.pc === 2 && a0.large === 0 && a0.dc === 0 && a0.at > 0 && a0.role === 'HK' && !('bed' in a0) && /린넨 추가 기입 \(퀸커버1 베개2\)/.test(logOf(d)) && !d.cleaned && !d.done, JSON.stringify(a0));

  await btn(O1).click(); await page.waitForTimeout(300);
  g = await dlgOf(page);
  await page.locator('#dlg [data-lnadd-n="mq.1"]').click(); await page.locator('#dlg [data-lnadd-n="pc.1"]').click(); await page.locator('#dlg [data-lnadd-ok]').click(); await page.waitForTimeout(600);
  d = await svcDoc(page, O1);
  rec('③ 두 번째 기입: 창에 "이 방 오늘 추가 기입 1번" · 앞에 덧붙음(앞 줄 그대로)', /이 방 오늘 추가 기입 1번/.test(g.t) && d.lnAdd.length === 2 && d.lnAdd[0].pc === 1 && d.lnAdd[1].pc === 2, `${g.t.slice(0, 80)} · ${d.lnAdd.length}`);

  await go(page, 'desk'); await page.waitForTimeout(500);
  const tot = await page.evaluate(() => (document.querySelector('#stockCard .lntot') || {}).textContent || '');
  rec('④ 재고 화면 오늘 객실 투입: 추가 기입 합(퀸 커버 2 · 베개 커버 3) · "추가 기입 2번"', /퀸 커버 2 · 베개 커버 3/.test(tot) && /추가 기입 2번/.test(tot), tot);

  const f = await page.evaluate(doc => window.OPS.HkLinen.snapFields([doc], { occ: 1, sale: 1 }).hk, d);
  rec('⑤ 하루 마감 칸: 추가 기입 = 투입 · 걷음 둘 다(퀸 2 · 베개 3, 침구류 합 5) · 방 수는 안 셈', f.ln.it.mq === 2 && f.ln.it.pc === 3 && f.ln.bed === 5 && f.rc.bed === 5 && f.ln.rooms === 0 && f.ln.add === 1, JSON.stringify({ ln: f.ln.bed, rc: f.rc.bed, rooms: f.ln.rooms }));

  const fo = await open(b, { role: 'fo', time: D + 'T13:30:00+09:00', keep: ctx });
  await fo.page.waitForTimeout(500); await closeDlg(fo.page); await go(fo.page, 'svc'); await fo.page.waitForTimeout(700);
  const foBtn = await fo.page.locator('[data-lnadd]').count();
  rec('⑥ 프론트 화면에는 [＋ 린넨] 없음(키핑 몫)', foBtn === 0, `${foBtn}`);

  const viol = await page.evaluate(() => (window.__guardViol || []).length);
  const E = errs(log).concat(errs(fo.log));
  rec('⑦ 서버 규칙 흉내에 걸린 저장 0 · 화면 오류 없음', viol === 0 && !E.length, `${viol} · ${E.join(' | ')}`);
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[ERROR] ' + (e && e.stack || e)); process.exit(1); });
