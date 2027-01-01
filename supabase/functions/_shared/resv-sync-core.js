/* 구글 예약표 자동 연동(DB 규칙 0045) — 서버 함수 gsheet-resv의 판단 부분(구글 · DB 호출 없음, Node 시험 가능).
   설계: docs/구글연동-예약표-설계.md 10 · 11장. 대표 결정 91 = 나: 메모는 스크립트가 해석하고 결과만 온다(원문 없음).
   1) 계획: 스크립트가 읽을 것(파일 검색식 · 머리 칸 이름 · 날짜 범위 · 받을 필드)
   2) 파일 고르기: 이름 "NN. YYYY … 예약표"(사본 제외), 올해 것 하나. 해가 바뀔 때(12/20 ~ 2월 말)는 앞 해 파일 + 새해 파일(mergeYears). 지금은 BOOK_YEAR가 켜져 있어 2026년 파일 하나만(결정 624)
   3) 받은 결과 검사(clean): 정한 칸 · 정한 모양만 남기고 나머지는 버림(긴 글 · 모르는 칸 = 메모가 섞였을 수 있음 → 거절)
   4) 계산(compute): 파일 올리기 importFiles(예약표만 올린 경우)와 같은 함수 — dayFrom · dayDiff(ERR-029) · masterFrom · spansFrom · guestRows
   값(손님 이름 · 예약번호 · 연락처)은 guests에만 있고 로그로 내보내지 않는다. 오류 글은 종류 코드만. */
