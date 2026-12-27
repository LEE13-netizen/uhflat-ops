// DB(채팅 트리거 · 긴급 알림)가 push-send로 보내는 줄을 supabase/migrations에서 모두 뽑아 서버 함수가 거절하지 않는지 본다
//   왜: 2026-12-24 — DB는 'chat-deliveries', 함수는 소문자 · 숫자 · 밑줄만 받아 불출 · 시설 업무 알림이 조용히 400(트리거는 답을 읽지 않음)
//   ① 보내는 줄마다 칸(branch · uids · kind · ref · title · url · tag)을 실제 값 모양으로 풀어 _shared/push-check.js check에 넣음 → 거절 0
//   ② 맞춘 종류 이름이 push_log 표의 검사(0035 kind check)도 통과 · 서로 다른 종류가 같은 이름이 되지 않음 · 이미 맞던 이름은 그대로
//   ③ 새 규칙에 이 시험이 모르는 모양이 생기면 실패(조용히 건너뛰지 않음) — VAL에 값 모양을 더한다
//   ④ 정말 잘못된 것(받는 사람 없음 · 주소에 #)은 지금처럼 거절
// 쓰는 법: node tools/qa/push-kind-test.js [저장소]
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..'), MIG = path.join(ROOT, 'supabase/migrations');
const PC = require(path.join(ROOT, 'supabase/functions/_shared/push-check.js'));
let bad = 0; const rec = (ok, n, d) => { if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${n}${d ? ' — ' + d : ''}`); };
const UID = '11111111-2222-4333-8444-555555555555', BIG = '999999999999999999';
const files = fs.readdirSync(MIG).filter(f => /\.sql$/.test(f)).sort(), sql = f => fs.readFileSync(path.join(MIG, f), 'utf8').replace(/--[^\n]*/g, '');
// 채팅에 연결할 수 있는 기록(0088 chat_links 표의 검사) — 종류 이름의 뒷부분
const cols = [...new Set(files.flatMap(f => [...sql(f).matchAll(/\bcol text not null check \(col in \(([^)]*)\)\)/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]))))];
rec(cols.length >= 3, '연결할 수 있는 기록 종류를 읽음', cols.join(' · '));
// 괄호 · 따옴표를 지키며 쉼표(또는 ||)로 나누기
function split(s, sep) { const out = []; let d = 0, q = false, c = false, cur = ''; for (let i = 0; i < s.length; i++) { const ch = s[i]; if (ch === "'") q = !q; if (!q) { if (ch === '(' || ch === '[') d++; if (ch === ')' || ch === ']') d--; } if (!q && !d && s.startsWith(sep, i)) { out.push(cur.trim()); cur = ''; i += sep.length - 1; continue; } cur += ch; } out.push(cur.trim()); return out; }
function inside(s, i) { let d = 0, q = false; for (let j = i; j < s.length; j++) { if (s[j] === "'") q = !q; if (q) continue; if (s[j] === '(') d++; if (s[j] === ')' && !--d) return s.slice(i + 1, j); } return null; }
// 식 → 나올 수 있는 값 모양. 모르는 식이면 null
const VAL = [[/^'((?:[^']|'')*)'$/, m => [m[1]]], [/^(new|m|s|r)\.(id|msg_id)(::text)?$/, () => ['1', BIG]], [/^m\.ref_col$/, () => cols], [/^(new|m|s)\.branch_id$/, () => ['seocho']], [/^to_jsonb\((u|owners)\)$/, () => [[UID]]], [/^\((.*)\)$/s, m => val(m[1])]];
function val(e) { const P = split(e, '||'); if (P.length > 1) return P.map(val).reduce((a, v) => (a && v ? a.flatMap(x => v.map(y => x + y)) : null), ['']); for (const [re, f] of VAL) { const m = P[0].match(re); if (m) return f(m); } return null; }
const kinds = new Map(); let calls = 0;
for (const f of files) {
  const s = sql(f);
  for (const m of s.matchAll(/chat_out_put\(\s*'push-send'/g)) {
    calls++;
    const args = split(inside(s, m.index + 'chat_out_put'.length), ','), jb = args[2] || '', nm = `${f} ${calls}번째 줄`;
    if (!/^jsonb_build_object\(/.test(jb)) { rec(false, nm, '보낼 내용의 모양을 모름 — 시험에 풀이를 더하세요: ' + jb.slice(0, 80)); continue; }
    const kv = split(inside(jb, jb.indexOf('(')), ','), o = {}; for (let i = 0; i + 1 < kv.length; i += 2) o[kv[i].replace(/'/g, '')] = kv[i + 1];
    const need = ['uids', 'kind', 'ref', 'url', 'tag'], unk = need.filter(k => !o[k] || !val(o[k]));
    if (unk.length || o.act !== "'send'") { rec(false, nm, '값 모양을 모르는 칸: ' + (unk.map(k => k + '=' + o[k]).join(', ') || 'act=' + o.act)); continue; }
    const errs = [];
    for (const kind of val(o.kind)) for (const ref of val(o.ref)) for (const url of val(o.url)) for (const tag of val(o.tag)) {
      const c = PC.check({ uids: val(o.uids)[0], kind, ref, url, tag });
      if (c.err || c.ref !== ref || c.url !== url || c.uids.length !== 1 || c.tag !== tag || tag.length > 60) errs.push(`${kind}: ${c.err || '값이 바뀜'}`);
      else { if (!kinds.has(c.kind)) kinds.set(c.kind, new Set()); kinds.get(c.kind).add(kind); }
    }
    rec(!errs.length, `${nm}: 함수가 받음(${val(o.kind).join(' · ')})`, errs.slice(0, 3).join(', '));
  }
}
rec(calls >= 4, 'push-send로 보내는 줄을 찾음', calls + '줄');
const ck = (sql('0035_web_push.sql').match(/kind text not null check \(kind ~ '([^']+)'\)/) || [])[1];
rec(!!ck && [...kinds.keys()].every(k => new RegExp(ck).test(k)), '맞춘 이름이 push_log 표 검사도 통과', [...kinds.keys()].join(' · '));
rec([...kinds.values()].every(v => v.size === 1), '서로 다른 종류가 같은 이름이 되지 않음');
rec(['chat', 'sos', 'sos_warn', 'test'].every(k => PC.kind(k) === k), '이미 맞던 이름은 그대로');
const ok = { uids: [UID], kind: 'chat', ref: '1', url: '?chat=1' };
rec(PC.check({ ...ok, uids: [] }).err === 'uids' && PC.check({ ...ok, uids: ['x'] }).err === 'uids' && PC.check({ ...ok, url: '#HK' }).err === 'url' && PC.check({ ...ok, url: 'https://a.b' }).err === 'url' && PC.check({ ...ok, kind: '' }).err === 'kind' && PC.check({ ...ok, ref: '가 나' }).err === 'ref', '잘못된 내용은 지금처럼 거절');
// ⑤ push-send가 정말 이 검사를 쓴다(함수 안에 옛 검사가 남아 있지 않음)
const src = fs.readFileSync(path.join(ROOT, 'supabase/functions/push-send/index.ts'), 'utf8');
rec(/_shared\/push-check\.js/.test(src) && /PC\.check\(b\)/.test(src) && !/KIND_RE/.test(src), 'push-send가 이 검사를 씀');
console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
