// 2026-12-07 재실 안내 발송 되살리기(대표 결정 ⑮⑯⑰) — DB 변경 없음(청소 기록의 sent 칸, 0021: 프론트 · 관리만 쓰기)
//   ① 야간(마감 전): 첫 화면 맨 위 "재실 안내 안 보낸 방 n실 [보내기]" → 「재실 안내」 카드 → 방을 누르면 1번에 기록(누가 · 언제 · 수단)
//      수단은 마지막에 고른 것이 기본 · 잘못 누르면 [취소] · 손님 요청을 이미 적은 방은 세지 않음
//   ② 야간 [근무 끝] → 인수인계 "남은 내 일"에 "재실 안내 안 보낸 방 n(호수)"이 자동으로 들어가고 기록에 남음
//   ③ 주간 [근무 시작] → "인수인계 받기" 창에 그 항목 → [확인했습니다] · 마감이 지나면 경고 줄 · 다 보내면 "모두 보냈습니다"
//   ④ 야간 근무 시작 뒤에는 그날 안내를 더 세지 않음 ⑤ 다른 날 화면 · 키핑 화면에는 없음 ⑥ 휴대폰
//   마감 시각 = 설정의 주간 근무 시작 시각(한 곳). 연락처 · 문자 내용은 다루지 않는다. 시험 자료는 지어낸 값(seed)
const { open, go, chromium, setTime, openStayReq } = require('./ui-common.js');
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => (a.at || 0) - (b.at || 0)), c);
const doc = (p, id) => p.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
// 2026-12-12 「재실 안내」 = 청소 · 재실 표 위 한 줄(#sv-note) + 줄마다 「안내」 칸(대표 지시 12/11). 휴대폰은 같은 단추가 줄 아래에 있어 보이는 것만 센다
const card = p => p.evaluate(() => { { const f = document.querySelector('#ctCard [data-notefold][aria-expanded="false"]'); if (f && !document.getElementById('sv-note')) f.click(); }   // 결정 473: 재실 안내 상자는 [수단 ○○ ▾]를 눌러 펼침
  const c = document.getElementById('sv-note'), K = document.getElementById('ctCard'), T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; if (!c || !K) return null;
  const vis = e => !!(e.offsetParent || e.getClientRects().length), V = sel => [...K.querySelectorAll(sel)].filter(vis);
  const nb = V('.noteb1'), hs = [...nb, ...c.querySelectorAll('[data-notevia]')].map(e => e.getBoundingClientRect().height);
  const rowOf = e => { const r = e.closest('tr'); const id = r && (r.dataset.ctrow || r.dataset.ctsub); const no = id ? id.split('-').pop() : ''; return no; };
  const cellT = e => no => no + ' ' + T(e.closest('.ctnc, .ctnm'));
  const uniq = a => [...new Set(a)];
  return { n: +(T(c.querySelector('.c')) || 0), sub: T(c.querySelector('.ctnt')) + ' ' + T(c.querySelector('p.sub')), ok: T(c.querySelector('.okline')), via: [...c.querySelectorAll('[data-notevia]')].map(b => T(b) + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')),
    need: uniq(nb.map(b => b.dataset.id)), btn: nb[0] ? nb[0].getAttribute('aria-label') : '', btnT: T(nb[0]), sentN: +(T(c.querySelector('.ntsent b')) || 0), sent: uniq(V('.notes1').map(e => cellT(e)(rowOf(e)))), off: uniq(V('.noteoff').map(e => cellT(e)(rowOf(e)))),
    others: [...c.querySelectorAll('[data-svcb]')].map(T), late: c.classList.contains('late'), over: K.scrollWidth - K.clientWidth, minH: hs.length ? Math.round(Math.min(...hs)) : 0, top: Math.round(c.getBoundingClientRect().top), text: T(c) }; });
// 보이는 것 하나를 누름(데스크톱 칸 · 휴대폰 줄 아래 중 보이는 쪽)
const clickV = (p, sel) => p.evaluate(sel => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent || x.getClientRects().length); if (e) e.click(); return !!e; }, sel);
// 2026-12-18 Ops 지시: 따로 있던 "재실 안내 안 보낸 방" 줄(notebar)은 미마감 띠로 합침 — 마감 전 = 진행 막대 "재실 안내 보낸/전체 · (마감)까지", 마감 지나 남으면 띠에 긴급 "재실 안내 안 보냄 n" + 막대 "마감 (시각) 지남"
//   n = 안 보낸 방 수 · late = 마감 지남(긴급) · btn = 보이는 누를 것(막대 또는 칩, 누르면 안 보낸 방만 표로)
const bar = p => p.evaluate(() => { const o = document.getElementById('openbar'), T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '', vis = e => e && e.getClientRects().length && getComputedStyle(e).display !== 'none';
  if (!o || o.hidden) return null; const all = [...o.querySelectorAll('[data-notego]')], k = all.find(vis); if (!k) return null;
  const u = all.find(e => e.classList.contains('hot')), pg = all.find(e => e.classList.contains('obpg')), m = /(\d+)\/(\d+)/.exec(T(pg || k));
  const late = !!u || !!(pg && pg.classList.contains('late'));
  return { t: [u, pg].filter(Boolean).map(T).join(' | '), late, role: late ? 'alert' : 'status', btn: T(k), btnH: Math.round(k.getBoundingClientRect().height), n: u ? +(T(u.querySelector('b')) || 0) : m ? +m[2] - +m[1] : 0 }; });
