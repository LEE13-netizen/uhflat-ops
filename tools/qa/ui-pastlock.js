// 지난 날짜 잠금 시험 (2026-12-09 대표 결정 96 = 가) — 청소 · 재실 화면: 오늘 · 어제는 기록 단추 그대로, 이틀 전부터는 보기만
//   ① 오늘 · 어제: 표 카드 단계 단추(.ctgo) · 메모 단추 · 목록 기록 단추(data-svc)가 보임 · 잠금 안내 없음
//   ② 이틀 전: 기록 단추 0(단계 · 메모 · 요청 · 배정 · 여러 실 · 예약표 도구 · 연박 확정 · 고정 메모) + 안내 한 줄 · 방 창에도 기록 단추 0
//   ③ 이틀 전에 지난 화면의 단추를 억지로 눌러도(단계 · 메모 엔터 · 배정 · 연박 확정 · 예약 추가) 저장 0 · "이틀 전 날짜는 보기만입니다"
//   ④ 앞날(내일)은 잠그지 않음 ⑤ 360px 가로 넘침 0 ⑥ 서버 규칙 흉내에 걸린 저장 0 · 화면 오류 0
// 시험 자료(seed.json)는 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const TODAY = '2026-12-03', YEST = '2026-12-02', OLD = '2026-12-01', NEXT = '2026-12-04', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const WRITE_SEL = '[data-svc],[data-ctmemo],[data-ctmemoform],[data-asgopen],[data-asgedit],select[data-asg],[data-bulk],[data-stayfix],[data-fmemo],[data-crule],[data-stepreq],[data-secack],[data-stagemenu],[data-lnedit],#addStay,#rFile,#roomAdd';

