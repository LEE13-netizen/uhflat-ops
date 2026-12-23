// 2026-12-18 운영판(결정 307 · 314 · 315 · 321 · 322 = 가): PC = 실제 배치도로 모든 층 · 휴대폰 = 보기 전용 축소판(층 줄 → 누르면 펼침), 칸 = 호수 + 상태 색만(성함 없음, 업무 = 테두리)
//   (2026-12-18 대표 결정 328 = 가) PC 칸만 블록처럼 = 바탕 상태 색 + 호수 + 상태 글자 + 성함. 휴대폰은 그대로
// (이전) 2026-12-17 현황판 배치도(시안 v3.1 — 대표 결정 262~267 · "v3.1로 진행"): 기본 보기 = 배치도, [블록]으로 바꾸면 예전 칸 그대로
//   PC: 층 막대 · 동마다 실제 배치(본관 A동 · B동, 신관), 우리 객실 = 누르면 객실 창, 타 운영사 = 점선 자리(누를 수 없음)
//   휴대폰: 층 목록 → 누른 층만 펼침(복도 세로 · 칸 44 이상), 칸 안 성함 없음(263 — 방을 누르면). 밝은 · 어두운 판(266 = 다), 화면 옆 넘침 0. 가짜 자료
const { S, chromium, open, go } = require('./ui-common.js'); const fs = require('fs');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).slice(0, 300)}`); };
const SHOT = process.env.SHOT;
const theme = (page, t) => page.evaluate(t => { localStorage.setItem('opsFrameUi:theme', t); }, t);
(async () => {
  const b = await chromium.launch();
  for (const [mobile, t] of [[false, 'day'], [false, 'night'], [true, 'day'], [true, 'night']]) {
    const tag = (mobile ? '휴대폰' : 'PC') + ' · ' + (t === 'day' ? '밝은' : '어두운');
    const { ctx, page, log } = await open(b, { role: 'fo', mobile, bmode: '' });
    await theme(page, t); await page.reload(); await page.waitForTimeout(700);
    const pick = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(500); }
    await go(page, 'board'); await page.waitForTimeout(500);
    // 판 성함(결정 263): 서버 대신 가짜 손님 이름(지어낸 값) — 프론트 개인 계정이 볼 수 있다고 두고 다시 그림
    await page.evaluate(() => { const N = ['김하늘', '이도윤', 'SMITH, JOHN', '박서연', 'TANAKA YUKI']; const rd = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'), day = Object.keys(rd).sort().find(d => d >= '2026-12-02'), map = {}; Object.keys((rd[day] || {}).rooms || {}).forEach((id, i) => { map[id] = { in: N[i % 5], out: N[(i + 2) % 5] }; }); window.OPS.Guest.can = () => true; window.OPS.Guest.board = () => ({ map }); });
    await page.locator('[data-bmode="grid"]').click(); await page.waitForTimeout(200); await page.locator('[data-bmode="fp"]').click(); await page.waitForTimeout(400);
    const pre0 = await page.locator('.fph[aria-expanded="true"]').count();   // 322: 휴대폰은 처음엔 모든 층이 접힘
    if (mobile) { await page.locator('.fph').first().click(); await page.waitForTimeout(300); }   // 칸을 재려고 첫 층을 펼침
    const m = await page.evaluate(() => ({
      fp: !!document.querySelector('.fpw.ops'), pressed: document.querySelector('[data-bmode="fp"]') ? 'false' : 'true',
      ours: document.querySelectorAll('.fpw .fpc[data-room], .fpw .fpc[data-fps]').length, other: document.querySelectorAll('.fpw .fpc.other').length,
      ov: document.documentElement.scrollWidth - innerWidth, theme: document.documentElement.dataset.theme,
      names: [...document.querySelectorAll('.fpw .fpnm, .fpw .fpt')].filter(e => e.getBoundingClientRect().width > 0).length,
      nm: [...document.querySelectorAll('.fpw .fpc.blk .fpnm')].filter(e => e.getBoundingClientRect().width > 0 && e.textContent.trim()).length,
      word: (() => { const C = [...document.querySelectorAll('.fpw .fpc[data-room]')].filter(e => e.getBoundingClientRect().width > 0); return { n: C.length, blk: C.filter(c => c.classList.contains('blk')).length, w: C.filter(c => /^(투숙 중|퇴실|퇴실 완료|공실|기록 없음)/.test(((c.querySelector('.fpw2') || {}).textContent || '').trim())).length }; })(),
      small: [...document.querySelectorAll('.fpw .fpc[data-room], .fpw .fpc[data-fps], .fpw .fph, .fprule button, .fpsum button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && innerWidth <= 600 && (r.height < 43.5 || r.width < 43.5); }).length,
      spill: [...document.querySelectorAll('.fpw .fpc:not(.other) > *')].filter(e => { const p = e.parentElement.getBoundingClientRect(), r = e.getBoundingClientRect(); return r.width > 0 && (r.right > p.right + 1 || r.bottom > p.bottom + 1); }).length
    }));
    if (SHOT && mobile) await page.evaluate(() => { const e = document.querySelector('.fpw'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 8); });
    if (SHOT) await page.screenshot({ path: `${SHOT}/fp-${mobile ? 'phone' : 'pc'}-${t}.png`, fullPage: !mobile });
    rec(tag + ' 기본 = 배치도', m.fp && m.pressed === 'true', JSON.stringify(m));
    rec(tag + ' 칸(우리 객실 · 타 운영사 자리)', m.ours > 0 && (mobile || m.other > 0), `우리 ${m.ours} · 자리 ${m.other}`);
    rec(tag + ' 화면 옆 넘침 0 · 칸 밖 글 0', m.ov <= 0 && m.spill === 0, `넘침 ${m.ov} · 칸 밖 ${m.spill}`);
    if (mobile) rec(tag + ' 칸 = 호수 + 상태 색만(성함 · 상태 글자 없음, 322)', m.names === 0, '성함 · 상태 글자 ' + m.names);
    else rec(tag + ' 칸 = 블록처럼 호수 + 상태 글자 + 성함(328 = 가)', m.word.n > 0 && m.word.blk === m.word.n && m.word.w === m.word.n && m.nm > 0, JSON.stringify({ word: m.word, nm: m.nm }));
    rec(tag + ' 큰 숫자 요약 6칸(357 = 가: 오늘 입실 완료 칸 추가) · 상태등 줄', await page.evaluate(() => document.querySelectorAll('.fpsum [data-fpk]').length === 6 && /예약표 반영/.test((document.querySelector('.fplamp') || {}).textContent || '')));
    rec(tag + ' 맨 위 옛 줄 정리(설명 접기 없음 · 한 줄)', await page.evaluate(() => !document.querySelector('.lgd') && !!document.querySelector('.bfil.fpone')));
    if (!mobile) {   // 2026-12-17 대표 지시 "실제 배치도와 동일하게 · 뚜렷하게": PC = 도면 좌표(plan-seocho.js PlanGeo) 그대로 + 벽 실선, 타 운영사 호수 대비 3:1 이상
      const g = await page.evaluate(() => { const lum = c => { const v = (c.match(/[\d.]+/g) || []).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
        const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
        const card = getComputedStyle(document.querySelector('.fpw.ops')).backgroundColor;
        const geo = [...document.querySelectorAll('.fpgeo')], o = [...document.querySelectorAll('.fpgeo .fpc.other .fpn')];
        const fl = new Set([...document.querySelectorAll('.fpw .fpc[data-room] .fpn')].map(e => e.textContent.trim().slice(0, -2)));
        return { geo: geo.length, rows: document.querySelectorAll('.opsr:not(.hd)').length, fl: fl.size, ow: document.querySelectorAll('.fpgeo svg.fpwall rect.ow').length, abs: document.querySelectorAll('.fpgeo .fpc[style*="left:"]').length, wall: document.querySelectorAll('.fpgeo svg.fpwall rect.rm').length,
          stroke: (() => { const r = document.querySelector('.fpgeo svg.fpwall rect.rm'); return r ? getComputedStyle(r).strokeWidth : ''; })(),
          oc: o.length ? Math.min(...o.map(e => cr(getComputedStyle(e).color, card))) : 0 }; });
      rec(tag + ' 실제 도면 좌표대로 · 모든 층(321) · 벽 실선 · 바깥 벽', g.geo >= 2 && g.rows >= g.fl && g.fl > 1 && g.abs > 20 && g.wall > 20 && g.ow >= 2 && parseFloat(g.stroke) >= 1.5, JSON.stringify(g));
      rec(tag + ' 타 운영사 호수 대비 3:1 이상', g.oc >= 3, g.oc.toFixed(2));
    }
    {   // 2026-12-18 운영판 칸(307 · 315 = 가, PC는 328 = 가로 블록식): 상태 색, 업무 · 긴급은 테두리(숫자 배지 없음), 읽어 주는 글에는 상태 · 업무 수 그대로, 잘림 0
      const k = await page.evaluate(() => { const C = [...document.querySelectorAll('.fpw .fpc[data-room], .fpw .fpc[data-fps]')].filter(e => e.getBoundingClientRect().width > 0);
        const cut = C.flatMap(c => [...c.querySelectorAll('.fpn')]).filter(e => e.getBoundingClientRect().width > 0 && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || getComputedStyle(e).textOverflow === 'ellipsis')).length;
        return { n: C.length, cut, ops: C.filter(c => !c.classList.contains('ops')).length, color: C.filter(c => !/\bs-(out|ing|rdy|stay|vac|none)\b/.test(c.className)).length, badge: C.filter(c => c.querySelector('.fpbdg')).length,
          job: C.filter(c => /열린 업무/.test(c.getAttribute('aria-label') || '') !== c.classList.contains('job')).length }; });
      rec(tag + ' 칸: 호수 + 상태 색 · 업무 = 테두리(배지 없음)', k.n > 0 && k.ops === 0 && k.color === 0 && k.badge === 0 && k.job === 0, JSON.stringify(k));
      rec(tag + ' 칸 안 글자 잘림 0', k.cut === 0, '잘림 ' + k.cut);
    }
    if (!mobile) {   // [타입 보기](결정 277 = 가): 켜면 성함 자리에 타입, 다시 열어도 기억, 끄면 성함으로
      const btn = page.locator('[data-fptype]'); const has = await btn.count();
      let ty = {};
      if (has) { await page.evaluate(() => { const P = JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}'), R = (P.main || {}).rooms || {}; Object.values(R).forEach((r, i) => { r.type = ['D 더블', 'T 트윈', 'F 패밀리 4인'][i % 3]; }); localStorage.setItem('opsFrame:v1:property', JSON.stringify(P)); });   // 시드에 타입이 비어 있어 가짜 타입을 넣음
        await btn.click(); await page.waitForTimeout(300); await page.reload(); await page.waitForTimeout(700); const pk = page.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await pk.count()) { await pk.click(); await page.waitForTimeout(400); } await go(page, 'board'); await page.waitForTimeout(400);
        ty = await page.evaluate(() => ({ on: (document.querySelector('[data-fptype]') || {}).ariaPressed, typ: document.querySelectorAll('.fpw .fpc .fptyv').length, nm: document.querySelectorAll('.fpw .fpnm:not(.fptyv)').length,
          cut: [...document.querySelectorAll('.fpw .fptyv')].filter(e => e.scrollWidth > e.clientWidth + 1).length }));
        await page.locator('[data-fptype]').click(); await page.waitForTimeout(300);
        ty.off = await page.evaluate(() => document.querySelectorAll('.fpw .fptyv').length); }
      rec(tag + ' [타입 보기]: 호수 + 타입(314) · 기억 · 끄면 원래대로', has === 1 && ty.on === 'true' && ty.typ > 0 && ty.nm === 0 && ty.off === 0, JSON.stringify(ty));
    }
    rec(tag + ' 밝기 설정 따름', m.theme === (t === 'day' ? 'light' : 'dark'), m.theme);
    if (mobile) {
      rec(tag + ' 누르는 칸 44 이상', m.small === 0, `작은 칸 ${m.small}`);
      rec(tag + ' 축소판: 층 줄마다 작은 배치도 · 정비 끝 n/m(322)', await page.evaluate(() => { const H = [...document.querySelectorAll('.fph')]; return H.length > 0 && H.every(h => h.querySelector('.opsth, .fpdots') && /^\d+\/\d+/.test((h.querySelector('.fpn2') || {}).textContent || '')); }));
      const before = await page.locator('.fph[aria-expanded="true"]').count();
      const h = page.locator('.fph[aria-expanded="false"]').first(); const fl = await h.getAttribute('data-fpo'); await h.click(); await page.waitForTimeout(300);
      const after = await page.evaluate(fl => ({ open: (document.querySelector('.fph[aria-expanded="true"]') || {}).dataset?.fpo, n: document.querySelectorAll('.fph[aria-expanded="true"]').length, rot: !!document.querySelector('.fpg.rot') }), fl);
      rec(tag + ' 처음엔 접힘 · 층을 누르면 그 층만 펼침(복도 세로)', pre0 === 0 && after.n === 1 && after.open === fl && after.rot, JSON.stringify({ pre0, ...after }));
    } else {
      rec(tag + ' 층 막대 없음(모든 층이 한 화면)', await page.locator('.fprule').count() === 0);
    }
    if (mobile) {   // (나) 아래에서 올라오는 카드 → [객실 창 열기]
      await page.locator('.fpw .fpc[data-fps]').first().click(); await page.waitForTimeout(500);
      const sh = await page.evaluate(() => { const w = document.getElementById('fpSheet'); if (!w) return null; const r = w.querySelector('.fpsh').getBoundingClientRect(); return { on: w.classList.contains('on'), bottom: Math.round(r.bottom - innerHeight), btns: [...w.querySelectorAll('.fpsha .btn')].map(b => Math.round(b.getBoundingClientRect().height)), focus: document.activeElement && document.activeElement.hasAttribute('data-fpgo') }; });
      rec(tag + ' 방을 누르면 아래 카드(단추 44 이상 · 포커스 이동)', sh && sh.on && Math.abs(sh.bottom) <= 1 && sh.btns.every(h => h >= 44) && sh.focus, JSON.stringify(sh));
      if (SHOT) await page.screenshot({ path: `${SHOT}/fp-phone-sheet-${t}.png` });
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      await page.evaluate(() => window.scrollBy(0, 900)); await page.waitForTimeout(400);
      const sm = await page.evaluate(() => { const e = document.getElementById('fpTop'); const o = document.getElementById('openbar'), y = o && !o.hidden ? Math.max(0, o.getBoundingClientRect().bottom) : 0; return e && e.classList.contains('small') && Math.abs(e.getBoundingClientRect().top - y) <= 1; });   // 2026-12-23 재검수 N6: 미마감 띠가 있으면 그 바로 아래
      rec(tag + ' 위로 밀면 머리줄이 작아지고 위(미마감 띠 아래)에 붙음', sm);
      if (SHOT) await page.screenshot({ path: `${SHOT}/fp-phone-scrolled-${t}.png` });
      await page.locator('.fpw .fpc[data-fps]').first().scrollIntoViewIfNeeded(); await page.locator('.fpw .fpc[data-fps]').first().click(); await page.waitForTimeout(500);
      await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      rec(tag + ' Esc로 카드 닫힘', await page.evaluate(() => !document.getElementById('fpSheet')));
      await page.locator('.fpw .fpc[data-fps]').first().click(); await page.waitForTimeout(400);
      await page.locator('#fpSheet [data-fpgo]').click(); await page.waitForTimeout(500);
    } else { await page.locator('.fpw .fpc[data-room]').first().click(); await page.waitForTimeout(500); }
    rec(tag + ' 방을 누르면 객실 창', await page.evaluate(() => !!(document.getElementById('dlg') || {}).open && !document.getElementById('fpSheet')));
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    { const k = await page.locator('.fpsum [data-fpk]').first().getAttribute('data-fpk'); await page.locator(`.fpsum [data-fpk="${k}"]`).click(); await page.waitForTimeout(300);
      const f = await page.evaluate(k => ({ dim: [...document.querySelectorAll('.fpw .fpc.dim')].every(e => !e.classList.contains('s-' + k)), keep: [...document.querySelectorAll('.fpw .fpc.s-' + k)].every(e => !e.classList.contains('dim')), pressed: document.querySelector(`.fpsum [data-fpk="${k}"]`).getAttribute('aria-pressed') }), k);
      rec(tag + ' 상태 숫자 누르면 그 상태만 진하게', f.dim && f.keep && f.pressed === 'true', JSON.stringify(f));
      const kon = await page.evaluate(() => { const p = document.querySelector('.fpw .fpkon'); return p ? { t: p.textContent.trim(), w: p.scrollWidth <= p.clientWidth + 1 } : null; });
      rec(tag + ' 거르기 켜짐: "흐린 칸 = 고른 상태 아님 · [거르기 풀기]" 한 줄(결정 349)', !!kon && /흐린 칸 = 「.+」이 아닌 방/.test(kon.t) && /거르기 풀기/.test(kon.t) && kon.w, JSON.stringify(kon));
      await page.locator('.fpw .fpkon [data-fpk]').click(); await page.waitForTimeout(300);
      rec(tag + ' [거르기 풀기] → 흐린 칸 0 · 한 줄 사라짐', await page.evaluate(() => !document.querySelector('.fpw .fpc.dim') && !document.querySelector('.fpw .fpkon'))); }
    await page.locator('[data-bmode="grid"]').click(); await page.waitForTimeout(400);
    const g = await page.evaluate(() => ({ rt: document.querySelectorAll('.rt[data-room]').length, fp: !!document.querySelector('.fpw'), mem: localStorage.getItem('opsFrameUi:bmode') }));
    if (SHOT && t === 'day') { if (mobile) await page.evaluate(() => { const e = document.querySelector('.bsecs'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 8); }); await page.screenshot({ path: `${SHOT}/before-${mobile ? 'phone' : 'pc'}-block.png`, fullPage: !mobile }); }
    rec(tag + ' 「예전 보기」[블록] = 예전 칸 그대로 · 고른 보기 기억', g.rt > 0 && !g.fp && /grid/.test(g.mem || ''), JSON.stringify(g));
    await page.locator('[data-bmode="fp"]').click(); await page.waitForTimeout(300);
    rec(tag + ' 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | '));
    await ctx.close();
  }
  { const { ctx, page } = await open(b, { role: 'hk', bmode: '' }); await go(page, 'board'); await page.waitForTimeout(400);
    rec('키핑 PC: [타입 보기] 없음(프론트 · 관리 · OWNER만)', await page.evaluate(() => !!document.querySelector('.fpw') && !document.querySelector('[data-fptype]'))); await ctx.close(); }
  await b.close();
  const pass = R.every(Boolean); console.log(pass ? '결과: 통과' : '결과: 실패'); process.exit(pass ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
