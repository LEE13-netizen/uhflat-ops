/* 정산 「플랫폼별 금액」 표 — 일일 · 월 정산이 같이 쓴다(2026-12-21 대표 지시, 세로 표 = 대표 답 "세로 표로 진행").
   대표 원문: "일정산은 이미 연동이니까 자료를 안넣어도 매일 각 플랫폼별로 금액 정렬 되어야 하고 + 플랫폼 자료 넣으면 바로 옆에 금액 들어가서
   바로 대조할수있게 여기서 발생되는 특이사항을 아래로 뻗어나가야하는데" / "월정산은 그럼 일자별 금액 플랫하게 나와주고 최종 월 금액이 플랫폼별로 얼만지 나오고"
   - 계산은 하지 않는다: 예약표 쪽은 연동 자료(settle_sheet_month nights)를 더하기만, 플랫폼 파일 쪽 · 차이 · 불일치는 엔진(recon.js) 결과를 그대로 받는다.
   - 줄 = 플랫폼 하나: 플랫폼 · 예약 수 · 예약표 금액 · 플랫폼 파일 금액 · 차이 · 상태. 불일치 줄은 그 플랫폼 줄 바로 아래로 펼친다(이 함수는 플랫폼 줄만 그림).
   - 손님 이름 · 연락처 · 예약번호는 다루지 않는다(금액 · 건수만). */
