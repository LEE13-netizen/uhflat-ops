// 업무 채팅 — 보내지 못한 글이 사라지지 않음(2026-12-20 조사: 운영 대표 글이 서버에 닿지 않고 화면에만 있다가 사라짐, 「기록이 하나도 사라지면 안 됨」). 가짜 서버로 화면만 시험
//   ① 서버 답 없음 → 점선 카드 "아직 안 보내짐 · 보내는 중…" · 이 기기에 글이 남음(계정 열쇠)
//   ② 15초 지나면 "아직 안 보내짐 · …보내지 못했습니다" + [다시 보내기]
//   ③ 새로 불러오면 되살아남 → 같은 보내기 번호로 1번 자동 다시 보냄 → 서버 1줄 · 이 기기 보관 지움
//   ④ 첫 요청이 서버에 닿았는데 답만 끊김 → [다시 보내기] → 서버가 그 줄(dup)을 돌려줌 → 1줄
//   ⑤ 다른 계정으로 들어오면 남의 못 보낸 글은 안 보이고 보내지도 않음 · 24시간 지난 보관은 지움
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const ROWS = [{ id: 11, at: '2026-12-01T23:50:00Z', uid: 'u-hk1', name: '시험메이드', dept: 'HK', kind: 'user', body: '어제 글', rooms: [], bld: 'annex', mention_uids: [], mention_depts: [] }];
async function boot(b, auth, keep) {
  const { ctx, page, log } = await open(b, { role: 'fo', keep });
  await page.evaluate(([auth, rows]) => {
    window.__calls = []; window.__rows = rows.map(r => Object.assign({ lang: null, tr: null, parse: null, photos: [], deleted_at: null }, r)); window.__ch = null;
    window.__hang = 0; window.__storeHang = 0;
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: ['FO'] }, auth);
    OPS.centerGo = () => false;
    const q = tbl => { const st = { f: [], ord: null, lim: null };
      const api = { select() { return api; }, order(c, o) { st.ord = o && o.ascending; return api; }, limit(n) { st.lim = n; return api; }, is() { return api; },
        lt(c, v) { st.f.push(r => r[c] < v); return api; }, gt(c, v) { st.f.push(r => r[c] > v); return api; }, eq(c, v) { st.f.push(r => r[c] === v); return api; },
        maybeSingle() { return run().then(x => ({ data: x.data[0] || null, error: x.error })); }, then(res, rej) { return run().then(res, rej); } };
      const run = async () => {
        if (tbl === 'chat_reads') return { data: [], error: null };
        if (tbl === 'profiles') return { data: [{ user_id: 'u-me', name: '시험' }], error: null };
        if (tbl !== 'chat_msgs') return { data: [], error: null };
        let L = window.__rows.filter(r => st.f.every(f => f(r))).sort((a, b) => st.ord ? a.id - b.id : b.id - a.id);
        if (st.lim) L = L.slice(0, st.lim);
        return { data: L.map(r => Object.assign({}, r)), error: null };
      };
      return api; };
    const store = args => { const dup = window.__rows.find(r => r.client_id === args.p_client_id && r.uid === OPS.Auth.uid);
      if (dup) return { id: dup.id, dup: true };
      const id = Math.max(...window.__rows.map(r => r.id)) + 1;
      window.__rows.push({ id, at: new Date().toISOString(), uid: OPS.Auth.uid, name: OPS.Auth.name, dept: OPS.Auth.dept, kind: 'user', body: args.p_body.trim(), rooms: [], bld: 'common', mention_uids: [], mention_depts: [], client_id: args.p_client_id, lang: null, tr: null, parse: null, photos: [], deleted_at: null });
      return { id, dup: false }; };
    OPS.SB = {
      from: q,
      rpc: async (fn, args) => {
        window.__calls.push([fn, JSON.parse(JSON.stringify(args))]);
        if (fn === 'chat_send') {
          if (window.__hang > 0) { window.__hang--; return new Promise(() => {}); }   // 서버에 안 닿음(답 없음)
          if (window.__storeHang > 0) { window.__storeHang--; store(args); return new Promise(() => {}); }   // 서버는 저장, 답만 끊김
          return { data: store(args), error: null };
        }
        if (fn === 'chat_read') return { data: args.p_last, error: null };
        return { data: null, error: { code: 'x', message: 'no' } };
      },
      channel() { const c = { on() { return c; }, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }
    };
  }, [auth, ROWS]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/chat.css' });
    await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/chat.js' });
  }
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); });
  await page.evaluate(() => window.OPS_CHAT.mount());
  await page.waitForTimeout(500);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  return { ctx, page, log };
}
const calls = (page, fn) => page.evaluate(f => window.__calls.filter(c => c[0] === f).map(c => c[1]), fn);
const kept = (page, uid) => page.evaluate(u => { try { return JSON.parse(localStorage.getItem('ops.chat.unsent.' + u) || 'null'); } catch (e) { return 'bad'; } }, uid);
const openChat = async page => { await page.locator('#chatBtn').click(); await page.waitForTimeout(300); };
const sendText = async (page, t) => { await page.locator('#chatIn').fill(t); await page.locator('#chatSend').click(); await page.waitForTimeout(300); };

