// 2026-12-07 인수인계 정리(대표 결정): 이름은 근무 시작 · 근무 끝 · 인수인계 셋만
//   보냄: [근무 끝] → 인수인계 창(받는 사람 글 · 남은 내 일 자동 · 이유 · 메모) → [인수인계하고 근무 끝]
//   받음: [근무 시작] → 받을 것이 있으면 "인수인계 받기" 창 → [확인했습니다] 1번 = 메모 읽음(handoffs.hv) + 넘겨받은 일
//   보낸 쪽에서 "받음: 이름 · 시각" / "아직 아무도 받지 않음" · 다음 근무 시작 1시간 뒤에도 안 받으면 부서장 미마감 줄
//   시험 자료는 지어낸 값(seed). 로그인 없는 시험판은 부서장처럼 보이므로 staffTest=1 로 일반 직원을 흉내 낸다
const { open, go, chromium, S } = require('./ui-common.js');
const { devices } = require('playwright');
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = s => String(s || '').replace(/\s+/g, ' ').trim();
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => (a.at || 0) - (b.at || 0)), c);
const dlg = page => page.evaluate(() => { const d = document.getElementById('dlg'), T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; if (!d.open) return null;
  const sub = d.querySelector('#hvForm button[type=submit]'), ok = d.querySelector('[data-handoff]'), main = sub || ok;
  return { h3: T(d.querySelector('h3')), to: T(d.querySelector('.hvto')), left: [...d.querySelectorAll('.hvul li')].map(T), why: !!d.querySelector('#hvWhy'), req: !!(d.querySelector('#hvWhy') || {}).required, chips: [...d.querySelectorAll('[data-hvwhy]')].map(T),
    btn: T(main), btnH: main ? Math.round(main.getBoundingClientRect().height) : 0, text: T(d), over: d.scrollWidth - d.clientWidth, chipH: Math.round(Math.min(...[...d.querySelectorAll('[data-hvwhy]')].map(e => e.getBoundingClientRect().height), 999)) }; });
