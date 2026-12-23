// 긴급 알림(대표 결정 485 = 가 · DB 규칙 0103): 화면 규칙(js/chatparse.js sos)과 서버 규칙(private.chat_sos_kind)이 같은 정답표에서 같은 답인지
//   정답표 = tools/qa/sql/0103-chat-sos-local-test.sql 안 $cases$ … $cases$(서버 쪽은 그 SQL 시험이 같은 문장으로 본다)
//   판정은 서버 · 화면 어느 한쪽이라도 sos면 울리므로(Ops 판단), 이 시험은 두 규칙이 어긋나 한쪽만 조용해지는 문장을 미리 찾는다.
//   사용: node tools/qa/chat-sos-same-test.js [저장소 자리]
//   run-all에는 화면 규칙 고침(채팅 세션 64d0f6f1 — 탄내 · "어제 ~났던" · "괜찮아지셨어요")이 main에 들어간 뒤 넣는다(그 전에는 이 3문장에서 멈춤, 2026-12-23).
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..')), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const P = require(path.join(ROOT, 'js/chatparse.js'));
let bad = 0; const rec = (ok, t, n) => { if (!ok) bad++; if (!ok || n === undefined) console.log(`[${ok ? 'PASS' : 'FAIL'}] ${t}${ok ? '' : ' — ' + n}`); };
const tf = rd('tools/qa/sql/0103-chat-sos-local-test.sql'), C = JSON.parse(/\$cases\$(\[[\s\S]*?\n\])\$cases\$/.exec(tf)[1]);
const sosOf = body => { const r = P.parse(body, {}) || {}; return r.sos || (Array.isArray(r.list) && (r.list.find(q => q.sos) || {}).sos) || null; };
const b0 = bad;
C.forEach(([body, want]) => { const got = sosOf(body); rec(got === want, '정답표 "' + body + '"', '화면 ' + got + ' · 기대(서버) ' + want); });
if (C.length < 25) rec(false, '정답표 문장 수', C.length);
else if (bad === b0) rec(true, '정답표 ' + C.length + '문장: 화면 규칙 sos = 서버 규칙 기대값');
process.exit(bad ? 1 : 0);
