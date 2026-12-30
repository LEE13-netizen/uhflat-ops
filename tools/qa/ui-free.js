// 공실 칸 표시 + 예약표 올리기가 다른 칸을 덮지 않는지 시험 (2026-12-04, 테스트 데이터 · 12/2)
//   2026-12-10 객실 판 ①: 칸 글자 = 손님 상태(투숙 중 · 퇴실 · 공실) + 입실 가능 점. 예전 알약("퇴실 → 공실" · "오늘 밤 공실" 글자)은 없앴고,
//   "오늘 밤 공실"은 머리글 단추 · 분류 · 빗금 무늬(bs-vac, 프론트 · 관리) · 객실 상세로 본다.
//   ① 공실 칸: 알약 글자색 ≠ 바탕색(대비 4.5 이상, 주간·야간) · 칸 바탕 ≠ 화면 바탕(빗금) · 비판매(점선·흐림)와 구분
//      "오늘 밤 공실 N실"(동 머리글) = 그날 밤 비는 방(빈 방 + 나가고 들어올 예약 없는 방. 비판매·판매 중지·연장 제외) · 누르면 그 방만 · 360px · 층/건물 배치도 좁은 칸 · 운영 상황판 칸
//   ①-2 만실에 가까운 날(빈 방 0 · 퇴실만 있는 날): 숫자 = 들어올 예약 없는 퇴실 수 · 칸 글자 "퇴실"(빗금) → 퇴실 처리 · 청소 뒤 "공실" + 초록 점(빗금, 손님 들어올 "오늘 입실" 방과 구분)
//   ①-3 "오늘 밤 공실"은 프론트 · 관리 화면에만: 키핑 · 시설 화면은 전과 같다(칸 글자 "퇴실" · 분류 "공실" · 머리글 단추 없음 · 무늬 없음). 공실 알약 대비 수정은 모든 부서
//   ② "확인 필요" 칸 글자가 주황으로 보이는지(같은 CSS 줄에 덮여 먹색이던 것)
//   ③ 올리기 저장: 다른 기기가 방금 저장한 칸(연박 확정 fix:* · 담당)이 내 화면에 오기 전에 예약표를 올려도 서버에서 사라지지 않는다
//      (서버는 맨 위 칸 단위로 합친다 → 시험에서는 같은 규칙의 "서버 사본"을 두고 확인) · 합치기가 없는 저장소는 전처럼 통째 저장
// 시험 파일의 이름·예약번호는 모두 지어낸 값이다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
let XLSX = null; try { XLSX = require(S + '/node_modules/xlsx'); } catch (e) {}
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 260)}`); };
// ---- 시험 자료: 본관 12·13층 일부를 공실로, 비판매(판매불가) 한 실도 공실로(세면 안 됨), 판매 중지 한 실도 공실로(세면 안 됨)
const big = JSON.parse(JSON.stringify(seed));
// 621: 공용 자료에 생긴 퇴실만 · 공실은 여기서 투숙 중으로 — 이 시험은 비는 방을 스스로 정해 센다
const fill = day => { ['main-1511', 'main-1513', 'annex-1409', 'annex-1410'].filter(k => day[k]).forEach(k => { day[k] = { stay: '연박', clean: '재실청소', flags: [] }; }); return day; };
const day = big.roomDays[D].rooms, PM = big.property.main;
const ns = Object.keys(PM.rooms).filter(k => /창고|판매\s*불가/.test(PM.rooms[k].type || ''));
const cand = Object.keys(day).filter(k => /^main-1[23]/.test(k) && !ns.includes(k)).sort();
const freeIds = cand.filter((k, i) => i % 2 === 0), oooId = freeIds[freeIds.length - 1], sellFree = freeIds.filter(k => k !== oooId);
freeIds.concat(ns.slice(0, 1)).forEach(k => { day[k] = { stay: '공실', clean: '', flags: [] }; });
fill(day);
// 613: 어젯밤 묵던 방이 기록 없이 오늘 공실이면 「정비 확인」이 뜬다 — 여기서는 며칠 비어 있던 방으로
Object.keys(big.roomDays).filter(d => d < D).forEach(d => freeIds.concat(ns.slice(0, 1)).forEach(k => { if (big.roomDays[d].rooms) big.roomDays[d].rooms[k] = { stay: '공실', clean: '', flags: [] }; }));
// 건물 배치도는 룸 믹스가 있어야 그린다 → 시험용 룸 믹스(객실 목록 그대로: 층 × 라인)
big.property.mix = { file: '시험 룸 믹스', at: Date.parse(D + 'T08:00:00+09:00'), buildings: PM.buildings.map(bb => { const rs = Object.values(PM.rooms).filter(r => r.b === bb.id), ln = no => +no.slice(-2), fl = no => no.slice(0, -2);
  const lines = [...new Set(rs.map(r => ln(r.no)))].sort((a, c) => a - c).map(n => ({ n, type: 'A', dir: '', wing: '' }));
  const floors = [...new Set(rs.map(r => fl(r.no)))].sort((a, c) => +c - +a).map(f => ({ f, rooms: rs.filter(r => fl(r.no) === f).map(r => ({ no: r.no, line: ln(r.no), code: 'UH', own: 'ours' })) }));
  return { name: bb.name, lines, floors, ops: { UH: { name: '우리' } }, facilities: [] }; }) };
// 화면 안에서 쓰는 색 계산(글자색 · 바탕색 → 대비)
const colorLib = () => { window.__c = { rgb(s) { let m = /rgba?\(([^)]+)\)/.exec(s || ''); if (m) { const a = m[1].split(/[ ,\/]+/).map(Number); return a.length > 3 && a[3] === 0 ? null : a.slice(0, 3); } m = /color\(srgb ([^)]+)\)/.exec(s || ''); return m ? m[1].split(/[ \/]+/).slice(0, 3).map(x => x * 255) : null; },
  lum(c) { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); },
  cr(a, b) { const x = this.lum(a), y = this.lum(b); return Math.round((Math.max(x, y) + .05) / (Math.min(x, y) + .05) * 100) / 100; },
  bgOf(e) { for (let n = e; n; n = n.parentElement) { const c = this.rgb(getComputedStyle(n).backgroundColor); if (c) return c; } return [255, 255, 255]; } }; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const init = ([s, th]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); if (th) localStorage.setItem('opsFrameUi:theme', th); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, typeof s[c] === 'string' ? s[c] : JSON.stringify(s[c])); };
  const open = async (ctx, role, hhmm) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.clock.install({ time: new Date(`${D}T${hhmm}:00+09:00`) }); await p.goto(URL + '#' + role); await p.waitForTimeout(500);
    const nm = { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role]; const k = p.locator('#lock button:visible', { hasText: nm }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
    await p.evaluate(colorLib); return p; };
  const tab = async (p, t) => { await p.evaluate(x => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector('[data-tab="' + x + '"]'); if (e) e.click(); }, t); await p.waitForTimeout(500); };
  const click = async (p, sel) => { await p.evaluate(x => { const e = document.querySelector(x); if (e) e.click(); }, sel); await p.waitForTimeout(350); };
  const tiles = (p, ids = freeIds, nsId = ns[0]) => p.evaluate(([ids, nsId]) => { const C = window.__c, page = C.rgb(getComputedStyle(document.body).backgroundColor);
    const one = e => { const t = e.querySelector('.ts .bsw'), ct = getComputedStyle(t), ce = getComputedStyle(e), tb = C.bgOf(e);
      return { id: e.dataset.room, txt: e.querySelector('.ts').textContent.trim(), cls: e.className, cr: C.cr(C.rgb(ct.color), tb), tileVsPage: C.cr(C.rgb(ce.backgroundColor) || page, page), hatch: /repeating-linear-gradient/.test(ce.backgroundImage), dashed: ce.borderTopStyle === 'dashed', op: +ce.opacity, over: e.querySelector('.ts').scrollWidth > e.querySelector('.ts').clientWidth + 1 }; };
    const q = id => document.querySelector('.rt[data-room="' + id + '"]');
    return { free: ids.map(q).filter(Boolean).map(one), nsFree: [nsId].map(q).filter(Boolean).map(one), vac: document.querySelectorAll('.rt.bs-vac').length, shown: document.querySelectorAll('.rt[data-room]').length,
      chips: [...document.querySelectorAll('.bsec h2 .c.vac')].map(e => ({ t: e.textContent, a: e.getAttribute('aria-label'), pressed: e.getAttribute('aria-pressed'), h: Math.round(e.getBoundingClientRect().height), right: Math.round(e.getBoundingClientRect().right) })),
      cat: (document.querySelector('.cat[data-bf="c-free"]') || {}).textContent || '', bfline: (document.querySelector('.bfline') || {}).textContent || '', pageOver: document.documentElement.scrollWidth - innerWidth, vw: innerWidth }; }, [ids, nsId]);

  // ---------- A. 공실 칸(주간 · 야간 · 360px) ----------
  for (const [nm, vp, th] of [['주간 1366px', { viewport: { width: 1366, height: 900 } }, 'day'], ['야간 1366px', { viewport: { width: 1366, height: 900 } }, 'night'], ['주간 360px', { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'day']]) {
    const ctx = await b.newContext(Object.assign({ timezoneId: 'Asia/Seoul', locale: 'ko-KR' }, vp)); await ctx.addInitScript(init, [big, th]);
    const p = await open(ctx, 'fo', '09:10'); await tab(p, 'board'); await click(p, '[data-rb="main"]');
    let t = await tiles(p);
    rec(`A1 ${nm} 빈 방 칸 글자 "공실"(꼬리표 없음): 글자 대비 4.5 이상 · 넘침 없음`, t.free.length === freeIds.length && t.free.every(x => x.txt === '공실' && / bs-free /.test(' ' + x.cls + ' ') && x.cr >= 4.5 && !x.over), `${t.free.length}칸 · 최소 대비 ${Math.min(...t.free.map(x => x.cr))}`);
    rec(`A2 ${nm} 오늘 밤 비는 칸: 빗금 무늬(bs-vac) · 점선 아님 · 흐리지 않음 · 빗금 칸 수 = 그 방 수`, t.free.every(x => x.hatch && / bs-vac /.test(' ' + x.cls + ' ') && !x.dashed && x.op === 1) && t.vac === freeIds.length, `빗금 ${t.free.filter(x => x.hatch).length}/${t.free.length} · 빗금 칸 전체 ${t.vac}`);
    rec(`A3 ${nm} 비판매 공실: 점선 테두리 + 흐림으로 따로(글자도 보임)`, t.nsFree.length === 1 && t.nsFree[0].dashed && t.nsFree[0].op < 1 && t.nsFree[0].cr >= 4.5 && !/ bs-vac /.test(' ' + t.nsFree[0].cls + ' '), JSON.stringify(t.nsFree.map(x => [x.id, x.dashed, x.op, x.cr])));
    rec(`A4 ${nm} "오늘 밤 공실 ${freeIds.length}실": 비판매 빈 방 1실은 세지 않음 · 분류 "밤 공실"과 같은 수`, t.chips.length === 1 && t.chips[0].t === `오늘 밤 공실 ${freeIds.length}실` && new RegExp('공실\\s*' + freeIds.length + '$').test(t.cat.trim()), `${t.chips.map(x => x.t).join('|')} · 분류 ${t.cat.trim()} · 공실 칸 ${t.free.length} + 비판매 공실 ${t.nsFree.length}`);
    if (nm === '주간 360px') rec('A5 360px: 머리글이 화면을 넘지 않음 · 단추 높이 32 이상 · 가로 넘침 없음', !!t.chips[0] && t.chips[0].right <= t.vw && t.chips[0].h >= 32 && t.pageOver <= 1, t.chips[0] ? `단추 오른쪽 ${t.chips[0].right}/${t.vw} · 높이 ${t.chips[0].h} · 가로 넘침 ${t.pageOver}` : '단추 없음');
    // 한 번 눌러 공실만 → 다시 눌러 전체
    await click(p, '.bsec h2 .c.vac'); const f = await tiles(p);
    await click(p, '.bsec h2 .c.vac'); const g = await tiles(p);
    rec(`A6 ${nm} 누르면 공실만(1번) · 다시 누르면 전체`, f.shown === freeIds.length && /오늘 밤 공실/.test(f.bfline) && !!f.chips[0] && f.chips[0].pressed === 'true' && g.shown > f.shown && !g.bfline, `걸러 보기 ${f.shown}칸 「${f.bfline.slice(0, 30)}」 → 전체 ${g.shown}칸`);
    if (nm !== '야간 1366px') {
      // 좁은 칸(층 배치도 · 건물 배치도): 공실 글자가 바탕과 구분되는가
      await click(p, '[data-bmode="plan"]'); await click(p, '[data-pb="main"]'); await click(p, '[data-pf="12"]');
      const pl = await p.evaluate(() => { const C = window.__c; return [...document.querySelectorAll('g.pr.bs-vac')].map(gq => { const tx = gq.querySelector('text.sy'), r = gq.querySelector('rect.bg'); const fill = C.rgb(getComputedStyle(tx).fill), bg = C.rgb(getComputedStyle(r).fill) || C.bgOf(gq.closest('svg').parentElement); return { t: tx.textContent.trim(), cr: C.cr(fill, bg), over: tx.getBBox().width > r.getBBox().width + 1 }; }); });
      await click(p, '[data-bmode="stack"]'); await click(p, '[data-pb="main"]');
      const sk = await p.evaluate(() => { const C = window.__c; return [...document.querySelectorAll('td.sk.ours.bs-vac')].map(td => { const s = td.querySelector('small'), cs = getComputedStyle(td); return { t: s.textContent, cr: C.cr(C.rgb(getComputedStyle(s).color), C.rgb(cs.backgroundColor) || C.bgOf(td)), over: s.scrollWidth > td.clientWidth + 1 }; }); });
      rec(`A7 ${nm} 층 배치도 · 건물 배치도(좁은 칸): 공실 글자 대비 4.5 이상 · 넘침 없음`, pl.length > 0 && sk.length === freeIds.length && pl.concat(sk).every(x => /공실/.test(x.t) && x.cr >= 4.5 && !x.over), `층(12층) ${pl.length}칸 최소 ${Math.min(...pl.map(x => x.cr))} · 건물 ${sk.length}칸 최소 ${Math.min(...sk.map(x => x.cr))}`);
      await click(p, '[data-bmode="grid"]');
    }
    await ctx.close();
  }
  // 판매 중지(OOO)인 빈 방은 "오늘 밤 공실"에서 빠진다
  {
    const big2 = JSON.parse(JSON.stringify(big)); big2.ooo = { [oooId]: { on: true, why: '시험: 누수 점검', at: Date.parse(D + 'T08:00:00+09:00'), by: '시험' } };   // 판매 중지 기록(화면이 저장하는 모양 그대로)
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, [big2, 'day']);
    const p = await open(ctx, 'mg', '09:10'); await tab(p, 'board'); await click(p, '[data-rb="main"]');
    const t = await tiles(p);
    rec('A8 판매 중지인 빈 방은 "오늘 밤 공실"에서 빠짐', t.chips.length === 1 && t.chips[0].t === `오늘 밤 공실 ${sellFree.length}실` && new RegExp('공실\\s*' + sellFree.length + '$').test(t.cat.trim()), `${t.chips.map(x => x.t).join('|')} · 분류 ${t.cat.trim()} (판매 중지 전 ${freeIds.length}실)`);
    // 운영 상황판 칸(관리자 첫 화면): 공실 글자가 바탕과 구분되는가
    await tab(p, 'ctl');
    const cw = await p.evaluate(() => { const C = window.__c; return [...document.querySelectorAll('.cw-free')].slice(0, 40).map(e => C.cr(C.rgb(getComputedStyle(e).color), C.bgOf(e))); });
    rec('A9 운영 상황판 공실 칸: 글자색 ≠ 바탕색(대비 3 이상 · 큰 숫자 글자)', cw.length > 0 && cw.every(x => x >= 3), `${cw.length}칸 · 최소 대비 ${cw.length ? Math.min(...cw) : '-'}`);
    await ctx.close();
  }

  // ---------- D. 만실에 가까운 날: 빈 방(공실) 0 · 나가고 들어올 예약이 없는 방(퇴실)만 있다 ----------
  {
    const d4 = JSON.parse(JSON.stringify(seed)), dy = fill(d4.roomDays[D].rooms), at0 = Date.parse(D + 'T08:30:00+09:00'), who = { by: '시험', uid: 't', role: 'FO' };
    const oi = b0 => Object.keys(dy).filter(k => k.startsWith(b0 + '-') && dy[k].stay === '퇴실·입실' && !ns.includes(k)).sort();
    const mainOut = oi('main').slice(0, 14), annexOut = oi('annex').slice(0, 9);
    mainOut.concat(annexOut).forEach(k => { dy[k] = Object.assign({}, dy[k], { stay: '퇴실' }); });   // 들어올 예약이 없어진 방
    if (ns[0]) dy[ns[0]] = { stay: '퇴실', clean: '', flags: [] };                                    // 비판매 줄의 퇴실 → 세지 않는다
    const [extId, oooId2, doneId, arrId] = mainOut;                                                  // 연장 · 판매 중지 · 입실 가능 · (나중에) 직접 추가 예약
    d4.roomSvc = { [D + '__' + extId]: { date: D, roomId: extId, ext: Object.assign({ at: at0 }, who) },
      [D + '__' + doneId]: { date: D, roomId: doneId, co: Object.assign({ at: at0 }, who), done: Object.assign({ at: at0 + 6e5, small: 0, large: 0 }, who, { role: 'HK' }), hkAck: Object.assign({ at: at0 }, who) } };
    d4.ooo = { [oooId2]: { on: true, why: '시험: 점검', at: at0, by: '시험' } };
    const wantMain = mainOut.length - 2, hadFree = Object.values(dy).filter(x => x.stay === '공실').length;
    for (const [nm, vp] of [['1366px', { viewport: { width: 1366, height: 900 } }], ['360px', { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }]]) {
      const ctx = await b.newContext(Object.assign({ timezoneId: 'Asia/Seoul', locale: 'ko-KR' }, vp)); await ctx.addInitScript(init, [d4, 'day']);
      const p = await open(ctx, 'fo', '09:10'); await tab(p, 'board'); await click(p, '[data-rb="main"]');
      const look = () => p.evaluate(() => { const C = window.__c; const one = e => { const t = e.querySelector('.ts'), w = t.querySelector('.bsw'), ce = getComputedStyle(e), d = t.querySelector('.bsd');
          return { id: e.dataset.room, txt: t.textContent.trim(), w: w ? w.textContent : '', tag: (t.querySelector('.bst') || {}).textContent || '', dot: d ? (d.classList.contains('ok') ? 'ok' : 'no') : '', cls: e.className, cr: w ? C.cr(C.rgb(getComputedStyle(w).color), C.bgOf(e)) : 0, hatch: /repeating-linear-gradient/.test(ce.backgroundImage), over: t.scrollWidth > t.clientWidth + 1 }; };
        return { vac: [...document.querySelectorAll('.rt.bs-vac')].map(one), by: Object.fromEntries([...document.querySelectorAll('.rt[data-room]')].map(e => [e.dataset.room, one(e)])), shown: document.querySelectorAll('.rt[data-room]').length,
          chips: [...document.querySelectorAll('.bsec h2 .c.vac')].map(e => ({ t: e.textContent, right: Math.round(e.getBoundingClientRect().right), h: Math.round(e.getBoundingClientRect().height) })), cat: ((document.querySelector('.cat[data-bf="c-free"]') || {}).textContent || '').trim(), outCat: ((document.querySelector('.cat[data-bf="c-out"]') || {}).textContent || '').trim(), pageOver: document.documentElement.scrollWidth - innerWidth, vw: innerWidth }; });
      let t = await look();
      rec(`D1 ${nm} 빈 방 0 · 퇴실만 있는 날: "오늘 밤 공실 ${wantMain}실" = 들어올 예약 없는 퇴실 수(연장 1 · 판매 중지 1 · 비판매 1 제외)`, hadFree === 0 && t.chips.length === 1 && t.chips[0].t === `오늘 밤 공실 ${wantMain}실` && new RegExp('공실\\s*' + wantMain + '$').test(t.cat) && t.vac.length === wantMain && t.chips[0].right <= t.vw && t.pageOver <= 1, `${t.chips.map(x => x.t).join('|')} · 분류 「${t.cat}」 · 표시 칸 ${t.vac.length} · 자료의 공실 ${hadFree}`);
      const pre = t.vac.filter(x => x.id !== doneId), dn = t.by[doneId], oiDone = t.by[extId], wait = Object.values(t.by).find(x => x.tag === '입실 대기');
      // 2026-12-13 대표 결정 "가": 퇴실 처리 전이라도 청소 · 인스펙 전이면 정비 필요(빨강) · 같은 날 대표 "퇴실 o 은 진짜 아닌거같아" → 퇴실 칸은 동그라미 없음
      rec(`D2 ${nm} 퇴실 처리 전 칸: 글자 "퇴실" · 빗금(오늘 밤 비는 방) · 정비 필요(빨강) · 동그라미 없음 · 대비 4.5 이상 · 넘침 없음`, pre.length === wantMain - 1 && pre.every(x => x.w === '퇴실' && !x.tag && x.dot === '' && / bs-fix /.test(' ' + x.cls + ' ') && x.hatch && x.cr >= 4.5 && !x.over), `${pre.length}칸 · 최소 대비 ${Math.min(...pre.map(x => x.cr))} · 「${(pre[0] || {}).txt}」`);
      rec(`D3 ${nm} 퇴실 처리 · 청소 끝난 뒤: 글자 "공실" + 초록 점(입실 가능) + 빗금 · 손님 들어올 방("입실 대기" 꼬리표)은 빗금 없음`, dn && dn.w === '공실' && dn.dot === 'ok' && dn.hatch && / bs-free /.test(' ' + dn.cls + ' ') && dn.cr >= 4.5 && !dn.over && (!wait || !wait.hatch), `완료 칸 「${dn && dn.txt}」 점 ${dn && dn.dot} 빗금 ${dn && dn.hatch} 「${dn && dn.cls}」 대비 ${dn && dn.cr} · 오늘 입실 칸 ${wait ? wait.id + ' 빗금 ' + wait.hatch : '없음'}`);
      rec(`D4 ${nm} 빠지는 방: 연장(하루 더) · 판매 중지 · 비판매 줄의 퇴실은 빗금도 숫자도 아님`, [extId, oooId2, ns[0]].filter(Boolean).every(k => t.by[k] && !/bs-vac/.test(t.by[k].cls)), [extId, oooId2, ns[0]].filter(Boolean).map(k => k + ' 「' + (t.by[k] || {}).txt + '」').join(' · '));
      await click(p, '.bsec h2 .c.vac'); const f = await look(); await click(p, '.bsec h2 .c.vac');
      rec(`D5 ${nm} 누르면 그 방만(1번)`, f.shown === wantMain && f.vac.length === wantMain, `걸러 보기 ${f.shown}칸`);
      if (nm === '1366px') {
        // 신관도 같은 규칙 · 전체 보기에서는 동마다 따로
        await click(p, '[data-rb="annex"]'); const a = await look();
        rec('D6 신관: 같은 규칙으로 따로 셈', a.chips.length === 1 && a.chips[0].t === `오늘 밤 공실 ${annexOut.length}실` && a.vac.length === annexOut.length, a.chips.map(x => x.t).join('|'));
        await click(p, '[data-rb="main"]');
        // 좁은 칸(건물 배치도)에서는 "퇴실" / 퇴실 처리 뒤 "공실"(빗금은 둘 다)
        await p.evaluate(mix => { const k = 'opsFrame:v1:property', o = JSON.parse(localStorage.getItem(k)); o.mix = mix; localStorage.setItem(k, JSON.stringify(o)); }, big.property.mix);
        await p.reload(); await p.waitForTimeout(700); { const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); } await p.waitForTimeout(500); await p.evaluate(colorLib);
        await tab(p, 'board'); await click(p, '[data-rb="main"]'); await click(p, '[data-bmode="stack"]'); await click(p, '[data-pb="main"]');
        const sk = await p.evaluate(() => [...document.querySelectorAll('td.sk.ours.bs-vac')].map(td => ({ id: td.dataset.room, t: td.querySelector('small').textContent, over: td.querySelector('small').scrollWidth > td.clientWidth + 1, ti: td.title })));
        rec('D7 건물 배치도(좁은 칸): 빗금 칸 = 그 방 수 · 글자 "퇴실" / 퇴실 처리 뒤 "공실" · 넘침 없음 · 설명 글에 "오늘 밤 공실"', sk.length === wantMain && sk.every(x => !x.over && /오늘 밤 공실/.test(x.ti) && (x.id === doneId ? x.t === '공실' : x.t === '퇴실')), `${sk.length}칸 · 예 「${(sk.find(x => x.id !== doneId) || {}).t}」 · 완료 「${(sk.find(x => x.id === doneId) || {}).t}」`);
        await click(p, '[data-bmode="grid"]');
        // 객실 상세: "오늘 밤 공실 · 들어올 예약 없음"
        await p.evaluate(id => document.querySelector('.rt[data-room="' + id + '"]').click(), arrId); await p.waitForTimeout(350);
        const rs = await p.evaluate(() => (document.querySelector('#dlgBody .rs') || {}).textContent || '');
        rec('D8 객실 상세: "퇴실" 옆에 "오늘 밤 공실 · 들어올 예약 없음"', /퇴실/.test(rs) && /오늘 밤 공실 · 들어올 예약 없음/.test(rs), rs.slice(0, 60));
        await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
        // 재업로드 · 직접 추가로 그 방에 입실이 생기면(퇴실·입실) 바로 빠진다 / 연장을 기록하면 빠진다
        await p.evaluate(async ([d, id]) => { const S = window.OPS.Store, C = window.OPS.COL, cur = await S.get(C.roomDays, d); const rooms = Object.assign({}, cur.rooms); rooms[id] = Object.assign({}, rooms[id], { stay: '퇴실·입실' }); const doc = Object.assign({}, cur, { rooms }); delete doc.id; await S.set(C.roomDays, d, doc); }, [D, arrId]);
        await p.waitForTimeout(900); const u = await look();
        rec('D9 그 방에 입실 예약이 생기면 바로 빠짐(숫자 1 줄고 빗금 없음 · 글자 "퇴실")', u.chips[0] && u.chips[0].t === `오늘 밤 공실 ${wantMain - 1}실` && !/bs-vac/.test(u.by[arrId].cls) && u.by[arrId].w === '퇴실', `${u.chips.map(x => x.t).join('|')} · ${arrId} 「${u.by[arrId].txt}」`);
        const ext2 = mainOut[4];
        await p.evaluate(async ([d, id]) => { const O = window.OPS; await O.Store.set(O.COL.roomSvc, d + '__' + id, { date: d, roomId: id, ext: { at: Date.now(), by: '시험', uid: 't', role: 'FO' } }); }, [D, ext2]);
        await p.waitForTimeout(900); const v = await look();
        rec('D10 연장(하루 더)을 기록하면 빠짐', v.chips[0] && v.chips[0].t === `오늘 밤 공실 ${wantMain - 2}실` && !/bs-vac/.test(v.by[ext2].cls) && v.by[ext2].w === '투숙 중', `${v.chips.map(x => x.t).join('|')} · ${ext2} 「${v.by[ext2].txt}」`);
      }
      await ctx.close();
    }
    // ---------- E. "오늘 밤 공실"은 프론트 · 관리 화면에만 — 키핑 · 시설 화면은 전과 같다 ----------
    const d5 = JSON.parse(JSON.stringify(d4)); d5.property.mix = big.property.mix;
    const peek = p => p.evaluate(([one, done]) => { const tx = id => { const e = document.querySelector('.rt[data-room="' + id + '"]'); return e ? e.querySelector('.ts').textContent.trim() + '|' + e.className : ''; };
      return { vac: document.querySelectorAll('.bs-vac').length, chips: document.querySelectorAll('.bsec h2 .c.vac').length, words: [...document.querySelectorAll('.rt[data-room] .ts')].filter(e => /밤 공실/.test(e.textContent)).length,
        cat: ((document.querySelector('.cat[data-bf="c-free"]') || {}).textContent || '').replace(/\s+/g, ' ').trim(), one: tx(one), done: tx(done), n: document.querySelectorAll('.rt[data-room]').length }; }, [arrId, doneId]);
    for (const [role, nm] of [['hk', '키핑'], ['fm', '시설']]) {
      const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, [d5, 'day']);
      const p = await open(ctx, role, '09:10'); await tab(p, 'board'); await click(p, '[data-rb="main"]');
      const t = await peek(p);
      rec(`E1 ${nm} 화면: "밤 공실" 글자 0 · 머리글 단추 0 · 빗금 0 · 칸 글자는 손님 상태 그대로(퇴실 처리 전 "퇴실", 뒤 "공실")`, t.n > 50 && t.vac === 0 && t.chips === 0 && t.words === 0 && /^퇴실\|/.test(t.one) && /^공실\|/.test(t.done) && /^공실 0$/.test(t.cat), `칸 ${t.n} · 무늬 ${t.vac} · 단추 ${t.chips} · 공실 글자 ${t.words} · 분류 「${t.cat}」 · 「${t.one.split('|')[0]}」 · 완료 칸 「${t.done.split('|')[0]}」`);
      await click(p, '[data-bmode="stack"]'); await click(p, '[data-pb="main"]');
      const sk = await p.evaluate(() => ({ n: document.querySelectorAll('td.sk.ours').length, bad: [...document.querySelectorAll('td.sk.ours')].filter(td => /bs-vac/.test(td.className) || /밤 공실/.test(td.title)).length }));
      await click(p, '[data-bmode="plan"]'); await click(p, '[data-pb="main"]'); await click(p, '[data-pf="11"]');
      const pl = await p.evaluate(() => ({ n: document.querySelectorAll('g.pr').length, bad: [...document.querySelectorAll('g.pr')].filter(g => /bs-vac/.test(g.getAttribute('class')) || /밤 공실/.test(g.getAttribute('aria-label') || '')).length }));
      await click(p, '[data-bmode="grid"]');
      await p.evaluate(id => document.querySelector('.rt[data-room="' + id + '"]').click(), arrId); await p.waitForTimeout(350);
      const rs = await p.evaluate(() => (document.querySelector('#dlgBody .rs') || {}).textContent || '');
      rec(`E2 ${nm} 화면: 건물 배치도 · 층 배치도 · 객실 상세에도 "오늘 밤 공실" 표시 없음`, sk.n > 50 && sk.bad === 0 && pl.n > 0 && pl.bad === 0 && /퇴실/.test(rs) && !/공실/.test(rs), `건물 ${sk.n}칸 중 ${sk.bad} · 층 ${pl.n}칸 중 ${pl.bad} · 상세 「${rs.slice(0, 30)}」`);
      await ctx.close();
    }
    {
      // 관리 화면은 프론트와 같다
      const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, [d5, 'day']);
      const p = await open(ctx, 'mg', '09:10'); await tab(p, 'board'); await click(p, '[data-rb="main"]');
      const t = await peek(p), chip = await p.evaluate(() => (document.querySelector('.bsec h2 .c.vac') || {}).textContent || '');
      rec('E3 관리 화면: 프론트와 같이 보임(머리글 단추 · 칸 글자 · 분류 "밤 공실")', chip === `오늘 밤 공실 ${wantMain}실` && t.vac >= wantMain && /^퇴실\|.* bs-vac /.test(t.one + ' ') && /^공실\|.* bs-vac /.test(t.done + ' ') && new RegExp('^밤 공실 ' + wantMain + '$').test(t.cat), `${chip} · 분류 「${t.cat}」 · 「${t.one.split('|')[0]}」 · 완료 칸 「${t.done.split('|')[0]}」`);
      await ctx.close();
    }
    {
      // 진짜 빈 방(공실)이 있는 날의 키핑 화면: 공실 알약 대비 수정은 그대로(표시 오류 수정) · 머리글 단추 없음 · 분류 이름 "공실"
      const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, [big, 'day']);
      const p = await open(ctx, 'hk', '09:10'); await tab(p, 'board'); await click(p, '[data-rb="main"]');
      const t = await tiles(p);
      rec('E4 키핑 화면의 빈 방(공실) 칸: 글자 "공실" · 대비 4.5 이상 · 빗금 없음(오늘 밤 공실은 프론트 · 관리만) · 머리글 단추 없음 · 분류 "공실"(전과 같은 셈)', t.free.length === freeIds.length && t.free.every(x => x.txt === '공실' && x.cr >= 4.5 && !x.hatch) && t.vac === 0 && t.chips.length === 0 && new RegExp('^공실\\s*' + (freeIds.length + 1) + '$').test(t.cat.trim()), `${t.free.length}칸 최소 대비 ${Math.min(...t.free.map(x => x.cr))} · 단추 ${t.chips.length} · 분류 「${t.cat.trim()}」`);
      await ctx.close();
    }
    // 키핑 화면: 청소 순서 · 목록은 그대로(나간 뒤 비는 방도 퇴실 청소 목록에 있다)
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, [d4, 'day']);
    const p = await open(ctx, 'hk', '09:10'); await tab(p, 'svc');
    const hk = await p.evaluate(ids => { const txt = document.querySelector('#view') ? document.querySelector('#view').textContent : document.body.textContent; return ids.map(id => txt.includes(id.split('-')[1])); }, mainOut.filter(k => k !== extId).slice(0, 5));
    rec('D11 키핑 화면: 나간 뒤 비는 방도 퇴실 청소 목록에 그대로 있음', hk.length > 0 && hk.every(Boolean), hk.join(','));
    await ctx.close();
  }

  // ---------- B·C. 예약표 올리기(가짜 파일) ----------
  if (!XLSX) { console.log('[NOTE] B·C 건너뜀 — 엑셀 도구(xlsx)를 설치하지 못해 가짜 예약표를 만들 수 없음'); }
  else {
    const D0 = '2026-11-20', N = 30, C0 = 10, serial = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
    const book = (rooms, cells) => { const ws = {}, merges = []; const set = (r, c, cell) => { ws[XLSX.utils.encode_cell({ r, c })] = cell; };
      set(3, 3, { t: 's', v: '호수' }); set(3, 1, { t: 's', v: '객실명' }); for (let i = 0; i < N; i++) set(3, C0 + i, { t: 'n', v: serial(D0) + i });
      const row = {}; rooms.forEach((no, i) => { row[no] = 5 + i; set(5 + i, 3, { t: 's', v: no }); });
      cells.forEach(([no, d, n, cm]) => { const r = row[no], c = C0 + serial(d) - serial(D0); const x = { t: 'n', v: 100000 }; if (cm) x.c = [{ a: 'test', t: cm }]; set(r, c, x); if (n > 1) merges.push({ s: { r, c }, e: { r, c: c + n - 1 } }); });
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: 5 + rooms.length, c: C0 + N } }); ws['!merges'] = merges;
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '2026(본관)'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
    const cm = (nm, no, ext) => `부킹닷컴 - 시험\n${nm}\n예약 번호\n${no}${ext ? '\n연장' : ''}`;
    const FILE = { name: '예약표_저장_시험.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: book(['1215', '1216', '1217'], [
      ['1215', '2026-11-28', 4, cm('KIM ALPHA', '4100000001')], ['1215', D, 3, cm('LEE BRAVO', '4100000002', 1)],        // 성함 다른 연장 → 확인 필요
      ['1216', '2026-11-29', 3, cm('PARK CHARLIE', '4100000003')], ['1216', D, 2, cm('CHOI DELTA', '4100000004', 1)],   // 〃
      ['1217', '2026-11-29', 6, cm('JUNG ECHO', '4100000005')] ]) };
    const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' }); await ctx.addInitScript(init, [seed, 'day']); await require('./ui-common.js').localLibs(ctx);
    const p = await open(ctx, 'fo', '09:00');
    // "서버 사본": 통째 저장(set)은 문서를 바꿔 끼우고, 합치기(merge)는 맨 위 칸만 덮는다 — 운영 DB(ops_merge)와 같은 규칙
    await p.evaluate(() => { const B = window.OPS.Store.backend, srv = window.__srv = {}, calls = window.__calls = [];
      const all = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'); Object.keys(all).forEach(k => { srv[k] = all[k]; });
      const oset = B.set.bind(B), omerge = B.merge.bind(B); window.__omerge = omerge;
      B.set = async (c, id, d) => { if (c === 'roomDays') { srv[id] = JSON.parse(JSON.stringify(d)); calls.push('set:' + id); } return oset(c, id, d); };
      B.merge = async (c, id, pt) => { if (c === 'roomDays') { srv[id] = Object.assign({}, srv[id] || {}, JSON.parse(JSON.stringify(pt))); calls.push('merge:' + id + ':' + Object.keys(pt).sort().join(',')); } return omerge(c, id, pt); }; });
    const upload = async () => { await tab(p, 'svc'); await p.evaluate(() => { window.__calls.length = 0; }); await require('./ui-common.js').resvUpload(p, [FILE]); const t0 = Date.now(); while (Date.now() - t0 < 8000) { if (await p.evaluate(() => window.__calls.length >= 2)) break; await p.waitForTimeout(80); } await p.waitForTimeout(700); };
    const srv = () => p.evaluate(d => window.__srv[d] || {}, D);
    await upload(); await tab(p, 'board');
    // B. "확인 필요" 칸 글자색
    const ask = await p.evaluate(() => { const C = window.__c, e = document.querySelector('.rt.st-ask[data-room="main-1215"]'); if (!e) return null; const t = e.querySelector('.ts .bst.ask'); if (!t) return { txt: e.querySelector('.ts').textContent }; const ink = C.rgb(getComputedStyle(document.body).color), col = C.rgb(getComputedStyle(t).color);
      return { txt: t.textContent, col, ink, bd: C.rgb(getComputedStyle(t).borderTopColor), cr: C.cr(col, C.bgOf(e)), w: getComputedStyle(t).fontWeight }; });
    rec('B1 "확인 필요" 꼬리표: 글자 · 테두리가 먹색과 다른 색(주황) · 굵게 · 바탕 대비 3 이상', ask && ask.txt === '확인 필요' && String(ask.col) !== String(ask.ink) && String(ask.bd) === String(ask.col) && +ask.w >= 600 && ask.cr >= 3, JSON.stringify(ask));
    // C. 올리기 저장
    let c1 = await p.evaluate(() => window.__calls.slice());
    rec('C1 예약표 올리기 = 바뀐 칸만 저장(date · rooms · src) · 통째 저장 없음', c1.filter(x => /^merge:/.test(x)).length === 2 && c1.every(x => /^merge:[\d-]+:date,rooms,src$/.test(x)), c1.join(' | '));
    // 다른 기기가 방금 저장한 칸(이 화면에는 아직 안 옴): 1216 연박 확정 + 담당
    await p.evaluate(d => { window.__srv[d]['fix:main-1216'] = { v: 'stay', at: 1, by: '다른 기기', uid: 'u2', role: 'FO' }; window.__srv[d].assign = { 'main-1217': '시험담당' }; }, D);
    await upload();
    let s2 = await srv();
    rec('C2 다른 기기가 방금 저장한 연박 확정(fix) · 담당 칸이 올린 뒤에도 서버에 남음', s2['fix:main-1216'] && s2['fix:main-1216'].v === 'stay' && s2.assign && s2.assign['main-1217'] === '시험담당' && s2.rooms && s2.rooms['main-1215'] && s2.src.reservation.file === FILE.name, `fix ${JSON.stringify(s2['fix:main-1216'] || null)} · 담당 ${JSON.stringify(s2.assign || null)} · 객실 ${Object.keys(s2.rooms || {}).length}`);
    // 이 화면에서 누른 확정도 다시 올린 뒤 그대로(화면 · 서버)
    await tab(p, 'board'); await p.evaluate(() => document.querySelector('.rt[data-room="main-1215"]').click()); await p.waitForTimeout(350);
    await p.evaluate(() => { const e = document.querySelector('#dlgBody .askbox [data-stayfix="out"]'); if (e) e.click(); }); await p.waitForTimeout(700);
    await upload(); await tab(p, 'board'); s2 = await srv();
    const t15 = await p.evaluate(() => { const e = document.querySelector('.rt[data-room="main-1215"]'); return e ? e.querySelector('.ts').textContent + '/' + e.className : ''; });
    rec('C3 내가 확정한 "실제 퇴실"도 다시 올린 뒤 서버 · 화면에 그대로', s2['fix:main-1215'] && s2['fix:main-1215'].v === 'out' && s2['fix:main-1216'] && /^퇴실\//.test(t15) && / bs-out( |$)/.test(t15) && !/st-ask/.test(t15), `fix1215 ${JSON.stringify((s2['fix:main-1215'] || {}).v)} · fix1216 ${JSON.stringify((s2['fix:main-1216'] || {}).v)} · 칸 ${t15.slice(0, 40)}`);
    // 합치기가 없는 저장소(예전 방식)는 통째 저장으로 계속 동작
    await p.evaluate(() => { delete window.OPS.Store.backend.merge; });
    await tab(p, 'svc'); await p.evaluate(() => { window.__calls.length = 0; }); await require('./ui-common.js').resvUpload(p, [FILE]); await p.waitForTimeout(2500);
    c1 = await p.evaluate(() => window.__calls.slice()); s2 = await srv();
    rec('C4 합치기가 없는 저장소: 전처럼 통째 저장(올리기는 계속 됨)', c1.length === 2 && c1.every(x => /^set:/.test(x)) && s2.rooms && s2.rooms['main-1215'], c1.join(' | '));
    await ctx.close();
  }
  rec('Z 화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
