/* [web] 2026-12-09 날짜별 세탁 비용 검수 · 저장(설계 docs/키핑-린넨세탁-고도화-설계.md 4장 · DB 규칙 0042 linen_laundry · 0046 laundry_prices 읽기 — 운영 적용 2026-12-09)
   - OPS 수량(자동) = 그날 하루 마감 기록(daySnap hk.rc)의 걷음 합 — 룸메이드가 청소 때 직접 센 값(2026-12-09 대표 지시).
   - 단가(설정 한 곳) = settle_config 키 laundry_prices(적용 시작일별 판). 고치는 사람 = 키핑 부서장 · OWNER · 상세 등급(결정 52).
   - 업체 청구(사람) = 업체 명세의 수량을 옮겨 적는다. 업체 칸은 비워 둔다(결정 53 — 미리 채우면 명세를 보지 않고 저장해도 "일치"가 된다).
   - 차이 · 금액(자동) = 서버 트리거가 계산(이 기기 저장 시험판은 같은 계산). 다시 적으면 새 판(앞 판은 남음).
   - 달 판: 업체가 월 합계 금액만 줄 때(결정 56 — 청구 모양 미정이라 둘 다 받음).
   - 한계(화면에 밝힘): 동 구분 없이 지점 전체(하루 마감 기록이 동을 나누지 않음) · 날짜 차이는 참고(회수한 날과 업체가 받은 날이 다를 수 있어 7일 누적이 판정 기준).
   - 손님 정보 칸 없음. 단가 · 실제 금액 값은 저장소에 넣지 않는다(화면에서 넣음). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 2026-12-14 대표 결정 235 = 나(세탁 대조 8품목, DB 규칙 0067): 품목은 린넨 기준과 같은 8개(web/hk-linen.js ITEMS 한 곳). 이름 K3는 예전 이름 그대로 둠(app.js가 씀)
  const H = OPS.HkLinen, K3 = H ? H.KEYS.slice() : ["large", "small", "mq", "tq", "ms", "ts", "pc", "dc"];
  const NAME = H ? Object.assign({}, H.SH) : { large: "바스", small: "페이스", mq: "퀸 커버", tq: "퀸 토퍼 커버", ms: "싱글 커버", ts: "싱글 토퍼 커버", pc: "베개 커버", dc: "이불 커버" };
  const N = v => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : 0; };
  const won = n => (n == null ? "—" : (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("ko-KR") + "원");
  const sgn = n => (n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0");
  const addDays = (d, n) => { const t = new Date(d + "T00:00:00"); t.setDate(t.getDate() + n); return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0"); };
  const LS_ROWS = "opsFrame:v1:laundry", LS_PRICE = "opsFrame:v1:laundryPrices";

  // ---------- 계산(서버 트리거 private.linen_laundry_guard와 같은 규칙) ----------
  function priceOn(hist, d) { let pr = null; (hist || []).forEach(h => { if (h && h.from <= d && (!pr || h.from >= pr.from)) pr = h; }); return pr ? pr.prices || null : null; }
  function compute(r, hist) {
    const o = Object.assign({}, r), d = o.period.length === 7 ? o.period + "-01" : o.period;
    o.price = priceOn(hist, d); o.ops_amt = null; o.diff_qty = null; o.diff_amt = null;
    if (o.period.length === 10) {
      let amt = 0, cmp = 0, vamt = 0, any = false; const dq = {};
      K3.forEach(k => {
        const x = N((o.ops || {})[k]), p = o.price ? N(o.price[k]) : 0;
        if (o.price) amt += x * p;
        const v = o.vendor && o.vendor[k] != null ? N(o.vendor[k]) : null;
        if (v != null) { any = true; dq[k] = v - x; if (o.price) { vamt += v * p; cmp += x * p; } }
      });
      if (o.price) o.ops_amt = amt;
      if (any) o.diff_qty = dq;
      if (o.vendor_amt != null && o.ops_amt != null) o.diff_amt = o.vendor_amt - o.ops_amt;
      else if (any && o.price) o.diff_amt = vamt - cmp;
    }
    return o;
  }
  // 하루 마감 기록 → 그날 OPS 걷음(직접 센 값). 칸이 없으면 null(자료 없음)
  function opsOf(snaps, d) {
    const s = (snaps || []).find(x => x && x.date === d && x.kind !== "manual" && x.hk && x.hk.rc);
    if (!s) return null;
    // 품목별 칸(it, 2026-12-13~)이 있으면 그것 · 없는 예전 마감 기록 = 수건 2품목만(예전 침구 세트는 품목을 몰라 대조에서 뺌)
    const rc = s.hk.rc, it = rc.it || {}, o = { rooms: N(rc.rooms), old: !rc.it };
    K3.forEach(k => { o[k] = rc.it ? N(it[k]) : k === "large" || k === "small" ? N(rc[k]) : 0; });
    return o;
  }
  // 판마다 마지막 판 + 고친 횟수
  function latest(rows) {
    const m = {};
    (rows || []).forEach(r => { const k = r.period; if (!m[k] || r.rev > m[k].rev) m[k] = r; });
    Object.keys(m).forEach(k => { m[k] = Object.assign({}, m[k], { edits: m[k].rev - 1 }); });
    return m;
  }
  // 업체 칸을 비워 둔 품목(2026-12-23 재검수 C11 — 8품목 중 하나만 적어도 「일치」이던 것). 모두 적었을 때만 「일치」, 우리 수가 0인 품목도 명세를 봤다는 뜻으로 0을 적는다
  const blank = r => (r && r.diff_qty ? K3.filter(k => r.diff_qty[k] == null) : []);
  // 최근 n일(어제부터) 누적: 업체를 적은 날의 품목 차이 합 · 차이 금액 합 · 안 적은 날 수
  function sumDays(L, days, today) {
    const o = { dq: Object.fromEntries(K3.map(k => [k, 0])), amt: 0, amtN: 0, filled: 0, missing: [] };
    o.part = []; o.seen = {};   // part = 일부 품목만 적은 날 · seen = 한 번이라도 적은 품목(적지 않은 품목을 "0장"으로 말하지 않게)
    for (let i = 1; i <= days; i++) {
      const d = addDays(today, -i), r = L[d];
      if (r && r.diff_qty) { o.filled++; const bl = blank(r); if (bl.length) o.part.push(d); K3.forEach(k => { if (r.diff_qty[k] != null) { o.dq[k] += r.diff_qty[k]; o.seen[k] = true; } }); if (r.diff_amt != null) { o.amt += r.diff_amt; o.amtN++; } }
      else o.missing.push(d);
    }
    return o;
  }

  // ---------- 저장 창구 ----------
  function korErr(e) {
    const m = String((e && e.message) || e || ""), code = e && e.code;
    const msg = code === "42501" || /row-level security|permission denied/i.test(m) ? "세탁 대조 · 단가는 키핑 부서장 · 상세 등급만 적을 수 있습니다."
      : /settle_config_value|단가/.test(m) ? "세탁 단가 형식이 맞지 않습니다(적용 시작일 · 품목마다 0 이상 숫자)."
      : /Failed to fetch|NetworkError|network/i.test(m) ? "저장하지 못했습니다 — 인터넷 연결을 확인한 뒤 다시 눌러 주세요." : "저장하지 못했습니다 — " + m;
    const x = new Error(msg); x.ko = true; x.code = code; return x;
  }
  function api(me) {
    const SB = OPS.SB;
    if (SB && typeof SB.from === "function") return {
      mode: "server",
      async rows(since) { const { data, error } = await SB.from("linen_laundry").select("*").gte("period", since.slice(0, 7)).order("at").limit(2000); if (error) throw korErr(error); return data || []; },
      async prices() { const { data, error } = await SB.from("settle_config").select("value").eq("key", "laundry_prices").maybeSingle(); if (error) throw korErr(error); return (data && data.value && data.value.hist) || []; },
      async savePrices(hist) { const { error } = await SB.from("settle_config").upsert({ branch_id: me.branch, key: "laundry_prices", value: { hist } }, { onConflict: "branch_id,key" }); if (error) throw korErr(error); },
      async add(x) { const { data, error } = await SB.from("linen_laundry").insert(x).select("*").single(); if (error) throw korErr(error); return data; }
    };
    const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch (e) { return d; } };
    const deny = () => { const e = new Error("permission denied"); e.code = "42501"; throw korErr(e); };
    return {
      mode: "local",
      async rows(since) { if (!me.ok) deny(); return load(LS_ROWS, []).filter(r => r.period >= since.slice(0, 7)); },
      async prices() { if (!me.ok) deny(); return load(LS_PRICE, []); },
      async savePrices(hist) {
        if (!me.ok) deny();
        (hist || []).forEach(h => { if (!/^\d{4}-\d{2}-\d{2}$/.test(h.from || "") || !h.prices || Object.keys(h.prices).some(k => !(K3.includes(k) || k === "bed") || !(h.prices[k] >= 0))) throw korErr(new Error("단가 판")); });
        localStorage.setItem(LS_PRICE, JSON.stringify(hist));
      },
      async add(x) {
        if (!me.ok) deny();
        const L = load(LS_ROWS, []), rev = L.filter(r => r.period === x.period && r.b === x.b).reduce((m, r) => Math.max(m, r.rev), 0) + 1;
        const r = compute(Object.assign({ id: "lw-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), rev, at: new Date().toISOString(), by_uid: me.uid, by_name: me.name || "" }, x), load(LS_PRICE, []));
        L.push(r); localStorage.setItem(LS_ROWS, JSON.stringify(L)); return r;
      }
    };
  }

  // ---------- 그리기 ----------
  // c = { snaps, rows, hist, today, can, draft, msg, priceOpen, days }
  function card(c) {
    const today = c.today, L = latest((c.rows || []).filter(r => r.period.length === 10)), M = latest((c.rows || []).filter(r => r.period.length === 7));
    const pNow = priceOn(c.hist, addDays(today, -1)), dr = c.draft || {};
    const val = (id, saved) => (dr[id] != null ? dr[id] : saved == null ? "" : saved);
    const S7 = sumDays(L, 7, today);
    const sumTxt = S7.filled ? K3.filter(k => S7.seen[k]).map(k => `${NAME[k]} ${sgn(S7.dq[k])}장`).join(" · ") + (K3.some(k => !S7.seen[k]) ? ` · 안 적음 ${K3.filter(k => !S7.seen[k]).length}품목` : "") + (S7.amtN ? ` · ${won(S7.amt)}` : "") : "아직 업체 숫자를 적은 날이 없습니다";
    const priceTxt = pNow ? K3.map(k => `${NAME[k]} <b data-noi18n>${won(N(pNow[k]))}</b>`).join(" · ") : `<span class="warnt">단가 없음 — 금액 계산이 안 됩니다</span>`;
    const pf = c.priceOpen ? `<form class="lwprice" data-lwpricef="1"><label class="tw">적용 시작일<input type="date" id="lwp-from" value="${esc(val("lwp-from", today))}"></label>${K3.map(k => `<label class="tw">${NAME[k]}<input type="number" inputmode="numeric" min="0" max="1000000" id="lwp-${k}" value="${esc(val("lwp-" + k, pNow ? pNow[k] : ""))}"></label>`).join("")}<button type="submit" class="btn main">단가 저장</button><button type="button" class="btn" data-lwprice="0">닫기</button><p class="sub hint">앞 판은 지우지 않고 새 판을 더합니다(그날부터 새 단가). 바꾼 기록은 정산 기준값 기록에 남습니다.</p></form>` : "";
    const days = []; for (let i = 1; i <= (c.days || 14); i++) days.push(addDays(today, -i));
    const resOf = r => { const df = K3.filter(k => r.diff_qty[k]), bl = blank(r); if (!df.length && !bl.length) return `<span class="okt">일치</span>`;
      return `<span class="warnt">${[df.length ? `차이 ${df.map(k => `${NAME[k]} ${sgn(r.diff_qty[k])}`).join(" · ")}${r.diff_amt ? ` · ${won(r.diff_amt)}` : ""}` : "", bl.length ? `안 적음 ${bl.length}품목(${bl.map(k => NAME[k]).join(" · ")})${df.length ? "" : " — 적은 품목은 같음"}` : ""].filter(Boolean).join(" · ")}</span>`; };
    const row = d => {
      const o = opsOf(c.snaps, d), r = L[d], p = priceOn(c.hist, d);
      const exp = o && p ? K3.reduce((s, k) => s + o[k] * N(p[k]), 0) : null;
      const res = !r ? `<span class="sub">아직 안 적음</span>` : !r.diff_qty ? "" : resOf(r);
      return `<tr data-lwday="${esc(d)}"><th scope="row" data-noi18n>${esc(d.slice(5))}</th>
        <td data-noi18n>${o ? K3.map(k => o[k]).join(" / ") : `<span class="sub">자료 없음</span>`}</td>
        ${c.can.write ? K3.map(k => `<td><input type="number" inputmode="numeric" min="0" max="9999" id="lwv-${esc(d)}-${k}" aria-label="${esc(d)} 업체 ${NAME[k]}" value="${esc(val(`lwv-${d}-${k}`, r && r.vendor ? r.vendor[k] : null))}"></td>`).join("") : `<td data-noi18n>${r && r.vendor ? K3.map(k => r.vendor[k] == null ? "·" : r.vendor[k]).join(" / ") : "—"}</td>`}
        <td data-noi18n>${won(exp)}</td><td>${res}${r && r.edits ? ` <span class="sub">고침 ${r.edits}회</span>` : ""}</td>
        ${c.can.write ? `<td><button type="button" class="btn sm" data-lwsave="${esc(d)}"${o ? "" : " disabled"}>저장</button></td>` : ""}</tr>`;
    };
    const ym = today.slice(0, 7), lm = addDays(ym + "-01", -1).slice(0, 7), mr = M[lm];
    const mOps = (() => { let s = 0, n = 0; for (let d = lm + "-01"; d.slice(0, 7) === lm; d = addDays(d, 1)) { const o = opsOf(c.snaps, d), p = priceOn(c.hist, d); if (o && p) { s += K3.reduce((a, k) => a + o[k] * N(p[k]), 0); n++; } } return n ? s : null; })();
    return `<section class="card" id="lwCard"><h2>세탁 대조</h2>
      <p class="sub hint">우리 수 = 룸메이드가 청소 때 센 걷음(하루 마감 기록, 지점 전체). 업체 칸은 명세를 보고 적습니다(미리 채우지 않음). 하루 차이는 참고이고 7일 누적이 기준입니다(회수한 날과 업체가 받은 날이 다를 수 있음).</p>
      ${c.msg ? `<p class="msg" role="status">${esc(c.msg)}</p>` : ""}
      <p class="lwsum"><b>7일 누적 차이</b>(업체 − 우리): <span data-noi18n>${esc(sumTxt)}</span></p>
      ${c.can.write && S7.missing.length ? `<p class="lnwarn" role="status">업체 숫자를 안 적은 날 <b>${S7.missing.length}</b>일(최근 7일) — 명세를 보고 아래 칸에 적습니다.</p>` : ""}
      ${S7.part.length ? `<p class="lnwarn" id="lwPart" role="status">일부 품목만 적은 날 <b>${S7.part.length}</b>일(최근 7일) — ${c.can.write ? "빈 칸을 채웁니다. 명세에 없는 품목은 0을 적습니다." : "모두 적어야 「일치」로 봅니다."}</p>` : ""}
      <p class="lwp">세탁 단가: ${priceTxt}${c.can.price && !c.priceOpen ? ` <button type="button" class="lnk" data-lwprice="1">단가 고치기</button>` : ""}</p>${pf}
      <div class="lntw"><table class="lnt lwt"><thead><tr><th scope="col">날짜</th><th scope="col">우리(${K3.map(k => esc(NAME[k])).join(" / ")})</th>${c.can.write ? K3.map(k => `<th scope="col">업체 ${NAME[k]}</th>`).join("") : `<th scope="col">업체</th>`}<th scope="col">예상 금액</th><th scope="col">결과</th>${c.can.write ? `<th scope="col"></th>` : ""}</tr></thead><tbody>${days.map(row).join("")}</tbody></table></div>
      <div class="lwmon"><p><b>지난달(${esc(lm)}) 월 합계</b> — 업체가 월 합계 금액만 줄 때: 우리 예상 <b data-noi18n>${won(mOps)}</b>${mr ? ` · 업체 <b data-noi18n>${won(mr.vendor_amt)}</b> · 차이(업체 − 우리) <b data-noi18n>${won(mOps == null ? null : mr.vendor_amt - mOps)}</b>${mr.edits ? ` <span class="sub">고침 ${mr.edits}회</span>` : ""}` : ""}</p>
        ${c.can.write ? `<div class="acts"><label class="tw">업체 청구 금액(원)<input type="number" inputmode="numeric" min="0" id="lwm-amt" value="${esc(val("lwm-amt", mr ? mr.vendor_amt : null))}"></label><button type="button" class="btn sm" data-lwmon="${esc(lm)}">월 합계 저장</button></div>` : ""}</div>
    </section>`;
  }
  // CSV(결정 85 · 86): 판 한 줄 = 한 판(고친 판도 모두 — 근거로 낼 수 있게). 메모 칸은 내보내지 않는다
  //   2026-12-14 8품목: 품목마다 우리 · 업체 · 단가 · 차이 칸. 예전 판의 침구 세트(bed)는 "예전 침구 세트" 칸에
  const CSV_COLS = [{ k: "period", h: "날짜/달" }, { k: "rev", h: "판", num: true }]
    .concat(K3.map(k => ({ k: "o_" + k, h: "우리 " + NAME[k], num: true })), [{ k: "o_bed", h: "우리 예전 침구 세트", num: true }])
    .concat(K3.map(k => ({ k: "v_" + k, h: "업체 " + NAME[k], num: true })), [{ k: "vAmt", h: "업체 청구 금액", num: true }])
    .concat(K3.map(k => ({ k: "p_" + k, h: "단가 " + NAME[k], num: true })), [{ k: "opsAmt", h: "우리 예상 금액", num: true }, { k: "diffAmt", h: "차이 금액", num: true }])
    .concat(K3.map(k => ({ k: "d_" + k, h: "차이 " + NAME[k], num: true })), [{ k: "writer", h: "적은 사람" }, { k: "at", h: "저장 시각" }]);
  function csvRows(rows, from, to) {
    const v = x => (x == null ? "" : x), at = t => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
    return (rows || []).filter(r => (r.period.length === 7 ? r.period >= from.slice(0, 7) && r.period <= to.slice(0, 7) : r.period >= from && r.period <= to))
      .sort((a, b) => (a.period < b.period ? -1 : a.period > b.period ? 1 : a.rev - b.rev))
      .map(r => { const o = r.ops || {}, vd = r.vendor || {}, p = r.price || {}, d = r.diff_qty || {}, x = { period: r.period, rev: r.rev, o_bed: v(o.bed), vAmt: v(r.vendor_amt), opsAmt: v(r.ops_amt), diffAmt: v(r.diff_amt), writer: r.by_name || "", at: r.at ? at(r.at) : "" };
        K3.forEach(k => { x["o_" + k] = v(o[k]); x["v_" + k] = v(vd[k]); x["p_" + k] = v(p[k]); x["d_" + k] = v(d[k]); });
        return x; });
  }
  OPS.Laundry = { CSV_COLS, csvRows, K3, NAME, compute, priceOn, opsOf, latest, sumDays, blank, api, card, addDays };
})(typeof window !== "undefined" ? window : globalThis);
