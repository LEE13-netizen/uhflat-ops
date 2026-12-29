// 업무 채팅(web/chat.js, DB 규칙 0074, 결정 289 ~ 294) — 가짜 서버(표 읽기 · rpc · 실시간 흉내)로 화면만 시험한다
//   ① 서버에 chat_msgs가 없으면(0074 전) 단추 없음
//   ② 안 읽은 수(남의 글만) → 열면 날짜 줄 · 호수 굵게 · 읽음(chat_read 마지막 번호) · 수 0
//   ③ 보내기: [보내기] 1번 → chat_send(글 · 보내기 번호) · 칸 비움 · 글 보임
//   ④ 실패 → 한국어 이유 + [다시 보내기] → 같은 보내기 번호로 다시(서버가 1줄로)
//   ⑤ 실시간: 열려 있을 때 새 글이 바로 보임 · 닫혀 있으면 수만 늘어남
//   ⑥ 거르기: 키핑(담당 동 신관) 처음 칩 = [내 동] → 본관 글 숨김 · [전체]로 보임 · 해석 칸이 없으면 하자 · 분실물 · 인수인계 칩 없음
//   ⑦ 공용 계정 = 읽기만(입력 칸 없음 · 안내 한 줄)
//   ⑧ 지우기: 내 글을 누르면 [이 글 지우기] → chat_delete · "지운 글" · 남의 글(일반 직원)은 단추 없음
//   ⑨ @부르기: "@시" 치면 이름 고르기 → 글에 "@시험키핑장 " · 보낼 때 부른 사람 번호가 실림
//   ⑩ 휴대폰: 키핑 단순 화면에 둥근 단추 · 창이 화면 폭 안(넘침 0) · 누르는 칸 44px · 뒤로가기로 닫힘
//   ⑪ 사진(0077, 2026-12-19): [사진] → 2장 고름 → 줄임(JPEG) · 보낼 사진 줄 · 안내 문구 → 글 없이 보내기 = "📷 사진 2장" · 올리기 2번 · chat_photo_set → 글 안 사진 · 크게 보기
//      올리기 실패 → "사진 다시 올리기" → 이미 올라간 것은 그대로 · 나머지 올림 · 6장째는 막힘
const { open, chromium } = require('./ui-common.js');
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
    OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험', owner: false, head: false, lead: false, dept: 'FO', homeB: '', allowed: [auth.dept || 'FO'] }, auth);   // allowed = 실제 로그인과 같게(채팅이 붙으면 앱이 메뉴를 다시 그림)
    OPS.centerGo = () => false;   // 2026-12-18: 이 시험은 떠 있는 채팅 창(단순 화면 · 커맨드 센터가 없는 곳)을 본다 — 커맨드 센터 쪽은 ui-center
    const q = tbl => { const st = { tbl, f: [], ord: null, lim: null };
      const api = { select() { return api; }, order(c, o) { st.ord = o && o.ascending; return api; }, limit(n) { st.lim = n; return api; },
        lt(c, v) { st.f.push(r => r[c] < v); return api; }, gt(c, v) { st.f.push(r => r[c] > v); return api; }, eq(c, v) { st.f.push(r => r[c] === v); return api; },
        maybeSingle() { return run().then(x => ({ data: x.data[0] || null, error: x.error })); }, then(res, rej) { return run().then(res, rej); } };
      const run = async () => {
        if (opt.missing && tbl === 'chat_msgs') return { data: null, error: { code: 'PGRST205', message: "Could not find the table 'public.chat_msgs'" } };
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
          window.__rows.push({ id, at: new Date().toISOString(), uid: OPS.Auth.uid, name: OPS.Auth.name, dept: OPS.Auth.dept, kind: 'user', body: args.p_body.trim(), rooms: [], bld: 'common', mention_uids: args.p_mentions || [], mention_depts: [], client_id: args.p_client_id, lang: null, tr: null, parse: null, photos: [], deleted_at: null });
          return { data: { id, dup: false }, error: null };
        }
        if (fn === 'chat_photo_set') { const r = window.__rows.find(x => x.id === args.p_id); r.photos = args.p_names.slice(); return { data: r.photos, error: null }; }
        if (fn === 'chat_read') return { data: args.p_last, error: null };
        if (fn === 'chat_delete') { const r = window.__rows.find(x => x.id === args.p_id); r.body = ''; r.deleted_at = new Date().toISOString(); return { data: { id: r.id }, error: null }; }
        return { data: null, error: { code: 'x', message: 'no' } };
      },
      storage: { from(bk) { return {
        async upload(name, blob) { window.__up = window.__up || []; window.__up.push([bk, name, blob.type, blob.size]);
          window.__files = window.__files || {};
          window.__inflight = (window.__inflight || 0) + 1; window.__peak = Math.max(window.__peak || 0, window.__inflight);   // 동시에 올리는 장 수(결정 423: 최대 3)
          await new Promise(r => setTimeout(r, window.__upMs || 0)); window.__inflight--;
          if (window.__upFailNames && window.__upFailNames.includes(name)) { window.__upFailNames = window.__upFailNames.filter(x => x !== name); return { data: null, error: { message: 'Network error' } }; }
          if (window.__upFail > 0) { window.__upFail--; return { data: null, error: { message: 'Network error' } }; }
          if (window.__files[name]) return { data: null, error: { message: 'The resource already exists', statusCode: '409' } };
          window.__files[name] = 1; return { data: { path: name }, error: null }; },
        // 2026-12-21: 화면은 서명 주소를 쓰지 않는다(0077 정책이 서명을 거절 — 운영에서 깨진 그림). 서명을 부르면 운영처럼 장마다 거절
        async createSignedUrls(paths) { window.__signed = (window.__signed || 0) + 1; return { data: paths.map(p => ({ path: p, error: 'Either the object does not exist or you do not have access to it', signedURL: null, signedUrl: null })), error: null }; },
        async createSignedUrl() { window.__signed = (window.__signed || 0) + 1; return { data: null, error: { message: 'Object not found' } }; },
        async download(p) { window.__dl = (window.__dl || 0) + 1;
          if (window.__dlFail > 0) { window.__dlFail--; return { data: null, error: { message: 'Object not found' } }; }
          if (window.__dlBroken > 0) { window.__dlBroken--; return { data: new Blob(['not an image'], { type: 'image/jpeg' }), error: null }; }
          const b = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));
          return { data: new Blob([b], { type: 'image/gif' }), error: null }; } }; } },
      channel() { const c = { h: {}, on(ev, f, cb) { if (ev === 'system') c.sys = cb; else c.h[f.event] = cb; return c; }, subscribe(cb) { if (c.h.INSERT || !window.__ch) window.__ch = c; (window.__chs = window.__chs || []).push(c); setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }
    };
  }, [auth, ROWS, opt]);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) {
    await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/chat.css' });
    await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/chat.js' });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  }
  if (!opt.mobile) await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const t = document.querySelector('[data-tab="work"]'); if (t) t.click(); });   // 2026-12-18: 다른 메뉴를 본 뒤라 채팅이 붙어도 커맨드 센터로 넘어가지 않음(이 시험 = 떠 있는 창)
  await page.evaluate(() => window.OPS_CHAT.mount());
  await page.waitForTimeout(500);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });   // 채팅이 붙은 뒤 앱이 다시 그리며 띄운 근무 시작 창
  return { ctx, page, log };
}
const vis = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s)].some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }), sel);
const calls = (page, fn) => page.evaluate(f => window.__calls.filter(c => c[0] === f).map(c => c[1]), fn);
const push = (page, row) => page.evaluate(r => { const x = Object.assign({ lang: null, tr: null, parse: null, photos: [], deleted_at: null, rooms: [], mention_uids: [], mention_depts: [], bld: 'common' }, r); window.__rows.push(x); window.__ch.h.INSERT({ new: x }); }, row);

