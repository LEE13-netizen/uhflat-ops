// 공지(2026-12-19 대표 결정 345 = 가 · 346 = 가 · 348 = 나, DB 규칙 0087) — web/notice.js
//   ① 0087 전(함수 없음): 커맨드 센터에 [공지] 없음
//   ② 프론트 직원: [공지] → [+ 새 공지] — 받는 곳은 프론트뿐 · 기간 칸 없음 · 손님 정보 안내 → 올리면 notice_put(FO) · 결과 한 줄
//   ③ 키핑 부서장이 올린 전체 · 기간 공지 → 프론트 화면 띠에 「공지 · 제목」 → 누르면 공지 창 → [확인했습니다] → notice_ack · 띠에서 빠짐
//   ④ 쓴 사람: 읽음 n / 전체 m → 누르면 확인한 사람 · 다른 부서 공지는 보기만(고치기 · 확인 단추 없음)
//   ⑤ 공용 PIN: 쓰기 단추 없음 · 안내 한 줄 · [확인했습니다]는 있음
//   ⑥ 휴대폰: 공지 창 넘침 0 · 단추 44px 이상
//   ⑧ 판 확인(355, 0089): 그 사이 남이 고치면 거절 + 이름 안내
//   ⑦ 한 이름 「공지」: 채팅 글 단추 [공지로 올리기](「중요」 없음) → notice_put(p_msg) → 그 글에 「공지」
//   서버는 화면 안 가짜(규칙 요약만 — 실제 권한은 0087 시험 DB 되돌림 시험 16개)
const { open, chromium, go } = require('./ui-common.js');
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });   // 근무 시작 자동 창 등
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ROWS = [
  { id: 11, at: '2026-12-01T23:50:00Z', uid: 'u-hk1', name: '시험메이드', dept: 'HK', kind: 'user', body: '어제 글', rooms: [], bld: 'annex', mention_uids: [], mention_depts: [] },
  { id: 12, at: '2026-12-02T00:10:00Z', uid: 'u-fo1', name: '시험프론트', dept: 'FO', kind: 'user', body: '1713 생수 3병 부탁해요 키핑', rooms: ['main-1713'], bld: 'main', mention_uids: [], mention_depts: ['HK'] },
  { id: 13, at: '2026-12-02T00:12:00Z', uid: null, name: null, dept: null, kind: 'auto', body: '▶ 1203 청소 시작 · 김메이드', rooms: ['main-1203'], bld: 'main', mention_uids: [], mention_depts: [] },
  { id: 14, at: '2026-12-02T00:20:00Z', uid: 'u-hk1', name: '시험메이드', dept: 'HK', kind: 'user', body: '1405 수건 확인했어요', rooms: ['annex-1405'], bld: 'annex', mention_uids: [], mention_depts: [] }
];
async function boot(b, auth, opt) {
  opt = opt || {};
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : 'fo', mobile: !!opt.mobile });
  await page.evaluate(([auth, rows, opt]) => {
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
      channel() { const c = { h: {}, on(ev, f, cb) { c.h[f.event] = cb; return c; }, subscribe(cb) { window.__ch = c; setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }
    };
  }, [auth, ROWS, opt]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/chat.css' }); await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/ops-board.css' });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  }
  await page.evaluate(() => window.OPS_CHAT.mount());
  await page.waitForTimeout(500);
  return { ctx, page, log };
}

