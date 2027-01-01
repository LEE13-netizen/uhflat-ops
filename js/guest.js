// [web] 2026-12-08 예약자 정보(예약자명 · 예약번호 · 연락처) — DB 규칙 0028(docs/예약자정보-0028-설계.md)
//   - 서버 함수(guest_get · guest_list · guest_put · guest_put_many)로만 읽고 쓴다. ops_docs · 이 기기 저장(localStorage) · 로그에는 넣지 않는다
//   - 보이는 사람: 프론트 · 관리 · OWNER 개인 계정(공용 PIN 계정 · 키핑 · 시설은 부르지도 않는다). 서버가 한 번 더 막는다(서약 판 2 포함)
//   - 서버에 함수가 아직 없으면(0028 적용 전) 조용히 꺼진다(화면에 아무것도 나오지 않음)
//   - 받은 값은 이 화면의 메모리에만 잠깐(1분) 둔다
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const TTL = 60e3;
  const S = { off: false, room: new Map(), list: new Map(), find: new Map(), heavy: new Map(), board: new Map(), boardOff: false, note: new Map(), noteOff: false, stale: false, coFail: 0, why: "" };
  const sb = () => (OPS.SB && typeof OPS.SB.rpc === "function" ? OPS.SB : null);
  const changed = () => { try { if (typeof Guest.onChange === "function") Guest.onChange(); } catch (e) {} };

  // 오류 → 한 줄 안내. 서버가 보낸 한국어 문장이 있으면 그대로
  function why(e) {
    const c = e && e.code, m = (e && e.message) || "";
    if (c === "PGRST202" || c === "42883" || /Could not find the function|does not exist/i.test(m)) return { off: true, t: "" };
    if (c === "42501") return { t: m && /[가-힣]/.test(m) ? m : "예약자 정보를 볼 권한이 없습니다.", pledge: e.hint === "pledge" };
    if (c === "40001") return { t: "다른 기기에서 먼저 고쳤습니다. 다시 열어 확인해 주십시오.", conflict: true };
    if (c === "23P01") return { t: m && /[가-힣]/.test(m) ? m : "방금 다른 손님이 배정된 방입니다 — 다른 방을 골라 주십시오.", taken: true };   // 0107
    if (c === "22023") return { t: m && /[가-힣]/.test(m) ? m : "입력한 값의 형식이 맞지 않습니다." };
    return { t: "예약자 정보를 불러오지 못했습니다. 잠시 뒤 다시 열어 주십시오.", net: true };
  }
  // 읽기 요청 하나가 끝나지 않아도 15초 뒤 "못 읽음"으로 돌린다(OPS.readT) — 예전에는 새로고침 전까지 그 성함 · 목록을 다시 읽지 않았다
  //   글도 나눈다(결정 598): 서버가 오류를 보낸 것은 예전 글 그대로, 답이 늦은 것(시간 넘김)은 "서버 답이 늦어 …" + 저절로 다시 읽음
  const isLate = e => !!(e && e.code === "TIMEOUT"), LATE = "서버 답이 늦어 예약자 정보를 불러오지 못했습니다. 저절로 다시 읽습니다.", LATE_NM = "서버 답이 늦어 성함을 불러오지 못했습니다. 저절로 다시 읽습니다.";
  const retry = () => setTimeout(changed, TTL + 500);
  const slow = e => { const w = why(e); if (isLate(e)) w.t = LATE; return Object.assign(new Error(w.t), w, { slow: true }); };
  const keepOld = x => x && x.okAt && !x.err && Date.now() - x.okAt < 600e3, again = x => Object.assign({}, x, { at: Date.now(), busy: false });   // 늦을 때 앞서 읽은 값을 그대로 둘 수 있나(마지막으로 읽은 지 10분까지, 591과 같은 기준)
  // read = 읽기(시간 제한 있음). 저장(guest_put · put_many)은 끊어도 서버에 닿았을 수 있어 제한을 두지 않는다
  async function call(fn, args, read) {
    const c = sb(); if (!c || S.off) throw Object.assign(new Error(""), { off: true });
    const { data, error } = read ? await OPS.readT(c.rpc(fn, args)).catch(e => { throw slow(e); }) : await c.rpc(fn, args);
    if (error) { const w = why(error); if (w.off) { S.off = true; changed(); } throw Object.assign(new Error(w.t), w); }
    if (data && typeof data.stale === "boolean") S.stale = data.stale;
    if (data && typeof data.coFail === "number") S.coFail = data.coFail;
    return data;
  }

  // 캐시에서 꺼내고, 없거나 1분 지났으면 다시 불러온 뒤 onChange. 한 번이라도 받은 것(at > 0)만 돌려준다
  function load(M, k, fn, args, pick) {
    const x = M.get(k);
    if (!x || (!x.busy && Date.now() - x.at > TTL)) {
      M.set(k, Object.assign({ at: 0 }, x || {}, { busy: true }));
      call(fn, args, true)
        .then(d => { M.set(k, Object.assign({ at: Date.now(), okAt: Date.now() }, pick(d))); changed(); })
        .catch(e => { if (e.off) { M.delete(k); return; } if (e.slow) retry(); if (e.slow && keepOld(x)) { M.set(k, again(x)); changed(); return; } M.set(k, { at: Date.now(), err: e.message || "", pledge: !!e.pledge }); changed(); });
    }
    return x && x.at ? x : null;
  }

  const Guest = {
    onChange: null,
    // 부를 수 있는 계정인가(화면에 자리를 만들지 말지). 최종 판단은 서버
    can() {
      const A = OPS.Auth;
      if (S.off || !sb() || !A || A.kind !== "personal") return false;
      return !!A.owner || A.dept === "FO" || A.dept === "MG";
    },
    // [web] 2026-12-11 현황판 판 성함(DB 규칙 0054 guest_board, 결정 157: [입실]된 손님만) → { map: { room: {name, k: "in"|"out"} } }.
    //   0054가 아직 없는 서버(운영 적용 전)에서는 이 기능만 조용히 꺼진다(boardOff) — 객실 창 · 장부 등 다른 손님 정보는 그대로
    board(date) {
      if (S.boardOff) return null;
      const k = date, x = S.board.get(k);
      if (!x || (!x.busy && Date.now() - x.at > TTL)) {
        S.board.set(k, Object.assign({ at: 0 }, x || {}, { busy: true }));
        const c = sb(), t0 = Date.now();
        if (!c || S.off) { S.board.delete(k); return null; }
        // 591: 잠깐 못 읽었다고 보이던 성함을 모두 지우지 않는다(마지막으로 읽은 지 10분까지). 볼 권한이 없어진 것(42501)은 바로 지움
        const bad = (t, keep) => Object.assign({ at: Date.now(), err: t || "성함을 불러오지 못했습니다. 잠시 뒤 다시 읽습니다." }, keep && x && x.map && Date.now() - x.okAt < 600e3 ? { map: x.map, from: x.from, okAt: x.okAt } : {});
        OPS.readT(c.rpc("guest_board", { p_date: date })).then(({ data, error }) => {
          if (error) { const w = why(error); if (w.off) { S.boardOff = true; S.board.delete(k); changed(); return; } S.board.set(k, bad(w.t, error.code !== "42501")); changed(); if (error.code !== "22023") setTimeout(changed, TTL + 500); return; }
          // [web] 2026-12-14 Ops 6기(대표 지적 "본관 예약자 이름 호수 위치 가 달라"): 한 방 · 같은 날에 서로 다른 손님 줄이 둘 이상이면
          //   어느 이름이 맞는지 모르므로 이름 대신 dup 표시(화면이 "예약표 확인"). 원인 = 예약표에서 바뀐 옛 줄이 지워지지 않음(서버 고침은 질문 238 뒤)
          const m = {}; ((data && data.rows) || []).forEach(r => { const o = m[r.room] = m[r.room] || {}; if (r.dup || (o[r.k] != null && o[r.k] !== r.name)) (o.dup = o.dup || {})[r.k] = true; o[r.k] = r.name; });   // 0068: 서버가 방마다 한 줄 + dup
          S.board.set(k, { at: Date.now(), from: t0, okAt: Date.now(), map: m }); changed();
        }, e => { S.board.set(k, bad(isLate(e) ? LATE_NM : "", true)); changed(); retry(); });
      }
      return x && x.at ? x : null;
    },
    // 591: 판 성함 묶음만 다시 읽게(지금 성함은 새 값이 올 때까지 그대로)
    boardOld(date) { const x = S.board.get(date); if (x && x.at && !x.busy) { x.at = 1; changed(); } },
    boardOff() { return S.boardOff; },
    // [web] 2026-12-20 객실 특이사항(DB 규칙 0091, 대표 결정 380 = 나 · 381 = 가): 손님(예약)에 붙는 짧은 글.
    //   읽기 guest_note_board → { map: { room: { in?: 글, out?: 글 } } } — 프론트 · 키핑 · 시설 · 관리 · OWNER 개인 계정(서버가 한 번 더 막음).
    //   0091이 없는 서버(운영 적용 전)에서는 특이사항만 조용히 꺼진다(noteOff) — 객실 창의 다른 기능은 그대로
    canNote() {
      const A = OPS.Auth;
      if (S.noteOff || !sb() || !A || A.kind !== "personal") return false;
      return !!A.owner || ["FO", "HK", "FM", "MG"].includes(A.dept);
    },
    note(date) {
      if (!Guest.canNote()) return null;
      const k = date, x = S.note.get(k);
      if (!x || (!x.busy && Date.now() - x.at > TTL)) {
        S.note.set(k, Object.assign({ at: 0 }, x || {}, { busy: true }));
        OPS.readT(sb().rpc("guest_note_board", { p_date: date })).then(({ data, error }) => {
          if (error) { const w = why(error); if (w.off || error.status === 404) { S.noteOff = true; S.note.delete(k); changed(); return; } S.note.set(k, { at: Date.now(), err: w.t }); changed(); return; }
          const m = {}; ((data && data.rows) || []).forEach(r => { (m[r.room] = m[r.room] || {})[r.k] = r.note; });
          S.note.set(k, { at: Date.now(), okAt: Date.now(), map: m }); changed();
        }, () => { S.note.set(k, keepOld(x) ? again(x) : { at: Date.now(), err: "net" }); changed(); retry(); });
      }
      return x && x.at ? x : null;
    },
    noteOff() { return S.noteOff; },
    // 쓰기(프론트 · 관리 · OWNER 개인 계정, 판 확인). 빈 글 = 지움. 서버가 전화번호 꼴을 가린 글을 돌려준다
    async setNote(room, ci, note, version) {
      const c = sb(); if (!c || S.noteOff) throw new Error("이 서버에는 아직 객실 특이사항 기능이 없습니다.");
      const { data, error } = await c.rpc("guest_note_set", { p_room: room, p_ci: ci, p_note: note, p_version: version });
      if (error) { const w = why(error); if (w.off || error.status === 404) { S.noteOff = true; changed(); throw new Error("이 서버에는 아직 객실 특이사항 기능이 없습니다."); } throw Object.assign(new Error(w.t), w); }
      S.room.forEach((v, k) => { if (k.startsWith(room + "|")) S.room.delete(k); });
      S.note.clear(); changed();
      return data;
    },
    // 그날 그 방 손님 한 줄을 바로(캐시 없이) — 객실 변경이 입실일을 알아야 할 때. 없는 서버 · 권한 없음이면 null
    async rowNow(room, date) {
      if (!Guest.can()) return null;
      try { const d = await call("guest_get", { p_room: room, p_date: date }, true); return (d && d.row) || null; } catch (e) { return null; }
    },
    // [web] 2026-12-11 객실 변경(DB 규칙 0054 guest_move): 손님 줄의 방을 새 방으로(빈방만, 서버가 막음). 없는 서버면 { off: true }
    async move(room, ci, newRoom) {
      const c = sb(); if (!c || S.off) return { off: true };
      const { data, error } = await c.rpc("guest_move", { p_room: room, p_ci: ci, p_new_room: newRoom });
      if (error) { const w = why(error); if (w.off) return { off: true }; throw Object.assign(new Error(w.t), w); }
      S.room.clear(); S.board.clear(); S.list.clear(); changed();
      return data && data.row;
    },
    // [web] 2026-12-27 결정 530 = 가(DB 규칙 0107): 「금일 입실」에서 바로 입실 — guest_first_put · move · cancel · same.
    //   firstCan(): null = 아직 모름 · "none" = 0107이 없는 서버(화면은 예전 안내 그대로) · true / false = 이 계정이 쓸 수 있나(공용 PIN = false)
    firstCan() {
      const c = sb(), A = OPS.Auth; if (!c || !A) return "none";
      const u = (A.kind || "") + "|" + (A.uid || ""), F = S.first && S.first.u === u ? S.first : (S.first = { u, v: null, at: 0 });
      if (!F.busy && (F.v == null || F.v === "none") && Date.now() - F.at > (F.v ? 600e3 : 60e3)) {
        F.busy = true; F.at = Date.now();
        OPS.readT(c.rpc("guest_first_can", {})).then(({ data, error }) => { F.busy = false; const w = error ? why(error) : null, v = w ? (w.off || error.status === 404 ? "none" : F.v) : typeof data === "boolean" ? data : "none"; if (v !== F.v) { F.v = v; changed(); } }, () => { F.busy = false; });
      }
      return F.v;
    },
    async first(fn, args) {
      const c = sb(); if (!c) throw new Error("서버에 연결되지 않았습니다.");
      const { data, error } = await c.rpc("guest_first_" + fn, args);
      if (error) { const w = why(error); if (w.off && S.first) S.first.v = "none"; throw Object.assign(new Error(w.off ? "이 서버에는 아직 바로 입실 기능이 없습니다." : /^(57014|55P03)$/.test(error.code || "") ? "예약표를 반영하는 중이라 저장하지 못했습니다. 잠시 뒤 다시 눌러 주십시오." : w.net ? "저장하지 못했습니다. 인터넷을 확인하고 다시 눌러 주십시오." : w.t), w); }
      Guest.clear(); changed();
      return data;
    },
    // 자동 삭제가 36시간 넘게 멈춤(관리 · OWNER 화면 경고용)
    stale() { return S.stale; },
    // 최근 7일 퇴실 시각 옮겨 적기 실패 건수(서버가 시각만 남김)
    coFail() { return S.coFail; },
    off() { return S.off; },
    clear() { S.room.clear(); S.list.clear(); S.find.clear(); S.heavy.clear(); S.board.clear(); S.note.clear(); if (S.recon) S.recon.clear(); },

    // 객실 창 1건. 캐시에 있으면 바로 돌려주고, 없거나 오래됐으면 불러온 뒤 onChange
    peek(room, date) { return load(S.room, room + "|" + date, "guest_get", { p_room: room, p_date: date }, d => ({ row: (d && d.row) || null })); },
    // 재실 안내 목록(서버가 그날 연박 객실만 고름) → { room: {name, phone1, phone2} }
    peekList(date) {
      return load(S.list, date, "guest_list", { p_date: date }, d => { const m = {}; ((d && d.rows) || []).forEach(r => { m[r.room] = r; }); return { map: m }; });
    },
    // [web] 2026-12-09 손님 장부(DB 규칙 0050, 보관함 「손님」 — 대표 결정 127 = 가). 찾기어 q(이름 2글자 · 숫자 4자리 이상) 또는 없음(기간 목록).
    //   2026-12-12 DB 규칙 0058(대표 결정 183 = 가): 기간 [from, to] 최대 1년, 100줄씩 쪽(off = 0 · 100 · 200 …) · total = 조건에 맞는 전체 건수.
    //   room = 객실 id 하나(호수로 좁힐 때). 서버가 조회 기록(search · book)을 쪽마다 남긴다 — 찾기어는 남기지 않는다. 화면 메모리에 1분만
    find(q, from, to, off, room) {
      const a = { p_q: q || null, p_from: from, p_to: to };
      if (off) a.p_offset = off;
      if (room) a.p_room = room;
      return load(S.find, [q || "", from, to, off || 0, room || ""].join("|"), "guest_search", a,
        d => ({ rows: (d && d.rows) || [], more: !!(d && d.more), total: d && d.total != null ? +d.total : null, off: (d && +d.offset) || 0 }));
    },
    // [web] 2026-12-18 결정 284 「오늘 입실」 목록 · 윙스 대조: 입실일 [from, to](최대 62일)의 손님 줄(0050 guest_recon).
    //   성함 · 예약번호 전체는 장부 볼 사람(can())만 서버가 넣는다 — 정산 결과 등급(공용 PIN 등)은 뒤 4자리만. 조회 기록 recon(결정 135 셈 밖).
    //   → { rows, full, lastSync }. 부를 수 없는 계정(권한 없음)이면 err
    //   이 함수가 없거나 실패해도 다른 손님 정보(객실 창 · 판 성함)는 끄지 않는다 — 「오늘 입실」 목록만 성함 없이(S.reconOff)
    recon(from, to) {
      if (S.reconOff || S.off || !sb()) return null;
      const M = S.recon || (S.recon = new Map()), k = from + "|" + to, x = M.get(k);
      if (!x || (!x.busy && Date.now() - x.at > TTL)) {
        M.set(k, Object.assign({ at: 0 }, x || {}, { busy: true }));
        OPS.readT(sb().rpc("guest_recon", { p_from: from, p_to: to })).then(({ data, error }) => {
          if (error) { const w = why(error); if (w.off) { S.reconOff = true; M.delete(k); changed(); return; } M.set(k, { at: Date.now(), err: w.t }); changed(); return; }
          M.set(k, { at: Date.now(), okAt: Date.now(), rows: (data && data.rows) || [], full: !!(data && data.full), lastSync: (data && data.lastSync) || null }); changed();
        }, () => { M.set(k, keepOld(x) ? again(x) : { at: Date.now(), err: "net" }); changed(); retry(); });
      }
      return x && x.at ? x : null;
    },
    // 먼저 입실 · 방 바꾸기 뒤(결정 530): 성함 묶음을 지우지 않고 "오래됨"으로만 — 새 값이 올 때까지 지금 성함을 그대로 보인다. 읽는 중이던 것은 옛 값일 수 있어 끝난 뒤 한 번 더
    refresh(again) {
      let busy = false;
      [S.recon, S.board].forEach(M => M && M.forEach(x => { if (x.busy) busy = true; else if (x.at) x.at = 1; }));
      if (busy && !again) setTimeout(() => Guest.refresh(true), 2500);
      changed();
    },
    async reconNow(from, to) {
      const c = sb(); if (!c) throw new Error("서버에 연결되지 않았습니다.");
      const { data, error } = await c.rpc("guest_recon", { p_from: from, p_to: to });
      if (error) { const w = why(error); throw new Error(w.off ? "이 서버에는 손님 목록 대조 기능이 없습니다." : w.t); }   // 다른 손님 정보는 끄지 않음
      return { rows: (data && data.rows) || [], full: !!(data && data.full) };
    },
    // 오늘 손님 찾기 · 목록이 100번 넘은 계정(OWNER만, 결정 135 = 가) → [{who, n}]
    heavy() { return load(S.heavy, "today", "guest_heavy", {}, d => ({ rows: Array.isArray(d) ? d : [] })); },
    // 프론트 직접 고치기. p = {room, ci, out, name, resNo, phones: [{n, s:"manual"}]}
    async put(p, version) {
      const row = await call("guest_put", { p, p_version: version == null ? null : version });
      S.room.forEach((v, k) => { if (k.startsWith(p.room + "|")) S.room.delete(k); });
      S.list.clear(); changed();
      return row;
    },
    // 예약표 · 청소표 올리기. from = "resv" | "clean". 500건씩 나눠 보낸다
    async putMany(rows, from) {
      const sum = { ok: 0, changed: 0, skipped: 0 };
      for (let i = 0; i < rows.length; i += 500) {
        const r = await call("guest_put_many", { p_rows: rows.slice(i, i + 500), p_from: from });
        sum.ok += +r.ok || 0; sum.changed += +r.changed || 0; sum.skipped += +r.skipped || 0;
      }
      this.clear(); changed();
      return sum;
    },

    // [web] 2026-12-27 지난 손님 채우기(대표 결정 129 = 가): 예약표 파일의 이미 퇴실한 손님만 장부에 넣는다. 판 · 객실 상태 · 투숙 기간은 건드리지 않는다.
    //   기간: 서버에 0108(예약번호 색인)이 있으면 1년, 없으면 이번 달 포함 3개월. 색인 없이 약 2만 줄이 되면 매일 도는 예약표 연동이
    //   줄마다 표 전체를 훑어 몇 배 느려진다(로컬에서 잼). 0108인지는 손님 찾기가 예약번호 전체 칸(resNo)을 돌려주는지로 안다
    async fillFrom(today) {
      const yearAgo = OPS.Rooms.addDays((+today.slice(0, 4) - 1) + "-" + today.slice(5).replace("02-29", "02-28"), 1);
      const d = await call("guest_search", { p_q: null, p_from: OPS.Rooms.addDays(today, -31), p_to: OPS.Rooms.addDays(today, 31), p_offset: 0 });
      if (((d && d.rows) || []).some(r => "resNo" in r)) return yearAgo;
      return new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 3, 1)).toISOString().slice(0, 10);
    },
    // 지금 장부에 있는 줄(지난 달부터 앞으로 90일). 판단에 필요한 칸만 쓴다. 서버는 한 번에 5000줄까지라 한 달씩 읽는다
    async fillHave(from, today, onStep) {
      const add = OPS.Rooms.addDays, out = [], end = add(today, 90);
      for (let a = add(from, -31); a <= end; a = add(a, 31)) {
        const b = add(a, 30), r = await this.reconNow(a, b < end ? b : end);
        if (!r.full) throw new Error("이 계정으로는 예약번호를 맞춰 볼 수 없습니다.");
        if (r.rows.length >= 5000) throw new Error("한 달 손님이 너무 많아 모두 읽지 못했습니다. 넣지 않았습니다.");
        r.rows.forEach(x => out.push(x)); if (onStep) onStep(out.length);
      }
      return out;
    },
    // 무엇을 넣을지 정한다. 이미 있는 방 · 입실일은 보내지 않는다(이름 · 특이사항 · 퇴실 기록 · 사라짐 표시를 덮지 않게, 다시 눌러도 겹치지 않게)
    //   hold = 넣지 않고 사람이 볼 것: over(같은 방에 날짜가 겹치는 다른 줄) · gone(같은 예약번호의 취소 줄 — 넣으면 서버가 그 줄의 특이사항을 옮기거나 줄을 지운다)
    fillPlan(stays, bm, today, have, from) {
      const RM = OPS.Rooms, yest = RM.addDays(today, -1), ph = RM.addDays(today, -89);
      const key = t => String(t || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
      const past = (ci, co) => ci >= from && co < today;
      const at = new Set(), by = {}, gone = new Set();
      have.forEach(h => { at.add(h.room + "|" + h.ci); if (h.state === "gone") { if (h.resKey) gone.add(h.resKey); } else (by[h.room] = by[h.room] || []).push(h); });
      const M = {}, m = ci => M[ci.slice(0, 7)] = M[ci.slice(0, 7)] || { all: 0, have: 0, add: 0, phone: 0, noName: 0, noInfo: 0, over: 0, gone: 0 };
      const rows = [], hold = [], seen = new Set();
      RM.guestRows(stays, bm, from, yest).filter(r => past(r.ci, r.out)).sort((a, b) => a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : a.room < b.room ? -1 : 1).forEach(r => {
        const x = m(r.ci), k = r.room + "|" + r.ci; seen.add(k); x.all++;
        if (at.has(k)) { x.have++; return; }
        const w = (by[r.room] || []).some(h => r.ci < h.out && h.ci < r.out) ? "over" : r.resNo && gone.has(key(r.resNo)) ? "gone" : "";
        if (w) { x[w]++; hold.push({ room: r.room, ci: r.ci, out: r.out, why: w }); return; }
        x.add++; if (!r.name) x.noName++; if (r.phones.length && r.out >= ph) x.phone++;
        rows.push(r);
      });
      const outOf = (room, ci) => {   // 그 방 · 입실일 숙박의 퇴실일(rooms.js는 서버 사본과 같아야 해서 여기 둔다)
        const CT = OPS.SeochoCT;
        for (const src of ["main", "annex"]) {
          const R = stays[src] && room.indexOf(bm[src] + "-") === 0 && stays[src].rooms[room.slice(bm[src].length + 1)];
          const c = R && Object.values(R.cells || {}).find(z => !z.txt && CT.stayStart(R, z) === ci);
          if (c) return RM.addDays(CT.stayEnd(R, c), 1);
        }
        return "";
      };
      // 성함 · 번호를 하나도 못 읽은 숙박: 넣을 것이 없다. 이미 있는 줄이면 세지 않는다
      RM.stayKeys(stays, bm, from, yest).forEach(([room, ci]) => { const k = room + "|" + ci; if (ci < from || seen.has(k)) return; const co = outOf(room, ci); if (!co || !past(ci, co)) return; const x = m(ci); x.all++; if (at.has(k)) x.have++; else x.noInfo++; });
      return { from, today, rows, hold, months: Object.keys(M).sort().reverse().map(k => Object.assign({ m: k }, M[k])) };
    },
    // 100건씩 하나씩만 보내고 사이에 1초 쉰다(0107: 채우기 · 연동 · 직원 [입실]이 지점 잠금을 차례로 씀 — 채우는 동안 직원이 기다리지 않게).
    // 서버가 바빠 끊기면 그 묶음은 저장되지 않은 것 — 3초 뒤 더 작게 다시 보낸다(같은 방 · 입실일은 합쳐지므로 두 번 가도 한 줄)
    FILL_WAIT: [1000, 3000],
    async fillSend(rows, onStep) {
      const sum = { sent: 0, ok: 0, skipped: 0 }, rest = ms => new Promise(r => setTimeout(r, ms)); let i = 0, n = 100;
      while (i < rows.length) {
        const part = rows.slice(i, i + n); let r;
        try { r = await call("guest_put_many", { p_rows: part, p_from: "resv" }); }
        catch (e) { if (e.net && n > 10) { n = Math.max(10, n >> 1); await rest(this.FILL_WAIT[1]); continue; } this.clear(); throw Object.assign(new Error(e.message || "서버에 저장하지 못했습니다."), { sum }); }
        i += part.length; sum.sent = i; sum.ok += +r.ok || 0; sum.skipped += +r.skipped || 0; if (onStep) onStep(sum);
        if (i < rows.length) await rest(this.FILL_WAIT[0]);
      }
      this.clear();
      return sum;
    },

    // 번호 모양: 숫자만(+ 허용). 01012345678 → 010-1234-5678
    norm(v) { const n = String(v || "").replace(/[^0-9+]/g, ""); return /^\+?[0-9]{8,16}$/.test(n) ? n : ""; },
    show(n) {
      n = String(n || "");
      if (/^01[016789]\d{7,8}$/.test(n)) return n.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3");
      return n;
    },
    tel(n) { return "tel:" + encodeURIComponent(n); },
    sms(n, body) { return "sms:" + encodeURIComponent(n) + (body ? "?&body=" + encodeURIComponent(body) : ""); }
  };
  OPS.Guest = Guest;
})(typeof window !== "undefined" ? window : globalThis);

