// 0040(청소표 올리기 키핑 부서장 허용)이 서버 쓰기 규칙 private.ops_guard()에서 "객실 · 예약 반영" 가지 하나만 바꿨는지 글자로 대조한다.
//   0040은 함수를 통째로 다시 정의한다 → 그 전의 최신 정의(이름순으로 0040 바로 앞에서 ops_guard를 정의한 규칙 파일)와 견줘,
//   0040 가지를 원래 한 줄로 되돌리면 글자까지 같아야 한다(업무 · 설정 · 근무 · 인수 규칙이 몰래 달라지지 않게).
// 사용: node tools/qa/guard-0040-diff-test.js  (저장소 파일만 읽음. run-all 6번 뒤에서 돈다)
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', '..', 'supabase', 'migrations');
const fn = t => { const i = t.indexOf('create or replace function private.ops_guard()'); if (i < 0) return null; const j = t.indexOf('end $f$;', i); return j < 0 ? null : t.slice(i, j + 8); };
let fail = 0; const rec = (ok, id, note) => { if (!ok) fail++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const files = fs.readdirSync(dir).filter(f => /\.sql$/.test(f)).sort();
const mine = files.find(f => /^0040_/.test(f));
if (!mine) { rec(false, '0040 규칙 파일', '없음'); process.exit(1); }
const defs = files.filter(f => fn(fs.readFileSync(path.join(dir, f), 'utf8')));
const after = defs.filter(f => f > mine), base = defs.filter(f => f < mine).pop();
rec(!after.length, '0040 뒤에 ops_guard를 다시 정의한 규칙 파일 없음(있으면 그 파일이 0040 가지를 지켰는지 따로 본다)', after.join(', ') || '없음');
const a = fn(fs.readFileSync(path.join(dir, base), 'utf8')), b = fn(fs.readFileSync(path.join(dir, mine), 'utf8'));
const s = b.indexOf('      -- 0040 청소표 올리기:'), eTag = '      end loop;\n', e = b.indexOf(eTag, s);
const ONE = "      raise exception '객실·예약 정보는 프론트와 SYSTEM OWNER만 저장할 수 있습니다' using errcode = '42501';\n";
rec(s > 0 && e > s, '0040 가지를 찾음', `${mine} · 견준 기준 ${base}`);
const back = s > 0 && e > s ? b.slice(0, s) + ONE + b.slice(e + eTag.length) : '';
rec(back === a, '0040 가지를 원래 한 줄로 되돌리면 그 전 정의와 글자까지 같음(다른 모음의 판정은 그대로)', back === a ? `${a.split('\n').length}줄 같음` : '다름 — 0040이 다른 가지를 건드렸거나, 기준 정의가 바뀌어 0040을 그 위로 다시 맞춰야 함');
const blk = s > 0 && e > s ? b.slice(s, e) : '';
rec(/new\.col = 'roomDays' and dept = 'HK' and \(coalesce\(head, false\) or lead\)/.test(blk), '허용 대상 = roomDays · 키핑(HK) · 부서장 또는 책임 매니저', '조건 줄');
rec(["'cleanSheet', 'assign', 'requests'", "k = 'date'", "k = 'src'"].every(x => blk.includes(x)) && !/'rooms'|property|stayIndex/.test(blk.replace(/--.*$/gm, '')), '허용 칸 = cleanSheet · assign · requests · date · src(clean만) — rooms · property · stayIndex는 조건에 없음', '칸 목록');
const down = path.join(dir, '..', 'rollback', mine.replace(/\.sql$/, '.down.sql'));
rec(fs.existsSync(down) && fn(fs.readFileSync(down, 'utf8')) === a, '되돌리기 파일 = 그 전 정의와 글자까지 같음', path.basename(down));
console.log(fail ? `0040 규칙 대조: 실패 ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
