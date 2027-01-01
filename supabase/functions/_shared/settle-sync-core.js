/* 정산 연동(결정 270 · DB 규칙 0072) — 서버 함수 gsheet-settle이 받은 "정산 줄 묶음"을 검사하고 장부 줄에 바뀐 시각을 붙이는 부분.
   - 구글 스크립트(tools/gsheet-push/Settle.gs stPayload_)가 만든 모양만 받는다. 글자 칸은 정해진 꼴만(결정 91 · 272 = 가 — 메모 원문 · 이름 · 전화가
     섞여 들어오면 저장하지 않고 거절). 뒤섞은 값은 글자 종류 + base64url 8글자.
   - Node 시험(tools/qa/settle-sync-test.js 끝부분)과 Deno 함수가 같은 파일을 쓴다. 손님 값은 로그 · 오류 글에 넣지 않는다(종류 코드만). */
(function (G) {
  "use strict";
  const MAX_PART = 8 * 1024 * 1024;
  const TOK = /^[A-Z][A-Za-z0-9_-]{8}$/, H8 = /^[A-Za-z0-9_-]{8}$/, YMD = /^\d{4}-\d{2}-\d{2}$/, YM = /^\d{4}-(0[1-9]|1[0-2])$/;
  const PHONE = /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/, LONGNUM = /\d{9,}/;
  const PAY = /^(총 요금|수수료 및 기타 비용|총 고객 결제 금액|총 지불금|Expedia Group 수수료) -?\d{1,12}$/;
  const RATE = /^[ \t]*\d{4}[ \t]*[-./년][ \t]*\d{1,2}[ \t]*[-./월][ \t]*\d{1,2}[ \t]*일?\.?[ \t]*(\([^)\n]{0,20}\))?[ \t]*\t[ \t]*[0-9,]{4,15}(\.\d+)?$/;
  const PAYLOAD_KEYS = ["v", "tk", "dual", "spanFail", "cells", "nights", "spans", "memo", "r4", "rmap", "ledger", "checks", "book", "dates", "misc", "colors", "hid"];
  class Bad extends Error { constructor(m) { super(m); this.code = "shape"; } }
  const need = (c, m) => { if (!c) throw new Bad(m); };
  const str = (v, n) => typeof v === "string" && v.length <= n;
  const num = v => typeof v === "number" && isFinite(v);
  const res = v => v === "" || (str(v, 40) && /^[\x21-\x7e]+$/.test(v));            // 가짜 예약번호: 보이는 ASCII만
  const free = (v, n) => str(v, n) && !PHONE.test(v) && !LONGNUM.test(v);              // 사람이 읽는 글(채널 이름 · 엔진 문장): 전화 · 긴 번호 없음
  const ymAdd = (ym, k) => { const y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + k; return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); };
  const kstYm = now => new Date(now + 9 * 3600e3).toISOString().slice(0, 7);

  // 한 묶음(달 × 동) 검사. 통과하면 그대로, 아니면 Bad(종류 shape)
  function checkPart(part, now) {
    need(part && typeof part === "object", "묶음이 없습니다");
    need(YM.test(part.ym || ""), "달 형식");
    const cur = kstYm(now); need(part.ym >= ymAdd(cur, -12) && part.ym <= ymAdd(cur, 2), "받는 달 범위 밖(지난 12달 ~ 다음 2달)");   // 2026-12-24 1년치 비교 — 앞쪽 12달 = 자동 삭제(0072)와 같은 기간
    need(part.bld === "main" || part.bld === "annex", "동");
    const P = part.payload; need(P && typeof P === "object" && !Array.isArray(P), "payload");
    Object.keys(P).forEach(k => need(PAYLOAD_KEYS.includes(k), "모르는 칸 " + k.slice(0, 10)));
    need(P.v === 1 || P.v === 2, "판");
    // v2 낱말 사전(Settle.gs stPack_): 뒤섞은 낱말(9글자)만 이어 붙인 것, 메모의 x는 그 번호(5비트씩 base64url, 마지막 글자 < 32)
    let ntk = 0;
    if (P.v === 2) {
      need(typeof P.tk === "string" && P.tk.length % 9 === 0 && P.tk.length <= 9 * 300000, "낱말 사전");
      for (let i = 0; i < P.tk.length; i += 9) need(TOK.test(P.tk.slice(i, i + 9)), "낱말 사전 낱말");
      ntk = P.tk.length / 9;
    } else need(P.tk === undefined, "v1 낱말 사전");
    const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const idxOk = x => { let v = 0, prev = -1; for (let i = 0; i < x.length; i++) { const c = B64.indexOf(x[i]); if (c < 0) return false; v = v * 32 + (c & 31); if (!(c & 32)) { prev += v + 1; if (prev >= ntk) return false; v = 0; } } return !x.length || !(B64.indexOf(x[x.length - 1]) & 32); };
    need(Array.isArray(P.cells) && P.cells.length <= 60000, "cells");
    P.cells.forEach(c => need(Array.isArray(c) && c.length === 8 && YMD.test(c[0]) && c[0].slice(0, 7) === part.ym && num(c[1]) && num(c[2]) && free(c[3], 30) && res(c[4]) && (c[5] === 0 || c[5] === 1) && (c[6] === 0 || c[6] === 1) && (c[7] === "" || H8.test(c[7])), "cells 줄"));
    need(Array.isArray(P.nights) && P.nights.length <= 60000, "nights");
    P.nights.forEach(n => need(Array.isArray(n) && n.length === 9 && YMD.test(n[0]) && num(n[1]) && str(n[2], 10) && num(n[3]) && free(n[4], 30) && (n[5] === 0 || n[5] === 1) && (n[6] === "" || YMD.test(n[6])) && num(n[7]) && res(n[8]), "nights 줄"));
    need(Array.isArray(P.spans || []), "spans");
    (P.spans || []).forEach(s => need(Array.isArray(s) && (s.length === 4 || s.length === 5) && num(s[0]) && YMD.test(s[1]) && num(s[2]) && num(s[3]) && (s.length === 4 || (Array.isArray(s[4]) && s[4].every(num))), "spans 줄"));
    need(P.memo && typeof P.memo === "object", "memo");
    Object.keys(P.memo).forEach(g => {
      const M = P.memo[g];
      need(H8.test(g) && M && H8.test(M.h) && H8.test(M.b) && (M.o === 0 || M.o === 1) && str(M.pay, 300) && str(M.rate, 4000) && str(M.t, 40000) && M.t.length % 9 === 0, "memo 줄");
      need(Object.keys(M).every(k => ["h", "b", "o", "pay", "rate", "t"].includes(k) || (k === "x" && P.v === 2)), "memo 칸");
      if (P.v === 2) need(typeof M.x === "string" && M.x.length <= 40000 && idxOk(M.x), "memo 낱말 번호");
      need(!M.pay || M.pay.split("\n").every(l => PAY.test(l)), "memo 결제 줄");
      need(!M.rate || M.rate.split("\n").every(l => RATE.test(l)), "memo 요금 줄");
      for (let i = 0; i < M.t.length; i += 9) need(TOK.test(M.t.slice(i, i + 9)), "memo 낱말");
    });
    need(P.r4 && typeof P.r4 === "object" && Object.keys(P.r4).every(t => res(t) && /^[0-9A-Za-z]{0,4}$/.test(P.r4[t])), "r4");
    need(P.rmap && typeof P.rmap === "object" && Object.keys(P.rmap).every(k => TOK.test(k) && k[0] === "R" && res(P.rmap[k])), "rmap");
    need(Array.isArray(P.ledger) && P.ledger.every(l => l && res(l.id.replace(/\|/g, "")) && /^[0-9A-Za-z]{0,4}$/.test(l.r4) && Array.isArray(l.rooms) && l.rooms.every(num) && YMD.test(l.in) && YMD.test(l.last) && num(l.n) && num(l.amt) && free(l.ch, 30) && str(l.k, 10) && Object.keys(l).every(k => ["id", "r4", "rooms", "in", "last", "n", "amt", "ch", "k"].includes(k))), "ledger");
    need(Array.isArray(P.checks) && P.checks.length <= 5000 && P.checks.every(c => c && ["zero", "nores", "dup"].includes(c.k) && YMD.test(c.d) && num(c.room) && /^[0-9A-Za-z]{0,4}$/.test(c.r4)), "checks");
    if (P.book !== null && P.book !== undefined) { need(typeof P.book === "object", "book"); need(JSON.stringify(P.book).length <= 600000, "book 크기"); (P.book.issues || []).forEach(i => need(str(i.msg || "", 600) && !PHONE.test(i.msg || ""), "book 문장")); }
    if (P.dates !== undefined) need(Array.isArray(P.dates) && P.dates.every(d => YMD.test(d)), "dates");
    if (P.misc !== undefined) need(Array.isArray(P.misc) && P.misc.every(m => Array.isArray(m) && m.length === 2 && YMD.test(m[0]) && num(m[1])), "misc");
    if (P.colors !== undefined && P.colors !== null) need(typeof P.colors === "object" && Object.keys(P.colors).length <= 60 && Object.keys(P.colors).every(k => free(k, 20) && /^#?[0-9A-Fa-f]{6}$/.test(String(P.colors[k]))), "colors");
    if (P.hid !== undefined) need(P.hid && typeof P.hid === "object" && Object.keys(P.hid).every(k => ["rooms", "n", "skip"].includes(k)) && Array.isArray(P.hid.rooms) && P.hid.rooms.length <= 400 && P.hid.rooms.every(r => typeof r === "string" && /^\d{3,5}$/.test(r)) && Number.isInteger(P.hid.n) && P.hid.n >= 0 && P.hid.n <= 2000 && ["", "filter", "unread", "many"].includes(P.hid.skip) && (!P.hid.skip || !P.hid.rooms.length), "hid");
    need(JSON.stringify(P).length <= MAX_PART, "묶음 크기 8MB 넘음");
    return part;
  }

  // 장부 줄에 바뀐 시각(t)을 붙임: 이전 묶음과 같은 줄이면 이전 시각, 새 줄 · 바뀐 줄이면 지금. 사라진 줄은 gone으로 남김(이전에 이미 gone이면 그 시각)
  function stampLedger(ledger, old, nowIso) {
    const key = l => JSON.stringify([l.id, l.r4, l.rooms, l.in, l.last, l.n, l.amt, l.ch, l.k]);
    const prev = new Map((old || []).map(l => [l.id, l]));
    const out = ledger.map(l => { const p = prev.get(l.id); return Object.assign({}, l, { t: p && !p.gone && key(p) === key(l) && p.t ? p.t : nowIso }); });
    const ids = new Set(ledger.map(l => l.id));
    (old || []).forEach(p => { if (!ids.has(p.id)) out.push(Object.assign({}, p, { gone: true, t: p.gone && p.t ? p.t : nowIso })); });
    return out;
  }

  // 2026-12-23(Ops 11기 — 해가 바뀔 때 12월 자료가 빈 자료로 덮이는 것 막기): 받은 묶음이 저장된 묶음보다 크게 줄었는지.
  //   old = settle_sheet_srv 결과(지문 · 장부). 장부 줄(사라짐 표시 빼고) 수로 비교한다(DB 규칙 없이 함수만 — 저장된 칸 수는 함수가 읽지 못함).
  //   돌려줌: "" = 저장해도 됨 / "skip" = 칸 0인데 저장된 것도 없음(아직 예약 없는 달 — 저장 · 실패 기록 없이 넘김)
  //           "empty" = 칸 0인데 저장된 장부가 있음 / "shrink" = 저장된 장부 20줄 이상에서 절반 미만으로 줄어듦 → 둘 다 저장하지 않고 옛 자료 유지
  const SHRINK_MIN = 20, SHRINK_RATIO = 0.5;
  function guardPart(part, old) {
    const P = part.payload, live = l => Array.isArray(l) ? l.filter(x => x && !x.gone).length : 0;
    const was = live(old && old.ledger), now = live(P.ledger);
    if (!P.cells.length) return { code: was ? "empty" : "skip", was, now };
    if (was >= SHRINK_MIN && now < was * SHRINK_RATIO) return { code: "shrink", was, now };
    return { code: "", was, now };
  }

  // ---- 나눠 저장(대표 결정 626 = 가, DB 규칙 0121) ----
  // 묶음을 통째로 보내면 저장 1번이 메모리를 많이 써 8초 한도를 넘었다. 조각(0114 settle_sheet_split과 같은 나눔)마다 지문을 내 바뀐 조각만, 한 번에 CHUNK 바이트 안쪽 토막으로 맡긴 뒤 한 번에 바꾼다.
  const CHUNK = 600 * 1024, PARTS = { memo: ["memo", "tk", "rmap"], ledger: ["ledger"], checks: ["checks"] };
  const utf = t => new TextEncoder().encode(t), bytes = v => utf(typeof v === "string" ? v : JSON.stringify(v)).length;
  const hex32 = async t => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", utf(t))).slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
  const partOf = k => Object.keys(PARTS).find(p => PARTS[p].includes(k)) || "base";
  // 칸 하나 → 토막들. CHUNK보다 크면 배열은 순서대로, 객체는 DB의 칸 순서(이름 바이트 길이 → 글자)대로 자른다 — 이어 붙이면 통째로 저장한 글과 같아진다
  function slices(part, k, v) {
    if (v === undefined) return [];
    const whole = [{ part, k, seq: 0, kind: "v", data: v, size: bytes(v) + k.length + 60 }];
    if (whole[0].size <= CHUNK || !v || typeof v !== "object") return whole;
    const arr = Array.isArray(v), out = []; let cur = null;
    const keys = arr ? v : Object.keys(v).map(x => [bytes(x), x]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).map(x => x[1]);
    keys.forEach(x => {
      const n = arr ? bytes(x) + 1 : bytes(JSON.stringify(x)) + bytes(v[x]) + 2;
      if (!cur || cur.size + n > CHUNK) out.push(cur = { part, k, seq: out.length, kind: arr ? "a" : "o", data: arr ? [] : {}, size: k.length + 60 });
      if (arr) cur.data.push(x); else cur.data[x] = v[x]; cur.size += n;
    });
    return out.length > 1 ? out : whole;
  }
  // have = 서버에 있는 조각 지문({ base: "…" }). → { parts: { base: { fp, n }, … }, batches: [[토막…]…] } n = 0이면 안 보냄
  async function planPieces(P, have) {
    const G4 = { base: {}, memo: {}, ledger: {}, checks: {} }, parts = {}, batches = []; let cur = null, size = 0;
    Object.keys(P).forEach(k => { if (P[k] !== undefined) G4[partOf(k)][k] = P[k]; });
    for (const name of Object.keys(G4)) {
      const fp = await hex32(JSON.stringify(G4[name])), items = have && have[name] === fp ? [] : Object.keys(G4[name]).reduce((a, k) => a.concat(slices(name, k, G4[name][k])), []);
      parts[name] = { fp, n: items.length };
      items.forEach(i => { if (!cur || size + i.size > CHUNK) { batches.push(cur = []); size = 0; } size += i.size; cur.push({ part: i.part, k: i.k, seq: i.seq, kind: i.kind, data: i.data }); });
    }
    return { parts, batches };
  }
  const noFn = e => !!e && (e.code === "PGRST202" || e.code === "42883"), again = e => !!e && (e.code === "57014" || !e.code);   // 함수 없음 = 규칙 적용 전 서버 / 한도 · 끊김 = 그 토막만 한 번 더
  // head = { branch, ym, bld, fp, src_modified, cells, nights }, P = 장부 시각까지 붙인 묶음(null = 저장된 것과 지문이 같음 → "받음"만), have = 조각 지문
  //   rpc(이름, 인자) → { data, error }. → { data: { changed }, error, sent: 보낸 토막 묶음 수, whole: 통째로 보냈는지 }
  async function savePart(rpc, head, P, have) {
    const call = async (n, p) => { let r = await rpc(n, { p }); if (again(r.error)) r = await rpc(n, { p }); return r; };
    const whole = async pl => Object.assign({ sent: 0, whole: true }, await rpc("settle_sheet_put", { p: Object.assign({}, head, { payload: pl }) }));
    let sent = 0;
    for (let turn = 0; turn < 2; turn++) {
      const run = crypto.randomUUID(), plan = P ? await planPieces(P, turn ? {} : have) : { parts: { base: { fp: "", n: 0 }, memo: { fp: "", n: 0 }, ledger: { fp: "", n: 0 }, checks: { fp: "", n: 0 } }, batches: [] };
      for (const items of plan.batches) { const r = await call("settle_sheet_piece", { run, items }); if (noFn(r.error)) return whole(P); if (r.error) return { data: null, error: r.error, sent }; sent++; }
      const c = await call("settle_sheet_commit", Object.assign({}, head, { run, parts: plan.parts }));
      if (noFn(c.error)) return whole(P || { v: 1 });
      if (c.error || !(c.data && c.data.stale)) return { data: c.data, error: c.error, sent };
      if (!P) break;   // 그 사이 다른 실행이 바꿈
    }
    return { data: null, error: { code: "stale" }, sent };
  }

  G.OPS = G.OPS || {}; G.OPS.SettleSyncCore = { checkPart, stampLedger, guardPart, planPieces, savePart, CHUNK, SHRINK_MIN, SHRINK_RATIO, Bad, MAX_PART, ymAdd, kstYm };
})(typeof window !== "undefined" ? window : globalThis);
