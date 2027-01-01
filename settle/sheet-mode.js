/* 정산 화면 ↔ 예약표 연동 자료(결정 270 · DB 규칙 0072) — 일일 · 월 정산이 같이 쓴다.
   - fetch: 정산 줄(settle_sheet_read, 달 · 동마다 1묶음)과 대조 열쇠(settle_sheet_salt)를 읽는다. 열쇠는 이 화면 메모리에만.
   - amounts: 「예약표 금액」 표 — 시트 칸 금액(밤 단위 원장 nights, 유상 'sold'만)을 플랫폼 × 날짜로 더한다. 기타 결제(misc)는 따로 한 줄.
   - 손님 이름 · 연락처 · 메모 원문은 이 자료에 없다(구글 안에서 뺌, 결정 91 · 272). 예약번호는 가짜 번호 · 뒤 4자리만.
   - 연동 자료가 없거나 읽지 못하면 ok = false → 화면은 지금처럼 예약표 파일을 함께 올리게 한다(예비). */
(function (G) {
  "use strict";
  const ymAdd = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const kstYm = ms => new Date((ms || Date.now()) + 9 * 3600e3).toISOString().slice(0, 7);

  const part = (ym, r) => ({ ym, bld: r.bld, payload: r.payload, synced: Date.parse(r.synced_at || "") || 0, fp: r.fp || "", bfp: r.base_fp || "" });
  const fpsOf = parts => parts.filter(p => p.fp).map(p => p.ym + ":" + p.bld + ":" + p.fp), noMemo = p => !("memo" in p.payload);
  // yms: 읽을 달 목록 → { ok, parts:[{ym, bld, payload}], salt, synced(가장 늦은 반영 시각 ms), fps, err }
  //   처음에는 금액 쪽만 받는다(결정 592). 플랫폼 · 윙스 파일과 맞춰 볼 때 쓰는 메모 낱말 묶음은 memo()가 그때 받는다
  async function fetch(S, yms, want) {
    const out = { ok: false, parts: [], salt: "", synced: 0, fps: [], err: "" };
    if (!S || !S.api || !S.api.sheetRead) { out.err = "연동 자료를 읽을 수 없는 판입니다"; return out; }
    try {
      for (const ym of yms) {
        const rows = await S.api.sheetRead(ym, want || ["base"]);
        (rows || []).forEach(r => {
          if (!r || !r.payload || !Array.isArray(r.payload.cells)) return;
          const t = Date.parse(r.synced_at || "") || 0; out.parts.push(part(ym, r));
          if (t > out.synced) out.synced = t;
        });
      }
      out.fps = fpsOf(out.parts);
      if (!out.parts.length) { out.err = "예약표 연동 자료가 아직 없습니다"; return out; }
      out.salt = await S.api.sheetSalt();
      if (!out.salt) { out.err = "대조 열쇠를 읽지 못했습니다"; out.parts = []; return out; }
      out.ok = true;
      try { out.state = S.api.sheetState ? await S.api.sheetState() : null; } catch (e) { out.state = null; }
    } catch (e) { out.err = (e && e.message) || "연동 자료를 읽지 못했습니다"; out.parts = []; }
    return out;
  }

  // 메모 낱말 묶음을 아직 안 받은 달을 채운다(파일을 대조하기 바로 전). → 그 사이 금액 쪽이 새로 바뀌어 다시 받았으면 true(화면의 금액도 다시 그려야 함).
  //   금액과 메모는 같은 때의 것끼리만 섞는다: 메모와 함께 온 금액 지문(base_fp)이 이 화면 것과 다르면 그 달을 둘 다 다시 받는다. 받지 못하면 던진다(메모 없이 대조하면 거짓 불일치가 나온다)
  async function memo(S, sync) {
    if (!sync || !sync.ok) return false; let changed = false;
    for (const ym of [...new Set(sync.parts.filter(noMemo).map(p => p.ym))]) {
      const rows = await S.api.sheetRead(ym, ["memo"]) || [], mine = sync.parts.filter(p => p.ym === ym), of = p => rows.find(r => r && r.bld === p.bld && r.payload && r.payload.memo && r.base_fp && r.base_fp === p.bfp);
      if (rows.length === mine.length && mine.every(of)) { mine.forEach(p => { const r = of(p); p.payload = Object.assign({}, p.payload, r.payload); p.fp = r.fp || p.fp; }); continue; }
      const all = (await S.api.sheetRead(ym, ["base", "memo"]) || []).filter(r => r && r.payload && Array.isArray(r.payload.cells)).map(r => part(ym, r));
      if (!all.length || all.some(noMemo)) throw new Error("예약표 메모 자료가 비어 있음");
      sync.parts = sync.parts.filter(p => p.ym !== ym).concat(all).sort((a, b) => (a.ym < b.ym ? -1 : a.ym > b.ym ? 1 : 0)); changed = true;
    }
    sync.synced = Math.max(sync.synced || 0, ...sync.parts.map(p => p.synced || 0)); sync.fps = fpsOf(sync.parts); return changed;
  }

  // 올린 플랫폼 파일의 달에 맞춰 예약표 자료를 더 받는다(2026-12-24): 11월 파일을 12월 말에 올리면 처음 받은 달(지난달 ~ 다음 달)에 10월이 없어
  //   1일에 이어 묵은 예약이 거짓 불일치로 나왔다. 받을 달 = 파일의 주된 달(가장 많은 달의 20% 이상) 첫 달의 앞 달 ~ 마지막 달의 다음 달. 앞 달도 함께 대조한다
  //   (달을 넘긴 예약은 파일에 총액 한 줄, 예약표에는 두 달 칸으로 나뉘어 있어 앞 달 칸이 있어야 합이 맞음)
  const mainMonths = counts => { const mx = Math.max(0, ...Object.values(counts || {})); return Object.keys(counts || {}).sort().filter(k => counts[k] >= mx * 0.2); };
  function need(counts, have) {
    const main = mainMonths(counts), all = []; if (!main.length) return all;
    for (let m = ymAdd(main[0], -1); m <= ymAdd(main[main.length - 1], 1) && all.length < 14; m = ymAdd(m, 1)) all.push(m);
    return all.filter(m => !have.includes(m));
  }
  // → 새로 받은 것이 있으면 true(다시 계산). 서버에 없는 달은 한 번만 묻는다
  async function widen(S, sync, counts) {
    if (!sync || !sync.ok || !sync.salt) return false; sync.asked = sync.asked || [];
    const ms = need(counts, sync.parts.map(p => p.ym).concat(sync.asked)); if (!ms.length) return false;
    const r = await fetch(S, ms, ["base", "memo"]); if (!r.ok && !/아직 없습니다/.test(r.err)) return false;
    sync.asked.push(...ms); if (!r.ok) return false;
    sync.parts = sync.parts.concat(r.parts).sort((a, b) => (a.ym < b.ym ? -1 : a.ym > b.ym ? 1 : 0)); sync.fps = fpsOf(sync.parts); return true;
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
  // 정한 시각(08 · 11 · 14 · 17 · 20 · 23시)이 지났는데 자료가 안 들어왔으면 까닭 한 줄(2026-12-24 — 23시 연동이 구글 실행 한도에 걸려 빠졌는데 화면은 조용히 옛 숫자를 보였음).
  //   state = sync_state 'settle' 줄. 1시간 트리거는 몇 분에 올지 정해져 있지 않아 65분은 기다린다
  function missed(ms, state, now) {
    const t = now || Date.now(), k = new Date(t + 9 * 3600e3), day0 = Date.parse(k.toISOString().slice(0, 10) + "T00:00:00+09:00"); if (!ms) return "";
    const slots = HOURS.map(h => day0 - 864e5 + h * 3600e3).concat(HOURS.map(h => day0 + h * 3600e3)), at = x => Date.parse((state && state[x]) || "") || 0;
    const tried = slots.filter(x => x <= t).pop(), due = slots.filter(x => x + 65 * 6e4 <= t).pop(), name = x => `${x < day0 ? "어제" : "오늘"} ${String(new Date(x + 9 * 3600e3).getUTCHours()).padStart(2, "0")}시`;
    const ok = Math.max(ms, at("last_ok_at"));
    if (state && state.last_code && at("last_try_at") >= tried && ok < tried) return state.last_code === "budget" ? `${name(tried)} 연동을 건너뜀(구글 실행 한도)` : `${name(tried)} 연동 실패${state.last_msg ? `(${String(state.last_msg).replace(/[<>&"]/g, "").slice(0, 60)})` : ""}`;
    if (!due || ok >= due) return "";
    if (state && state.last_code === "budget" && at("last_try_at") >= due) return `${name(due)} 연동을 건너뜀(구글 실행 한도)`;
    return `${name(due)}에 새 자료가 안 들어옴(예약표가 안 바뀌었거나 연동이 멈춤)`;
  }
  const stampHtml = (ms, today, now, state, F) => { const s = stamp(ms, now); const why = s ? (F && failTxt(F.fail)) || missed(ms, state, now) : ""; return s ? `<b>예약표 ${s.at} 기준</b>${why ? ` · <b class="miss">${why}</b>` : ""} · 그 뒤 시트에서 고친 것은 아직 안 들어옴 · 다음 받기 ${s.next}${today && s.old ? " · <b>오늘이 든 달이라 지금 시트와 금액이 다를 수 있습니다</b>" : ""}` : ""; };

  // 묶음 상태(재검수 ③ C16, Ops 11기): 달 × 동마다 자료가 있는지 · 얼마나 됐는지. 예전에는 가장 늦은 시각 하나만 보여 신관이 없거나 멈춰도 초록이었다.
  //   오래됨 = 26시간 넘음 — 연동은 하루 첫 실행(08:00)에 두 동을 모두 다시 보내므로(tools/gsheet-push/Code.gs) 정상이면 하루를 넘지 않는다
  //   저장 실패(2027-01-01, DB 규칙 0121): 묶음 하나(신관 12월)만 실패해도 다음 묶음이 성공하면 연동 상태가 정상으로 덮여 화면이 조용했다 → 묶음마다 남긴 실패(sync.state.fails)를 본다.
  //   실패가 그 묶음의 마지막 저장보다 나중일 때만(다시 성공하면 저절로 사라짐)
  //   → { cls: "" | "w", at: 보고 있는 묶음 중 가장 이른 시각, miss:["신관 12월"…], old:[…], fail:[{n:"신관 12월", at, was}], text: 안내(문제 있을 때만) }
  const STALE = 26 * 3600e3, BN = { main: "본관", annex: "신관" };
  const mdhm = ms => { const k = new Date(ms + 9 * 3600e3).toISOString(); return `${+k.slice(5, 7)}/${+k.slice(8, 10)} ${k.slice(11, 16)}`; };
  const failTxt = L => (L && L.length ? L.map(f => `${f.n}은 ${mdhm(f.at)} 저장 실패`).join(" · ") : "");
  function fresh(sync, yms, bld, now) {
    const o = { cls: "", at: 0, miss: [], old: [], fail: [], text: "" }, FL = (sync && sync.state && sync.state.fails) || [], P = (sync && sync.parts) || [], t = now || Date.now();
    [...new Set(yms)].sort().forEach(ym => (bld === "main" || bld === "annex" ? [bld] : ["main", "annex"]).forEach(b => {
      const p = P.find(x => x.ym === ym && x.bld === b), n = `${BN[b]} ${+ym.slice(5, 7)}월`;
      if (!p || !(p.payload.cells || []).length && !(p.payload.nights || []).length) { o.miss.push(n); return; }
      const f = FL.find(x => x.ym === ym && x.bld === b), fa = f ? Date.parse(f.at || "") || 0 : 0, bad = fa > (p.synced || 0); if (bad) o.fail.push({ n, at: fa, was: p.synced || 0 });
      if (p.synced) { if (!o.at || p.synced < o.at) o.at = p.synced; if (!bad && t - p.synced > STALE) o.old.push(`${n}(${ago(p.synced, t).replace(/^예약표 반영 [\d:]+ \(|\)$/g, "")})`); }
    }));
    o.text = [o.miss.length ? `${o.miss.join(" · ")} 예약표 자료가 없습니다 — 아래 금액에서 빠져 있습니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다` : "", o.fail.length ? `${o.fail.map(f => `${f.n}은 ${mdhm(f.at)}에 저장하지 못해 ${f.was ? mdhm(f.was) + " 자료" : "옛 자료"}입니다`).join(" · ")} — 그 뒤 고친 예약은 아직 안 들어왔습니다. 급하면 그 달 예약표 파일을 함께 올려 대조하세요` : "", o.old.length ? `${o.old.join(" · ")} 뒤로 새 반영이 없습니다 — 그 뒤 고친 예약은 아직 안 들어왔을 수 있습니다` : ""].filter(Boolean).join(" · ");
    if (o.text) o.cls = "w";
    return o;
  }

  // 원 단위 반올림은 화면에 보일 때 한 번만(시트 합계와 같은 방식, 2026-12-24). 연박 금액을 밤으로 나누면 소수 끝자리(1e-9)가 어긋나
  //   ".5원" 경계에서 1원이 달라질 수 있어, 더한 값의 끝자리만 다듬는다(원 단위로 자르지 않음)
  const trim = n => Math.round(n * 1e6) / 1e6;
  // 숨긴 객실 줄(2026-12-24 대표 결정 497 = 나: "메인 화면에 노출 안되어있는건 금액이 매출로 안잡히니까 그건 뺴줘야함") — 예약표에서 숨긴 줄의 금액은 매출 합계에서 뺀다.
  //   묶음 칸 hid = { rooms:["1018"…], n, skip:"" | "filter" | "unread" | "many" }. 칸이 없으면(옛 스크립트) 빼지 않고 「확인 전」. skip = 믿을 수 없는 숨김이라 빼지 않음(js/sales.js와 같은 규칙)
  //   밤 줄(nights)은 그대로라 플랫폼 대조 · 일일 정산은 바뀌지 않는다. 기타 결제 줄은 객실 줄이 아니라 빼지 않는다
  function hidOf(p) {
    const h = p && p.payload && p.payload.hid;
    if (!h || !Array.isArray(h.rooms)) return { state: "wait", rooms: new Set(), n: 0 };
    if (h.skip) return { state: "skip", why: String(h.skip), rooms: new Set(), n: Number(h.n) || 0 };
    return { state: "ok", rooms: new Set(h.rooms.map(r => String(+r || r))), n: Number(h.n) || h.rooms.length };
  }
  // 숨긴 줄(hidOf)의 밤을 뺀 묶음 — 일자별 금액(날짜 열 합계)도 amounts와 같은 규칙으로
  const visible = parts => (parts || []).map(p => { const H = hidOf(p).rooms; return H.size ? Object.assign({}, p, { payload: Object.assign({}, p.payload, { nights: (p.payload.nights || []).filter(n => !H.has(String(+n[1] || n[1]))) }) }) : p; });
  // 「예약표 금액」 — ym 달, bld = "main" | "annex" | "all"
  //   → { days:["YYYY-MM-DD"…], rows:[{ch, by:{날짜: 원}, total, nights}], misc:{by, total}, dayTotal:{날짜: 원}, total, nights,
  //      hid:{ amt 뺀 금액(그 달 밤, 플랫폼을 모르는 칸 포함), sold 그중 합계에 있던 것, nights, rooms, wait:[동], skip:[{b,why,n}] } }
  function amounts(parts, ym, bld) {
    const end = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
    const days = []; for (let i = 1; i <= end; i++) days.push(ym + "-" + String(i).padStart(2, "0"));
    const rows = {}, dayTotal = {}, misc = { by: {}, total: 0 }, hid = { amt: 0, sold: 0, nights: 0, rooms: [], wait: [], skip: [] };
    let total = 0, nights = 0;
    parts.forEach(p => {
      if (p.ym !== ym || (bld !== "all" && p.bld !== bld)) return;
      const H = hidOf(p); if (H.state === "wait") hid.wait.push(p.bld); if (H.state === "skip") hid.skip.push({ b: p.bld, why: H.why, n: H.n });
      (p.payload.nights || []).forEach(n => {
        const d = String(n[0]); if (d.slice(0, 7) !== ym) return;
        if (H.rooms.size && H.rooms.has(String(+n[1] || n[1]))) { const v = Number(n[3]) || 0; hid.amt += v; if (n[2] === "sold") { hid.sold += v; hid.nights++; } if (v && !hid.rooms.includes(String(n[1]))) hid.rooms.push(String(n[1])); return; }
        if (n[2] !== "sold") return;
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
    total = trim(total); misc.total = trim(misc.total); hid.amt = trim(hid.amt); hid.sold = trim(hid.sold); hid.rooms.sort((a, b) => +a - +b);
    [dayTotal, misc.by].concat(Object.values(rows).map(r => r.by)).forEach(o => Object.keys(o).forEach(d => { o[d] = trim(o[d]); }));
    Object.values(rows).forEach(r => { r.total = trim(r.total); });
    const list = Object.values(rows).sort((a, b) => b.total - a.total || (a.ch < b.ch ? -1 : 1));
    return { ym, bld, days, rows: list, misc, dayTotal, total, nights, hid };
  }

  // 메모를 받지 못하면 대조하지 않는다 — 「맞음」도 「틀림」도 아닌 확인 못 함
  const NOMEMO = "확인 못 함 — 예약표 메모 자료를 받지 못해 대조하지 않았습니다(맞음 · 틀림 아님). 잠시 뒤 파일을 다시 올려 주세요.";
  G.SettleSheet = { fetch, memo, NOMEMO, mainMonths, need, widen, ago, stamp, missed, stampHtml, HOURS, visible, fresh, amounts, hidOf, ymAdd, kstYm, trim };
})(typeof window !== "undefined" ? window : globalThis);
