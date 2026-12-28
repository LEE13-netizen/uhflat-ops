// 영어 화면 채팅(2026-12-28 대표 지시 576 "그 혹시 채팅방은 영어로 구현되게 가능한가 ?" · "지금 안뜨는데 영어로")
//   ① 화면 글: 하우스맨 · 키핑 부서장 PC 커맨드 센터 · 하우스맨 · 메이드 휴대폰 채팅에 한글 0(직원 이름 · 글 원문만 예외) · 가로 넘침 0
//   ② 영어 먼저: 번역이 있는 글 = 영어가 위, 원문은 작게. 흔한 말 · 불출 글은 사전으로 바로(AI 안 부름). 자동 글도 영어(이름 그대로)
//   ④ 번역 부르기: 화면에 보이는 글만 · 한 번에 여러 글 · 받은 뒤 영어로 · 다시 안 부름 · 스크롤하면 그때 · 상한이면 원문 + "Translation later"
//   ⑤ 옛 함수(하나씩) + 새 화면 · 공용 계정은 부르지 않음
//   ⑥ 그리기: 영어 화면에서 글 200개를 다시 그려도 바뀐 글 칸만 새로 · 같은 글을 다시 옮기지 않음(570)
//   ③ 한국어 화면은 예전 그대로(번역 부르기 0 · [번역 보기] 그대로)
// 이름 · 글 · 업무는 모두 지어낸 시험 값이다
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const NAMES = ['김시험', '이시험', '박시험', '정재실', '시험키핑장', '장기형 숙소(판매불가)', '창고', '한국어'];
const T0 = '2026-12-02T0';
const u = (id, at, who, dept, body, x) => Object.assign({ id, at: T0 + at + ':00Z', uid: 'u-' + who, name: who, dept, kind: 'user', body, rooms: [], bld: 'main', mention_uids: [], mention_depts: [] }, x || {});
const au = (id, at, body, key, no) => ({ id, at: T0 + at + ':00Z', uid: null, name: null, dept: 'HK', kind: 'auto', body, rooms: no ? ['main-' + no] : [], bld: 'main', mention_uids: [], mention_depts: [], auto: { key, n: 1 } });
const ROWS = [
  u(10, '0:01', '김시험', 'MG', '어제 창문 점검 결과를 정리해서 올려 주세요', { at: '2026-12-01T05:00:00Z' }),
  u(11, '0:02', '김시험', 'FO', '1111호 생수 4병', { rooms: ['main-1111'], parse: { kind: 'deliv', room: '1111', rid: 'main-1111', items: [{ id: 'water', qty: 4 }] }, ref_col: 'deliveries', ref_id: 'zz-d1' }),
  u(12, '0:03', '이시험', 'MG', '확인 가능합니다'),
  u(13, '0:04', '김시험', 'FO', '1003호 11~15 정비 부탁드립니다', { rooms: ['main-1003'] }),
  u(14, '0:05', '이시험', 'MG', '로비 화분을 창고로 옮겨 두었습니다', { lang: 'ko', tr: { ko: '로비 화분을 창고로 옮겨 두었습니다', en: 'I moved the lobby plants to the store room.' } }),
  u(15, '0:06', 'Maria Test', 'HK', '1005 toilet is blocked', { rooms: ['main-1005'], lang: 'en', tr: { ko: '1005호 변기가 막혔습니다', en: '1005 toilet is blocked' }, parse: { kind: 'defect', room: '1005', rid: 'main-1005', items: [] }, ref_col: 'tasks', ref_id: 'zz-t1' }),
  u(16, '0:07', '김시험', 'FO', '1006호 이불 2개랑 창문도 봐 주세요', { rooms: ['main-1006'], parse: { kind: 'multi', list: [{ kind: 'deliv', room: '1006', rid: 'main-1006', items: [{ id: 'blanket', qty: 2 }] }, { kind: 'defect', room: '1006', rid: 'main-1006', items: [], need: 'check' }] } }),
  u(17, '0:08', '김시험', 'FO', '1007호 검정 지갑 분실', { rooms: ['main-1007'], parse: { kind: 'lost', room: '1007', rid: 'main-1007', items: [] }, ref_col: 'lostFound', ref_id: 'zz-l1' }),
  u(18, '0:09', '김시험', 'FO', '1008호 수건 셋', { rooms: ['main-1008'], parse: { kind: 'deliv', room: '1008', rid: 'main-1008', items: [{ id: 'big', qty: 3 }], need: 'check' } }),
  u(19, '0:10', '김시험', 'FO', '1009호 생수 150병', { rooms: ['main-1009'], parse: { kind: 'deliv', room: '1009', rid: 'main-1009', items: [{ id: 'water', qty: 150 }], need: 'check' } }),
  u(20, '0:11', '김시험', 'FO', '1010호 그거 좀 어떻게 되었는지 봐 주시겠어요', { rooms: ['main-1010'] }),
  u(21, '0:12', '박시험', 'FM', '1012호 전등 교체했습니다', { rooms: ['main-1012'] }),
  u(22, '0:13', '김시험', 'FO', '1013호 수건만 교체 부탁드려요', { rooms: ['main-1013'] }),
  u(23, '0:14', '김시험', 'FO', '바스타월 재고 몇 장 남았나요', { parse: { kind: 'stock', ask: true, lines: [{ id: 'large' }] } }),
  u(24, '0:15', '박시험', 'HK', '바스 120장 페이스 80장', { parse: { kind: 'stock', b: 'main', lines: [{ id: 'large', qty: 120, unit: '장' }, { id: 'small', qty: 80, unit: '장' }] } }),
  u(25, '0:16', '김시험', 'FO', '', { deleted_at: '2026-12-02T00:17:00Z' }),
  au(30, '0:20', '▶ 청소 시작 · 1003 · 정재실', 'svc_start', '1003'), au(31, '0:21', '✓ 청소 완료 2실 · 1003 1005 · 정재실', 'svc_done', '1003'),
  au(32, '0:22', '✓ 업무 완료 · 전등 교체 · 1012 · 박시험', 'task_done', '1012'), au(33, '0:23', '↗ 퇴실 확인 · 1006 · 김시험', 'svc_co', '1006'), au(34, '0:24', '불출 요청 · 1111 · 김시험', 'dl_new', '1111')
];
const NEED = [{ id: 18, why: 'check' }, { id: 19, why: 'check' }, { id: 20, why: 'unknown' }];
async function boot(b, auth, opt = {}) {
  const { ctx, page, log } = await open(b, { role: 'hk', mobile: !!opt.mobile, time: '2026-12-02T09:40:00+09:00', bmode: '', old: !!opt.old });
  if (opt.size) await page.setViewportSize(opt.size);
  await page.evaluate(([auth, rows, need, opt]) => {
    
    window.__calls = []; window.__ai = []; window.__rows = rows.map(r => Object.assign({ lang: null, tr: null, parse: null, photos: [], deleted_at: null, ref_col: null, ref_id: null, reply_to: null, auto: null }, r));
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '박시험', owner: false, head: false, lead: false, admin: false, dept: 'HK', role: 'staff', hbKnown: true, homeB: 'main', branch: 'SEOCHO', allowed: ['HK'], deptName: '키핑', lock() {} }, auth);
    const q = tbl => { const f = []; let asc = false, lim = null;
      const run = async () => { const T = { ops_docs: () => [{ data: JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {} }], chat_reads: () => [{ last_id: 13 }], profiles: () => [{ user_id: 'u-me', name: '박시험' }], chat_msgs: () => window.__rows.filter(r => f.every(x => x(r))).sort((a, b) => asc ? a.id - b.id : b.id - a.id).slice(0, lim || 999) }; return { data: (T[tbl] ? T[tbl]() : []).map(r => Object.assign({}, r)), error: null }; };
      const api = { select: () => api, order: (c, o) => { asc = !!(o && o.ascending); return api; }, limit: n => { lim = n; return api; }, maybeSingle: () => run().then(x => ({ data: x.data[0] || null, error: null })), then: (a, b) => run().then(a, b) };
      const op = { lt: (a, v) => a < v, gt: (a, v) => a > v, gte: (a, v) => a >= v, eq: (a, v) => a === v, is: (a, v) => (a == null ? null : a) === v, in: (a, v) => v.includes(a) };
      Object.keys(op).forEach(k => { api[k] = (c, v) => { if (tbl === 'chat_msgs') f.push(r => op[k](r[c], v)); return api; }; });
      return api; };
    OPS.SB = { from: q, rpc: async (fn, a) => { window.__calls.push([fn, a]);
        if (fn === 'chat_need') return { data: need, error: null };
        if (fn === 'chat_ref_status' && opt.refs) return { data: opt.refs.filter(x => a.p_ids.includes(x.id)), error: null };
        if (fn === 'chat_ref_status') return { data: [{ id: 11, col: 'deliveries', ref: 'zz-d1', state: 'done' }, { id: 15, col: 'tasks', ref: 'zz-t1', state: 'open' }, { id: 17, col: 'lostFound', ref: 'zz-l1', state: 'open' }].filter(x => a.p_ids.includes(x.id)), error: null };
        if (fn === 'chat_read') return { data: a.p_last, error: null };
        return { data: null, error: { code: 'x', message: 'no' } }; },
      functions: { invoke: async (fn, o) => { window.__ai.push(o.body); return window.__aiFn ? window.__aiFn(o.body) : { data: { ok: false, code: 'off' }, error: null }; } },
      channel() { const c = { h: {}, on(ev, f, cb) { if (ev === 'system') return c; c.h[f.event] = cb; return c; }, subscribe(cb) { if (c.h.INSERT) window.__ch = c; setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; } };
    if (opt.lang !== "ko") { const l = document.getElementById("langBtn"); if (l) l.click(); if (document.documentElement.lang !== "en") OPS.I18n.set("en"); }
  }, [auth, opt.rows || ROWS, opt.need || NEED, opt]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    for (const f of ['chat', 'ops-board']) await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/' + f + '.css' });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat-en.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  }
  if (opt.pre) await page.evaluate(opt.pre);
  await page.evaluate(() => window.OPS_CHAT.mount()); await page.waitForTimeout(700); await shut(page);
  return { ctx, page, log };
}
const shut = p => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
// 남은 한글: 보이는 글 + 칸 안내 + 읽어 주는 이름 · 풍선말. 직원 이름과 글 원문(.chko · 번역 전 원문 .bub[data-raw])만 예외
const left = p => p.evaluate(N => { document.querySelectorAll('div, section').forEach(e => { if (/^서버에 연결|^Not connected/.test(e.textContent.trim())) e.remove(); });
  const out = [], K = /[가-힣]/, cut = t => { N.forEach(x => { t = t.split(x).join(''); }); return t; }, w = document.createTreeWalker(document.querySelector('dialog[open]') || document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const e = n.parentElement; if (!e || /^(SCRIPT|STYLE)$/.test(e.nodeName) || !e.getClientRects().length || e.closest('[data-orig], .av, details:not([open]) > :not(summary)')) continue; const t = cut(n.nodeValue); if (K.test(t)) out.push(t.trim().slice(0, 60) + (t.trim().length < 3 ? ' <' + e.className + '>' : '')); }
  document.querySelectorAll('[placeholder], [title], [aria-label]').forEach(e => { if (!e.getClientRects().length || e.closest('[data-orig], #langBtn')) return; for (const a of ['placeholder', 'title', 'aria-label']) { const t = cut(e.getAttribute(a) || ''); if (K.test(t)) out.push('(' + a + ') ' + t.slice(0, 160)); } });
  return [...new Set(out)]; }, NAMES);
module.exports = { boot, left, shut, NAMES, u, au };
if (require.main === module) (async () => {
  const b = await chromium.launch();
  const look = async (p, id) => { await p.waitForTimeout(400); const L = await left(p), o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); rec('① ' + id, !L.length && o <= 1, L.length ? L.length + ' 남은 한글: ' + L.slice(0, 60).join(' | ') : `한글 0 · 가로 넘침 ${o}`); };
  const center = async p => { await p.evaluate(() => { const e = document.querySelector('#tabs [data-tab="center"], [data-tab="center"]'); if (e) e.click(); }); await p.waitForTimeout(700); await shut(p); };
  try {
    for (const [nm, auth] of [['하우스맨', { title: '하우스맨' }], ['키핑 부서장', { head: true, role: 'head', title: '부서장' }]]) {
      const { ctx, page } = await boot(b, auth, { size: { width: 1440, height: 900 } }); await center(page); await look(page, nm + ' PC 커맨드 센터 「같이」');
      for (const t of ['ntc', 'todo', 'alert']) { if (await page.evaluate(t => { const e = document.querySelector(`[data-chtab="${t}"]`); if (e) e.click(); return !!e; }, t)) await look(page, nm + ' PC 탭 ' + t); }
      await page.evaluate(() => { const e = document.querySelector('[data-chtab="chat"]'); if (e) e.click(); });
      for (const m of ['map', 'chat']) { await page.evaluate(m => { const e = document.querySelector(`[data-ccm="${m}"], [data-ccmode="${m}"]`); if (e) e.click(); }, m); await look(page, nm + ' PC ' + m); }
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { title: '하우스맨' }, { mobile: true, size: { width: 390, height: 844 } }); await center(page); await look(page, '하우스맨 휴대폰'); await ctx.close(); }
    { const { ctx, page } = await boot(b, { title: '룸메이드', name: 'Maria Test' }, { mobile: true, size: { width: 390, height: 844 } }); await page.evaluate(() => OPS.Chat.open()); await look(page, '메이드 휴대폰 채팅 창'); await ctx.close(); }
    const feed = p => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#chatFeed .chmsg[data-cid]')].map(e => { const q = s => { const x = e.querySelector(s); return x ? x.textContent.trim() : null; }; return [e.dataset.cid, { en: q('.chen'), ko: q('.chko'), st: q('.chtrs'), all: e.querySelector('.bub').textContent.trim() }]; })));
    { const { ctx, page } = await boot(b, { title: '하우스맨' }, { size: { width: 1440, height: 900 } }); await center(page); await page.waitForTimeout(500);
      const f = await feed(page), au = await page.evaluate(() => { const e = document.querySelector('[data-chautot]'); if (e) e.click(); return document.querySelector('#chatAuto').innerText; });
      rec('② 저장된 번역이 위 · 원문은 아래 작게', f[14].en === 'I moved the lobby plants to the store room.' && f[14].ko === '로비 화분을 창고로 옮겨 두었습니다', JSON.stringify(f[14]));
      rec('② 흔한 말 · 불출 · 정비 시간은 사전으로 바로', f[11].en === '1111: water × 4' && f[12].en === 'Yes, it can be checked' && f[13].en === '1003: please clean between 11 and 15', [f[11].en, f[12].en, f[13].en].join(' | '));
      rec('② 영어로 쓴 글은 그대로', !f[15].en && !f[15].ko && /^1005 toilet is blocked/.test(f[15].all), f[15].all.slice(0, 60));
      rec('② 자동 글: 머리말만 영어 · 이름 그대로', /Cleaning started · 1003 · 정재실/.test(au) && /✓ Cleaning done · 2 rooms · 1003 1005/.test(au) && /↗ Checked out · 1006/.test(au), au.replace(/\s+/g, ' ').slice(0, 200));
      await ctx.close(); }
    { const { ctx, page } = await boot(b, { title: '하우스맨' }, { lang: 'ko', size: { width: 1440, height: 900 } }); await center(page); await page.waitForTimeout(700);
      const k = await page.evaluate(() => ({ ai: window.__ai.length, en: document.querySelectorAll('.chen, .chko, .chtrs, #chatFeed [data-orig] .chen').length, tr: [...document.querySelectorAll('#chatFeed details.chtr summary')].map(e => e.textContent), b: document.querySelector('#chatFeed [data-cid="11"] .chqb').innerHTML.slice(0, 60) }));
      rec('③ 한국어 화면: 번역 부르기 0 · 예전 모양 · [번역 보기]', k.ai === 0 && k.en === 0 && k.tr.length === 1 && k.tr[0] === '번역 보기' && k.b.startsWith('<b class="chroom">1111</b>호 생수 4병'), JSON.stringify(k)); await ctx.close(); }
    // 가짜 서버 함수: 새 판(여러 글 한 번에)
    const NEW = () => { window.__aiFn = async x => { await new Promise(r => setTimeout(r, 60)); return { data: { ok: true, src: 'ai', to: 'en', list: x.items.map(i => ({ msgId: i.msgId, en: 'EN of ' + i.msgId })) }, error: null }; }; };
    const MANY = () => { const L = window.__rows.filter(r => r.kind === 'user').slice(0, 1); for (let i = 0; i < 60; i++) L.push(Object.assign({}, window.__rows.find(r => r.id === 12), { id: 100 + i, tr: null, body: '복도 끝 화분을 옮겨 주시면 좋겠습니다 ' + i })); window.__rows = L; };
    { const { ctx, page } = await boot(b, { title: '룸메이드', name: 'Maria Test' }, { mobile: true, size: { width: 390, height: 844 }, pre: `(${NEW})();(${MANY})()` });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(1500);
      const a = await page.evaluate(() => ({ calls: window.__ai.length, n: window.__ai.map(x => x.items.length), ids: window.__ai.flatMap(x => x.items.map(i => +i.msgId)), body: window.__ai[0] })), f1 = await feed(page);
      const vis = await page.evaluate(() => { const b = document.getElementById('chatFeed').getBoundingClientRect(); return [...document.querySelectorAll('#chatFeed .chmsg')].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > b.top && r.top < b.bottom; }).map(e => +e.dataset.cid); });
      { const g = await page.evaluate(() => { const f = document.getElementById('chatFeed'); return f.scrollHeight - f.clientHeight - f.scrollTop; }); rec('④ 영어로 길어져도 맨 아래에 붙어 있음', g <= 2, '남은 ' + g); }
      rec('④ 보이는 글만 · 묶어서 · 다시 안 부름', a.calls >= 1 && a.calls <= 4 && Math.max(...a.n) <= 10 && new Set(a.ids).size === a.ids.length && a.ids.length < 25 && vis.every(i => f1[i].en === 'EN of ' + i) && a.body.act === 'translate' && a.body.text && a.body.branch === 'SEOCHO', `부름 ${a.calls}번(${a.n}) · 글 ${a.ids.length}/60 · 보이는 ${vis.length}`);
      await page.evaluate(() => { document.getElementById('chatFeed').scrollTop = 0; }); await page.waitForTimeout(1500);
      const c2 = await page.evaluate(() => { const L = window.__ai.flatMap(x => x.items.map(i => +i.msgId)); return { n: L.length, u: new Set(L).size, top: L.includes(100) }; });
      rec('④ 위로 밀면 그때 그 글을', c2.top && c2.n === c2.u && c2.n < 60, JSON.stringify(c2));
      // ⑥ 그리기
      const d = await page.evaluate(async () => { const f = document.getElementById('chatFeed'), K = [...f.children]; let n = 0; const tr0 = OPS.I18n.tr; const t0 = performance.now(); for (let i = 0; i < 20; i++) OPS.Chat.repaint(); const ms = (performance.now() - t0) / 20; const same = [...f.children].filter((e, i) => e === K[i]).length;
        window.__ch.h.INSERT({ new: Object.assign({}, window.__rows[5], { id: 900, body: '새 글입니다 확인 바랍니다 하나' }) }); await new Promise(r => setTimeout(r, 100)); return { ms: +ms.toFixed(1), same, all: K.length, after: [...f.children].filter(e => K.includes(e)).length }; });
      rec('⑥ 다시 그리기: 바뀐 글 칸만 새로', d.same === d.all && d.after >= d.all - 1, JSON.stringify(d)); await ctx.close(); }
    { const { ctx, page } = await boot(b, { title: '룸메이드', name: 'Maria Test' }, { mobile: true, pre: `(${MANY})();window.__aiFn=async()=>({data:{ok:false,code:'limit'},error:null})` });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(1500); await page.evaluate(() => OPS.Chat.repaint()); await page.waitForTimeout(700);
      const f = await feed(page), n = await page.evaluate(() => window.__ai.length); rec('④ 상한 · 실패: 원문 + 작은 안내 · 한 번만 부르고 쉼', n === 1 && f[159].st === 'Translation later' && /^복도 끝/.test(f[159].all), n + '번 · ' + JSON.stringify(f[159])); await ctx.close(); }
    { const { ctx, page } = await boot(b, { title: '룸메이드', name: 'Maria Test' }, { mobile: true, pre: `(${MANY})();window.__aiFn=async x=>({data:{ok:true,src:'ai',to:'en',lang:'ko',text:'OLD '+x.msgId},error:null})` });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(5000);
      const f = await feed(page), A = await page.evaluate(() => window.__ai.map(x => +x.msgId)), ls = await page.evaluate(() => Object.values(localStorage).some(v => /OLD 1/.test(v))); rec('⑤ 옛 함수 + 새 화면: 하나씩 · 이 화면 메모리에만', A.length > 1 && new Set(A).size === A.length && A.every(i => f[i].en === 'OLD ' + i) && !ls, A.join(',')); await ctx.close(); }
    { const { ctx, page } = await boot(b, { kind: 'shared', uid: 'u-shared', name: '키핑' }, { mobile: true, pre: `(${MANY})()` });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(900); rec('⑤ 공용 계정은 AI를 부르지 않음', !(await page.evaluate(() => window.__ai.length)), '부름 0'); await ctx.close(); }
  } catch (e) { rec('시험이 끝까지 돎', false, String(e && e.stack).slice(0, 400)); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `ui-en-chat: ${f}개 실패` : `ui-en-chat: ALL PASS (${R.length})`); process.exit(f ? 1 : 0);
})();
