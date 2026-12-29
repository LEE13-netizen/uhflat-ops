/* 일일 정산 계산 묶음 — 정산 재설계 ⑤ (docs/정산엔진-재설계.md 4-4)
   - 계산은 엔진(js/settle/recon.js, na/ "정산 대조"를 글자 그대로 옮긴 것)만 쓴다. 여기서는 엔진 결과를 "정상 완료 / 불일치 목록"으로 나누고
     채널별 합계를 na/ 화면의 "채널별 매출 집계"(buildChannelDateAgg, 취소건 제외)와 같은 방식으로 센다.
   - 기간 = 플랫폼 파일에서 자동(na/ 자동 기간과 같음), 허용차 = 서버 기준값 한 곳(settle_config.tolerance).
   - 화면 · 저장과 떨어진 계산이라 시험(tools/qa/ui-settle-daily.js)에서 na/ 원본과 숫자를 대조한다. */
(function (G) {
  "use strict";
  const ENGINE_VER = "recon-20261206+fee-20261225";        // 엔진 원본 판(na/ 2026-12-06). 엔진 기준을 바꾸면(대표 결정 2-1) 올린다
  const R = () => G.OPS.Settle.recon;
  const YEAR_SHEET = /^\d{4}(\([^)]*\))?$/;

  // 예약표인지(연도 이름 시트가 있음) — na/ handleSheetFile과 같은 단서
  function isSheet(bytes) {
    try { return G.XLSX.read(bytes, { type: "array", bookSheets: true }).SheetNames.some(n => YEAR_SHEET.test(String(n).trim())); } catch (e) { return false; }
  }
  function encrypted(bytes) { try { return !!R().isEncryptedOfficeFile(bytes); } catch (e) { return false; } }
  const fmtD = d => { if (!d) return ""; if (typeof d === "string") return d.slice(0, 10); try { return new Date(d).toISOString().slice(0, 10); } catch (e) { return ""; } };
  const num = v => (v === null || v === undefined || v === "" || isNaN(Number(v))) ? null : Number(v);
  const inRange = (k, rg) => !rg || (!!k && (!rg.from || k >= rg.from) && (!rg.to || k <= rg.to));
  // 화면 · 특이사항에 옮길 때 긴 숫자(예약번호 전체 · 전화)는 뒤 4자리만 남긴다(서버도 거절)
  // 날짜(2026-11-04)는 가리지 않는다 — 「2026-11-04 2박」이 긴 숫자로 보여 「…1042박」이 되던 것(2026-12-24)
  const maskLong = s => { const keep = []; return String(s || "").replace(/(^|[^\d-])(20\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?![\d-])/g, (m, a, d) => a + "\u0001" + String.fromCharCode(0xE000 + keep.push(d) - 1) + "\u0001")
    .replace(/\d[\d\- ]{7,}\d/g, m => { const d = m.replace(/\D/g, ""); return d.length >= 9 ? "…" + d.slice(-4) : m; }).replace(/\u0001(.)\u0001/g, (m, c) => keep[c.charCodeAt(0) - 0xE000]); };
  // 호수 표시(na/ roomDisp와 같은 규칙: 신관은 앞에 3을 붙여 구분해 둔 것을 되돌림)
  function roomText(x) { if (x === null || x === undefined || x === "") return ""; if (/[·,]/.test(String(x))) return String(x).split(/\s*[·,]\s*/).filter(Boolean).map(roomText).join(" · ");   // 여러 칸("504·505")은 칸마다(예전: 숫자만 이어 "신관 4505")
    const n = parseInt(String(x).replace(/[^0-9]/g, ""), 10); if (isNaN(n)) return String(x); return n >= 3000 ? "신관 " + (+String(n).slice(1)) : String(x); }
  // 영업일(06:00 넘어가기) — 플랫폼 파일이 없을 때만 쓴다
  function bizDate(now) {
    const t = new Date((now || Date.now()) + 9 * 3600e3 - 6 * 3600e3);
    return t.toISOString().slice(0, 10);
  }

  const ymNext = m => { const y = +m.slice(0, 4), mo = +m.slice(5, 7); return mo === 12 ? (y + 1) + "-01" : y + "-" + String(mo + 1).padStart(2, "0"); };
  // "이 파일은 9월이라 연동 자료(11~1월) 밖입니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다"(Ops 11기 문구, 원칙 6 — 다음 할 일 하나)
  function outRangeText(miss, have) {
    const yrs = new Set(miss.concat(have).map(m => m.slice(0, 4))), mt = m => (yrs.size > 1 && have.length && !have.some(h => h.slice(0, 4) === m.slice(0, 4)) ? m.slice(0, 4) + "년 " : "") + (+m.slice(5, 7)) + "월";
    const hv = have.length ? (+have[0].slice(5, 7)) + (have.length > 1 ? "~" + (+have[have.length - 1].slice(5, 7)) : "") + "월" : "없음";
    return `이 파일은 ${miss.map(mt).join(" · ")}이라 연동 자료(${hv}) 밖입니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다`;
  }
  // 2026-12-22 독립 검수 ②(Ops 11기): 엔진 2차 대조(recon.js strayPool)가 덧붙이는 「예약번호 오기입」 줄(fromSheet: false)은 이미 있는 시트 칸들의 금액을
  //   sheetAmount로 다시 들고 온다(원래 칸 줄은 엔진이 지우지 않음) → 합계에 더하면 같은 금액이 두 번. 불일치 목록 · 플랫폼 금액 · 건수에는 그대로 두고 시트 금액만 합계에서 뺀다
  //   가려내기: 같은 「예약번호 오기입」이라도 원래 칸 줄을 지우고 대신 들어오는 줄(replacedUnconfirmed — 금액을 세야 함)과 구별해야 해서, strayPool 줄만 쓰는 근거 글("은 시트에 번호가 없음 — ")로 본다(엔진은 na/ 원본 그대로라 글이 고정)
  const echoSheet = r => !!r && r.fromSheet === false && r.errKind === "예약번호 오기입" && /은 시트에 번호가 없음 — /.test(r.basis || "");
  const sheetAmt = r => (echoSheet(r) ? null : num(r.sheetAmount));

  // 한 줄을 "불일치 / 대조 안 함 / 정상"으로
  //   불일치: 값불일치 · 시트미기재 · 예약정보 오류, 그리고 엔진이 "확인 필요" 비고를 단 줄(채널 오기입 · 기간 안 플랫폼 누락 · 취소인데 매출 남음 등)
  //   대조 안 함: 플랫폼미확인인데 비고가 없는 줄(그 채널 파일이 없거나 파일 기간 밖 · 파일 뒤 예약 — 엔진 근거 글에 이유가 있음)
  // ④ · #16(2026-12-22 독립 검수, Ops 11기): 엔진이 합계를 확인해 「일치」로 바꾼 줄(근거 "… 합산 확인됨" · "월경계 분할 입력 확인됨")에 남은 분할 · 다객실 · 중복 기입 비고는
  //   옛 판정(합치기 전)의 비고라 문제로 세지 않는다(엔진 recon.js 2차 합산은 "연결객실(2R)" 비고만 지움). 다른 비고(채널 오기입 · 수수료율 범위 밖 · 취소 매출 등)는 그대로 불일치
  const SUM_OK = /합산 확인됨|월경계 분할 입력 확인됨/, STALE = /^(월경계 분할|월경계 분할 의심|같은 예약 두 방 중복 기입|같은 예약번호 중복 기입 의심|다객실 합계 불일치|플랫폼 다행 합계 불일치|시트 중복 의심)/;   // 시트 중복 의심 = recon.js dupGroups(같은 번호 · 같은 금액 · 같은 날 두 방) — 연결객실 합계가 맞았으면 옛 의심
  const liveNote = r => { const n = String(r.note || ""); if (!n || r.status !== "일치" || !SUM_OK.test(r.basis || "")) return n; return n.split(" / ").filter(x => x && !STALE.test(x)).join(" / "); };
  function kindOf(r) {
    if (liveNote(r)) return "bad";
    if (r.status === "일치" || r.status === "취소건") return "ok";
    if (r.status === "플랫폼미확인") return "skip";
    return "bad";
  }

  // 결정 601 ③(무작위 시험 4번): 여러 칸으로 적은 예약인데 번호가 틀리거나 없으면 엔진이 찾은 칸 하나의 금액만 견줘 없는 차이(또는 틀린 차이)를 말했다 → 이미 불일치인 줄의 금액 · 글만 그 예약의 칸을 모두 더해 바로잡는다(판정은 그대로)
  //   함께 볼 칸 = 같은 가짜 번호, 또는 둘 다 번호가 없는 같은 방 · 같은 플랫폼의 이어진 칸. 파일의 숙박을 날마다 같은 수로 빈틈없이 덮을 때만 더한다(짐작하지 않음)
  function joinCells(E, recon, tol, parts) {
    if (!parts || !parts.length) return; const K = c => E.findChannelDef(c) || c || "", iso = x => (/^\d{4}-\d{2}-\d{2}/.test(String(x)) ? String(x).slice(0, 10) : fmtD(x ? E.excelSerialToDate(x) : null)), add = d => new Date(Date.parse(d + "T00:00:00Z") + 864e5).toISOString().slice(0, 10), won = v => Math.round(v).toLocaleString("ko-KR");
    const F = new Map(), C = new Map(), rmOf = r => String(r.room == null ? "" : r.room).split(/\s*[·,]\s*/).filter(Boolean).map(x => E.normRoom(x));
    E.state().platformFilesData.forEach(en => { if (!en.needsPassword) (en.rows || []).forEach(x => { if (x.__dupOf || x.amount === null || x.amount === undefined || !x.checkin || !x.checkout) return; const g = { ch: K(en.channelType), a: Number(x.__netSB !== undefined && x.__netSB !== null ? x.__netSB : x.amount) || 0, ci: iso(x.checkin), co: iso(x.checkout), cx: !!x.cancelled }; [...new Set([x.resNo, x.resNoFull].filter(Boolean).map(E.normKey))].forEach(k => (F.get(k) || F.set(k, []).get(k)).push(g)); }); });
    parts.forEach(p => ((p.payload && p.payload.nights) || []).forEach(n => { if (n[2] !== "sold") return; const ad = String(n[6] || n[0]).slice(0, 10), rm = E.normRoom(n[1]), k = rm + "|" + ad, c = C.get(k) || C.set(k, { k, rm, ad, room: n[1], ch: n[4] ? K(String(n[4]).trim()) : "", tok: n[8] || "", a: 0, N: [] }).get(k); c.a += Number(n[3]) || 0; c.N.push(String(n[0]).slice(0, 10)); }));
    const all = [...C.values()], rowAt = new Map(); recon.forEach(r => { if (num(r.sheetAmount) !== null) rmOf(r).forEach(x => { const k = x + "|" + fmtD(r.date); (rowAt.get(k) || rowAt.set(k, []).get(k)).push(r); }); });
    const gone = new Set();
    recon.forEach(r => { if (gone.has(r) || !r.resNo || r.__res || r.__dates || r.status === "예약번호 고치기" || kindOf(r) !== "bad") return; const key = E.normKey(r.resNo);
      let P = F.get(key) || []; if (P.some(x => !x.cx)) P = P.filter(x => !x.cx); if (new Set(P.map(x => x.ch)).size > 1) return; const cx = P.length && P[0].cx, tot = P.reduce((t, x) => t + x.a, 0);
      if (num(r.sheetAmount) === null) { if (r.status === "시트미기재" && !cx && P.length > 1 && recon.filter(q => q.resNo && E.normKey(q.resNo) === key).length === 1) { r.platformAmount = tot; } return; }   // 같은 번호 · 같은 금액 줄이 여럿인데 한 줄로만 나온 것
      const own = [...new Set(rmOf(r).map(x => C.get(x + "|" + fmtD(r.date))))]; if (!own.length || own.some(x => !x)) return; const a0 = own[0];
      let set; if (P.length) { const ci = P.map(x => x.ci).sort()[0], co = P.map(x => x.co).sort().pop(); if (!(ci < co)) return;
        set = all.filter(c => own.includes(c) || c.ad >= ci && c.ad < co && (a0.tok ? c.tok === a0.tok || !c.tok && !cx && own.some(o => o.rm === c.rm) && (c.ch === a0.ch || c.ch === P[0].ch) : !c.tok && own.some(o => o.rm === c.rm) && (c.ch === a0.ch || c.ch === P[0].ch)));
        const cnt = {}; set.forEach(c => c.N.forEach(d => { cnt[d] = (cnt[d] || 0) + 1; })); const n0 = cnt[ci]; let d = ci; for (; d < co; d = add(d)) if (!n0 || cnt[d] !== n0) return; if (Object.keys(cnt).some(x => x < ci || x >= co)) return;
      } else { if (r.status !== "플랫폼미확인" || !a0.tok) return; set = own.slice(); let end = add(a0.N.slice().sort().pop()); for (let c; (c = all.find(x => x.ad === end && x.tok === a0.tok && !set.includes(x)));) { set.push(c); end = add(c.N.slice().sort().pop()); } }   // 파일에 없는 예약 = 같은 번호로 이어진 칸
      if (set.length < 2) return; const S = set.reduce((t, c) => t + c.a, 0), rest = [];
      for (const c of set) for (const q of rowAt.get(c.k) || []) if (q !== r && !gone.has(q)) { if (!P.length && (q.__prev || q.__nop) || q.__edge || kindOf(q) === "ok" || q.resNo && E.normKey(q.resNo) !== key && !(a0.tok && c.tok === a0.tok)) return; if (!rest.includes(q)) rest.push(q); }
      const same = P.length && !cx && Math.abs(S - tot) <= Math.max(0.5, tol || 0); if (!same && P.length && !cx && new Set(set.map(c => c.rm)).size > 1) return;   // 여러 방 = 합이 맞을 때만(같은 예약을 두 방에 적은 것 · 번호 하나로 적은 두 예약은 줄마다 따로 보여야 함)
      if (same && r.status === "값불일치") return;   // 돈이 맞는데 엔진이 값이 다르다고 한 줄은 까닭이 따로 있으므로 손대지 않음
      if (!rest.length && Math.abs(S - num(r.sheetAmount)) < 0.5 && (cx || !P.length || num(r.platformAmount) !== null && Math.abs(num(r.platformAmount) - tot) < 0.5)) return;
      const soft0 = /금액도 차이/.test(r.basis || ""); r.sheetAmount = S; if (P.length && !cx) { r.platformAmount = tot; r.diff = S - tot; } r.room = [...new Set(set.filter(c => c.ad === fmtD(r.date)).map(c => String(c.room)))].join("·"); r.__dates = [...new Set(set.map(c => c.ad))].filter(x => x !== fmtD(r.date));
      r.basis = String(r.basis || "").replace(/ \/ 금액도 차이 [^/]*?\(시트 [^)]*\)/, soft0 && !same ? ` / 금액도 차이 ${S - tot > 0 ? "+" : ""}${won(S - tot)}원(시트 ${won(S)} ↔ 플랫폼 ${won(tot)})` : "") + ` · 예약표 ${set.length}칸을 더해 견줌`;
      rest.forEach(q => gone.add(q)); });
    if (gone.size) for (let i = recon.length - 1; i >= 0; i--) if (gone.has(recon[i])) recon.splice(i, 1);
  }

  // 2026-12-24 11월 실제 자료(계산 엔진은 그대로, 줄의 판정만):
  //   ① 한 예약을 두 칸(달마다)으로 나눠 적었고 같은 번호의 취소된 옛 줄이 파일에 있으면 엔진이 칸마다 따로 맞춰 「값불일치 + 취소건」이 됐다
  //      → 그 번호의 칸 합 = 살아 있는 파일 줄 합이고 모든 칸이 그 숙박 안이면 「일치」
  //   ② 그 달 1일 칸인데 파일에 없는 것 = 지난달부터 묵은 예약 → 불일치가 아니라 대조 안 함(settle/judge.js prevFile)
  function fixCells(E, recon, tol, parts, resShown) {
    const K = c => E.findChannelDef(c) || c || "", iso = x => (/^\d{4}-\d{2}-\d{2}/.test(String(x)) ? String(x).slice(0, 10) : fmtD(x ? E.excelSerialToDate(x) : null)), live = {}, grp = {};
    E.state().platformFilesData.forEach(en => { if (en.needsPassword) return; const k = K(en.channelType); (en.rows || []).forEach(x => { if (x.cancelled || x.__dupOf || x.amount === null || x.amount === undefined) return;
      const a = Number(x.__netSB !== undefined && x.__netSB !== null ? x.__netSB : x.amount) || 0, ci = x.checkin ? iso(x.checkin) : "", co = x.checkout ? iso(x.checkout) : "";
      [...new Set([x.resNo, x.resNoFull].filter(Boolean).map(E.normKey))].forEach(n => { (live[k + "|" + n] = live[k + "|" + n] || []).push({ a, ci, co }); }); }); });
    recon.forEach(r => { if (r.fromSheet && r.resNo && num(r.sheetAmount) !== null) { const k = K(r.channel) + "|" + E.normKey(r.resNo); (grp[k] = grp[k] || []).push(r); } });
    // 묵는 중 방을 옮기고 원래 방을 다른 손님에게 판 예약(다음 방 0원 칸, 같은 번호): 다음 방 칸의 메모에 플랫폼 이름이 없거나 번호가 둘이면 엔진이 못 잇는다(11월 실제 자료) → 메모에 그 번호가 있는 이어지는 칸을 방과 상관없이 더해 파일 박수와 같으면 박수 문제가 아님
    { const span = new Map((E.state().sheetSpans || []).map(s => [E.normRoom(s.room) + "|" + String(s.ad).slice(0, 10), s.n || 1])), add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
      recon.filter(r => r.stayErr && r.resNo && r.stayErr.sci === r.stayErr.pci).forEach(r => { const e = r.stayErr, k = E.normKey(r.resNo), C = (E.state().sheetCells || []).filter(c => c.reservationNo && E.normKey(c.reservationNo) === k || k.length >= 6 && !Number(c.amount) && (String(c.rawComment || "").match(/[0-9A-Za-z][0-9A-Za-z-]{5,}/g) || []).some(x => E.normKey(x) === k)).map(c => { const d = fmtD(c.date); return { d, e: add(d, span.get(E.normRoom(c.room) + "|" + d) || 1) }; });
        let end = e.sci; for (let c; (c = C.find(x => x.d === end && x.e > x.d));) end = c.e; if (end !== add(e.sci, e.pn)) return;
        r.stayErr = null; r.note = String(r.note || "").split(" / ").filter(x => x && !/^숙박 기간 다름/.test(x)).join(" / "); }); }
    Object.keys(grp).forEach(k => { const g = grp[k], P = live[k]; if (g.length < 2 || !P || !P.length || !g.some(r => kindOf(r) === "bad") || !g.every(r => ["값불일치", "취소건", "일치"].includes(r.status))) return;
      const p = P.reduce((s, x) => s + x.a, 0), s = g.reduce((t, r) => t + num(r.sheetAmount), 0); if (!(p > 0)) return;
      if (Math.abs(s - p) > Math.max(0.5, tol)) {   // 합이 다른 예약: 엔진이 칸마다 파일 금액을 비워 두면 첫 칸에 파일 금액을 보인다(그래야 두 줄의 차이 합 = 예약의 차이)
        if (g.every(r => r.status === "값불일치" && num(r.platformAmount) === null)) { const f = g.slice().sort((x, y) => (fmtD(x.date) < fmtD(y.date) ? -1 : 1))[0]; f.platformAmount = p; f.diff = num(f.sheetAmount) - p; }
        return; }
      if (!g.every(r => { const d = fmtD(r.date); return P.some(x => x.ci && x.co && d >= x.ci && d < x.co); })) return;
      if (g.some((r, i) => g.some((q, j) => j > i && fmtD(q.date) === fmtD(r.date) && E.normRoom(q.room) === E.normRoom(r.room)))) return;
      g.sort((x, y) => (fmtD(x.date) < fmtD(y.date) ? -1 : 1)).forEach((r, i) => { r.status = "일치"; r.note = ""; r.platformAmount = i ? null : p; r.diff = i ? null : s - p; r.basis = "같은 예약을 " + g.length + "칸으로 나눠 적음 — 칸 합계가 플랫폼 총액과 맞음"; }); });
    if (G.SettleJudge && G.SettleJudge.prevFile) recon.forEach(r => { const past = r.status === "값불일치" && r.resNo && (live[K(r.channel) + "|" + E.normKey(r.resNo)] || []).some(x => x.ci && x.ci < fmtD(r.date).slice(0, 7) + "-01");   // 지난달 체크인 · 총액 한 줄인 예약(앞 달 예약표가 없으면 합을 볼 수 없음)
      if (r.status !== "플랫폼미확인" && !past && !(/수동/.test(r.status) && !num(r.platformAmount)) || !r.fromSheet || kindOf(r) !== "bad" || /채널 오기입/.test(r.note || "")) return; const d = fmtD(r.date), c = K(r.channel);
      const q = { ci: d, room: r.room, ch: c, M: d.slice(0, 7), parts, chKey: K }, m = G.SettleJudge.prevFile(q); if (m && (!past || q.nop)) { if (past) { r.platformAmount = null; r.diff = null; } r.note = ""; r.basis = q.sure ? `지난달부터 묵은 예약(${m} 체크인) — 월 정산에서 확인` : `${m} 예약표 자료 없음 — 1일 예약은 지난달부터 묵은 것인지 알 수 없어 대조 못 함`; r.__prev = !!q.sure; r.__nop = !!q.nop; r.status = "플랫폼미확인"; } });
    // 숙박이 예약표 자료 없는 달에 걸친 예약 → 「대조 못 함」(settle/judge.js edge, 월 정산과 같은 함수). 체크인이 가진 자료보다 앞인 것은 위 past가 맡는다
    if (G.SettleJudge && G.SettleJudge.edge) { const span = new Map((E.state().sheetSpans || []).map(s => [E.normRoom(s.room) + "|" + String(s.ad).slice(0, 10), s.n || 1])), J = G.SettleJudge;
      Object.keys(grp).forEach(k => { const g = grp[k], P = live[k]; if (!P || P.length !== 1 || !g.some(r => kindOf(r) === "bad") || !g.every(r => ["값불일치", "일치"].includes(r.status)) || g.some(r => liveNote(r).split(" / ").some(x => x && !/^숙박 기간 다름/.test(x)))) return;
        const bl = r => { const x = String(r.room == null ? "" : r.room).split(/\s*[·,]\s*/)[0]; return Number(x) >= 3000 ? "annex" : "main"; }, m = J.edge({ ci: P[0].ci, co: P[0].co, cells: g.map(r => ({ d: fmtD(r.date), n: span.get(E.normRoom(String(r.room).split(/\s*[·,]\s*/)[0]) + "|" + fmtD(r.date)) })), S: g.reduce((s, r) => s + num(r.sheetAmount), 0), P: P[0].a, tol, has: J.hasOf(parts, bl(g[0])) }); if (!m) return;
        g.sort((x, y) => (fmtD(x.date) < fmtD(y.date) ? -1 : 1)).forEach((r, i) => { r.status = "플랫폼미확인"; r.note = ""; r.stayErr = null; r.basis = J.edgeWhy(m); r.platformAmount = null; r.diff = null; r.__edge = { m, p: i ? 0 : P[0].a, ci: P[0].ci }; }); }); }
    // 취소하고 다시 잡은 예약: 한 칸 메모에 취소된 옛 번호가 남아 「취소」로 나온다(11월 실제 자료). 같은 방 · 다시 잡은 예약의 숙박 기간 안 칸을 모두 더해 그 예약 금액과 같으면 번호만 고칠 한 줄로
    { const L4 = x => "…" + resShown(x || "").replace(/[^A-Za-z0-9]/g, "").slice(-4), done = new Set();
      recon.filter(r => r.fromSheet && r.status === "취소건" && r.resNo && num(r.sheetAmount) > 0).forEach(r => { if (done.has(r)) return; const k = K(r.channel), d = fmtD(r.date), Q = {}; Object.keys(live).forEach(n => { if (n.indexOf(k + "|") === 0) live[n].forEach(x => { if (x.ci && x.co && d >= x.ci && d < x.co && live[n].length === 1) Q[n.slice(k.length + 1)] = x; }); });
        for (const n of Object.keys(Q)) { const x = Q[n], g = recon.filter(q => q.fromSheet && K(q.channel) === k && E.normRoom(q.room) === E.normRoom(r.room) && fmtD(q.date) >= x.ci && fmtD(q.date) < x.co && num(q.sheetAmount) !== null);
          if (n === E.normKey(r.resNo) || !g.every(q => q.status === "취소건" || E.normKey(q.resNo) === n) || Math.abs(g.reduce((s, q) => s + num(q.sheetAmount), 0) - x.a) > Math.max(0.5, tol)) continue;
          g.sort((p, q) => (fmtD(p.date) < fmtD(q.date) ? -1 : 1)); const old = g.filter(q => q.status === "취소건"), a = g[0], no = (g.find(q => E.normKey(q.resNo) === n) || {}).resNo || n, at = old.map(q => +fmtD(q.date).slice(5, 7) + "/" + +fmtD(q.date).slice(8)).join(" · ");
          a.__fix = `메모 번호 ${L4(old[0].resNo)} → ${L4(no)}(${at} 칸)`; a.__res = [...new Set(old.map(q => q.resNo))].filter(v => E.normKey(v) !== n); a.sheetAmount = x.a; a.platformAmount = x.a; a.diff = 0; a.status = "예약번호 고치기"; a.note = ""; a.basis = `돈은 맞고 예약번호만 다릅니다 — 취소하고 다시 잡은 예약입니다. ${at} 칸 메모에 취소된 번호 ${L4(old[0].resNo)}가 남아 있습니다 → 다시 잡은 예약 번호 ${L4(no)}로 고쳐 주세요`; a.resNo = no; a.__dates = g.slice(1).map(q => fmtD(q.date)); g.forEach(q => done.add(q));
          const drop = new Set(g.slice(1).concat(recon.filter(q => q.resNo && q !== a && E.normKey(q.resNo) === n && fmtD(q.date) === x.ci && num(q.platformAmount) !== null))); for (let i = recon.length - 1; i >= 0; i--) if (drop.has(recon[i])) recon.splice(i, 1); break; } }); }
    // 취소된 예약이 두 칸(달마다)으로 적혀 있으면 한 줄로(2026-12-25) — 금액은 칸 합, 근거에 칸마다 금액
    { const by = {}; recon.forEach(r => { if (r.fromSheet && r.status === "취소건" && r.resNo && num(r.sheetAmount) !== null) { const k = K(r.channel) + "|" + E.normKey(r.resNo); (by[k] = by[k] || []).push(r); } });
      Object.values(by).forEach(g => { if (g.length < 2) return; g.sort((x, y) => (fmtD(x.date) < fmtD(y.date) ? -1 : 1)); const a = g[0], rm = [...new Set(g.map(r => String(r.room)))];
        a.basis = (a.basis || "") + ` · 예약표 ${g.length}칸 합: ` + g.map(r => fmtD(r.date).slice(5).replace("-", "/") + " " + num(r.sheetAmount).toLocaleString("ko-KR") + "원").join(" + "); a.note = a.note || (g.find(r => r.note) || {}).note || "";
        a.sheetAmount = g.reduce((s, r) => s + num(r.sheetAmount), 0); a.__dates = [...new Set(g.map(r => fmtD(r.date)))].slice(1); if (rm.length > 1) a.room = rm.join(" · "); const drop = new Set(g.slice(1)); for (let i = recon.length - 1; i >= 0; i--) if (drop.has(recon[i])) recon.splice(i, 1); }); }
    // ③ 두 방 칸에 같은 번호 · 파일에는 다른 번호의 예약이 그만큼: 세 줄 대신 「예약번호 고치기」 한 줄(금액은 맞음)
    const J = G.SettleJudge, two = {}, l4 = x => resShown(x || "").replace(/[^A-Za-z0-9]/g, "").slice(-4);
    if (J && J.paired) recon.forEach(r => { if (r.fromSheet && r.resNo && r.status === "값불일치" && num(r.sheetAmount) !== null) { const k = [fmtD(r.date), K(r.channel), E.normKey(r.resNo)].join("|"); (two[k] = two[k] || []).push(r); } });
    Object.keys(two).forEach(k => { const g = two[k], [d, c, n] = k.split("|"); if (g.length < 2 || new Set(g.map(r => E.normRoom(r.room))).size !== g.length || g.some(r => /숙박 기간 다름/.test((r.note || "") + (r.basis || "")))) return;
      const px = g.map(r => num(r.platformAmount)).filter(v => v !== null), Y = recon.filter(r => r.resNo && fmtD(r.date) === d && K(r.channel) === c && E.normKey(r.resNo) !== n && num(r.platformAmount) !== null && (r.status === "시트미기재" || r.fromSheet === false && /오기입/.test(r.note || "")));
      if (px.length !== 1 || !J.paired(g.map(r => num(r.sheetAmount)), px.concat(Y.map(r => num(r.platformAmount))))) return;
      const a = g[0], rm = g.map(r => String(r.room)); a.sheetAmount = g.reduce((s, r) => s + num(r.sheetAmount), 0); a.platformAmount = px[0] + Y.reduce((s, r) => s + num(r.platformAmount), 0); a.diff = a.sheetAmount - a.platformAmount;
      a.room = rm.join(" · "); a.__res = Y.map(r => r.resNo); a.status = "예약번호 고치기"; a.note = ""; a.basis = J.numWhy(rm.map(x => roomText(x)), l4(a.resNo), Y.map(r => l4(r.resNo)));
      const drop = new Set(g.slice(1).concat(Y)); for (let i = recon.length - 1; i >= 0; i--) if (drop.has(recon[i])) recon.splice(i, 1); });
  }
  // files: [{ name, bytes(Uint8Array) }], tolerance: 원
  // sync(결정 270): { parts, salt } = 예약표 연동 자료(settle/sheet-mode.js fetch). 있으면 예약표 파일 없이 대조한다(파일을 함께 올리면 파일이 우선 — 예비)
  function core(files, tolerance, sync, picks) {
    const E = R(), out = { files: [], notices: [], errors: [] };
    const sheets = [], plats = [], wfs = [];
    files.forEach(f => {
      const info = { name: f.name, sha256: f.sha256, kind: null, rows: 0, total: null, channel: null, msg: "" };
      out.files.push(info);
      if (encrypted(f.bytes)) { info.kind = "locked"; info.msg = "비밀번호가 걸린 파일 — 「비밀번호」 칸에 넣고 [잠금 풀기]를 눌러 주세요"; return; }
      if (isSheet(f.bytes)) { info.kind = "sheet"; sheets.push([f, info]); } else if (G.SettleWings && G.SettleWings.is(f.bytes)) { info.kind = "wings"; wfs.push([f, info]); } else {
      const pr = G.SettleInfile ? G.SettleInfile.pre(f.bytes) : null; if (pr) { Object.assign(info, pr); return; }   // 재검수 ③ C19 · C23
      info.kind = "platform"; plats.push([f, info]); }
    });
    const WR = wfs.length ? G.SettleWings.read(wfs.map(x => x[0])) : null; if (G.SettleWings) G.SettleWings.use(null);
    if (WR) { wfs.forEach((x, i) => { x[1].rows = WR.info[i].rows; x[1].w = WR.info[i]; }); if (WR.errors.length) { out.errors.push(...WR.errors); return out; } }
    const useSync = !sheets.length && !!(sync && sync.parts && sync.parts.length && sync.salt);
    if (!sheets.length && !useSync) { out.errors.push("예약표 파일이 없습니다 — 예약표 연동 자료가 없어 구글 시트 예약표(연도 이름 시트가 있는 파일)를 함께 올려 주세요."); return out; }
    if (sheets.length > 1) { out.errors.push("예약표 파일이 " + sheets.length + "개입니다 — 가장 최근 예약표 1개만 올려 주세요."); return out; }
    if (!plats.length && out.files.some(f => f.kind === "bad" || f.kind === "locked")) { out.errors.push(...out.files.filter(f => f.kind === "bad" || f.kind === "locked").map(f => f.name + ": " + f.msg)); return out; }
    if (!plats.length && out.files.some(f => f.kind === "nomethod")) { out.errors.push("대조할 수 있는 플랫폼 파일이 없습니다 — 에어비앤비는 대조 방법이 없습니다. 다른 플랫폼 파일을 함께 올려 주세요."); return out; }
    if (WR && !plats.length) {   // 윙스만: 예약표와만 맞춰 본다(판정 · 저장 없음). 결과는 out.wonly
      if (!useSync) { const [sf, si] = sheets[0], ls = E.loadSheet(sf.bytes, sf.name); if (!ls.rows && !ls.cells) { si.kind = "bad"; si.msg = ls.status || "예약표를 읽지 못했습니다"; out.errors.push(si.name + ": " + si.msg); return out; } si.rows = E.state().sheetRows.length; }
      E.clearPlatforms(); out.wonly = G.SettleWings.alone(E, { w: WR.w, sync: useSync ? sync : null }); G.SettleWings.use(null);
      out.wonlyM = {}; WR.w.rows.forEach(w => { const m = String(w.ci || "").slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) out.wonlyM[m] = (out.wonlyM[m] || 0) + 1; });
      if (!out.wonly) out.errors.push("윙스 파일에 읽을 예약이 없습니다 — 윙스 「전체 고객 목록」인지 확인해 주세요."); return out; }
    if (useSync && !plats.length) { out.errors.push("플랫폼 파일이 없습니다 — 예약표는 연동 자료로 읽으니 플랫폼 정산 파일만 올려 주세요."); return out; }

    // 1) 예약표 읽기(원본 콜백 그대로) — 연동 자료면 플랫폼 파일을 먼저 읽은 뒤 넣는다(3)
    if (!useSync) {
      const [sf, si] = sheets[0];
      const ls = E.loadSheet(sf.bytes, sf.name);
      const st = E.state();
      if (!ls.rows && !ls.cells) { si.kind = "bad"; si.msg = ls.status || "예약표를 읽지 못했습니다"; out.errors.push(si.name + ": " + si.msg); return out; }
      si.rows = st.sheetRows.length; si.total = st.sheetRows.reduce((s, g) => s + (num(g.amount) || 0), 0);
    }
    out.source = useSync ? "sync" : "file";

    // 2) 플랫폼 파일 읽기(원본 onload 그대로)
    E.clearPlatforms();
    plats.forEach(([f, info]) => {
      const n0 = E.state().platformFilesData.length, bad = m => { info.kind = "bad"; info.msg = m; info.inf = null; E.state().platformFilesData.splice(n0); }, a = E.addPlatform(f.bytes, f.name);
      const e = E.state().platformFilesData.slice(-1)[0];
      if (a.alerts.length || !a.entry) { bad(maskLong(a.alerts.join(" ")) || "읽지 못했습니다"); return; }
      if (!a.entry.channel) { bad("어느 플랫폼 파일인지 알아보지 못했습니다 — 플랫폼 사이트에서 받은 원본 파일인지 확인해 주세요"); return; }
      info.channel = a.entry.channel; info.rows = a.entry.rows;
      info.inf = G.SettleInfile ? G.SettleInfile.check(E, e, picks && picks.say) : null;   // 재검수 ③ C4: 받은 줄 · 읽은 줄 · 못 읽은 줄
      if (info.inf && info.inf.noAmt) { bad("금액 칸(" + info.inf.noAmt + ")을 찾지 못했습니다 — 플랫폼에서 받은 원본 파일로 다시 올려 주세요"); return; }   // C20
      info.total = (e && e.rows || []).reduce((s, r) => s + (r.cancelled ? 0 : (num(r.amount) || 0)), 0); if (e && e.channelType === "익스피디아") info.ent = e;
    });
    // A7(2026-12-24): 못 읽은 파일만 빼고 계속 — 뺀 파일이 있으면 판정은 「정상 완료」가 될 수 없다(lines.badF)
    { const ok = plats.filter(x => x[1].kind === "platform"); if (plats.length && !ok.length) { out.errors.push(...plats.map(x => x[1].name + ": " + x[1].msg)); return out; } plats.length = 0; plats.push(...ok); }
    if (G.SettleDirect) G.SettleDirect.setFiles(plats.map(x => x[1].channel));
    // C23: 올린 플랫폼 파일이 모두 0줄이면 예약표 탓으로 말하지 않는다
    if (G.SettleInfile && plats.length && plats.every(x => x[1].kind === "platform" && x[1].inf && !x[1].rows && !x[1].inf.k)) { out.errors.push(G.SettleInfile.zero(plats.map(x => x[1]))); return out; }
    // 재검수 ③ C3: 같은 예약이 파일마다 다르면 사람이 고를 때까지 계산하지 않는다
    { const p = G.SettleFilePick && plats.length > 1 ? G.SettleFilePick.apply(E, plats.map(x => Object.assign(x[1], { at: x[0].at })), picks) : null; if (p && p.ask) { out.ask = p.ask; return out; } if (p) out.pick = p; }

    // 3) 대조(원본 "대조 실행" 그대로). 연동 자료: 대신 메모 · 가짜 번호로 엔진 입력을 만들어 같은 대조(settle/sheet-sync.js)
    let opts = { tolerance: tolerance || 0 }, SY = null;
    if (useSync) { SY = G.SettleSync.apply(E, sync.parts, sync.salt, G); opts = Object.assign(opts, SY.runDayOpts); out.syncStats = SY.stats; }
    const shown = x => (SY ? SY.clean(x) : x), resShown = x => (SY ? SY.disp(x) : x);
    if (G.SettleInfile) out.notices.push(...G.SettleInfile.notes(out.files));
    if (out.pick) out.notices.push(...G.SettleFilePick.note(out.pick));
    if (WR) G.SettleWings.use({ w: WR.w, sync: useSync ? sync : null });   // 결정 516: 조기 퇴실을 엔진 앞에서 정함
    const d = E.runDay(opts);
    out.files.forEach(f => { if (f.ent) { f.total = f.ent.rows.reduce((s, r) => s + (r.cancelled ? 0 : num(r.amount) || 0), 0); delete f.ent; } });   // 익스피디아 요율은 대조할 때 정해진다(결정 517)
    if (d.alerts.length) out.notices.push(...d.alerts.map(a => maskLong(shown(a))));
    if (d.notice) out.notices.push(shown(d.notice));
    const rg = d.reconAutoRange ? { from: d.reconAutoRange.from, to: d.reconAutoRange.to } : null;
    // 결정 601 ③(무작위 시험 6 · 7번): 하루치 파일(모든 줄의 체크인이 같은 날)이면 대조 기간도 그 하루. 엔진은 체크아웃 전날까지 늘려, 연박이 하나만 있어도 파일에 없는 다음 날 예약이 「파일 기간 밖」 · 「시트 중복 의심」으로 나왔다. 여러 날 파일은 그대로(마지막 날들에 빠진 예약을 말없이 넘기지 않게)
    let oneDay = "";
    if (rg) { const L = new Set(); let no = 0; E.state().platformFilesData.forEach(en => (en.rows || []).forEach(x => { if (x.checkin) L.add(fmtD(E.excelSerialToDate(x.checkin)) || x.checkin); else if (!x.cancelled && !x.__dupOf) no++; })); if (L.size === 1 && !no && L.has(rg.from)) oneDay = rg.from; }
    const rg1 = oneDay ? { from: oneDay, to: oneDay } : rg;
    out.range = rg1; out.period = rg1 ? rg1.to : bizDate(); out.noPlatform = !plats.length;
    // 2026-12-22 독립 검수 ①(Ops 11기, 검수 2차 고침): 연동 자료 밖 예약이 조용히 「정상 완료」가 되던 것을 막는다.
    //   달 판정 = 체크인 날짜(엔진 "예약표 기간 밖" outOfSheet와 같은 기준 — 장기 투숙의 체크아웃이 밖이어도 대조함).
    //   플랫폼 줄이 모두 밖이면 「범위 밖」(판정 안 함), 일부만 밖이면 그 줄만 outRows로 따로 세고 나머지는 지금처럼 대조.
    //   플랫폼 파일이 있는데 엔진 기간이 비었거나 "먼저 구글시트 매출표" 경고가 있으면(칸 없는 연동 묶음) 역시 판정 안 함.
    const blank = r => { r.status = "범위 밖"; r.problems = []; r.channels = []; r.byDate = {}; r.byDateB = null; r.skipped = []; r.totals = { sheet: 0, platform: 0, diff: 0 }; r.fileChs = []; r.engine_ver = ENGINE_VER; return r; };
    // 재검수 ③(Ops 11기): 달 = 칸이 있는 묶음만(칸 0 묶음도 「밖」). 그 달 플랫폼 줄은 엔진이 「시트미기재」로 돌려줘도 판정에 넣지 않는다(예약표가 비어 있는 것이지 빠뜨린 것이 아님).
    //   달 경계 예약처럼 다른 달 칸과 번호로 이미 맞춰진 줄(예약표 날짜 범위 안)은 그대로 대조한 것으로 본다. outSet = 대조하지 않은 파일 줄
    const noCells = () => {
      // F1: 새 파일(0줄)을 최신으로 골라 남은 예약이 없음 — 예약표 탓이 아니다
      if (out.pick && !E.state().platformFilesData.some(e => (e.rows || []).length)) { out.outRange = { miss: [], have: [], text: "최신으로 고르신 파일에 예약이 없어 옛 파일의 예약을 모두 취소로 봤습니다 → 예약표에 그 예약이 남아 있으면 고쳐 주세요(월 정산에서는 「시트에만 있음」으로 보입니다)", fix: "예약표에서 취소된 예약 고치기" }; return blank(out); }
      out.outRange = { miss: [], have: [], text: "예약표 " + (useSync ? "연동 자료" : "파일") + "에 대조할 칸이 없습니다 → 그 기간 예약표 파일을 함께 올리면 대조됩니다" }; return blank(out); };
    if (plats.length && (d.alerts || []).some(a => /먼저 구글시트 매출표/.test(a))) return noCells();   // 엔진이 대조하지 않고 앞 결과(reconciled)를 그대로 돌려주는 경우라 줄을 읽기 전에 끝낸다
    const outSet = new Set(), missM = new Set(), offSheet = (en, row) => { const sr = String(en.sheetRangeTxt || "").split(" ~ "); return sr.length === 2 && !!row.checkin && (row.checkin < sr[0] || row.checkin > sr[1]); };   // 엔진 outOfSheet와 같은 기준
    if (useSync) {
      const have = G.SettleSync.monthsOf(sync.parts), rows = [], outs = [], hit = new Set();
      d.reconciled.forEach(r => { if (num(r.sheetAmount) !== null && num(r.platformAmount) !== null && r.resNo) hit.add(E.normKey(r.resNo)); });
      const paired = (en, row) => !offSheet(en, row) && [row.resNo, row.resNoFull].some(x => x && hit.has(E.normKey(x)));
      E.state().platformFilesData.forEach(en => { if (en.needsPassword || !en.rows) return; en.rows.forEach(row => { if (row.cancelled || row.__dupOf || !row.checkin) return;
        const dk = fmtD(E.excelSerialToDate(row.checkin)); rows.push(dk); if (have.indexOf(dk.slice(0, 7)) < 0 && !paired(en, row)) outSet.add(row) && outs.push({ date: dk, r4: String(row.resNoFull || row.resNo || "").replace(/[^0-9A-Za-z]/g, "").slice(-4), ch: en.channelType || "" }); }); });
      const miss = [...new Set(outs.map(o => o.date.slice(0, 7)))].sort(); miss.forEach(m => missM.add(m));
      if (rows.length && outs.length === rows.length) { out.outRange = { miss, have, text: outRangeText(miss, have) }; return blank(out); }
      if (outs.length) out.outRows = { n: outs.length, miss, list: outs.sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 20),
        text: `범위 밖 ${outs.length}건(체크인 ${miss.map(m => +m.slice(5, 7) + "월").join(" · ")})은 대조하지 않았습니다 → 그 달 예약표 파일을 함께 올리면 대조됩니다` };
    }
    if (plats.length && !rg) return noCells();

    const recon = (missM.size ? d.reconciled.filter(r => !(missM.has(fmtD(r.date).slice(0, 7)) && num(r.sheetAmount) === null)) : d.reconciled).map(r => Object.assign({}, r));
    if (oneDay) { const F = new Set(); E.state().platformFilesData.forEach(en => (en.rows || []).forEach(x => [x.resNo, x.resNoFull].forEach(k => k && F.add(E.normKey(k))))); for (let i = recon.length - 1; i >= 0; i--) if (fmtD(recon[i].date) > oneDay && !(recon[i].resNo && F.has(E.normKey(recon[i].resNo))) && num(recon[i].platformAmount) === null) recon.splice(i, 1); }   // 다음 날 이후는 이 파일의 예약을 나눠 적은 뒤 칸만 남긴다(그 예약의 합계에 필요)
    fixCells(E, recon, tolerance || 0, useSync ? sync.parts : G.SettleCover ? G.SettleCover.partsOf(E) : null, resShown);
    joinCells(E, recon, tolerance || 0, useSync ? sync.parts : G.SettleCover ? G.SettleCover.partsOf(E) : null);
    // 하루치 파일 + 그날의 칸이 앞날부터 묵던 예약을 이어 적은 것(같은 예약의 바로 전날 밤이 예약표에 있음) → 그날 체크인이 아니라 이 파일에 없는 것이 맞다(결정 601 ③). 체크인한 날 · 월 정산에서 본다
    if (oneDay && useSync) { const N = [].concat(...sync.parts.map(p => (p.payload && p.payload.nights) || [])).filter(n => n[2] === "sold" && n[8]), y = fmtD(new Date(Date.parse(oneDay + "T00:00:00Z") - 864e5)), was = new Set(N.filter(n => String(n[0]).slice(0, 10) === y).map(n => n[8]));
      recon.forEach(r => { if (!r.fromSheet || r.status !== "플랫폼미확인" || r.__nop || r.__edge || num(r.platformAmount) !== null || fmtD(r.date) !== oneDay || kindOf(r) !== "skip" || r.note) return; const rm = E.normRoom(r.room), t = N.filter(n => String(n[0]).slice(0, 10) === oneDay && E.normRoom(n[1]) === rm);
        if (t.length && t.every(n => was.has(n[8]))) { r.__prev = true; r.basis = "앞날부터 묵은 예약 — 체크인한 날과 월 정산에서 확인"; } }); }
    // 재검수 ③: 올린 파일 줄(취소 · 겹친 줄 제외) 중 실제로 대조한 줄 · 못 한 줄 — 판정 줄에 늘 보인다. 못 함 = 예약표 기간 밖 · 칸 없는 달 · 체크인 날짜를 못 읽음
    //   범위 밖(out) = 연동 자료가 원래 다루지 않는 다른 달 · 올린 예약표 기간 밖 → 따로 세고 판정에서 뺀다(정상 하루 파일이 늘 「확인 대기」로 남지 않게). 묶음은 있는데 칸이 0인 달은 못 함(no)
    out.lines = Object.assign({ n: 0, ok: 0, no: 0, out: 0, days: {} }, G.SettleInfile ? G.SettleInfile.sum(out.files) : {});
    if (G.SettleInfile) out.lines.badF = G.SettleInfile.badOf(out.files).map(f => f.name);
    const known = useSync ? new Set(sync.parts.map(p => String((p.payload && p.payload.ym) || p.ym || "").slice(0, 7))) : null, otherM = (dk, en, row) => !!dk && (known ? !known.has(dk.slice(0, 7)) : offSheet(en, row));
    E.state().platformFilesData.forEach(en => { if (en.needsPassword || !en.rows) return; en.rows.forEach(row => { if (row.cancelled || row.__dupOf) return;
      const dk = fmtD(row.checkin ? E.excelSerialToDate(row.checkin) : null); if (!dk && G.SettleInfile) return;   // 날짜를 못 읽은 줄은 「못 읽은 줄」로 셈
      out.lines.n++;
      if (dk && inRange(dk, rg) && !outSet.has(row) && !offSheet(en, row)) out.lines.ok++;
      else { if (otherM(dk, en, row)) out.lines.out++; else out.lines.no++; if (dk) out.lines.days[dk] = (out.lines.days[dk] || 0) + 1; } }); });

    // 자료 없는 달에 걸친 예약의 파일 줄은 대조한 줄이 아니다(→ 「확인 대기」)
    { const x = recon.filter(r => r.__edge && r.__edge.p && inRange(r.__edge.ci, rg)).length; out.lines.ok -= x; out.lines.no += x; }

    // 4) 채널별 합계 — na/ buildChannelDateAgg(취소건 제외 · 자동 기간 안)와 같은 방식.
    //   플랫폼 금액 = 줄 금액(부킹 · 익스피디아는 실제 요율, 결정 517). 요율을 못 정한 부킹 줄(예약일 없음)만 예전처럼 엔진이 메모 「결제 − 계좌이체」로 판정하고 그 값(__netSB)을 남긴다
    //   걸러 내는 줄은 reconPlatformSource와 같다(취소 · 금액 없음 · 겹친 파일 줄 · 예약표 기간 밖)
    const platEach = (fn, anyDay) => E.state().platformFilesData.forEach(en => { if (en.needsPassword || !en.byResNo || !en.rows) return; const sr = String(en.sheetRangeTxt || "").split(" ~ "); (en.rows || []).forEach(row => {
      if (row.cancelled || row.amount === null || row.amount === undefined || row.__dupOf || outSet.has(row)) return;
      if (sr.length === 2 && row.checkin && (row.checkin < sr[0] || row.checkin > sr[1])) return;
      const dk = fmtD(row.checkin ? E.excelSerialToDate(row.checkin) : null); if (!anyDay && !inRange(dk, rg)) return;
      fn(row, dk, String(en.channelType || "(미인식)").slice(0, 60), Number(row.__netSB !== undefined && row.__netSB !== null ? row.__netSB : row.amount) || 0);
    }); });
    const useSrc = Array.isArray(d.reconPlatformSource) && d.reconPlatformSource.length > 0;
    const ch = {}, B = k => ch[k] || (ch[k] = { channel: k, sheet_total: 0, platform_total: 0, n_all: 0, n_ok: 0, n_mismatch: 0, n_missing: 0, n_dup: 0 });
    const bad = [], skip = {};
    // 2026-12-21 대표 지시(일일 정산 = 플랫폼별 금액표): 같은 합계를 날짜(체크인) × 플랫폼으로도 나눠 둔다 — 화면 표 · 펼침용, 계산은 위와 같음
    const byDate = {}, D2 = (dk, k) => { const o = byDate[dk] || (byDate[dk] = {}); return o[k] || (o[k] = { sheet: 0, platform: 0, n_all: 0, n_ok: 0, n_bad: 0, n_skip: 0 }); };
    const keyOf = c => String(((useSrc ? (E.findChannelDef(c) || c) : c) || "(미인식)")).slice(0, 60);
    // 2026-12-22 독립 검수(Ops 11기 · 검수 권장 2안 중 Ops 선택 "이중이 확실한 몫만 빼기"): 엔진 2차 대조 줄(fromSheet: false)은 찾은 칸 하나의 원래 줄만 지우고,
    //   같은 예약번호로 나뉜 칸(45일 안 · 같은 방 extra)과 같은 코멘트 형제 칸(같은 날 sib)의 금액을 sheetAmount에 더해 온다 — 그 칸들의 원래 줄은 남아 있어 두 번 셈.
    //   그래서 2차 줄 금액이 "찾은 칸 금액"을 넘는 몫 가운데, 원래 줄(fromSheet)이 아직 남아 있는 같은 예약 칸의 금액만큼만 뺀다(남은 줄이 없는 칸 = 이 줄만 세므로 그대로).
    //   날짜 한도로 자르지 않아 같은 날 다른 플랫폼 · FLAT 자체 · 소유주 · 연박 이어지는 날짜 줄은 건드리지 않음. 예약표 파일 · 연동 모두 같음. strayPool 덧붙임 줄은 위 echoSheet로 0
    const cellsAll = (E.state().sheetCells || []).filter(c => c && !c.noComment && c.rawComment), ckOf = (room, dt) => E.normRoom(room) + "|" + fmtD(dt);
    const cellAt = {}, rowLeft = new Set(), bodyOf = x => String(x.rawComment || "").replace(/\s+/g, " ").trim();
    cellsAll.forEach(c => { cellAt[ckOf(c.room, c.date)] = c; });
    recon.forEach(r => { if (r.fromSheet) rowLeft.add(ckOf(r.room, r.date)); });
    const dblOf = r => {   // 이 2차 줄 금액 중 이미 다른 줄로 센 몫(원)
      if (!r || r.fromSheet !== false) return 0; const a = num(r.sheetAmount), c = cellAt[ckOf(r.room, r.date)]; if (a === null || !c) return 0;
      const ex = a - (Number(c.amount) || 0); if (ex <= 0) return 0;
      const rk = E.normKey(c.reservationNo), h = bodyOf(c), d0 = Date.parse(fmtD(c.date)), rm = E.normRoom(c.room); let s = 0;
      cellsAll.forEach(o => { if (o === c || E.normKey(o.reservationNo) !== rk) return; const od = Date.parse(fmtD(o.date));
        const ext = !!rk && E.normRoom(o.room) === rm && od - d0 >= 0 && od - d0 <= 45 * 864e5, sib = fmtD(o.date) === fmtD(c.date) && bodyOf(o) === h;
        if ((ext || sib) && rowLeft.has(ckOf(o.room, o.date))) s += Number(o.amount) || 0; });
      return Math.min(ex, s);
    };
    const sheetCnt = r => { const a = sheetAmt(r); return a === null ? null : a - dblOf(r); };
    recon.forEach(r => {
      const dk = fmtD(r.date);
      if (!inRange(dk, rg)) return;
      const k = kindOf(r);
      const key = keyOf(r.channel);
      if (k === "bad") bad.push(Object.assign(r, { __key: key }));
      if (k === "skip" && r.__nop) { const d1 = dk; out.nop = out.nop || { d: d1, n: 0 }; out.nop.n++; } else if (k === "skip" && r.__edge) (out.edge = out.edge || []).push({ d: dk, ch: key, bld: "", m: r.__edge.m, r }); else if (k === "skip" && !r.__prev) { const c = r.channel || "(채널 없음)"; skip[c] = (skip[c] || 0) + 1; }
      if (r.status === "취소건") { if (k === "bad") D2(dk, key).n_bad++; return; }
      const b = B(key), e = D2(dk, key);
      b.n_all++; e.n_all++;
      if (k === "ok") { b.n_ok++; e.n_ok++; }
      if (k === "skip" && r.__prev) e.n_prev = (e.n_prev || 0) + 1; else if (k === "skip") { e.n_skip++; if (r.__nop) e.n_nop = (e.n_nop || 0) + 1; if (r.__edge) { e.n_edge = (e.n_edge || 0) + 1; e.edgeM = r.__edge.m; } }   // 대조 안 함(파일 없음 · 기간 밖) — 날짜별 완료 상태(settle/daystate.js)가 「대조 전」으로
      if (k === "bad") { e.n_bad++; if (r.status === "시트미기재" || r.status === "플랫폼미확인") b.n_missing++; else b.n_mismatch++; }
      if (/중복/.test(r.note || "")) b.n_dup++;
      { const a = sheetCnt(r); if (a !== null) { b.sheet_total += a; e.sheet += a; } }
      if (!useSrc && num(r.platformAmount) !== null) { b.platform_total += num(r.platformAmount); e.platform += num(r.platformAmount); }
    });
    if (useSrc) platEach((row, dk, k, a) => { B(k).platform_total += a; D2(dk, k).platform += a; });
    out.byDate = byDate;
    // 2026-12-22 대표 결정 442 = 가(본관 · 신관 구분): 같은 합계를 동으로도 나눈다 — 계산은 위와 같고 줄마다 동만 붙인다.
    //   동 = 예약표 객실, 없으면 플랫폼 상품명 글자(예약마다 하나 — 아래 resB). 플랫폼 파일 쪽은 "예약표와 맞춘 예약의 동",
    //   맞추지 못한 금액 = 전체 − 본관 − 신관 → 「동 모름」(none). 그래서 전체 = 본관 + 신관 + 동 모름이 늘 맞는다.
    const bOf = r => { if (r.bld) return r.bld; if (r.room === null || r.room === undefined || r.room === "") return "";
      const bs = String(r.room).split(/\s*[·,]\s*/).filter(Boolean).map(x => E.roomBld(x) || "");   // 여러 칸 = 모두 같은 동일 때만 그 동
      return bs.length && bs.every(x => x && x === bs[0]) ? bs[0] : ""; };
    const BD = { main: {}, annex: {}, none: {} }, D3 = (b, dk, k) => { const o = BD[b][dk] || (BD[b][dk] = {}); return o[k] || (o[k] = { sheet: 0, platform: 0, n_all: 0, n_ok: 0, n_bad: 0, n_skip: 0 }); };
    // 예약마다 동 하나(월 정산과 같은 함수 settle/bld.js home) — 같은 번호의 예약표 줄 모두(날짜 범위 밖도)로 정한다
    const resB = {}, resC = {}, nk = r => E.normKey(r.resNo);
    recon.forEach(r => { if (!r.resNo) return; const x = resC[nk(r)] || (resC[nk(r)] = { c: [], f: "", more: [] }); if (r.fromSheet !== false || num(r.sheetAmount) !== null) String(r.room == null ? "" : r.room).split(/\s*[·,]\s*/).filter(Boolean).forEach(rm => x.c.push({ d: fmtD(r.date), room: rm })); if (!x.f && r.bld) x.f = r.bld; if (r.__res) x.more.push(...r.__res.map(E.normKey)); });
    Object.keys(resC).forEach(k => { const x = resC[k], b = G.SettleBld ? G.SettleBld.home(x.c, x.f) : x.f; if (b) [k].concat(x.more).forEach(q => { resB[q] = b; }); });
    const resBld = r => (r.resNo && resB[nk(r)]) || bOf(r), platB = row => resB[E.normKey(row.resNo)] || resB[E.normKey(row.resNoFull)] || row.bld || "";
    recon.forEach(r => {
      const dk = fmtD(r.date); if (!inRange(dk, rg)) return;
      const b = resBld(r), k = kindOf(r), key = keyOf(r.channel);
      if (!b) return;   // 동을 모르는 줄은 none = 전체 − 본관 − 신관으로
      if (r.status === "취소건") { if (k === "bad") D3(b, dk, key).n_bad++; return; }
      const e = D3(b, dk, key); e.n_all++;
      if (k === "ok") e.n_ok++; if (k === "skip" && r.__prev) e.n_prev = (e.n_prev || 0) + 1; else if (k === "skip") { e.n_skip++; if (r.__nop) e.n_nop = (e.n_nop || 0) + 1; if (r.__edge) { e.n_edge = (e.n_edge || 0) + 1; e.edgeM = r.__edge.m; } }
      if (k === "bad") e.n_bad++;
      { const a = sheetCnt(r); if (a !== null) e.sheet += a; }
      if (!useSrc && num(r.platformAmount) !== null) e.platform += num(r.platformAmount);
    });
    if (useSrc) platEach((row, dk, k, a) => { const b = platB(row); if (b) D3(b, dk, k).platform += a; });
    // 재검수 ③ C8: 「예약표」 칸 · 예약 수는 늘 장부 값(파일 올리기 전과 같음) — settle/cover.js
    out.miss = []; out.items = [];
    const book = G.SettleCover && G.SettleLedger ? (useSync ? sync.parts : G.SettleCover.partsOf(E)) : null;   // 예약표 파일 방식도 같은 장부로(두 방식의 숫자가 같게)
    if (book && book.length) {
      out.book = book;
      const fc = out.files.filter(f => f.kind === "platform" && f.channel).map(f => keyOf(f.channel)), pl = [];
      platEach((row, dk, k, a) => pl.push({ res: [row.resNo, row.resNoFull].filter(Boolean).map(E.normKey), d: dk, ch: k, a, bld: platB(row) }), true);
      const C = G.SettleCover.daily({ parts: book, recon, rg, chKey: c => E.findChannelDef(c) || c, gapCh: keyOf, resBld, kindOf, prev: G.SettleJudge && G.SettleJudge.prevFile ? b => { const q = { ci: b.ad, room: b.rooms[0], ch: b.ch, M: b.ad.slice(0, 7), parts: book, chKey: c => E.findChannelDef(c) || c }; return !!G.SettleJudge.prevFile(q) && !!q.sure; } : null, plat: pl, fileChs: fc, tol: tolerance || 0, snaps: G.SettlePlatDefs ? G.SettlePlatDefs.snaps() : null, normKey: E.normKey });
      out.miss = C.miss; out.items = C.items;
      const M = (e, b) => G.SettleCover.merge(e, C.led[b], C.miss.filter(x => b === "all" || x.bld === b), fc, C.prv.filter(x => b === "all" || x.bld === b));
      const all = M(byDate, "all"); Object.keys(byDate).forEach(d => delete byDate[d]); Object.assign(byDate, all); BD.main = M(BD.main, "main"); BD.annex = M(BD.annex, "annex");
    }
    if (oneDay) { [byDate, BD.main, BD.annex, BD.none].forEach(o => Object.keys(o).forEach(d => { if (d > oneDay) delete o[d]; })); out.miss = out.miss.filter(x => (x.d || x.date || "") <= oneDay); }
    Object.entries(byDate).forEach(([dk, o]) => Object.entries(o).forEach(([k, a]) => {
      const m = (BD.main[dk] || {})[k] || {}, x = (BD.annex[dk] || {})[k] || {}, z = {};
      ["sheet", "platform", "n_all", "n_ok", "n_bad", "n_skip", "n_lack", "n_prev", "n_nop", "n_edge"].forEach(f => { z[f] = (a[f] || 0) - (m[f] || 0) - (x[f] || 0); });
      if (a.edgeM) z.edgeM = a.edgeM;
      if (Math.abs(z.sheet) >= 1 || Math.abs(z.platform) >= 1 || z.n_all || z.n_bad) { const t = BD.none[dk] || (BD.none[dk] = {}); t[k] = z; }
    }));
    out.byDateB = BD;
    out.fileChs = out.files.filter(f => f.kind === "platform" && f.channel).map(f => keyOf(f.channel));
    out.channels = Object.keys(ch).sort().map(k => Object.assign(ch[k], { diff: ch[k].sheet_total - ch[k].platform_total }));
    const T = out.channels.reduce((a, c) => ({ sheet: a.sheet + c.sheet_total, platform: a.platform + c.platform_total }), { sheet: 0, platform: 0 });
    const LG = G.SettleLedger, noFile = out.channels.filter(c => LG && LG.isNonPlat(c.channel)).reduce((a, c) => a + c.sheet_total, 0);   // 기타 결제 등 플랫폼 파일이 원래 없는 줄은 차이에 넣지 않음(표와 같음)
    out.totals = { sheet: T.sheet, platform: T.platform, diff: T.sheet - noFile - T.platform };

    // 5) 불일치 목록(대상 · 금액 · 차액 · 이유) — 예약번호는 화면에서만, 저장할 때는 뒤 4자리
    const PD = G.SettlePlatDefs, why = r => { const t = r.note ? r.note + (r.basis ? " — " + r.basis : "") : (r.basis || r.status); if (!PD) return t; const n = r.status === "값불일치" && r.resNo ? PD.rateNote(r.channel, r.resNo, tolerance) : ""; return (n ? n + " — " : "") + PD.tidy(t); };
    out.rates = PD ? PD.rateSum(x => { const k = fmtD(x.checkin ? E.excelSerialToDate(x.checkin) : null); return inRange(k, rg) && !outSet.has(x); }) : null;
    const s4 = x => s4.full(x).slice(-4); s4.full = x => String(resShown(x || "")).replace(/[^A-Za-z0-9]/g, ""); const sf = r => (G.SettleJudge && G.SettleJudge.softDay ? G.SettleJudge.softDay(r, s4) : null);
    if (out.edge) out.edge = out.edge.map(({ r, ...x }) => Object.assign(x, { bld: resBld(r), roomText: roomText(r.room), l4: s4(r.resNo), sheet: num(r.sheetAmount), plat: r.__edge.p || null, why: r.basis }));   // 화면: 「대조 못 함」 예약 하나하나
    out.problems = bad.map(r => (oneDay && fmtD(r.date) > oneDay ? Object.assign(r, { __d1: oneDay }) : r)).map(r => ({ rno: r.errKind === "예약번호 오기입",
      status: r.status, date: r.__d1 || fmtD(r.date), room: r.room == null ? "" : String(r.room), roomText: roomText(r.room), bld: resBld(r),
      channel: r.channel || "", chKey: r.__key || "", resNo: resShown(r.resNo || ""), sheetAmount: num(r.sheetAmount), platformAmount: num(r.platformAmount),
      diff: num(r.diff) !== null ? num(r.diff) : (num(r.sheetAmount) !== null && num(r.platformAmount) !== null ? num(r.sheetAmount) - num(r.platformAmount) : null),   // 한쪽 금액이 없으면 차액을 지어내지 않는다(이유 글에 설명)
      reason: shown(why(r)), soft: !!sf(r), fix: (sf(r) || {}).fix || ""
    })).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    out.skipped = Object.keys(skip).sort().filter(c => !(G.SettleDirect && G.SettleDirect.noMethod(E.findChannelDef(c) || c))).map(c => ({ channel: c, n: skip[c] }));
    // 재검수 ③: 대조한 예약이 0건이면 절대 「정상 완료」가 아니다
    out.nCompared = out.noPlatform ? 0 : out.channels.reduce((a, c) => a + c.n_ok, 0) + out.problems.length;
    if (WR && !out.noPlatform) G.SettleWings.day(E, out, { rg, resShown, chKey: keyOf });
    if ((useSync || book && book.length) && rg) { const y = []; for (let m = rg.from.slice(0, 7); m <= rg.to.slice(0, 7) && y.length < 24; m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 7)) y.push(m); out.lines.noBld = G.SettleSync.noBld(useSync ? sync.parts : book, y); }   // 예약표 파일도(신관 탭이 없는 파일, N9)
    { const U = book && G.SettleLedger && rg ? G.SettleLedger.unsorted(book, x => inRange(x, rg1), "all", "ci").list : []; out.uns = U; }   // 구분 없는 금액 칸(색도 메모도 없음) — 합계에 못 넣었으므로 정상 완료가 아님(N3)
    out.status = G.SettleJudge.status(Object.assign({ problems: out.problems.length, compared: out.nCompared }, out.lines, { miss: out.miss.length }));   // 일부만 대조됐어도 「확인 대기」(settle/judge.js — 월 정산과 같은 판정)
    out.engine_ver = ENGINE_VER;
    return out;
  }

  // 날짜 상태로 까닭을 모은다 — 화면의 날짜별 완료 상태와 같은 함수(settle/daystate.js). 직접 확인(대조 방법 없는 플랫폼)은 화면이 더한다
  const daysOf = r => { if (!G.SettleDayState || !G.SettleExplain || !G.SettleIssues || !r.range) return []; const o = [], K = c => R().findChannelDef(c) || c, led = r.book && G.SettleLedger ? G.SettleLedger.sheetByCheckin(r.book, r.range.from, r.range.to, K) : null;
    for (let t = Date.parse(r.range.from); t <= Date.parse(r.range.to) && o.length < 400; t += 864e5) { const d = new Date(t).toISOString().slice(0, 10); o.push(G.SettleDayState.of({ d, r, bld: "all", issues: [], led: led && led[d], direct: [] })); }
    return o; };
  const l4 = no => String(no || "").replace(/[^A-Za-z0-9]/g, "").slice(-4), pk = p => ({ d: p.date, room: p.roomText, l4: l4(p.resNo) });
  // 일일 대조 + 월 대조(같은 파일)의 불일치를 합쳐 한 판정으로(N7 · N8). 월 경계 나눔은 월 정산에서만 본다(예약 전체 금액은 맞음)
  function run(files, tolerance, sync, picks) {
    const r = core(files, tolerance, sync, picks); if (r.errors.length || r.ask || r.outRange || r.wonly || !G.SettleJudge.verdict) return r;
    if (!r.range) { r.J = G.SettleJudge.verdict({ problems: r.problems.length, compared: r.nCompared, lines: r.lines, miss: r.miss.length }); r.status = r.J.status; return r; }
    const M = G.SettleMonth && G.SettleMonth.raw ? G.SettleMonth.raw(files, tolerance, sync, picks, [r.range.from, r.range.to]) : [];
    // 달을 넘긴 예약도 메모의 플랫폼 이름이 파일과 다르면 일일에서도 보인다(무작위 시험 597 ①: 쿠팡 · B2B로 잘못 적은 것이 일일 「정상 완료」였음). 월 줄의 금액은 그 달 몫뿐이라 이름 문제만 옮기고 금액은 비운다
    const chOf = p => (/시트 채널 표기 "[^"]*" ↔ 플랫폼 파일 "[^"]*"/.exec(p.why || "") || [""])[0];
    M.map(p => (p.boundary && chOf(p) ? Object.assign({}, p, { boundary: false, status: "INFO", label: "예약정보 불일치", why: chOf(p), sheet: null, plat: null, diff: 0, soft: true }) : p)).filter(p => !p.boundary && !/^(SPLIT|SPLIT_ERR)$/.test(p.status) && !/그 기준으로는 맞음/.test(p.why) && inRange(p.checkin, r.range)).forEach(p => {
      const x = { status: p.label, date: p.checkin, room: p.rooms, roomText: roomText(p.rooms), bld: p.bld, channel: p.ch, chKey: R().findChannelDef(p.ch) || p.ch, resNo: p.resNo, sheetAmount: p.sheet, platformAmount: p.plat, diff: p.diff, reason: "월 정산 대조에서 다름 — " + (p.why || p.label), fromMonth: true, soft: !!p.soft, fix: p.fix || "" };
      if (r.problems.some(q => G.SettleJudge.same(pk(q), pk(x)))) return;
      if (p.status === "PLAT_MISS" && r.problems.some(q => G.SettleJudge.twin(q, p))) return;   // 일일이 이미 「메모 번호가 틀린 같은 예약」으로 찾은 칸
      r.problems.push(x);   // 그 플랫폼 줄도 「맞음」이 아니게(표 · 채널 요약)
      [r.byDate].concat(r.byDateB ? [r.byDateB[x.bld || "none"]] : []).forEach(T => { const e = T && T[x.date] && T[x.date][x.chKey]; if (e) { e.n_bad = (e.n_bad || 0) + 1; if (e.n_ok) e.n_ok--; } });
      const c = r.channels.find(y => y.channel === x.chKey); if (c) { c.n_mismatch++; if (c.n_ok) c.n_ok--; } });
    r.problems.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    r.J = G.SettleJudge.verdict({ problems: r.problems.length, compared: r.nCompared, lines: r.lines, miss: r.miss.length, more: r.wings ? r.wings.more : [], days: daysOf(r) }); r.status = r.J.status;
    return r;
  }
  // 올린 플랫폼 파일의 체크인 달마다 줄 수(취소 제외) — 화면이 어느 달 예약표를 더 받을지 정함(settle/sheet-mode.js need)
  const fileMonths = () => { const o = {}, E = R(); (E.state().platformFilesData || []).forEach(en => (en.rows || []).forEach(x => { if (x.cancelled || !x.checkin) return; const m = (/^\d{4}-\d{2}/.test(String(x.checkin)) ? String(x.checkin) : fmtD(E.excelSerialToDate(x.checkin)) || "").slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) o[m] = (o[m] || 0) + 1; })); return o; };
  G.SettleDaily = { fileMonths, run, core, daysOf, pk, isSheet, maskLong, bizDate, ENGINE_VER };
})(typeof window !== "undefined" ? window : globalThis);
