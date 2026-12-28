// 채팅 재고 · 양쪽 확정(2026-12-21 결정 389 · 390~397, DB 규칙 0092) — js/chatparse.js · web/chat-data.js · web/chat.js
//   ① 묻는 글 미리보기 "→ 재고 물음 · 바스 · 페이스" · 결과 줄 [답하기](남의 물음)
//   ② 답장 자동 연결: 키핑이 "천 장 7백 장"만 써도 최근 재고 물음에 짝지음 → 보낸 해석 = 재고 · 본관 · 바스 1000 · 페이스 700 · p_reply = 묻는 글
//   ③ 결과 줄: 보낸 사람 ✓ · 물어본 사람 ○ → 물어본 사람 [확정] → stock_chat_confirm → "✓ 재고에 남음(참고)"
//   ④ 그 글의 쪽이 아닌 사람(다른 직원)은 [확정] 없음 · [고치기]로 품목 · 수 · 동 고침 → chat_parse_edit · 동 모름 → [본관]
//   서버는 화면 안 가짜(0092 규칙 요약) — 실제 권한 · 거절은 tools/qa/sql/0092-chat-stock-local-test.sql
const { open, chromium, go } = require('./ui-common.js');
const shut = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const now = () => new Date(Date.parse('2026-12-02T01:00:00Z')).toISOString();
async function boot(b, auth, rows, ok0) {
  const { ctx, page, log } = await open(b, { role: auth.dept === 'HK' ? 'hk' : 'fo', time: '2026-12-02T10:30:00+09:00' });
  await page.evaluate(([auth, rows, ok0]) => {
    window.__calls = []; window.__rows = rows.map(r => Object.assign({ lang: null, tr: null, parse: null, photos: [], deleted_at: null, rooms: [], bld: 'main', mention_uids: [], mention_depts: [], kind: 'user', reply_to: null }, r));
    window.__ok = ok0 || {};   // 글 → { 쪽: {by, uid} }
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: [auth.dept || 'FO'] }, auth);
    const q = tbl => { const st = { f: [], ord: null, lim: null };
      const api = { select() { return api; }, order(c, o) { st.ord = o && o.ascending; return api; }, limit(n) { st.lim = n; return api; },
        lt(c, v) { st.f.push(r => r[c] < v); return api; }, gte(c, v) { st.f.push(r => r[c] >= v); return api; }, gt(c, v) { st.f.push(r => r[c] > v); return api; }, eq(c, v) { st.f.push(r => r[c] === v); return api; }, is(c, v) { st.f.push(r => r[c] == null); return api; },
        maybeSingle() { return run().then(x => ({ data: x.data[0] || null, error: x.error })); }, then(res, rej) { return run().then(res, rej); } };
      const run = async () => {
        if (tbl === 'ops_docs') return { data: [{ data: JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}').main || {} }], error: null };
        if (tbl === 'chat_dict' || tbl === 'chat_pins') return { data: [], error: null };
        if (tbl === 'stock_items') return { data: [{ id: 'large', cat: 'linen', name: '바스 타월', unit: '장', on_: true }, { id: 'small', cat: 'linen', name: '페이스 타월', unit: '장', on_: true }, { id: 'water', cat: 'supply', name: '생수', unit: '병', on_: true }, { id: 'xa1', cat: 'etc', name: '샴푸 리필', unit: '통', on_: true }], error: null };
        if (tbl === 'chat_reads') return { data: [], error: null };
        if (tbl === 'profiles') return { data: [{ user_id: 'u-me', name: '시험' }], error: null };
        let L = window.__rows.filter(r => st.f.every(f => f(r))).sort((a, b) => st.ord ? a.id - b.id : b.id - a.id);
        if (st.lim) L = L.slice(0, st.lim);
        return { data: L.map(r => Object.assign({}, r)), error: null };
      };
      return api; };
    const status = id => { const m = window.__rows.find(r => r.id === id), q = m && m.reply_to && window.__rows.find(r => r.id === m.reply_to);
      const asker = q && q.parse && q.parse.ask && q.uid !== m.uid ? q.uid : null, sides = asker ? ['writer', 'asker'] : ['writer', 'mgr'], ok = window.__ok[id] || {};
      return { sides, asker, ok, done: sides.every(s => ok[s]), kind: sides.every(s => ok[s]) ? 'note' : null }; };
    OPS.SB = {
      from: q,
      rpc: async (fn, args) => {
        window.__calls.push([fn, JSON.parse(JSON.stringify(args))]);
        if (fn === 'chat_send') {
          const id = Math.max(...window.__rows.map(r => r.id)) + 1;
          window.__rows.push({ id, at: new Date().toISOString(), uid: OPS.Auth.uid, name: OPS.Auth.name, dept: OPS.Auth.dept, kind: 'user', body: args.p_body.trim(), rooms: [], bld: 'main', mention_uids: [], mention_depts: [], client_id: args.p_client_id,
            lang: null, tr: null, parse: args.p_parse || null, photos: [], deleted_at: null, reply_to: args.p_reply || null });
          return { data: { id, dup: false }, error: null };
        }
        if (fn === 'chat_read') return { data: args.p_last, error: null };
        if (fn === 'chat_need' || fn === 'chat_ref_status') return { data: [], error: null };
        if (fn === 'chat_parse_edit') { const r = window.__rows.find(x => x.id === args.p_id); r.parse = args.p_parse; return { data: { id: r.id }, error: null }; }
        if (fn === 'stock_chat_status') { const o = {}; args.p_ids.forEach(id => { const m = window.__rows.find(r => r.id === id); if (m && m.parse && m.parse.kind === 'stock' && !m.parse.ask) o[id] = status(id); }); return { data: o, error: null }; }
        if (fn === 'stock_chat_confirm') { const s = status(args.p_msg), m = window.__rows.find(r => r.id === args.p_msg);
          const side = m.uid === OPS.Auth.uid ? 'writer' : s.asker === OPS.Auth.uid ? 'asker' : null; if (!side) return { data: null, error: { code: '42501', message: '이 재고는 보낸 사람과 물어본 사람이 확정합니다' } };
          (window.__ok[args.p_msg] = window.__ok[args.p_msg] || {})[side] = { by: OPS.Auth.name, uid: OPS.Auth.uid }; const t = status(args.p_msg);
          return { data: t.done ? { msg: args.p_msg, side, done: true, kind: 'note', n: m.parse.lines.length } : { msg: args.p_msg, side, done: false, wait: t.sides.filter(x => !t.ok[x]) }, error: null }; }
        return { data: null, error: { code: 'x', message: 'no' } };
      },
      channel() { const c = { h: {}, on(ev, f, cb) { c.h[f.event] = cb; return c; }, subscribe(cb) { window.__ch = c; setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }
    };
  }, [auth, rows, ok0 || null]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/chat.css' }); await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/ops-board.css' });
    for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  }
  await page.evaluate(async () => { await window.OPS_CHAT.mount(); OPS.Chat.all(true); });   /* 588: 모든 글을 「자세히」로 — 평소 모양은 ui-chat-quiet */
  await page.waitForTimeout(500);
  await shut(page); await go(page, 'center'); await page.waitForTimeout(700); await shut(page);
  return { ctx, page, log };
}
const line = (page, id) => page.evaluate(id => { const b = document.querySelector(`[data-chsel="${id}"]`); const r = b && b.querySelector('.chres'); return r ? r.textContent.replace(/\s+/g, ' ').trim() : ''; }, id);
(async () => {
  const b = await chromium.launch();
  try {
    // A. 키핑(보낸 사람): 프론트 물음(30)이 있을 때 "천 장 7백 장"
    const ASK = { kind: 'stock', ask: true, lines: [{ id: 'large' }, { id: 'small' }] };
    const A = await boot(b, { dept: 'HK', uid: 'u-hk1', name: '시험메이드', homeB: 'main' }, [{ id: 30, at: now(), uid: 'u-fo1', name: '시험프론트', dept: 'FO', body: '수건 전체 재고 확인 부탁드립니다', parse: ASK }]);
    let t = await line(A.page, 30);
    rec('① 남의 재고 물음 결과 줄 · [답하기]', /재고 물음 · 바스 타월 · 페이스 타월/.test(t) && /답하기/.test(t), t);
    await A.page.fill('#chatIn', ''); await A.page.type('#chatIn', '천 장 7백 장'); await A.page.waitForTimeout(300);
    const pv = await A.page.evaluate(() => document.getElementById('chatPrev').textContent);
    rec('②-1 미리보기 = 재고 · 본관 · 바스 타월 1,000장 · 페이스 타월 700장 · 시험프론트님 물음에 답', /재고 · 본관 · 바스 타월 1,000장 · 페이스 타월 700장/.test(pv) && /시험프론트님 물음에 답/.test(pv), pv);
    await A.page.click('#chatSend'); await A.page.waitForTimeout(1500);
    const sent = await A.page.evaluate(() => window.__calls.filter(x => x[0] === 'chat_send').pop()[1]);
    rec('②-2 보낸 해석 = stock · main · large 1000 · small 700 · p_reply 30', sent.p_reply === 30 && sent.p_parse.kind === 'stock' && sent.p_parse.b === 'main' && JSON.stringify(sent.p_parse.lines) === JSON.stringify([{ id: 'large', qty: 1000, unit: '장' }, { id: 'small', qty: 700, unit: '장' }]), JSON.stringify(sent));
    const id = await A.page.evaluate(() => Math.max(...window.__rows.map(r => r.id)));
    await A.page.waitForTimeout(600);
    // 보낸 사람 [확정]
    await A.page.evaluate(id => { const x = document.querySelector(`[data-chsok="${id}"]`); if (x) x.click(); }, id); await A.page.waitForTimeout(900);
    t = await line(A.page, id);
    rec('②-3 보낸 사람 [확정] → 보낸 사람 ✓ · 물어본 사람 ○ · 내 확정 취소', /보낸 사람 ✓ 시험메이드/.test(t) && /물어본 사람 ○/.test(t) && /내 확정 취소/.test(t), t);
    const rows = await A.page.evaluate(() => [window.__rows, window.__ok]);
    await A.ctx.close();
    // B. 프론트(물어본 사람): 같은 글 → [확정] → 재고에 남음
    const B = await boot(b, { dept: 'FO', uid: 'u-fo1', name: '시험프론트' }, rows[0], rows[1]);
    await B.page.waitForTimeout(800);
    t = await line(B.page, id);
    rec('③-1 물어본 사람 화면: 보낸 사람 ✓ · 물어본 사람 ○ · [확정]', /보낸 사람 ✓/.test(t) && /물어본 사람 ○/.test(t) && /확정/.test(t), t);
    await B.page.evaluate(id => { const x = document.querySelector(`[data-chsok="${id}"]`); if (x) x.click(); }, id); await B.page.waitForTimeout(900);
    t = await line(B.page, id);
    const c = await B.page.evaluate(() => window.__calls.filter(x => x[0] === 'stock_chat_confirm').map(x => x[1].p_msg));
    rec('③-2 [확정] → stock_chat_confirm · "✓ 재고에 남음(참고)"', c.length === 1 && /✓ 재고에 남음\(참고\)/.test(t), t + ' / ' + JSON.stringify(c));
    await B.ctx.close();
    // C. 다른 프론트 직원: 쪽이 아님 → [확정] 없음 · 자기 글은 [고치기] · 동 모름 → [본관]
    const C = await boot(b, { dept: 'FO', uid: 'u-fo2', name: '시험프론트2' }, [{ id: 40, at: now(), uid: 'u-hk1', name: '시험메이드', dept: 'HK', body: '바스 재고 1000', parse: { kind: 'stock', b: 'main', lines: [{ id: 'large', qty: 1000 }] } },
      { id: 41, at: now(), uid: 'u-fo2', name: '시험프론트2', dept: 'FO', body: '샴푸 리필 재고 3통', parse: { kind: 'stock', need: 'bld', lines: [{ id: 'xa1', qty: 3, unit: '통' }] } },
      { id: 42, at: now(), uid: 'u-fo2', name: '시험프론트2', dept: 'FO', body: '생수 재고 3박스', parse: { kind: 'chat' } },
      { id: 43, at: now(), uid: 'u-fo2', name: '시험프론트2', dept: 'FO', body: 'water stock 3', parse_src: 'ai', parse: { kind: 'stock', b: 'main', lines: [{ id: 'water', qty: 3 }] } },
      { id: 44, at: now(), uid: 'u-fo2', name: '시험프론트2', dept: 'FO', body: 'stock bath 50, water 3', parse_src: 'ai', parse: { kind: 'stock', b: 'main', lines: [{ id: 'large', qty: 50 }, { id: 'water', qty: 3 }] } }]);
    t = await line(C.page, 40);
    rec('④-1 쪽이 아닌 직원: [확정] 없음 · 보낸 사람 ○ · 재고 관리자 ○', !/>확정</.test(await C.page.evaluate(() => (document.querySelector('[data-chsel="40"] .chres') || {}).innerHTML || '')) && /재고 관리자 ○/.test(t), t);
    await C.page.click('[data-chsbld="41|main"]'); await C.page.waitForTimeout(800);
    const e1 = await C.page.evaluate(() => window.__calls.filter(x => x[0] === 'chat_parse_edit').pop());
    rec('④-2 동 모름 → [본관] → chat_parse_edit b main · need 빠짐', e1 && e1[1].p_parse.b === 'main' && !e1[1].p_parse.need, JSON.stringify(e1));
    await C.page.click('[data-chsfix="41"]'); await C.page.waitForTimeout(400);
    await C.page.fill('.chsedit [data-chsq="0"]', '4'); await C.page.selectOption('.chsedit [data-chsi="1"]', 'small'); await C.page.fill('.chsedit [data-chsq="1"]', '18');
    await C.page.click('[data-chssave="41"]'); await C.page.waitForTimeout(800);
    const e2 = await C.page.evaluate(() => window.__calls.filter(x => x[0] === 'chat_parse_edit').pop());
    rec('④-3 [고치기] → 샴푸 리필(기타) 4 · 페이스 18 저장', e2 && JSON.stringify(e2[1].p_parse.lines) === JSON.stringify([{ id: 'xa1', qty: 4 }, { id: 'small', qty: 18 }]), JSON.stringify(e2));
    // 비품 재고(2026-12-25 대표 지시 "하단에 비품관리는 뺴버려"): 글로만
    const ask = await C.page.evaluate(() => [42, 43].map(i => { const r = document.querySelector(`[data-chsel="${i}"] .chres`); return [r ? r.textContent : '', r ? r.querySelectorAll('button').length : -1]; }));
    rec('⑥-1 비품만 있는 재고 글(규칙 · AI): "따로 세지 않습니다 — 글로만 남음" · 단추 없음', ask.every(x => /비품\(생수 3(박스)?\) 재고는 따로 세지 않습니다 — 글로만 남음/.test(x[0]) && x[1] === 0), JSON.stringify(ask));
    t = await line(C.page, 44); rec('⑥-2 섞인 글: 바스 50만 확정 대상 · 생수는 글로만', /재고 · 본관 · 바스 타월 50 — /.test(t) && /비품\(생수 3\)/.test(t), t);
    await C.page.click('[data-chsok="44"]'); await C.page.waitForTimeout(900);
    const e3 = await C.page.evaluate(() => window.__calls.filter(x => ['chat_parse_edit', 'stock_chat_confirm'].includes(x[0])).slice(-2));
    rec('⑥-3 [확정] = 린넨만 남긴 해석으로 고친 뒤 확정', e3[0][0] === 'chat_parse_edit' && JSON.stringify(e3[0][1].p_parse.lines) === JSON.stringify([{ id: 'large', qty: 50 }]) && !('sup' in e3[0][1].p_parse) && e3[1][0] === 'stock_chat_confirm', JSON.stringify(e3));
    const snd = async s => { await C.page.fill('#chatIn', ''); await C.page.type('#chatIn', s); await C.page.waitForTimeout(300); const pv = await C.page.evaluate(() => document.getElementById('chatPrev').textContent); await C.page.click('#chatSend'); await C.page.waitForTimeout(1200); return [pv, await C.page.evaluate(() => window.__calls.filter(x => x[0] === 'chat_send').pop()[1].p_parse)]; };
    const s1 = await snd('본관 생수 재고 3박스 남았어요'), s2 = await snd('본관 재고 바스 1000 생수 3박스');
    rec('⑥-4 보내기: 비품만 = 대화로(확인 필요에 안 올라감) · 섞이면 바스만, sup 칸은 안 보냄', /글로만 남음/.test(s1[0]) && s1[1].kind === 'chat' && s2[1].kind === 'stock' && s2[1].lines.map(l => l.id).join() === 'large' && !('sup' in s2[1]) && /글로만 남음/.test(s2[0]), JSON.stringify([s1, s2]));
    const errs = C.log.concat(A.log, B.log).filter(x => /pageerror/.test(x));
    rec('⑤ 화면 오류 없음', !errs.length, errs.slice(0, 2).join(' | ') || '0');
    await C.ctx.close();
  } finally { await b.close(); }
  const ok = R.every(Boolean); console.log(`결과: ${ok ? '통과' : '실패'} (${R.filter(Boolean).length}/${R.length})`); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