(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (hash, label, { w = 360, h = 780 } = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${TODAY}T10:10:00+09:00`) }); await p.goto(URL + hash); await p.waitForTimeout(500);
    const k = p.locator('#lock button:visible', { hasText: label }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await p.waitForTimeout(700);
    return { p, ctx };
  };
  // 날짜 고르기: 화면의 날짜 칩(data-rdate)과 같은 누름 처리를 쓴다(검색 「청소 기록 12/1」로 가는 것과 같은 상태)
  const goDate = async (p, d) => { await p.evaluate(d => { const x = document.createElement('button'); x.type = 'button'; x.dataset.rdate = d; document.getElementById('view').appendChild(x); x.click(); }, d); await p.waitForTimeout(600); };
  const look = (p, sel) => p.evaluate(([sel]) => {
    const vis = e => !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
    const v = document.getElementById('view');
    return { go: [...v.querySelectorAll('#ctCard .ctgo')].filter(vis).length, memo: [...v.querySelectorAll('#ctCard [data-ctmemo]')].length, svc: [...v.querySelectorAll('[data-svc]')].length,
      write: [...v.querySelectorAll(sel)].map(e => e.dataset.svc || Object.keys(e.dataset)[0] || e.id).slice(0, 3000), rows:   /* 2026-12-12 표에 재실 안내 칸이 생겨 단추가 400개를 넘음 */ v.querySelectorAll('#ctCard tr[data-ctrow]').length,
      lock: [...v.querySelectorAll('.plock')].map(e => e.textContent.trim()), over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      pressed: (v.querySelector('[data-rdate][aria-pressed="true"]') || {}).textContent || '' }; }, [sel]);
  const svcStore = p => p.evaluate(() => localStorage.getItem('opsFrame:v1:roomSvc') || '');
  const daysStore = p => p.evaluate(() => localStorage.getItem('opsFrame:v1:roomDays') || '');

  // ---------- 관리자(부서장 시험) 360px ----------
  const { p } = await open('#mg', '관리자');
  const t0 = await look(p, WRITE_SEL);
  rec('① 오늘: 표 카드 단계 단추 · 메모 단추 · 목록 기록 단추가 보임 · 잠금 안내 없음', t0.rows > 0 && t0.go > 0 && t0.memo > 0 && t0.svc > 0 && !t0.lock.length, `줄 ${t0.rows} · 단계 ${t0.go} · 메모 ${t0.memo} · data-svc ${t0.svc} · 기록 단추 ${t0.write.length}`);
  await goDate(p, YEST);
  const y0 = await look(p, WRITE_SEL);
  rec('① 어제(야간 자정 넘긴 마무리): 단계 · 메모 · 기록 단추 그대로 · 잠금 안내 없음', y0.rows > 0 && y0.go > 0 && y0.memo > 0 && y0.svc > 0 && !y0.lock.length, `줄 ${y0.rows} · 단계 ${y0.go} · 메모 ${y0.memo} · data-svc ${y0.svc}`);
  await goDate(p, OLD);
  const o0 = await look(p, WRITE_SEL);
  rec('② 이틀 전: 표 카드 줄은 보이고 기록 단추 0(단계 · 메모 · 요청 · 배정 · 여러 실 · 예약표 도구 등)', o0.rows > 0 && o0.go === 0 && o0.memo === 0 && o0.svc === 0 && o0.write.length === 0, `줄 ${o0.rows} · 남은 기록 단추 ${o0.write.length} ${[...new Set(o0.write)].slice(0, 8).join(',')}`);
  rec('② 이틀 전: 맨 위 안내 한 줄 "이틀 전 날짜는 보기만 — 고칠 것은 부서장이 「감사 로그」에서 되돌립니다"', o0.lock.length === 1 && /이틀 전 날짜는 보기만/.test(o0.lock[0]) && /감사 로그/.test(o0.lock[0]), o0.lock.join(' | '));
  rec('⑤ 이틀 전 360px: 가로 넘침 0', o0.over <= 0, `넘침 ${o0.over}px`);
  console.log(`[NOTE] [측정] 이틀 전 날짜 화면의 기록 단추(360px 관리자): 오늘 ${t0.write.length} · 어제 ${y0.write.length} → 이틀 전 ${o0.write.length}`);

  // ② 방 창(표의 호수를 눌러 엶)
  const rid = await p.evaluate(() => (document.querySelector('#ctCard tr[data-ctrow]') || {}).dataset.ctrow || '');
  await p.evaluate(id => document.querySelector(`#ctCard tr[data-ctrow="${CSS.escape(id)}"] .ctroom`).click(), rid); await p.waitForTimeout(600);
  const dl = await p.evaluate(sel => { const d = document.getElementById('dlg'); return { open: !!(d && d.open), w: d ? [...d.querySelectorAll(sel)].map(e => e.dataset.svc || Object.keys(e.dataset)[0] || e.id) : [], lock: d ? d.querySelectorAll('.plock').length : 0 }; }, WRITE_SEL);
  rec('② 이틀 전에 연 방 창: 그날 기록 단추(청소 단계 · 요청 · VIP · 고정 규칙 · 예약 추가 · 연박 확정) 0 · 안내 한 줄', dl.open && dl.w.length === 0 && dl.lock === 1, JSON.stringify(dl));
  await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });

  // ③ 억지로 누르기: 지난 화면에 남아 있던 단추 · 폼을 흉내 낸다
  const before = { svc: await svcStore(p), days: await daysStore(p) };
  const forced = [];
  for (const act of ['co', 'start', 'cleaned', 'done', 'req', 'refuse', 'kindfull', 'vipset', 'late', 'ext']) {
    await p.evaluate(([act, id]) => { const x = document.createElement('button'); x.type = 'button'; x.dataset.svc = act; x.dataset.id = id; document.getElementById('view').appendChild(x); x.click(); }, [act, rid]); await p.waitForTimeout(250);
    forced.push(act);
  }
  const msg = await p.evaluate(() => (() => { /* 결정 520: 안내는 알림 풍선 한 곳에만 — 글이 있는지가 아니라 화면 안에서 가려지지 않고 보이는지를 본다 */ const out = []; const t = document.getElementById('opsToast'), a = document.getElementById('alert'); if (t && /\bon\b/.test(t.className)) { const r = t.getBoundingClientRect(), c = getComputedStyle(t), x = r.left + r.width / 2, y = r.top + r.height / 2, pe = t.style.pointerEvents; t.style.pointerEvents = 'auto'; const h = document.elementFromPoint(x, y); t.style.pointerEvents = pe; if (r.width > 40 && r.height > 14 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && c.visibility !== 'hidden' && +c.opacity > .5 && h && t.contains(h)) out.push(t.textContent); } if (a && a.offsetParent) { const r = a.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) out.push(a.textContent); } return out.join(' '); })());   // 결정 520: 누른 뒤 안내는 알림 풍선 한 곳에만
  // 메모 칸에서 엔터(제출)
  await p.evaluate(id => { const f = document.createElement('form'); f.id = 'ctmf'; f.dataset.ctmemoform = id; f.innerHTML = '<input id="ctmi" value="시험 메모 지난 날짜"><button type="submit">저장</button>'; document.getElementById('view').appendChild(f); f.requestSubmit(); }, rid); await p.waitForTimeout(400);
  // 담당 고르기 · 연박 확정 · 배정 화면 열기 · 여러 실 요청
  await p.evaluate(id => { const s = document.createElement('select'); s.dataset.asg = id; s.innerHTML = '<option value="시험담당">시험담당</option>'; document.getElementById('view').appendChild(s); s.dispatchEvent(new Event('change', { bubbles: true })); }, rid); await p.waitForTimeout(300);
  await p.evaluate(id => { for (const v of ['out', 'stay']) { const x = document.createElement('button'); x.type = 'button'; x.dataset.stayfix = v; x.dataset.id = id; document.getElementById('view').appendChild(x); x.click(); } }, rid); await p.waitForTimeout(300);
  await p.evaluate(() => { const x = document.createElement('button'); x.type = 'button'; x.dataset.asgopen = '1'; document.getElementById('view').appendChild(x); x.click(); }); await p.waitForTimeout(400);
  const asgB = await p.evaluate(() => !!document.getElementById('asgBoard'));
  await p.evaluate(() => { const x = document.createElement('button'); x.type = 'button'; x.dataset.bulk = 'on'; document.getElementById('view').appendChild(x); x.click(); }); await p.waitForTimeout(300);
  const bulkOn = await p.evaluate(() => !!document.querySelector('#view [data-bulkid]'));
  const after = { svc: await svcStore(p), days: await daysStore(p) };
  rec('③ 이틀 전에 억지로 누른 단계 · 요청 · VIP · 레이트 · 연장 단추 → 저장 0 · "이틀 전 날짜는 보기만입니다"', after.svc === before.svc && /이틀 전 날짜는 보기만입니다/.test(msg), `누름 ${forced.join(',')} · 알림 "${msg}"`);
  rec('③ 메모 엔터 · 담당 고르기 · 연박 확정도 저장 0 · 배정 화면 · 여러 실 입력이 열리지 않음', after.svc === before.svc && after.days === before.days && !asgB && !bulkOn, JSON.stringify({ svcSame: after.svc === before.svc, daysSame: after.days === before.days, asgB, bulkOn }));
  const old2 = await look(p, WRITE_SEL);
  rec('③ 누른 뒤 다시 그려도 이틀 전 화면의 표 카드 단계 · 메모 단추 0', old2.go === 0 && old2.memo === 0 && old2.lock.length === 1, `단계 ${old2.go} · 메모 ${old2.memo}`);

  // ④ 앞날(내일)은 잠그지 않음 · 어제로 돌아가면 다시 누를 수 있음
  await goDate(p, NEXT);
  const n0 = await look(p, WRITE_SEL);
  rec('④ 내일(예정): 잠금 안내 없음 · 기록 단추(요청 입력 등)가 있음', !n0.lock.length && n0.svc > 0 && n0.memo > 0, `data-svc ${n0.svc} · 메모 ${n0.memo} · 단계 ${n0.go}`);
  await goDate(p, YEST);
  const y1 = await look(p, WRITE_SEL);
  const gid = await p.evaluate(() => { const b = document.querySelector('#ctCard .ctgo'); return b ? b.dataset.id : ''; });
  const yBefore = await svcStore(p);
  if (gid) { await p.evaluate(id => document.querySelector(`#ctCard .ctgo[data-id="${CSS.escape(id)}"]`).click(), gid); await p.waitForTimeout(700); await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) { const ok = d.querySelector('.btn.main'); if (ok) ok.click(); } }); await p.waitForTimeout(500); }
  const yAfter = await svcStore(p);
  rec('④ 어제로 돌아가면 단계 단추를 누를 수 있고 저장됨(어제 기록)', y1.go > 0 && !!gid && yAfter !== yBefore && yAfter.includes(YEST + '__' + gid), `단계 ${y1.go} · 누른 방 ${gid}`);
  const viol = await p.evaluate(() => (window.__guardViol || []).length);
  await p.context().close();

  // ---------- 프론트 360px: 이틀 전 = 보기만, 예약표 도구 없음 ----------
  { const { p: q } = await open('#fo', '프론트');
    const f0 = await look(q, WRITE_SEL);
    await goDate(q, OLD);
    const f1 = await look(q, WRITE_SEL);
    rec('② 프론트: 오늘은 기록 단추 · 예약표 도구가 있고, 이틀 전은 0 + 안내', f0.write.length > 0 && f0.write.includes('rFile') && f1.write.length === 0 && f1.lock.length === 1 && f1.over <= 0, `오늘 ${f0.write.length} → 이틀 전 ${f1.write.length} · 넘침 ${f1.over}px`);
    console.log(`[NOTE] [측정] 프론트 360px 기록 단추: 오늘 ${f0.write.length} → 이틀 전 ${f1.write.length}`);
    await q.context().close(); }

  // ---------- 키핑 부서장 360px: 이틀 전 = 보기만 ----------
  { const { p: q } = await open('#hk', '키핑');
    await q.evaluate(() => sessionStorage.setItem('ops.workB:HK', 'main')); await q.reload(); await q.waitForTimeout(800);
    await q.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="svc"]'); if (e) e.click(); }); await q.waitForTimeout(700);
    const h0 = await look(q, WRITE_SEL);
    await goDate(q, OLD);
    const h1 = await look(q, WRITE_SEL);
    rec('② 키핑 부서장: 오늘은 기록 단추가 있고, 이틀 전은 0(배정 · 담당 바꾸기 포함) + 안내 · 넘침 0', h0.write.length > 0 && h1.write.length === 0 && h1.lock.length === 1 && h1.over <= 0, `오늘 ${h0.write.length} → 이틀 전 ${h1.write.length} · 넘침 ${h1.over}px`);
    console.log(`[NOTE] [측정] 키핑 부서장 360px 기록 단추: 오늘 ${h0.write.length} → 이틀 전 ${h1.write.length}`);
    await q.context().close(); }

  rec('⑥ 서버 규칙 흉내에 걸린 저장 0 · 화면 오류 없음', viol === 0 && !errs.length, `걸린 저장 ${viol} · ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
