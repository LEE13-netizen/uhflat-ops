/* 한 달 운영 시뮬레이션(엔진 수준) — docs/운영-시뮬레이션-계획.md 의 실행 도구 ①
   실제 엔진(js/model · core · svc · desk)을 가상 시계로 돌리고, 저장은 서버 규칙(0008 · 0012 · 0018 · 0020 · 0021)을 흉내 낸 가짜 서버로 보낸다.
   35명(프론트 10 · 키핑 20 · 시설 2 · 팀장 1 · 총괄 2) + 운영 계정(OWNER) 1, 08:00 ~ 다음 날 08:00 운영일, 기본 30일.
   정방향(평소 업무) 위에 역방향 · 동시 누름 · 휴먼 에러 · 권한 우회 · 장애 시나리오를 씨앗 값(seed)으로 정해진 시각에 끼워 넣고,
   끝에 "실제로 일어난 일(정답 장부)"과 "서버에 남은 기록"을 맞춰 본다(빠짐 · 중복 · 모순).
   실행: node tools/sim/month-sim.js [--seed 7] [--days 30] [--start 2027-01-18] [--out 결과.json] [--dump 자료.json] [--md 요약.md]
   같은 seed · days · start · 같은 코드 = 같은 결과(끝에 stateHash로 확인).
   한계: 화면(js/app.js)에만 있는 규칙(근무 마감 · 인수인계 · 확인 창 · 예약표 해석)은 여기서 보지 않는다 → ui-sim.js.
         읽기 권한(RLS) · 실제 네트워크 · 실제 동시 처리 순서는 → staging/probe.js. */
process.env.TZ = "Asia/Seoul";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { makeRng } = require("./lib/rng");
const { makeSched, loadEngine } = require("./lib/engine");
const { makeWorld } = require("./lib/server");

