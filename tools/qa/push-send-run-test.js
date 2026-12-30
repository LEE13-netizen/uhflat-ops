// push-send 서버 함수(index.ts)를 그대로 돌려 본다 — Deno · DB · 푸시 서버만 대역. DB가 보내는 'chat-deliveries' 요청이 200이고 기기에 1건 나가는지
//   형 표기는 Node가 지운다(node:module stripTypeScriptTypes, Node 22.13+). 실제 Deno 배포 · 실제 휴대폰은 시험 DB에서 따로 본다
// 쓰는 법: node tools/qa/push-send-run-test.js [저장소]
const fs = require('fs'), path = require('path'), mod = require('node:module');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..'), F = path.join(ROOT, 'supabase/functions');
let bad = 0; const rec = (ok, n, d) => { if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${n}${d ? ' — ' + d : ''}`); };
if (!mod.stripTypeScriptTypes) { console.log('[FAIL] 이 Node에는 stripTypeScriptTypes가 없어 시험하지 못함(22.13 이상 필요)'); process.exit(1); }
const LOG = [], SENT = [], SEC = 'x'.repeat(32), U = '11111111-2222-4333-8444-555555555555';
const admin = { rpc: async (n, a) => { LOG.push([n, a]);
  if (n === 'chat_fn_secret_ok') return { data: a.p === SEC }; if (n === 'push_vapid_get') return { data: JSON.stringify({ jwk: {}, pub: 'P' }) };
  if (n === 'push_targets') return { data: a.p_uids.map((uid, i) => ({ id: i + 1, uid })) }; if (n === 'push_log_start') return /^[a-z][a-z0-9_]{0,19}$/.test(a.p_kind) ? { data: 7 } : { data: null, error: { message: 'kind check' } }; return { data: null }; } };
(async () => {
  let src = mod.stripTypeScriptTypes(fs.readFileSync(path.join(F, 'push-send/index.ts'), 'utf8'), { mode: 'transform' });
  let handler; const Deno = { env: { get: k => (k === 'SUPABASE_SERVICE_ROLE_KEY' ? 'srk' : undefined) }, serve: f => (handler = f) };
  for (const m of src.matchAll(/await import\("\.\.\/(_shared\/[^"]+\.js)"\);/g)) require(path.join(F, m[1]));   // 함수가 부르는 파일을 그대로
  src = src.replace(/^import .*$/gm, '').replace(/await import\([^)]*\);/g, '');
  globalThis.OPS.WebPush.send = async (s, p, o) => { SENT.push({ uid: s.uid, ...p, ...o }); return { status: 'sent', http: 201 }; };
  const quiet = { log() {}, error: x => LOG.push(['console', x]) };
  new Function('Deno', 'adminClient', 'json', 'cors', 'BRANCH', 'createClient', 'console', src)(Deno, () => admin, (c, b) => ({ c, b }), {}, 'SEOCHO', () => null, quiet);
  const call = (b, h) => handler(new Request('http://x/', { method: 'POST', headers: h || { 'x-ops-secret': SEC }, body: JSON.stringify(b) }));
  const msg = (kind, o) => ({ act: 'send', branch: 'SEOCHO', uids: [U], kind, ref: '123', title: '불출 · 1203', body: '본관 1203 생수 2', url: '?chat=123', tag: 'chat-123', urgent: false, ...o });
  for (const [k, want] of [['chat', 'chat'], ['chat-deliveries', 'chat_deliveries'], ['chat-tasks', 'chat_tasks'], ['chat-lostFound', 'chat_lostfound'], ['sos', 'sos'], ['sos_warn', 'sos_warn']]) {
    LOG.length = SENT.length = 0; const r = await call(msg(k)), lg = (LOG.find(x => x[0] === 'push_log_start') || [])[1] || {};
    rec(r.c === 200 && r.b.sent === 1 && lg.p_kind === want && lg.p_ref === '123' && SENT[0].u === '?chat=123' && SENT[0].g === 'chat-123' && SENT[0].l === 7, `${k}: 200 · 1건 보냄 · 기록 ${want}`, JSON.stringify(r)); }
  LOG.length = SENT.length = 0; let r = await call(msg('chat', { url: '#HK' })); rec(r.c === 400 && r.b.field === 'url' && !SENT.length && LOG.some(x => x[0] === 'console' && /url/.test(x[1]) && !/1203/.test(x[1])), '주소가 틀리면 400 · 함수 기록에 칸 이름만', JSON.stringify(r));
  r = await call(msg('chat'), { 'x-ops-secret': 'y'.repeat(32) }); rec(r.c === 403 && !SENT.length, '비밀이 틀리면 403', '');
  console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