(function (G) {
  "use strict";
  // 플랫폼 정산 파일이 원래 없는 결제(엔진 MM_NON_PLATFORM "VIP" · "현장결제" + 예약표의 비플랫폼 줄) — 「대조 파일 없음」으로만 보인다
  const NONPLAT = new Set(["VIP", "현장결제", "워크인·소유주 등", "기타 결제"]);
  const NOCH = /^(채널 ?미확인|\(채널 없음\)|\(미인식\))$/;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const won = n => (n == null ? "—" : Math.round(n).toLocaleString("ko-KR") + "원");
  const sign = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(Math.round(n)).toLocaleString("ko-KR") + "원";
  const isNonPlat = ch => NONPLAT.has(ch);
  // 2026-12-22 대표 지시 B: 플랫폼 색 · 순서 = 예약표와 같게(한 곳). 기본 = 엔진 PLATFORM_COLORS_DEFAULT(js/settle/recon.js)와 같은 값 · 같은 순서
  //   (예약표 「플랫폼 색상」 칸과 같은 표 — 엔진이 칸 색으로 플랫폼을 가리는 기준). 연동 자료에 시트 색(payload.colors)이 오면 그 값 · 그 순서가 먼저.
  //   시험(settle-sync-test)이 엔진 표와 값 · 순서가 같은지 본다. 글자는 색 위에 쓰지 않는다(색 칸 · 띠만 — 글자 대비는 화면 기본 글자색).
  const PLAT_COLORS = [["네이버", "#6AA84F"], ["에어비앤비", "#B6D7A8"], ["야놀자", "#FFFF00"], ["여기어때", "#EAD1DC"], ["아고다", "#EA9999"], ["익스피디아", "#F6B26B"],
    ["부킹닷컴", "#6D9EEB"], ["트립닷컴", "#45818E"], ["스테이션", "#00FFFF"], ["링크페이", "#00FFFF"], ["디다트래블", "#8E7CC3"], ["다다트래블", "#8E7CC3"], ["트립토파즈", "#B45F06"],
    ["쿠팡", "#980000"], ["현장결제", "#999999"], ["소유주", "#A64D79"], ["B2B", "#9900FF"], ["VIP", "#00FF00"], ["기타비용", "#4A86E8"]];
  const ALIAS = { "기타 결제": "기타비용", "워크인·소유주 등": "소유주", "FLAT 자체예약": "스테이션" };   // 2026-12-27 대표 물음 "플랫 자체예약 = 스테이션이 맞는건지": 파일 이름(플랫 자체예약 · 공홈)과 예약표 이름(스테이션)이 달라 색 · 순서 · 이름이 빠져 있었음
  // 화면에 보이는 플랫폼 이름(계산 · 저장 열쇠는 그대로)
  const label = ch => (ch === "FLAT 자체예약" ? "스테이션(플랫 자체예약)" : ch);
  let order = PLAT_COLORS.map(x => x[0]), color = Object.fromEntries(PLAT_COLORS);
  // 연동 자료의 시트 색(있으면): { 플랫폼: "#RRGGBB" } — 시트에 적힌 순서로 앞에, 시트에 없는 기본 플랫폼은 그 뒤 기본 순서
  function useSheetColors(obj) {
    if (!obj || typeof obj !== "object") return false;
    const ks = Object.keys(obj).filter(k => /^#?[0-9A-F]{6}$/i.test(String(obj[k])));
    if (!ks.length) return false;
    order = ks.concat(PLAT_COLORS.map(x => x[0]).filter(k => !ks.includes(k)));
    color = Object.assign(Object.fromEntries(PLAT_COLORS), Object.fromEntries(ks.map(k => [k, "#" + String(obj[k]).replace("#", "").toUpperCase()])));
    return true;
  }
  const nameOf = ch => ALIAS[ch] || ch;
  const colorOf = ch => color[nameOf(ch)] || null;
  const orderOf = ch => { const i = order.indexOf(nameOf(ch)); return i < 0 ? 999 : i; };
  const isNoCh = ch => NOCH.test(ch || "");

  // 예약표 장부의 예약 하나하나 { ad 체크인, ch, a 예약 전체 금액, bld, rooms, tok 가짜 번호 } — 표(sheetByCheckin)와 대조 빠짐 확인(settle/cover.js)이 같은 묶음을 쓴다
  function bookings(parts, from, to, chKey, bld) {
    const K = chKey || (x => x), res = new Map(), B = bld && bld !== "all" ? bld : null;
    (parts || []).forEach(p => (B && p.bld !== B ? [] : p.payload.nights || []).forEach(n => {
      if (n[2] !== "sold") return;
      const ad = String(n[6] || n[0]).slice(0, 10); if ((from && ad < from) || (to && ad > to)) return;
      const ch0 = String(n[4] || "").trim(), ch = isNoCh(ch0) || !ch0 ? "채널 미확인" : K(ch0);
      const key = (n[8] ? "t" + n[8] : "r" + n[1] + "|" + ad) + "|" + ad;
      const g = res.get(key) || { ad, ch, a: 0, bld: p.bld, rooms: [], tok: n[8] || "" }, rm = String(n[1]); g.a += Number(n[3]) || 0; if (!g.rooms.includes(rm)) g.rooms.push(rm); res.set(key, g);
    }));
    return [...res.values()];
  }
  // C13(재검수 ③): 금액이 적혔는데 플랫폼 색도 메모도 없어 매출로 읽지 않는 칸 — 합계에는 넣지 않고(계산 기준 그대로) 따로 보인다. by = "ci" 체크인 날짜(일일) | "night" 밤(월)
  function unsorted(parts, inR, bld, by) {
    const g = new Map();
    (parts || []).forEach(p => (bld && bld !== "all" && p.bld !== bld ? [] : p.payload.nights || []).forEach(n => { const a = Number(n[3]) || 0, ad = String(n[6] || n[0]).slice(0, 10); const txt = n[2] === "txt"; if (!(txt || n[2] === "hb" && a) || !inR(by === "ci" ? ad : String(n[0]).slice(0, 10))) return;
      const k = n[1] + "|" + ad, e = g.get(k) || { room: String(n[1]), d: ad, a: 0 }; e.a += a; if (txt) e.txt = true; g.set(k, e); }));
    const list = [...g.values()].sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : x.room - y.room));
    const T = list.filter(e => e.txt), N = list.filter(e => !e.txt);   // F6: 글자로 적힌 금액은 얼마인지 모르므로 따로 센다
    return { n: N.length, a: N.reduce((s, e) => s + e.a, 0), t: T.length, list };
  }
  // 옛 구글 스크립트가 보낸 묶음(확인 표시 txtok 없음) · 예약표 파일을 직접 올린 때(parts = null)는 글자 금액을 찾지 못한다 → 판정 아래 한 줄
  function textNote(parts, yms) {
    const M = new Set(yms || []), P = parts && parts.filter(p => (!M.size || M.has(p.ym)) && (p.payload.cells || []).length);
    if (P && !P.some(p => !(p.payload.nights || []).some(n => n[2] === "txtok"))) return "";
    return `<div class="note">글자로 적힌 금액은 아직 확인하지 못함 — 예약표 금액이 숫자가 아니라 글자로 적힌 칸은 합계에서 빠져도 알 수 없습니다${P ? " · 구글 스크립트(Settle.gs · Code.gs)를 새로 붙여 넣으면 확인합니다" : ""}</div>`;
  }
  const roomTxt = r => { const n = Number(r); return n >= 3000 ? "신관 " + String(n).slice(1) : "본관 " + r; };
  function unsortedHtml(U) {
    if (!U || !(U.n || U.t)) return "";
    const at = e => `${+e.d.slice(5, 7)}/${+e.d.slice(8)} ${roomTxt(e.room)}`, N = U.list.filter(e => !e.txt), T = U.list.filter(e => e.txt);
    return (T.length ? `<li class="av-grp pl-none"><span><b>글자로 적힌 금액</b> ${T.length}칸</span><span class="sub">숫자가 아니라 글자라서 위 합계에 들어가지 않았습니다 → 예약표 칸을 숫자로 고치면 들어갑니다 · ${esc(T.slice(0, 10).map(at).join(" · "))}${T.length > 10 ? ` 외 ${T.length - 10}칸` : ""}</span></li>` : "") + (!N.length ? "" : `<li class="av-grp pl-none"><span><b>구분 없는 금액</b> ${U.n}칸 · ${won(U.a)}</span><span class="sub">플랫폼 색도 메모도 없어 위 합계에 넣지 않았습니다 → 예약표에 색이나 메모를 넣으면 들어갑니다 · ${esc(N.slice(0, 10).map(e => `${at(e)} ${won(e.a)}`).join(" · "))}${U.n > 10 ? ` 외 ${U.n - 10}칸` : ""}</span></li>`);
  }

  // 예약표 연동 자료 → 체크인 날짜 × 플랫폼 { sheet(원), n_all(예약 수) } — 일일 정산의 "파일 올리기 전" 표
  //   한 예약의 금액 = 그 예약 밤들의 칸 금액 합(엔진 일일 대조의 예약표 금액과 같은 기준: 체크인 날짜에 예약 전체 금액)
  //   chKey: 플랫폼 이름 맞추기(엔진 findChannelDef) — 없으면 그대로
  //   bld(결정 442): "all"(기본) | "main" | "annex" — 그 동 묶음만, 기타 결제는 SettleBld.misc(동별 장부 칸)
  function sheetByCheckin(parts, from, to, chKey, bld) {
    return tally(bookings(parts, from, to, chKey, bld), parts, from, to, bld);
  }
  // 예약 묶음 list + 기타 결제 → 날짜 × 플랫폼
  function tally(list, parts, from, to, bld) {
    const out = {}, B = bld && bld !== "all" ? bld : null;
    list.forEach(g => { const o = out[g.ad] || (out[g.ad] = {}), e = o[g.ch] || (o[g.ch] = { sheet: 0, platform: 0, n_all: 0, n_ok: 0, n_bad: 0 }); e.sheet += g.a; e.n_all++; if (!g.a && isNoCh(g.ch)) e.n_zero = (e.n_zero || 0) + 1; });   // n_zero = 0원 · 플랫폼 모름(「점검」 메모만 있는 칸, F9)
    const inR = d => !((from && d < from) || (to && d > to));
    const mis = G.SettleBld ? G.SettleBld.misc(parts, inR)[B || "all"] : null;
    if (mis) Object.keys(mis).forEach(d => { const a = mis[d]; if (!a) return; const o = out[d] || (out[d] = {}), e = o["기타 결제"] || (o["기타 결제"] = { sheet: 0, platform: 0, n_all: 0, n_ok: 0, n_bad: 0 }); e.sheet += a; e.n_all++; });
    else (parts || []).forEach(p => { if (p.bld !== "main") return; (p.payload.misc || []).forEach(m => {
      const d = String(m[0]).slice(0, 10), a = Number(m[1]) || 0; if (!a || !inR(d)) return;
      const o = out[d] || (out[d] = {}), e = o["기타 결제"] || (o["기타 결제"] = { sheet: 0, platform: 0, n_all: 0, n_ok: 0, n_bad: 0 }); e.sheet += a; e.n_all++;
    }); });
    return out;
  }

  // byDate({날짜: {플랫폼: {...}}}) 중 dates만 더해 플랫폼 줄로. fileChs = 파일을 올린 플랫폼(null = 아직 파일 없음)
  function rows(byDate, dates, fileChs) {
    const acc = {};
    dates.forEach(d => Object.entries(byDate[d] || {}).forEach(([ch, e]) => {
      const a = acc[ch] || (acc[ch] = { ch, sheet: 0, platform: 0, n_all: 0, n_ok: 0, n_bad: 0, n_lack: 0 });
      a.sheet += e.sheet || 0; a.n_lack += e.n_lack || 0; a.n_prev = (a.n_prev || 0) + (e.n_prev || 0); a.platform += e.platform || 0; a.n_all += e.n_all || 0; a.n_ok += e.n_ok || 0; a.n_bad += e.n_bad || 0;
    }));
    const has = fileChs ? new Set(fileChs) : null;
    const list = Object.values(acc).map(a => {
      a.file = !!(has && (has.has(a.ch) || a.platform));
      a.state = a.n_bad ? "bad" : isNonPlat(a.ch) ? "nonplat" : isNoCh(a.ch) || a.ch === "채널 미확인" ? "noch" : !has ? "wait" : !a.file ? "nofile" : a.n_lack ? "lack" : "ok";   // lack = 대조 못 한 예약이 남음(맞음 아님)
      a.diff = a.file ? a.sheet - a.platform : null;
      a.lackS = has && !a.file ? a.sheet : 0; a.lackP = 0;   // 파일이 없는 플랫폼 = 모두 「대조 못 함」, 파일이 있으면 풀이를 붙일 때 나눔(settle/flat.js split)
      return a;
    });
    const rank = a => (a.state === "nonplat" ? 2 : a.state === "noch" ? 1 : 0);
    return list.sort((x, y) => rank(x) - rank(y) || orderOf(x.ch) - orderOf(y.ch) || (x.ch < y.ch ? -1 : 1));   // B: 예약표 플랫폼 순서로 고정(금액 순 아님 — 날마다 같은 자리)
  }

  const STATE = { ok: ["ok", "✓ 맞음"], wait: ["n", "파일 전"], nofile: ["n", "파일 없음"], nonplat: ["n", "대조 파일 없음"], noch: ["w", "채널 모름"], nomethod: ["n", "대조 방법 없음"] };
  // 머리 · 플랫폼 줄 · 합계 줄(<li>) — 예약 줄은 부르는 쪽이 플랫폼 줄 뒤에 붙인다(after(row) → html). 처음에는 접혀 있고 줄을 누르면 펼침(settle/flat.js)
  //   파일을 올린 뒤(w)에는 「대조 못 함 · 대조한 예약표」 칸이 더 생긴다: 예약표 = 대조 못 함 + 대조한 예약표, 차이 = 대조한 예약표 − 플랫폼 파일
  const F = () => G.SettleFlat;
  const soft = a => a.state === "bad" && !!a.gr && !a.gr[0] && !a.gr[1] && a.gr[2] > 0;   // 확인할 예약이 모두 「금액은 맞음 · 예약표 고칠 것」 = 주황
  function stateOf(a) { return a.state === "direct" ? ["w", `직접 확인 ${a.dx}건`] : a.state === "directok" ? ["ok", `✓ 직접 확인함 ${a.dx}건`] : a.state === "rest" ? ["w", "설명 안 됨"] : soft(a) ? ["w", `금액은 맞음 · 고칠 것 ${a.gr[2]}건` + (a.n_lack ? ` · 못 함 ${a.n_lack}` : "")] : a.state === "bad" ? ["h", `⚠ 확인 ${a.n_bad}건` + (a.n_lack ? ` · 못 함 ${a.n_lack}` : "")] : a.state === "lack" ? a.n_prev && a.n_prev >= a.n_lack ? ["ok", `지난달부터 묵음 ${a.n_prev}건 — 월 정산에서`] : ["w", `대조 못 함 ${a.n_lack}건`] : STATE[a.state]; }
  const stateText = a => stateOf(a)[1] + (a.gr && a.state === "bad" && !soft(a) ? `(${F().nText(a.gr)})` : "") + (a.tag ? " · " + a.tag : "") + (a.wtx ? " · " + a.wtx : "");
  const Q = `<span class="q">—</span>`, W = w => (w ? " pl-w" : "");
  function head(u, w) { return `<li class="av-grp pl-h${W(w)}" aria-hidden="true"><span>플랫폼</span><span>${u === "박" ? "박수" : "예약"}</span><span>예약표</span>${w ? "<span>대조 못 함</span><span>대조한 예약표</span>" : ""}<span>플랫폼 파일</span><span>차이</span><span>상태</span></li>`; }
  const dTxt = d => (Math.round(d) ? `<span class="x">${sign(d)}</span>` : "0원");
  const jTxt = v => (Math.round(v || 0) ? `<span class="q pl-lp">다른 칸 몫 ${sign(-v)}</span>` : "");   // 다른 날(달) 칸 · 다른 색 칸에 적힌 몫을 모은 금액
  const lTxt = (l, p) => (Math.round(l) || !Math.round(p || 0) ? (Math.round(l) ? won(l) : Q) : "") + (Math.round(p || 0) ? `<span class="q pl-lp">파일 ${won(p)}</span>` : "");
  function line(a, u, w, tg) {
    const s = stateOf(a), file = a.file ? won(F().plat(a)) : Q, diff = a.diff == null ? Q : dTxt(a.diff);
    const c = colorOf(a.ch), sw = c ? `<i class="pl-sw" style="background:${c}" aria-hidden="true"></i>` : `<i class="pl-sw pl-sw0" aria-hidden="true"></i>`;
    const gr = a.gr && a.state === "bad" && !soft(a) ? F().nText(a.gr) : "";
    return `<li class="av-grp pl-r pl-${soft(a) ? "soft" : a.state}${W(w)}${tg ? " pl-has" : ""}${Math.round(a.lackS || 0) || Math.round(a.lackP || 0) ? "" : " pl-z"}" data-ch="${esc(a.ch)}"${c ? ` style="--pl-c:${c}"` : ""}><span class="pc">${sw}${tg || esc(label(a.ch))}</span><span class="pn">${a.n_all}${u || "건"}</span><span class="ps" data-k="예약표">${won(a.sheet)}</span>${w ? `<span class="pl" data-k="대조 못 함">${lTxt(a.lackS || 0, a.lackP)}</span><span class="pm" data-k="대조한 예약표">${a.file ? won(F().cmp(a)) + jTxt(a.adj) : Q + (Math.round(a.adj || 0) ? `<span class="q pl-lp">다른 줄에서 대조 ${won(a.adj)}</span>` : "")}</span>` : ""}<span class="pp" data-k="플랫폼 파일">${file}</span><span class="pd" data-k="차이">${diff}</span><span class="pst"><span class="av-dot ${s[0]}"></span>${esc(s[1])}${gr ? `<span class="pl-gr">${esc(gr)}</span>` : ""}${a.wtx ? `<span class="pl-gr pl-w3">${esc(a.wtx)}</span>` : ""}${a.tag ? `<span class="pl-tag">${esc(a.tag)}</span>` : ""}</span></li>`;
  }
  function foot(list, ids, label, u, w, btn) {
    const S = F().sum(list), i = ids || {};   // 차이 합 = 줄마다 차이(대조한 것끼리)
    return `<li class="av-grp pl-r pl-t${W(w)}"><span class="pc">${esc(label || "합계")}</span><span class="pn">${S.n}${u || "건"}</span><span class="ps" data-k="예약표"${i.s ? ` id="${i.s}"` : ""}>${won(S.sheet)}</span>${w ? `<span class="pl" data-k="대조 못 함">${lTxt(S.lack, S.lackP)}</span><span class="pm" data-k="대조한 예약표">${won(S.cmp)}${jTxt(S.adj)}</span>` : ""}<span class="pp" data-k="플랫폼 파일"${i.p ? ` id="${i.p}"` : ""}>${S.file ? won(S.plat) : Q}</span><span class="pd" data-k="차이">${S.file ? dTxt(S.diff) : Q}</span><span class="pst">${btn}${S.file && Math.round(S.non) ? `<span class="pl-gr">대조 못 함 중 ${won(S.non)}은 파일이 원래 없는 결제</span>` : ""}</span></li>`;
  }
  // opts: ids · total(합계 이름) · unit · key(펼침을 기억할 자리) · open(처음부터 펼침)
  function html(list, after, opts) {
    const o = opts || {}, key = o.key || "x", w = list.some(a => a.file); let any = false;
    const body = list.map(a => {
      const sub = after ? after(a) : "", op = !!sub && F().isOpen(key, a.ch, o.open || /class="pl-sub dx/.test(sub) && !a.n_bad); if (sub) any = true;   // 직접 확인할 예약은 누를 단추가 거기 있으므로 처음부터 보임
      return line(a, o.unit, w, sub ? F().tgl(key, a.ch, op, esc(label(a.ch))) : "") + F().wrap(sub, a.ch, op);
    }).join("");
    const all = F().isOpen(key, "*", o.open);
    return head(o.unit, w) + body + foot(list, o.ids, o.total, o.unit, w, any ? `<button type="button" class="btn" data-tga="${esc(key)}" aria-expanded="${all}">${all ? "모두 접기" : "모두 펼치기"}</button>` : "");
  }

  // 연동 묶음(parts)에서 시트 색을 찾아 쓴다(본관 묶음 payload.colors — Settle.gs). 없으면 기본 표 그대로
  function colorsFrom(parts) { const p = (parts || []).find(x => x.bld === "main" && x.payload && x.payload.colors); return p ? useSheetColors(p.payload.colors) : false; }
  G.SettleLedger = { textNote, bookings, tally, unsorted, unsortedHtml, roomTxt, sheetByCheckin, rows, html, stateText, isNonPlat, isNoCh, won, sign, NONPLAT, PLAT_COLORS, label, colorOf, orderOf, useSheetColors, colorsFrom };
})(typeof window !== "undefined" ? window : globalThis);
