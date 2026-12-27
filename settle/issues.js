/* 정산 특이사항 되읽기(2026-12-22 대표 지시, Ops 11기 전달) — 일일 · 월 화면이 저장한 특이사항(settle_issues)을 다시 보인다.
   읽는 범위 = 서버 규칙 그대로(0033 · 0036 · 0043: daily = 결과 등급, month = 상세 등급, 발생일 달 = period). 새 저장 · 새 칸 없음.
   손님 정보: 객실 · 예약번호 뒤 4자리만(저장 때와 같음). 원인 · 조치 글은 저장된 그대로(서버가 긴 숫자를 이미 거절). */
(function (G) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const yms = dates => [...new Set((dates || []).filter(Boolean).map(d => String(d).slice(0, 7)))].sort();
  // 줄 맞춤 열쇠 — 저장 때(index.html · month.html putIssue)와 같은 꼴: 객실 글자 그대로 · 예약번호 영숫자 끝 4자리
  const roomKey = r => /^[0-9A-Za-z가-힣 \-]{1,20}$/.test(String(r || "")) ? String(r) : "";
  const last4 = no => String(no || "").replace(/[^A-Za-z0-9]/g, "").slice(-4);
  const key = (date, room, l4) => [String(date || ""), roomKey(room), String(l4 || "")].join("|");
  // 「잘못 적음」 줄은 어느 예약과도 맞지 않는 열쇠(settle/notes.js) — 줄 아래 「적음」 · 직접 확인 · 확인 남음 계산에서 함께 빠진다
  const keyOf = x => G.SettleNotes && G.SettleNotes.isOff(x) ? "off|" + x.id : key(x.occurred_on, x.room, x.res_last4);
  // 불러오기: 고른 날짜들의 달을 읽어 kinds만 · 날짜 순 · 적은 사람 이름
  async function load(S, dates, kinds) {
    if (!S || !S.api || S.mode === "nologin") return { rows: [], names: {}, err: null };
    try {
      const parts = await Promise.all(yms(dates).map(m => S.api.listIssues(m)));
      const rows = [].concat(...parts).filter(x => !kinds || kinds.includes(x.kind))
        .sort((a, b) => (a.occurred_on < b.occurred_on ? -1 : a.occurred_on > b.occurred_on ? 1 : String(a.created_at || "") < String(b.created_at || "") ? -1 : 1));
      const names = S.api.names ? await S.api.names([].concat(...rows.map(x => [x.created_by, x.updated_by]))).catch(() => ({})) : {};
      return { rows, names, err: null };
    } catch (e) { return { rows: [], names: {}, err: e }; }
  }
  const nameOf = (u, names, me) => u && me && me.uid === u ? "나" : u === "local" ? "이 기기" : names[u] || "직원", whoOf = (x, names, me) => nameOf(x.created_by, names, me);
  const whenOf = x => atOf(x.created_at), atOf = v => { const t = Date.parse(v || ""); if (!isFinite(t)) return ""; const k = new Date(t + 9 * 3600e3).toISOString(); return k.slice(5, 10).replace("-", "/") + " " + k.slice(11, 16); };
  // 특이사항 한 줄에 넣을 것(적은 사람 · 때 · [잘못 적음]을 누른 사람 · 때 · 누를 수 있나) — 일일 · 월이 같음
  const rowOpt = (x, names, me, o) => Object.assign({ who: whoOf(x, names, me), when: whenOf(x), offWho: nameOf(x.updated_by, names, me), offWhen: atOf(x.updated_at), can: G.SettleNotes.canOff(x, me) }, o);
  const KIND = { daily: "일일", month: "월" };
  // 한 줄: 「적음」 · 누가 · 언제 · 원인 · 조치(opts.where = 날짜 · 객실 · 뒤 4자리도 앞에)
  const causeOf = x => { const p = G.SettleNotes ? G.SettleNotes.parse(x) : {}; return p.type ? `<b>${esc(p.type)}</b> · ${esc(p.text)}` : "원인: " + esc(x.cause); };   // 저장용 앞머리([유형|플랫폼])는 보이지 않게
  function line(x, names, me, opts) {
    const o = opts || {};
    const where = o.where ? `<b>${esc(String(x.occurred_on).slice(5).replace("-", "/"))}</b>${x.room ? " · " + esc(x.room) : ""}${x.res_last4 ? " · …" + esc(x.res_last4) : ""}${o.kind && KIND[x.kind] ? ` · <span class="sub">${KIND[x.kind]}</span>` : ""} · ` : "";
    return `<div class="is-line"><span class="is-tag">적음</span>${where}<span class="sub">${esc(whoOf(x, names, me))}${whenOf(x) ? " · " + esc(whenOf(x)) : ""}</span><br>${causeOf(x)}${x.action ? `<br><span class="sub">조치: ${esc(x.action)}</span>` : ""}</div>`;
  }
  // 줄별 묶음: 열쇠 → [특이사항]
  function byKey(rows) { const m = new Map(); (rows || []).forEach(x => { const k = keyOf(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; }
  // 다시 그리기 전후로 열어 둔 [특이사항] 양식 · 적던 글 · 펼친 근거를 지킨다(#774 검토 ②) — 같은 결과(tok)일 때만 되살림
  function snap(el, tok) {
    const forms = [], open = [];
    if (el) el.querySelectorAll("li[data-i]").forEach(li => {
      const i = li.dataset.i, f = li.querySelector("form");
      if (f) forms.push({ i, v: [...f.querySelectorAll("textarea")].map(t => t.value) });
      li.querySelectorAll("details").forEach((d, k) => { if (d.open) open.push(i + ":" + k); });
    });
    return { tok, forms, open };
  }
  function restore(el, S, tok) {
    if (!el || !S || S.tok !== tok) return;
    S.open.forEach(x => { const [i, k] = x.split(":"); const li = el.querySelector(`li[data-i="${i}"]`), d = li && li.querySelectorAll("details")[+k]; if (d) d.open = true; });
    S.forms.forEach(({ i, v }) => {
      const li = el.querySelector(`li[data-i="${i}"]`), b = li && li.querySelector("button[data-issue]"); if (!b) return;
      if (!li.querySelector("form")) b.click();   // 양식을 여는 처리는 누르는 즉시(기다림 없음) 끝난다
      const ts = li.querySelectorAll("form textarea"); v.forEach((x, k) => { if (ts[k]) ts[k].value = x; });
    });
  }
  // 오류 줄 + [다시 불러오기](자동으로 다시 부르지 않음 — #774 검토 ①)
  const errLine = e => `<p class="failed">! 적은 특이사항을 불러오지 못했습니다 — ${esc((e && e.message) || e)} <button type="button" class="btn" data-iss-retry>다시 불러오기</button></p>`;
  G.SettleIssues = { rowOpt, load, line, key, keyOf, byKey, last4, roomKey, yms, esc, snap, restore, errLine, who: whoOf, when: whenOf };
})(typeof window !== "undefined" ? window : globalThis);
