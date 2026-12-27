/* 청소 정산 — 구글 청소표에서 자동(DB 규칙 0102): 서버 함수 gsheet-settle이 받은 하루 묶음의 모양을 검사한다. 설계 docs/청소정산-드라이브자동-설계.md
   - 스크립트(tools/gsheet-push/Settle.gs csPack_)가 만든 코드 · 숫자만 받는다. 정해 둔 말이 아니면 저장하지 않고 거절 → 메모 · 이름 · 비번 · 연락처가 섞여 들어올 자리가 없다.
   - Node 시험(tools/qa/clean-settle-test.js)과 Deno 함수가 같은 파일을 쓴다. 오류 글에는 칸 이름만 넣는다(값 없음). */
(function (G) {
  "use strict";
  const YMD = /^\d{4}-\d{2}-\d{2}$/, YM = /^\d{4}-(0[1-9]|1[0-2])$/, ROOM = /^\d{3,4}$/, ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]{5,15}Z$/, ID = /^[A-Za-z0-9_-]{8,100}$/;
  const TYPES = { main: ["A", "B-1", "B", "C", "D"], annex: ["FS", "FT", "ST", "SD"] }, KINDS = ["청소", "전체", "재실"];
  const WHY = ["", "neg", "time", "noshow", "x", "add", "part", "nokind", "omit", "canc", "clnx", "noin", "cut", "stay", "dlv"];
  const ISS = ["dup", "nokind", "other", "ready", "notype", "skip", "skipdone", "xdone", "delivery", "timeval", "omit", "canc", "clnx", "noin", "cut", "stay", "dlv"];
  const CODES = ["tab", "header", "gperm"];   // 읽지 못한 까닭(옛 자료는 그대로 두고 표시만)
  class Bad extends Error { constructor(m) { super(m); this.code = "shape"; } }
  const need = (c, m) => { if (!c) throw new Bad(m); };
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  const keys = (o, list, m) => { need(o && typeof o === "object" && !Array.isArray(o), m); Object.keys(o).forEach(k => need(list.includes(k), m + " 모르는 칸")); };
  const kst = now => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);
  const realDay = d => typeof d === "string" && YMD.test(d) && !isNaN(Date.parse(d + "T00:00:00Z")) && new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
  const dayOk = (d, now) => realDay(d) && d >= "2025-01-01" && d <= kst(now);

  function checkList(b, now) {
    need(YM.test(b.ym || "") && b.ym >= "2025-01" && b.ym <= kst(now).slice(0, 7), "달");
    [b.days, b.dup].forEach(L => need(Array.isArray(L) && L.length <= 31 && L.every(d => dayOk(d, now) && d.slice(0, 7) === b.ym), "날짜 목록"));
    return { ym: b.ym, days: b.days, dup: b.dup };
  }
  function checkPart(p, b, date) {
    keys(p, ["v", "rows", "dcol", "dsum", "dm", "list", "iss", "tab", "odd"], "묶음");
    need([1, 2].includes(p.v) && int(p.rows, 0, 1500) && [0, 1].includes(p.dcol) && int(p.dsum, 0, 9999) && [0, 1].includes(p.dm), "묶음 숫자");
    need(Array.isArray(p.list) && p.list.length <= 1500, "방 목록");
    p.list.forEach(x => {
      need(Array.isArray(x) && x.length === 9, "방 줄");
      need(typeof x[0] === "string" && ROOM.test(x[0]) && (x[1] === "" || TYPES[b].includes(x[1])) && (x[2] === "" || x[2] === "정비X" || KINDS.includes(x[2])), "방 줄 이름");
      need([0, 1, 2].includes(x[3]) && WHY.includes(x[4]) && [0, 1].includes(x[5]) && int(x[6], 0, 9) && int(x[7], 0, 99) && int(x[8], 1, 3000), "방 줄 판정");
    });
    need(Array.isArray(p.iss) && p.iss.length <= 3000 && p.iss.every(x => Array.isArray(x) && x.length === 3 && ISS.includes(x[0]) && typeof x[1] === "string" && ROOM.test(x[1]) && int(x[2], 1, 3000)), "확인 목록");
    need(p.tab && typeof p.tab === "object" && !Array.isArray(p.tab), "정산 탭");
    Object.keys(p.tab).forEach(d => {
      need(realDay(d) && d.slice(0, 7) === date.slice(0, 7), "정산 탭 날짜");
      const D = p.tab[d]; need(D && typeof D === "object" && !Array.isArray(D), "정산 탭 줄");
      Object.keys(D).forEach(k => { const [t, kd, z] = k.split("|"); need(z === undefined && (k === "배달" || (k === "extra" && D[k] <= 9) || (TYPES[b].includes(t) && KINDS.includes(kd))) && int(D[k], 1, 999), "정산 탭 줄"); });
    });
    // 판 2(2026-12-25): 정산 탭에서 나눈 표 하나만 읽은 값. odd = 어느 표인지 정하지 못해 읽지 않은 날짜(그 달)
    if (p.odd !== undefined) need(p.v === 2 && Array.isArray(p.odd) && p.odd.length <= 31 && p.odd.every(d => realDay(d) && d.slice(0, 7) === date.slice(0, 7) && !p.tab[d]), "정산 탭 모양");
    const n = f => p.list.filter(f).length;
    return { payload: p, rows: p.rows, counted: n(x => x[3] === 1), skipped: n(x => x[3] === 0), deliv: p.dsum, checks: p.iss.filter(x => !["ready", "skip", "delivery", "timeval"].includes(x[0])).length };
  }
  // 하루(두 동). root = 청소표 맨 위 폴더 — 상위 폴더 사슬에 없으면 거절
  function checkDay(b, now, root) {
    need(dayOk(b.date, now), "날짜"); need(typeof b.modified === "string" && ISO.test(b.modified), "수정 시각");
    need(typeof b.mark === "string" && /^c\d{1,3}\|/.test(b.mark) && b.mark.split("|")[1] === b.modified && b.mark.length <= 60, "표식");
    need(Array.isArray(b.chain) && b.chain.length <= 5 && b.chain.every(x => typeof x === "string" && ID.test(x)), "폴더 사슬");
    if (!root) { const e = new Bad("청소표 폴더 설정 없음"); e.code = "nofolder"; throw e; }
    if (!b.chain.includes(root)) { const e = new Bad("청소표 폴더 밖 파일"); e.code = "folder"; throw e; }
    keys(b.parts || {}, ["main", "annex"], "동"); keys(b.codes || {}, ["main", "annex"], "까닭");
    return ["main", "annex"].map(x => {
      const code = (b.codes || {})[x], p = (b.parts || {})[x]; need(code === undefined || CODES.includes(code), "까닭"); need(!!code !== !!p, "동마다 자료 또는 까닭 하나");
      return Object.assign({ bld: x, date: b.date, mark: b.mark, modified: b.modified }, code ? { code } : checkPart(p, x, b.date));
    });
  }
  G.OPS = G.OPS || {}; G.OPS.CleanSettleCore = { checkList, checkDay, checkPart, TYPES, WHY, ISS, CODES };
})(typeof window !== "undefined" ? window : globalThis);
