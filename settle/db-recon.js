/* WINGS 명단 ↔ OPS 전체 고객 목록 대조 — 2026-12-09 대표 결정(4단계 "DB 명단 대조" · 138 = 가 시안대로 · 132 = 가 대조는 예약표 파일 없이)
   설계: docs/손님장부-0050-설계.md 6-3 · 7장 · 8장, 시안 tools/mock/대조결과-시안.png
   - 기준(원본) = 예약표 = OPS 전체 고객 목록(서버 guest_recon, 0050). WINGS 값으로 목록을 고치지 않는다(126 = 가) — 화면에서만 맞춘다.
   - 기본 가정: WINGS가 맞을 가능성이 높다 → 고칠 곳 기본 = 예약표, 늘 "확인 필요", 자동으로 고치지 않는다(설계 8-1).
   - 맞추는 순서: ① 동 · 객실 · 입실일 같음 → ② 예약번호 뒤 4자리 같고 입실일 ±7일 안(옮김 · 날짜 바뀜).
     이름만으로는 같은 예약이라 하지 않는다(설계 7-2). 정산만 볼 수 있는 사람은 목록에 이름 · 전체 예약번호가 없으므로 ① · ②만 쓴다.
   - 2026-12-22(대표 지적 "208호가 0329 인데 예약번호가 8913으로 뜨는지" · "302호도 8926이 시트안에 들어가있지도 않은데", Ops 11기 전달):
     sdb readWings(원본 그대로)는 윙스가 매긴 자체 「예약번호」만 읽어 플랫폼 번호와 끝자리가 달랐다. 윙스 파일의 「OTA번호」 칸(플랫폼 번호)을
     여기서 따로 읽어(addOta) 맞추기 · 끝자리 · 화면 번호를 그 번호로 한다. OTA번호가 빈 줄만 윙스 번호로 맞추고 따로 센다(stat.wings).
   - 화면(DOM) · 저장을 쓰지 않는 순수 계산. 쓰는 곳: settle/db.html, 시험 tools/qa/settle-db-recon-test.js */
