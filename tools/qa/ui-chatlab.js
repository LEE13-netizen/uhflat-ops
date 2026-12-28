// 2026-12-19 대표 지시(원문 "그 채팅방에서 , dlv 는 무엇인지 명확하지않은데 / 각 부서 이름 옆 아이콘 넣어주고 + 계정 아이디 이름만 넣어줘도 좋을듯 / 오토 자동저장된건 너무 채팅방을 가려서 차지하니 처리해주고")
//   ① 꼬리표 = 한국어 업무 이름(불출 · 하자 · 분실물 · 인수인계 · 요청 · 청소 · 자동), 영어 약어 없음
//   ② 보낸 사람 줄 = [부서 아이콘] 부서 · 계정 이름(동 없음)
//   ③ (2026-12-19 결정 363 = 가로 바뀜) 커맨드 센터 업무 흐름 = 사람 글만(자동 글 0) · 자동 글 7건은 「자동 기록」 칸(새것 위) — PC 열림 · 휴대폰 닫힘이 처음,
//      [자동 기록 n] 1번으로 열고 닫음 · 이 기기에 기억 · 새 자동 글은 칸에만(흐름 높이 그대로). 떠 있는 창의 "자동 기록 n건 ▸" 접기(#632)는 코드 그대로
//   ④ 휴대폰 360px 넘침 0 · 꼬리표 · [자동 기록] 단추 대비 4.5 · 단추 44px
//   ⑤ (363 2단계) 상태 띠 = 진행 중 · 확인 필요 · 기한 지남 · 오늘 완료(진행 중 1) · 업무 글 = 카드(종류 띠 · 호수 크게 1713 · 1405) · [진행 중] 1번 = 그 업무만 · 다시 누르면 전체 · 대비 · 44px
const { open, chromium, go } = require('./ui-common.js');
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const at = n => new Date(Date.UTC(2026, 11, 2, 0, n)).toISOString();
const ROWS = [
  { id: 20, at: at(1), uid: 'u-fo1', name: '시험프론트', dept: 'FO', kind: 'user', body: '1713 생수 3병 부탁해요', rooms: ['main-1713'], bld: 'main', mention_uids: [], mention_depts: ['HK'], ref_col: 'deliveries', ref_id: 'qa-d1', parse: { kind: 'deliv', rid: 'main-1713', room: '1713', b: 'main', items: [{ id: 'water', qty: 3 }] } },
  { id: 21, at: at(2), uid: 'u-hk1', name: '시험메이드', dept: 'HK', kind: 'user', body: '1405 샤워기 물이 새요', rooms: ['annex-1405'], bld: 'annex', mention_uids: [], mention_depts: [], parse: { kind: 'defect', rid: 'annex-1405', room: '1405', b: 'annex' } },
  { id: 22, at: at(3), uid: 'u-fm1', name: '시험시설', dept: 'FM', kind: 'user', body: '확인했습니다', rooms: [], bld: 'common', mention_uids: [], mention_depts: [] }
].concat([23, 24, 25, 26, 27, 28, 29].map((id, i) => ({ id, at: at(4 + i), uid: null, name: null, dept: null, kind: 'auto', body: '▶ 12' + (10 + i) + ' 청소 시작 · 시험메이드', rooms: [], bld: 'main', mention_uids: [], mention_depts: [] })));
async function boot(b, auth, opt) {
  opt = opt || {};
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : 'fo', mobile: !!opt.mobile });
  await page.evaluate(([auth, rows, opt]) => {
    window.__state = { 'qa-d1': 'doing' };   // 363 2단계: 불출 1건 진행 중(상태 띠 시험)
    window.__calls = []; window.__rows = rows.map(r => Object.assign({ lang: null, tr: null, parse: null, photos: [], deleted_at: null }, r)); window.__ch = null; window.__fail = 0;
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: [auth.dept || 'FO'] }, auth);   // allowed = 실제 로그인과 같게(메뉴 그리기에 필요)
    const q = tbl => { const st = { tbl, f: [], ord: null, lim: null };
      const api = { select() { return api; }, order(c, o) { st.ord = o && o.ascending; return api; }, limit(n) { st.lim = n; return api; },
        lt(c, v) { st.f.push(r => r[c] < v); return api; }, gte(c, v) { st.f.push(r => r[c] >= v); return api; }, gt(c, v) { st.f.push(r => r[c] > v); return api; }, eq(c, v) { st.f.push(r => r[c] === v); return api; }, is(c, v) { st.f.push(r => (r[c] == null ? null : r[c]) === v); return api; }, in(c, v) { st.f.push(r => v.includes(r[c])); return api; },
        maybeSingle() { return run().then(x => ({ data: x.data[0] || null, error: x.error })); }, then(res, rej) { return run().then(res, rej); } };
      const run = async () => {
        if (opt.missing && tbl === 'chat_msgs') return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.chat_msgs'" } };
        if (tbl === 'ops_docs') return { data: [{ data: JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {} }], error: null };   // 해석 재료(객실 목록)
        if (tbl === 'chat_dict') return { data: [], error: null };
        if (tbl === 'chat_pins') { if (opt.noPins) return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.chat_pins'" } }; return { data: (window.__pins || []).filter(r => st.f.every(f => f(r))), error: null }; }
        if (tbl === 'chat_reads') return { data: [{ last_id: opt.read || 0 }].filter(() => st.f.length), error: null };
        if (tbl === 'profiles') return { data: [{ user_id: 'u-me', name: '시험' }, { user_id: 'u-hkh', name: '시험키핑장', title: '부서장' }, { user_id: 'u-fo1', name: '시험프론트' }], error: null };
        let L = window.__rows.filter(r => st.f.every(f => f(r))).sort((a, b) => st.ord ? a.id - b.id : b.id - a.id);
        if (st.lim) L = L.slice(0, st.lim);
        return { data: L.map(r => Object.assign({}, r)), error: null };
      };
      return api; };
    OPS.SB = {
      from: q,
      rpc: async (fn, args) => {
        window.__calls.push([fn, JSON.parse(JSON.stringify(args))]);
        if (fn === 'chat_send') {
          if (window.__fail > 0) { window.__fail--; return { data: null, error: { code: '08006', message: 'Failed to fetch' } }; }
          const dup = window.__rows.find(r => r.client_id === args.p_client_id);
          if (dup) return { data: { id: dup.id, dup: true }, error: null };
          const id = Math.max(...window.__rows.map(r => r.id)) + 1;
          window.__rows.push({ id, at: new Date().toISOString(), uid: OPS.Auth.uid, name: OPS.Auth.name, dept: OPS.Auth.dept, kind: 'user', body: args.p_body.trim(), rooms: [], bld: 'common', mention_uids: args.p_mentions || [], mention_depts: [], client_id: args.p_client_id, lang: null, tr: null, parse: args.p_parse || null, photos: [], deleted_at: null, ref_col: null, ref_id: null });
          return { data: { id, dup: false }, error: null };
        }
        if (fn === 'chat_read') return { data: args.p_last, error: null };
        if (fn === 'audit_mine') { const L = window.__aud || []; const r = L.filter(x => (!args.p.doc_id || x.doc_id === args.p.doc_id)).slice(-1); return { data: { rows: r }, error: null }; }
        if (fn === 'audit_undo') { const x = (window.__aud || []).find(y => y.id === args.p_id); if (!x) return { data: null, error: { code: 'x', message: '없음' } };
          if (!args.p_confirm) return { data: { method: 'restore', note: '시험' }, error: null };
          const [dt, rid] = x.doc_id.split('__'), cur = await OPS.Store.get('roomSvc', x.doc_id); await OPS.Svc.clearReply(dt, rid, cur, { name: 'qa', uid: 'u-me', role: 'FO' }); x.undone = true; /* 서버가 되돌린 것처럼(시험: 넣기 전 값이 없음) */ x.can = false; return { data: { ok: true }, error: null }; }
        if (fn === 'chat_pin') { window.__pins = window.__pins || []; const p = window.__pins.find(x => x.msg_id === args.p_id);
          if (args.p_on) { if (p) p.off_at = null; else window.__pins.push({ msg_id: args.p_id, by_name: OPS.Auth.name, at: new Date().toISOString(), off_at: null }); } else if (p) p.off_at = new Date().toISOString();
          return { data: { id: args.p_id, on: !!args.p_on }, error: null }; }
        if (fn === 'chat_parse_edit') { const r = window.__rows.find(x => x.id === args.p_id); r.parse = args.p_parse; return { data: { id: r.id }, error: null }; }
        if (fn === 'chat_need') return { data: (window.__need || []).filter(n => { const r = window.__rows.find(x => x.id === n.id); return r && !r.ref_id; }), error: null };   // 서버 0076처럼 기록에 연결된 글은 빠짐
        if (fn === 'chat_link') { const r = window.__rows.find(x => x.id === args.p_id); r.ref_col = args.p_col; r.ref_id = args.p_ref; return { data: { id: r.id }, error: null }; }
        if (fn === 'chat_ref_status') return { data: window.__rows.filter(r => args.p_ids.includes(r.id) && r.ref_id).map(r => ({ id: r.id, col: r.ref_col, ref: r.ref_id, state: (window.__state || {})[r.ref_id] || (() => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:' + r.ref_col) || '{}')[r.ref_id] || {}; return r.ref_col === 'lostFound' ? (d.seen ? 'done' : 'open') : r.ref_col === 'deliveries' ? (d.cancel ? 'cancel' : d.fail ? 'fail' : d.done ? 'done' : d.go ? 'doing' : 'open') : /완료/.test(d.status || '') ? 'done' : 'open'; })(), gone: false })), error: null };   // 기록 상태 = 이 기기 저장소(서버 0076과 같은 판정)
        if (fn === 'chat_delete') { const r = window.__rows.find(x => x.id === args.p_id); r.body = ''; r.deleted_at = new Date().toISOString(); return { data: { id: r.id }, error: null }; }
        return { data: null, error: { code: 'x', message: 'no' } };
      },
      channel() { const c = { h: {}, on(ev, f, cb) { c.h[f.event] = cb; return c; }, subscribe(cb) { (window.__chs = window.__chs || []).push(c); window.__ch = c; setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }
    };
  }, [auth, ROWS, opt]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/chat.css' }); await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/ops-board.css' });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  }
  await page.evaluate(async () => { await window.OPS_CHAT.mount(); OPS.Chat.all(true); });   /* 588: 모든 글을 「자세히」로 — 평소 모양은 ui-chat-quiet */
  await page.waitForTimeout(500);
  return { ctx, page, log };
}

const lum = c => { const m = String(c).match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const bgOf = el => { let e = el; while (e) { const c = getComputedStyle(e).backgroundColor; if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; e = e.parentElement; } return 'rgb(255, 255, 255)'; };
async function look(page) {
  return page.evaluate(src => {
    const bgOf = new Function('return ' + src)();
    const P = document.getElementById('chatPane');
    const labs = [...P.querySelectorAll('.chlab')].filter(e => e.offsetParent).map(e => e.textContent.trim());
    const who = [...P.querySelectorAll('.chmsg .who')].map(w => ({ t: w.textContent.replace(/\s+/g, ' ').trim(), ico: !!w.querySelector('.chdi svg') }));
    const b = P.querySelector('.chautot'), rail = document.getElementById('chatAuto');
    const feedAuto = [...document.getElementById('chatFeed').querySelectorAll('.chsys, .chsysg')].length;
    const railRows = rail && !rail.hidden ? [...rail.querySelectorAll('.chau')].filter(e => e.offsetParent).map(e => e.textContent.replace(/\s+/g, ' ').trim()) : [];
    const human = [...P.querySelectorAll('.chmsg')].filter(e => e.offsetParent).length;
    const col = e => ({ fg: getComputedStyle(e).color, bg: bgOf(e) });
    const pane = P.getBoundingClientRect();
    const over = [...P.querySelectorAll('.chautot, .chlab, .who, .chau')].filter(e => e.offsetParent).filter(e => { const r = e.getBoundingClientRect(); return r.right > pane.right + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible'; }).length;
    return { labs, who, bTxt: b ? b.textContent.replace(/\s+/g, ' ').trim() : '', exp: b ? b.getAttribute('aria-expanded') : '', railOpen: !!rail && !rail.hidden, railRows, feedAuto, human, bh: b ? b.getBoundingClientRect().height : 0, mem: localStorage.getItem('opsFrameUi:ccauto'),
      cB: b ? col(b) : null, cL: [...P.querySelectorAll('.chlab')].filter(e => e.offsetParent).map(col), docW: document.documentElement.scrollWidth, vw: innerWidth, over };
  }, bgOf.toString());
}
(async () => {
  const b = await chromium.launch();
  try {
    for (const mob of [false, true]) {
      const tag = mob ? '휴대폰 360' : 'PC';
      const { ctx, page, log } = await boot(b, { dept: 'FO' }, { mobile: mob });
      if (mob) await page.setViewportSize({ width: 360, height: 740 });
      await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      if (mob) { await page.evaluate(() => { const c = [...document.querySelectorAll('button')].find(x => /^채팅/.test(x.textContent.trim()) && x.offsetParent); if (c) c.click(); }); await page.waitForTimeout(400); }
      let a = await look(page);
      if (process.env.CHAT_SHOT) await page.locator('#chatPane').screenshot({ path: `${process.env.CHAT_SHOT}-${mob ? 'm' : 'pc'}.png` });   // 전후 그림(저장소에 넣지 않음)
      rec(`① ${tag}: 사람 글 위 꼬리표 없음(588) · 영어 약어 없음`, !a.labs.some(x => /불출|하자|^[A-Z]{2,}$/.test(x)), JSON.stringify(a.labs));
      const w = a.who.map(x => x.t);
      rec(`② ${tag}: 보낸 사람 줄 = 아이콘 + 부서 · 이름(동 없음)`, a.who.length >= 3 && a.who.every(x => x.ico) && w.includes('프론트 · 시험프론트') && w.includes('키핑 · 시험메이드') && w.includes('시설 · 시험시설') && !w.some(x => /본관|신관/.test(x)), JSON.stringify(a.who));
      // ③ 결정 363 = 가: 흐름 = 사람 글만 · 자동 글은 「자동 기록」 칸 — 결정 365 = 가: PC도 처음 닫힘, [자동 기록 n] 1번으로 열기
      rec(`③ ${tag}: 업무 흐름 = 사람 글 3 · 자동 글 0 · [자동 기록 7] · 칸 처음 닫힘(365)`, a.feedAuto === 0 && a.human === 3 && /자동 기록 7/.test(a.bTxt) && !a.railOpen && a.exp === 'false', JSON.stringify({ b: a.bTxt, exp: a.exp, open: a.railOpen, rows: a.railRows.length, first: a.railRows[0], feedAuto: a.feedAuto, human: a.human }));
      await page.locator('#chatPane .chautot').click(); await page.waitForTimeout(200);
      const o = await look(page);
      rec(`③ ${tag}: [자동 기록] 1번 → 열림(7줄, 새것 위) · 이 기기에 기억 · 흐름 사람 글 그대로`, o.railOpen && o.railRows.length === 7 && /1216/.test(o.railRows[0]) && /1210/.test(o.railRows[6]) && o.mem === 'on' && o.feedAuto === 0 && o.human === 3, JSON.stringify({ open: o.railOpen, rows: o.railRows.length, mem: o.mem, human: o.human }));
      if (mob) { await page.locator('#chatPane .chautot').click(); await page.waitForTimeout(200); }   // 휴대폰은 다시 닫고 새 글 시험(흐름 높이)
      // PC는 열린 채로 새 글 시험(칸 줄 수)
      const c2 = await look(page);
      // 새 자동 글이 들어오면: 칸(과 단추 숫자)에만 · 흐름 높이 그대로
      await page.evaluate(() => { const r = { id: 40, at: new Date(Date.UTC(2026, 11, 2, 0, 12)).toISOString(), uid: null, name: null, dept: null, kind: 'auto', body: '▶ 1299 청소 시작', rooms: [], bld: 'main', mention_uids: [], mention_depts: [], lang: null, tr: null, parse: null, photos: [], deleted_at: null };
        window.__rows.push(r); });
      const before = await page.evaluate(() => document.getElementById('chatFeed').scrollHeight);
      await page.evaluate(() => { const c = (window.__chs || []).find(x => x.h.INSERT && x.h.UPDATE && x.h['*']); window.__chok = !!c; if (c) c.h.INSERT({ new: window.__rows.find(x => x.id === 40) }); }); await page.waitForTimeout(400);
      const n = await look(page), after = await page.evaluate(() => document.getElementById('chatFeed').scrollHeight);
      rec(`③ ${tag}: 새 자동 글 → [자동 기록 8] · ${mob ? '칸 닫힌 채' : '칸 맨 위 1299'} · 흐름 자동 글 0 · 흐름 높이 그대로`, /자동 기록 8/.test(n.bTxt) && n.feedAuto === 0 && Math.abs(after - before) <= 2 && (mob ? !n.railOpen && !c2.railOpen : n.railOpen && /1299/.test(n.railRows[0])), JSON.stringify({ b: n.bTxt, open: n.railOpen, first: n.railRows[0], h: [before, after], ok: await page.evaluate(() => window.__chok) }));
      const cb = cr(a.cB.fg, a.cB.bg), cl = Math.min(21, ...a.cL.map(x => cr(x.fg, x.bg)));
      rec(`④ ${tag}: 대비 4.5 이상([자동 기록] ${cb.toFixed(2)} · 꼬리표 최소 ${cl.toFixed(2)})${mob ? ' · [자동 기록] 44px' : ''} · 넘침 0`, cb >= 4.5 && cl >= 4.5 && (!mob || a.bh >= 44) && a.docW <= a.vw && a.over === 0, JSON.stringify({ bh: a.bh, docW: a.docW, vw: a.vw, over: a.over }));
      // ⑤ 상태 띠 · 업무 카드
      const st = await page.evaluate(() => { const B = [...document.querySelectorAll('#ccKpiChat .chst')].filter(e => e.offsetParent); const J = [...document.querySelectorAll('#chatFeed .chmsg.job')];
        const C = [...document.querySelectorAll('#chatChips .chstc')].filter(e => e.offsetParent);
        return { chips: C.map(b => b.textContent.replace(/\s+/g, ' ').trim()), tiles: B.map(b => b.textContent.replace(/\s+/g, ' ').trim()), h: Math.min(...B.map(b => b.getBoundingClientRect().height)), jobs: J.map(e => (e.querySelector('.chroom') || {}).textContent || ''), band: J.length ? getComputedStyle(J[0], '::before').width : '' }; });
      rec(`⑤ ${tag}: 위 칸 = 「20분 넘은 업무」 하나 · 거르기 칩에 진행 중 1(결정 473) · 업무 카드 2(1713 · 1405, 왼쪽 색 띠)${mob ? ' · 칸 44px 이상' : ''}`, st.tiles.length === 1 && /^20분 넘은 업무/.test(st.tiles[0]) && st.chips.includes('진행 중 1') && !st.chips.some(x => / 0$/.test(x)) && st.jobs.join(',') === '1713,1405' && st.band === '4px' && (!mob || st.h >= 44), JSON.stringify(st));
      await page.locator('#chatChips [data-chstf="doing"]').click(); await page.waitForTimeout(200);
      const f1 = await page.evaluate(() => ({ n: document.querySelectorAll('#chatFeed .chmsg').length, on: document.querySelector('#chatChips [data-chstf="doing"]').getAttribute('aria-pressed') }));
      await page.locator('#chatChips [data-chstf="doing"]').click(); await page.waitForTimeout(200);
      const f2 = await page.evaluate(() => document.querySelectorAll('#chatFeed .chmsg').length);
      rec(`⑤ ${tag}: [진행 중] 1번 = 그 업무 1건만 · 다시 누르면 전체(사람 글 3)`, f1.n === 1 && f1.on === 'true' && f2 === 3, JSON.stringify({ f1, f2 }));
      const sc = await page.evaluate(src => { const bgOf = new Function('return ' + src)(); const b = document.querySelector('#ccKpiChat .chst b'), r = document.querySelector('#chatFeed .chroom'); return [b, r].map(e => ({ fg: getComputedStyle(e).color, bg: bgOf(e) })); }, bgOf.toString());
      const scr = Math.min(...sc.map(x => cr(x.fg, x.bg)));
      rec(`⑤ ${tag}: 상태 띠 숫자 · 호수 대비 4.5 이상(${scr.toFixed(2)})`, scr >= 4.5, JSON.stringify(sc));
      // ⑥ 불출을 [일부만] · [못 함]으로 끝내면 결과 줄에 그대로 + 적은 말(2026-12-24, 전에는 일부만 = 「✓ 완료」). 다 드린 것은 지금처럼 「✓ 완료」
      const e6 = {};
      for (const [k, v] of [['partial', { done: { by: '시험하우스', at: 1, partial: true, note: '생수 1병만' } }], ['fail', { fail: { by: '시험하우스', at: 1, why: '재고 없음' } }], ['done', { done: { by: '시험하우스', at: 1, partial: false, note: '' } }]]) {
        e6[k] = await page.evaluate(async ([v, st]) => { await OPS.Store.set('deliveries', 'qa-d1', Object.assign({ date: OPS.ymd(Date.now()), at: Date.now(), roomId: 'main-1713', no: '1713', items: { water: 3 }, tasks: {} }, v)); window.__state['qa-d1'] = st; await new Promise(r => setTimeout(r, 300)); await OPS.Chat.refresh(); await new Promise(r => setTimeout(r, 300)); const e = [...document.querySelectorAll('#chatFeed .chres')].find(x => x.closest('[data-mid="20"],#chm20') || /1713/.test(x.textContent)); return e ? e.className + ' | ' + e.textContent : null; }, [v, k === 'fail' ? 'fail' : 'done']);
      }
      rec(`⑥ ${tag}: 일부만 = 「일부 완료 — 적은 말」 · 못 함 = 까닭 · 다 드림 = ✓ 완료`, /s-fail \| .*일부 완료 — 생수 1병만/.test(e6.partial) && !/✓ 완료/.test(e6.partial) && /s-fail \| .*못 함 — 재고 없음/.test(e6.fail) && /s-done \| .*✓ 완료$/.test(String(e6.done).trim()), JSON.stringify(e6));
      rec(`  ${tag}: 화면 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ').slice(0, 200));
      await ctx.close();
    }
  } finally { await b.close(); }
  const ok = R.filter(Boolean).length; console.log(`\n채팅 꼬리표 · 보낸 사람 · 자동 기록 칸(363): ${ok}/${R.length} 통과`); process.exit(ok === R.length ? 0 : 1);
})();