// [web] 2026-12-22 객실 도어락 비번(DB 규칙 0095, 대표 결정 448 = 나 · 449 = 가 · 450 = 다 · 451 = 가 · 452 = 가 — CLAUDE.md 개인정보 줄 아래)
//   서버 함수(door_pw_can · door_pw_list · door_pw_set · door_pw_bulk)로만 읽고 쓴다. 이 기기 저장(localStorage) · 로그 · 감사 기록에는 번호를 넣지 않는다.
//   볼 사람 = 프론트 · 시설 · 관리(보기만) · 키핑 부서장 · 하우스맨(담당 동) · OWNER 개인 계정. 룸메이드 · 공용 PIN은 부르지도 않는다(서버가 한 번 더 막음).
//   0095가 없는 서버(운영 적용 전)에서는 조용히 꺼진다(off) — 화면에 비번 자리가 나오지 않는다. 받은 값은 화면 메모리에만 1분
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const TTL = 60e3, SHAPE = /^[0-9*#-]{1,16}$/;
  const S = { off: false, can: null, canFor: "", canBusy: false, map: null, at: 0, okAt: 0, canAt: 0, busy: false, err: "" };
  const sb = () => (OPS.SB && typeof OPS.SB.rpc === "function" ? OPS.SB : null);
  const fake = () => (!sb() && G.__doorFake) || null;   // 로그인 없는 시험판(가짜 자료)만 — tools/qa/ui-door-pw.js
  const changed = () => { try { if (typeof D.onChange === "function") D.onChange(); } catch (e) {} };
  const isOff = e => { const c = e && e.code, m = (e && e.message) || ""; return c === "PGRST202" || c === "42883" || (e && e.status === 404) || /Could not find the function|does not exist/i.test(m); };
  const msg = (e, d) => { const m = (e && e.message) || ""; return /[가-힣]/.test(m) ? m : d; };
  async function rpc(fn, args, read) {   // read = 읽기(15초 제한, OPS.readT)
    const F = fake(); if (F) return F.rpc(fn, args || {});
    const c = sb(); if (!c || S.off) throw Object.assign(new Error("이 서버에는 아직 도어락 비번 기능이 없습니다."), { off: true });
    const { data, error } = read ? await OPS.readT(c.rpc(fn, args || {})).catch(e => { setTimeout(changed, TTL + 500); throw new Error(e && e.code === "TIMEOUT" ? "서버 답이 늦어 도어락 비번을 읽지 못했습니다. 저절로 다시 읽습니다." : "도어락 비번을 읽지 못했습니다."); }) : await c.rpc(fn, args || {});
    if (error) { if (isOff(error)) { S.off = true; S.can = null; S.map = null; changed(); throw Object.assign(new Error("이 서버에는 아직 도어락 비번 기능이 없습니다."), { off: true }); } throw Object.assign(new Error(msg(error, "도어락 비번을 저장하지 못했습니다.")), { code: error.code }); }
    return data;
  }
  const who = () => { const A = OPS.Auth; return A && A.kind === "personal" ? String(A.uid || "") : fake() ? "fake" : ""; };
  // 호수 글자 → 숫자만("1203호" · " 1203 " → "1203"). 숫자가 아니면 ""
  const roomNo = v => { const t = String(v == null ? "" : v).replace(/\s+/g, "").replace(/호$/, ""); return /^[0-9]{2,5}[A-Za-z]?$/.test(t) ? t : ""; };
  const pwNorm = v => String(v == null ? "" : v).replace(/\s+/g, "");

  const D = {
    onChange: null,
    off() { return S.off; },
    // {view, edit, b} 또는 null(아직 모름 · 못 봄). 계정이 바뀌면 다시 묻는다
    can() {
      const u = who();
      if (!u || S.off || (!sb() && !fake())) return null;
      if (S.canFor !== u && !S.canBusy && Date.now() - S.canAt > 9e3) {
        S.canBusy = true; S.canAt = Date.now(); S.can = null; S.map = null; S.at = 0; S.err = "";
        rpc("door_pw_can", {}, true).then(d => { const A = OPS.Auth || {}; if (A.view) d = A.dept !== "HK" ? d : A.head || A.title === "하우스맨" ? { view: true, edit: true, b: A.homeB } : null;   // 636: 서버는 대표로 답한다 → 0095 door_who와 같은 기준
          S.can = d && d.view ? { view: true, edit: !!d.edit, b: d.b || null } : null; S.canFor = u; S.canBusy = false; changed(); },
          
          // 587: 연결이 끊겨 못 물은 것은 "못 봄"으로 굳히지 않고 10초 뒤 다시 묻는다(전에는 새로고침할 때까지 칸 · 줄이 사라짐). 함수가 없는 서버(off)는 다시 묻지 않음
          e => { S.canBusy = false; if (e && e.off) { S.canFor = u; changed(); } else setTimeout(changed, 10e3); });
      }
      return S.canFor === u ? S.can : null;
    },
    // { 객실 id: { pw, at, by } } — 볼 수 있을 때만. 1분마다 다시
    map() {
      const c = D.can(); if (!c) return null;
      if (!S.busy && Date.now() - S.at > TTL) {
        S.busy = true;
        rpc("door_pw_list", {}, true).then(d => { const m = {}; (Array.isArray(d) ? d : []).forEach(r => { if (r && r.room) m[r.room] = { pw: r.pw, at: r.at, by: r.by }; }); const same = S.map && !S.err && JSON.stringify(S.map) === JSON.stringify(m); S.map = m; S.err = ""; S.at = S.okAt = Date.now(); S.busy = false; if (!same) changed(); },
          e => { S.err = e.off ? "" : (e.message || "도어락 비번을 읽지 못했습니다."); if (e.code === "42501") S.map = null; S.at = Date.now(); S.busy = false; changed(); });
      }
      return S.map;
    },
    err() { return S.err; },
    okAt() { return S.okAt; },   // 마지막으로 읽은 시각(587 — 새로 못 읽었을 때 "○시 ○분에 읽은 번호")
    retry() { S.at = 0; D.map(); changed(); },
    get(room) { const m = D.map(); return m && m[room] ? m[room].pw : ""; },
    // 한 방 저장(빈 값 = 지움) → { kind: new | changed | same | cleared | none }
    async set(room, pw) { const r = await rpc("door_pw_set", { p_room: room, p_pw: pwNorm(pw) }); S.at = 0; changed(); return r || {}; },
    // 붙여 넣기 저장 [{ room, pw }] → { new, changed, same }
    async bulk(rows) { const r = await rpc("door_pw_bulk", { p_rows: rows }); S.at = 0; changed(); return r || {}; },
    clear() { S.map = null; S.at = 0; S.can = null; S.canFor = ""; S.canAt = 0; S.err = ""; },
    // 붙여 넣은 글 읽기(서버에 보내기 전 미리보기). text = 청소표에서 복사한 "호수 [탭] 비번" 줄들(사이 칸이 더 있어도 첫 칸 = 호수, 마지막 칸 = 비번)
    //   b = 동(main | annex), rooms = 객실 표 { id: {b, no} }, cur = 지금 비번 { id: pw } → { rows: [{ id, no, pw, kind }], bad: [{ line, why }], n: {new, changed, same, bad} }
    parse(text, b, rooms, cur) {
      const byNo = {}; Object.entries(rooms || {}).forEach(([id, r]) => { if (r && r.b === b && !r.hid) byNo[String(r.no)] = id; });
      const seen = new Map(), bad = [], conflict = new Set();
      String(text || "").split(/\r?\n/).forEach((ln, i) => {
        if (!ln.trim()) return;
        const cells = ln.split("\t").map(s => s.trim());
        const parts = cells.length > 1 ? cells : ln.trim().split(/\s{2,}|\s+(?=\S+$)/);   // 탭이 없으면 마지막 띄어쓰기로 나눔
        const no = roomNo(parts[0]), pw = parts.length > 1 ? pwNorm(parts[parts.length - 1]) : "";
        const L = i + 1;
        if (!no) { if (!seen.size && !bad.length && !/\d/.test(parts[0] || "")) return; bad.push({ line: L, why: "호수를 읽지 못함" }); return; }   // 맨 위 머리글 줄(호수 · 비번)은 건너뜀
        const id = byNo[no];
        if (!id) { bad.push({ line: L, why: no + "호 — " + (b === "main" ? "본관" : "신관") + " 객실 아님" }); return; }
        if (!pw) { bad.push({ line: L, why: no + "호 — 비번 빈칸(붙여 넣기로는 지우지 않음)" }); return; }
        if (!SHAPE.test(pw)) { bad.push({ line: L, why: no + "호 — 비번은 숫자 · * · # · - 16자까지" }); return; }
        const was = seen.get(id);
        if (was && was.pw !== pw) { conflict.add(id); bad.push({ line: L, why: no + "호 — 같은 호수가 다른 비번으로 두 번" }); return; }
        if (!was) seen.set(id, { id, no, pw, line: L });
      });
      const rows = [], n = { new: 0, changed: 0, same: 0, bad: 0 };
      seen.forEach(x => {
        if (conflict.has(x.id)) { bad.push({ line: x.line, why: x.no + "호 — 같은 호수가 다른 비번으로 두 번" }); return; }
        const c = (cur || {})[x.id], kind = !c ? "new" : c === x.pw ? "same" : "changed";
        n[kind]++; rows.push(Object.assign({ kind }, x));
      });
      bad.sort((a, c) => a.line - c.line); n.bad = bad.length;
      rows.sort((a, c) => a.line - c.line);
      return { rows, bad, n };
    },
    // [web] 2026-12-23 재검수 A7: 붙인 표가 고른 동 표가 맞는지 — 호수 묶음이 다른 동에 더 맞거나(또는 10개 이상인데 80% 미만), 비번이 다른 동의 지금 비번과 더 많이 같으면 stop.
    //   한계: 두 동에 모두 있는 호수만 몇 줄 붙이고 OPS에 비번도 없으면 구별할 수 없다 → 화면이 동을 먼저 고르게 하고, 많이 바뀌면 숫자로 한 번 더 묻는다
    fit(text, b, blds, rooms, cur) {
      const by = {}; blds.concat(b).forEach(k => { by[k] = {}; });
      Object.entries(rooms || {}).forEach(([id, r]) => { if (r && by[r.b]) by[r.b][String(r.no)] = id; });   // 숨긴 행(직원 방)도 그 동 호수로 센다
      const m = new Map();
      String(text || "").split(/\r?\n/).forEach(ln => { if (!ln.trim()) return; const c = ln.split("\t").map(x => x.trim()), p = c.length > 1 ? c : ln.trim().split(/\s{2,}|\s+(?=\S+$)/), no = roomNo(p[0]); if (no) m.set(no, p.length > 1 ? pwNorm(p[p.length - 1]) : ""); });
      const hit = k => [...m.keys()].filter(no => by[k][no]).length, same = k => [...m].filter(([no, pw]) => pw && by[k][no] && (cur || {})[by[k][no]] === pw).length;
      const n = m.size, o = { n, hit: hit(b), same: same(b), other: "", hitO: 0, sameO: 0, stop: "" };
      blds.filter(k => k !== b).forEach(k => { const h = hit(k), q = same(k); if (!o.other || h > o.hitO || (h === o.hitO && q > o.sameO)) { o.other = k; o.hitO = h; o.sameO = q; } });
      if (n && (o.hitO > o.hit || (n >= 10 && o.hit < n * 0.8))) o.stop = "no";
      else if (o.sameO >= 2 && o.sameO > o.same && o.sameO >= n / 2) o.stop = "pw";
      return o;
    }
  };
  OPS.DoorPw = D;
})(typeof window !== "undefined" ? window : globalThis);
