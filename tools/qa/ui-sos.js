// 긴급 알림 띠(결정 485 · DB 규칙 0103, web/sos.js) 화면 시험 — 서버는 흉내(가짜 chat_sos 목록, 밖으로 보내지 않음)
//   ① 띠 = 종류 · 위치 · "119 · 전화가 먼저" · 아직 아무도 확인 안 함 · 글 본문 없음 · 단추 44px
//   ② [확인했습니다] → chat_sos_ack · "✓ 확인함" · 확인한 이름  ③ [잘못 울림] → chat_sos_end(false) → 작은 줄 + [다시 알리기] → chat_sos_reopen
//   ⑩ 0103 없는 서버 = [긴급] 단추 숨김(화면이 먼저 배포되는 동안)
//   ⑨ 한 사람 제한(0103 limited) → 고르는 창에 "전화하세요"
//   ④ [글 보기] → OPS.Chat.open(글 번호)  ⑤ 새 긴급이 오면 긴급 소리(처음 불러올 때는 안 남)  ⑥ 0103 없는 서버 = 띠 없음 · 오류 없음  ⑦ 휴대폰 360 옆 넘침 0
// 이 시험이 보지 못하는 것: 실제 실시간 연결 · 실제 휴대폰 잠금 화면 푸시(대표 확인 목록) · 서버 판정(tools/qa/sql/0103-chat-sos-local-test.sql)
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:8765';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const HTML = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/web/tokens.css"><link rel="stylesheet" href="/web/web.css"><link rel="stylesheet" href="/web/sos.css"></head><body><div id="view">본문</div>
<script src="/web/sos.js"></script></body></html>`;
function stub(opt) {
  return (o => {
    window.__calls = []; window.__snd = [];
    const now = Date.now(), iso = t => new Date(t).toISOString();
    window.__list = o.none ? [] : [{ id: 7, msg_id: 301, kind: 'person', rid: 'main-1713', by_name: '시험프론트', at: iso(now - 120000), armed_at: iso(now - 120000), acks: [], msgs: [302], reopened: [] }];
    window.OPS = { Auth: { kind: 'personal', uid: 'u-me', name: '시험메이드' }, Snd: { play: k => window.__snd.push(k) }, Chat: { open: id => window.__calls.push(['open', id]) },
      SB: { channel: () => ({ on() { return this; }, subscribe() { return this; } }),
        rpc: async (n, a) => {
          window.__calls.push([n, a]);
          if (o.old) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.chat_sos_list' } };
          const L = window.__list, x = L.find(y => a && y.id === a.p_id);
          if (n === 'chat_sos_ack') x.acks.push({ uid: 'u-me', name: '시험메이드', at: iso(Date.now()) });
          if (n === 'chat_sos_end') Object.assign(x, { ended_at: iso(Date.now()), ended_name: '시험메이드', end_why: a.p_why });
          if (n === 'chat_sos_reopen') { x.reopened.push({ name: '시험메이드', was: x.end_why }); Object.assign(x, { ended_at: null, end_why: null, acks: [], armed_at: iso(Date.now()) }); }
          if (n === 'chat_sos_send') return { data: { id: 900, sos: true, limited: !!o.lim } };
          return { data: n === 'chat_sos_list' ? JSON.parse(JSON.stringify(L)) : {} };
        } } };
  })(opt);
}
async function page(b, opt) {
  const ctx = await b.newContext({ viewport: opt.mobile ? { width: 360, height: 760 } : { width: 1280, height: 800 } });
  await ctx.route(BASE + '/sos-test.html*', r => r.fulfill({ contentType: 'text/html', body: HTML }));
  await ctx.addInitScript(stub, opt);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/sos-test.html');
  await p.evaluate(() => window.OPS_SOS.mount()); await p.waitForTimeout(200);
  return { ctx, p, errs };
}
const bar = p => p.evaluate(() => { const b = document.getElementById('sosbar'); return b ? { t: b.innerText, top: Math.round(b.getBoundingClientRect().top),
  hs: [...b.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height)), over: document.documentElement.scrollWidth - innerWidth } : null; });
const calls = p => p.evaluate(() => window.__calls.map(c => c[0]).join(','));
(async () => {
  const b = await chromium.launch();
  { const { ctx, p, errs } = await page(b, {});
    let B = await bar(p);
    rec('① 띠: 종류 · 위치 · 119 한 줄 · 아직 아무도 확인 안 함 · 글 2개 · 본문 없음 · 맨 위', B && /긴급 · 사람이 다침 · 갇힘/.test(B.t) && /본관 1713/.test(B.t) && /119 · 전화가 먼저/.test(B.t) && /아직 아무도 확인하지 않았습니다/.test(B.t) && /글 2개/.test(B.t) && !/쓰러/.test(B.t) && B.top <= 8, B && (B.top + ' ' + B.t));
    rec('① 단추 모두 44px 이상', B && B.hs.length >= 4 && B.hs.every(h => h >= 44), B && B.hs.join(','));
    rec('⑤ 처음 불러올 때는 소리 없음', (await p.evaluate(() => window.__snd.length)) === 0, '');
    await p.click('#sosbar [data-sosack]'); await p.waitForTimeout(150); B = await bar(p);
    rec('② [확인했습니다] → chat_sos_ack · 한 줄로 얇게 · ✓ 확인함 · 이름 · [상황 끝]만', /chat_sos_ack/.test(await calls(p)) && /✓ 확인함/.test(B.t) && /확인: 시험메이드/.test(B.t) && (await p.$$('#sosbar .sosthin')).length === 1 && !/잘못 울림/.test(B.t) && !/119/.test(B.t), B.t);
    await p.click('#sosbar [data-sosmsg]'); await p.waitForTimeout(50);
    rec('④ [글 보기] → OPS.Chat.open(301)', (await p.evaluate(() => JSON.stringify(window.__calls.filter(c => c[0] === 'open')))) === '[["open",301]]', await calls(p));
    await p.click('#sosbar [data-sosend][data-why="end"]'); await p.waitForTimeout(150); B = await bar(p);
    rec('③ (확인한 뒤 얇은 줄) [상황 끝] → chat_sos_end · 작은 줄 "상황 끝 · … 시험메이드" + [다시 알리기]', /chat_sos_end/.test(await calls(p)) && /상황 끝 · 사람이 다침 · 갇힘 · 본관 1713 · 시험메이드/.test(B.t) && /다시 알리기/.test(B.t) && !/119/.test(B.t), B.t);
    await p.click('#sosbar [data-sosre]'); await p.waitForTimeout(150); B = await bar(p);
    rec('③ [다시 알리기] → chat_sos_reopen · 다시 큰 띠 · "다시 알림: 시험메이드"', /chat_sos_reopen/.test(await calls(p)) && /119/.test(B.t) && /다시 알림: 시험메이드/.test(B.t), B.t);
    await p.evaluate(() => { window.__list.push({ id: 8, msg_id: 310, kind: 'fire', rid: null, by_name: '시험시설', at: new Date().toISOString(), armed_at: new Date().toISOString(), acks: [], msgs: [], reopened: [] }); return window.OPS_SOS.load(); });
    await p.waitForTimeout(100); B = await bar(p);
    rec('⑤ 새 긴급(화재 · 호수 없음) → 긴급 소리 · "위치는 글 확인"', (await p.evaluate(() => window.__snd.join(','))).includes('urgent') && /불 · 연기 · 가스/.test(B.t) && /시험시설에게 전화/.test(B.t), await p.evaluate(() => window.__snd.join(',')));
    rec('오류 없음', !errs.length, errs.join(' | '));
    await ctx.close(); }
  { const { ctx, p, errs } = await page(b, { old: true }); const B = await bar(p);
    rec('⑥ 0103 없는 서버 → 띠 없음 · 오류 없음', B === null && !errs.length, JSON.stringify(B) + errs.join('|'));
    const nb = await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div class="chin ro"><button type="button" class="sosbtn">긴급</button><span>공용 계정은 읽기만 합니다. <span class="sosro">[긴급]</span></span></div>');
      const bt = document.querySelector('.chin .sosbtn'), ro = document.querySelector('.chin .sosro');
      return { btn: getComputedStyle(bt).display, ro: getComputedStyle(ro).display, html: window.OPS_SOS.btnHtml(), on: window.OPS_SOS.state().on }; });
    rec('⑩ 0103 없는 서버 → [긴급] 단추 · 공용 계정 "[긴급]" 글 숨김(새로 그려도 없음)', nb.btn === 'none' && nb.ro === 'none' && nb.html === '' && nb.on === false, JSON.stringify(nb));
    await ctx.close(); }
  { const { ctx, p } = await page(b, {}); const v = await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', window.OPS_SOS.btnHtml()); return getComputedStyle(document.querySelector('.sosbtn')).display; });
    rec('⑩ 0103 있는 서버 → [긴급] 단추 보임', v !== 'none', v); await ctx.close(); }
  { const { ctx, p } = await page(b, { none: true }); const B = await bar(p);
    rec('⑥ 긴급이 없으면 띠 없음', B === null, JSON.stringify(B)); await ctx.close(); }
  { const { ctx, p, errs } = await page(b, { mobile: true }); let B = await bar(p);
    const tel = await p.evaluate(() => { const a = document.querySelector('#sosbar a[href="tel:119"]'); return a ? Math.round(a.getBoundingClientRect().height) : 0; });
    rec('⑦ 휴대폰 360: 옆 넘침 0 · 단추 44px · [119 전화](tel:119) 보임', B && B.over <= 0 && B.hs.every(h => h >= 44) && tel >= 44, B && (B.over + ' · ' + B.hs.join(',') + ' · tel ' + tel));
    await p.click('#sosbar [data-sosend][data-why="false"]'); await p.waitForTimeout(150); B = await bar(p);
    rec('③ [잘못 울림] → chat_sos_end(false) · "잘못 울림 · …" + [다시 알리기]', /잘못 울림 · 사람이 다침 · 갇힘 · 본관 1713 · 시험메이드/.test(B.t) && /다시 알리기/.test(B.t), B.t);
    await p.evaluate(() => window.OPS_SOS.pick()); await p.waitForTimeout(50);
    const pk = await p.evaluate(() => { const d = document.getElementById('sospick'); return d ? { t: d.innerText, tel: !!d.querySelector('a[href="tel:119"]') } : null; });
    rec('⑧ 고르는 창: 단추 말 = 띠 말 · [119 전화] · [취소]', pk && /사람이 다침 · 갇힘/.test(pk.t) && /불 · 연기 · 가스/.test(pk.t) && /취소/.test(pk.t) && pk.tel, pk && pk.t);
    await ctx.close(); }
  { const { ctx, p } = await page(b, {}); const tel = await p.evaluate(() => { const a = document.querySelector('#sosbar a[href="tel:119"]'); return a ? getComputedStyle(a).display : 'none'; });
    rec('⑦ PC: [119 전화] 숨김(글만)', tel === 'none', tel); await ctx.close(); }
  { const { ctx, p, errs } = await page(b, { mobile: true, lim: true });
    await p.evaluate(() => window.OPS_SOS.pick()); await p.click('#sospick [data-sospk="fire"]'); await p.waitForTimeout(150);
    const pk = await p.evaluate(() => { const d = document.getElementById('sospick'); return d ? { t: d.innerText, tel: !!d.querySelector('a[href="tel:119"]'), kinds: d.querySelectorAll('[data-sospk=fire],[data-sospk=person]').length } : null; });
    rec('⑨ 한 사람 제한에 걸린 단추 → 창 그대로 "휴대폰 알림은 나가지 않았습니다 — 전화하세요" · [119 전화]', pk && /휴대폰 알림은 나가지 않았습니다/.test(pk.t) && /전화하세요/.test(pk.t) && pk.tel && pk.kinds === 0 && !errs.length, pk && pk.t + errs.join('|'));
    await ctx.close(); }
  await b.close();
  console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})();