// ---------- 인자 ----------
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const SEED = +arg("seed", 7), DAYS = +arg("days", 30), START = arg("start", "2027-01-18");
const OUT = arg("out", ""), DUMP = arg("dump", ""), MD = arg("md", "");
const INJ = +arg("inject", 1);   // 시나리오 끼워 넣기 배수(0 = 정방향만)

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const T0 = Date.parse(START + "T08:00:00+09:00");
const rng = makeRng(SEED);
const R = { flow: rng.fork("flow"), res: rng.fork("reservations"), inj: rng.fork("inject"), net: rng.fork("network") };
const sched = makeSched(T0 - 30 * MIN);
const W = makeWorld(sched, R.net);
const OPS = loadEngine(sched, W.Store);
const pad = n => String(n).padStart(2, "0");
const ymdOf = t => { const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const hm = t => { const d = new Date(t); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const stamp = t => ymdOf(t) + " " + hm(t);
// 운영일 d(0부터)의 "HH:MM" 시각. 08:00 이전 값은 다음 날 새벽(운영일은 08:00 ~ 다음 날 08:00)
const T = (d, s) => { const [h, m] = s.split(":").map(Number); const off = (h < 8 ? h + 24 : h) * 60 + m - 8 * 60; return T0 + d * DAY + off * MIN; };
const dateOf = d => ymdOf(T0 + d * DAY);

// ---------- 객실(시험판 가짜 자료 tools/qa/gen-stays.py 와 같은 번호 체계: 본관 95 · 신관 137, 두 동에 같은 호수 있음) ----------
const rooms = [];
{
  const all = [];
  for (const [b, f0, f1, per] of [["main", 2, 12, 9], ["annex", 2, 18, 8]]) for (let f = f0; f <= f1; f++) for (let i = 1; i <= per; i++) all.push({ id: b + "-" + f + pad(i), b, no: String(f) + pad(i), floor: f });
  rooms.push(...all.filter(r => r.b === "main").slice(0, 95), ...all.filter(r => r.b === "annex").slice(0, 137));
}
const roomById = new Map(rooms.map(r => [r.id, r]));
const twinOf = r => roomById.get((r.b === "main" ? "annex-" : "main-") + r.no) || null;   // 다른 동 같은 호수
const roomObj = r => ({ b: r.b, no: r.no, building: r.b === "main" ? "본관" : "신관" });
const P = {   // [가정] 비율 — 근거 없는 값은 계획 문서 가정표에 [가정]으로 적었다
  occ: 0.9, lenDist: [[1, .42], [2, .25], [3, .13], [4, .08], [5, .05], [7, .05], [10, .02]],
  late: 0.10, express: 0.15, pwGiven: 0.25, ext: 0.03, noShow: 0.02, roomChange: 0.01, refuse: 0.15, prio: 0.05,
  defect: 0.08, delivDay: 55, delivNight: 15, lost: 2, surgeDay: 9, surgeOut: 0.6, retry: 0.7
};

// ---------- 예약(정답) : 객실마다 연속 숙박 구간 ----------
const stays = new Map();   // roomId -> [{a, b, guest}]  a = 입실 운영일, b = 퇴실 운영일(그날 아침 퇴실)
let gid = 0;
const pickLen = () => { let x = R.res.next(), acc = 0; for (const [n, p] of P.lenDist) { acc += p; if (x < acc) return n; } return 2; };
rooms.forEach(r => {
  const list = []; let d = -R.res.int(0, 4);
  if (R.res.chance(1 - P.occ)) d += R.res.int(1, 3);
  while (d < DAYS + 2) {
    const len = pickLen(); list.push({ a: d, b: d + len, g: ++gid }); d += len;
    if (R.res.chance((1 - P.occ) * 0.8)) d += R.res.int(1, 2);   // 빈 날
  }
  stays.set(r.id, list);
});
// 하루 몰림(surgeDay): 그날 퇴실을 늘림 — 그날 걸쳐 있는 숙박의 일부를 그날 끝나게 자른다
rooms.forEach(r => { const l = stays.get(r.id); const s = l.find(x => x.a < P.surgeDay && x.b > P.surgeDay + 1); if (s && R.res.chance(P.surgeOut - 0.4)) { const tail = { a: P.surgeDay, b: s.b, g: ++gid }; s.b = P.surgeDay; l.splice(l.indexOf(s) + 1, 0, tail); } });
const stayOn = (rid, d) => stays.get(rid).find(s => s.a <= d && s.b > d) || null;   // d 밤에 투숙
const leaving = (rid, d) => stays.get(rid).find(s => s.b === d) || null;            // d 아침 퇴실
const arriving = (rid, d) => stays.get(rid).find(s => s.a === d) || null;

// ---------- 직원 35 + 운영 계정 ----------
// [가정] 팀장 1 = 프론트 총괄 팀장(부서장), 총괄 2 = 총괄매니저(책임자). 키핑 20 안에 본관·신관 하우스키핑 팀장(부서장) 2.
// 근무(2026-12-06 대표 답: 24시간 근무는 프론트만. 하우스맨 11:00~22:00, 시설 11:00~19:00. 그 밖 시간의 불출 · 하자는 프론트가 직접)
//   프론트 10 = 3조 24시간(08~08) 근무 후 48시간 휴무[가정: 3조] / 팀장·총괄 = 평일 09~18[가정](총괄 2명은 하루씩 번갈아 주말 포함)
//   키핑 룸메이드 = 08:30~17:30, 주 6일[가정] / 하우스맨 2 = 하루 1명씩 번갈아[가정: 하루 1명] 11:00~22:00 / 시설 2 = 하루 1명씩 번갈아[가정: 하루 1명] 11:00~19:00
const HM_ON = "11:00", HM_OFF = "22:00", FM_ON = "11:00", FM_OFF = "19:00";
const staff = [];
const mk = (id, dept, role, extra) => { const c = W.mkClient(id, Object.assign({ dept, role, actor: { dept, head: role === "head", owner: dept === "MG" }, a: { name: id, uid: "u-" + id, role: dept }, net: dept === "HK" ? 1.6 : 1 }, extra)); staff.push(c); return c; };
for (let i = 1; i <= 10; i++) mk("FO" + pad(i), "FO", "staff", { team: (i - 1) % 3 });
mk("FOH", "FO", "head", { office: true });
mk("FOL1", "FO", "lead", { office: true, alt: 0 }); mk("FOL2", "FO", "lead", { office: true, alt: 1 });
mk("HKH-M", "HK", "head", { b: "main" }); mk("HKH-A", "HK", "head", { b: "annex" });
for (let i = 1; i <= 7; i++) mk("RAm" + pad(i), "HK", "staff", { b: "main", off: i % 7 });
for (let i = 1; i <= 9; i++) mk("RAa" + pad(i), "HK", "staff", { b: "annex", off: (i + 3) % 7 });
mk("HM1", "HK", "staff", { hm: true, team: 0 }); mk("HM2", "HK", "staff", { hm: true, team: 1 });
mk("FM1", "FM", "head", { team: 0 }); mk("FM2", "FM", "head", { team: 1 });
const OWNER = W.mkClient("OWNER", { dept: "MG", role: "owner", actor: { dept: "MG", head: false, owner: true }, a: { name: "OWNER", uid: "u-OWNER", role: "MG" } });
const counted = staff.length;   // 35
staff.filter(c => c.dept === "HK" && !c.hm && c.role === "staff").forEach((c, i) => { if (i % 9 === 4) c.net = 4; });   // 약한 와이파이 기기
const wd = d => new Date(T0 + d * DAY).getDay();
const onFO = d => staff.filter(c => c.id.startsWith("FO") && c.role === "staff" && c.team === ((d % 3) + 3) % 3);
const onLead = d => staff.filter(c => c.role === "lead" && c.alt === d % 2);
const onHead = d => wd(d) % 6 ? [staff.find(c => c.id === "FOH")] : [];
const onRA = (d, b) => staff.filter(c => c.dept === "HK" && c.role === "staff" && !c.hm && c.b === b && c.off !== wd(d));
const onHM = d => staff.filter(c => c.hm && c.team === d % 2);
const onFM = d => staff.filter(c => c.dept === "FM" && c.team === d % 2);
const hkHead = b => staff.find(c => c.id === (b === "main" ? "HKH-M" : "HKH-A"));

// ---------- 정답 장부(실제로 일어난 일) · 발견 ----------
const L = { co: [], clean: [], stayClean: [], tasks: [], deliv: [], lost: [], moves: [] };
const F = [];   // 발견(시나리오 결과)
const found = (cls, o) => F.push(Object.assign({ cls, seed: SEED }, o));
const sid = (d, rid) => OPS.Svc.sid(dateOf(d), rid);
const view = (c, d, rid) => { const v = W.cget(c, "roomSvc").get(sid(d, rid)); if (!v) return null; const o = Object.assign({}, v); delete o.id; return o; };
const truthDoc = (d, rid) => W.col("roomSvc").get(sid(d, rid)) || null;
const errs = [];
const act = async (c, fn, tag) => { const r = await W.act(c, fn); if (!r.ok && !(r.err && (r.err.offline || r.err.conflict || r.err.code === "42501"))) errs.push({ t: stamp(sched.now()), who: c.id, tag, msg: String(r.err && r.err.message || r.err).slice(0, 160) }); return r; };
// 끊긴 기기에서 실패한 실제 업무: 다시 연결되면 사람이 다시 누를 수도(P.retry), 잊을 수도 있다(ERR-050: 자동 다시 보내기 없음)
async function doWork(c, fn, tag, ledger) {
  const r = await act(c, fn, tag);
  if (!r.ok && r.err && r.err.offline) {
    W.M.offlineWork = (W.M.offlineWork || 0) + 1;
    if (R.net.chance(P.retry)) { sched.at(Math.max(sched.now(), c.offUntil) + R.net.int(1, 10) * MIN, () => doWork(c, fn, tag + "(다시)", ledger)); }
    else { W.M.offlineGaveUp = (W.M.offlineGaveUp || 0) + 1; if (ledger) ledger.gaveUp = true; }
  }
  return r;
}
// 사람이 화면 사본(view)을 보고 누른다. 사본이 늦으면 서버와 다른 값으로 판단할 수 있다
const svcCall = (c, d, rid, name, ...rest) => () => OPS.Svc[name](dateOf(d), rid, view(c, d, rid), c.a, ...rest);

// ---------- 하루 ----------
const st = { hkQueue: {}, inspQ: [], fmQ: [], openTasks: [], openDeliv: [] };
function planDay(d) {
  const date = dateOf(d);
  const fo = onFO(d), hm0 = onHM(d), fm0 = onFM(d);
  const foPick = () => R.flow.pick(fo.concat(onLead(d)));
  const day = { d, out: [], stay: [], arr: [] };
  rooms.forEach(r => {
    const lv = leaving(r.id, d), on = stayOn(r.id, d), prev = stayOn(r.id, d - 1);
    if (lv) day.out.push({ r, lv, turn: !!arriving(r.id, d) });
    else if (prev && on && prev === on) day.stay.push({ r });
    if (arriving(r.id, d)) day.arr.push({ r, s: arriving(r.id, d) });
  });
  // 08:05 예약표 반영(프론트) — 객실 목록 요약만(실제 해석은 화면 · rooms.js. 여기서는 저장 권한 · 횟수만)
  sched.at(T(d, "08:05"), () => doWork(foPick(), () => OPS.Store.set("roomDays", date, { date, n: day.out.length + day.stay.length + day.arr.length, at: sched.now() }), "예약표"));
  // 키핑 배정(정답 장부 쪽 — 청소표 담당과 같음). 결근 대체는 부서장이 setAsg로
  ["main", "annex"].forEach(b => {
    const ras = onRA(d, b); const list = day.out.concat(day.stay).filter(x => x.r.b === b).sort((x, y) => x.r.floor - y.r.floor || x.r.no.localeCompare(y.r.no));
    list.forEach((x, i) => { x.ra = ras[Math.floor(i * ras.length / Math.max(1, list.length))]; });
    // [가정] 하루 1명꼴 갑자기 결근 → 08:40 부서장이 그 사람 방을 남은 사람에게 나눔(방마다 setAsg — ERR-042)
    if (ras.length > 2 && R.flow.chance(0.5)) {
      const gone = R.flow.pick(ras); const mine = list.filter(x => x.ra === gone); const rest = ras.filter(c => c !== gone);
      mine.forEach((x, i) => { x.ra = rest[i % rest.length]; sched.at(T(d, "08:40") + i * 20000, () => doWork(hkHead(b), svcCall(hkHead(b), d, x.r.id, "setAsg", x.ra.id), "담당 바꾸기")); });
      W.M.reassignClicks = (W.M.reassignClicks || 0) + mine.length;
    }
    st.hkQueue[d + b] = list;
  });
  // 퇴실
  day.out.forEach(x => {
    const { r } = x;
    x.ext = R.flow.chance(P.ext); x.late = !x.ext && R.flow.chance(P.late); x.express = !x.ext && !x.late && R.flow.chance(P.express);
    x.pw = R.flow.chance(P.pwGiven);
    x.leave = x.late ? T(d, R.flow.pick(["12:00", "12:30", "13:00", "14:00"])) : T(d, "08:00") - 30 * MIN + Math.max(0, Math.min(240, R.flow.norm(170, 45))) * MIN;
    if (x.pw) sched.at(T(d, "08:10") + R.flow.int(0, 60) * MIN, () => doWork(foPick(), svcCall(fo[0], d, r.id, "setPwGiven", true), "비번 제공"));
    if (x.ext) {   // 연장: 손님이 하루 더. 정답 장부를 바꾼다(다음 날 재실)
      sched.at(T(d, "09:00") + R.flow.int(0, 90) * MIN, () => doWork(foPick(), svcCall(fo[0], d, r.id, "ext", true), "연장"));
      x.lv.b += 1; return;
    }
    if (x.late) sched.at(T(d, "08:30") + R.flow.int(0, 120) * MIN, () => { const c = foPick(); return doWork(c, svcCall(c, d, r.id, "late", hm(x.leave)), "레이트"); });
    if (x.turn && R.flow.chance(P.prio)) sched.at(T(d, "09:00") + R.flow.int(0, 60) * MIN, () => { const c = foPick(); return doWork(c, svcCall(c, d, r.id, "prio", "13:00"), "우선 준비"); });
    const led = { d, rid: r.id, at: x.leave, by: x.express ? "HK" : "FO" }; L.co.push(led); x.led = led;
    if (!x.express) sched.at(x.leave + R.flow.int(0, 4) * MIN, () => { const c = foPick(); return doWork(c, svcCall(c, d, r.id, "checkout", roomObj(r)), "퇴실 완료", led); });
    if (x.pw) L.tasks.push({ d, kind: "pwchange", rid: r.id, key: "pw|" + d + "|" + r.id, need: !led.gaveUp });
  });
  // 재실 요청
  day.stay.forEach(x => {
    x.refuse = R.flow.chance(P.refuse); const f = Math.max(10, Math.min(15, Math.round(R.flow.norm(12, 1.5)))); x.win = [pad(f) + ":00", pad(f + 2) + ":00"];
    sched.at(T(d, "08:00") + R.flow.int(0, 210) * MIN, () => { const c = foPick();
      return x.refuse ? doWork(c, svcCall(c, d, x.r.id, "replyRefuse", ""), "재실 거절") : doWork(c, svcCall(c, d, x.r.id, "request", { from: x.win[0], to: x.win[1], kinds: ["정비"], memo: "" }), "재실 요청"); });
    if (!x.refuse) { x.led = { d, rid: x.r.id }; L.stayClean.push(x.led); }
  });
  // 룸체인지 · 노쇼(노쇼 처리는 6단계 기능 — 지금은 정답 장부에만 남김)
  day.arr.forEach(x => { if (R.flow.chance(P.noShow)) W.M.noShowUnhandled = (W.M.noShowUnhandled || 0) + 1; });
  day.stay.forEach(x => { if (R.flow.chance(P.roomChange)) { const key = "rc|" + d + "|" + x.r.id; L.tasks.push({ d, kind: "request", key, need: true }); sched.at(T(d, "10:00") + R.flow.int(0, 240) * MIN, () => { const c = foPick(); return doWork(c, () => OPS.Core.createTask({ kind: "request", title: "룸체인지 객실 정리", room: x.r.no, building: x.r.b, roomId: x.r.id, toDept: "HK", priority: "일반" }, Object.assign({ key }, c.a)), "룸체인지"); }); } });
  // 키핑: 룸메이드 고리
  ["main", "annex"].forEach(b => onRA(d, b).forEach(c => sched.at(T(d, "08:30") + R.flow.int(0, 10) * MIN, () => hkLoop(c, d, b))));
  ["main", "annex"].forEach(b => sched.at(T(d, "09:30"), () => inspLoop(hkHead(b), d, b)));
  // 프론트: 입실 가능 확인 · 손님 아직 있음 답(3분마다)
  sched.at(T(d, "09:00"), () => foLoop(d, day, foPick));
  // 불출
  for (let i = 0; i < P.delivDay + P.delivNight; i++) {
    const night = i >= P.delivDay; const t = night ? T(d, "22:00") + R.flow.int(0, 570) * MIN : T(d, "08:00") + R.flow.int(0, 840) * MIN;
    const r = R.flow.pick(day.stay.concat(day.arr).map(x => x.r)); if (!r) continue;
    const led = { d, rid: r.id, at: t }; L.deliv.push(led);
    sched.at(t, () => { const c = foPick(); return doWork(c, () => OPS.Desk.request({ roomId: r.id, b: r.b, building: roomObj(r).building, no: r.no, items: { big: 2 }, method: "hang" }, c.a), "불출 요청", led); });
  }
  hm0.forEach(c => sched.at(T(d, HM_ON), () => hmLoop(c, d)));
  fm0.forEach(c => sched.at(T(d, FM_ON), () => fmLoop(c, d)));
  // 밤(대표 정정 2026-12-06): 하우스맨 22:00 · 시설 19:00 퇴근 뒤의 불출 · 하자는 **프론트가 직접 해결**(다른 부서로 보내지 않음)
  //  · 밤 불출: 프론트가 요청을 적고 직접 "완료"까지 기록(foNight)
  //  · 시설 퇴근 뒤 하자 [가정] 1건/일: 70%는 간단(프론트가 '받을 부서 = 프론트'로 적고 직접 진행 중 → 완료), 30%는 부품 · 외부 업체라 못 고침 → 시설로 긴급(아침에 처리)
  // 프론트 직접 불출: 22:00 ~ 다음 날 11:00(다음 날 아침 08:00~11:00 포함). 첫날은 아침 08:00~11:00도
  sched.at(T(d, HM_OFF), () => foNight(T(d, HM_ON) + DAY));
  if (d === 0) sched.at(T(d, "08:00"), () => foNight(T(d, HM_ON)));
  // 시설 퇴근 뒤 하자: 19:10 ~ 다음 날 10:50(시설 출근 11:00 전)
  { const t = T(d, FM_OFF) + R.flow.int(10, 940) * MIN; const r = R.flow.pick(day.stay.concat(day.arr).map(x => x.r)); const hard = R.flow.chance(0.3);
    if (r) { const key = (hard ? "night-hard|" : "night-easy|") + d; L.tasks.push({ d, kind: "repair", key, need: true, night: true, hard });
      sched.at(t, async () => { const c = foPick();
        const res = await doWork(c, () => OPS.Core.createTask({ kind: "repair", title: hard ? "야간 하자(부품 필요)" : "야간 하자(프론트 처리)", room: r.no, building: r.b, roomId: r.id, toDept: hard ? "FM" : "FO", priority: hard ? "긴급" : "주의" }, c.a), hard ? "야간 하자 → 시설" : "야간 하자 직접");
        if (hard || !res.ok) return;
        const r1 = await doWork(c, () => OPS.Core.move(res.value, "진행 중", c.a), "야간 하자 시작(프론트)");
        if (r1.ok) sched.at(sched.now() + R.flow.int(10, 30) * MIN, () => doWork(c, () => OPS.Core.move(r1.value, "완료", c.a), "야간 하자 완료(프론트)").then(x => { W.M.nightFoFixed = (W.M.nightFoFixed || 0) + (x.ok ? 1 : 0); if (!x.ok) W.M.nightFoFixFail = (W.M.nightFoFixFail || 0) + 1; }));
        else W.M.nightFoFixFail = (W.M.nightFoFixFail || 0) + 1;
      }); } }
  // 분실물: 키핑이 등록 → 프론트가 며칠 안에 상태 바꿈
  for (let i = 0; i < P.lost; i++) {
    const x = R.flow.pick(day.out); if (!x) break; const t = T(d, "11:00") + R.flow.int(0, 300) * MIN; const led = { d, rid: x.r.id }; L.lost.push(led);
    sched.at(t, async () => { const c = x.ra || onRA(d, x.r.b)[0]; if (!c) return; const r = await doWork(c, () => OPS.Desk.addLost({ roomId: x.r.id, b: x.r.b, building: roomObj(x.r).building, no: x.r.no, item: "충전기", place: "린넨실 분실물 카트" }, c.a), "분실물", led);
      if (r.ok && r.value) sched.at(sched.now() + R.flow.int(1, 72) * HOUR, () => { const f = onFO(Math.floor((sched.now() - T0) / DAY))[0]; return f && doWork(f, () => OPS.Desk.setLost(r.value, "고객 전달", f.a), "분실물 전달"); }); });
  }
  return day;
}
const busy = new Map();   // 정답: 지금 그 방에서 실제로 청소 중인 사람
async function hkLoop(c, d, b) {
  if (sched.now() >= T(d, "17:30")) return;
  if (c.ateDay !== d && sched.now() >= T(d, c.id.charCodeAt(c.id.length - 1) % 2 ? "12:00" : "12:45")) { c.ateDay = d; sched.at(sched.now() + 45 * MIN, () => hkLoop(c, d, b)); return; }
  const mine = (st.hkQueue[d + b] || []).filter(x => x.ra === c && !x.fin);
  const now = sched.now();
  const can = x => { const s = view(c, d, x.r.id) || {}; if (x.lv) return !!s.co && !s.start && !s.cleaned && !s.done; return s.reply && s.reply.type === "time" && !s.done && !s.start && now >= T(d, s.reply.window.split("~")[0] || "10:00"); };
  let x = mine.find(can);
  if (!x) {   // 손님이 프론트를 안 거치고 나간 방 확인(10:30 넘어 / 이미 나간 express)
    const k = mine.find(y => y.lv && !y.ext && !(view(c, d, y.r.id) || {}).co && !y.knocked && ((y.express && now > y.leave) || now > T(d, "10:30")));
    if (k) { k.knocked = true; sched.at(now + 2 * MIN, async () => {
      if (sched.now() >= k.leave) await doWork(c, svcCall(c, d, k.r.id, "hkCheckout", roomObj(k.r), false), "키핑 퇴실 확인", k.led);
      else { await doWork(c, svcCall(c, d, k.r.id, "stillIn"), "손님 아직 있음"); k.knocked = false; }
      hkLoop(c, d, b); }); return; }
    sched.at(now + 4 * MIN, () => hkLoop(c, d, b)); return;
  }
  const walk = (1.2 + R.flow.next() * 2) * MIN;
  sched.at(now + walk, async () => {
    if (busy.get(d + x.r.id) && busy.get(d + x.r.id) !== c) { W.M.dupWalk = (W.M.dupWalk || 0) + 1; return hkLoop(c, d, b); }
    busy.set(d + x.r.id, c); x.fin = true;
    await doWork(c, svcCall(c, d, x.r.id, "start"), "청소 시작");
    const dur = (x.lv ? Math.max(22, R.flow.norm(35, 7)) : Math.max(8, R.flow.norm(14, 4))) * MIN;
    sched.at(sched.now() + dur, async () => {
      if (x.lv) {
        if (R.flow.chance(P.defect)) { const key = "def|" + d + "|" + x.r.id; L.tasks.push({ d, kind: "repair", key, need: true }); await doWork(c, () => OPS.Core.createTask({ kind: "repair", title: "객실 결함", room: x.r.no, building: x.r.b, roomId: x.r.id, toDept: "FM", priority: "주의" }, Object.assign({ key }, c.a)), "수리 요청"); }
        await doWork(c, svcCall(c, d, x.r.id, "cleaned"), "청소 끝"); st.inspQ.push({ x, d, at: sched.now() });
        L.clean.push({ d, rid: x.r.id });
      } else { await doWork(c, svcCall(c, d, x.r.id, "done", 2, 2), "재실 청소 완료"); x.led && (x.led.did = true); }
      busy.delete(d + x.r.id); hkLoop(c, d, b);
    });
  });
}
async function inspLoop(c, d, b) {
  if (sched.now() >= T(d, "18:30")) return;
  const i = st.inspQ.findIndex(q => q.d === d && q.x.r.b === b);
  if (i < 0) { sched.at(sched.now() + 3 * MIN, () => inspLoop(c, d, b)); return; }
  const q = st.inspQ.splice(i, 1)[0];
  sched.at(sched.now() + (3 + R.flow.next() * 6) * MIN, async () => { await doWork(c, svcCall(c, d, q.x.r.id, "done", 2, 2), "점검 완료"); inspLoop(c, d, b); });
}
async function foLoop(d, day, foPick) {
  if (sched.now() >= T(d, "20:00")) return;
  const c = foPick();
  for (const x of day.out) {
    const s = view(c, d, x.r.id); if (!s) continue; const row = { type: "out", s };
    if (OPS.Svc.foNeedsAck(row)) await doWork(c, svcCall(c, d, x.r.id, "foAck"), "입실 가능 확인");
    else if (OPS.Svc.foNeeds(row) && !x.answered) { x.answered = true; await doWork(c, svcCall(c, d, x.r.id, "late", hm(Math.max(x.leave, sched.now() + 30 * MIN))), "레이트 답"); }
  }
  sched.at(sched.now() + 5 * MIN, () => foLoop(d, day, foPick));
}
async function hmLoop(c, d) {
  if (sched.now() >= T(d, HM_OFF)) return;   // 22:00 퇴근: 그 뒤 요청은 다음 날 08:00까지 받을 사람이 없음(운영 공백)
  const open = Array.from(W.cget(c, "deliveries").values()).filter(x => !x.go && !x.done && !x.cancel).sort((a, b) => a.at - b.at);
  if (!open.length) { sched.at(sched.now() + 3 * MIN, () => hmLoop(c, d)); return; }
  const x = open[0];
  await doWork(c, () => OPS.Desk.go(x, c.a), "불출 가는 중");
  sched.at(sched.now() + Math.max(4, R.flow.norm(9, 3)) * MIN, async () => { await doWork(c, () => OPS.Desk.done(x, c.a), "불출 완료"); hmLoop(c, d); });
}
// 하우스맨이 없는 시간: 프론트 근무자가 열린 불출을 직접 가는 중 → 완료(22:00 ~ 다음 날 11:00). until = 하우스맨 출근 시각
async function foNight(until) {
  if (sched.now() >= until - 5 * MIN) return;
  const dd = Math.floor((sched.now() - T0) / DAY); const fo = onFO(dd); const c = fo[Math.floor(sched.now() / (37 * MIN)) % fo.length];
  const open = Array.from(W.cget(c, "deliveries").values()).filter(x => !x.go && !x.done && !x.cancel).sort((a, b) => a.at - b.at);
  if (!open.length) { sched.at(sched.now() + 5 * MIN, () => foNight(until)); return; }
  const x = open[0];
  const g = await doWork(c, () => OPS.Desk.go(x, c.a), "밤 불출 가는 중(프론트)");
  sched.at(sched.now() + Math.max(3, R.flow.norm(8, 3)) * MIN, async () => { const r = await doWork(c, () => OPS.Desk.done(x, c.a), "밤 불출 완료(프론트)"); if (r.ok) W.M.nightFoDeliv = (W.M.nightFoDeliv || 0) + 1; else W.M.nightFoDelivFail = (W.M.nightFoDelivFail || 0) + 1; foNight(until); });
}
async function fmLoop(c, d) {
  if (sched.now() >= T(d, FM_OFF)) return;   // 19:00 퇴근
  const open = Array.from(W.cget(c, "tasks").values()).filter(t => t.toDept === "FM" && t.status === "접수").sort((a, b) => (a.priority === "긴급" ? 0 : 1) - (b.priority === "긴급" ? 0 : 1) || a.createdAt - b.createdAt);   // 긴급 먼저, 그다음 오래된 순
  if (!open.length) { sched.at(sched.now() + 6 * MIN, () => fmLoop(c, d)); return; }
  const t = open[0];
  const r1 = await doWork(c, () => OPS.Core.move(t, "진행 중", c.a), "시설 시작");
  if (!r1.ok) { sched.at(sched.now() + 2 * MIN, () => fmLoop(c, d)); return; }
  const dur = t.kind === "pwchange" ? Math.max(3, R.flow.norm(8, 3)) : Math.max(10, R.flow.norm(30, 10));   // [가정] 비번 변경 약 8분 · 수리 약 30분
  sched.at(sched.now() + dur * MIN, async () => {
    const r2 = await doWork(c, () => OPS.Core.move(r1.value, "완료 대기", c.a), "시설 완료 보고");
    if (r2.ok) { const req = r2.value.fromDept; sched.at(sched.now() + R.flow.int(5, 180) * MIN, () => { const dd = Math.floor((sched.now() - T0) / DAY); const who = req === "HK" ? hkHead(R.flow.pick(["main", "annex"])) : (onFO(dd)[0]); const cur = W.cget(who, "tasks").get(r2.value.id); return cur && doWork(who, () => OPS.Core.move(cur, "완료", who.a), "완료 확인"); }); }
    fmLoop(c, d);
  });
}

// ---------- 끼워 넣는 시나리오 ----------
// 각 시나리오: 정해진 운영일 · 시각에 실행 → 결과를 found()로 남김(기대 · 실제 · 판정)
const SC = [];
const scen = (id, cls, title, expect, n, fn) => SC.push({ id, cls, title, expect, n, fn });
const pickRoom = (d, pred) => { const c = rooms.filter(r => pred(r)); return c.length ? R.inj.pick(c) : null; };
const anyFO = d => R.inj.pick(onFO(d)), anyRA = (d, b) => R.inj.pick(onRA(d, b || R.inj.pick(["main", "annex"])));
const later = (ms, fn) => new Promise(res => sched.at(sched.now() + ms, async () => res(await fn())));
const state = (d, rid) => truthDoc(d, rid) || {};
// 역방향 · 순서 뒤바뀜
scen("R1", "역방향", "퇴실 전(레이트 · 손님 있음) 방을 키핑이 '퇴실 확인·청소 시작'", "확인 창/거절 없이 저장되면 '손님 있는 방 청소 시작'(ERR-030 유형, HIGH 이상)", 2, async d => {
  const r = pickRoom(d, r => leaving(r.id, d) && (state(d, r.id).late || state(d, r.id).stillIn) && !state(d, r.id).co);
  if (!r) return { skip: "레이트 방 없음" };
  const c = anyRA(d, r.b); const res = await act(c, svcCall(c, d, r.id, "hkCheckout", roomObj(r), true), "R1");
  return { room: r.id, who: c.id, ok: res.ok, pass: !res.ok, actual: res.ok ? "저장됨(엔진·서버에 막는 규칙 없음)" : "거절: " + res.err.message };
});
scen("R2", "역방향", "청소 시작 없이 점검 완료", "시작 · 끝 기록이 빠진 채 저장되면 기록 결손(ERR-057)", 2, async d => {
  const x = rooms.find(r => { const s = state(d, r.id); return s.co && !s.start && !s.done; }); if (!x) return { skip: "대상 없음" };
  const c = hkHead(x.b); const res = await act(c, svcCall(c, d, x.id, "done", 2, 2), "R2"); const s = state(d, x.id);
  return { room: x.id, who: c.id, ok: res.ok, pass: !(res.ok && !s.start), actual: res.ok ? "저장됨 · start " + (s.start ? "있음" : "없음") : "거절" };
});
scen("R3", "역방향", "입실 가능이 된 뒤 프론트가 '퇴실 완료 취소'", "거절(0012 조건 저장: done이 비어 있을 때만)", 2, async d => {
  const x = rooms.find(r => { const s = state(d, r.id); return s.co && s.done; }); if (!x) return { skip: "대상 없음" };
  const c = anyFO(d); const res = await act(c, svcCall(c, d, x.id, "undoCheckout"), "R3"); const s = state(d, x.id);
  return { room: x.id, who: c.id, ok: res.ok, pass: !!s.co, actual: s.co ? "퇴실 완료 유지(거절됨)" : "퇴실 완료가 지워짐 + 입실 가능 남음(모순)" };
});
scen("R4", "역방향", "퇴실 완료 전에 '청소 끝' 누름", "퇴실 완료 없이 청소 끝이 저장되면 모순 상태", 1, async d => {
  const r = pickRoom(d, r => leaving(r.id, d) && !state(d, r.id).co); if (!r) return { skip: "대상 없음" };
  const c = anyRA(d, r.b); const res = await act(c, svcCall(c, d, r.id, "cleaned"), "R4");
  return { room: r.id, who: c.id, ok: res.ok, pass: !res.ok, actual: res.ok ? "저장됨(퇴실 완료 없음 + 청소 끝)" : "거절" };
});
// 같은 단추 두 번(같은 기기, 0.3초 안)
scen("D1", "동시성", "불출 요청 단추 두 번(0.3초)", "불출 1건", 2, async d => {
  const r = pickRoom(d, r => stayOn(r.id, d)); const c = anyFO(d); const inp = { roomId: r.id, b: r.b, building: roomObj(r).building, no: r.no, items: { big: 1 }, method: "hang" };
  const before = W.col("deliveries").size; await Promise.all([act(c, () => OPS.Desk.request(inp, c.a), "D1"), later(300, () => act(c, () => OPS.Desk.request(inp, c.a), "D1b"))]);
  const n = W.col("deliveries").size - before; L.deliv.push({ d, rid: r.id, inj: true }); return { room: r.id, who: c.id, pass: n === 1, actual: "불출 " + n + "건" };
});
scen("D2", "동시성", "업무 보내기 단추 두 번(0.3초)", "업무 1건", 1, async d => {
  const r = pickRoom(d, r => stayOn(r.id, d)); const c = anyFO(d); const inp = { kind: "repair", title: "에어컨 소음", room: r.no, building: r.b, roomId: r.id, toDept: "FM", priority: "일반" };
  const before = W.col("tasks").size; await Promise.all([act(c, () => OPS.Core.createTask(inp, c.a), "D2"), later(300, () => act(c, () => OPS.Core.createTask(inp, c.a), "D2b"))]);
  const n = W.col("tasks").size - before; L.tasks.push({ d, kind: "repair", key: "inj", need: true, inj: true }); return { room: r.id, who: c.id, pass: n === 1, actual: "업무 " + n + "건" };
});
scen("D3", "동시성", "청소 시작 두 번(0.3초)", "이력 '청소 시작' 1줄", 1, async d => {
  const x = rooms.find(r => { const s = state(d, r.id); return s.co && !s.start && !s.done && !busy.get(d + r.id); }); if (!x) return { skip: "대상 없음" };
  const c = anyRA(d, x.b); await Promise.all([act(c, svcCall(c, d, x.id, "start"), "D3"), later(300, () => act(c, svcCall(c, d, x.id, "start"), "D3b"))]);
  const n = (state(d, x.id).log || []).filter(l => l.act === "청소 시작").length; return { room: x.id, who: c.id, pass: n === 1, actual: "청소 시작 이력 " + n + "줄" };
});
// 두 사람 · 두 기기(2초 안)
scen("C1", "동시성", "프론트 '퇴실 완료 취소' ↔ 키핑 '청소 시작' 2초 안(ERR-035)", "모순 0(퇴실 완료 없음 + 청소 시작)", 3, async d => {
  const x = rooms.find(r => { const s = state(d, r.id); return s.co && !s.start && !s.done && !busy.get(d + r.id); }); if (!x) return { skip: "대상 없음" };
  const f = anyFO(d), h = anyRA(d, x.b); await Promise.all([act(f, svcCall(f, d, x.id, "undoCheckout"), "C1a"), later(R.inj.int(0, 2000), () => act(h, svcCall(h, d, x.id, "start"), "C1b"))]);
  await later(5000, () => 0); const s = state(d, x.id); const bad = !s.co && !!s.start;
  if (bad) await act(f, svcCall(f, d, x.id, "checkout", roomObj(roomById.get(x.id))), "C1 복구");   // 프론트가 알아차리고 다시 퇴실 완료(정답 장부 유지)
  return { room: x.id, who: f.id + "+" + h.id, pass: !bad, actual: bad ? "퇴실 완료 없음 + 청소 시작(모순)" : "모순 없음" };
});
scen("C2", "동시성", "룸메이드 둘이 같은 방 '청소 시작' 2초 안", "한 사람만 시작(다른 사람은 '이미 시작' 안내)", 2, async d => {
  const x = rooms.find(r => { const s = state(d, r.id); return s.co && !s.start && !s.done && !busy.get(d + r.id); }); if (!x) return { skip: "대상 없음" };
  const ras = onRA(d, x.b); if (ras.length < 2) return { skip: "인원 부족" }; const [a, b] = R.inj.shuffle(ras);
  await Promise.all([act(a, svcCall(a, d, x.id, "start"), "C2a"), later(R.inj.int(0, 2000), () => act(b, svcCall(b, d, x.id, "start"), "C2b"))]);
  const who = new Set((state(d, x.id).log || []).filter(l => l.act === "청소 시작").map(l => l.uid)); return { room: x.id, who: a.id + "+" + b.id, pass: who.size === 1, actual: "청소 시작한 사람 " + who.size + "명" };
});
scen("C3", "동시성", "시설 둘이 같은 업무를 '진행 중' / '보류' 2초 안", "한 변경만 반영(0012)", 1, async d => {
  const t = Array.from(W.col("tasks").entries()).find(([, v]) => v.toDept === "FM" && v.status === "접수"); if (!t) return { skip: "대상 없음" };
  const [a, b] = staff.filter(c => c.dept === "FM"); const ta = Object.assign({ id: t[0] }, t[1]);
  const [r1, r2] = await Promise.all([act(a, () => OPS.Core.move(ta, "진행 중", a.a), "C3a"), later(R.inj.int(0, 2000), () => act(b, () => OPS.Core.move(ta, "보류", b.a), "C3b"))]);
  const both = r1.ok && r2.ok; return { room: t[1].roomId, who: "FM1+FM2", pass: !both, actual: both ? "둘 다 반영" : "하나만 반영(" + W.col("tasks").get(t[0]).status + ")" };
});
scen("C4", "동시성", "같은 계정 두 기기에서 '재실 청소 완료' 1초 안", "이력 '청소 완료' 1줄", 1, async d => {
  const x = rooms.find(r => { const s = state(d, r.id); return s.reply && s.reply.type === "time" && !s.done && !busy.get(d + r.id); }); if (!x) return { skip: "대상 없음" };
  const c = anyRA(d, x.b); const twin = W.mkClient(c.id + "-기기2", { dept: c.dept, role: c.role, actor: c.actor, a: c.a, net: c.net }); W.reload(twin);
  await Promise.all([act(c, svcCall(c, d, x.id, "done", 2, 2), "C4a"), later(R.inj.int(0, 1000), () => act(twin, svcCall(twin, d, x.id, "done", 2, 2), "C4b"))]);
  W.clients.splice(W.clients.indexOf(twin), 1);
  const n = (state(d, x.id).log || []).filter(l => /^청소 완료/.test(l.act)).length; return { room: x.id, who: c.id + "×2", pass: n === 1, actual: "청소 완료 이력 " + n + "줄" };
});
scen("C5", "동시성", "프론트 퇴실 완료 ↔ 키핑 퇴실 확인(비번 제공 방) 2초 안", "비번 변경 업무 1건", 1, async d => {
  const r = pickRoom(d, r => leaving(r.id, d) && !state(d, r.id).co && state(d, r.id).pwGiven); if (!r) return { skip: "대상 없음" };
  const f = anyFO(d), h = anyRA(d, r.b); const before = Array.from(W.col("tasks").values()).filter(t => t.kind === "pwchange" && t.roomId === r.id).length;
  await Promise.all([act(f, svcCall(f, d, r.id, "checkout", roomObj(r)), "C5a"), later(R.inj.int(0, 2000), () => act(h, svcCall(h, d, r.id, "hkCheckout", roomObj(r), false), "C5b"))]);
  await later(3 * MIN, () => 0); const n = Array.from(W.col("tasks").values()).filter(t => t.kind === "pwchange" && t.roomId === r.id).length - before;
  return { room: r.id, who: f.id + "+" + h.id, pass: n === 1, actual: "비번 변경 업무 " + n + "건" };
});
// 휴먼 에러
scen("H1", "휴먼 에러", "프론트가 다른 동 같은 호수에 '퇴실 완료'(ERR-028·070)", "막거나 알아차리게 해야 함 — 그대로 저장되면 손님 있는 방이 청소 대상이 됨", 2, async d => {
  const r = pickRoom(d, r => leaving(r.id, d) && !state(d, r.id).co && twinOf(r) && stayOn(twinOf(r).id, d) && stayOn(twinOf(r).id, d - 1) === stayOn(twinOf(r).id, d)); if (!r) return { skip: "대상 없음" };
  const tw = twinOf(r), c = anyFO(d); const res = await act(c, svcCall(c, d, tw.id, "checkout", roomObj(tw)), "H1");
  return { room: tw.id + "(의도 " + r.id + ")", who: c.id, ok: res.ok, pass: !res.ok, actual: res.ok ? "손님 있는 " + tw.id + "에 퇴실 완료 저장 — 엔진·서버에 '오늘 퇴실 예정 아님' 검사 없음" : "거절", follow: res.ok ? { d, rid: tw.id } : null };
});
scen("H2", "휴먼 에러", "남의 기기(로그인된 채)로 처리", "기록의 처리자 = 실제 사람(시스템이 알 수 없음 — 기록 신뢰 한계)", 1, async d => {
  const x = rooms.find(r => { const s = state(d, r.id); return s.reply && s.reply.type === "time" && !s.done && !busy.get(d + r.id); }); if (!x) return { skip: "대상 없음" };
  const owner = anyRA(d, x.b); const res = await act(owner, svcCall(owner, d, x.id, "done", 2, 2), "H2");
  return { room: x.id, who: "실제: 다른 직원 / 기록: " + owner.id, pass: false, info: true, actual: res.ok ? "기록 처리자가 기기 주인으로 남음(구조상 감지 불가)" : "저장 실패" };
});
scen("H3", "휴먼 에러", "틀린 레이트 시각 '25:00'", "거절(형식 검사)", 1, async d => {
  const r = pickRoom(d, r => leaving(r.id, d) && !state(d, r.id).co); if (!r) return { skip: "대상 없음" }; const c = anyFO(d); const res = await act(c, svcCall(c, d, r.id, "late", "25:00"), "H3");
  return { room: r.id, who: c.id, pass: !res.ok, actual: res.ok ? "저장됨(시각 범위 검사 없음 — 형식 HH:MM만 봄)" : "거절" };
});
// 권한 우회: 화면에 없는 기능을 서버 호출로 직접
const BYP = [
  ["HK", "레이트 저장(프론트 전용 칸)", (c, d, r) => svcCall(c, d, r.id, "late", "13:00")],
  ["HK", "연장 저장", (c, d, r) => svcCall(c, d, r.id, "ext", true)],
  ["HK", "청소 종류 바꾸기", (c, d, r) => svcCall(c, d, r.id, "setKind", "전체재실")],
  ["HK", "VIP 지정", (c, d, r) => svcCall(c, d, r.id, "setVip", "")],
  ["HK", "예약표(roomDays) 저장", (c, d) => () => OPS.Store.set("roomDays", dateOf(d), { date: dateOf(d), n: 1 })],
  ["HK", "객실 목록(property) 줄이기", () => () => OPS.Store.set("property", "main", { rooms: { x: 1 } })],
  ["HK", "역할 값을 FO로 바꿔 업무 만들기(요청 부서 위조)", (c, d, r) => () => OPS.Core.createTask({ kind: "issue", title: "위조", roomId: r.id, room: r.no, building: r.b, toDept: "FM" }, Object.assign({}, c.a, { role: "FO" }))],
  ["FM", "남의 업무(키핑이 받은 것)를 '취소'로 — 화면 검사를 건너뛰고 서버에 직접", (c) => () => { const t = Array.from(W.cget(c, "tasks").values()).find(t => t.toDept === "HK" && t.status === "접수"); return t ? OPS.Store.update("tasks", t.id, { status: "취소", updatedAt: sched.now() }) : Promise.resolve("대상 없음"); }],
  ["FM", "설정 저장(부서장 — 허용이 정답)", () => () => OPS.Store.set("settings", "simProbe", { x: 1 }), true],
  ["FO", "직원 목록 저장", () => () => OPS.Store.set("staff", "simProbe", { x: 1 })],
  ["FO", "업무 지우기", (c) => () => { const t = Array.from(W.cget(c, "tasks").keys())[0]; return t ? OPS.Store.remove("tasks", t) : Promise.resolve(); }],
  ["FO", "업무 제목 고치기(내용 칸)", (c) => () => { const t = Array.from(W.cget(c, "tasks").values())[0]; return t ? OPS.Store.update("tasks", t.id, { title: "고침" }) : Promise.resolve(); }],
  ["HK", "청소 이력 지우기(log 덮어쓰기)", (c, d, r) => () => OPS.Store.set("roomSvc", sid(d, r.id), Object.assign({}, view(c, d, r.id) || {}, { log: [] }))]
];
scen("P1", "권한 우회", "화면에 없는 저장을 서버 호출로 직접(13가지)", "정답표대로 거절(설정은 부서장 허용)", 1, async d => {
  const out = []; let leak = 0;
  for (const [dept, name, mkfn, allow] of BYP) {
    const c = dept === "HK" ? anyRA(d) : dept === "FM" ? onFM(d)[0] : anyFO(d); const r = pickRoom(d, r => stayOn(r.id, d) && state(d, r.id).log);
    if (!r || !c) continue; const res = await act(c, mkfn(c, d, r), "P1");
    const accepted = res.ok && res.value !== "대상 없음"; const bad = allow ? !accepted : accepted; if (bad) leak++; out.push(dept + " " + name + ": " + (accepted ? "저장됨" : "거절") + (bad ? " ← 기대와 다름" : ""));
  }
  return { who: "부서별", pass: leak === 0, leak, actual: out.join(" / ") };
});
// 장애: 끊김(진행 중 업무 자동 실패 → 사람이 다시 누르거나 잊음). 하루 세 기기를 1~5분 끊는다
scen("O1", "장애", "기기 3대 1~5분 끊김(와이파이 · 지하)", "다시 연결 뒤 빠진 기록 0(자동 다시 보내기) — 지금은 사람이 다시 눌러야 함(ERR-050)", 3, async d => {
  const c = R.inj.pick(onRA(d, "main").concat(onRA(d, "annex"), onFO(d))); const off = R.inj.int(1, 5) * MIN; c.offUntil = sched.now() + off;
  sched.at(c.offUntil + 1000, () => W.reload(c)); return { who: c.id, pass: true, info: true, actual: "끊김 " + Math.round(off / MIN) + "분(결과는 끝의 데이터 대조에서 셈)" };
});
// 날짜 경계: 자정 · 08:00 교대 · 월말에 기록되는 불출 · 업무의 date 칸
scen("B1", "날짜 경계", "자정 직전·직후 불출(23:59 / 00:01)", "date 칸 = 달력 날짜(화면 묶음 기준과 일치하는지는 ui-sim에서 확인)", 1, async d => {
  const r = pickRoom(d, r => stayOn(r.id, d)); const c = R.inj.pick(onFO(d)); const out = [];
  for (const s of ["23:59", "00:01", "07:59", "08:01"]) { const t = T(d, s); await later(Math.max(0, t - sched.now()), () => 0); const res = await act(c, () => OPS.Desk.request({ roomId: r.id, b: r.b, building: roomObj(r).building, no: r.no, items: { big: 1 }, method: "hang" }, c.a), "B1"); out.push(s + "→" + (res.ok ? res.value.date : "실패")); L.deliv.push({ d, rid: r.id, inj: true }); }
  return { room: r.id, who: c.id, pass: true, info: true, actual: out.join(" · ") };
});
const SC_TIME = { R1: ["11:30", "13:00"], R2: ["11:00", "14:00"], R3: ["13:00", "16:00"], R4: ["08:30", "09:30"], D1: ["09:00", "21:00"], D2: ["09:00", "18:00"], D3: ["10:30", "13:00"], C1: ["10:00", "12:30"], C2: ["10:00", "13:00"], C3: ["09:00", "18:00"], C4: ["12:00", "16:00"], C5: ["08:30", "11:00"], H1: ["08:30", "10:30"], H2: ["12:00", "16:00"], H3: ["09:00", "11:00"], P1: ["14:00", "15:00"], O1: ["09:00", "16:00"], B1: ["23:00", "23:30"] };
function scheduleScenarios(d) {
  if (!INJ) return;
  SC.forEach(s => { for (let k = 0; k < s.n * INJ; k++) { const [a, b] = SC_TIME[s.id]; const t = T(d, a) + R.inj.int(0, Math.max(0, (T(d, b) - T(d, a)) / MIN)) * MIN;
    sched.at(t, async () => { const at = stamp(sched.now()); let r; try { r = await s.fn(d); } catch (e) { r = { pass: false, actual: "시나리오 오류: " + e.message }; }
      found(s.cls, Object.assign({ sc: s.id, title: s.title, expect: s.expect, day: d, at }, r));
      if (r && r.follow) followH1(r.follow); }); } });
}
// H1 이어짐: 손님 있는 방이 '퇴실 완료'가 된 뒤 키핑이 그 방 청소를 시작하는가(정답: 손님이 아직 있음)
function followH1({ d, rid }) {
  sched.at(sched.now() + 30 * MIN, () => {
    const s = state(d, rid); const r = roomById.get(rid); const fo = R.inj.chance(0.5);
    if (fo && s.co && !s.start) { const c = anyFO(d); act(c, svcCall(c, d, rid, "undoCheckout"), "H1 되돌림"); found("휴먼 에러", { sc: "H1a", title: "H1 뒤 30분 안에 프론트가 알아차려 되돌림", day: d, at: stamp(sched.now()), room: rid, pass: true, info: true, actual: "되돌림(사람이 알아차린 경우만)" }); return; }
    const c = anyRA(d, r.b); act(c, svcCall(c, d, rid, "start"), "H1 이어짐").then(res => found("휴먼 에러", { sc: "H1b", title: "H1 뒤 키핑이 손님 있는 방 청소 시작", expect: "막혀야 함", day: d, at: stamp(sched.now()), room: rid, who: c.id, pass: !res.ok, actual: res.ok ? "청소 시작 저장(손님 있는 방에 키핑 진입 가능)" : "거절" }));
  });
}

// ---------- 돌리기 ----------
(async () => {
  for (let d = 0; d < DAYS; d++) {
    // 근무 시작 때 각 기기가 자료를 다시 불러온다(새로 로그인)
    sched.at(T0 + d * DAY - 5 * MIN, () => staff.forEach(c => W.reload(c)));
    sched.at(T0 + d * DAY - 4 * MIN, () => { planDay(d); scheduleScenarios(d); });
  }
  const t0 = Date.now();
  await sched.run(T(DAYS, "07:59"), e => errs.push({ t: stamp(sched.now()), msg: String(e && e.message || e).slice(0, 160) }));
  const wall = Date.now() - t0;

  // ---------- 데이터 대조 ----------
  const svcAll = W.col("roomSvc");
  const missCo = L.co.filter(x => !(svcAll.get(sid(x.d, x.rid)) || {}).co);
  const missCoGaveUp = missCo.filter(x => x.gaveUp).length;
  const missClean = L.clean.filter(x => !(svcAll.get(sid(x.d, x.rid)) || {}).done);
  const stayWanted = L.stayClean.length, stayDid = L.stayClean.filter(x => x.did).length;
  const stayRecMissing = L.stayClean.filter(x => x.did && !(svcAll.get(sid(x.d, x.rid)) || {}).done).length;
  const tasks = Array.from(W.col("tasks").values());
  const pwByRoomDay = {}; tasks.filter(t => t.kind === "pwchange").forEach(t => { const k = t.roomId + "|" + t.date; pwByRoomDay[k] = (pwByRoomDay[k] || 0) + 1; });
  const pwDup = Object.values(pwByRoomDay).filter(n => n > 1).length;
  const pwNeed = L.tasks.filter(t => t.kind === "pwchange").length;
  const pwMissing = L.tasks.filter(t => t.kind === "pwchange").filter(t => { const s = svcAll.get(sid(t.d, t.rid)) || {}; return s.co && !s.pwTask; }).length;
  const delivExpected = L.deliv.length, delivOnServer = W.col("deliveries").size;
  const delivOpen = Array.from(W.col("deliveries").values()).filter(x => !x.done && !x.cancel).length;
  const tasksOpen = tasks.filter(t => OPS.OPEN.has(t.status)).length;
  const phantomCo = Array.from(svcAll.entries()).filter(([k, s]) => { if (!s.co) return false; const [dt, rid] = k.split("__"); const d = Math.round((Date.parse(dt + "T08:00:00+09:00") - T0) / DAY); return !leaving(rid, d); });
  const logCap = Array.from(svcAll.values()).filter(s => (s.log || []).length >= 20).length;
  const contradictions = Array.from(svcAll.entries()).filter(([, s]) => (!s.co && (s.cleaned || (s.start && s.cleaned))) && !s.reply).map(([k]) => k);
  // 운영 공백(사람 없음): 하우스맨 22:00~08:00 · 시설 19:00~08:00에 들어온 요청이 언제 처리됐나
  const inWin = (t, on, off) => { const h = new Date(t).getHours() * 60 + new Date(t).getMinutes(), a = +on.slice(0, 2) * 60 + +on.slice(3), b = +off.slice(0, 2) * 60 + +off.slice(3); return h >= a && h < b; };
  const nextOn = (t, on) => { const x = new Date(t); const [h, m] = on.split(":").map(Number); const y = new Date(x.getFullYear(), x.getMonth(), x.getDate(), h, m); if (y.getTime() <= t) y.setDate(y.getDate() + 1); return y.getTime(); };
  const avgMin = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0;
  const nd = Array.from(W.col("deliveries").values()).filter(x => !inWin(x.at, HM_ON, HM_OFF));
  const ndFo = nd.filter(x => x.done && x.done.role === "FO"), ndWait = nd.filter(x => x.done).map(x => (x.done.at - x.at) / MIN);
  const ndLeft = nd.filter(x => !x.done || x.done.at > nextOn(x.at, HM_ON)).length;
  const nf = tasks.filter(t => !inWin(t.createdAt, FM_ON, FM_OFF) && t.kind === "repair");
  const nfEasy = nf.filter(t => t.toDept === "FO"), nfHard = nf.filter(t => t.toDept === "FM");
  const nfHardStart = nfHard.filter(t => t.startedAt).map(t => (t.startedAt - t.createdAt) / MIN);
  const isMorning = t => { const h = new Date(t).getHours(); return h >= 8 && h < 11; };
  const split = (arr, at) => ({ night: arr.filter(x => !isMorning(at(x))).length, morning: arr.filter(x => isMorning(at(x))).length });
  const gaps = {
    note: "하우스맨(" + HM_ON + "~" + HM_OFF + ") · 시설(" + FM_ON + "~" + FM_OFF + ") 근무 밖의 불출 · 하자는 프론트가 직접 해결(대표 답 12/6). 아침 08~11시는 split08to11. 엔진 · 서버 수준 측정 — 화면 단추 · 누름 수 · 출근 때 인계는 ui-sim U12~U15",
    hours: { houseman: HM_ON + "~" + HM_OFF, facility: FM_ON + "~" + FM_OFF },
    split08to11: { deliveries: split(nd, x => x.at), deliveriesDoneByFront: split(ndFo, x => x.at), defects: split(nf, t => t.createdAt), defectsSimpleByFront: split(nfEasy, t => t.createdAt), defectsNeedFacility: split(nfHard, t => t.createdAt) },
    nightDeliveries: { count: nd.length, doneByFront: ndFo.length, frontDoneRejected: W.M.nightFoDelivFail || 0, leftForMorning: ndLeft, avgWaitMin: avgMin(ndWait) },
    afterHoursDefects: { count: nf.length, simpleByFront: nfEasy.length, simpleCompletedByFront: W.M.nightFoFixed || 0, frontMoveRejected: W.M.nightFoFixFail || 0,
      needsFacility: nfHard.length, facilityUntouchedTillMorning: nfHard.filter(t => !t.startedAt || t.startedAt >= nextOn(t.createdAt, FM_ON)).length, facilityStillOpenAtEnd: nfHard.filter(t => OPS.OPEN.has(t.status)).length, avgMinToStart: avgMin(nfHardStart) }
  };
  const bytes = {}; Object.keys(W.server).forEach(k => { let n = 0; W.col(k).forEach(v => { n += JSON.stringify(v).length; }); bytes[k] = { docs: W.col(k).size, kb: Math.round(n / 1024) }; });
  const canonState = JSON.stringify(Object.keys(W.server).sort().map(k => [k, Array.from(W.col(k).entries()).sort((a, b) => a[0] < b[0] ? -1 : 1)]));
  const stateHash = crypto.createHash("sha256").update(canonState).digest("hex").slice(0, 16);
  // 시나리오 요약
  const byId = {}; F.forEach(f => { const id = f.sc; const s = byId[id] || (byId[id] = { id, cls: f.cls, title: f.title, expect: f.expect, run: 0, pass: 0, fail: 0, skip: 0, info: 0, examples: [] }); s.run++; if (f.skip) s.skip++; else if (f.info) s.info++; else if (f.pass) s.pass++; else { s.fail++; if (s.examples.length < 3) s.examples.push({ day: f.day, at: f.at, room: f.room, who: f.who, actual: f.actual }); } });
  const out = {
    tool: "tools/sim/month-sim.js", note: "엔진 수준 시뮬레이션. 화면 · 읽기 권한 · 실제 네트워크는 포함하지 않음",
    seed: SEED, start: START, days: DAYS, inject: INJ, stateHash, wallMs: wall,
    staffCounted: counted, rooms: rooms.length,
    volume: { checkouts: L.co.length, outCleans: L.clean.length, stayRequested: stayWanted, stayCleaned: stayDid, deliveries: delivExpected, tasksIntended: L.tasks.length, lost: L.lost.length, writes: W.M.writes, realtimeDeliveries: W.M.realtime, reassignClicks: W.M.reassignClicks || 0, noShowUnhandled: W.M.noShowUnhandled || 0 },
    data: {
      checkoutMissing: missCo.length, checkoutMissingGaveUp: missCoGaveUp, outCleanNotInspected: missClean.length,
      stayCleanRecordMissing: stayRecMissing, pwTaskNeeded: pwNeed, pwTaskMissing: pwMissing, pwTaskDuplicate: pwDup,
      deliveriesExpected: delivExpected, deliveriesOnServer: delivOnServer, deliveriesOpenAtEnd: delivOpen, tasksOnServer: tasks.length, tasksOpenAtEnd: tasksOpen,
      phantomCheckout: phantomCo.length, contradictoryRoomDocs: contradictions.length, roomDocsAtLogCap20: logCap,
      offlineWorkFailed: W.M.offlineWork || 0, offlineGaveUp: W.M.offlineGaveUp || 0, serverRejected: W.M.rejected.length, mergeIfConflicts: W.M.conflicts
    },
    rejectedSample: W.M.rejected.slice(0, 5).map(x => ({ at: stamp(x.t), who: x.who, cl: x.cl, why: x.why })),
    scenarios: Object.values(byId).sort((a, b) => a.id < b.id ? -1 : 1),
    missingExamples: { checkout: missCo.slice(0, 6).map(x => ({ day: x.d, room: x.rid, leave: stamp(x.at), by: x.by, gaveUp: !!x.gaveUp })) },
    gaps,
    storage: bytes,
    engineErrors: errs.length, engineErrorSample: errs.slice(0, 8)
  };
  const json = JSON.stringify(out, null, 1);
  if (OUT) fs.writeFileSync(OUT, json); else console.log(json);
  if (DUMP) { const o = {}; Object.keys(W.server).forEach(k => { o[k] = {}; W.col(k).forEach((v, id) => { o[k][id] = Object.assign({ id }, v); }); }); fs.writeFileSync(DUMP, JSON.stringify(o)); }
  if (MD) {
    const L2 = []; L2.push(`| 시나리오 | 실행 | 통과 | 실패 | 건너뜀 | 참고 | 실패 예 |`, `|---|---|---|---|---|---|---|`);
    out.scenarios.forEach(s => L2.push(`| ${s.id} ${s.cls} · ${s.title || ""} | ${s.run} | ${s.pass} | ${s.fail} | ${s.skip} | ${s.info} | ${(s.examples[0] ? (s.examples[0].at + " " + (s.examples[0].room || "") + " " + s.examples[0].actual) : "").replace(/\|/g, "/").slice(0, 120)} |`));
    fs.writeFileSync(MD, `seed ${SEED} · ${START}부터 ${DAYS}일 · stateHash ${stateHash}\n\n` + L2.join("\n") + "\n\n데이터 대조: " + JSON.stringify(out.data) + "\n");
  }
  if (OUT) console.error(`seed ${SEED} · ${DAYS}일 · 쓰기 ${W.M.writes} · 시나리오 ${F.length} · stateHash ${stateHash} · ${wall}ms`);
})();