async function withNotices(page, opt) {
  opt = opt || {};
  await page.evaluate(([opt]) => {
    window.__ntc = (opt.seed || []).map(x => Object.assign({ off: null, edited: null, msg: null, reads: [] }, x)); window.__ncalls = [];
    const me = () => { const a = OPS.Auth || {}; return { code: a.dept, personal: a.kind === 'personal', lead: !!(a.owner || a.head), owner: !!a.owner, head: !!a.head }; };
    const r0 = OPS.SB.rpc.bind(OPS.SB);
    OPS.SB.rpc = async (fn, args) => {
      if (!/^notice_/.test(fn)) return r0(fn, args);
      window.__ncalls.push([fn, args]);
      if (opt.missing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.notice_list' } };
      const m = me(), uid = OPS.Auth.uid, canEdit = n => m.personal && (m.owner || n.by_uid === uid || (m.head && (n.scope === 'ALL' || n.scope === m.code)));
      if (fn === 'notice_list') return { data: { me: m, items: window.__ntc.filter(n => args.p_all || !n.off).map(n => Object.assign({}, n, { live: !n.off, mine: n.reads.some(r => r.uid === uid), can_edit: !n.off && canEdit(n), reads: canEdit(n) ? n.reads.filter(r => r.personal).length : null, total: canEdit(n) ? 7 : null, reads_list: undefined })) }, error: null };
      if (fn === 'notice_put') { if (args.p_id == null) { const id = 100 + window.__ntc.length; window.__ntc.unshift({ id, msg: args.p_msg == null ? null : args.p_msg, scope: args.p_scope, title: args.p_title, body: args.p_body, from: args.p_from, to: args.p_to, by: OPS.Auth.name, by_uid: uid, lead: m.lead, at: new Date().toISOString(), off: null, reads: [] }); return { data: { id }, error: null }; }
        const n = window.__ntc.find(x => x.id === args.p_id); if (args.p_ver && (n.edited || n.at) !== args.p_ver) return { data: null, error: { code: '40001', message: '그 사이 ' + (n.editor || '다른 분') + '님이 고쳤습니다 — 새 내용을 보고 다시 고쳐 주세요' } };   // 0089 판 확인
        Object.assign(n, { title: args.p_title, body: args.p_body, edited: new Date().toISOString() }); return { data: { id: n.id }, error: null }; }
      if (fn === 'notice_ack') { const n = window.__ntc.find(x => x.id === args.p_id); if (!n.reads.some(r => r.uid === uid)) n.reads.push({ uid, name: OPS.Auth.name || '공용', personal: m.personal, at: new Date().toISOString() }); return { data: { ack: true }, error: null }; }
      if (fn === 'notice_off') { const n = window.__ntc.find(x => x.id === args.p_id); n.off = new Date().toISOString(); return { data: { off: true }, error: null }; }
      if (fn === 'notice_reads_of') { const n = window.__ntc.find(x => x.id === args.p_id); return { data: n.reads.map(r => ({ name: r.name, personal: r.personal, at: r.at })), error: null }; }
      return { data: null, error: { code: 'x', message: 'no' } };
    };
  }, [opt]);
  if (!(await page.evaluate(() => !!window.OPS_NOTICE))) await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/notice.js' });
  await page.evaluate(o => { if (o.pop) sessionStorage.removeItem('ops.ntcPop'); else sessionStorage.setItem('ops.ntcPop', OPS.Auth.uid); }, { pop: !!opt.pop });   // 로그인 뒤 팝업(결정 580)은 ⑩에서만
  await page.evaluate(() => window.OPS_NOTICE.mount()); await page.waitForTimeout(400);
}
const popSt = page => page.evaluate(() => { const d = document.getElementById('ntcPop'), o = !!(d && d.open), B = o ? [...d.querySelectorAll('button')] : []; return { open: o, titles: o ? [...d.querySelectorAll('.ntc b')].map(x => x.textContent) : [], txt: o ? d.innerText : '', acks: window.__ncalls.filter(c => c[0] === 'notice_ack').map(c => c[1].p_id), small: B.filter(x => x.getBoundingClientRect().height < 44).length, over: o ? d.querySelector('.ntcp0').scrollWidth - d.clientWidth : 0, seen: B.every(x => { const r = x.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }) }; });
const SEED = () => [{ id: 1, scope: 'ALL', title: '12/20 1층 로비 공사', body: '엘리베이터 한 대만 운행', from: '2026-12-01', to: '2026-12-05', by: '키핑부서장', by_uid: 'u-hkh', lead: true, at: '2026-12-01T23:00:00Z' },
  { id: 2, scope: 'HK', title: '키핑 수건 접는 법', body: '', by: '키핑직원', by_uid: 'u-hk1', lead: false, at: '2026-12-01T22:00:00Z' }];
(async () => {
  const b = await chromium.launch();
  try {
    // ⑩ 2026-12-28 결정 580: 로그인 뒤 공지 팝업 — 확인 안 한 내 몫만 창 하나로 → [확인했습니다] → 같은 공지는 다시 안 뜸
    const POPS = () => [...SEED(), { id: 3, scope: 'FO', title: '프론트 공지', body: '긴 내용\n'.repeat(60), by: '프론트직원', by_uid: 'u-fo2', lead: false, at: '2026-12-01T21:00:00Z' }, { id: 4, scope: 'FO', title: '내가 쓴 공지', body: '', by: '시험프론트', by_uid: 'u-me', lead: false, at: '2026-12-01T20:00:00Z' }];
    for (const [w, h] of [[1440, 900], [390, 844], [360, 640]]) {
      const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' }); await page.setViewportSize({ width: w, height: h }); await shut(page); const T = `⑩(${w}) `;
      await page.evaluate(() => { const g = document.getElementById('gate'); g.hidden = false; g.style.setProperty('display', 'grid', 'important'); });
      await withNotices(page, { seed: POPS(), pop: true }); await page.waitForTimeout(900); const g0 = await popSt(page);
      await page.evaluate(() => { const g = document.getElementById('gate'); g.hidden = true; g.style.removeProperty('display'); document.getElementById('dlg').showModal(); }); await page.waitForTimeout(900); const g1 = await popSt(page);
      await shut(page); await page.evaluate(() => document.body.classList.add('sos-on')); await page.waitForTimeout(900); const g2 = await popSt(page);
      rec(T + '로그인 판(동의서 · PIN) · 다른 창 · 열린 긴급이 있는 동안에는 뜨지 않음', !g0.open && !g1.open && !g2.open, JSON.stringify([g0.open, g1.open, g2.open]));
      await page.evaluate(() => document.body.classList.remove('sos-on')); await page.waitForTimeout(900); const p = await popSt(page);
      rec(T + '창 하나에 내 몫(전체 · 우리 부서)만 · 다른 부서 · 내가 쓴 것 없음 · 단추 44px · 넘침 0 · 긴 글에도 단추 보임', p.open && p.titles.join() === '12/20 1층 로비 공사,프론트 공지' && !p.small && p.over <= 0 && p.seen, JSON.stringify({ ...p, txt: '' }));
      if (process.env.NTC_SHOT) await page.screenshot({ path: process.env.NTC_SHOT + `/pop-${w}.png` });
      await page.evaluate(() => document.body.classList.add('sos-on')); await page.waitForTimeout(700); const s1 = await popSt(page); await page.evaluate(() => document.body.classList.remove('sos-on')); await page.waitForTimeout(900); const s2 = await popSt(page);
      rec(T + '보는 중 긴급 → 닫힘(확인한 것 아님) → 끝나면 다시', !s1.open && !s1.acks.length && s2.open, JSON.stringify([s1.open, s2.open]));
      await page.evaluate(() => { window.__r1 = OPS.SB.rpc; OPS.SB.rpc = async (f, a) => f === 'notice_ack' ? { data: null, error: { message: 'Failed to fetch' } } : window.__r1(f, a); }); await page.click('#ntcPop [data-ntcpok]'); await page.waitForTimeout(400); const f = await popSt(page);
      await page.evaluate(() => { OPS.SB.rpc = window.__r1; }); await page.click('#ntcPop [data-ntcpok]'); await page.waitForTimeout(900); const k = await popSt(page);
      rec(T + '저장 실패 = 창 그대로 + 안내 → 다시 누르면 보인 공지마다 확인 1줄 → 닫힘', f.open && /저장하지 못했습니다/.test(f.txt) && !k.open && k.acks.sort().join() === '1,3', JSON.stringify([f.open, k.open, k.acks]));
      await page.evaluate(() => { window.__ntc.push({ id: 9, scope: 'FO', title: '근무 중 새 공지', body: '', by: 'x', by_uid: 'u-9', lead: true, at: new Date().toISOString(), off: null, edited: null, msg: null, reads: [] }); return OPS.Notices.load(); }); await page.waitForTimeout(900); const n = await popSt(page);
      rec(T + '근무 중 새로 온 공지는 팝업이 아님(지금처럼 띠 · 탭) · 화면 오류 없음', !n.open && !log.some(x => /pageerror/.test(x)), JSON.stringify([n.open, log.filter(x => /pageerror/.test(x)).slice(0, 2)]));
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'HK', name: '시험메이드' }, { mobile: true }); await shut(page);
      const sd = SEED().map(x => ({ ...x, reads: x.id === 1 ? [{ uid: 'u-me' }] : [] })); await page.evaluate(() => { document.documentElement.lang = 'en'; });
      await withNotices(page, { seed: sd, pop: true }); await page.waitForTimeout(900); const p = await popSt(page), ko = await page.evaluate(() => ['h2', '.chip.k', 'button', '.ntcpa'].map(q => [...document.querySelectorAll('#ntcPop ' + q)].map(x => x.textContent).join('')).join('').match(/[가-힣]+/g));
      rec('⑩ 이미 확인한 공지(다른 기기에서 확인 = 서버 기록)는 안 뜸 · 영어 화면은 단추 · 제목이 영어', p.open && p.titles.join() === '키핑 수건 접는 법' && /I have read this/.test(p.txt) && !ko, JSON.stringify([p.titles, ko]));
      await page.click('#ntcPop [data-ntcplater]'); await page.waitForTimeout(700); const l = await popSt(page), key = await page.evaluate(() => sessionStorage.getItem('ops.ntcPop'));
      rec('⑩ [나중에] = 닫힘 · 확인으로 남기지 않음 · 이 로그인에서는 다시 안 뜸', !l.open && !l.acks.length && key === 'u-me', JSON.stringify([l.open, l.acks, key])); await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO' });
      await withNotices(page, { missing: true }); await shut(page);
      const n = await page.evaluate(() => document.querySelectorAll('[data-ntcopen]').length);
      rec('① 0087 전: [공지] 없음', n === 0, String(n)); await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO', name: '시험프론트' });
      await withNotices(page, { seed: SEED() }); await shut(page); await page.evaluate(() => OPS.Notices.load()); await page.waitForTimeout(300);
      // ③ 띠: 키핑 부서장 전체 공지 → 「공지 · 제목」, 키핑 직원 글(HK, lead 아님)은 띠에 없음
      const band = await page.evaluate(() => [...document.querySelectorAll('#openbar [data-pinopen]')].map(x => x.dataset.pinopen + '|' + x.textContent));
      const btn = await page.evaluate(() => (document.querySelector('#chatTabs [data-chtab="ntc"]') || {}).textContent || '');   // 결정 473: 제목 줄 단추 대신 채팅 탭 「공지 n」
      rec('③ 띠에 부서장 전체 공지만(「공지 · 제목」) · 커맨드 센터 탭 「공지 1」', band.length === 1 && /^n:1\|공지 · 12\/20 1층 로비 공사/.test(band[0]) && /공지\s*1/.test(btn), JSON.stringify({ band, btn }));
      if (process.env.NTC_SHOT) await page.screenshot({ path: process.env.NTC_SHOT + '/pc-band.png' });
      await page.evaluate(() => document.querySelector('#openbar [data-pinopen="n:1"]').click()); await page.waitForTimeout(300);
      if (process.env.NTC_SHOT) await page.screenshot({ path: process.env.NTC_SHOT + '/pc-dlg.png' });
      const o = await page.evaluate(() => ({ open: document.getElementById('ntcDlg').open, tab: (document.querySelector('#ntcDlg [aria-pressed="true"]') || {}).textContent, ack: document.querySelectorAll('#ntcDlg [data-ntcack="1"]').length }));
      await page.click('#ntcDlg [data-ntcack="1"]'); await page.waitForTimeout(500);
      const a = await page.evaluate(() => ({ call: window.__ncalls.filter(c => c[0] === 'notice_ack').length, ok: /확인함/.test(document.querySelector('#ntcDlg [data-ntc="1"]').textContent), band: document.querySelectorAll('#openbar [data-pinopen="n:1"]').length, msg: document.querySelector('#ntcDlg .msg').textContent }));
      rec('③ 띠 누름 → 공지 창(전체 공지 칸) → [확인했습니다] → notice_ack · ✓ 확인함 · 띠에서 빠짐', o.open && /전체 공지/.test(o.tab) && o.ack === 1 && a.call === 1 && a.ok && a.band === 0 && /확인했습니다/.test(a.msg), JSON.stringify({ o, a }));
      // ④ 다른 부서(키핑) 공지는 보기만
      await page.click('#ntcDlg [data-ntctab="other"]'); await page.waitForTimeout(200);
      const ot = await page.evaluate(() => { const c = document.querySelector('#ntcDlg [data-ntc="2"]'); return c ? { ack: c.querySelectorAll('[data-ntcack]').length, ed: c.querySelectorAll('[data-ntcedit],[data-ntcoff]').length } : null; });
      rec('④ 다른 부서 공지는 보기만(확인 · 고치기 단추 없음)', ot && ot.ack === 0 && ot.ed === 0, JSON.stringify(ot));
      // ② 새 공지: 받는 곳 = 프론트뿐 · 기간 없음 · 안내 → 올림
      await page.click('#ntcDlg [data-ntctab="mine"]'); await page.click('#ntcDlg [data-ntcnew]'); await page.waitForTimeout(200);
      const f = await page.evaluate(() => ({ opts: [...document.querySelectorAll('#ntcScope option')].map(o => o.value), per: !!document.getElementById('ntcPer'), hint: /손님 이름 · 연락처 · 카드 정보는 적지 마세요/.test(document.getElementById('ntcForm').textContent) }));
      await page.fill('#ntcTitle', '프론트 키 보관함 비번 바뀜'); await page.fill('#ntcBody', '야간 근무자 확인'); await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(500);
      const p = await page.evaluate(() => ({ put: (window.__ncalls.filter(c => c[0] === 'notice_put')[0] || [])[1], msg: document.querySelector('#ntcDlg .msg').textContent, card: [...document.querySelectorAll('#ntcDlg .ntc b')].map(x => x.textContent) }));
      rec('② 프론트 직원 새 공지: 받는 곳 프론트뿐 · 기간 칸 없음 · 손님 정보 안내 → notice_put(FO) · 결과 한 줄 · 우리 부서 칸에 보임', f.opts.join() === 'FO' && !f.per && f.hint && p.put && p.put.p_scope === 'FO' && p.put.p_from === null && /공지를 올렸습니다 — 받는 곳: 프론트 부서/.test(p.msg) && p.card.includes('프론트 키 보관함 비번 바뀜'), JSON.stringify({ f, p }));
      // ④ 쓴 사람: 읽음 n / 전체 m → 확인한 사람
      const rd = await page.evaluate(() => { const c = [...document.querySelectorAll('#ntcDlg .ntc')].find(x => /키 보관함/.test(x.textContent)); const r = c && c.querySelector('[data-ntcreads]'); return r ? r.textContent : ''; });
      rec('④ 쓴 사람에게 읽음 n / 전체 m', /읽음 0 \/ 7/.test(rd), rd);
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'HK', head: true, name: '키핑부서장' });
      await withNotices(page, { seed: SEED() }); await shut(page);
      await page.evaluate(() => OPS.Notices.open()); await page.waitForTimeout(200); await page.click('#ntcDlg [data-ntcnew]'); await page.waitForTimeout(200);
      const f = await page.evaluate(() => ({ opts: [...document.querySelectorAll('#ntcScope option')].map(o => o.value), per: !!document.getElementById('ntcPer') }));
      await page.selectOption('#ntcScope', 'ALL'); await page.fill('#ntcTitle', '시험 전체 공지'); await page.check('#ntcPer'); await page.waitForTimeout(100);
      const shown = await page.evaluate(() => !document.querySelector('#ntcDlg .ntcper').hidden);
      await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(400);
      const put = await page.evaluate(() => (window.__ncalls.filter(c => c[0] === 'notice_put')[0] || [])[1]);
      rec('② 부서장: 받는 곳 전체 · 키핑, 기간 칸 → 기간 공지 notice_put(ALL, 시작 · 끝)', f.opts.join() === 'ALL,HK' && f.per && shown && put && put.p_scope === 'ALL' && !!put.p_from && !!put.p_to, JSON.stringify({ f, shown, put }));
      await ctx.close(); }
    // ⑦ 한 이름 「공지」(결정 345): 공지가 켜지면 채팅 글 단추 = [공지로 올리기](「중요」로 고정 없음) → 받는 곳 기본 내 부서 · 제목 = 글 앞부분 → notice_put(p_msg) → 그 글에 「공지」 꼬리표
    { const { ctx, page, log } = await boot(b, { dept: 'FO', name: '시험프론트' });
      await withNotices(page, { seed: [] }); await shut(page); await go(page, 'center'); await page.waitForTimeout(600); await shut(page);
      await page.click('#chatFeed [data-chsel="12"]'); await page.waitForTimeout(200);
      const bt = await page.evaluate(() => ({ ntc: document.querySelectorAll('#chatFeed [data-chntc="12"]').length, pin: document.querySelectorAll('#chatFeed [data-chpin]').length, word: /중요/.test(document.getElementById('chatFeed').textContent) }));
      await page.click('#chatFeed [data-chntc="12"]'); await page.waitForTimeout(300);
      const f = await page.evaluate(() => ({ open: document.getElementById('ntcDlg').open, scope: document.getElementById('ntcScope').value, title: document.getElementById('ntcTitle').value }));
      await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(700);
      const r = await page.evaluate(() => ({ put: (window.__ncalls.filter(c => c[0] === 'notice_put')[0] || [])[1], tag: (document.querySelector('#chatFeed [data-cid="12"] .chpin') || {}).textContent || '' }));
      // 저장 뒤 입력 칸이 닫히고(다시 눌러도 2건 안 됨) · 채팅에서 온 미리 채움이 남지 않음(Ops 11 #631 검토)
      const after = await page.evaluate(() => { const f = document.getElementById('ntcForm'); if (f) f.requestSubmit(); return { form: !!f }; }); await page.waitForTimeout(400);
      await page.click('#ntcDlg [data-ntcnew]'); await page.waitForTimeout(200);
      const again = await page.evaluate(() => ({ puts: window.__ncalls.filter(c => c[0] === 'notice_put').length, title: document.getElementById('ntcTitle').value, head: document.getElementById('ntcForm').textContent.includes('채팅 글을 공지로') }));
      rec('⑦-2 저장 뒤 입력 칸 닫힘 · 다시 눌러도 1건 · 새로 쓰기에 채팅 미리 채움 안 남음', !after.form && again.puts === 1 && again.title === '' && !again.head, JSON.stringify({ after, again }));
      rec('⑦ 공지 켜짐: 글 단추 [공지로 올리기](「중요」 없음) → 받는 곳 프론트 · 제목 채움 → notice_put(p_msg 12) → 글에 「공지」', bt.ntc === 1 && bt.pin === 0 && !bt.word && f.open && f.scope === 'FO' && f.title.length > 0 && r.put && r.put.p_msg === 12 && r.put.p_scope === 'FO' && r.tag === '공지' && !log.some(x => /pageerror/.test(x)), JSON.stringify({ bt, f, r, err: log.filter(x => /pageerror/.test(x)).slice(0, 2) }));
      await ctx.close(); }
    // ⑧ 판 확인(결정 355, 0089): 고치는 동안 남이 고치면 거절 + "그 사이 ○○님이 고쳤습니다" · 새 내용으로 다시 읽음 · 덮어쓰지 않음
    { const { ctx, page } = await boot(b, { dept: 'HK', head: true, name: '키핑부서장' });
      await withNotices(page, { seed: SEED() }); await shut(page);
      await page.evaluate(() => OPS.Notices.open()); await page.waitForTimeout(200);
      await page.click('#ntcDlg [data-ntctab="all"]'); await page.waitForTimeout(150); await page.click('#ntcDlg [data-ntcedit="1"]'); await page.waitForTimeout(200);
      await page.evaluate(() => Object.assign(window.__ntc.find(x => x.id === 1), { title: '시설부서장이 먼저 고침', edited: new Date(Date.now() + 1000).toISOString(), editor: '시설부서장' }));
      await page.fill('#ntcTitle', '키핑부서장 고침'); await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(500);
      const x = await page.evaluate(() => ({ put: window.__ncalls.filter(c => c[0] === 'notice_put').map(c => c[1].p_ver), msg: document.querySelector('#ntcDlg .msg').textContent, srv: window.__ntc.find(n => n.id === 1).title,
        shown: [...document.querySelectorAll('#ntcDlg .ntc b')].map(e => e.textContent) }));
      rec('⑧ 판 확인: 읽은 판을 보냄 → 그 사이 고쳐졌으면 거절 · 이름 안내 · 덮어쓰지 않음 · 새 내용 다시 읽음', x.put.length === 1 && x.put[0] === '2026-12-01T23:00:00Z' && /그 사이 시설부서장님이 고쳤습니다/.test(x.msg) && x.srv === '시설부서장이 먼저 고침' && x.shown.includes('시설부서장이 먼저 고침'), JSON.stringify(x));
      await ctx.close(); }
    // ⑨ 2026-12-23 재검수 A8: 쓰던 글 지키기 — 목록 다시 읽기 · 칸 바꾸기 · 닫았다 열기 · 저장 실패 → [다시 보내기] · 남이 먼저 고침 → 새 판으로 다시 보내기
    { const { ctx, page } = await boot(b, { dept: 'HK', head: true, name: '키핑부서장' });
      await withNotices(page, { seed: SEED() }); await shut(page);
      const val = () => page.evaluate(() => ({ t: (document.getElementById('ntcTitle') || {}).value, b: (document.getElementById('ntcBody') || {}).value, foc: (document.activeElement || {}).id, btn: (document.querySelector('#ntcForm [type=submit]') || {}).textContent, msg: document.querySelector('#ntcDlg .msg').textContent }));
      await page.evaluate(() => OPS.Notices.open()); await page.click('#ntcDlg [data-ntcnew]'); await page.fill('#ntcTitle', '쓰던 제목'); await page.fill('#ntcBody', '쓰던 내용'); await page.click('#ntcPer');
      await page.focus('#ntcBody'); await page.evaluate(() => OPS.Notices.load()); await page.waitForTimeout(200);
      let v = await val(); rec('⑨ 목록 다시 읽기 뒤에도 제목 · 내용 · 커서 그대로', v.t === '쓰던 제목' && v.b === '쓰던 내용' && v.foc === 'ntcBody', JSON.stringify(v));
      await page.click('#ntcDlg [data-ntctab="mine"]'); await page.click('#ntcDlg [data-ntcx]'); await page.evaluate(() => OPS.Notices.open()); await page.waitForTimeout(200);
      v = await val(); rec('⑨ 칸 바꾸기 · 닫았다 열어도 쓰던 글 그대로', v.t === '쓰던 제목' && v.b === '쓰던 내용', JSON.stringify(v));
      await page.evaluate(() => { window.__r0 = OPS.SB.rpc; OPS.SB.rpc = async (fn, a) => fn === 'notice_put' ? { data: null, error: { message: 'Failed to fetch' } } : window.__r0(fn, a); });
      await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(400);
      v = await val(); rec('⑨ 저장 실패 = 쓰던 글 그대로 · "저장 안 됨" · [다시 보내기]', v.t === '쓰던 제목' && v.b === '쓰던 내용' && /저장 안 됨/.test(v.msg) && v.btn === '다시 보내기', JSON.stringify(v));
      await page.evaluate(() => { OPS.SB.rpc = window.__r0; }); await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(400);
      const ok = await page.evaluate(() => ({ n: window.__ntc.filter(x => x.title === '쓰던 제목' && x.body === '쓰던 내용').length, form: !!document.getElementById('ntcForm') }));
      rec('⑨ [다시 보내기] → 한 건 저장 · 칸 닫힘', ok.n === 1 && !ok.form, JSON.stringify(ok));
      await page.click('#ntcDlg [data-ntctab="all"]'); await page.click('#ntcDlg [data-ntcedit="1"]'); await page.fill('#ntcTitle', '내가 고친 제목');
      await page.evaluate(() => { Object.assign(window.__ntc.find(x => x.id === 1), { title: '남이 고친 제목', edited: new Date(Date.now() + 1000).toISOString(), editor: '시설부서장' }); return OPS.Notices.load(); }); await page.waitForTimeout(200);
      await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(400); v = await val();
      const s1 = await page.evaluate(() => window.__ntc.find(x => x.id === 1).title);
      await page.click('#ntcForm [type=submit]'); await page.waitForTimeout(400);
      const s2 = await page.evaluate(() => window.__ntc.find(x => x.id === 1).title);
      rec('⑨ 쓰는 동안 남이 고침 = 먼저 거절(덮어쓰지 않음 · 쓰던 글 그대로) → [다시 보내기]로 내 글', s1 === '남이 고친 제목' && v.t === '내가 고친 제목' && v.btn === '다시 보내기' && s2 === '내가 고친 제목', JSON.stringify({ v, s1, s2 }));
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO', kind: 'pin', name: '프론트 공용' });
      await withNotices(page, { seed: SEED() }); await shut(page);
      await page.evaluate(() => OPS.Notices.open()); await page.waitForTimeout(200);
      const x = await page.evaluate(() => ({ nw: document.querySelectorAll('#ntcDlg [data-ntcnew]').length, info: /공용 계정은 공지를 읽고/.test(document.getElementById('ntcDlg').textContent), ack: document.querySelectorAll('#ntcDlg [data-ntcack]').length }));
      rec('⑤ 공용 PIN: 쓰기 단추 없음 · 안내 한 줄 · [확인했습니다]는 있음', x.nw === 0 && x.info && x.ack >= 1, JSON.stringify(x)); await ctx.close(); }
    { const { ctx, page } = await boot(b, { dept: 'FO', name: '시험프론트' }, { mobile: true });
      await withNotices(page, { seed: SEED() }); await shut(page);
      await page.evaluate(() => OPS.Notices.open()); await page.waitForTimeout(200); await page.click('#ntcDlg [data-ntcnew]'); await page.waitForTimeout(200);
      if (process.env.NTC_SHOT) await page.screenshot({ path: process.env.NTC_SHOT + '/m-form.png' });
      const m = await page.evaluate(() => { const d = document.getElementById('ntcDlg'), w = d.querySelector('.ntcw0'); const small = [...d.querySelectorAll('button,select,input:not([type=checkbox])')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 44).map(e => e.outerHTML.slice(0, 60)); return { over: w.scrollWidth > w.clientWidth + 1, dw: Math.round(d.getBoundingClientRect().width), vw: innerWidth, small }; });
      rec('⑥ 휴대폰: 공지 창 넘침 0 · 화면 안 · 단추 44px 이상', !m.over && m.dw <= m.vw && m.small.length === 0, JSON.stringify(m)); await ctx.close(); }
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(ok ? `ALL PASS (${R.length})` : 'FAIL'); process.exit(ok ? 0 : 1);
})();
