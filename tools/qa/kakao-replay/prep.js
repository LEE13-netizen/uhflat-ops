// 단톡 재생(364) 준비: 내보낸 파일 → 기간 자르기 → 가림 → 규칙 해석 · AI로 갈 글 추정 → 저장소 밖 폴더에 씀
//   node tools/qa/kakao-replay/prep.js --out /임시폴더/prep --from 2026-12-09 --to 2026-12-15 --rooms /임시폴더/rooms.json \
//        --fo /임시/근무자.csv --hk /임시/청소업체.csv [--fm 파일]
//   부서: 파일마다 그 방 부서. 같은 사람이 여러 방에 있으면 --fo 방(내부 근무자)이 이긴다.
//   쓰는 것(--out, 저장소 밖만): masked.jsonl(가린 글) · staff.json(실명 → 직원N, 대응표) · stats.json(숫자만)
//   AI 추정 = DB 규칙 0078 chat_after_insert 조건을 그대로 옮김(해석을 실어 보내면 AI 안 감 · 대화 · 5자 이하 숫자 없음 안 감)
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "../../..");
const K = require("./kakao.js");
require(path.join(ROOT, "js/desk.js")); require(path.join(ROOT, "js/chatparse.js"));
const OPS = globalThis.OPS;
const A = {}; for (let i = 2; i < process.argv.length; i += 2) A[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
if (!A.out || path.resolve(A.out).startsWith(path.resolve(ROOT))) throw new Error("--out은 저장소 밖 폴더");
fs.mkdirSync(A.out, { recursive: true });
const rooms = A.rooms ? JSON.parse(fs.readFileSync(A.rooms, "utf8")) : [];
const items = OPS.Desk.ITEMS.concat(OPS.Desk.TASKS);
let msgs = [], dept = {};
for (const d of ["fm", "hk", "fo"]) if (A[d]) {   // fo 마지막 → 이김
  const L = K.parse(fs.readFileSync(A[d], "utf8"), d);
  L.forEach(x => { dept[x.name] = d.toUpperCase(); }); msgs = msgs.concat(L);
}
const inRange = x => (!A.from || x.at.slice(0, 10) >= A.from) && (!A.to || x.at.slice(0, 10) <= A.to);
msgs = msgs.filter(inRange).sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
const staff = K.staffMap(msgs);
const names = K.learnNames(msgs).filter(v => !staff[v]);
const out = [], st = { n: 0, byDay: {}, bySrc: {}, media: {}, kind: {}, need: {}, multi: 0, ai: 0, aiWhy: {}, masked: 0, learned: 0, maskHits: 0, residue: {}, staff: Object.keys(staff).length, dept: {} };
for (const x of msgs) {
  st.n++; st.byDay[x.at.slice(0, 10)] = (st.byDay[x.at.slice(0, 10)] || 0) + 1; st.bySrc[x.src] = (st.bySrc[x.src] || 0) + 1;
  if (x.media) { st.media[x.media] = (st.media[x.media] || 0) + 1; out.push({ at: x.at, who: staff[x.name], dept: dept[x.name], media: x.media, body: "" }); continue; }
  const m = K.maskBody(x.body, staff, names); if (m.n) { st.masked++; st.maskHits += m.n; }
  K.residue(m.text).forEach(r => st.residue[r] = (st.residue[r] || 0) + 1);
  const pz = OPS.ChatParse.parseMany ? OPS.ChatParse.parseMany(m.text, { rooms, items }) : OPS.ChatParse.parse(m.text, { rooms, items });
  st.kind[pz.kind] = (st.kind[pz.kind] || 0) + 1; if (pz.need) st.need[pz.need] = (st.need[pz.need] || 0) + 1; if (pz.kind === "multi") st.multi++;
  // 0078: 해석을 실어 보내는지(chat-data send와 같은 판단) → AI로 가는지
  const sent = !(pz.kind === "none" && !pz.need);
  const body = m.text, plain = pz.kind === "chat" || (body.replace(/\s/g, "").length <= 5 && !/[0-9]/.test(body));
  const hasRoom = OPS.ChatParse.findRooms(body, rooms).length > 0;
  let ai = "";
  if (!plain) { if (!/[가-힣]/.test(body) && /[A-Za-z]{2,}/.test(body)) ai = "외국어"; else if (!sent && (hasRoom || /(부탁|주세요|필요|해 ?주|please|need)/i.test(body))) ai = hasRoom ? "호수+규칙못잡음" : "요청낱말"; }
  if (ai) { st.ai++; st.aiWhy[ai] = (st.aiWhy[ai] || 0) + 1; }
  out.push({ at: x.at, who: staff[x.name], dept: dept[x.name], body, rule: pz.kind, need: pz.need || "", ai });
}
st.learned = names.length;
for (const [n, a] of Object.entries(staff)) st.dept[dept[n]] = (st.dept[dept[n]] || 0) + 1;
fs.writeFileSync(path.join(A.out, "masked.jsonl"), out.map(o => JSON.stringify(o)).join("\n") + "\n");
fs.writeFileSync(path.join(A.out, "staff.json"), JSON.stringify(staff, null, 1));
fs.writeFileSync(path.join(A.out, "stats.json"), JSON.stringify(st, null, 1));
console.log(JSON.stringify(st, null, 1));