(async () => {
  const b = await chromium.launch();
  try {
    // ① 0074 전
    { const { ctx, page } = await boot(b, { dept: 'FO' }, { missing: true });
      rec('① 0074 전 단추 없음', !(await page.locator('#chatBtn').count()) && !(await vis(page, '#chatFab')), 'chatBtn ' + (await page.locator('#chatBtn').count()));
      await ctx.close(); }

    // ⑤-b 실시간이 놓친 글(50명 점검 12장): 글 21은 알림이 안 옴 → 22가 먼저 옴 → 서버 "실제 준비됨"이 오면 21도 보임 · 지운 글도 맞춰짐
    { const { ctx, page } = await boot(b, { dept: 'FO', uid: 'u-me', name: '시험' }, { read: 14 });
      await page.locator('#chatBtn').click(); await page.waitForTimeout(300);
      await page.evaluate(() => { const d = { lang: null, tr: null, parse: null, photos: [], deleted_at: null, rooms: [], mention_uids: [], mention_depts: [], bld: 'common', kind: 'user', uid: 'u-hk1', name: '시험메이드', dept: 'HK', at: new Date().toISOString() };
        window.__rows.push(Object.assign({ id: 21, body: '놓친 글 하나' }, d)); const n = Object.assign({ id: 22, body: '그다음 글' }, d); window.__rows.push(n); window.__ch2 = window.__chs.find(c => c.h.INSERT); window.__ch2.h.INSERT({ new: n }); Object.assign(window.__rows.find(r => r.id === 12), { body: '', deleted_at: d.at }); });
      await page.waitForTimeout(300); const t1 = await page.locator('#chatFeed').innerText();
      await page.evaluate(() => window.__ch2.sys({ extension: 'postgres_changes', status: 'ok' })); await page.waitForTimeout(500); const t2 = await page.locator('#chatFeed').innerText();
      rec('⑤-b 놓친 글: 서버 준비됨 뒤 채워짐 · 그 사이 지운 글도 반영', !/놓친 글 하나/.test(t1) && /그다음 글/.test(t1) && /놓친 글 하나/.test(t2) && t2.indexOf('놓친 글 하나') < t2.indexOf('그다음 글') && !/1713 생수 3병/.test(t2), t2.slice(-160).replace(/\s+/g, ' '));
      await ctx.close(); }

    // ②~⑤ · ⑧ · ⑨ 프론트(PC)
    { const { ctx, page, log } = await boot(b, { dept: 'FO', uid: 'u-me', name: '시험' }, { read: 11 });
      const badge = await page.locator('#chatBtn .chbadge').textContent();
      rec('② 안 읽은 수 = 남의 사람 글 2(자동 글 · 읽은 글 빼고)', badge === '2' && await vis(page, '#chatBtn'), 'badge ' + badge);
      await page.locator('#chatBtn').click(); await page.waitForTimeout(400);
      const feed = await page.locator('#chatFeed').innerText();
      const r2 = await calls(page, 'chat_read');
      rec('② 열면 날짜 줄 · 글 · 자동 글 · 호수 굵게 · 읽음 14 · 수 0', /12월 2일\(수\)/.test(feed) && /1713 생수 3병/.test(feed) && /1203 청소 시작/.test(feed) && (await page.locator('#chatFeed .chroom', { hasText: '1713' }).count()) === 1
        && r2.some(c => c.p_last === 14) && (await page.locator('#chatBtn .chbadge').isHidden()), JSON.stringify(r2));
      await page.locator('#chatIn').fill('  913 수건 2장 부탁드려요  '); await page.locator('#chatSend').click(); await page.waitForTimeout(400);
      const s1 = await calls(page, 'chat_send');
      rec('③ 보내기 1번 → chat_send · 칸 비움 · 글 보임', s1.length === 1 && s1[0].p_body === '913 수건 2장 부탁드려요' && /^[A-Za-z0-9_-]{8,40}$/.test(s1[0].p_client_id)
        && (await page.locator('#chatIn').inputValue()) === '' && (await page.locator('#chatFeed .chmsg.me', { hasText: '913 수건 2장' }).count()) === 1, JSON.stringify(s1));
      await page.evaluate(() => { window.__fail = 1; });
      await page.locator('#chatIn').fill('1405 시설 확인 바랍니다'); await page.locator('#chatSend').click(); await page.waitForTimeout(400);
      const errShown = await page.locator('#chatFeed .chmsg.pend .err').count();
      await page.locator('[data-chre]').click(); await page.waitForTimeout(400);
      const s2 = await calls(page, 'chat_send');
      rec('④ 실패 → 이유 + [다시 보내기] → 같은 보내기 번호 · 1줄', errShown === 1 && s2.length === 3 && s2[1].p_client_id === s2[2].p_client_id
        && (await page.locator('#chatFeed .chmsg', { hasText: '1405 시설 확인' }).count()) === 1 && !(await page.locator('#chatFeed .chmsg.pend').count()), s2.map(x => x.p_client_id).join(' / '));
      await push(page, { id: 40, at: '2026-12-02T00:30:00Z', uid: 'u-hkh', name: '시험키핑장', dept: 'HK', kind: 'user', body: '실시간 새 글' }); await page.waitForTimeout(300);
      const liveIn = await page.locator('#chatFeed', { hasText: '실시간 새 글' }).count();
      await page.locator('[data-chclose]').click(); await page.waitForTimeout(200);
      await push(page, { id: 41, at: '2026-12-02T00:31:00Z', uid: 'u-hkh', name: '시험키핑장', dept: 'HK', kind: 'user', body: '닫힌 뒤 글' }); await page.waitForTimeout(300);
      rec('⑤ 실시간: 열림 = 바로 보임 · 닫힘 = 수 1', liveIn === 1 && (await page.locator('#chatBtn .chbadge').textContent()) === '1', 'badge ' + await page.locator('#chatBtn .chbadge').textContent());
      await page.locator('#chatBtn').click(); await page.waitForTimeout(300);
      await page.locator('#chatFeed .chmsg.me .bub', { hasText: '913 수건 2장' }).click(); await page.waitForTimeout(200);
      const delBtn = await page.locator('[data-chdel]').count();
      await page.locator('#chatFeed .chmsg:not(.me) .bub', { hasText: '실시간 새 글' }).click(); await page.waitForTimeout(200);
      const otherDel = await page.locator('[data-chdel]').count();
      await page.locator('#chatFeed .chmsg.me .bub', { hasText: '913 수건 2장' }).click(); await page.waitForTimeout(200);
      await page.locator('[data-chdel]').click(); await page.waitForTimeout(400);
      rec('⑧ 내 글 [이 글 지우기] → chat_delete · "지운 글" · 남의 글은 단추 없음', delBtn === 1 && otherDel === 0 && (await calls(page, 'chat_delete')).length === 1 && (await page.locator('#chatFeed .chmsg.del').count()) === 1, `내 ${delBtn} · 남 ${otherDel}`);
      await page.locator('#chatIn').fill(''); await page.locator('#chatIn').pressSequentially('@시', { delay: 20 }); await page.waitForTimeout(200);
      const pick = await page.locator('[data-chpick="u-hkh"]').count();
      if (pick) await page.locator('[data-chpick="u-hkh"]').click();
      await page.locator('#chatIn').pressSequentially('1203 확인 부탁', { delay: 10 }); await page.locator('#chatSend').click(); await page.waitForTimeout(400);
      const s3 = (await calls(page, 'chat_send')).pop();
      rec('⑨ @부르기: 이름 고르기 → "@시험키핑장 " · 부른 사람 번호 실림', pick === 1 && s3 && s3.p_body === '@시험키핑장 1203 확인 부탁' && JSON.stringify(s3.p_mentions) === '["u-hkh"]', JSON.stringify(s3));
      const errs = log.filter(l => /pageerror/.test(l));
      rec('오류 없음', !errs.length, errs.join(' | ') || '0');
      await ctx.close(); }

    // ⑥ 키핑(담당 동 신관) 거르기
    { const { ctx, page } = await boot(b, { dept: 'HK', uid: 'u-hk9', name: '시험키핑둘', homeB: 'annex' });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(300);
      const chips = await page.locator('#chatChips button').allTextContents();
      const on = await page.locator('#chatChips [aria-pressed="true"]').textContent();
      const f1 = await page.locator('#chatFeed').innerText();
      await page.locator('[data-chchip="all"]').click(); await page.waitForTimeout(200);
      const f2 = await page.locator('#chatFeed').innerText();
      rec('⑥ 키핑 처음 [내 동] = 신관 글만 · [전체]면 본관 글도 · 해석 칩 없음', on === '내 동' && /1405 수건/.test(f1) && !/1713 생수/.test(f1) && /1713 생수/.test(f2) && chips.join(',') === '전체,내 동,내 부서,나', chips.join(','));
      await ctx.close(); }

    // ⑦ 공용 계정
    { const { ctx, page } = await boot(b, { kind: 'legacy', dept: 'FO', uid: 'u-pin', label: '프론트' });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(300);
      rec('⑦ 공용 계정 = 읽기만(입력 칸 없음 · 안내)', !(await page.locator('#chatIn').count()) && /공용 계정은 읽기만/.test(await page.locator('#chatInBox').innerText()) && /1713 생수/.test(await page.locator('#chatFeed').innerText()), '');
      await ctx.close(); }

    // ⑪ 사진
    { const { ctx, page, log } = await boot(b, { dept: 'FO', uid: 'u-me', name: '시험' }, { read: 14 });
      await page.evaluate(() => OPS.Chat.open()); await page.waitForTimeout(300);
      const mk = n => ({ name: n + '.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==', 'base64') });
      const camOk = await vis(page, '#chatCam'); const acc = await page.getAttribute('#chatFile', 'accept'); const mul = await page.getAttribute('#chatFile', 'multiple');
      await page.setInputFiles('#chatFile', [mk('a'), mk('b')]); await page.waitForTimeout(600);
      const thumbs = await page.locator('#chatAtt .chatt-i').count(); const note = await page.locator('#chatAtt').innerText();
      await page.locator('#chatSend').click(); await page.waitForTimeout(800);
      const s = (await calls(page, 'chat_send')).pop(); const set = (await calls(page, 'chat_photo_set')).pop(); const up = await page.evaluate(() => window.__up || []);
      const shown = await page.locator('#chatFeed .chmsg.me .chph img').count();
      rec('⑪ [사진] → 2장 → 줄 · 안내 → 보내기 = "📷 사진 2장" · 올리기 2(JPEG) · chat_photo_set · 글 안 사진 2', camOk && acc === 'image/*' && mul !== null && thumbs === 2 && /도어락/.test(note)
        && s && s.p_body === '📷 사진 2장' && up.length === 2 && up.every(u => u[0] === 'work-photos' && u[2] === 'image/jpeg' && /^SEOCHO\/c\/\d+-[12]\.jpg$/.test(u[1]))
        && set && set.p_names.length === 2 && shown === 2 && (await page.locator('#chatAtt').isHidden()), JSON.stringify({ camOk, acc, thumbs, s: s && s.p_body, up: up.map(u => u[1]), set, shown }));
      await page.locator('#chatFeed .chmsg.me .chph').first().click(); await page.waitForTimeout(200);
      const viewOn = await vis(page, '#phZoom img');
      await page.mouse.click(4, 120); await page.waitForTimeout(200);
      rec('⑪ 사진 누름 → 크게 보기 → 사진 밖 바탕을 누르면 닫힘', viewOn && (await page.locator('#phZoom').isHidden()), String(viewOn));
      // ⑪-b 보이기(2026-12-21 운영 깨진 그림): 서명 주소 없이 받기(download) → 기기 안 주소 · 받기 실패 · 그림 깨짐 · 1장
      const imgs = () => page.$$eval('#chatFeed .chph img', L => L.map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })));
      const im1 = await imgs(); const signed = await page.evaluate(() => window.__signed || 0);
      rec('⑪-b 여러 장: 그림 = 기기 안 주소(blob) · 모두 실제로 읽힘 · 서명 주소 안 부름', im1.length === 2 && im1.every(x => /^blob:/.test(x.src) && x.ok) && signed === 0, JSON.stringify({ im1, signed }));
      const one = async (body, setup) => { await page.evaluate(setup);
        await page.evaluate(b => { const id = Math.max(...window.__rows.map(r => r.id)) + 1; const r = { id, at: new Date().toISOString(), uid: 'u-other', name: '다른', dept: 'HK', kind: 'user', body: b, rooms: [], bld: 'common', mention_uids: [], mention_depts: [], client_id: 'k' + id, lang: null, tr: null, parse: null, photos: ['SEOCHO/c/' + id + '-1.jpg'], deleted_at: null }; window.__rows.push(r); window.__ch.h.INSERT({ new: r }); }, body);
        await page.waitForTimeout(700); return page.locator('#chatFeed .chmsg', { hasText: body }); };
      const m1 = await one('사진 한 장', () => {});
      rec('⑪-b 1장: 그림 1개 · 읽힘', (await m1.locator('.chph img').count()) === 1 && await m1.locator('.chph img').evaluate(i => /^blob:/.test(i.getAttribute('src')) && i.naturalWidth > 0), '');
      const m2 = await one('받기 실패 사진', () => { window.__dlFail = 1; });
      const t2 = await m2.locator('.chphs').innerText(); const bad2 = await page.$$eval('#chatFeed img', L => L.filter(i => i.getAttribute('src') === 'x' || (i.complete && !i.naturalWidth)).length);
      rec('⑪-b 받기 실패 → 깨진 그림 대신 "사진을 불러오지 못했습니다 · 다시" · <img src="x"> 0', /사진을 불러오지 못했습니다/.test(t2) && /다시/.test(t2) && !(await m2.locator('img').count()) && bad2 === 0, JSON.stringify({ t2, bad2 }));
      await m2.locator('[data-chphload]').click(); await page.waitForTimeout(600);
      rec('⑪-b [다시] → 다시 받아 그림이 보임', (await m2.locator('.chph img').count()) === 1 && !(await m2.locator('[data-chphload]').count()), '');
      const m3 = await one('깨진 파일 사진', () => { window.__dlBroken = 1; });
      await page.waitForTimeout(400);
      const t3 = await m3.locator('.chphs').innerText();
      rec('⑪-b 받았지만 그림으로 못 읽음 → "사진을 불러오지 못했습니다 · 다시"(깨진 그림 0)', /사진을 불러오지 못했습니다/.test(t3) && !(await m3.locator('img').count()), t3);
      // 크게 보기: 열어 둔 사이 그림을 못 받으면 창 안에 안내 + [다시]
      await page.evaluate(() => { window.__dlFail = 1; });
      await page.evaluate(() => { const b = document.querySelector('[data-chph]'); b.dataset.chph = 'SEOCHO/c/999999-1.jpg'; });   // 아직 안 받은 사진을 크게 보기
      await page.locator('[data-chph="SEOCHO/c/999999-1.jpg"]').click(); await page.waitForTimeout(600);
      const vt = await page.locator('#phZoom').innerText(); const vImg = await page.locator('#phZoom img:not([hidden])').count();
      rec('⑪-b 크게 보기 받기 실패 → 창 안 "사진을 불러오지 못했습니다" · [다시] · 깨진 그림 0', /사진을 불러오지 못했습니다/.test(vt) && /다시/.test(vt) && vImg === 0, vt.replace(/\s+/g, ' '));
      await page.locator('#phZoom [data-phz="reload"]').click(); await page.waitForTimeout(600);
      rec('⑪-b 크게 보기 [다시] → 그림이 보임(창은 열린 채)', (await page.locator('#phZoom img:not([hidden])').count()) === 1 && !(await page.locator('#phZoom').isHidden()), '');
      await page.locator('#phZoom [data-phz="close"]').click(); await page.waitForTimeout(150);
      rec('⑪-b 크게 보기 [닫기]', await page.locator('#phZoom').isHidden(), '');
      // 올리기 실패 → 다시 올리기
      await page.evaluate(() => { window.__upFail = 1; window.__up = []; });
      await page.setInputFiles('#chatFile', [mk('c'), mk('d')]); await page.waitForTimeout(600);
      await page.locator('#chatIn').fill('1203 욕실 사진'); await page.locator('#chatSend').click(); await page.waitForTimeout(800);
      const retryBtn = await page.locator('[data-chphre]').count(); const msg1 = await page.locator('#chatMsg').innerText();
      if (retryBtn) await page.locator('[data-chphre]').click(); await page.waitForTimeout(800);
      const set2 = (await calls(page, 'chat_photo_set')).pop(); const up2 = await page.evaluate(() => window.__up.map(u => u[1]));
      rec('⑪ 올리기 실패 → "사진 다시 올리기" → 2장 모두 붙음 · 단추 사라짐', retryBtn === 1 && /사진/.test(msg1) && set2 && set2.p_names.length === 2 && !(await page.locator('[data-chphre]').count())
        && (await page.locator('#chatFeed .chmsg.me', { hasText: '1203 욕실 사진' }).locator('.chph img').count()) === 2, JSON.stringify({ retryBtn, msg1, set2, up2 }));
      await page.setInputFiles('#chatFile', Array.from({ length: 21 }, (_, i) => mk('x' + i))); await page.waitForTimeout(2500);
      rec('⑪ 21장 고르면 20장만 · "20장까지" 안내 · "20/20장"(결정 423)', (await page.locator('#chatAtt .chatt-i').count()) === 20 && /20장까지/.test(await page.locator('#chatMsg').innerText()) && /20\/20장/.test(await page.locator('#chatAtt').innerText()), String(await page.locator('#chatAtt .chatt-i').count()));
      await page.locator('#chatAtt [data-chatrm]').first().click(); await page.waitForTimeout(150);
      rec('⑪ [빼기] → 19장', (await page.locator('#chatAtt .chatt-i').count()) === 19, '');
      await page.locator('#chatAtt [data-chatrm]').first().click(); await page.waitForTimeout(150);   // 18장
      await page.setInputFiles('#chatFile', [mk('y1'), mk('y2')]); await page.waitForTimeout(400);   // 다시 20장
      // ⑪-c 20장 보내기: 동시에 최대 3장 · "n/20" 진행 · 일부(2장) 실패 → 그 2장만 다시 · 글 안 4열 접기 "+n" · 크게 보기 ‹ ›
      const sendId = await page.evaluate(() => Math.max(...window.__rows.map(r => r.id)) + 1);
      await page.evaluate(id => { window.__up = []; window.__peak = 0; window.__upMs = 120; window.__upFailNames = ['SEOCHO/c/' + id + '-4.jpg', 'SEOCHO/c/' + id + '-17.jpg']; }, sendId);
      await page.locator('#chatIn').fill('1203 사진 20장'); await page.locator('#chatSend').click();
      let progSeen = '';
      for (let k = 0; k < 30 && !progSeen; k++) { await page.waitForTimeout(60); progSeen = await page.evaluate(() => { const e = document.querySelector('[data-chphprog]'); return e ? e.textContent : ''; }); }
      await page.waitForTimeout(1800);
      const up20 = await page.evaluate(() => ({ n: window.__up.length, peak: window.__peak })); const set20 = (await calls(page, 'chat_photo_set')).pop();
      const msg20 = page.locator('#chatFeed .chmsg.me', { hasText: '1203 사진 20장' });
      const failTxt = await msg20.innerText().catch(() => '');
      rec('⑪-c 20장: 동시에 최대 3장 · "사진 올리는 중 n/20" · 실패 2장 빼고 18장 붙음 · "2장을 올리지 못했습니다" + [못 올린 사진 다시 올리기]',
        up20.n === 20 && up20.peak <= 3 && up20.peak >= 2 && /사진 올리는 중 \d+\/20/.test(progSeen) && set20 && set20.p_names.length === 18 && !set20.p_names.some(x => /-(4|17)\.jpg$/.test(x))
        && /2장을 올리지 못했습니다/.test(failTxt) && (await msg20.locator('[data-chphre]').count()) === 1, JSON.stringify({ up20, progSeen, set: set20 && set20.p_names.length, failTxt: failTxt.slice(-80) }));
      await page.evaluate(() => { window.__up = []; window.__upMs = 0; });
      await msg20.locator('[data-chphre]').click(); await page.waitForTimeout(800);
      const upR = await page.evaluate(() => window.__up.map(u => u[1])); const setR = (await calls(page, 'chat_photo_set')).pop();
      rec('⑪-c [못 올린 사진 다시 올리기] → 그 2장(4 · 17번)만 다시 올림 · 20장 붙음(번호 순) · 단추 사라짐',
        upR.length === 2 && upR.every(x => /-(4|17)\.jpg$/.test(x)) && setR && setR.p_names.length === 20 && !(await msg20.locator('[data-chphre]').count()), JSON.stringify({ upR, set: setR && setR.p_names.length }));
      const gridN = await msg20.locator('.chphs.grid .chph[data-chph]').count(), moreT = await msg20.locator('[data-chphmore]').innerText().catch(() => '');
      const cols = await msg20.locator('.chphs.grid').evaluate(e => getComputedStyle(e).gridTemplateColumns.split(' ').length).catch(() => 0);
      const dl0 = await page.evaluate(() => window.__dl || 0);
      rec('⑪-c 글 안: 4열 · 사진 7칸 + "+13" · 받기는 보이는 칸만', gridN === 7 && moreT.trim() === '+13' && cols === 4, JSON.stringify({ gridN, moreT, cols, dl0 }));
      await msg20.locator('[data-chphmore]').click(); await page.waitForTimeout(600);
      const all20 = await msg20.locator('.chph img').count();
      rec('⑪-c "+13" 누름 → 20장 모두 보임', all20 === 20 && !(await msg20.locator('[data-chphmore]').count()), String(all20));
      await msg20.locator('.chph[data-chph]').first().click(); await page.waitForTimeout(300);
      const v1 = await page.locator('#phZoom .num').innerText().catch(() => '');
      await page.locator('#phZoom [data-phz="next"]').click(); await page.waitForTimeout(300);
      const v2 = await page.locator('#phZoom .num').innerText().catch(() => ''); const v2img = await page.locator('#phZoom img:not([hidden])').count();
      await page.locator('#phZoom [data-phz="prev"]').click(); await page.locator('#phZoom [data-phz="prev"]').click(); await page.waitForTimeout(300);
      const v3 = await page.locator('#phZoom .num').innerText().catch(() => '');
      await page.locator('#phZoom [data-phz="close"]').click(); await page.waitForTimeout(150);
      rec('⑪-c 크게 보기 1/20 → › 2/20(그림) → ‹‹ 20/20 · [닫기]', v1 === '1/20' && v2 === '2/20' && v2img === 1 && v3 === '20/20' && (await page.locator('#phZoom').isHidden()), JSON.stringify({ v1, v2, v3 }));
      const errs = log.filter(l => /pageerror/.test(l));
      rec('⑪ 오류 없음', !errs.length, errs.join(' | ') || '0');
      await ctx.close(); }

    // ⑩ 휴대폰 · 키핑 단순 화면
    { const { ctx, page } = await boot(b, { dept: 'HK', uid: 'u-hk1', name: '시험메이드', homeB: 'annex', role: 'staff' }, { mobile: true });
      const fsimple = await page.evaluate(() => document.body.classList.contains('fsimple'));
      const fab = await vis(page, '#chatFab');
      // 2026-12-19 대표 지시(Ops 11기 전달 "메이드 우측 채팅 톡방을 커맨드센터로 표기 확실하기"): 룸메이드 화면 단추 = 커맨드 센터 아이콘 + 글자, 창 제목도 같은 이름
      const cc0 = await page.evaluate(() => { const f = document.getElementById('chatFab'), r = f ? f.getBoundingClientRect() : null; return { maid: !!document.querySelector('#fsView.fshk .fsbar #chatFab'), t: f ? f.innerText.replace(/\s+/g, ' ').trim() : '', svg: f ? !!f.querySelector('.chfi svg') : false, h: r ? Math.round(r.height) : 0, inV: r ? r.right <= innerWidth && r.left >= 0 : false }; });
      if (fab) await page.locator('#chatFab').click(); else await page.evaluate(() => OPS.Chat.open());
      await page.waitForTimeout(400);
      const cc1 = await page.evaluate(() => { const h = document.querySelector('#chatPane .chhead h2'); return { h: h && h.firstChild ? h.firstChild.nodeValue : '', aria: document.getElementById('chatPane').getAttribute('aria-label') }; });
      rec('⑩-0 룸메이드 화면: 아래 단추 줄(.fsbar) 안의 칸 = 아이콘 + 「커맨드 센터」(56px 이상 · 화면 안) · 열린 창 제목도 「커맨드 센터」', cc0.maid && /^커맨드 센터/.test(cc0.t) && cc0.svg && cc0.h >= 56 && cc0.inV && cc1.h === '커맨드 센터' && cc1.aria === '커맨드 센터', JSON.stringify({ cc0, cc1 }));
      const m = await page.evaluate(() => { const p = document.getElementById('chatPane').getBoundingClientRect(); const over = [...document.querySelectorAll('#chatPane *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); }).length;
        const small = [...document.querySelectorAll('#chatPane button, #chatPane textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 43.5 && !e.closest('.chmsg'); }).map(e => e.className || e.id);
        return { w: Math.round(p.width), vw: innerWidth, over, small }; });
      await page.goBack(); await page.waitForTimeout(300);
      rec('⑩ 휴대폰: 단순 화면 아래 줄 단추 · 창 폭 = 화면 · 넘침 0 · 44px · 뒤로가기 닫힘', (!fsimple || fab) && m.w === m.vw && m.over === 0 && !m.small.length && (await page.locator('#chatPane').isHidden()), JSON.stringify(Object.assign({ fsimple, fab }, m)));
      await ctx.close(); }
  } catch (e) { rec('시험 실행', false, e.message.slice(0, 300)); }
  await b.close();
  const f = R.filter(x => !x).length;
  console.log(f ? `ui-chat: ${f}개 실패` : `ui-chat: ALL PASS (${R.length})`);
  process.exit(f ? 1 : 0);
})();
