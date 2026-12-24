// OPS.rtChannel(js/store.js) 시험 — 업무 채팅 · 공지 구독의 구멍 막기(가짜 Supabase). docs/동시사용-50명-점검.md 12장
global.window = global; global.document = { addEventListener() {}, hidden: false }; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.Event = function () {}; console.warn = () => {};
const ROOT = process.argv[2] || require('path').resolve(__dirname, '../..');
require(ROOT + '/js/store.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
function fake() { const sb = { chans: [], channel(name) { const c = { name, sys: [], on(t, f, h) { if (t === 'system') c.sys.push(h); return c; }, subscribe(cb) { c.cb = cb; return c; } }; sb.chans.push(c); return c; }, removeChannel(c) { c.dead = true; c.cb && c.cb('CLOSED'); } }; return sb; }
const sys = (c, status) => c.sys.forEach(h => h({ extension: 'postgres_changes', status, message: status === 'ok' ? 'Subscribed to PostgreSQL' : 'Too many database timeouts' }));
const opt = { ok: 1e9, bad: 1e9 };
(async () => {
  { const sb = fake(), got = []; const h = OPS.rtChannel(sb, 't', () => {}, w => { got.push(w); }, opt);
    sb.chans[0].cb('SUBSCRIBED'); sys(sb.chans[0], 'ok');
    rec('① 구독됨 때 1번 + 실제 준비됨 때 다시 1번 읽음', got.join() === 'sub,ok' && h.up, got.join()); }
  { const sb = fake(), got = []; const h = OPS.rtChannel(sb, 't', () => {}, w => { got.push(w); }, { ok: 1e9, bad: 10 });
    sb.chans[0].cb('SUBSCRIBED'); sys(sb.chans[0], 'error'); await wait(30); h.tick();
    rec('② 서버가 구독을 거절(system error) → 새 구독은 만들지 않고 안전망(짧은 간격)이 채움', sb.chans.length === 1 && !h.up && got.join() === 'sub,tick', `채널 ${sb.chans.length}개 · ${got}`);
    sys(sb.chans[0], 'ok'); await wait(30); h.tick();
    rec('②-b 서버가 나중에 준비되면 다시 읽고 평소 간격으로', h.up && got.join() === 'sub,tick,ok', got.join()); }
  { const sb = fake(), got = []; const h = OPS.rtChannel(sb, 't', () => {}, w => { got.push(w); }, opt); sb.chans[0].cb('SUBSCRIBED'); sys(sb.chans[0], 'ok'); sb.chans[0].cb('CHANNEL_ERROR'); const down = !h.up && !h.joined; sb.chans[0].cb('SUBSCRIBED'); sys(sb.chans[0], 'ok');
    rec('③ 끊겼다가 라이브러리가 다시 붙으면 그때마다 채움 · 채널은 그대로 1개', down && sb.chans.length === 1 && got.join() === 'sub,ok,sub,ok', got.join()); }
  { const sb = fake(), got = []; const h = OPS.rtChannel(sb, 't', () => {}, w => { got.push(w); if (w === 'tick') throw new Error('x'); }, { ok: 40, bad: 10 });
    sb.chans[0].cb('SUBSCRIBED'); sys(sb.chans[0], 'ok'); h.tick(); const a = got.length; await wait(50); h.tick(); const b = got.length; document.hidden = true; await wait(50); h.tick(); const c = got.length; document.hidden = false;
    rec('④ 안전망: 간격이 지나면 읽고 · 화면이 가려져 있으면 쉼 · 읽기 오류가 나도 멈추지 않음', a === 2 && b === 3 && c === 3, `${a} → ${b} → ${c}`); }
  console.log(fails ? `실패 ${fails}` : '모두 통과'); process.exit(fails ? 1 : 0);
})();