// 주간(10:00)에 프론트로 업무 2건(본관 객실 · 위치 없음) — 저녁에는 "남은 내 일", 밤에는 "넘겨받은 일"
async function setup(b, mobile) {
  const r = await open(b, { role: 'fo', time: `${D}T10:00:00+09:00`, mobile }); await r.page.waitForTimeout(300);
  await r.page.evaluate(async () => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))['2026-12-02'], m = Object.keys(d.rooms).find(i => i.startsWith('main-'));
    window.__guardRole = 'HK'; try { const u = { name: '키핑A', uid: '', role: 'HK' };
      await OPS.Core.createTask({ kind: 'issue', title: '본관 소음 문의', room: m.split('-')[1], building: 'main', roomId: m, toDept: 'FO', priority: '일반' }, u);
      await OPS.Core.createTask({ kind: 'request', title: '공통 비품 확인', room: '', building: '', toDept: 'FO', priority: '일반' }, u);
    } finally { window.__guardRole = ''; } });
  await r.page.close(); return r.ctx;
}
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
const OLD = /교대 전달|넘어온 것|인수 확인|근무 마감|교대·인수인계|마감하기/;
(async () => {
  const b = await chromium.launch();
  { // ===== ① 보냄(프론트 주간 17:50) → ② 받음(프론트 야간 22:10) → ③ 보낸 쪽 표시
    const ctx = await setup(b);
    const p = await tab(ctx, { time: '17:50', me: '박주간' });
    const asked = await start(p), d0 = await dlg(p);
    rec('근무 시작 1번 · 받을 것이 없으면 "인수인계 받기" 창이 뜨지 않음', asked && !d0, d0 ? d0.h3 : '창 없음');
    const sd = T(await p.locator('#sideDuty').textContent().catch(() => ''));
    rec('근무 중이면 메뉴 맨 위에 [근무 끝](이름 · 시작 시각)', /근무 끝/.test(sd) && /박주간/.test(sd) && /17:50부터/.test(sd), sd);
    await menuEnd(p); const d1 = await dlg(p), nxt = await p.evaluate(() => window.OPS.CTX.nightStart);
    rec('[근무 끝] → 화면 이동 없이 "인수인계" 창 · 받는 사람 = 부서 · 동 · 다음 근무 시각(글)', d1 && d1.h3 === '인수인계' && d1.to === `받는 사람 프론트 · 본관·신관 전체 · 다음 근무(${nxt}부터)`, d1 ? d1.to : '창 없음');
    rec('남은 내 일은 자동(우리 부서로 온 열린 업무 2) · 이유 필수 칸 · 자주 쓰는 이유 4개 · 단추 "인수인계하고 근무 끝"(56px 이상)', d1 && d1.left.some(t => /우리 부서로 온 열린 업무 2/.test(t)) && d1.req && d1.chips.length === 4 && d1.btn === '인수인계하고 근무 끝' && d1.btnH >= 56, d1 ? `${d1.left.join(' | ')} · 단추 "${d1.btn}" ${d1.btnH}px · 이유 ${d1.chips.length}개` : '');
    rec('받는 사람 이름을 미리 모른다는 한계를 창에 밝힘', d1 && /누가 받는지는 미리 정해지지 않습니다/.test(d1.text), '');
    await p.evaluate(() => document.getElementById('hvWhy').removeAttribute('required')); await p.click('#hvForm button[type=submit]'); await p.waitForTimeout(400);
    const hv0 = await col(p, 'handovers'), duty0 = (await col(p, 'duty')).filter(e => e.name === '박주간').map(e => e.type).join(',');
    rec('남은 일이 있는데 이유가 없으면 저장하지 않음(창 그대로 · 아직 근무 중)', hv0.length === 0 && !!(await dlg(p)) && duty0 === 'start', `기록 ${hv0.length} · 근무 ${duty0}`);
    await p.locator('[data-hvwhy]').first().click(); const whyV = await p.inputValue('#hvWhy');
    await p.fill('#hvMemo', '1207호 23시 도착 예정. 카드번호 1234-5678-9012-3456');
    await p.click('#hvForm button[type=submit]'); await p.waitForTimeout(700);
    const hv1 = await col(p, 'handovers'), h = hv1[0] || {}, duty1 = (await col(p, 'duty')).filter(e => e.name === '박주간').map(e => e.type).join(','), fl = T(await p.locator('#opsToast.on').textContent().catch(() => ''));
    const kstH = ms => new Date((ms || 0) + 9 * 3600000).getUTCHours(), toOk = kstH(h.toAt) === +nxt.split(':')[0] && h.toAt > h.at, lt = h.leftTotal;   // 남긴 일 수 = 열린 업무 2 + (시험 자료의) 퇴실 처리 안 된 객실
    rec('이유는 눌러서 채움(입력 0) → [인수인계하고 근무 끝] 1번: 기록 1건(rule 3 · 남긴 일 = 창에 보인 수 · 받는 시각 toAt) + 근무 끝 기록 · 창 닫힘', whyV === '다음 근무에서 이어서' && hv1.length === 1 && h.rule === 3 && lt >= 2 && (h.left || []).some(x => /우리 부서로 온 열린 업무/.test(x.label) && x.n === 2) && +(d1.text.match(/남은 내 일 (\d+)/) || [])[1] === lt && h.why === whyV && toOk && duty1 === 'start,end' && !(await dlg(p)), JSON.stringify({ rule: h.rule, leftTotal: h.leftTotal, why: h.why, toAt: kstH(h.toAt) + '시', duty: duty1 }));
    rec('메모의 카드번호는 가려서 저장 · 프론트는 동을 나누지 않아 동 칸(b) 없음', /1207호/.test(h.memo || '') && !/9012/.test(h.memo || '') && !h.b, T(h.memo).slice(0, 60));
    rec('누른 뒤 한 줄 안내: 무엇이 됐고(인수인계 · 근무 끝) 누가 받는지', /인수인계를 남겼습니다/.test(fl) && /근무 끝/.test(fl) && /받는 사람: 프론트/.test(fl), fl.slice(0, 140));
    await go(p, 'shift'); const row0 = T(await p.locator('.hvr').first().innerText());
    rec('보낸 사람: 인수인계 기록에 "받는 사람 …" + "아직 아무도 받지 않음"', /받는 사람: 프론트 · 본관·신관 전체 · 다음 근무/.test(row0) && /아직 아무도 받지 않음/.test(row0) && new RegExp('남긴 일 ' + lt + '건').test(row0), row0.slice(0, 80) + ' … ' + row0.slice(-40));
    // ---- ② 야간 22:10
    await p.close();   // 시각이 다른 탭 둘이 한 브라우저 저장소를 같이 쓰면 "이 근무에 이미 물었음" 표시가 서로 덮인다(실제로는 없는 상황) → 앞 탭을 닫고 연다
    const q = await tab(ctx, { time: '22:10', me: '김야간' });
    const asked2 = await start(q), d2 = await dlg(q);
    rec('다음 근무자: [근무 시작] 1번 → "인수인계 받기" 창이 바로 뜸(앞 근무자 이름 · 시각 · 메모 · 이유)', asked2 && d2 && d2.h3 === '인수인계 받기' && d2.text.includes(h.by) && /17:50/.test(d2.text) && /1207호 23시 도착 예정/.test(d2.text) && /이유: 다음 근무에서 이어서/.test(d2.text), d2 ? d2.text.slice(0, 150) : '창 없음');
    rec('받기 창: 넘겨받은 일 2건(본관 소음 문의 · 공통 비품 확인) · 단추 [확인했습니다](56px 이상) 하나', d2 && /넘겨받은 일 2/.test(d2.text) && /본관 소음 문의/.test(d2.text) && /공통 비품 확인/.test(d2.text) && d2.btn === '확인했습니다' && d2.btnH >= 56 && (await q.locator('#dlg [data-handoff]').count()) === 1, d2 ? `단추 "${d2.btn}" ${d2.btnH}px` : '');
    await q.locator('#dlg [data-handoff]').click(); await q.waitForTimeout(800);
    const fl2 = T(await q.locator('#opsToast.on').textContent().catch(() => '')), ho = await col(q, 'handoffs'), items = ho.reduce((n, x) => n + (x.items || []).length, 0), hvIds = ho.flatMap(x => x.hv || []);
    rec('[확인했습니다] 1번 = 메모 읽음(받은 기록에 인수인계 id) + 넘겨받은 일 2건이 함께 기록 · 창 닫힘', hvIds.length === 1 && hvIds[0] === h.id && items === 2 && ho.every(x => !!x.by) && !(await dlg(q)), `받은 기록 ${ho.length}건 · 넘겨받은 일 ${items} · 인수인계 id ${hvIds.length}`);
    rec('누른 뒤 한 줄 안내: 받았고(메모 1건) 넘겨받은 일은 할 일 목록에 있음', /인수인계를 받았습니다/.test(fl2) && /메모 1건/.test(fl2) && /넘겨받은 일 2건 → 할 일 목록/.test(fl2), fl2.slice(0, 120));
    await go(q, 'work'); const cardQ = await q.evaluate(() => { const c = document.querySelector('#hvIn'); return c ? { t: c.textContent.replace(/\s+/g, ' ').trim(), btn: !!c.querySelector('[data-handoff]') } : null; });
    rec('받은 뒤 처리 대기: 받기 단추 없음 · 받은 메모가 "받음: 이름 · 시각"과 함께 남아 있음', cardQ && !cardQ.btn && /1207호/.test(cardQ.t) && cardQ.t.includes(`받음: ${ho[0].by} · 12/2 22:10`), cardQ ? cardQ.t.slice(0, 60) + ' … ' + cardQ.t.slice(-90) : '카드 없음');
    const body = T(await q.evaluate(() => document.body.innerText));
    rec('화면(처리 대기 + 메뉴)에 예전 이름이 없음: 교대 전달 · 넘어온 것 · 인수 확인 · 근무 마감 · 교대·인수인계', !OLD.test(body) && /인수인계 기록/.test(body), (body.match(OLD) || ['없음'])[0]);
    // ---- ③ 보낸 쪽(같은 기록을 보는 다른 탭)
    await go(q, 'shift'); const row1 = T(await q.locator('.hvr').first().innerText()), body2 = T(await q.evaluate(() => document.querySelector('main').innerText));
    rec('인수인계 기록: "받음: 이름 · 12/2 22:10"(보낸 사람이 받았는지 확인 가능)', row1.includes(`받음: ${ho[0].by} · 12/2 22:10`) && !/아직 아무도 받지 않음/.test(row1), row1.slice(-60));
    rec('인수인계 기록 화면: [근무 끝] 단추(근무 끝도 여기서 가능) · 예전 이름 없음 · 근무 마감 폼 없음', (await q.locator('#hvEnd [data-hvsend]').count()) === 1 && !OLD.test(body2) && !(await q.locator('main #hvForm').count()), (body2.match(OLD) || ['없음'])[0]);
    await q.close(); const again = await tab(ctx, { time: '22:30', me: '김야간' }); const d3 = await dlg(again);
    rec('이미 받은 뒤 다시 들어와도 받기 창이 다시 뜨지 않음', !d3 || d3.h3 !== '인수인계 받기', d3 ? d3.h3 : '창 없음');
    rec('콘솔 오류 없음(①②③)', ![...p.__log, ...q.__log, ...again.__log].filter(x => !/^dialog/.test(x)).length, [...p.__log, ...q.__log].slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ===== ④ 아무도 받지 않으면: 다음 근무 시작 1시간 뒤 부서장 미마감 줄
    const ctx = await setup(b);
    const p = await tab(ctx, { time: '17:50', me: '박주간', ask: false });
    await go(p, 'shift'); await p.locator('#hvEnd [data-hvsend]').click(); await p.waitForTimeout(400);
    const d = await dlg(p);
    rec('근무 시작을 누르지 않은 사람: 인수인계 기록 화면 [근무 끝] → 같은 창 · 단추 "인수인계 남기기"', d && d.h3 === '인수인계' && d.btn === '인수인계 남기기', d ? d.btn : '창 없음');
    await p.fill('#hvWhy', '부품 대기'); await p.click('#hvForm button[type=submit]'); await p.waitForTimeout(600); await p.close();
    const bar = async (time, staff) => { const x = await tab(ctx, { time, me: staff ? '김야간' : '이부장', staff, ask: false }); await x.waitForTimeout(400); const t = T(await x.locator('#openbar').innerText().catch(() => '')); return { x, t }; };
    const a = await bar('22:40', false), late1 = /받지 않은 인수인계/.test(a.t); await a.x.close();
    const c = await bar('23:10', false);
    rec('다음 근무 시작 40분 뒤: 부서장 미마감 줄에 없음 → 1시간 10분 뒤: "받지 않은 인수인계 1"', !late1 && /받지 않은 인수인계\s*1/.test(c.t), `22:40 ${late1} · 23:10 "${c.t.slice(0, 80)}"`);
    const s = await bar('23:10', true);
    rec('일반 직원에게는 그 줄이 보이지 않음(부서장 · 관리만)', !/받지 않은 인수인계/.test(s.t), s.t.slice(0, 60) || '줄 없음'); await s.x.close();
    await c.x.locator('#openbar button', { hasText: '받지 않은 인수인계' }).click(); await c.x.waitForTimeout(500);
    const onShift = await c.x.evaluate(() => ({ tab: (document.querySelector('#tabs [aria-selected=true]') || {}).dataset.tab, row: ((document.querySelector('.hvr') || {}).textContent || '').replace(/\s+/g, ' '), bar: ((document.querySelector('.dutybar.hvb') || {}).textContent || '').replace(/\s+/g, ' ') }));
    rec('줄을 누르면 인수인계 기록 화면 · 그 기록에 "아직 아무도 받지 않음" · 위에 [인수인계 받기] 줄', onShift.tab === 'shift' && /아직 아무도 받지 않음/.test(onShift.row) && /인수인계 받기/.test(onShift.bar), JSON.stringify(onShift).slice(0, 200));
    await c.x.locator('.dutybar.hvb [data-hvrecv]').click(); await c.x.waitForTimeout(400); await c.x.locator('#dlg [data-handoff]').click(); await c.x.waitForTimeout(800);
    const t2 = T(await c.x.locator('#openbar').innerText().catch(() => '')), row2 = T(await c.x.locator('.hvr').first().innerText());
    rec('부서장이 받으면 줄에서 사라지고 기록에 "받음: 이름 · 시각"', !/받지 않은 인수인계/.test(t2) && /받음: .+ · 12\/2 23:10/.test(row2), row2.slice(-60));
    rec('콘솔 오류 없음(④)', !c.x.__log.filter(x => !/^dialog/.test(x)).length, c.x.__log.slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ===== ⑤ 휴대폰(iPhone 13): 창이 화면을 넘지 않고 단추가 충분히 큼
    const ctx = await setup(b, true);
    const p = await tab(ctx, { time: '17:50', me: '박주간' }); await start(p); await menuEnd(p);
    const d = await dlg(p);
    rec('휴대폰: 메뉴 → [근무 끝] → 인수인계 창(가로 넘침 0 · 이유 단추 44px 이상 · 큰 단추 56px 이상)', d && d.h3 === '인수인계' && d.over <= 0 && d.chipH >= 44 && d.btnH >= 56, d ? `넘침 ${d.over} · 이유 ${d.chipH}px · 단추 ${d.btnH}px` : '창 없음');
    rec('휴대폰: 메뉴가 닫히고 창만 보임', !(await p.evaluate(() => document.body.classList.contains('drawer'))), '');
    rec('콘솔 오류 없음(⑤)', !p.__log.filter(x => !/^dialog/.test(x)).length, p.__log.slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n인수인계 정리: ${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
