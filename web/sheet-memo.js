/* 2026-12-29 대표 결정 596(원문 "그리고 청소표 메모도 ops로 연동가능하게 반영해줄래 ?"): 구글 청소표 메모 글을 화면에 보인다(DB 규칙 0118 clean_sheet_memo).
   보는 날짜 것만 읽는다. 그날 청소표 반영 시각(roomDays.src.clean.at)이 바뀌면 다시 읽어 새로고침 없이 바뀐다. 읽기만 — 업무 · 인수인계 · CSV · 이 기기 저장에 넣지 않는다.
   표가 아직 없거나(0118 전) 못 읽으면 예전 화면 그대로. 사람이 쓴 글이라 번역하지 않는다(data-noi18n). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const SM = { C: new Map(), read: null, on: null, ok: false };   // read = 시험에서 바꿔 끼움 · on = 도착하면 부름(app.js가 넣음)
  const RETRY = 60e3, TTL = 10 * 60e3;
  const read = d => SM.read ? SM.read(d) : OPS.SB && OPS.SB.from ? OPS.SB.from("clean_sheet_memo").select("room_id, txt").eq("date", d).then(({ data, error }) => { if (error) throw error; return data; }) : null;
  SM.want = (d, stamp) => {
    if (!d) return; const c = SM.C.get(d), now = Date.now();
    if (c && (c.busy || (c.err ? now - c.at < RETRY : c.stamp === stamp && now - c.at < TTL))) return;
    let p; try { p = read(d); } catch (e) { p = Promise.reject(e); } if (!p) return;
    const e = { at: now, stamp, busy: true, m: c ? c.m : {} }; SM.C.set(d, e);
    Promise.resolve(p).then(L => { const m = {}; (L || []).forEach(x => { if (x && x.txt) m[x.room_id] = String(x.txt); }); const chg = JSON.stringify(m) !== JSON.stringify(e.m); e.m = m; SM.ok = true; return chg; }, () => { e.err = true; return false; })
      .then(chg => { e.busy = false; e.at = Date.now(); if (chg && SM.on) SM.on(d); });
    if (SM.C.size > 8) SM.C.delete(SM.C.keys().next().value);
  };
  SM.of = (d, id) => { const c = SM.C.get(d); return (c && c.m[id]) || ""; };
  // 같은 글은 한 번만: OPS 메모 · 고정 메모 · 요청 글(others)에 이미 있는 줄은 뺀다. 「★고정메모★」 머리만 남으면 그것도 뺀다
  const norm = s => String(s || "").replace(/[\s·,.~\-*★☆※()[\]]+/g, "").toLowerCase();
  SM.strip = (t, others) => {
    if (!t) return ""; const has = new Set([].concat(...(others || []).map(o => String(o || "").split("\n").concat(String(o || "")))).map(norm).filter(Boolean));
    if (!has.size) return t; if (has.has(norm(t))) return "";
    const L = t.split("\n"), K = L.filter(l => !norm(l) || !has.has(norm(l)));
    return K.every(l => !norm(l) || /^고정(메모)?$/.test(norm(l))) ? "" : K.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const long = (t, n) => t.length > n || t.split("\n").length > 2;
  // 영어 화면에서만 원문 아래 한 줄(web/ui-b.css가 html[lang=en]일 때만 보임 — 말을 바꿔도 다시 그릴 필요 없음). 표는 web/memo-words.js
  SM.enLine = t => { const E = OPS.MemoWords && OPS.MemoWords.en(t); if (!E) return ""; const m = E.more ? `<i>${E.en ? "+ more in Korean" : "Korean note — ask if unsure"}</i>` : ""; return `<span class="shmen" lang="en" data-noi18n>${esc(E.en)}${E.en && m ? " " : ""}${m}</span>`; };
  // t = 보일 글, o = { id, open, full(접지 않음), n(접는 글자 수), cls }
  SM.html = (t, o) => {
    if (!t) return ""; const fold = !o.full && long(t, o.n || 40), open = !fold || !!o.open;
    const in1 = `<b class="shmt">청소표</b><span class="shmx" data-noi18n>${esc(open ? t : t.replace(/\s*\n\s*/g, " · "))}</span>`, en = SM.enLine(t);
    return fold ? `<button type="button" class="shm ${o.cls || ""}${open ? " open" : ""}" data-shm="${esc(o.id)}" aria-expanded="${open}">${in1}<span class="shmb">${open ? "접기 ▴" : "펼치기 ▾"}</span>${en}</button>` : `<span class="shm ${o.cls || ""} open">${in1}${en}</span>`;
  };
  OPS.SheetMemo = SM;
})(typeof window !== "undefined" ? window : globalThis);