const noteGo = p => p.evaluate(() => { const e = [...document.querySelectorAll('#openbar [data-notego]')].find(x => x.getClientRects().length && getComputedStyle(x).display !== 'none'); if (e) e.click(); return !!e; });
const dlg = page => page.evaluate(() => { const d = document.getElementById('dlg'), T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; if (!d.open) return null; return { h3: T(d.querySelector('h3')), left: [...d.querySelectorAll('.hvul li')].map(T), text: T(d) }; });
const toastT = async p => T(await p.locator('#opsToast.on').textContent().catch(() => ''));
const errs = p => p.__log.filter(x => !/^dialog/.test(x));
const hmAdd = (hm, min) => { const [h, m] = hm.split(':').map(Number), t = h * 60 + m + min; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
// 그 시각의 새 탭: 이름(me) · 일반 직원 흉내(staff) · 근무 시작 창을 띄움(ask)
async function tab(ctx, { time, me, staff = true, ask = true, role = 'fo' }) {
  const p = await ctx.newPage(); await p.clock.install({ time: new Date(`${D}T${time}:00+09:00`) });
  await p.addInitScript(([me, staff, ask, R0]) => { ask ? localStorage.setItem('opsFrameUi:dutyAskTest', '1') : localStorage.removeItem('opsFrameUi:dutyAskTest'); localStorage.setItem('opsFrameUi:dutyMe:' + R0, me);
    staff ? localStorage.setItem('opsFrameUi:staffTest', '1') : localStorage.removeItem('opsFrameUi:staffTest'); }, [me, staff, ask, role.toUpperCase()]);
  const log = []; p.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200))); p.on('console', m => { if (m.type() === 'error') log.push('error: ' + m.text().slice(0, 200)); }); p.on('dialog', d => { log.push('dialog: ' + d.message().slice(0, 80)); d.accept(); });
  await p.goto(URL + '#' + role); await p.waitForTimeout(800);
  const k = p.locator('#lock button:visible', { hasText: { fo: '프론트', hk: '키핑', fm: '시설' }[role] }).first(); if (await k.count()) { await k.click(); await p.waitForTimeout(700); }
  p.__log = log; return p;
}
const start = async p => { const x = p.locator('#dlg [data-duty="start"]').first(); if (await x.count()) { await x.click(); await p.waitForTimeout(800); return true; } return false; };
const menuEnd = async p => { if (!(await p.locator('#sideDuty [data-duty="end"]').isVisible().catch(() => false))) { await p.click('#menuBtn:visible, #rail .rmenu:visible'); await p.waitForTimeout(450); } await p.locator('#sideDuty [data-duty="end"]').click(); await p.waitForTimeout(500); };
const closeDlg = p => p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const seedCtx = async (b, mobile) => { const r = await open(b, { role: 'fo', time: `${D}T03:00:00+09:00`, mobile }); await r.page.waitForTimeout(300); await r.page.close(); return r.ctx; };
// 카드에 보이는 방을 모두 누른다(다른 동 줄이 있으면 그 동으로 가서 이어서). 누른 횟수를 돌려준다
async function sendAll(p) {
  let n = 0;
  for (let g = 0; g < 4; g++) {
    while (await clickV(p, '#ctCard .noteb1')) { await p.waitForTimeout(350); n++; if (n > 200) return n; }
    const o = p.locator('#sv-note [data-svcb]').first(); if (!(await o.count())) break;
    await o.click(); await p.waitForTimeout(400);
  }
  return n;
}

