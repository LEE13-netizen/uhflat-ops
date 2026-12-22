// 업무 채팅 호수 읽기: 화면 규칙(js/chatparse.js)과 서버 규칙(private.chat_rooms)이 같은지 — 결정 466("천장"이 서버에서만 수로 읽히던 어긋남이 다시 안 생기게)
//   ① 가장 최근 DB 규칙 파일의 "호수 뒤 단위" 글자 = 화면 DICT.notRoomAfter(정규식 문법 차이 g\b ↔ g\M만 맞춤)  ② SQL 시험의 예문을 화면 규칙으로 돌려 같은 기대값인지
//   서버 쪽 값은 같은 예문으로 tools/qa/sql/0098-chat-rooms-ceiling-test.sql이 본다. 사용: node tools/qa/chat-rooms-same-test.js [저장소 자리]
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..')), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const P = require(path.join(ROOT, 'js/chatparse.js'));
let bad = 0; const rec = (ok, t, n) => { if (!ok) bad++; if (!ok || n === undefined) console.log(`[${ok ? 'PASS' : 'FAIL'}] ${t}${ok ? '' : ' — ' + n}`); };
const file = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort().filter(f => /function private\.chat_rooms\(/.test(rd('supabase/migrations/' + f))).pop();
const sql = rd('supabase/migrations/' + file), m = /\(\?!\\s\*(\(\?:시.*\))\)', 'g'\)/.exec(sql);
const web = P.DICT.notRoomAfter.replace('g\\b', 'g\\M');
if (m && m[1] === web) rec(true, '호수 뒤 단위: 화면 = 서버(' + file + ')'); else rec(false, '호수 뒤 단위: 화면 = 서버(' + file + ')', '\n  화면 ' + web + '\n  서버 ' + (m && m[1]));
const tf = rd('tools/qa/sql/0098-chat-rooms-ceiling-test.sql'), C = JSON.parse(/\$cases\$(\[[\s\S]*?\n\])\$cases\$/.exec(tf)[1]);
const nos = [...tf.match(/unnest\(array\[([0-9, ]+)\]\) n/)[1].matchAll(/[0-9]+/g)].map(x => 'main-' + x[0]), b0 = bad;
C.forEach(([body, want]) => { const got = P.findRooms(body.toLowerCase().replace(/\s+/g, ' '), nos).map(r => r.no).sort((a, b) => a - b).join(' '); rec(got === want, '예문 "' + body + '"', '화면 "' + got + '" · 기대 "' + want + '"'); });
if (C.length < 30) rec(false, '예문 수', C.length); else if (bad === b0) rec(true, '예문 ' + C.length + '개: 화면 규칙 = 서버 시험 기대값');
process.exit(bad ? 1 : 0);
