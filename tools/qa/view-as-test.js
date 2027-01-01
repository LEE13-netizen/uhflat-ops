// 2027-01-01 대표 지시 636 「직원 화면 보기」 — 지나가는 요청 표 · 읽기 목록 = 서버 규칙(SQL) 대조. 사용: node view-as-test.js <저장소>
//   ① 저장 · 계정 바꾸기 · 서버 함수는 막힘, 읽기는 지나감  ② READ의 함수는 SQL에서 업무 기록을 쓰지 않음(조회 기록 · 기한 지난 손님 정보 정리만)
//   ③ 화면이 부르는 모든 rpc가 READ이거나 "쓰는 것"으로 알려져 있음 → 새 읽기 함수를 READ에 안 넣으면 여기서 알려 줌
const fs = require('fs'), path = require('path'), ROOT = process.argv[2] || path.join(__dirname, '..', '..'); let bad = 0;
const ok = (n, v, x) => { if (!v) bad++; console.log(`[${v ? 'PASS' : 'FAIL'}] ${n}${x ? ' — ' + x : ''}`); };
const w = { OPS_CONFIG: { env: 'staging', supabaseUrl: 'https://x.supabase.co' } }; global.document = { addEventListener() {}, getElementById() { return null; } };
new Function('window', 'sessionStorage', fs.readFileSync(ROOT + '/web/view-as.js', 'utf8'))(w, { getItem: () => null, setItem() {}, removeItem() {} });
const V = w.OPS_VIEW, U = 'https://x.supabase.co';
const T = [['GET', '/rest/v1/ops_docs?select=*', '', 1], ['HEAD', '/rest/v1/tasks', '', 1], ['POST', '/rest/v1/ops_docs', '{}', 0], ['PATCH', '/rest/v1/ops_docs?id=eq.1', '{}', 0], ['DELETE', '/rest/v1/ops_docs?id=eq.1', '', 0], ['PUT', '/rest/v1/x', '', 0],
  ['POST', '/rest/v1/rpc/guest_board', '{}', 1], ['POST', '/rest/v1/rpc/ops_merge', '{}', 0], ['POST', '/rest/v1/rpc/chat_send', '{}', 0], ['POST', '/rest/v1/rpc/chat_sos_ack', '{}', 0], ['POST', '/rest/v1/rpc/push_subscribe', '{}', 0], ['POST', '/rest/v1/rpc/audit_undo', '{}', 0], ['POST', '/rest/v1/rpc/settle_sheet_salt', '{}', 0], ['POST', '/rest/v1/rpc/brand_new_fn', '{}', 0],
  ['POST', '/auth/v1/token?grant_type=refresh_token', '{}', 1], ['GET', '/auth/v1/user', '', 1], ['PUT', '/auth/v1/user', '{}', 0], ['POST', '/auth/v1/logout', '', 1],
  ['POST', '/functions/v1/change-pin', '{}', 0], ['POST', '/functions/v1/staff-admin', '{"action":"list"}', 1], ['POST', '/functions/v1/staff-admin', '{"action":"update"}', 0], ['POST', '/functions/v1/staff-admin', undefined, 0], ['POST', '/functions/v1/invoice-mail', '{}', 0], ['POST', '/functions/v1/push-send', '{}', 0],
  ['GET', '/storage/v1/object/authenticated/a/b.jpg', '', 1], ['POST', '/storage/v1/object/a/b.jpg', '', 0], [undefined, '/rest/v1/x', '', 1], ['post', '/rest/v1/x', '', 0]];
const wrong = T.filter(t => V._pass(t[0], U + t[1], t[2]) !== !!t[3]); ok(`① 요청 ${T.length}가지`, !wrong.length, wrong.map(t => t.slice(0, 2).join(' ')).join(' / '));
const fn = {}, dir = ROOT + '/supabase/migrations/';
fs.readdirSync(dir).filter(f => /\.sql$/.test(f)).sort().forEach(f => { const s = fs.readFileSync(dir + f, 'utf8'), re = /create or replace function (public|private)\.([a-z_0-9]+)\s*\([\s\S]*?\$(\w*)\$([\s\S]*?)\$\3\$/gi; let m; while ((m = re.exec(s))) fn[m[1] + '.' + m[2]] = m[4]; });
const writes = (k, seen = new Set()) => { const o = new Set(); if (seen.has(k) || !fn[k]) return o; seen.add(k); const b = fn[k].replace(/--.*$/gm, ''); for (const m of b.matchAll(/\b(?:insert\s+into|delete\s+from)\s+([a-z_.]+)|\bupdate\s+([a-z_.]+)(?:\s+(?:as\s+)?[a-z]+)?\s+set\b/gi)) o.add((m[1] || m[2]).replace(/^(public|private)\./, '')); for (const m of b.matchAll(/\b(?:private|public)\.([a-z_0-9]+)\s*\(/g)) ['private.', 'public.'].forEach(p => writes(p + m[1], seen).forEach(x => o.add(x))); return o; };
const FINE = new Set(['guest_view_log', 'guest_info', 'papa_rides', 'papa_pax']);   // 누가 봤는지 기록 · 기한 지난 손님 정보 지우기(읽을 때마다 원래 도는 것)
const leak = [...V._read].map(k => [k, [...writes('public.' + k)].filter(t => !FINE.has(t))]).filter(x => x[1].length), none = [...V._read].filter(k => !fn['public.' + k]);
ok(`② 읽기 목록 ${V._read.size}개는 업무 기록을 쓰지 않음`, !leak.length && !none.length, JSON.stringify(leak) + (none.length ? ' 없는 함수 ' + none : ''));
const src = ['js', 'web', 'settle'].flatMap(d => fs.readdirSync(path.join(ROOT, d)).filter(f => /\.(js|html)$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, d, f), 'utf8'))).join('\n');
const used = new Set([...src.matchAll(/["'`]([a-z]+_[a-z_0-9]+)["'`]/g)].map(m => m[1]).filter(k => fn['public.' + k])), miss = [...used].filter(k => !V._read.has(k) && ![...writes('public.' + k)].length);
ok(`③ 화면이 부르는 함수 ${used.size}개: 읽기인데 목록에 빠진 것 0`, !miss.length, miss.join(', '));
console.log(bad ? 'SOME FAIL' : 'ALL PASS'); process.exit(bad ? 1 : 0);