(async () => {
  const b = await chromium.launch();
  let DS = '08:00', NS = '22:00';
  { // ===== ① 야간(마감 전) → ② 근무 끝 인수인계 → ③ 주간이 받고, 경고 줄, 모두 보냄
    const ctx = await seedCtx(b);
    const p = await tab(ctx, { time: '03:00', me: '김야간' });
    const cx = await p.evaluate(() => ({ ds: window.OPS.CTX.dayStart, ns: window.OPS.CTX.nightStart })); DS = cx.ds; NS = cx.ns;
    rec('0 시험 전제: 주간 근무 시작(마감) 시각이 03:00보다 늦고 야간 근무 시작이 그보다 늦음', DS > '03:30' && NS > DS, `마감 ${DS} · 야간 시작 ${NS}`);
    await start(p); await closeDlg(p); await go(p, 'work'); await p.waitForTimeout(400);
    const b0 = await bar(p);
    rec('①-1 첫 화면 맨 위 띠: 진행 막대 "재실 안내 보낸/전체 · (마감)까지" · 긴급(빨강) 아님(마감 전)', b0 && b0.n > 0 && /재실 안내/.test(b0.btn) && !b0.late && b0.role === 'status' && b0.t.includes(`${DS}까지`), b0 ? b0.t : '줄 없음');
    await noteGo(p); await p.waitForTimeout(500);
    const c0 = await card(p), tabNow = await p.evaluate(() => (document.querySelector('#tabs [aria-selected=true]') || {}).dataset.tab);
    const othersN = c0 ? c0.others.reduce((a, t) => a + (+(/(\d+)실/.exec(t) || [0, 0])[1]), 0) : 0;
    rec('①-2 [보내기] → 청소·재실 표(안 보낸 방만 걸러 보임) · 화면 안에 보임 · 줄의 숫자 = 표 + 다른 동', c0 && tabNow === 'svc' && c0.top >= -5 && c0.top < 700 && c0.n === c0.need.length && c0.n + othersN === b0.n, c0 ? `카드 ${c0.n} + 다른 동 ${othersN} = 줄 ${b0.n} · 위치 ${c0.top}px` : '카드 없음');
    rec('①-3 표 위 줄: 수단 5개(문자가 기본) · 줄마다 [보냄](읽어 주기 "○○호 안내 보냄") · "번호는 청소표에서" 안내 · 옛 이름(발송) 없음', c0 && c0.via.join(',') === '문자*,왓츠앱,라인,위챗,전화' && /안내 보냄$/.test(c0.btn) && c0.btnT === '보냄' && /번호는 청소표에서/.test(c0.sub) && !/발송/.test(c0.text), c0 ? `${c0.via.join(' ')} · 단추 "${c0.btnT}" (${c0.btn})` : '');
    rec('①-4 청소·재실 화면에서는 위 줄을 겹쳐 띄우지 않음(표에 있음)', !(await bar(p)), '');
    const [A, B2, C3] = c0.need, d0 = p.__log.filter(x => /^dialog/.test(x)).length;
    await clickV(p, `#ctCard .noteb1[data-id="${A}"]`); await p.waitForTimeout(600);
    const dA = await doc(p, A), t1 = await toastT(p), c1 = await card(p);
    rec('①-5 방을 1번 누름 → 누가 · 언제 · 수단(문자)이 남음 · 묻는 창 없음 · 이력 글 "안내 보냄(문자)"', dA && dA.sent && dA.sent.via === '문자' && !!dA.sent.at && 'by' in dA.sent && dA.sent.role === 'FO' && (dA.log[0] || {}).act === '안내 보냄(문자)' && p.__log.filter(x => /^dialog/.test(x)).length === d0, dA && dA.sent ? `${dA.sent.via} · ${dA.sent.by || '(이름)'} · 이력 "${(dA.log[0] || {}).act}"` : '기록 없음');
    rec('①-6 누른 뒤 한 줄: 무엇이 됐고 몇 실 남았는지 · 표 위 숫자 −1 · "보낸 방 1실"', new RegExp(`안내 보냄\\(문자\\).*안 보낸 방 ${b0.n - 1}실 남음`).test(t1) && c1.n === c0.n - 1 && c1.sentN === 1, `"${t1}" · 표 ${c1.n} · 보낸 방 ${c1.sentN}`);
    await p.locator('#sv-note [data-notevia="왓츠앱"]').click(); await p.waitForTimeout(300);
    await clickV(p, `#ctCard .noteb1[data-id="${B2}"]`); await p.waitForTimeout(600);
    const dB = await doc(p, B2), viaMem = await p.evaluate(() => localStorage.getItem('opsFrameUi:noteVia'));
    rec('①-7 수단을 바꾸면(왓츠앱) 그 수단으로 남고, 다음에도 그것이 기본(이 기기에 기억)', dB && dB.sent && dB.sent.via === '왓츠앱' && viaMem === '왓츠앱' && (await card(p)).via.includes('왓츠앱*'), `${dB && dB.sent && dB.sent.via} · 기억 ${viaMem}`);
    // 2026-12-09 「재실 청소 요청」 목록을 없앰 → 그 방 창(청소표 호수)에 표시
    await p.evaluate(() => { const g = document.querySelector('[data-svgo="stay"]'); if (g) g.click(); }); await p.waitForTimeout(400);
    await p.evaluate(id => document.querySelector(`#ctCard tr[data-ctrow="${id}"] .ctroom`).click(), A); await p.waitForTimeout(400);
    const chipT = T(await p.locator('#dlg .racts .notechip').first().textContent().catch(() => ''));
    await p.evaluate(() => { document.getElementById('dlg').close(); const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await p.waitForTimeout(300);
    rec('①-8 그 방 창(청소표 호수)에도 "안내 보냄 03:00 · 문자" 표시', /^안내 보냄 03:0\d · 문자$/.test(chipT), chipT || '표시 없음');
    const sA = await card(p);
    rec('①-8b 걸러 보기를 풀면 보낸 방 줄의 「안내」 칸에 "✓ 수단 시각" + [취소]', sA.sent.some(t => t.startsWith(A.split('-').pop() + ' ') && /✓ 문자 03:0\d ?취소$/.test(t)), sA.sent.join(' | '));
    await clickV(p, `#ctCard [data-svc="unsend"][data-id="${A}"]`); await p.waitForTimeout(600);
    const dA2 = await doc(p, A), c2 = await card(p);
    rec('①-9 잘못 눌렀으면 [취소] 1번 → 다시 안 보낸 방으로 · 취소도 이력에 남음(앞 기록은 그대로)', dA2 && !dA2.sent && dA2.log[0].act === '안내 보냄 취소' && dA2.log.some(l => l.act === '안내 보냄(문자)') && c2.need.includes(A) && c2.n === c0.n - 1, dA2 ? dA2.log.slice(0, 2).map(l => l.act).join(' ← ') : '');
    // 손님 요청을 사람이 이미 적은 방은 세지 않는다
    await openStayReq(p, C3);
    await setTime(p, 'rf-' + C3, '11:00'); await setTime(p, 'rt-' + C3, '14:00'); await p.locator(`.sedit [data-svc="req"][data-id="${C3}"]`).click(); await p.waitForTimeout(600);
    await p.evaluate(() => { document.getElementById('dlg').close(); const c = document.querySelector('#ctCard [data-ctf][aria-pressed="true"]'); if (c) c.click(); }); await p.waitForTimeout(300);
    const c3 = await card(p);
    rec('①-10 손님 요청을 이미 적은 방은 숫자에서 빠지고 "보내지 않아도 되는 방"에(이유: 요청 받음 · 눌러서 남길 수는 있음)', c3.n === c2.n - 1 && !c3.need.includes(C3) && c3.off.some(t => /요청 받음/.test(t) && /보냄$/.test(t)), `카드 ${c2.n} → ${c3.n} · ${c3.off.slice(0, 2).join(' | ')}`);
    const viol1 = await p.evaluate(() => (window.__guardViol || []).length);
    rec('①-11 서버 규칙 흉내(0018 · 0020 · 0021)에 걸린 저장 0 · 콘솔 오류 없음', viol1 === 0 && !errs(p).length, `걸림 ${viol1} · ${errs(p).slice(0, 2).join(' | ') || '오류 없음'}`);
    await go(p, 'work'); await p.waitForTimeout(300);
    const b1 = await bar(p), leftN = b1 ? b1.n : 0;
    rec('①-12 첫 화면 줄의 숫자가 따라 줄어듦', b1 && b1.n === b0.n - 2, b1 ? b1.t : '줄 없음');
    await p.close();

    // ② 야간 근무 끝(마감 10분 전)
    const q = await tab(ctx, { time: hmAdd(DS, -10), me: '김야간', ask: false });
    await menuEnd(q); const d1 = await dlg(q), li = d1 ? d1.left.find(t => /재실 안내 안 보낸 방/.test(t)) || '' : '';
    rec('②-1 [근무 끝] → 인수인계 창 "남은 내 일"에 "재실 안내 안 보낸 방 n (호수)"이 자동으로', d1 && d1.h3 === '인수인계' && new RegExp(`^재실 안내 안 보낸 방 ${leftN}실.*\\d{3,4}`).test(li), li || (d1 ? d1.left.join(' | ') : '창 없음'));
    await q.locator('[data-hvwhy]').first().click(); await q.click('#hvForm button[type=submit]'); await q.waitForTimeout(700);
    const hv = (await col(q, 'handovers')).pop() || {}, it = (hv.left || []).find(x => x.label === '재실 안내 안 보낸 방') || {};
    rec('②-2 인수인계 기록에 건수와 호수가 남음(연락처 · 손님 이름은 없음)', it.n === leftN && Array.isArray(it.nos) && it.nos.length === leftN && it.nos.every(s => /^[^\d]*\d{3,4}$/.test(s)) && hv.leftTotal >= 1, `${it.n}실 · ${(it.nos || []).slice(0, 4).join(', ')}…`);
    rec('②-3 콘솔 오류 없음', !errs(q).length, errs(q).slice(0, 2).join(' | ') || '없음');
    await q.close();

    // ③ 주간(마감 10분 뒤)
    const m = await tab(ctx, { time: hmAdd(DS, 10), me: '박주간' });
    await start(m); const d2 = await dlg(m);
    rec('③-1 주간 [근무 시작] → "인수인계 받기" 창에 그 항목과 호수', d2 && d2.h3 === '인수인계 받기' && new RegExp(`재실 안내 안 보낸 방 ${leftN} \\(`).test(d2.text) && d2.text.includes(it.nos[0]), d2 ? d2.text.slice(0, 160) : '창 없음');
    await m.locator('#dlg [data-handoff]').click(); await m.waitForTimeout(800);
    const ho = (await col(m, 'handoffs')).pop() || {};
    rec('③-2 [확인했습니다] 1번 → 받은 사람 · 시각이 기록됨(그 인수인계 id 포함)', Array.isArray(ho.hv) && ho.hv.includes(hv.id) && !!ho.at, `받은 기록 hv ${JSON.stringify(ho.hv || [])}`);
    await go(m, 'work'); await m.waitForTimeout(400);
    const b2 = await bar(m);
    rec('③-3 마감이 지나면 띠에 긴급 "재실 안내 안 보냄 n" + 막대 "마감 (시각) 지남"', b2 && b2.late && b2.role === 'alert' && b2.n === leftN && b2.t.includes(`마감 ${DS} 지남`) && (/재실 안내 안 보냄/.test(b2.t) || /마감 .* 지남/.test(b2.t)), b2 ? b2.t : '줄 없음');
    await noteGo(m); await m.waitForTimeout(500);
    const c4 = await card(m);
    rec('③-4 카드도 마감 지남 표시 · 수단 기본값은 앞사람이 마지막에 고른 것(같은 기기)', c4 && c4.late && /마감 .* 지남/.test(c4.sub) && c4.via.includes('왓츠앱*'), c4 ? c4.sub.slice(0, 60) : '');
    const pressed = await sendAll(m), t9 = await toastT(m), c5 = await card(m);
    rec('③-5 남은 방을 방마다 1번씩 누르면 끝(누른 횟수 = 남은 방 수) · 마지막 한 줄 "모두 보냈습니다"', pressed === leftN && /모두 보냈습니다/.test(t9), `누름 ${pressed} / 남은 방 ${leftN} · "${t9}"`);
    rec('③-6 카드에 "✓ 모두 보냈습니다." · 숫자 0', c5 && c5.n === 0 && c5.ok === '✓ 모두 보냈습니다.' && !c5.late, c5 ? `${c5.ok} · 보낸 방 ${c5.sentN}` : '');
    await go(m, 'work'); await m.waitForTimeout(300);
    { const bz = await bar(m); rec('③-7 다 보내면 첫 화면 띠의 재실 안내가 다 찬 막대(남은 0 · 긴급 아님)', !bz || (bz.n === 0 && !bz.late), bz ? bz.t : '없음'); }
    const viol3 = await m.evaluate(() => (window.__guardViol || []).length);
    rec('③-8 서버 규칙 흉내에 걸린 저장 0 · 콘솔 오류 없음', viol3 === 0 && !errs(m).length, `걸림 ${viol3} · ${errs(m).slice(0, 2).join(' | ') || '오류 없음'}`);
    await m.close(); await ctx.close();
  }
  { // ===== ④ 야간 근무 시작 뒤 · ⑤ 다른 날 화면 · 키핑
    const ctx = await seedCtx(b);
    const n = await tab(ctx, { time: hmAdd(NS, 10), me: '김야간' });
    await start(n); await closeDlg(n); await go(n, 'work'); await n.waitForTimeout(400);
    const bN = await bar(n); await menuEnd(n); const dN = await dlg(n);
    rec('④ 야간 근무 시작 뒤에는 그날 안내를 더 세지 않음(첫 화면 줄 없음 · 인수인계 항목 없음)', !bN && dN && !dN.left.some(t => /재실 안내/.test(t)), bN ? bN.t : (dN ? dN.left.join(' | ') || '남은 일 없음' : '창 없음'));
    await n.close();
    const p = await tab(ctx, { time: '10:00', me: '박주간', ask: false });
    await go(p, 'svc'); await p.waitForTimeout(400);
    const cT = await card(p);
    const nx = p.locator('[data-rdate]:not([aria-pressed="true"])').last(); await nx.click(); await p.waitForTimeout(500);
    const cO = await card(p); await go(p, 'work'); await p.waitForTimeout(300); const bO = await bar(p);
    rec('⑤-1 다른 날 화면에는 카드도 줄도 없음(오늘 것만 다룸 · 숫자를 지어내지 않음)', cT && cT.n > 0 && !cO && !bO, `오늘 카드 ${cT ? cT.n : '없음'} · 다른 날 카드 ${cO ? '있음' : '없음'} · 줄 ${bO ? '있음' : '없음'}`);
    await p.close();
    const h = await tab(ctx, { time: '10:00', me: '키핑A', role: 'hk', ask: false });
    await go(h, 'svc'); await h.waitForTimeout(400); const cH = await card(h); await go(h, 'work'); await h.waitForTimeout(300); const bH = await bar(h);
    rec('⑤-2 키핑 화면에는 카드도 줄도 없음(프론트 · 관리만)', !cH && !bH, '');
    rec('⑤-3 콘솔 오류 없음', !errs(h).length, errs(h).slice(0, 2).join(' | ') || '없음');
    await h.close(); await ctx.close();
  }
  { // ===== ⑥ 휴대폰(iPhone 13)
    const ctx = await seedCtx(b, true);
    const p = await tab(ctx, { time: '03:00', me: '김야간' });
    await start(p); await closeDlg(p); await go(p, 'work'); await p.waitForTimeout(400);
    const b0 = await bar(p);
    await noteGo(p); await p.waitForTimeout(500);
    const c0 = await card(p), pageOver = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    rec('⑥-1 휴대폰: 띠의 재실 안내(1번 누름) 44px 이상 · 카드 가로 넘침 0 · 방 단추 · 수단 단추 44px 이상', b0 && b0.btnH >= 44 && c0 && c0.over <= 0 && pageOver <= 0 && c0.minH >= 44, b0 && c0 ? `보내기 ${b0.btnH}px · 넘침 ${c0.over}/${pageOver} · 가장 작은 단추 ${c0.minH}px` : '없음');
    await clickV(p, '#ctCard .noteb1'); await p.waitForTimeout(600);
    const c1 = await card(p);
    rec('⑥-2 휴대폰: [보내기] → 방 1번 = 누름 2번으로 첫 방 기록', c1 && c1.n === c0.n - 1 && c1.sentN === 1, c1 ? `표 ${c0.n} → ${c1.n}` : '');
    rec('⑥-3 콘솔 오류 없음', !errs(p).length, errs(p).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n재실 안내 발송: ${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})().catch(e => { console.error('ERROR', e && e.stack || e); process.exit(2); });
