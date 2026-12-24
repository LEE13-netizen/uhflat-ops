/* 정산 화면 ↔ 예약표 연동 자료(결정 270 · DB 규칙 0072) — 일일 · 월 정산이 같이 쓴다.
   - fetch: 정산 줄(settle_sheet_read, 달 · 동마다 1묶음)과 대조 열쇠(settle_sheet_salt)를 읽는다. 열쇠는 이 화면 메모리에만.
   - amounts: 「예약표 금액」 표 — 시트 칸 금액(밤 단위 원장 nights, 유상 'sold'만)을 플랫폼 × 날짜로 더한다. 기타 결제(misc)는 따로 한 줄.
   - 손님 이름 · 연락처 · 메모 원문은 이 자료에 없다(구글 안에서 뺌, 결정 91 · 272). 예약번호는 가짜 번호 · 뒤 4자리만.
   - 연동 자료가 없거나 읽지 못하면 ok = false → 화면은 지금처럼 예약표 파일을 함께 올리게 한다(예비). */
(function (G) {
  "use strict";
  const ymAdd = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const kstYm = ms => new Date((ms || Date.now()) + 9 * 3600e3).toISOString().slice(0, 7);

  // yms: 읽을 달 목록 → { ok, parts:[{ym, bld, payload}], salt, synced(가장 늦은 반영 시각 ms), fps, err }
  async function fetch(S, yms) {
    const out = { ok: false, parts: [], salt: "", synced: 0, fps: [], err: "" };
    if (!S || !S.api || !S.api.sheetRead) { out.err = "연동 자료를 읽을 수 없는 판입니다"; return out; }
    try {
      for (const ym of yms) {
        const rows = await S.api.sheetRead(ym);
        (rows || []).forEach(r => {
          if (!r || !r.payload || !Array.isArray(r.payload.cells)) return;
          const t = Date.parse(r.synced_at || "") || 0; out.parts.push({ ym, bld: r.bld, payload: r.payload, synced: t });
          if (t > out.synced) out.synced = t;
          if (r.fp) out.fps.push(ym + ":" + r.bld + ":" + r.fp);
        });
      }
      if (!out.parts.length) { out.err = "예약표 연동 자료가 아직 없습니다"; return out; }
      out.salt = await S.api.sheetSalt();
      if (!out.salt) { out.err = "대조 열쇠를 읽지 못했습니다"; out.parts = []; return out; }
      out.ok = true;
    } catch (e) { out.err = (e && e.message) || "연동 자료를 읽지 못했습니다"; out.parts = []; }
    return out;
  }

  // 올린 플랫폼 파일의 달에 맞춰 예약표 자료를 더 받는다(2026-12-24): 11월 파일을 12월 말에 올리면 처음 받은 달(지난달 ~ 다음 달)에 10월이 없어
  //   1일에 이어 묵은 예약이 거짓 불일치로 나왔다. 견줄 달 = 파일의 주된 달(가장 많은 달의 20% 이상) 첫 달 ~ 마지막 달 + 1, 그 앞 달은 확인용(prev — 대조에는 넣지 않음)
  function need(counts, have) {
    const ks = Object.keys(counts || {}).sort(), mx = Math.max(0, ...Object.values(counts || {})), main = ks.filter(k => counts[k] >= mx * 0.2); if (!main.length) return { add: [], prev: "" };
    const all = []; for (let m = main[0]; m <= ymAdd(main[main.length - 1], 1) && all.length < 13; m = ymAdd(m, 1)) all.push(m);
    const p = ymAdd(main[0], -1); return { add: all.filter(m => !have.includes(m)), prev: have.includes(p) ? "" : p };
  }
  // → 새로 받은 것이 있으면 true(다시 계산). 서버에 없는 달은 한 번만 묻는다
  async function widen(S, sync, counts) {
    if (!sync || !sync.ok || !sync.salt) return false; sync.asked = sync.asked || [];
    const n = need(counts, sync.parts.map(p => p.ym)), P0 = (sync.prev || []).map(p => p.ym), add = n.add.filter(m => !sync.asked.includes(m)), pv = n.prev && !P0.includes(n.prev) && !sync.asked.includes(n.prev) ? n.prev : ""; let got = false;
    const move = (sync.prev || []).filter(p => n.add.includes(p.ym)); if (move.length) { sync.parts.push(...move); sync.prev = sync.prev.filter(p => !move.includes(p)); got = true; }
    for (const [ms, k] of [[add.filter(m => !move.some(p => p.ym === m)), "parts"], [pv ? [pv] : [], "prev"]]) { if (!ms.length) continue; const r = await fetch(S, ms); if (!r.ok && !/아직 없습니다/.test(r.err)) continue; sync.asked.push(...ms); if (r.ok) { sync[k] = (sync[k] || []).concat(r.parts); sync.fps = sync.fps.concat(r.fps); got = true; } }
    if (got) sync.parts.sort((a, b) => (a.ym < b.ym ? -1 : a.ym > b.ym ? 1 : 0)); return got;
  }

  // 반영 시각 글: "예약표 반영 14:02 (12분 전)"
  function ago(ms, now) {
    if (!ms) return "";
    const t = new Date(ms + 9 * 3600e3).toISOString().slice(11, 16), m = Math.max(0, Math.round(((now || Date.now()) - ms) / 60000));
    return "예약표 반영 " + t + " (" + (m < 1 ? "방금" : m < 60 ? m + "분 전" : m < 1440 ? Math.floor(m / 60) + "시간 전" : Math.floor(m / 1440) + "일 전") + ")";
  }

  // 기준 시각(2026-12-24 대표 지적 "시트랑 너무 달라" — 받은 뒤 시트에서 고친 만큼 다르다): 맨 위 크게 · 합계 옆. 3시간 넘으면 주황
  const HOURS = [8, 11, 14, 17, 20, 23];   // 받는 시각(한국) — tools/gsheet-push/Code.gs SETTLE_HOURS와 같게
  function stamp(ms, now) {
    if (!ms) return null; const t = now || Date.now(), k = new Date(ms + 9 * 3600e3).toISOString(), h = new Date(t + 9 * 3600e3).getUTCHours(), nx = HOURS.find(x => x > h);
    return { at: `${+k.slice(5, 7)}/${+k.slice(8, 10)} ${k.slice(11, 16)}`, next: `${nx ? "" : "내일 "}${String(nx || HOURS[0]).padStart(2, "0")}:00쯤`, old: t - ms > 3 * 3600e3 };
  }
  const stampHtml = (ms, today, now) => { const s = stamp(ms, now); return s ? `<b>예약표 ${s.at} 기준</b> · 그 뒤 시트에서 고친 것은 아직 안 들어옴 · 다음 받기 ${s.next}${today && s.old ? " · <b>오늘이 든 달이라 지금 시트와 금액이 다를 수 있습니다</b>" : ""}` : ""; };

  // 묶음 상태(재검수 ③ C16, Ops 11기): 달 × 동마다 자료가 있는지 · 얼마나 됐는지. 예전에는 가장 늦은 시각 하나만 보여 신관이 없거나 멈춰도 초록이었다.
  //   오래됨 = 26시간 넘음 — 연동은 하루 첫 실행(08:00)에 두 동을 모두 다시 보내므로(tools/gsheet-push/Code.gs) 정상이면 하루를 넘지 않는다
  //   → { cls: "" | "w", at: 보고 있는 묶음 중 가장 이른 시각, miss:["신관 12월"…], old:[…], text: 안내(문제 있을 때만) }
  const STALE = 26 * 3600e3, BN = { main: "본관", annex: "신관" };
  function fresh(sync, yms, bld, now) {
    const o = { cls: "", at: 0, miss: [], old: [], text: "" }, P = (sync && sync.parts) || [], t = now || Date.now();
    [...new Set(yms)].sort().forEach(ym => (bld === "main" || bld === "annex" ? [bld] : ["main", "annex"]).forEach(b => {
      const p = P.find(x => x.ym === ym && x.bld === b), n = `${BN[b]} ${+ym.slice(5, 7)}월`;
      if (!p || !(p.payload.cells || []).length && !(p.payload.nights || []).length) { o.miss.push(n); return; }
      if (p.synced) { if (!o.at || p.synced < o.at) o.at = p.synced; if (t - p.synced > STALE) o.old.push(`${n}(${ago(p.synced, t).replace(/^예약표 반영 [\d:]+ \(|\)$/g, "")})`); }
    }));
    o.text = [o.miss.length ? `${o.miss.join(" · ")} 예약표 자료가 없습니다 — 아래 금액에서 빠져 있습니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다` : "", o.old.length ? `${o.old.join(" · ")} 뒤로 새 반영이 없습니다 — 그 뒤 고친 예약은 아직 안 들어왔을 수 있습니다` : ""].filter(Boolean).join(" · ");
    if (o.text) o.cls = "w";
    return o;
  }

  // 결정 497 = 나: 예약표에서 숨긴 객실 줄은 매출에서 뺀다 — 묶음의 hid.rooms(방 번호)를 칸 · 밤 · 합친 칸에서 뺀 사본(hidW = 뺀 금액, hidN = 뺀 방 수). 두 번 불러도 같음. hid 칸이 없거나(옛 묶음) skip이면 그대로
  const visible = parts => (parts || []).map(p => { const P = p.payload, h = P && P.hid, nn = x => String(Number(x) || x), R = h && !h.skip && h.rooms && h.rooms.length ? new Set(h.rooms.map(nn)) : null;
    if (!R || p.hidN !== undefined) return p; const on = x => !R.has(nn(x)), rows = P.nights || [];
    return Object.assign({}, p, { hidN: R.size, hidW: rows.reduce((a, n) => a + (n[2] === "sold" && !on(n[1]) ? Number(n[3]) || 0 : 0), 0),
      payload: Object.assign({}, P, { nights: rows.filter(n => on(n[1])), cells: (P.cells || []).filter(c => on(c[1])), spans: (P.spans || []).filter(x => (x[4] || [x[0]]).some(on)) }) }); });

  // 「예약표 금액」 — ym 달, bld = "main" | "annex" | "all"
  //   → { days:["YYYY-MM-DD"…], rows:[{ch, by:{날짜: 원}, total, nights}], misc:{by, total}, dayTotal:{날짜: 원}, total, nights }
  function amounts(parts, ym, bld) {
    const end = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
    const days = []; for (let i = 1; i <= end; i++) days.push(ym + "-" + String(i).padStart(2, "0"));
    const rows = {}, dayTotal = {}, misc = { by: {}, total: 0 };
    let total = 0, nights = 0;
    parts.forEach(p => {
      if (p.ym !== ym || (bld !== "all" && p.bld !== bld)) return;
      (p.payload.nights || []).forEach(n => {
        const d = String(n[0]); if (d.slice(0, 7) !== ym || n[2] !== "sold") return;
        const a = Number(n[3]) || 0, ch = n[4] || "(채널 없음)", r = rows[ch] || (rows[ch] = { ch, by: {}, total: 0, nights: 0 });
        r.by[d] = (r.by[d] || 0) + a; r.total += a; r.nights++; dayTotal[d] = (dayTotal[d] || 0) + a; total += a; nights++;
      });
      if (!G.SettleBld && p.bld === "main" && (bld === "all" || bld === "main")) (p.payload.misc || []).forEach(m => {
        const d = String(m[0]), a = Number(m[1]) || 0; if (d.slice(0, 7) !== ym || !a) return;
        misc.by[d] = (misc.by[d] || 0) + a; misc.total += a; dayTotal[d] = (dayTotal[d] || 0) + a; total += a;
      });
    });
    // 기타 결제(결정 443): 전체 = 지금 값(본관 묶음 misc) 그대로, 본관 · 신관 = 동별 장부 칸(settle/bld.js — 화면에 있을 때)
    if (G.SettleBld) { const M = G.SettleBld.misc(parts.filter(p => p.ym === ym), d => d.slice(0, 7) === ym)[bld === "main" || bld === "annex" ? bld : "all"];
      Object.keys(M).forEach(d => { const a = M[d]; if (!a) return; misc.by[d] = (misc.by[d] || 0) + a; misc.total += a; dayTotal[d] = (dayTotal[d] || 0) + a; total += a; }); }
    const list = Object.values(rows).sort((a, b) => b.total - a.total || (a.ch < b.ch ? -1 : 1));
    return { ym, bld, days, rows: list, misc, dayTotal, total, nights };
  }

  G.SettleSheet = { fetch, need, widen, ago, stamp, stampHtml, HOURS, visible, fresh, amounts, ymAdd, kstYm };
})(typeof window !== "undefined" ? window : globalThis);
