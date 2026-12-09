// 2026-12-07 앱 안 알림 소리(3단계 · CLAUDE.md 2026-12-06 대표 결정) — 화면 시험
//   ① 새 업무가 오면 진동과 함께 소리(보통 2음) · 긴급은 3음 + 긴 진동 · 새 불출도 소리
//   ② 설정 "내 화면": 알림 소리 켬 · 끔(이 기기) + 한계 안내(무음 모드 · 화면 꺼짐) + "소리 들어 보기"
//   ③ 끄면 소리는 안 나고 화면 알림 · 진동은 그대로 · 새로고침해도 끔 유지
//   ④ 단순 화면(휴대폰): 머리줄 🔔 단추(44px 이상 · 360px에서 넘치지 않음) · 켤 때 바로 한 번 들려 줌 · 새 내용 카드가 새로 생기면 소리(처음 그릴 때는 안 냄)
//   ⑤ 영문 화면: 안내 글에 한글이 남지 않음
//   소리가 실제로 스피커에서 나는지는 이 시험으로 알 수 없다(브라우저에 "소리 내기"를 요청했는지만 본다). 아이폰 무음 모드 · 실제 음량은 실기기에서 확인.
const { open, go, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const hook = page => page.evaluate(() => { window.__vib = []; try { Object.defineProperty(navigator, 'vibrate', { configurable: true, value: p => { window.__vib.push(p); return true; } }); } catch (e) {} });
const snd = page => page.evaluate(() => { const S = window.OPS.Snd; return { can: S.can, on: S.on(), count: S.count, last: S.last ? { kind: S.last.kind, played: S.last.played } : null, vib: (window.__vib || []).map(p => p.length), saved: localStorage.getItem('opsFrameUi:snd') }; });
const toastT = page => page.evaluate(() => { const a = document.getElementById('opsToast'); return a && /\bon\b/.test(a.className) ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
const task = (page, o) => page.evaluate(async o => { window.__guardRole = 'FO'; await window.OPS.Core.createTask(Object.assign({ kind: 'request', category: '객실 비품', priority: '일반', toDept: 'HK' }, o), { role: 'FO', name: '이프론', uid: 'u-f' }); window.__guardRole = ''; }, o).then(() => page.waitForTimeout(700));
const deliv = (page, id) => page.evaluate(async ([D, id]) => { window.__guardRole = 'FO'; await window.OPS.Store.set(window.OPS.COL.deliveries, id, { date: D, roomId: 'main-305', b: 'main', building: '본관', no: '305', role: 'FO', items: {}, tasks: {}, other: '수건 2', at: Date.now(), by: '이프론' }); window.__guardRole = ''; }, [D, id]).then(() => page.waitForTimeout(700));
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
(async () => {
  const b = await chromium.launch();
  { // ================= ① ~ ③ 전체 화면 · 키핑(데스크톱) =================
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
    await hook(page); await go(page, 'work'); await page.waitForTimeout(300);
    let s0 = await snd(page);
    rec('소리 부품: 이 브라우저에서 쓸 수 있음 · 처음 값 = 켬(저장 값 없음)', s0.can && s0.on && s0.saved === null, JSON.stringify(s0));
    await task(page, { title: '수건 추가 요청' }); let s = await snd(page), t = await toastT(page);
    rec('① 새 업무(보통): 화면 알림 + 소리 2음 + 진동 3마디', /새 업무/.test(t) && s.count === s0.count + 1 && s.last.kind === 'new' && s.last.played && s.vib.slice(-1)[0] === 3, `알림 "${t.slice(0, 40)}" · ${JSON.stringify(s.last)} · 진동 ${s.vib.slice(-1)[0]}마디`);
    await task(page, { title: '객실 누수', priority: '긴급' }); const s2 = await snd(page);
    rec('① 새 업무(긴급): 소리 3음(urgent) + 긴 진동 5마디', s2.count === s.count + 1 && s2.last.kind === 'urgent' && s2.last.played && s2.vib.slice(-1)[0] === 5, `${JSON.stringify(s2.last)} · 진동 ${s2.vib.slice(-1)[0]}마디`);
    await deliv(page, 'qa-d1'); const s3 = await snd(page); t = await toastT(page);
    rec('① 새 불출: 화면 알림 + 소리', /새 불출/.test(t) && s3.count === s2.count + 1 && s3.last.kind === 'new' && s3.last.played, `알림 "${t.slice(0, 40)}" · ${JSON.stringify(s3.last)}`);

    await go(page, 'settings'); await page.waitForTimeout(400);
    const row = await page.evaluate(() => { const c = document.querySelector('[data-snd]'), l = c && c.closest('label'); return l ? { t: l.textContent.replace(/\s+/g, ' ').trim(), checked: c.checked, test: !!document.querySelector('[data-sndtest]') } : null; });
    rec('② 설정 "내 화면": 알림 소리 줄(켜짐) + 한계 안내(누른 뒤부터 · 무음 모드 · 화면 꺼짐) + "소리 들어 보기"', row && row.checked && row.test && /알림 소리/.test(row.t) && /한 번 누른 뒤부터/.test(row.t) && /무음 모드/.test(row.t) && /화면이 꺼져/.test(row.t), row ? row.t.slice(0, 120) : '줄 없음');
    await page.click('[data-sndtest]'); await page.waitForTimeout(300); const s4 = await snd(page); t = await toastT(page);
    rec('② "소리 들어 보기" 1번 → 소리 + "이 소리가 납니다" 안내', s4.count === s3.count + 1 && s4.last.kind === 'test' && /이 소리가 납니다/.test(t), `${JSON.stringify(s4.last)} · "${t.slice(0, 40)}"`);
    await page.click('[data-snd]'); await page.waitForTimeout(300); const s5 = await snd(page); t = await toastT(page);
    rec('③ 끄기: 이 기기에 저장 · "알림 소리 끔 — 화면 알림만 옵니다" 안내', !s5.on && s5.saved === 'off' && /알림 소리 끔/.test(t), `저장 ${s5.saved} · "${t.slice(0, 40)}"`);
    await task(page, { title: '생수 추가' }); const s6 = await snd(page); t = await toastT(page);
    rec('③ 끈 뒤 새 업무: 소리 없음 · 화면 알림 · 진동은 그대로', s6.count === s5.count && s6.last.kind === 'new' && !s6.last.played && /새 업무/.test(t) && s6.vib.length === s5.vib.length + 1, `${JSON.stringify(s6.last)} · "${t.slice(0, 30)}" · 진동 ${s6.vib.length - s5.vib.length}번`);
    await page.reload(); await page.waitForTimeout(800); await hook(page); const s7 = await snd(page);
    rec('③ 새로고침해도 끔 유지', !s7.on && s7.saved === 'off', `저장 ${s7.saved}`);
    await go(page, 'settings'); await page.waitForTimeout(400); await page.click('[data-snd]'); await page.waitForTimeout(300); const s8 = await snd(page); t = await toastT(page);
    rec('② 다시 켜기: 바로 한 번 들려 줌 + 안내(무음 모드 · 화면 꺼짐)', s8.on && s8.count === s7.count + 1 && s8.last.kind === 'test' && /알림 소리 켬/.test(t) && /무음 모드/.test(t), `${JSON.stringify(s8.last)} · "${t.slice(0, 60)}"`);
    rec('화면 오류 없음(전체 화면)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= ④ ⑤ 단순 화면 · 휴대폰 =================
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); sessionStorage.setItem('ops.workB:HK', 'main'); });   // 2026-12-07 키핑은 근무 동을 골라야 방이 보인다
    const ids = await page.evaluate(D => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms; return Object.keys(d).filter(i => i.startsWith('main-') && d[i].stay === '연박').slice(0, 2); }, D);
    await page.evaluate(async ([D, ids]) => { const S = window.OPS.Svc; window.__guardRole = 'HK'; for (const id of ids) await S.setAsg(D, id, (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, { role: 'HK', name: '오본관', uid: 'u-t1' }, '박하나', 'u-c'); window.__guardRole = ''; }, [D, ids]);
    await page.evaluate(() => {
      const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: 'u-c', name: '박하나', active: true, departments: { code: 'HK' } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
      window.OPS.SB = { from: () => q };
      window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', uid: 'u-c', name: '박하나', title: '룸메이드', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() {} };
      const n = document.getElementById('myName'); if (n) n.value = '박하나';
    });
    await paint(page); await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200);
    await hook(page);
    const bell = async () => page.evaluate(() => { const x = document.querySelector('#fsView [data-fssnd]'); if (!x) return null; const r = x.getBoundingClientRect(); return { t: x.textContent.trim(), h: Math.round(r.height), w: Math.round(r.width), pressed: x.getAttribute('aria-pressed'), label: x.getAttribute('aria-label'), over: document.documentElement.scrollWidth - innerWidth }; });
    let bl = await bell(), s0 = await snd(page);
    rec('④ 단순 화면 머리줄 🔔 단추: 켜짐 표시 · 44px 이상 · 옆으로 넘침 없음', bl && bl.t === '🔔' && bl.pressed === 'true' && bl.h >= 44 && bl.w >= 44 && bl.over <= 0 && /알림 소리 켜짐/.test(bl.label), JSON.stringify(bl));
    rec('④ 처음 그릴 때는 소리를 내지 않음', s0.count === 0, `소리 ${s0.count}번`);
    // 프론트가 내 방에 재실 요청을 넣음 → 새 내용 카드가 새로 생김 → 소리 · 진동
    await page.evaluate(async ([D, id]) => { window.__guardRole = 'FO'; await window.OPS.Svc.request(D, id, (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, { role: 'FO', name: '이프론', uid: 'u-f' }, { from: '11:00', to: '13:00', kinds: ['수건 교체'], memo: '' }); window.__guardRole = ''; }, [D, ids[0]]);
    await page.waitForTimeout(800); let s = await snd(page);
    const card = await page.evaluate(() => (document.querySelector('#fsView .fsnews') || {}).textContent || '');
    rec('④ 새 내용 카드가 새로 생기면 소리 + 진동', /새 내용/.test(card) && s.count === s0.count + 1 && s.last.kind === 'new' && s.last.played && s.vib.length === 1, `카드 "${card.replace(/\s+/g, ' ').slice(0, 30)}" · ${JSON.stringify(s.last)}`);
    await paint(page); const s1 = await snd(page);
    rec('④ 같은 카드가 다시 그려질 때는 또 울리지 않음', s1.count === s.count, `소리 ${s1.count - s.count}번`);
    await page.click('#fsView [data-fssnd]'); await page.waitForTimeout(300); bl = await bell(); let t = await toastT(page); const s2 = await snd(page);
    rec('④ 🔔 1번 → 🔕 끔(저장) + 안내', bl.t === '🔕' && bl.pressed === 'false' && s2.saved === 'off' && /알림 소리 끔/.test(t), `${bl.t} · "${t.slice(0, 40)}"`);
    await page.click('#fsView [data-fssnd]'); await page.waitForTimeout(300); bl = await bell(); t = await toastT(page); const s3 = await snd(page);
    rec('④ 🔕 1번 → 🔔 켬 + 바로 한 번 들려 줌 + 한계 안내', bl.t === '🔔' && s3.on && s3.count === s2.count + 1 && s3.last.kind === 'test' && /무음 모드/.test(t), `${bl.t} · ${JSON.stringify(s3.last)} · "${t.slice(0, 60)}"`);
    await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(300); bl = await bell();
    const hd = await page.evaluate(() => { const h = document.querySelector('#fsView .fsh'); return { h: Math.round(h.getBoundingClientRect().height), n: h.querySelectorAll('button').length }; });
    rec('④ 360px: 머리줄이 넘치지 않음 · 단추 44px 이상', bl.over <= 0 && bl.h >= 44 && bl.w >= 44, JSON.stringify(Object.assign({}, bl, hd)));
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/sound-360.png' });
    // ⑤ 영문 화면
    await page.locator('[data-fslang]').click(); await page.waitForTimeout(700);
    await page.click('#fsView [data-fssnd]'); await page.waitForTimeout(400); const tOff = await toastT(page);
    await page.click('#fsView [data-fssnd]'); await page.waitForTimeout(400); const tOn = await toastT(page);
    rec('⑤ 영문 화면: 켬 · 끔 안내에 한글이 남지 않음', !/[가-힣]/.test(tOff) && !/[가-힣]/.test(tOn) && /Alert sound off/.test(tOff) && /Alert sound on/.test(tOn), `"${tOff.slice(0, 50)}" / "${tOn.slice(0, 70)}"`);
    rec('화면 오류 없음(단순 화면)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const bad = R.filter(x => !x).length;
  console.log(`결과: ${bad ? '실패 ' + bad : '통과'} (${R.length - bad}/${R.length})`);
  process.exit(bad ? 1 : 0);
})();
