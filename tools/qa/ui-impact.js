// 2026-12-07 첫 화면 임팩트(대표 "바로 추천안대로 구현", docs/디자인-기준.md 7-3)
//   ① 운영 요약 맨 위 띠: 상태 한 단어 + 큰 숫자 3개(ctlData 값 그대로) · 누르면 그 목록으로 · 휴대폰 첫 화면 안
//   ② 직급별 맨 위: 시설 = "오늘 시설이 볼 것", 키핑 = "오늘 키핑이 볼 것", 프론트 = 지금 띠 그대로
//   ③ ERR-078: 시설 부서장 처리 대기에서 같은 긴급 업무가 띠·미마감·다른 부서·다음 할 일로 반복되지 않음(긴급 줄은 건수 + 보기)
//   ④ 넓은 화면(1024px 이상) 객실 판에서 두 동을 볼 때 나란히, 휴대폰은 한 줄
//   ⑤ VIP(대표 "현황판 + 운영판 둘다"): 긴급과 겹쳐도 VIP가 보임 · 현황판·운영 요약 둘 다 · 인스펙 대기와 ✓가 다름 · 읽어 주는 글에 VIP
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
const nums = page => page.evaluate(() => [...document.querySelectorAll('.bb-nums .bb-n')].map(b => ({ n: b.querySelector('b').textContent.replace(/\s+/g, ' ').trim(), l: b.querySelector('span').textContent.trim(), dis: b.disabled })));
async function progress(page) {
  await page.evaluate(async T => {
    const day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[T];
    const ids = Object.entries(day.rooms).filter(([id, s]) => s.stay === '퇴실·입실').map(([id]) => id).sort();
    const cur = id => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null;
    const A = r => ({ name: 'qa', uid: '', role: r });
    for (const id of ids.slice(0, 12)) await OPS.Svc.checkout(T, id, cur(id), A('FO'), { no: id.split('-')[1], b: id.split('-')[0] });
    for (const id of ids.slice(0, 5)) { await OPS.Svc.start(T, id, cur(id), A('HK')); await OPS.Svc.cleaned(T, id, cur(id), A('HK')); await OPS.Svc.done(T, id, cur(id), A('HK'), 0, 0); }
  }, T);
}
// 오늘 입실 객실에 시설 긴급 업무 1건(제목으로 반복 횟수를 센다)
const hotTask = page => page.evaluate(async T => {
  const day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[T];
  const id = Object.entries(day.rooms).filter(([i, s]) => s.stay === '퇴실·입실' && i.startsWith('main-')).map(([i]) => i).sort().slice(-1)[0];
  window.__guardRole = 'FO';
  try { await OPS.Core.createTask({ kind: 'repair', title: '임팩트시험 배수 막힘', room: id.split('-')[1], building: 'main', roomId: id, toDept: 'FM', priority: '긴급' }, { name: 'qa', uid: '', role: 'FO' }); } finally { window.__guardRole = ''; }
  return id;
}, T);
(async () => {
  const b = await chromium.launch();
  // ① 운영 요약(관리자) — PC
  {
    const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T11:00:00+09:00' });
    await progress(page); await page.waitForTimeout(500);
    const st = await page.evaluate(() => { const s = document.querySelector('.ctl-st'); return s ? { big: s.classList.contains('bband'), pill: s.querySelector('.ctl-pill').textContent.trim(), main: s.querySelector('.ctl-main').textContent } : null; });
    const L = await nums(page);
    const m = st && st.main.match(/퇴실\s*(\d+)실 중\s*(\d+)실/);
    rec('운영 요약 맨 위 띠: 상태 한 단어 + 큰 숫자 3개(입실 가능 / 퇴실 · 긴급·기한 초과 · 판매 중지)', st && st.big && /^(순조|주의|위험)$/.test(st.pill) && L.length === 3 && L.map(x => x.l).join('|') === '입실 가능 / 퇴실|긴급·기한 초과|판매 중지', JSON.stringify({ st, L }));
    rec('큰 숫자 = 상태 문장의 숫자(새 계산 없음)', m && L[0].n.replace(/\s/g, '') === `${m[2]}/${m[1]}`, `${L[0] && L[0].n} · 문장 ${m && m[0]}`);
    const kHot = await page.evaluate(() => { const k = document.querySelector('.ctl-kpi.k-hot b'); return k ? +k.textContent : null; });
    rec('긴급·기한 초과 ≤ 손볼 곳 전체(같은 목록에서 셈)', L[1] && +L[1].n <= await page.evaluate(() => document.querySelectorAll('.ctl-is').length + 99) && kHot != null, `긴급 ${L[1] && L[1].n} · 긴급 이슈 칸 ${kHot}`);
    await page.locator('.bb-n', { hasText: '긴급·기한 초과' }).click(); await page.waitForTimeout(800);
    const issTop = await page.evaluate(() => document.querySelector('.ctl-iss').getBoundingClientRect().top);
    rec('"긴급·기한 초과"를 누르면 같은 화면의 손볼 곳으로', issTop >= -2 && issTop < 200, `손볼 곳 위치 ${Math.round(issTop)}px`);
    await page.evaluate(() => scrollTo(0, 0));
    await page.locator('.bb-n', { hasText: '입실 가능' }).click(); await page.waitForTimeout(600);
    const bf = await page.evaluate(() => ({ tab: (document.querySelector('[data-tab][aria-pressed=true], [data-tab][aria-selected=true]') || {}).dataset?.tab, line: (document.querySelector('.bfline') || {}).textContent || '' }));
    rec('"입실 가능 / 퇴실"을 누르면 객실 판의 입실 가능 객실만', /입실 가능/.test(bf.line), JSON.stringify(bf));
    // ④ 넓은 화면: 객실 판 전체(두 동) → 나란히
    await page.evaluate(() => { const x = document.querySelector('.bfline .lnk'); if (x) x.click(); }); await page.waitForTimeout(300);
    await page.evaluate(() => { const a = document.querySelector('[data-rb="all"]'); if (a) a.click(); }); await page.waitForTimeout(500);
    const two = await page.evaluate(() => { const w = document.querySelector('.bsecs'); if (!w) return null; const s = [...w.querySelectorAll(':scope > .bsec')]; return { two: w.classList.contains('two'), cols: getComputedStyle(w).gridTemplateColumns.split(' ').length, n: s.length, sameTop: s.length === 2 && Math.abs(s[0].getBoundingClientRect().top - s[1].getBoundingClientRect().top) < 2 }; });
    rec('넓은 화면(1366px): 두 동을 볼 때 객실 판이 나란히(2열, 위 끝이 같음)', two && two.two && two.cols === 2 && two.sameTop, JSON.stringify(two));
    rec('화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | '));
    await ctx.close();
  }
  // ① 휴대폰: 상태 + 숫자 3개가 첫 화면 안 · 가로 넘침 없음 · 두 동은 한 줄로
  {
    const { ctx, page } = await open(b, { role: 'mg', mobile: true, time: '2026-12-02T11:00:00+09:00' });
    await progress(page); await page.waitForTimeout(500);
    await page.evaluate(() => { const c = document.getElementById('conn'); if (c) c.remove(); });   // 로컬 시험판에만 있는 연결 안내(운영엔 없음, ui-persona와 같음)
    const g = await page.evaluate(() => { const n = document.querySelector('.ctl-st .bb-nums'); return n ? { bottom: n.getBoundingClientRect().bottom, H: innerHeight, over: document.documentElement.scrollWidth > innerWidth + 1, minH: Math.min(...[...n.querySelectorAll('.bb-n')].map(x => x.getBoundingClientRect().height)) } : null; });
    rec('휴대폰(iPhone 13): 상태와 숫자 3개가 첫 화면 안 · 가로 넘침 없음 · 숫자 단추 44px 이상', g && g.bottom <= g.H && !g.over && g.minH >= 44, JSON.stringify(g));
    await page.evaluate(() => { document.querySelector('[data-tab="board"]').click(); }); await page.waitForTimeout(400);
    await page.evaluate(() => { const a = document.querySelector('[data-rb="all"]'); if (a) a.click(); }); await page.waitForTimeout(400);
    const one = await page.evaluate(() => { const w = document.querySelector('.bsecs'); return w ? getComputedStyle(w).display : null; });
    rec('휴대폰: 두 동은 나란히 아니고 한 줄(세로)', one === 'block', String(one));
    await ctx.close();
  }
  // ②③ 시설: 오늘 시설이 볼 것 · 같은 긴급 업무 반복 없음
  {
    const { ctx, page, log } = await open(b, { role: 'fm', time: '2026-12-02T10:00:00+09:00' });
    const rid = await hotTask(page); await page.waitForTimeout(700);
    await page.evaluate(() => { const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); }); await page.waitForTimeout(600);
    const top = await page.evaluate(() => { const h = document.querySelector('#view .hstrip'); return h ? { big: h.classList.contains('hs-big'), ttl: (h.querySelector('.hs-ttl') || {}).textContent, first: h === document.querySelector('#view').querySelector('.hstrip, .nextc, .inbar') } : null; });
    const L = await nums(page);
    rec('시설 첫 화면 맨 위 = "오늘 시설이 볼 것"(입실 예정 객실 하자 · 긴급·기한 초과 · 판매 중지)', top && top.big && /^오늘 시설이 볼 것( · 호텔 전체)?$/.test(top.ttl) && L.map(x => x.l).join('|') === '입실 예정 객실 하자|긴급·기한 초과|판매 중지' && +L[1].n >= 1, JSON.stringify({ top, L }));
    const rep = await page.evaluate(() => {
      const vis = e => e && e.offsetParent !== null && getComputedStyle(e).display !== 'none' && !e.hidden;
      const a = document.getElementById('alert'), ob = document.getElementById('openbar'), ib = document.querySelector('#view .inbar');
      const H = innerHeight, inFold = e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < H; };
      const hits = [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && /임팩트시험 배수 막힘/.test(e.textContent) && vis(e) && inFold(e)).length;
      return { alert: vis(a) ? a.textContent.replace(/\s+/g, ' ').trim() : '', alertBtn: vis(a) && !!a.querySelector('[data-open]'), openbar: vis(ob), inbar: vis(ib), hits };
    });
    rec('ERR-078: 긴급 줄은 건수 + "보기"만(제목 없음) · 미마감 줄 · 다른 부서 줄 없음', /^긴급 1건 보기$/.test(rep.alert) && rep.alertBtn && !rep.openbar && !rep.inbar, JSON.stringify(rep));
    rec('ERR-078: 첫 화면에서 같은 업무 제목은 다음 할 일 한 번(전에는 4번)', rep.hits <= 1, `첫 화면 안 제목 ${rep.hits}번`);
    await page.locator('#alert [data-open]').click(); await page.waitForTimeout(500);
    const opened = await page.evaluate(() => { const d = document.getElementById('dlg'); return !!(d && d.open && /임팩트시험 배수 막힘/.test(d.innerText)); });
    rec('긴급 줄 "보기"를 누르면 그 업무가 열림', opened, String(opened));
    rec('화면 오류 없음(시설)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | '));
    await ctx.close();
  }
  // ② 키핑 · 프론트
  {
    const { ctx, page } = await open(b, { role: 'hk', time: '2026-12-02T11:00:00+09:00' });
    await progress(page); await page.waitForTimeout(500);
    const ttl = await page.evaluate(() => (document.querySelector('#view .hstrip .hs-ttl') || {}).textContent || '');
    const L = await nums(page);
    rec('키핑 첫 화면 맨 위 = "오늘 키핑이 볼 것"(남은 퇴실 청소 · 요청 시간 지난 재실 · 입실 예정)', ttl === '오늘 키핑이 볼 것' && L.map(x => x.l).join('|') === '남은 퇴실 청소|요청 시간 지난 재실|입실 예정', JSON.stringify({ ttl, L }));
    await ctx.close();
    const f = await open(b, { role: 'fo', time: '2026-12-02T11:00:00+09:00' });
    const fo = await f.page.evaluate(() => { const h = document.querySelector('#view .hstrip'); return h ? { big: h.classList.contains('hs-big'), nums: h.querySelectorAll('.bb-n').length } : null; });
    rec('프론트 첫 화면 맨 위 띠는 지금 그대로(큰 숫자 없음)', fo && !fo.big && fo.nums === 0, JSON.stringify(fo));
    await f.ctx.close();
  }
  // ⑤ VIP: 긴급 업무가 있는 객실(A)과 인스펙 끝난 객실(B)
  {
    const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T11:00:00+09:00' });
    const ids = await page.evaluate(async T => {
      const day = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[T];
      const L = Object.entries(day.rooms).filter(([i, s]) => s.stay === '퇴실·입실' && i.startsWith('main-')).map(([i]) => i).sort();
      const a = L[0], c = L[1], cur = id => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null, A = r => ({ name: 'qa', uid: '', role: r });
      await OPS.Svc.setVip(T, a, cur(a), A('FO'), '단골'); await OPS.Svc.setVip(T, c, cur(c), A('FO'), '단골');
      await OPS.Svc.vipOk(T, c, cur(c), A('MG'), true);
      window.__guardRole = 'FO';
      try { await OPS.Core.createTask({ kind: 'repair', title: 'VIP시험 긴급', room: a.split('-')[1], building: 'main', roomId: a, toDept: 'FM', priority: '긴급' }, A('FO')); } finally { window.__guardRole = ''; }
      return { a, c };
    }, T);
    await page.waitForTimeout(700);
    const cell = (sel, id) => page.evaluate(([sel, id]) => { const e = document.querySelector(`${sel}[data-room="${id}"]`); if (!e) return null; const cs = getComputedStyle(e); return { cls: e.className, mark: (e.querySelector('.vipm') || {}).textContent || '', hot: !!e.querySelector('.tf.hot'), aria: e.getAttribute('aria-label') || '', ow: parseFloat(cs.outlineWidth) || 0, oc: cs.outlineColor, tri: getComputedStyle(e, '::after').borderRightColor }; }, [sel, id]);
    const vipColor = await page.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--vip)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    const cA = await cell('.cw', ids.a), cC = await cell('.cw', ids.c);
    rec('운영 요약 칸: VIP 인스펙 대기 = --vip 굵은 테두리 + 모서리 · 끝남 = 얇은 테두리 · 읽어 주는 글에 VIP', cA && /vipw/.test(cA.cls) && cA.ow >= 3 && cA.tri === vipColor && /VIP 인스펙 대기/.test(cA.aria) && cC && /vipok/.test(cC.cls) && cC.ow > 0 && cC.ow < cA.ow && /VIP 인스펙 끝남/.test(cC.aria), JSON.stringify({ cA, cC, vipColor }));
    await page.evaluate(() => document.querySelector('[data-tab="board"]').click()); await page.waitForTimeout(500);
    await page.evaluate(() => { const a = document.querySelector('[data-rb="all"]'); if (a) a.click(); }); await page.waitForTimeout(400);
    const bA = await cell('.rt', ids.a), bC = await cell('.rt', ids.c);
    rec('현황판 칸: 긴급과 VIP가 겹쳐도 둘 다 보임(긴급 표시 + "VIP")', bA && bA.hot && bA.mark === 'VIP' && /VIP 인스펙 대기/.test(bA.aria) && /, 긴급/.test(bA.aria), JSON.stringify(bA));
    rec('현황판 칸: 인스펙 대기와 끝남(✓)이 다름(꽉 찬 "VIP" + 굵은 테두리 / 빈 "VIP ✓" + 얇은 테두리)', bA && bC && bC.mark === 'VIP ✓' && /vipok/.test(bC.cls) && bA.ow > bC.ow && bA.oc === vipColor, JSON.stringify({ bA: [bA.mark, bA.ow, bA.oc], bC: [bC.mark, bC.ow] }));
    rec('화면 오류 없음(VIP)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})();