(async () => {
  const b = await chromium.launch();
  try {
    const T = '요즘 2층 복도가 좀 시끄럽다는데요';
    const { ctx, page, log } = await boot(b, { uid: 'u-me' });
    await openChat(page);
    await page.evaluate(() => { window.__hang = 1; });
    await sendText(page, T);
    const card = page.locator('#chatFeed .chmsg.pend', { hasText: T });
    const k1 = await kept(page, 'u-me');
    const style = await card.locator('.bub').evaluate(e => getComputedStyle(e).borderTopStyle);
    rec('① 답 없음 → "아직 안 보내짐 · 보내는 중…" 점선 카드 · 이 기기에 남음', (await card.count()) === 1 && /아직 안 보내짐 · 보내는 중/.test(await card.innerText()) && style === 'dashed'
      && Array.isArray(k1) && k1.length === 1 && k1[0].body === T, JSON.stringify(k1) + ' · ' + style);
    await page.clock.fastForward(16000); await page.waitForTimeout(300);
    rec('② 15초 → 실패 표시 + [다시 보내기] · 보관 그대로', (await page.locator('#chatFeed .chmsg.pend.fail [data-chre]').count()) === 1 && /보내지 못했습니다/.test(await card.innerText())
      && ((await kept(page, 'u-me')) || []).length === 1, await card.innerText());
    const cid1 = (await calls(page, 'chat_send'))[0].p_client_id;
    await page.close();

    // ③ 새로 불러오기(같은 기기 · 같은 계정)
    { const { page: p2 } = await boot(b, { uid: 'u-me' }, ctx);
      await p2.waitForTimeout(400);
      const s = await calls(p2, 'chat_send');
      await openChat(p2);
      const shown = await p2.locator('#chatFeed .chmsg', { hasText: T }).count(), pend = await p2.locator('#chatFeed .chmsg.pend').count();
      const rows = await p2.evaluate(t => window.__rows.filter(r => r.body === t).length, T);
      rec('③ 새로 불러오면 되살아남 → 같은 보내기 번호로 자동 1번 → 서버 1줄 · 보관 지움', s.length === 1 && s[0].p_client_id === cid1 && s[0].p_body === T && rows === 1 && shown === 1 && pend === 0
        && (await kept(p2, 'u-me')) === null, `send ${s.length} · rows ${rows} · pend ${pend}`);

      // ④ 서버는 저장했는데 답만 끊김 → 다시 보내기 = 그 줄(dup) · 1줄
      await p2.evaluate(() => { window.__storeHang = 1; });
      await sendText(p2, '본관 1208호 수건 2개');
      await p2.clock.fastForward(16000); await p2.waitForTimeout(300);
      const failed = await p2.locator('#chatFeed .chmsg.pend.fail').count();
      await p2.locator('[data-chre]').click(); await p2.waitForTimeout(400);
      const s4 = (await calls(p2, 'chat_send')).slice(-2);
      const rows4 = await p2.evaluate(() => window.__rows.filter(r => r.body === '본관 1208호 수건 2개').length);
      rec('④ 답만 끊김 → [다시 보내기] → 같은 번호 · 서버 1줄 · 화면 1장', failed === 1 && s4.length === 2 && s4[0].p_client_id === s4[1].p_client_id && rows4 === 1
        && (await p2.locator('#chatFeed .chmsg', { hasText: '본관 1208호 수건 2개' }).count()) === 1 && !(await p2.locator('#chatFeed .chmsg.pend').count()), `rows ${rows4} · fail ${failed}`);

      // ⑤ 다른 계정 · 24시간
      await p2.evaluate(() => { const now = Date.now();
        localStorage.setItem('ops.chat.unsent.u-me', JSON.stringify([{ k: 'cmeabc12345', body: '내 못 보낸 글', at: new Date(now).toISOString(), ment: [] }]));
        localStorage.setItem('ops.chat.unsent.u-old', JSON.stringify([{ k: 'coldabc12345', body: '오래된 글', at: new Date(now - 25 * 3600e3).toISOString(), ment: [] }])); });
      await p2.close();
      const { page: p3 } = await boot(b, { uid: 'u-other', name: '다른직원' }, ctx);
      await p3.waitForTimeout(400); await openChat(p3);
      const s5 = await calls(p3, 'chat_send');
      rec('⑤ 다른 계정: 남의 못 보낸 글 안 보임 · 안 보냄 · 그 계정 보관은 남김 · 24시간 지난 보관 지움', s5.length === 0 && !(await p3.locator('#chatFeed', { hasText: '내 못 보낸 글' }).count())
        && ((await kept(p3, 'u-me')) || []).length === 1 && (await kept(p3, 'u-old')) === null, `send ${s5.length}`);
      await p3.close(); }
    const errs = log.filter(l => /pageerror/.test(l));
    rec('오류 없음', !errs.length, errs.join(' | ') || '0');
    await ctx.close();
  } finally { await b.close(); }
  const f = R.filter(x => !x).length;
  console.log(f ? `ui-chat-unsent: ${f}개 실패` : `ui-chat-unsent: ALL PASS (${R.length})`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
