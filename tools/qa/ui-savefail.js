// 2026-12-07 ERR-050 저장 실패 때 한국어 안내 + 다시 보내기(3단계 안전 P1) — 화면 시험
//   ① 룸메이드 단순 화면(휴대폰): 연결이 끊긴 채 큰 단추를 누르면 한국어 안내가 사라지지 않고 뜨고, 영어 원문이 화면에 없다. 저장은 안 됨
//   ② [다시 보내기] = 그 단추를 한 번 더 누른 것 — 1번만 저장된다. 연결이 돌아오면 문구가 바뀐다
//   ③ 화면이 이미 바뀌었으면(먼저 보낸 것이 들어감) 누르지 않고 알린다 — 다음 단계가 잘못 눌리지 않는다
//   ④ 권한 없음 · 로그인 끝남: 이유를 한국어로, [다시 보내기] 없이 [닫기]만
//   ⑤ 전체 화면(데스크톱 프론트): 퇴실 완료 실패 → 다시 보내기 · 근무 마감(새 기록) 실패 → 다시 보내기 1건만
//   ⑥ 실패 알림이 떠 있는 동안 사람이 누르지 않은 알림은 덮지 않는다 · 360px에서 넘치지 않고 단추 44px 이상
//   저장 실패는 저장 창구(OPS.Store.backend)에서 흉내 낸다(실제 서버 · 실제 끊김은 시험 DB + 실기기에서 따로). 이름은 지어낸 것
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const ROSTER = [['u-t1', '오본관', 'HK'], ['u-c', '박하나', 'HK'], ['u-f', '이프론', 'FO']];
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.backend.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  const roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() {} }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, ROSTER]).then(() => paint(page));
// 저장 실패 흉내: window.__fail = 'net' | 'perm' | 'login' | '' — 저장 창구의 쓰기가 서버가 주는 영어 원문 그대로 실패한다
const inject = page => page.evaluate(() => {
  const be = window.OPS.Store.backend, RAW = { net: ['TypeError: Failed to fetch', ''], perm: ['new row violates row-level security policy for table "ops_docs"', '42501'], login: ['JWT expired', 'PGRST301'] };
  window.__failN = 0;
  ['add', 'set', 'update', 'merge', 'mergeIf', 'addOnce', 'remove'].forEach(k => { const f = be[k].bind(be); be[k] = async (...a) => { const m = window.__fail; if (m && a[0] !== 'ooo') { window.__failN++; const e = new Error(RAW[m][0]); e.code = RAW[m][1]; throw e; } return f(...a); }; });
});
const fail = (page, m) => page.evaluate(m => { window.__fail = m; }, m);
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  for (const [dept, fn, id, ...a] of steps) { window.__guardRole = dept; const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, { no: id.split('-')[1], b: id.split('-')[0] }); else if (fn === 'asg') await S.setAsg(D, id, cur, w, a[0], a[1]); else await S[fn](D, id, cur, w, ...a); }
  window.__guardRole = '';
}, [D, steps]);
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || {}, [D, id]);
const col = (page, c) => page.evaluate(c => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')), c);
// 실패 알림 상태 + 화면 전체에 영어 원문이 남았는가
const tst = page => page.evaluate(() => {
  const t = document.getElementById('opsToast'), on = !!t && /\bon\b/.test(t.className), r = t ? t.getBoundingClientRect() : {};
  const B = id => { const b = document.getElementById(id); if (!b || !on) return null; const q = b.getBoundingClientRect(); return { h: Math.round(q.height), w: Math.round(q.width), lines: getComputedStyle(b).whiteSpace === 'nowrap' && b.scrollWidth <= b.clientWidth + 1 ? 1 : 2 }; };
  const body = document.body.innerText;
  return { on, stick: on && /\bstick\b/.test(t.className), text: on ? ((t.querySelector('.tt') || t).textContent || '').trim() : '', retry: B('toastRetry'), close: B('toastClose'),
    inView: on && r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, over: document.documentElement.scrollWidth - innerWidth,
    raw: (body.match(/Failed to fetch|TypeError|NetworkError|row-level security|JWT expired|violates/g) || []).join(',') };
});
const logN = (d, act) => (d.log || []).filter(x => x.act === act).length;
(async () => {
  const b = await chromium.launch();
  { // ================= ① ~ ④ 룸메이드 단순 화면 · 휴대폰 =================
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); sessionStorage.setItem('ops.workB:HK', 'main'); });   // 2026-12-07 키핑은 근무 동을 골라야 방이 보인다
    const ids = await page.evaluate(D => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms; return Object.keys(d).filter(i => i.startsWith('main-') && /퇴실/.test(d[i].stay || '')).slice(0, 5); }, D);
    const [A, B, C, E] = ids;
    await prep(page, ids.flatMap(id => [['FO', 'checkout', id], ['HK', 'asg', id, '박하나', 'u-c']]));
    await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' });
    await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200);   // 근무 시작 창은 이 시험의 대상이 아니다
    await inject(page);
    const go1 = id => page.locator(`#fsView .fsrow[data-fsrow="${id}"] .fsgo`).first();
    const lab = async id => (await go1(id).textContent()).replace(/\s+/g, ' ').trim();
    const l0 = await lab(A);

    await fail(page, 'net'); await go1(A).click(); await page.waitForTimeout(700);
    let t = await tst(page), d = await svcDoc(page, A);
    rec('① 연결 끊김: 한국어 안내 "저장하지 못했습니다 — 인터넷이 끊겼습니다 …"', t.on && /저장하지 못했습니다/.test(t.text) && /인터넷이 끊겼습니다/.test(t.text) && /다시 보내 주세요/.test(t.text), `"${t.text}"`);
    rec('① 영어 원문이 화면 어디에도 없음', t.raw === '', t.raw || '없음');
    rec('① 저장되지 않음(청소 시작 기록 없음) · 큰 단추는 그대로', !d.start && (await lab(A)) === l0, `시작 ${!!d.start} · 단추 "${await lab(A)}"`);
    rec('① 원문은 콘솔에 남음', log.some(x => /Failed to fetch/.test(x)), log.filter(x => /실패 원문/.test(x)).slice(0, 1).join('') .slice(0, 80) || '없음');
    rec('① [다시 보내기] · [닫기] 단추: 44px 이상 · 한 줄 · 화면 안 · 옆으로 넘침 없음', t.stick && t.retry && t.close && t.retry.h >= 44 && t.close.h >= 44 && t.retry.lines <= 1 && t.inView && t.over <= 0, JSON.stringify({ retry: t.retry, close: t.close, inView: t.inView, over: t.over }));
    await page.waitForTimeout(7500); t = await tst(page);
    rec('① 8초 뒤에도 사라지지 않음(전에는 6초 뒤 사라짐)', t.on && t.stick && !!t.retry, t.on ? '떠 있음' : '사라짐');
    // ⑥ 사람이 누르지 않은 알림(다른 기기의 변경 등)이 덮지 않는다 — 화면이 다시 그려져도 남는다
    await paint(page); t = await tst(page);
    rec('⑥ 화면이 다시 그려져도 실패 알림은 남음', t.on && t.stick && /인터넷이 끊겼습니다/.test(t.text), t.text.slice(0, 30));
    // 그사이 다른 부서에서 새 업무가 오면: 실패 알림을 덮지 않고 그 안에 한 줄로 같이 보인다([다시 보내기]는 그대로)
    await page.evaluate(async () => { const m = window.__fail; window.__fail = ''; window.__guardRole = 'FO'; try { await window.OPS.Core.createTask({ kind: 'request', title: '수건 추가 요청', category: '객실 비품', priority: '일반', toDept: 'HK' }, { role: 'FO', name: '이프론', uid: 'u-f' }); } finally { window.__guardRole = ''; window.__fail = m; } });   // 다른 기기에서 온 것이므로 이 기기의 끊김 흉내를 잠시 끈다
    await page.waitForTimeout(900);
    const sub = await page.evaluate(() => { const t = document.getElementById('opsToast'), n = t && t.querySelector('.tn'); return { n: n ? n.textContent : '', tt: t && t.querySelector('.tt') ? t.querySelector('.tt').textContent : '', retry: !!document.getElementById('toastRetry') }; });
    rec('⑥ 실패 알림 중 새 업무 알림: 덮지 않고 아래 한 줄로 같이 보임 · [다시 보내기] 그대로', /새 업무/.test(sub.n) && /인터넷이 끊겼습니다/.test(sub.tt) && sub.retry, `아래 줄 "${sub.n.slice(0, 40)}"`);

    await fail(page, ''); await page.evaluate(() => dispatchEvent(new Event('online'))); await page.waitForTimeout(200); t = await tst(page);
    rec('② 연결이 돌아오면 문구가 바뀜("다시 연결됐습니다 …")', /다시 연결됐습니다/.test(t.text) && /다시 보내기/.test(t.text), `"${t.text}"`);
    await page.click('#toastRetry'); await page.waitForTimeout(800); d = await svcDoc(page, A); t = await tst(page);
    rec('② [다시 보내기] 1번 → 저장됨(청소 시작 1번만 기록)', !!d.start && logN(d, '청소 시작') === 1 && d.start.by === '박하나', `시작 ${!!d.start} · 이력 "청소 시작" ${logN(d, '청소 시작')}줄`);
    rec('② 실패 알림이 내려가고 큰 단추가 다음 단계로', !t.stick && (await lab(A)) !== l0, `알림 ${t.stick ? '남음' : '내려감'} · 단추 "${await lab(A)}"`);

    // ③ 먼저 보낸 것이 사실은 들어간 경우: 화면이 다음 단계로 바뀐 뒤 [다시 보내기]를 눌러도 다음 단계가 눌리지 않는다
    await fail(page, 'net'); await go1(B).click(); await page.waitForTimeout(600);
    await fail(page, ''); await prep(page, [['HK', 'start', B]]); await paint(page);   // 다른 길로 들어옴(실시간 반영과 같은 길)
    const l1 = await lab(B); t = await tst(page);
    await page.click('#toastRetry'); await page.waitForTimeout(700); d = await svcDoc(page, B); const t3 = await tst(page);
    rec('③ 화면이 바뀐 뒤 [다시 보내기]: 누르지 않고 알림(청소 끝이 잘못 눌리지 않음)', t.stick && !d.cleaned && logN(d, '청소 시작') === 1 && /화면이 바뀌었습니다/.test(t3.text) && (await lab(B)) === l1, `청소 끝 ${!!d.cleaned} · "청소 시작" ${logN(d, '청소 시작')}줄 · "${t3.text.slice(0, 40)}"`);
    await page.waitForTimeout(6500);

    // ④ 권한 없음 · 로그인 끝남
    await fail(page, 'perm'); await go1(C).click(); await page.waitForTimeout(700); t = await tst(page);
    rec('④ 권한 없음: 이유 한국어 · [다시 보내기] 없음 · [닫기]만', t.stick && /권한이 없습니다/.test(t.text) && !t.retry && !!t.close && t.raw === '', `"${t.text}" · 다시 보내기 ${!!t.retry}`);
    await page.click('#toastClose'); await page.waitForTimeout(300); t = await tst(page);
    rec('④ [닫기] → 알림 내려감', !t.on, t.on ? '남음' : '내려감');
    await fail(page, 'login'); await go1(C).click(); await page.waitForTimeout(700); t = await tst(page); d = await svcDoc(page, C);
    rec('④ 로그인 끝남: "로그인이 끝났습니다. 다시 로그인한 뒤 …" · [다시 보내기] 없음 · 저장 안 됨', t.stick && /로그인이 끝났습니다/.test(t.text) && !t.retry && !d.start && t.raw === '', `"${t.text}"`);
    await page.click('#toastClose'); await fail(page, '');
    // 실패가 없을 때는 예전과 같다(알림이 스스로 사라지고 단추가 없다)
    await go1(E).click(); await page.waitForTimeout(700); t = await tst(page); d = await svcDoc(page, E);
    rec('정상 저장은 예전 그대로: 단추 없는 확인 알림 · 저장됨', !!d.start && !t.stick && !t.retry, `시작 ${!!d.start} · 알림 "${t.text.slice(0, 30)}"`);

    await page.setViewportSize({ width: 360, height: 740 }); await fail(page, 'net');
    const F = (await page.evaluate(() => [...document.querySelectorAll('#fsView .fsrow .fsgo')].filter(x => !x.disabled).map(x => x.closest('.fsrow').dataset.fsrow)))[0];
    await go1(F).click(); await page.waitForTimeout(700); t = await tst(page);
    rec('⑥ 360px: 알림이 화면 안 · 옆으로 넘침 없음 · 단추 한 줄 44px 이상', t.stick && t.inView && t.over <= 0 && t.retry && t.retry.h >= 44 && t.retry.lines <= 1 && t.close.lines <= 1, JSON.stringify({ retry: t.retry, close: t.close, inView: t.inView, over: t.over }));
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/savefail-360.png' });
    await fail(page, ''); await page.click('#toastClose');
    // 영문 화면(외국인 룸메이드): 알림 · 단추에 한글이 남지 않는다. [Send again]도 같은 단추를 찾아 누른다
    await page.locator('[data-fslang]').click(); await page.waitForTimeout(700);
    await fail(page, 'net'); await go1(F).click(); await page.waitForTimeout(800);
    const en = await page.evaluate(() => { const t = document.getElementById('opsToast'); return { t: t.textContent.replace(/\s+/g, ' ').trim(), b: [...t.querySelectorAll('button')].map(x => x.textContent.trim()) }; });
    rec('영문 화면: 실패 알림 · 단추에 한글 없음("Not saved — No internet …" · Send again · Close)', !/[가-힣]/.test(en.t) && /Not saved — No internet/.test(en.t) && en.b.join('|') === 'Send again|Close', `"${en.t.slice(0, 90)}"`);
    await fail(page, ''); await page.click('#toastRetry'); await page.waitForTimeout(800); d = await svcDoc(page, F);
    rec('영문 화면: [Send again] → 저장됨(1번만)', !!d.start && logN(d, '청소 시작') === 1, `시작 ${!!d.start} · 이력 ${logN(d, '청소 시작')}줄`);
    rec('화면 오류 없음(단순 화면)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= ⑤ 전체 화면 · 데스크톱 프론트 =================
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T07:50:00+09:00' });
    await inject(page);
    await go(page, 'svc'); await page.waitForTimeout(400);
    const id = await page.evaluate(() => { const e = [...document.querySelectorAll('[data-svc="co"]')].find(x => x.offsetParent); return e ? e.dataset.id : null; });
    await fail(page, 'net'); await page.locator(`[data-svc="co"][data-id="${id}"]`).first().click(); await page.waitForTimeout(800);
    let t = await tst(page), d = await svcDoc(page, id);
    const alertT = await page.evaluate(() => { const a = document.getElementById('alert'); return a && a.style.display !== 'none' ? a.textContent : ''; });
    rec('⑤ 퇴실 완료 실패: 한국어 안내 · 영어 원문 없음 · 저장 안 됨', t.stick && /인터넷이 끊겼습니다/.test(t.text) && t.raw === '' && !/Failed|fetch/i.test(alertT) && !d.co, `알림 "${t.text.slice(0, 44)}" · 위 안내 "${alertT.slice(0, 30)}"`);
    await page.waitForTimeout(4200);   // 화면이 다시 그려진 뒤(누른 단추가 새 단추로 바뀜)에도 같은 단추를 찾는다
    await fail(page, ''); await page.click('#toastRetry'); await page.waitForTimeout(900); d = await svcDoc(page, id);
    rec('⑤ 화면이 다시 그려진 뒤 [다시 보내기] → 퇴실 완료 1번만 기록', !!d.co && logN(d, '퇴실 완료') === 1, `퇴실 ${!!d.co} · 이력 "퇴실 완료" ${logN(d, '퇴실 완료')}줄`);

    // 재실 안내 [안내 보냄](2026-12-07에 생긴 단추도 같은 길): 실패 → 한국어 안내 → 다시 보내기 → 1번만 기록
    const nid = await page.evaluate(() => { const e = [...document.querySelectorAll('#ctCard .noteb1[data-svc="send"]')].find(x => x.offsetParent); return e ? e.dataset.id : null; });
    if (nid) {
      await fail(page, 'net'); await page.evaluate(id => [...document.querySelectorAll(`#ctCard .noteb1[data-id="${id}"]`)].find(x => x.offsetParent).click(), nid); await page.waitForTimeout(800);
      t = await tst(page); d = await svcDoc(page, nid);
      rec('⑤ 재실 안내 [안내 보냄] 실패: 한국어 안내 · 영어 원문 없음 · 보냄 기록 안 생김 · [다시 보내기] 있음', t.stick && /인터넷이 끊겼습니다/.test(t.text) && t.raw === '' && !d.sent && !!t.retry, `"${t.text.slice(0, 50)}" · 보냄 ${!!d.sent}`);
      await fail(page, ''); await page.click('#toastRetry'); await page.waitForTimeout(900); d = await svcDoc(page, nid);
      rec('⑤ [다시 보내기] → 안내 보냄 1번만 기록', !!d.sent && logN(d, '안내 보냄(문자)') === 1, `보냄 ${!!d.sent} · 이력 ${logN(d, '안내 보냄(문자)')}줄`);
    } else rec('⑤ 재실 안내 [안내 보냄] 단추가 화면에 있음(시험 자료)', false, '단추 없음');
    // 근무 끝 → 인수인계(새 기록 만들기): 실패 → 다시 보내기 → 인수인계 기록 1건
    //   2026-12-07 인수인계 정리 뒤: 인수인계 기록 화면의 [근무 끝] → 인수인계 창(#hvForm)
    await go(page, 'shift'); await page.waitForTimeout(500);
    await page.locator('#hvEnd [data-hvsend]').click(); await page.waitForTimeout(500);
    await page.evaluate(() => { const w = document.getElementById('hvWhy'); if (w) { w.value = '시험: 남은 것은 다음 근무에 넘김'; } });
    const h0 = (await col(page, 'handovers')).length;
    await fail(page, 'net'); await page.click('#hvForm button[type=submit]'); await page.waitForTimeout(800); t = await tst(page);
    const h1 = (await col(page, 'handovers')).length;
    rec('⑤ 근무 끝(인수인계) 실패: "인수인계 실패: 인터넷이 끊겼습니다 …" · 기록 안 생김 · 창은 그대로(적은 이유가 남음)', t.stick && /인수인계 실패: 인터넷이 끊겼습니다/.test(t.text) && (await page.evaluate(() => { const d = document.getElementById('dlg'), w = document.getElementById('hvWhy'); return !!(d && d.open && w && /시험: 남은 것/.test(w.value)); })) && t.raw === '' && h1 === h0 && !!t.retry, `"${t.text.slice(0, 50)}" · 기록 ${h1 - h0}건`);
    await fail(page, ''); await page.click('#toastRetry'); await page.waitForTimeout(900);
    const h2 = (await col(page, 'handovers')).length; t = await tst(page);
    rec('⑤ [다시 보내기] → 인수인계 기록 1건만', h2 === h0 + 1 && !t.stick, `기록 ${h2 - h0}건`);
    rec('화면 오류 없음(전체 화면)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(`결과: ${bad ? '실패 ' + bad : '통과'} (${R.length - bad}/${R.length})`);
  process.exit(bad ? 1 : 0);
})();