(function (G) {
  "use strict";
  const BN = { main: "본관", annex: "신관" };
  const KIND = ["누락", "날짜 · 박수", "객실", "상태", "플랫폼", "예약번호"];   // 묶음 순서(설계 8-1) — 「예약번호」(2026-12-22 이중점검 #9 · #10)는 맨 뒤에 붙임
  const key4 = v => { const s = String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase(); return s ? s.slice(-4) : ""; };
  const dayN = iso => { const [y, m, d] = String(iso).split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const addDays = (iso, n) => new Date((dayN(iso) + n) * 864e5).toISOString().slice(0, 10);
  const nights = (ci, co) => dayN(co) - dayN(ci);
  // OPS 객실 id = "동id-호수"(js/rooms.js roomId). 동 id가 main · annex가 아니면 동은 모름(호수만 맞춤)
  const splitRoom = id => { const s = String(id || ""), i = s.lastIndexOf("-"); const b = i > 0 ? s.slice(0, i) : "", no = i >= 0 ? s.slice(i + 1) : s;
    return { dong: b === "main" || b === "annex" ? b : "", no: String(+no || no) }; };
  const roomTxt = (dong, no) => (dong === "annex" ? "신관 " : "") + no + "호";
  const md = iso => { const p = String(iso || "").split("-"); return p.length === 3 ? (+p[1]) + "/" + (+p[2]) : String(iso || ""); };

  // WINGS 상태 글자 → 예약 / 취소 / 노쇼. 모르는 글자는 대조에서는 "예약"(known()으로 따로 알림)
  //   2026-12-23 결정 470: 옛 야간 검수 na/가 쓰던 윙스 코드를 넣음 — X가 든 코드(X · CX · RX · XX) · RC = 취소(na/ staffLogKindLabel · v3dWingsStays), NS = 노쇼, RR · RS · CI · CO … = 정상(na/ CI_STS_CODES)
  function wState(t) {
    const s = String(t || "").trim();
    if (/취소|cancel|^(cxl|cx|cn|x|xx|rx|rc)$/i.test(s)) return "cancel";
    if (/노쇼|no[\s-]?show|^ns$/i.test(s)) return "noshow";
    return "live";
  }
  // 아는 상태 글자인가(취소 · 노쇼 · 정상). 아니면 화면이 "모르는 상태"로 알리고 체크인으로 단정하지 않는다
  const wKnown = t => wState(t) !== "live" || /^(rr|rs|r|ci|i|in|co|o|out|du|ok|예약|예약완료|예약확정|확정|재실|투숙|투숙중|입실|체크인|퇴실|체크아웃|check[\s-]?in|check[\s-]?out|reserved|confirmed)$/i.test(String(t || "").trim());
  // 「확인 못 함」(예약표에서 칸이 나뉜 예약) — 까닭마다 직원이 할 일
  const UNK_FIX = { unread: "예약표 다음 달 칸을 눈으로 확인(다음 달 자료가 OPS에 없음)", nono: "예약표에서 나뉜 칸마다 메모에 같은 예약번호 적기", numck: "예약표 1일 칸 메모의 예약번호를 윙스 번호로 고치기(다른 예약이면 그 칸 확인)" };
  const W_TXT = { live: "예약", cancel: "취소", noshow: "노쇼" };
  const L_TXT = { future: "예정", stay: "투숙", out: "퇴실", noshow: "노쇼", gone: "예약표에서 사라짐" };
  const wGone = s => s === "cancel" || s === "noshow";
  const lGone = s => s === "gone" || s === "noshow";

  // 플랫폼 글자 맞추기: 아는 채널만 비교(둘 다 알 때만 — 표기 차이로 거짓 불일치가 나지 않게)
  const CH = [["agoda", /아고다|agoda/i], ["booking", /부킹|booking/i], ["expedia", /익스피디아|expedia|hotels\.com/i], ["airbnb", /에어비앤비|비엔비|airbnb/i],
    ["trip", /씨트립|트립닷컴|trip\.com|ctrip|트립/i], ["yanolja", /야놀자|yanolja/i], ["yeogi", /여기어때|yeogi/i], ["naver", /네이버|naver/i]];
  const chan = t => { const s = String(t || ""); const x = CH.find(([, re]) => re.test(s)); return x ? x[0] : ""; };

  // ---- 윙스 「OTA번호」(플랫폼 예약번호) — sdb readWings가 읽지 않는 칸. 쓰는 곳: settle/db.html · 16칸 연락처 짝(db-calc) · 커맨드 센터 「오늘 입실」(js/app.js)
  const norm = v => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const H_RES = ["예약번호", "Rsvn No", "RsvnNo", "Rsvn No."], H_OTA = ["OTA번호", "OTA No", "OTA No.", "OTA 번호", "OTA예약번호", "채널예약번호", "외부예약번호", "OtaNo"];
  // 날짜 칸 읽기 — sdb isoOf와 같은 규칙(엔진이 밖에 내놓지 않아 같은 글을 옮김, 시험이 readWings와 대조)
  function isoCell(v) {
    const p = n => String(n).padStart(2, "0");
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "number" && v > 2e4 && v < 8e4) return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5).toISOString().slice(0, 10);
    if (Object.prototype.toString.call(v) === "[object Date]") return v.getFullYear() + "-" + p(v.getMonth() + 1) + "-" + p(v.getDate());
    const s = String(v).trim(), m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/); if (m) return `${m[1]}-${p(m[2])}-${p(m[3])}`;
    const e = s.match(/^(\d{1,2})[\s-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-]+(\d{4})/i);
    return e ? `${e[3]}-${p("janfebmaraprmayjunjulaugsepoctnovdec".indexOf(e[2].toLowerCase()) / 3 + 1)}-${p(e[1])}` : null;
  }
  // 객실 칸에 방이 여러 개("3307, 3507" → readWings가 "33073507"로 이어 붙임) = 호수 꼴(3~4자리)이 아님
  const multiRoom = w => !/^\d{3,4}$/.test(String(+w.room || w.room || ""));
  // 윙스 파일 → { has(칸 있음), map: 윙스 예약번호(norm) → OTA번호 글자 그대로 }
  function otaMap(wb, X) {
    X = X || G.XLSX;
    const out = { has: false, map: new Map() };
    try {
      const ws = wb.Sheets[wb.SheetNames[0]], aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });   // raw: true — 숫자 칸의 12자리 넘는 OTA번호가 보이는 글자("1.23457E+11")로 읽히지 않게(독립 검수 12/22). readWings도 raw: true
      const t = v => (v == null ? "" : typeof v === "number" ? (Number.isInteger(v) && Math.abs(v) < 1e21 ? v.toFixed(0) : String(v)) : String(v)).trim(), hk = v => t(v).replace(/\s+/g, "").toLowerCase();
      const R0 = H_RES.map(hk), O0 = H_OTA.map(hk);
      for (let i = 0; i < Math.min(aoa.length, 15); i++) {
        const r = (aoa[i] || []).map(hk), cr = r.findIndex(x => R0.includes(x)), co = r.findIndex(x => O0.includes(x));
        if (cr < 0) continue;
        out.sts = r.some(x => x === "상태" || x === "sts");   // readWings가 읽는 상태 칸이 있는가(없으면 취소를 알 수 없음)
        // [2026-12-23 재검수 C10] readWings(원본 그대로)는 객실 · 날짜 · 예약번호 중 하나라도 없는 줄을 말없이 뺀다 → 같은 조건으로 뺀 줄을 까닭과 함께 모은다(lost). 손님 이름은 담지 않음
        const at = ns => r.findIndex(x => ns.map(hk).includes(x)), cs = at(["상태", "Sts"]), cm = at(["객실번호", "Room No"]), ca = at(["입실일자", "Arr Date"]), cd = at(["퇴실일자", "Dep Date"]);
        out.lost = []; out.total = 0; out.rawRoom = new Map();
        aoa.slice(i + 1).forEach(x => { x = x || [];
          const no = t(x[cr]), room = t(x[cm]), ci = isoCell(x[ca]), cod = isoCell(x[cd]), dig = /\d/.test(room);
          if (!no && !(dig && (ci || cod))) return;   // 빈 줄 · 합계 줄
          out.total++; if (no && dig) out.rawRoom.set(norm(no) + "|" + room.replace(/\D/g, ""), room);
          const why = !ci || !cod ? "date" : !no ? "resno" : !dig ? "room" : ""; if (!why) return;
          out.lost.push({ why, no, room, ci: ci || "", co: cod || "", dateRaw: why === "date" ? [t(x[ca]) || "(빈칸)", t(x[cd]) || "(빈칸)"].join(" ~ ") : "", status: cs >= 0 ? t(x[cs]) : "" });
        });
        if (co < 0) return out;
        out.has = true;
        aoa.slice(i + 1).forEach(x => { const k = norm((x || [])[cr]), o = t((x || [])[co]); if (k && o && !out.map.has(k)) out.map.set(k, o); });
        return out;
      }
    } catch (e) {}
    return out;
  }
  // readWings 줄마다 .ota(글자 그대로, 없으면 "")를 붙인다. 돌려줌 = { has, n(OTA번호 있는 줄) }
  function addOta(rows, wb, X) {
    const m = otaMap(wb, X); let n = 0;
    (rows || []).forEach(w => { w.ota = m.map.get(norm(w.resNo)) || ""; if (w.ota) n++; w.noSts = m.sts === false; if (m.rawRoom && multiRoom(w)) w.roomRaw = m.rawRoom.get(norm(w.resNo) + "|" + w.wingsRoom) || w.wingsRoom; });
    markShared(rows);
    return { has: m.has, n, rows: (rows || []).length, total: m.total == null ? (rows || []).length : m.total, lost: m.lost || [] };
  }
  // OTA번호 → 맞출 열쇠들(전체 + 6자리 넘는 조각 — 윙스 접미번호 "-1" 등은 버림, 옛 야간 검수 na/와 같은 규칙)
