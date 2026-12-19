// 오픈 전 기준선(364, Ops 11 2026-12-19) — 단톡 내보내기에서 숫자만 센다. 오픈 2주 · 1달 뒤 같은 규칙으로 다시 센다.
//   node tools/qa/kakao-replay/baseline.js --rooms /밖/rooms.json --fo /밖/근무자방.csv --hk /밖/청소방.csv [--from 2026-12-09 --to 2026-12-15] [--json]
//   원문 · 이름 · 번호는 출력하지 않는다(숫자만). 글은 세기 전에 kakao.js로 가린다.
//   세는 규칙(문서 docs/단톡재생-시험-결과.md 2장과 같음 — 바꾸면 문서도 같이):
//   R1 하루 메시지 수 = 방별 · 날짜(내보내기 시각 = 한국 시각)별 글 수. 입장 · 초대 · 나감 줄 제외, 사진 · 동영상 글 포함. 평일(월~금) · 주말 평균.
//   R2 불출 요청 = 규칙 해석(js/chatparse.js, 그날 객실 목록) 결과가 불출(deliv)이거나 여러 건 중 불출이 있는 글. 이미 한 불출(done)은 뺌.
//   R3 답 있음 = 요청 뒤 30분 안에 "다른 사람"이 같은 방에 쓴 글이 ① 같은 호수를 담거나 ② 완료 낱말(완료 · 전달 · 드렸 · 갖다 · 넣어 · 놨 · done · delivered · ok · 넵 · 네)을 담음.
//        느슨한 답 = 30분 안에 다른 사람 글이 하나라도 있음(참고). 답 없음 비율 = 1 − 답 있음 / 요청.
//   R4 누락으로 보이는 것(자동 분류 참고값):
//        a 재실 안내 빠짐 = 한 글에 (재실|연박) + (문자|연락|안내|메시지) + (안 ?보|못 ?보|누락|빠졌|빠짐|안 ?갔|못 ?갔)
//        b 인수인계 빠짐 = 한 글에 (인수인계|전달|공유) + (누락|빠졌|빠짐|못 ?받|안 ?받|몰랐|전달 ?안|공유 ?안)
//        c 같은 요청 다시 묻기 = 불출 요청 뒤 2시간 안, 그 사이 같은 호수 완료 글 없이, 같은 호수 불출 요청이 다시 나옴(앞 요청 기준 1건) +
//          호수 + (아직|다시|재요청|언제|확인 ?부탁|안 ?왔|못 ?받) 글
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "../../..");
const K = require("./kakao.js");
require(path.join(ROOT, "js/desk.js")); require(path.join(ROOT, "js/chatparse.js"));
const OPS = globalThis.OPS;
const A = {}; for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ""); if (process.argv[i + 1] && !process.argv[i + 1].startsWith("--")) A[k] = process.argv[++i]; else A[k] = true; }
const rooms = A.rooms ? JSON.parse(fs.readFileSync(A.rooms, "utf8")) : [];
const items = OPS.Desk.ITEMS.concat(OPS.Desk.TASKS);
const DONE = /(완료|전달|드렸|갖다|넣어|놨|놓았|done|delivered|\bok\b|okay|넵|^네)/i;
const AGAIN = /(아직|다시|재요청|언제|확인 ?부탁|안 ?왔|못 ?받)/;
const isWeekend = d => { const w = new Date(d + "T00:00:00Z").getUTCDay(); return w === 0 || w === 6; };
function count(room, msgs) {
  const staff = K.staffMap(msgs), names = K.learnNames(msgs).filter(v => !staff[v]);
  const L = msgs.map(x => { const t = x.media ? "" : K.maskBody(x.body, staff, names).text; return { at: x.at, ms: Date.parse(x.at + ":00+09:00"), who: x.name, t, rs: t ? OPS.ChatParse.findRooms(t, rooms).map(r => r.no) : [] }; });
  const days = {}; L.forEach(x => { const d = x.at.slice(0, 10); days[d] = (days[d] || 0) + 1; });
  const dl = Object.keys(days).sort(), wd = dl.filter(d => !isWeekend(d)), we = dl.filter(isWeekend);
  const avg = a => a.length ? +(a.reduce((s, d) => s + days[d], 0) / a.length).toFixed(1) : null;
  const req = [];
  L.forEach((x, i) => { if (!x.t) return; const p = OPS.ChatParse.parseMany(x.t, { rooms, items });
    const dv = p.kind === "deliv" ? [p] : p.kind === "multi" ? p.list.filter(q => q.kind === "deliv") : [];
    if (dv.length && !dv.every(q => q.done)) req.push({ i, rooms: dv.map(q => q.room).filter(Boolean) }); });
  let strict = 0, loose = 0, again = 0;
  for (const r of req) {
    const x = L[r.i]; let s = false, l = false;
    for (let j = r.i + 1; j < L.length && L[j].ms - x.ms <= 30 * 60e3; j++) { const y = L[j]; if (y.who === x.who) continue; l = true; if (r.rooms.some(n => y.rs.includes(n)) || DONE.test(y.t)) { s = true; break; } }
    if (s) strict++; if (l) loose++;
    // c-1 같은 호수 다시 요청(2시간, 사이 완료 없음)
    for (let j = r.i + 1; j < L.length && L[j].ms - x.ms <= 120 * 60e3; j++) { const y = L[j]; if (!r.rooms.some(n => y.rs.includes(n))) continue; if (DONE.test(y.t)) break; if (req.some(q => q.i === j)) { again++; break; } }
  }
  const ask2 = L.filter(x => x.rs.length && AGAIN.test(x.t)).length;
  const a = L.filter(x => /(재실|연박)/.test(x.t) && /(문자|연락|안내|메시지)/.test(x.t) && /(안 ?보|못 ?보|누락|빠졌|빠짐|안 ?갔|못 ?갔)/.test(x.t)).length;
  const b = L.filter(x => /(인수인계|전달|공유)/.test(x.t) && /(누락|빠졌|빠짐|못 ?받|안 ?받|몰랐|전달 ?안|공유 ?안)/.test(x.t)).length;
  const n = req.length, pct = v => n ? Math.round(100 * (1 - v / n)) : null;
  return { room, days: dl.length, from: dl[0], to: dl[dl.length - 1], msgs: L.length, perDay: avg(dl), weekday: avg(wd), weekend: avg(we), maxDay: Math.max(...dl.map(d => days[d])),
    delivReq: n, delivPerDay: +(n / dl.length).toFixed(1), noAnswerPct: pct(strict), noAnswerLoosePct: pct(loose),
    miss: { restayMsg: a, handover: b, repeatSameRoom: again, askAgainWords: ask2 } };
}
const out = [];
for (const [k, label] of [["fo", "근무자방"], ["hk", "청소 업체방"], ["fm", "시설방"]]) if (A[k]) {
  let m = K.parse(fs.readFileSync(A[k], "utf8"), k);
  const full = count(label + " · 전체", m); out.push(full);
  if (A.from || A.to) out.push(count(label + " · " + (A.from || "") + "~" + (A.to || ""), m.filter(x => (!A.from || x.at.slice(0, 10) >= A.from) && (!A.to || x.at.slice(0, 10) <= A.to))));
}
if (A.json) console.log(JSON.stringify(out, null, 1));
else for (const r of out) console.log(`${r.room}: ${r.from}~${r.to} ${r.days}일 · ${r.msgs}글 · 하루 ${r.perDay}(평일 ${r.weekday} · 주말 ${r.weekend} · 최대 ${r.maxDay}) · 불출 요청 ${r.delivReq}(하루 ${r.delivPerDay}) · 답 없음 ${r.noAnswerPct}%(느슨 ${r.noAnswerLoosePct}%) · 누락 재실안내 ${r.miss.restayMsg} · 인수인계 ${r.miss.handover} · 같은 호수 다시 요청 ${r.miss.repeatSameRoom} · 다시 묻는 말 ${r.miss.askAgainWords}`);