(function (G) {
  const KST = 9 * 3600e3;
  const kstDate = ms => new Date(ms + KST).toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const NAME_RE = /^\d+\.\s*(\d{4})\s.*예약표$/, COPY_RE = /사본|복사본|copy/i;
  const nm = v => String(v == null ? "" : v).normalize("NFC").replace(/\s+/g, " ").trim();   // 맥에서 자모가 나뉜 이름 · 앞뒤 빈칸 · 겹친 띄어쓰기를 같은 이름으로(Code.gs nmOf_와 같게)
  const PLAN = {
    head: ["동", "호수", "객실명"],          // 머리 칸은 이 이름의 칸만 받는다(비밀번호 칸 등은 받지 않음)
    win: [-45, 91],                          // 날짜 칸: 오늘 −45일(긴 연박의 시작 칸) ~ +91일(투숙 기간 90일)
    gDays: 7,                                // 예약자 정보: 지금 묵는 손님 + 7일 안에 올 손님(파일 올리기와 같음)
    borders: true,                           // 월 경계 빨간 테두리(userEnteredFormat.borders) 받기
  };
  function fieldsMask(borders) {
    return "sheets(properties(title),merges,basicFilter(filterSpecs,criteria),data(startRow,startColumn,rowMetadata(hiddenByUser),rowData(values(effectiveValue,note" +
      (borders ? ",userEnteredFormat(borders(top(style,color,colorStyle),bottom(style,color,colorStyle)))" : "") + "))))";
  }
  // 테두리만 받는 필드(2026-12-09 시험 실행 32.7MB — 날짜 칸 전체에 테두리를 받으면 측정 11MB의 약 3배). 새 스크립트는 값 · 메모(vmask)와
  //   월 경계 칸(1일 · 말일 열)의 테두리(bmask)를 따로 같이(fetchAll) 받는다. mask(테두리 포함 전체)는 옛 스크립트용으로 그대로 둔다
  const BMASK = "sheets(properties(title),data(startRow,startColumn,rowData(values(userEnteredFormat(borders(top(style,color,colorStyle),bottom(style,color,colorStyle)))))))";
  function plan(nowMs) {
    return { q: "name contains '예약표' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false",
      fields: "files(id,name,modifiedTime)", head: PLAN.head, win: PLAN.win, gDays: PLAN.gDays, borders: PLAN.borders,
      mask: fieldsMask(PLAN.borders), vmask: fieldsMask(false), bmask: PLAN.borders ? BMASK : "", today: kstDate(nowMs) };
  }
  // ---- 해 넘김(재검수 467, 2026-12-23) ----
  // 사실: 2026 예약표 탭의 날짜 줄은 2027-12-31까지 이어져 있고, 새해 파일은 본사가 새해 들어 만든다(2026 파일은 2026-01-12에 생김).
  //   → 새해 파일이 없거나 덜 채워졌어도 앞 해 파일이 계속 원본이다. 12월은 늘 앞 해 파일.
  // season(12/20 ~ 2월 말) = 두 해 파일을 함께 보는 기간. 읽는 날짜가 −45일부터라 2/14까지는 12월 칸이 필요하다
  const inSeason = T => { const m = T.slice(5); return m >= "12-20" || m < "03-01"; };
  // 해 넘김 기준값(여기 한 곳) — 작업 세션이 고른 값, 대표 결정 아님(Ops 11기 판단으로 유지):
  //   STALE_H · STALE_NEW_H = 앞 해 파일이 이만큼(시간) 그대로면 알림(새 파일이 없을 때 · 있을 때) / OWN = 새 파일로 넘어가는 그 달 밤 수 비율 / OWN_MOVED = 앞 해 파일이 멈춘 뒤의 비율
  const HOUR = 3600e3, STALE_H = 24, STALE_NEW_H = 6, OWN = 0.95, OWN_MOVED = 0.5;
  const yearOf = f => +(nm(f.name).match(NAME_RE) || [0, 0])[1];   // 이름이 꼴과 다르면 0
  const slim = f => ({ id: String(f.id).slice(0, 100), name: nm(f.name).slice(0, 100), modifiedTime: String(f.modifiedTime || "").slice(0, 40) });
  // ---- 지금 쓰는 예약표의 해 = 스위치 한 곳(대표 결정 624, 2026-12-31) ----
  //   BOOK_YEAR = 2026: 해가 바뀌어도 2026년 예약표 하나만 읽는다. 새해 예약표는 고르지도 읽지도 않는다(본사가 만든 새해 파일은 멈춰 있고 직원은 앞 해 파일에 계속 적음).
  //   0 = 끔: 아래 해 넘김 규칙(두 해 파일 · 95%)대로 새해 예약표로 넘어간다. 직원이 새해 예약표에 적기 시작해 대표가 말하면 0으로 바꿔 이 함수를 배포한다
  //     — 구글 스크립트(정산 · 청소표 연락처)는 이 값을 답에서 받아 따르므로(Code.gs bookYear_) 다시 붙여 넣지 않는다.
  //   그 해와 다음 해에만 듣는다: 2028년이 되면 잊고 두었더라도 저절로 해 넘김 규칙으로 돌아간다.
  const BOOK_YEAR = 2026;
  const bookOf = (T, book) => { const y = +T.slice(0, 4); return book && (y === book || y === book + 1) ? book : 0; };
  // files = [{id, name, modifiedTime}] → { ok, file, parts: [{ role: "old" | "new", file }], tag, py, warn } | { ok:false, code, msg }
  //   file = 파일 하나만 읽는 스크립트(지금 판)가 읽을 것. parts = 두 해를 함께 읽는 스크립트(data v: 2)가 읽을 것. py = file의 해. warn = 화면에 보일 글(값 없음). hold = 이 해 예약표만 쓰는 중(위 스위치)이면 그 해
  // pin(대표 결정 637 = 가, 2027-01-01) = 마지막으로 읽은 예약표의 구글 파일 번호(sync_state.file_id). 스위치가 켜진 동안 이름보다 번호가 먼저다:
  //   이름이 무엇으로 바뀌어도 같은 파일이면 계속 읽고(pinned), 그 파일이 목록에 없으면 이름이 맞는 다른 파일로 넘어가지 않고 멈춘다(gone — 복사본 · 본사가 만든 새해 파일 · 다른 지점 예약표)
  function pickFile(files, nowMs, book = BOOK_YEAR, pin = "") {
    const T = kstDate(nowMs), y = +T.slice(0, 4), season = inSeason(T), jan = +T.slice(5, 7) <= 2;
    const all = (Array.isArray(files) ? files : []).filter(f => f && f.id && !COPY_RE.test(f.name));
    const c = all.filter(f => NAME_RE.test(nm(f.name)));
    const of = yy => c.filter(f => yearOf(f) === yy);
    const dup = (yy, n) => ({ ok: false, code: "dup", msg: (yy === y ? "올해" : yy + "년") + " 예약표로 보이는 파일이 " + n + "개입니다" });
    const none = { ok: false, code: "nofile", msg: "올해 예약표를 찾지 못했습니다(이름 \"NN. " + y + " … 예약표\")" };
    const one = f => ({ ok: true, file: slim(f), parts: [{ role: "old", file: slim(f) }], tag: String(f.modifiedTime || "").slice(0, 40), py: yearOf(f), warn: [] });
    const hold = bookOf(T, book);
    if (hold && pin) {
      const f = (Array.isArray(files) ? files : []).find(x => x && String(x.id) === String(pin));
      if (!f) return { ok: false, code: "gone", msg: "쓰던 예약표가 보이지 않습니다 — 휴지통에 들어갔는지, 공유가 풀렸는지 확인해 주세요. 다른 파일로 저절로 바꾸지 않았습니다" };
      return Object.assign(one(f), { py: yearOf(f) || hold, hold, pinned: true });
    }
    if (hold) {
      const f = of(hold);
      if (f.length > 1) return dup(hold, f.length);
      if (f.length) return Object.assign(one(f[0]), { hold });
      return hold === y ? none : { ok: false, code: "nofile", msg: hold + "년 예약표를 찾지 못했습니다(이름 \"NN. " + hold + " … 예약표\") — 지금은 " + hold + "년 예약표만 읽습니다" };
    }
    if (!season) {
      const mine = of(y), prev = of(y - 1);
      if (mine.length > 1) return dup(y, mine.length);
      if (mine.length) return one(mine[0]);
      return prev.length === 1 ? one(prev[0]) : none;   // 새해 파일이 아직 없음 — 앞 해 파일의 날짜 줄이 이어지는 동안 계속
    }
    const oy = jan ? y - 1 : y, ny = oy + 1, olds = of(oy);
    let news = of(ny); const warn = [];
    if (olds.length > 1) return dup(oy, olds.length);
    if (news.length > 1 && olds.length) {   // 새 파일이 둘 이상: 앞 해 파일과 이름이 해만 다른 것 하나로, 못 고르면 앞 해 파일로 계속하고 알림
      const same = news.filter(f => nm(f.name) === nm(olds[0].name).replace(String(oy), String(ny)));
      if (same.length === 1) news = same; else { warn.push(ny + "년 예약표로 보이는 파일이 " + news.length + "개라 고르지 못했습니다"); news = []; }
    }
    if (news.length > 1) return dup(ny, news.length);
    if (!olds.length && !news.length) return none;
    if (!olds.length) { const r = one(news[0]); r.parts[0].role = "new"; return r; }
    const r = one(olds[0]);
    if (news.length) {
      r.parts.push({ role: "new", file: slim(news[0]) });
      const nm = String(news[0].modifiedTime || "");
      // 두 파일을 읽을 때의 "바뀜" 표식: 더 늦은 수정 시각 + 새 파일 표시(스크립트를 바꾸거나 새 파일이 생기면 다시 읽게). 40자 안
      r.tag2 = (nm > r.tag ? nm : r.tag).slice(0, 30) + "|" + String(news[0].id).slice(-6);
    } else if (all.some(f => String(f.name || "").indexOf(String(ny)) >= 0 && /예약표/.test(nm(f.name)))) warn.push(ny + "년 예약표로 보이는 파일이 있는데 이름이 정한 꼴(\"NN. " + ny + " … 예약표\")과 달라 읽지 않았습니다");
    r.warn = warn;
    return r;
  }
  // 앞 해 파일로 이어 가는 중인데 그 파일이 오래 안 바뀜 = 본사가 다른 파일로 옮겼을 수 있음 → 조용히 "변경 없음"으로 두지 않고 알린다. 글 또는 ""
  // 쓰던 파일이 낮에 오래 조용함(637) = 직원이 다른 파일에 적기 시작했을 수 있다. 운영 기록(12/11~1/1, 1,152번): 낮(10~23시)에는 70분을 넘게 조용한 적이 없고 밤에는 최대 3시간 50분
  //   → 6시간 넘게 그대로이고 그중 낮이 3시간 이상일 때만 알린다(밤새 조용한 것으로는 울리지 않게)
  const QUIET_H = 6, QUIET_DAY_H = 3;
  function dayHours(a, b) { let n = 0; for (let t = a, k = 0; t < b && k < 2000; t += 10 * 60e3, k++) { const h = new Date(t + KST).getUTCHours(); if (h >= 10 && h < 23) n++; } return n / 6; }
  function staleMsg(pick, nowMs, two) {
    if (pick.pinned) {
      const m0 = Date.parse(pick.file.modifiedTime), h0 = m0 ? Math.floor((nowMs - m0) / HOUR) : 0;
      if (!m0 || h0 < QUIET_H || dayHours(m0, nowMs) < QUIET_DAY_H) return "";
      return "쓰던 예약표가 " + h0 + "시간째 바뀌지 않았습니다 — 다른 예약표에 적기 시작했으면 알려 주세요(OPS는 「" + pick.file.name.slice(0, 40) + "」만 읽는 중). 그동안 고친 것이 없으면 그대로 두셔도 됩니다";
    }
    const y = +kstDate(nowMs).slice(0, 4), hasNew = pick.parts.length > 1;
    if (pick.py >= y || (two && hasNew)) return "";
    const m = Date.parse(pick.file.modifiedTime), h = m ? Math.floor((nowMs - m) / HOUR) : 0;
    if (!m || h < (hasNew ? STALE_NEW_H : STALE_H)) return "";
    if (pick.hold) return pick.py + "년 예약표가 " + h + "시간째 바뀌지 않았습니다 — " + y + "년 예약표로 옮겨 적기 시작했으면 알려 주세요(OPS는 " + pick.py + "년 예약표만 읽는 중). 그동안 고친 것이 없으면 그대로 두셔도 됩니다";
    return pick.py + "년 예약표가 " + h + "시간째 바뀌지 않았습니다 — " + (hasNew ? y + "년 파일로 옮겼는지 확인해 주세요(새 파일은 아직 읽지 않음)" : y + "년 예약표가 따로 생겼는지, 이름이 맞는지 확인해 주세요. 새 예약표가 아직 없고 그동안 고친 것이 없으면 그대로 두셔도 됩니다");
  }

  // 두 해 파일을 하나로: 동 × 달마다 원본(주인)을 한 파일로 정한다 → 같은 밤이 두 파일에 있어도 한 번만 센다. 취소 · 방 이동도 주인 파일 그대로(빈칸을 다른 파일로 채우지 않음).
  //   12월까지 = 늘 앞 해 파일. 1월부터 = 새 파일의 그 달 숙박 밤이 앞 해 파일의 95% 이상일 때만 새 파일
  //   (앞 해 파일이 하루 넘게 안 바뀌고 새 파일은 바뀌는 중 = 옮긴 것으로 보고 50% 이상). 그 밖에는 앞 해 파일 + 알림.
  //   주인이 바뀌는 날(1일)에 걸친 칸은 그날로 자른다 → stayStart가 1일 칸을 앞 칸과 이어 원래 입실일을 지킨다.
  //   이어 묵는 손님이 바뀐 뒤 파일에 없으면(그 방이 비었고 같은 예약이 다른 방에도 없음) 앞 파일의 퇴실일까지 남기고 알린다.
  // old · neu = clean한 stays, hid = cleanHid한 것 → { stays, hid, warn, own: { main: {달: "old"|"new"}, annex } }
  function mergeYears(o) {
    const CT = o.CT, T0 = kstDate(o.nowMs), y1 = o.newYear + "-01-01", stays = {}, hid = {}, warn = [], own = { main: {}, annex: {} };
    const mo = Date.parse(o.oldMod), mn = Date.parse(o.newMod), moved = mo && mn && o.nowMs - mo > STALE_H * HOUR && mn > mo;
    const nights = S => { const m = {}; if (S) Object.values(S.rooms).forEach(R => Object.values(R.cells).forEach(c => { if (c.txt) return; for (let d = c.s, k = 0; d <= c.e && k < 400; d = addDays(d, 1), k++) m[d.slice(0, 7)] = (m[d.slice(0, 7)] || 0) + 1; })); return m; };
    const at = (R, d) => R && Object.values(R.cells).find(c => c.s <= d && d <= c.e) || null;
    const cut = (c, s, e) => { const x = Object.assign({}, c, { s: c.s < s ? s : c.s, e: c.e > e ? e : c.e }); if (x.s !== c.s) delete x.bf; if (x.e !== c.e) delete x.bl; return x; };   // 자른 쪽 테두리는 "모름"
    const books = c => (c.ids || []).filter(k => k[0] === "b");
    ["main", "annex"].forEach(b => {
      const A = o.old[b], B = o.neu[b], nm = b === "main" ? "본관" : "신관";
      if (!A && !B) return;
      const na = nights(A), nb = nights(B), months = [...new Set(Object.keys(na).concat(Object.keys(nb)))].sort();
      months.forEach(m => {
        const x = na[m] || 0, y = nb[m] || 0;
        own[b][m] = m >= y1.slice(0, 7) && y > 0 && y >= x * (moved ? OWN_MOVED : OWN) ? "new" : "old";
        if (m === T0.slice(0, 7) && m >= y1.slice(0, 7) && own[b][m] === "old" && y > 0) warn.push(o.newYear + "년 예약표의 " + nm + " " + +m.slice(5) + "월이 덜 채워져(" + y + "박 / " + x + "박) 앞 해 예약표로 반영합니다");
      });
      // 이어진 달을 주인별 구간으로: [시작일, 끝날, 파일]
      const segs = [];
      months.forEach(m => { const l = segs[segs.length - 1], w = own[b][m]; if (l && l.w === w) l.m = m; else segs.push({ w, m0: m, m }); });
      segs.forEach((g, i) => { g.s = i ? g.m0 + "-01" : "0000-01-01"; g.S = g.w === "new" ? B : A; });
      segs.forEach((g, i) => { g.e = i + 1 < segs.length ? addDays(segs[i + 1].s, -1) : "9999-12-31"; });
      const now = segs.filter(g => g.s <= T0 && T0 <= g.e)[0] || segs[0], base = now && now.S || A || B, other = base === A ? B : A;
      const out = stays[b] = { rooms: {} }; if ((A && A.borders) || (B && B.borders)) out.borders = true;
      const nos = [...new Set(Object.keys((base || {}).rooms || {}).concat(Object.keys((A || {}).rooms || {}), segs.some(g => g.w === "new") ? Object.keys((B || {}).rooms || {}) : []))];
      let kept = 0;
      nos.forEach(no => {
        const r0 = (base && base.rooms[no]) || (other && other.rooms[no]), cells = {};
        segs.forEach(g => { const R = g.S && g.S.rooms[no]; if (R) Object.values(R.cells).forEach(c => { if (c.e < g.s || c.s > g.e) return; const x = cut(c, g.s, g.e); cells[x.s] = x; }); });
        // 이어 묵는 손님이 바뀐 뒤 파일에 없음
        segs.slice(1).forEach((g, i) => {
          const P = segs[i].S, R = P && P.rooms[no], d1 = g.s, last = at(R, addDays(d1, -1));
          if (!last || at({ cells }, d1)) return;
          const end = CT.stayEnd(R, last); if (end < d1) return;
          const ks = new Set(); Object.values(R.cells).forEach(c => { if (c.e >= last.s && c.s <= end) books(c).forEach(k => ks.add(k)); });
          if (ks.size && g.S && Object.entries(g.S.rooms).some(([n2, R2]) => n2 !== no && Object.values(R2.cells).some(c => c.e >= d1 && books(c).some(k => ks.has(k))))) return;   // 방 이동
          const nx = Object.keys(cells).filter(k => k >= d1).sort()[0], lim = nx && addDays(nx, -1) < end ? addDays(nx, -1) : end;
          let n = 0; Object.values(R.cells).forEach(c => { if (c.e < d1 || c.s > lim) return; const x = cut(c, d1, lim); cells[x.s] = x; n = 1; });
          if (n && !last.txt && lim >= T0) kept++;
        });
        out.rooms[no] = { dong: r0.dong, label: r0.label, cells, rows: Object.assign({}, base === B && A && A.rooms[no] ? A.rooms[no].rows : {}, base && base.rooms[no] ? base.rooms[no].rows : {}) };   // 줄 번호는 숨긴 행 표(hid)와 같은 파일 것만 — 새 파일 탭 이름이 앞 해 그대로("2026(본관)")여도 남의 줄 번호로 "숨긴 방"이 되지 않게
      });
      if (kept) warn.push(nm + " " + kept + "실: 해를 넘겨 묵는 손님이 " + o.newYear + "년 예약표에 없어 앞 해 예약표의 퇴실일까지 둡니다");
      // 오늘 밤 앞 해 파일에는 손님이 있는데 새 파일에는 빈 방(앞 해 파일을 아직 고치는 중일 때만)
      if (now && now.w === "new" && !moved && A) { const tn = new Set(); Object.values(out.rooms).forEach(R => { const c = at(R, T0); if (c) books(c).forEach(k => tn.add(k)); }); const n = Object.keys(A.rooms).filter(no => { const c = at(A.rooms[no], T0); return c && !c.txt && !at(out.rooms[no], T0) && !books(c).some(k => tn.has(k)); }).length; if (n) warn.push(nm + " " + n + "실: 두 예약표가 다릅니다(앞 해 예약표에만 오늘 손님이 있음)"); }
      const tag = "(" + nm + ")", put = H => Object.keys(H || {}).forEach(t => { if (t.slice(-4) === tag) hid[t] = H[t]; });
      if (base === B) put(o.oldHid); put(base === B ? o.newHid : o.oldHid);
    });
    return { stays, hid, warn, own };
  }
  // 1/1 ~ 2/14: 12월부터 이어 묵는 손님을 확인할 12월 칸이 하나도 없는 자료(새해 파일만 읽힘)인가 — 그대로 저장하면 입실일이 1/1로 바뀌고 원래 손님 줄이 "사라짐"이 된다
  function noPast(stays, nowMs) {
    const T = kstDate(nowMs), y1 = T.slice(0, 4) + "-01-01";
    if (addDays(T, PLAN.win[0]) >= y1) return false;
    return !["main", "annex"].some(b => stays[b] && Object.values(stays[b].rooms).some(R => Object.keys(R.cells).some(d => d < y1)));
  }

  // ---- 우리 예약표가 맞나(637): 탭 둘 다 있음 + 호수가 OPS 객실과 같음. 글만 돌려줌("" = 맞음) ----
  //   운영 실측(2027-01-01): 예약표 호수 = OPS 객실 235실과 100% 같음. pinned = 번호로 고른(쓰던) 파일 — 객실을 더하고 빼는 것은 막지 않고, 통째로 다른 내용일 때만 멈춘다
  //   처음 읽는 파일은 엄격하게: 다른 지점 예약표는 이름 꼴이 같고, 재실 수가 줄지 않으면 큰 변화 멈춤(결정 92)에도 걸리지 않는다(시험으로 확인)
  const SAME_NEW = 0.9, SAME_PIN = 0.5;
  function notOurs(stays, prop, bm, pinned) {
    const P = (prop && prop.rooms) || {}, B = bm || { main: "main", annex: "annex" }, ids = Object.keys(P);
    if (!ids.length) return "";   // 아직 객실 정보가 없음(처음 켤 때)
    for (const b of ["main", "annex"]) {
      const t = b === "main" ? "본관" : "신관", known = ids.filter(id => id.indexOf(B[b] + "-") === 0).map(id => id.slice(B[b].length + 1));
      if (!known.length) continue;
      const got = new Set(Object.keys((stays[b] || {}).rooms || {}));
      if (!got.size) return "예약표에서 " + t + " 탭을 찾지 못했습니다 — 탭 이름이 「연도(" + t + ")」인지 확인해 주세요. 반영하지 않고 앞의 값을 그대로 둡니다";
      const hit = known.filter(n => got.has(String(+n))).length, rate = pinned ? hit / known.length : hit / (known.length + got.size - hit);
      if (rate < (pinned ? SAME_PIN : SAME_NEW)) return "이 파일은 우리 예약표로 보이지 않습니다(" + t + " 호수 " + Math.round(rate * 100) + "% 일치) — 반영하지 않았습니다";
    }
    return "";
  }

  // ---- 새 예약표로 옮겼나(637 C · DB 규칙 0124). 후보 c = gsheet_book_seen이 준 줄 { mods, first, last, mod, peekMod, peekAt, rooms, nights, fail, noAuto } ----
  //   기준값 한 곳(작업 세션이 고른 값 — 대표 결정 아님, 1주 지켜본 뒤 고침). 횟수는 쓰던 예약표가 마지막으로 바뀐 뒤의 것만 센다(DB base)
  //   → 쓰던 예약표가 살아 있으면 어떤 복사본도 횟수가 쌓이지 않고, 복사 직후 몇 분 고친 것은 2시간을 못 채운다
  const BOOK = { MODS: 4, SPAN_H: 2, LIVE_H: 3, ROOMS: 98, NIGHTS: 95, DAYS: 14, PEEK_H: 1, WATCH_H: 1 };
  // 후보가 될 수 있는 이름: 「예약표」가 있고, 사본 · 실험 · 연동 안 됨 같은 말이 없음(쓰는 예약표 자신에게는 쓰지 않는다 — 이름이 무엇이든 번호로 읽음)
  const CAND_NOT = /사본|복사|copy|연동\s*안|실험|시험|연습|테트리스|test|백업|backup|보관|삭제|샘플|양식|임시/i;
  const candName = v => { const s = nm(v); return /예약표/.test(s) && !CAND_NOT.test(s); };
  const quietH = (mod, nowMs) => { const m = Date.parse(mod); return m ? (nowMs - m) / HOUR : 0; };
  const isQuiet = (mod, nowMs) => { const m = Date.parse(mod); return !!m && quietH(mod, nowMs) >= QUIET_H && dayHours(m, nowMs) >= QUIET_DAY_H; };   // 6시간 알림과 같은 기준
  const moving = (c, nowMs) => { const a = Date.parse(c.first || ""), b = Date.parse(c.last || ""); return (c.mods || 0) >= BOOK.MODS && b - a >= BOOK.SPAN_H * HOUR && nowMs - b <= BOOK.LIVE_H * HOUR; };
  // 살펴볼 파일 하나(없으면 null). gone = 쓰던 파일이 사라짐 → 사람이 고르게 이름이 맞는 것을 차례로. 읽는 데 20초쯤이라 한 번에 하나 · 같은 파일은 1시간에 한 번
  function peekOf(cands, nowMs, gone) {
    const due = c => (!c.peekAt || nowMs - Date.parse(c.peekAt) >= BOOK.PEEK_H * HOUR) && (gone ? c.peekMod !== c.mod || nowMs - Date.parse(c.peekAt) >= 20 * HOUR : moving(c, nowMs));
    return (cands || []).filter(due).sort((a, b) => Date.parse(b.mod) - Date.parse(a.mod))[0] || null;
  }
  // 저절로 바꿔도 되는 하나: 옮겨 적는 중 + 1시간 안에 살펴본 내용이 같음 + 그런 파일이 딱 하나. 둘이면 정하지 않음
  function sureOf(cands, nowMs) {
    const mv = (cands || []).filter(c => moving(c, nowMs));
    if (mv.some(c => !c.peekAt || nowMs - Date.parse(c.peekAt) > (BOOK.PEEK_H + 0.5) * HOUR)) return null;   // 고쳐지는 중인 것을 모두 살펴본 뒤에만(먼저 읽은 것으로 정하지 않게)
    const L = mv.filter(c => !c.fail && c.rooms >= BOOK.ROOMS && c.nights >= BOOK.NIGHTS);
    return L.length === 1 && !L[0].noAuto ? L[0] : null;
  }
  // 살펴본 내용 견주기. rooms = { main: { "501": [[시작, 끝(묵는 마지막 밤)], …] }, annex } · stay = OPS 투숙 기간 { "main-501": [[입실, 퇴실], …] } → { rooms, nights }(%), 모양이 이상하면 null
  function matchBook(rooms, prop, stay, bm, nowMs) {
    const B = bm || { main: "main", annex: "annex" }, T = kstDate(nowMs), end = addDays(T, BOOK.DAYS), D = /^\d{4}-\d{2}-\d{2}$/, all = Object.keys((prop && prop.rooms) || {}); let rp = 100; const x = new Set(), y = new Set();
    if (!rooms || typeof rooms !== "object" || !all.length) return null;
    const put = (S, id, s, e) => { if (!D.test(s) || !D.test(e)) return; for (let d = s < T ? T : s; d <= e && d < end; d = addDays(d, 1)) S.add(id + "|" + d); };
    for (const b of ["main", "annex"]) {
      const known = all.filter(id => id.indexOf(B[b] + "-") === 0), R = rooms[b] && typeof rooms[b] === "object" ? rooms[b] : {}, got = Object.keys(R).slice(0, 400).filter(n => /^\d{3,4}$/.test(n)); if (!known.length) continue;
      const K = new Set(known.map(id => String(+id.slice(B[b].length + 1)))), hit = got.filter(n => K.has(String(+n))).length; rp = Math.min(rp, hit / (K.size + got.length - hit) * 100);
      got.forEach(n => (Array.isArray(R[n]) ? R[n].slice(0, 200) : []).forEach(c => Array.isArray(c) && put(x, B[b] + "-" + (+n), String(c[0]), String(c[1]))));
    }
    Object.keys(stay || {}).forEach(id => (Array.isArray(stay[id]) ? stay[id] : []).forEach(c => { if (Array.isArray(c) && D.test(c[1])) put(y, id.replace(/-0*(\d+)$/, "-$1"), String(c[0]), addDays(String(c[1]), -1)); }));
    let same = 0; x.forEach(k => { if (y.has(k)) same++; }); const u = x.size + y.size - same;
    return { rooms: Math.floor(rp), nights: u ? Math.floor(same / u * 100) : 0 };
  }

  // ---- 받은 결과 검사: 아는 칸만 · 길이 제한. 모르는 칸이나 긴 글이 있으면 거절(메모 원문이 섞였을 수 있음) ----
  const DATE = /^\d{4}-\d{2}-\d{2}$/, ID = /^[nqmpb][0-9a-z]{1,10}$/;
  // 카드번호 꼴 · 플랫폼 예약번호 모양 판정은 seocho-ct.js 한 곳(cardLike · resNoKnown)을 쓴다 — 스크립트(guestOf)가 이미 거르지만 서버에서도 한 번 더
  const CTf = () => (G.OPS && G.OPS.SeochoCT) || {};
  const cardLike = v => { const c = CTf(); if (!c.cardLike) throw new Error("seocho-ct.js가 먼저 불러와져야 합니다"); return !!c.cardLike(String(v || "")) && !(c.resNoKnown && c.resNoKnown(v)); };
  class Bad extends Error { constructor(m) { super(m); this.code = "shape"; } }
  // f = 칸 이름(값이 아님) — 어느 칸이 모양 밖인지 오류 글에 남긴다(2026-12-09 시험 DB "칸 값 모양" 원인 찾기). 값 · 길이는 넣지 않는다
  const str = (v, n, re, f) => { if (v === undefined || v === null || v === "") return ""; v = String(v); if (v.length > n || (re && !re.test(v))) throw new Bad("칸 값 모양 " + (f || "?") + (v.length > n ? " 길이" : "형식")); return v; };
  // 예약번호(2026-12-21 대표 결정 388 = 가): 꼴(영문 · 숫자 · 하이픈 5~40자)이 틀리면 결과 전체를 거절하지 않고 그 예약번호만 비운다(카드번호 꼴 비우기와 같은 방식).
  //   값은 저장 · 로그에 남기지 않고 버린 건수만 센다(drop.resNo). 계기: guestOf 표 꼴 메모 갈래(seocho-ct.js)가 꼴을 거르지 않아 한 건 때문에 연동 전체가 멈춤(12/21 01:28 KST~)
  const RESNO = /^[A-Za-z0-9-]{5,40}$/;
  function resNoOk(v, drop) {
    if (v === undefined || v === null || v === "") return "";
    if (typeof v === "string" && RESNO.test(v)) return v;
    if (drop) drop.resNo = (drop.resNo || 0) + 1;
    return "";
  }
  function cleanCell(x, drop) {
    if (!x || typeof x !== "object") throw new Bad("칸");
    const ok = new Set(["s", "e", "ch", "ext", "txt", "z", "a", "cci", "cco", "ids", "rc", "bf", "bl", "g"]);
    Object.keys(x).forEach(k => { if (!ok.has(k)) throw new Bad("모르는 칸 " + k.slice(0, 10)); });
    const o = { s: str(x.s, 10, DATE, "s"), e: str(x.e, 10, DATE, "e"), ch: str(x.ch, 20, null, "ch"), ext: !!x.ext, txt: str(String(x.txt || "").slice(0, 20), 20, null, "txt"), z: !!x.z,
      a: typeof x.a === "number" && isFinite(x.a) ? x.a : null, cci: str(x.cci, 10, DATE, "cci"), cco: str(x.cco, 10, DATE, "cco") };
    if (!o.s || !o.e) throw new Bad("날짜 없음");
    if (x.ids !== undefined) { if (!Array.isArray(x.ids) || x.ids.length > 24) throw new Bad("지문"); o.ids = x.ids.map(v => str(v, 11, ID, "ids")); }
    if (x.rc !== undefined) { if (!Array.isArray(x.rc) || x.rc.length !== 3 || !x.rc.every(n => Number.isInteger(n) && n >= 0 && n < 1e5)) throw new Bad("칸 위치"); o.rc = x.rc.slice(); }
    if (x.bf !== undefined) o.bf = str(x.bf, 1, /^[rR]$/, "bf");
    if (x.bl !== undefined) o.bl = str(x.bl, 1, /^[rR]$/, "bl");
    if (x.g !== undefined) {
      const g = x.g || {}; Object.keys(g).forEach(k => { if (!/^(name|resNo|phones|msg)$/.test(k)) throw new Bad("예약자 정보 칸"); });
      if (!Array.isArray(g.phones || []) || (g.phones || []).length > 2) throw new Bad("연락처");
      o.g = { name: str(g.name, 60, null, "g.name"), resNo: resNoOk(g.resNo, drop), phones: (g.phones || []).map(v => str(v, 16, /^(01[016789]\d{7,8}|\+[1-9]\d{7,14})$/, "g.phones")) };   // 국내 휴대폰 또는 "+국가번호…" 해외 번호(2026-12-12, DB 칸 0028 check 안)
      if (o.g.phones.some(v => v[0] === "+" && cardLike(v.slice(1)))) throw new Bad("연락처");   // 카드번호 꼴은 + 가 붙어도 거절
      if (o.g.resNo && cardLike(o.g.resNo)) o.g.resNo = "";   // 카드번호 꼴(플랫폼 모양 아님) → 버림(결과 전체는 받음)
      // 0062(결정 211): 메신저 아이디 · 종류 — DB 검사(private.guest_msg_ok) · Code.gs(msgOk_)와 같은 규칙. 모양이 틀리면 버림(null, 결과 전체는 받음)
      if (g.msg !== undefined) o.g.msg = msgOk(g.msg) ? { id: g.msg.id, kind: g.msg.kind } : null;
    }
    return o;
  }
  // 메신저 아이디: 영문자로 시작, 영문 · 숫자 · _ . - 3~30자, 숫자 8자리 이상 이어지면(전화 · 카드 꼴) 안 됨 · 종류는 넷 중 하나
  const MSG_KINDS = ["라인", "왓츠앱", "위챗", "카톡"];
  const msgOk = m => !!m && typeof m === "object" && Object.keys(m).every(k => k === "id" || k === "kind") && typeof m.id === "string" && /^[A-Za-z][A-Za-z0-9_.-]{2,29}$/.test(m.id) && !/[0-9]{8}/.test(m.id) && MSG_KINDS.includes(m.kind);
  // drop(선택) = { resNo: 버린 예약번호 수 } — 서버 함수가 응답 · 로그에 숫자로만 남긴다
  function clean(stays, drop) {
    const out = {}; let nRooms = 0, nCells = 0;
    if (!stays || typeof stays !== "object") throw new Bad("예약표 결과 없음");
    Object.keys(stays).forEach(b => { if (b !== "main" && b !== "annex") throw new Bad("동"); });
    ["main", "annex"].forEach(b => {
      const S = stays[b]; if (!S) return;
      if (!S.rooms || typeof S.rooms !== "object") throw new Bad("객실");
      const o = out[b] = { rooms: {} }; if (S.borders === true) o.borders = true;
      Object.keys(S.rooms).forEach(no => {
        if (!/^\d{3,4}$/.test(no) || ++nRooms > 3000) throw new Bad("호수");
        const R = S.rooms[no] || {}, cells = {};
        Object.keys(R.cells || {}).forEach(d => { if (!DATE.test(d) || ++nCells > 200000) throw new Bad("칸 날짜"); cells[d] = cleanCell(R.cells[d], drop); if (cells[d].s !== d) throw new Bad("칸 날짜"); });
        const rows = {}; Object.keys(R.rows || {}).forEach(t => { if (!/^\d{4}\((본관|신관)\)$/.test(t) || !Number.isInteger(R.rows[t])) throw new Bad("줄"); rows[t] = R.rows[t]; });
        o.rooms[no] = { dong: str(R.dong, 10, null, "dong"), label: str(R.label, 120, null, "label"), cells, rows };
      });
    });
    return out;
  }
  function cleanHid(hid) {
    const out = {};
    Object.keys(hid || {}).forEach(t => {
      if (!/^\d{4}\((본관|신관)\)$/.test(t)) throw new Bad("숨긴 행 탭");
      const h = hid[t] || {}; if (!Array.isArray(h.rows) || h.rows.length > 5000 || !h.rows.every(n => Number.isInteger(n) && n > 0)) throw new Bad("숨긴 행");
      out[t] = { rows: h.rows.slice(), filter: !!h.filter };
    });
    return out;
  }

  // ---- 계산: 예약표만 올렸을 때의 importFiles와 같은 순서 ----
  // ctx = { stays, hid, nowMs, prop(객실 정보 문서), days({날짜: roomDays 문서}), busy([오늘 진행 기록이 있는 객실 id]), file, ROOMS, CT }
  function compute(ctx) {
    const R = ctx.ROOMS, T0 = kstDate(ctx.nowMs), T1 = addDays(T0, 1), stays = ctx.stays;
    R.hiddenFrom(ctx.hid, stays);                                  // 숨긴 행(readFile 안에서 하던 것) — masterFrom 전에
    R.dropMiss(stays);                                             // 결정 475: Miss = 그날 밤 빈방(파일 올리기와 같은 함수)
    const bm = R.bmapOf(ctx.prop), lm = { main: {}, annex: {} };
    const days = ctx.days || {}, history = {}, breaks = {};
    const srcOf = b => (bm.main === b ? "main" : bm.annex === b ? "annex" : b);
    Object.keys(days).forEach(d => { const doc = days[d] || {};
      Object.entries(doc.cleanSheet || {}).forEach(([id, k]) => { const i = id.indexOf("-"); if (i < 0) return; const sk = srcOf(id.slice(0, i)); ((history[d] = history[d] || {})[sk] = history[d][sk] || {})[id.slice(i + 1)] = k; });   // app.js cleanHistory
      Object.keys(doc).forEach(k => { if (k.slice(0, 4) === "fix:" && doc[k] && doc[k].v === "out") (breaks[k.slice(4)] = breaks[k.slice(4)] || []).push(d); });   // app.js stayBreaks
    });
    const next0 = R.dayFrom(stays, T0, lm, bm, history, breaks);
    const cur0 = (days[T0] || {}).rooms;
    let diff = null, hold = false;
    if (cur0) { diff = R.dayDiff(cur0, next0, ctx.busy || []); hold = !!(diff.big || diff.lost.length); }
    else if (ctx.yRooms) {   // 해 넘김: 멈춤이 자정을 넘겨 오늘 판이 없음 → 어제 판과 "어제 날짜로" 계산한 것을 비교(비교 없이 저장하지 않게)
      diff = R.dayDiff(ctx.yRooms, R.dayFrom(stays, addDays(T0, -1), lm, bm, history, breaks), []); hold = !!diff.big;
    } else if (ctx.held) hold = true;   // D4: 비교할 판이 없는데 아직 멈춰 있음 → 확인 없이 저절로 반영하지 않는다. 프론트 [확인하고 반영]으로만 풀림
    const next1 = R.dayFrom(stays, T1, lm, bm, history, breaks);
    const before = new Set(Object.keys((ctx.prop && ctx.prop.rooms) || {}));
    const m = R.masterFrom(stays, lm, ctx.prop);
    const prop = Object.assign({}, ctx.prop || {}, m, { src: Object.assign({}, (ctx.prop && ctx.prop.src) || {}, { reservation: { file: "구글 연동", at: ctx.nowMs } }), updatedAt: ctx.nowMs });
    delete prop.id;
    const sFrom = addDays(T0, -30), sTo = addDays(T0, 90);
    const stayIndex = { from: sFrom, to: sTo, borders: !!((stays.main && stays.main.borders) || (stays.annex && stays.annex.borders)), rooms: R.spansFrom(stays, bm, sFrom, sTo) };
    if (ctx.yr) stayIndex.yr = ctx.yr;   // 해 넘김 알림(화면 resvLine) — 어느 해 예약표로 반영했는지 · 확인할 것. 손님 값 없음
    const changes = [];
    Object.keys(Object.assign({}, cur0 || {}, next0)).forEach(id => {
      const a = (cur0 || {})[id] || {}, b = next0[id] || {}, f = ["stay", "clean"].filter(k => (a[k] || "") !== (b[k] || ""));
      if (f.length) changes.push({ room: id, fields: f });
    });
    const guests = R.guestRows(stays, bm, T0, addDays(T0, PLAN.gDays));
    const gTo = addDays(T0, PLAN.gDays), seen = { from: T0, to: gTo, keys: R.stayKeys(stays, bm, T0, gTo) };   // 238: 읽은 숙박 전부(사라진 줄 표시용)
    const added = Object.keys(prop.rooms || {}).filter(id => !before.has(id)).length;
    return {
      apply: { days: { [T0]: next0, [T1]: next1 }, stayIndex, property: prop, file: ctx.file, n: changes.length, changes: changes.slice(0, 300), at: ctx.nowMs,
        hold, diff: diff ? { before: diff.before, after: diff.after, lost: diff.lost.length } : (ctx.held && ctx.held.diff) || null },
      guests, seen, added,
    };
  }
  // DB 규칙 0065(gsheet_resv_input)가 돌려준 days를 compute가 읽는 roomDays 문서 모양으로: { 날짜: { cleanSheet, rooms(오늘만), "fix:<방>": { v } } }
  function daysFromInput(days) {
    const out = {};
    Object.entries(days || {}).forEach(([d, x]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !x || typeof x !== "object") return;
      const doc = {};
      if (x.cleanSheet && typeof x.cleanSheet === "object") doc.cleanSheet = x.cleanSheet;
      if (x.rooms && typeof x.rooms === "object") doc.rooms = x.rooms;
      Object.entries(x.fix || {}).forEach(([id, v]) => { if (v === "out" || v === "stay") doc["fix:" + id] = { v }; });
      out[d] = doc;
    });
    return out;
  }
  // 시험 환경: 예약자 정보를 가짜 값으로(실제 손님 이름 · 번호를 시험 DB에 넣지 않음)
  function fakeGuests(rows) {
    return (rows || []).map((r, i) => { const n = String(i + 1).padStart(4, "0"), o = { room: r.room, ci: r.ci, out: r.out, phones: r.phones && r.phones.length ? ["0100000" + n] : [] };
      if (r.name) o.name = "손님" + (i + 1); if (r.resNo) o.resNo = "TEST" + n;
      if (Object.prototype.hasOwnProperty.call(r, "msg")) o.msg = r.msg ? { id: "testid" + n, kind: r.msg.kind } : null;   // 0062: 시험 DB엔 가짜 아이디(종류만 그대로)
      return o; });
  }
  const PUSH_FAIL = { gperm: "구글 권한이 없습니다(스크립트 계정이 예약표를 못 봄)", gapi: "구글 응답 오류", head: "예약표 머리 칸(동 · 호수 · 객실명 · 날짜 줄)이 바뀌어 읽지 못했습니다", nofile: "올해 예약표를 찾지 못했습니다", tabs: "예약표에 같은 동의 탭이 둘 이상 보여 어느 것인지 정하지 못했습니다 — 쓰지 않는 탭을 숨겨 주세요(반영하지 않고 앞의 값을 그대로 둡니다)", big: "예약표 결과가 너무 큽니다", script: "스크립트 오류" };
  G.OPS = G.OPS || {};
  G.OPS.ResvSyncCore = { plan, pickFile, staleMsg, notOurs, BOOK, isQuiet, moving, peekOf, sureOf, matchBook, candName, quietH, dayHours, nm, mergeYears, noPast, clean, cleanHid, compute, daysFromInput, fakeGuests, fieldsMask, kstDate, addDays, cardLike, msgOk, MSG_KINDS, PLAN, PUSH_FAIL, Bad, BOOK_YEAR };
  if (typeof module !== "undefined") module.exports = G.OPS.ResvSyncCore;
})(typeof window !== "undefined" ? window : globalThis);