//   2026-12-25(Ops 11기 실제 파일 대조): 「번호-번호-호텔코드」 꼴(웹베즈)은 마지막 조각이 모든 예약에 같다 → 열쇠로 쓰지 않는다(다른 손님과 짝이 됨).
  //     세 조각 이상이면 마지막 조각, 그 밖에는 파일 안에서 번호가 다른 예약들이 같이 가진 조각(skip, markShared)을 뺀다. 뺀 줄은 이어 붙인 전체도 끝자리가 같아 열쇠에서 뺀다
  const segs = v => String(v || "").split(/[-_\s/]+/).map(norm).filter(Boolean);
  const otaKeys = (v, skip) => {
    const f = norm(v); if (!f) return [];
    const S = segs(v), all = S.filter(p => p.length >= 6 && p !== f), cut = S.length >= 3 ? S[S.length - 1] : "";
    const keep = all.filter((p, i) => !(skip && skip.has(p)) && !(cut && p === cut && all.indexOf(p) > 0));
    return keep.length && (cut || keep.length < all.length) ? keep : (keep.length ? keep : all).concat([f]);
  };
  // 줄마다 .otaSkip = 여러 예약이 같이 가진 조각. 맨 앞 번호가 서로 다른 예약에 함께 나오고 자기 맨 앞 번호가 아닌 조각만(한 예약의 방 번호 "-1" · "-2"는 앞 번호가 같아 그대로)
  function markShared(rows) {
    const by = new Map(), P = (rows || []).filter(w => w && w.ota).map(w => { const p = segs(w.ota).filter(x => x.length >= 6), first = p.find(x => /\d/.test(x)) || p[0]; return { w, p, first }; });
    P.forEach(({ p, first }) => p.forEach(x => { if (!by.has(x)) by.set(x, new Set()); by.get(x).add(first); }));
    P.forEach(({ w, p, first }) => { const s = p.filter(x => x !== first && by.get(x).size > 1); if (s.length) w.otaSkip = new Set([...(w.otaSkip || []), ...s]); });
  }
  // 한 윙스 줄의 비교 번호 = OTA번호(있으면) · 없으면 윙스 자체 번호. 16칸 짝 · 오늘 입실 대조도 이것 하나를 쓴다(원칙 4)
  const resKeysOf = w => { const ks = w && w.ota ? otaKeys(w.ota, w.otaSkip) : []; return ks.length ? ks : (w && norm(w.resNo) ? [norm(w.resNo)] : []); };
  const resShow = w => w && w.ota ? String(w.ota).trim() : w && w.resNo ? "윙스 " + String(w.resNo).trim() : "";

  // 목록 줄 { room, ci, out, nights, platform, state, sheetPos, resLast4, resKey?, name?, src } · WINGS 줄(sdb readWings) { resNo, status, dong, room, wingsRoom, name, ci, co, partner }
  function compare(wings, list, opts) {
    opts = opts || {}; markShared(wings);
    // 2026-12-21(대표 지적 "807 윙스보니. 있고 시트도있는데 왜뜰까", Ops 11기 전달): WINGS 객실 칸에 방이 여러 개("3307, 3507")거나 배정 전이면
    //   sdb readWings가 숫자를 이어 붙여 "33073507"처럼 읽는다(sdb.js는 원본 그대로라 여기서 막음) → 호수 꼴(3~4자리)이 아니면 호수로 쓰지 않는다(결정 284 문구 "윙스 배정 전")
    const W = (wings || []).map((w, i) => { const no = String(+w.room || w.room || ""), bad = !/^\d{3,4}$/.test(no);
      const ks = resKeysOf(w).map(key4).filter(Boolean);
      return { i, w, dong: bad ? "" : w.dong, no: bad ? "" : no, bad, ci: w.ci, co: w.co, k4: ks[0] || "", k4s: ks, byOta: !!w.ota, st: wState(w.status), ch: chan(w.partner) }; });
    const same = (w, l) => !!(l.k4 && w.k4s.includes(l.k4));
    const stat = { ota: 0, wings: 0, room: 0 };   // 짝 맞춘 근거: OTA번호 같음 · 윙스 자체 번호 같음 · 번호는 다르거나 없고 방 · 입실일만
    const wRoom = w => w.bad ? "윙스 객실 배정 전" : roomTxt(w.dong, w.no);
    const L = (list || []).map((g, i) => { const r = splitRoom(g.room); return { i, g, dong: r.dong, no: r.no, ci: g.ci, co: g.out, k4: g.resLast4 || key4(g.resKey), st: g.state, ch: chan(g.platform) }; });
    const usedL = new Set(), pairs = [], loneW = [];
    // 예약표 칸(정산 연동 자료) — 있으면 목록에서 생긴 거짓 경고를 거른다. sheetFrom ~ sheetTo = 그 자료가 덮는 입실일
    const SH = new Map(); (opts.sheet || []).forEach(b => SH.set(b.room + "|" + b.ci, b));
    const shOn = !!(opts.sheet && opts.sheet.length), inSh = ci => shOn && (!opts.sheetFrom || ci >= opts.sheetFrom) && (!opts.sheetTo || ci <= opts.sheetTo);
    const shOf = (dong, no, ci) => SH.get((dong || "main") + "-" + no + "|" + ci) || (!dong ? SH.get("annex-" + no + "|" + ci) : null);
    // 달을 걸친 예약(2026-12-25): 예약표 칸 기준 박수를 윙스와 맞춘다 → "same" | "diff" | "unread"(이어질 달 자료 없음) | "nono"(다음 달 칸에 번호가 없어 이을 수 없음)
    //   윙스도 두 줄로 나눠 적었으면(같은 방 · 같은 번호 · 이어지는 날짜) 끝까지 이어서 본다
    const wEnd = w => { let co = w.co; for (let i = 0; i < 24; i++) { const n = W.find(x => !x.bad && !wGone(x.st) && x.no === w.no && x.dong === w.dong && x.ci === co && x.k4s.some(k => w.k4s.includes(k))); if (!n || n.co <= co) break; co = n.co; } return co; };
    const spanOf = (w, l, s) => {
      const end = s.end || s.co;
      if (w.co === end) return s.open === "unread" && !lGone(l.st) && l.co > end ? "unread" : "same";
      // 1일 칸의 번호만 다름(취소 뒤 다시 예약해 옛 번호가 남은 칸): 윙스 · 목록 퇴실이 모두 뒤 칸 끝과 같고 1일에 따로 든 윙스 예약이 없으면 박수는 맞고 번호만 확인. 그 칸 메모에 윙스 번호가 있으면 같은 예약
      if (s.alt && w.co === s.alt.co && l.co === w.co && !W.some(x => !x.bad && !wGone(x.st) && x.no === w.no && x.dong === w.dong && x.ci === s.alt.ci)) return memoAt(w, s.room, s.alt.ci, s.alt.co) ? "same" : "numck";
      if (w.co > end) return s.open === "unread" ? "unread" : s.open === "nono" && l.co === w.co ? "nono" : "diff";   // 번호가 없어 못 잇는데 목록 퇴실은 윙스와 같음 = 맞음도 틀림도 아님. 목록도 다르면 그대로 틀림
      return end !== s.co && wEnd(w) === end ? "same" : "diff";
    };
    const unk = [];   // 「확인 못 함」 줄
    let quiet = 0;   // 거른 거짓 경고 수(화면 한 줄 안내용)
    // ① 동 · 객실 · 입실일
    const byRC = new Map();
    L.forEach(l => { const k = l.no + "|" + l.ci; if (!byRC.has(k)) byRC.set(k, []); byRC.get(k).push(l); });
    const rest = [];
    // 같은 방 · 동에서 WINGS 예약 기간을 덮는 살아 있는 예약표 줄 — 예약표 연동은 같은 손님 연박을 한 줄로 합친다(808 · 1406 · 1609, 2026-12-21 운영 확인)
    //   2026-12-22 이중점검 #10: 양쪽 번호가 있고(윙스 OTA번호 · 목록 번호) 다르면 같은 예약이 아니다 → 덮음으로 보지 않고 「같은 방 겹침」(overlap)으로 남김
    //   2026-12-25: 예약표 메모에 윙스 자체 번호를 적은 예약도 있다(익스피디아 일부) → 목록 번호가 그 줄의 자체 번호 · OTA번호 전체와 같으면 같은 예약
    const ownNo = (w, l) => { const k = norm(l.g.resKey); return k ? k === norm(w.w.resNo) || k === norm(w.w.ota) : !!l.k4 && l.k4 === key4(w.w.resNo); };
    const numDiff = (w, l) => !!(w.byOta && l.k4 && !same(w, l) && !ownNo(w, l));
    const coverAll = w => w.bad ? [] : L.filter(l => !lGone(l.st) && l.no === w.no && (!l.dong || !w.dong || l.dong === w.dong) && l.ci <= w.ci && w.co <= l.co && l.ci !== w.ci);
    const overlap = [];
    //   연장을 새 예약번호로 받은 손님(예약표는 한 줄로 이어 적고 메모에 두 번호, 윙스는 두 예약) = 덮음 — 그 방 그 기간 예약표 칸 메모에 윙스 번호가 있으면(opts.memoHas, Ops 11기 2026-12-22)
    const memoAt = (w, room, from, to) => !!(opts.memoHas && opts.memoHas(room, from, to, [...new Set(resKeysOf(w.w).concat(w.w.ota ? [norm(w.w.ota)] : []))]));
    const inMemo = (w, l) => memoAt(w, (l.dong || w.dong || "main") + "-" + w.no, l.ci, l.co);
    const cover = w => { const all = coverAll(w), ok = all.find(l => !numDiff(w, l) || inMemo(w, l)); if (!ok && all.length) overlap.push([w, all[0]]); return ok || null; };
    const covered = [];
    W.forEach(w => {
      if (w.bad) { rest.push(w); return; }
      const c = (byRC.get(w.no + "|" + w.ci) || []).filter(l => !usedL.has(l.i) && (!l.dong || !w.dong || l.dong === w.dong))
        .sort((a, b) => (lGone(a.st) ? 1 : 0) - (lGone(b.st) ? 1 : 0));   // 같은 방 · 입실일이면 살아 있는 줄 먼저
      let hit = c.find(l => same(w, l) && !lGone(l.st)) || c.find(l => !lGone(l.st)) || c.find(l => same(w, l)) || c[0];
      if (hit && lGone(hit.st) && !wGone(w.st)) { const n0 = overlap.length, cv = cover(w); overlap.length = n0; if (cv) { usedL.add(hit.i); usedL.add(cv.i); covered.push([w, cv]); return; } }   // 사라진 줄 대신 연박 줄(번호 다른 겹침은 사라진 줄과 짝으로 그대로 봄)
      if (hit) { usedL.add(hit.i); pairs.push([w, hit]); } else rest.push(w);
    });
    // ② 예약번호 뒤 4자리 + 입실일 ±7일(룸체인지 · 날짜 변경). 윙스 객실 배정 전 · 여러 객실 줄은 같은 예약번호 줄을 모두 가져간다
    rest.forEach(w => {
      const cand = w.k4s.length ? L.filter(l => !usedL.has(l.i) && same(w, l) && Math.abs(dayN(l.ci) - dayN(w.ci)) <= 7)
        .sort((a, b) => (lGone(a.st) ? 1 : 0) - (lGone(b.st) ? 1 : 0) || Math.abs(dayN(a.ci) - dayN(w.ci)) - Math.abs(dayN(b.ci) - dayN(w.ci))) : [];
      const hit = cand[0];
      if (hit) { usedL.add(hit.i); pairs.push([w, hit]); if (w.bad) cand.slice(1).filter(l => l.ci === hit.ci).forEach(l => usedL.add(l.i)); return; }
      const n0 = overlap.length, cv = cover(w);   // ③ 연박으로 합쳐진 줄이 덮음 → 같은 예약으로 봄(문제 아님). 번호가 다르면 overlap(아래 「예약번호」 줄)
      if (cv) { usedL.add(cv.i); covered.push([w, cv]); } else if (overlap.length === n0) loneW.push(w);
    });

    const probs = [];
    const lNo = l => l && l.g.resKey && !opts.short ? String(l.g.resKey) : l && l.k4 ? "…" + l.k4 : "";   // 예약표 쪽 = 상세 등급만 전체(guest_recon full), 그 밖은 끝 4자리
    const wShow = w => opts.short ? (w.k4 ? "…" + w.k4 : "") : resShow(w.w);   // opts.short = 커맨드 센터 「오늘 입실」(끝 4자리만, 결정 453은 DB 명단 화면만)
    const fixOf = l => l && l.g.sheetPos ? "예약표 " + l.g.sheetPos + "행" : "예약표 · 확인 필요";
    // 짝 맞은 줄: 다른 칸마다 한 줄(시트 값 ← WINGS 값). 묶음 = 처음 다른 칸
    pairs.forEach(([w, l]) => {
      if (same(w, l)) stat[w.byOta ? "ota" : "wings"]++; else stat.room++;
      const lines = [];
      if (l.ci !== w.ci) lines.push({ f: "입실일", s: md(l.ci), w: md(w.ci), kind: 1 });
      const sb = !w.bad && inSh(w.ci) ? shOf(w.dong, w.no, w.ci) : null, sj = sb ? spanOf(w, l, sb) : "", un = sj === "unread" || sj === "nono" || sj === "numck";   // 그 방 · 입실일의 예약표 칸(달을 걸치면 이은 것)
      const sc = l.ci === w.ci ? sb : null, lco = sc ? sc.end || sc.co : l.co;   // 예약표 칸이 있으면 그 칸의 퇴실(목록은 연박을 합쳐 길 수 있음)
      const ln = nights(l.ci, lco), wn = nights(w.ci, w.co);
      if (un && !wGone(w.st)) unk.push({ why: sj, room: roomTxt(w.dong, w.no), ci: w.ci, wNo: wShow(w), s: nights(sb.ci, sb.end || sb.co), w: wn, text: sj === "numck" ? `${md(sb.alt.ci)} 칸 메모의 예약번호가 윙스와 다름(박수 ${wn}박은 맞음)` : `칸이 나뉜 예약 박수 확인 못 함(예약표 ${nights(sb.ci, sb.end || sb.co)}박까지 · 윙스 ${wn}박)`, fix: UNK_FIX[sj], wi: w.i, li: l.i });
      if (sc && (sj === "same" || un)) { /* 박수 맞음(이은 칸) · 확인 못 함은 틀린 줄로 세지 않음 */ }
      else if (ln !== wn) lines.push({ f: "박수", s: ln + "박", w: wn + "박", kind: 1 });
      else if (lco !== w.co) lines.push({ f: "퇴실일", s: md(lco), w: md(w.co), kind: 1 });
      if (!w.bad && (l.no !== w.no || (l.dong && w.dong && l.dong !== w.dong))) lines.push({ f: "호수", s: roomTxt(l.dong || w.dong, l.no), w: roomTxt(w.dong, w.no), kind: 2 });
      if (wGone(w.st) !== lGone(l.st)) lines.push({ f: "상태", s: L_TXT[l.st] || l.st, w: W_TXT[w.st], kind: 3 });
      if (l.ch && w.ch && l.ch !== w.ch) lines.push({ f: "플랫폼", s: l.g.platform, w: w.w.partner, kind: 4 });
      // 2026-12-22 이중점검 #9: 같은 방 · 입실일이라도 양쪽 번호가 있고(윙스 OTA번호 · 목록 번호) 다르면 「예약번호 다름」 — 윙스 자체 번호만 있는 줄은 보지 않음(OTA번호와 꼴이 달라 거짓 경고)
      //   그 방 · 그 기간 예약표 칸 메모에 윙스 번호가 있으면(맨 앞이 아닌 줄에 적힘 — 웹베즈) 다름이 아님(2026-12-25)
      if (numDiff(w, l) && !memoAt(w, (l.dong || w.dong || "main") + "-" + l.no, w.ci, w.co)) lines.push({ f: "예약번호", s: lNo(l), w: wShow(w), kind: 5 });
      // 예약표 칸에 WINGS와 같은 방 · 입실일 · 퇴실일 예약이 따로 있으면 날짜 · 박수 · 사라짐 차이는 목록 쪽 모양 차이(연박 합침 · 늦은 반영)
      if (!lines.length) { if (sc && !un && l.co !== lco) quiet++; return; }   // 목록만 연박을 합쳐 길었던 줄 = 거른 것으로 셈
      if (sb && (sj === "same" || un)) { const n0 = lines.length; for (let j = lines.length - 1; j >= 0; j--) if (lines[j].kind === 1 || (lines[j].kind === 3 && !wGone(w.st))) lines.splice(j, 1); if (n0 !== lines.length && !lines.length && !un) quiet++; }
      if (!lines.length) return;
      probs.push({ kind: Math.min(...lines.map(x => x.kind)), room: w.bad ? roomTxt(l.dong, l.no) : roomTxt(w.dong, w.no), ci: w.ci, last4: w.k4 || l.k4, wNo: wShow(w), lNo: lNo(l), numSame: same(w, l), lines, fix: fixOf(l),
        id: ["p", w.dong, w.no, w.ci, w.k4].join("|"), wi: w.i, li: l.i, roomId: l.g.room });
    });
    // WINGS엔 있는데 예약표(목록)에 없음 — WINGS에서 취소 · 노쇼인 줄은 빼고
    //   OPS 손님 목록은 예약표 칸 메모에 손님 정보(이름 · 예약번호 · 연락처)가 있는 칸만 받는다(예약표 연동 guestRows) — 메모가 빈 칸은 예약표에 있어도 여기 "없음"으로 나온다
    loneW.filter(w => !wGone(w.st)).filter(w => { if (!w.bad && inSh(w.ci) && shOf(w.dong, w.no, w.ci)) { quiet++; return false; } return true; }).forEach(w => probs.push({ kind: 0, room: wRoom(w), ci: w.ci, last4: w.k4, wNo: wShow(w), lNo: "",
      lines: [{ f: "", s: "OPS 손님 목록에 없음", w: "WINGS 있음" }], fix: w.bad ? "윙스 객실 배정 · 예약표 확인" : "예약표에 있으면 그 칸 메모에 이름 · 예약번호 적기(없으면 예약표에 적기)", id: ["w", w.dong, w.no, w.ci, w.k4].join("|"), wi: w.i, li: -1, roomId: "" }));
    // 예약표엔 있는데 WINGS에 없음 — WINGS 파일 입실일 범위 안 · 예약표에서 사라짐 · 노쇼가 아닌 줄만
    const ws = W.map(w => w.ci).sort(), lo = ws[0], hi = ws[ws.length - 1];
    //   달을 걸친 예약의 뒤쪽 칸이 목록에 따로 있는 줄은, 앞 칸과 짝 맞은 윙스 예약이 그 기간을 덮으면 같은 예약(2026-12-25)
    const tail = l => { const x = inSh(l.ci) ? shOf(l.dong, l.no, l.ci) : null; return !!(x && x.head && W.some(w => !w.bad && !wGone(w.st) && w.no === l.no && (!l.dong || w.dong === l.dong) && w.ci === x.head && w.co >= l.co)); };
    if (lo) L.filter(l => !usedL.has(l.i) && !lGone(l.st) && l.ci >= lo && l.ci <= hi && !tail(l)).forEach(l => probs.push({ kind: 0, room: roomTxt(l.dong, l.no), ci: l.ci, last4: l.k4, wNo: "", lNo: lNo(l),
      lines: [{ f: "", s: "예약표 있음", w: "WINGS 없음" }], fix: "확인 필요(WINGS 반영 · 취소 여부)", id: ["l", l.dong, l.no, l.ci, l.k4].join("|"), wi: -1, li: l.i, roomId: l.g.room }));

    // 같은 방 겹침(#10): 목록의 긴 연박 줄 안에 번호가 다른 윙스 예약 — 같은 방에 두 예약이 겹침 또는 예약표 배정 · 번호 잘못
    overlap.filter(([w]) => !wGone(w.st)).forEach(([w, l]) => probs.push({ kind: 5, room: roomTxt(w.dong, w.no), ci: w.ci, last4: w.k4, wNo: wShow(w), lNo: lNo(l), numSame: false,
      lines: [{ f: "같은 방 겹침", s: md(l.ci) + "~" + md(l.co) + " " + lNo(l), w: md(w.ci) + "~" + md(w.co) + " " + wShow(w), kind: 5 }],
      fix: fixOf(l) + " — 이 방 이 기간 배정 확인(연장 손님이면 그 칸 메모에 윙스 번호 적기)", id: ["o", w.dong, w.no, w.ci, w.k4].join("|"), wi: w.i, li: l.i, roomId: l.g.room }));
    probs.sort((a, b) => a.kind - b.kind || (a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0) || (a.room < b.room ? -1 : 1));
    const counts = KIND.map((name, k) => ({ name, n: probs.filter(p => p.kind === k).length })).filter(x => x.n);
    const wLive = W.filter(w => !wGone(w.st)).length;
    return { probs, unk, counts, nW: W.length, nWLive: wLive, nCovered: covered.length, nQuiet: quiet, sheetUsed: shOn, nL: L.filter(l => !lGone(l.st) && lo && l.ci >= lo && l.ci <= hi).length, nPairs: pairs.length, stat, nOtaRows: W.filter(w => w.byOta).length, from: lo || "", to: hi || "" };
  }

  // 서버 guest_recon은 한 번에 입실일 62일까지 → 나눠 부른다. 앞뒤 7일은 ② 맞추기(날짜 바뀜)용
  function chunks(from, to, max) {
    max = max || 62;
    if (!from || !to) return [];
    const out = []; let a = addDays(from, -7); const z = addDays(to, 7);
    while (a <= z) { const b = addDays(a, max) < z ? addDays(a, max) : z; out.push([a, b]); a = addDays(b, 1); }
    return out;
  }
  // 2026-12-21(대표 "내가 몰땐 오류가 그 이상으로 잡힌거 같아서", Ops 11기 전달): OPS 손님 목록은 예약표를 그대로 옮긴 것이 아니다
  //   (오늘 + 7일까지만 · 메모에 손님 정보가 있는 칸만 · 같은 손님 연박은 한 줄). 그래서 예약표 칸을 하나씩 옮긴 정산 연동 자료(settle_sheet_month nights, 0072)로
  //   "예약표에 정말 있나 · 날짜가 정말 다른가"를 한 번 더 본다. 손님 값은 없다(방 · 입실일 · 박수만).
  //   2026-12-25 달을 걸친 예약(Ops 11기 전달 대표 지적): 예약표는 달이 바뀌면 한 예약을 두 칸(두 달 탭)으로 나눠 적는다 → 말일에 끝난 칸과 다음 달 1일에 시작하는 같은 방 칸이
  //   **같은 예약번호(뒤섞은 값)**면 한 예약으로 잇는다(end = 이은 퇴실, 뒤쪽 칸 head = 맨 앞 칸 입실). 번호가 없거나 다르면 잇지 않는다. 같은 달 안에서 나눠 적은 칸도 같은 번호면 같은 규칙.
  //   open = 이어지는지 알 수 없음: "unread"(다음 달 자료 없음) · "nono"(바로 이어지는 칸이 있는데 어느 한쪽 번호가 없음)
  //   parts = [{ym, bld, payload}] → [{ room:"main-807", ci, co, tok, end, open?, head?, alt? }] · alt = 1일에 이어지지만 번호가 다른 칸(잇지 않음)
  function sheetBookings(parts) {
    const by = new Map(), read = new Set();
    (parts || []).forEach(p => (p.payload && p.payload.nights || []).forEach(n => {
      if (n[2] !== "sold" && n[2] !== "comp") return;   // 2026-12-22 이중점검 #11: 유상 · 무상 칸만 예약 — 하드블럭(hb) · 고장(ooo, 객실보수) 칸은 예약으로 세지 않음
      const raw = String(n[1] || ""), annex = p.bld === "annex", no = annex ? String(+raw.slice(1)) : String(+raw);
      const ci = String(n[6] || n[0]).slice(0, 10), nn = Math.max(1, +n[7] || 1), k = (annex ? "annex-" : "main-") + no + "|" + ci;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ci) || !/^\d{3,4}$/.test(no)) return;
      read.add((annex ? "annex" : "main") + "|" + String(n[0]).slice(0, 7));   // 예약 칸이 하나라도 있는 달만 읽은 것으로 봄(빈 묶음 = 못 읽음)
      if (!by.has(k)) by.set(k, { room: (annex ? "annex-" : "main-") + no, ci, co: addDays(ci, nn), tok: String(n[8] || ""), amt: +n[3] || 0 });
    }));
    const all = [...by.values()].sort((a, b) => (a.ci < b.ci ? 1 : a.ci > b.ci ? -1 : 0));   // 늦은 칸부터 — 앞 칸이 뒤에서 이미 이은 끝을 물려받음
    all.forEach(s => {
      s.end = s.co; const mon = s.co.slice(8) === "01", n = by.get(s.room + "|" + s.co);   // mon = 달 끝에서 나뉨
      if (!n) { if (mon && !read.has(s.room.split("-")[0] + "|" + s.co.slice(0, 7))) s.open = "unread"; return; }
      if (!s.tok || !n.tok) { if (mon || (!s.amt && !n.amt)) s.open = "nono"; return; }   // 달 안에서는 금액 없이 글자로 하루씩 적은 칸만(금액 있는 칸은 칸 하나 = 예약 하나)
      if (s.tok === n.tok) { s.end = n.end; if (n.open) s.open = n.open; if (n.alt) s.alt = n.alt; n.prev = s; }
      else if (mon) s.alt = { ci: n.ci, co: n.end };
    });
    all.forEach(s => { let h = s; while (h.prev) h = h.prev; if (h !== s) s.head = h.ci; });
    all.forEach(s => { delete s.prev; });
    return all.reverse();
  }
  // 예약표 칸을 읽을 달: base = 윙스 입실 달 전부, more = 달을 걸친 예약을 이으려고 더 읽을 달(가장 늦은 퇴실 달까지). 합쳐 max달까지
  function monthsFor(wings, max) {
    max = max || 14;
    const ci = (wings || []).map(w => w.ci).sort(), last = (wings || []).filter(w => !wGone(wState(w.status))).map(w => w.co).sort().pop() || "";
    const next = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 7), base = [], more = [];
    if (!ci.length) return { base, more };
    let m = ci[0].slice(0, 7); const to = ci[ci.length - 1].slice(0, 7);
    for (; m <= to && base.length < max; m = next(m)) base.push(m);
    if (m > to) for (; m <= last.slice(0, 7) && base.length + more.length < max; m = next(m)) more.push(m);
    return { base, more };
  }
  // 예약표 칸 메모 안 예약번호 찾기(정산 연동 자료 · 열쇠 salt — 원문 없이 같은 열쇠로 뒤섞은 값끼리 비교, settle/sheet-sync.js와 같은 꼴)
  //   parts = [{ym, bld, payload}], SS = SettleSync → memoHas("main-808", 칸 시작일, 끝(제외), [번호 norm…]) — 그 방 그 기간 칸의 메모 낱말 · 칸 번호 중 하나라도 같으면 true
  function memoIndex(parts, salt, SS) {
    if (!SS || !salt || !parts || !parts.length) return null;
    const mac = SS.hmacFn(salt), H = {}, h = (t, v) => { const k = t + "|" + v; return H[k] || (H[k] = SS.tk(mac, t, v)); };
    const byRoom = new Map(), rmap = {};
    parts.forEach(p => {
      const P = p.payload || {}; Object.assign(rmap, P.rmap || {});
      const memo = P.memo || {}, annex = p.bld === "annex";
      (P.cells || []).forEach(c => {
        const raw = String(c[1] || ""), no = annex ? String(+raw.slice(1)) : String(+raw), key = (annex ? "annex-" : "main-") + no, M = c[7] ? memo[c[7]] : null;
        const toks = M ? (P.tk && SS.unpack ? SS.unpack(M, P.tk) : M.t || "") : "";
        if (!byRoom.has(key)) byRoom.set(key, []);
        byRoom.get(key).push({ d: String(c[0]).slice(0, 10), toks, rt: c[4] || "" });
      });
    });
    return (room, from, to, keys) => {
      const cs = (byRoom.get(room) || []).filter(c => c.d >= from && c.d < to); if (!cs.length || !keys || !keys.length) return false;
      return keys.filter(Boolean).some(k => { const kt = h("K", k), rt = rmap[h("R", k)];
        return cs.some(c => (rt && c.rt === rt) || (() => { for (let i = 0; i + 9 <= c.toks.length; i += 9) if (c.toks.slice(i, i + 9) === kt) return true; return false; })()); });
    };
  }
  const kindName = k => KIND[k];
  G.SettleDbRecon = { compare, memoIndex, otaMap, addOta, otaKeys, resKeysOf, resShow, chunks, sheetBookings, monthsFor, kindName, wState, wKnown, multiRoom, chan, splitRoom, roomTxt, md, UNK_FIX, W_TXT, L_TXT, BN };
})(typeof window !== "undefined" ? window : globalThis);
