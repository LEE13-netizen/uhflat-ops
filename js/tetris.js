/* 룸체인지 방 찾기 · 연쇄 이동 계산(대표 결정 595 = 방 찾기 + 옮길 순서까지, 예약표에 쓰지 않음). 설계 docs/테트리스-595-설계.md
   순수 함수 — 화면 · 서버 · 저장을 부르지 않는다. 손님 값은 받지 않는다(호수 · 날짜 구간만).
   S = { today, to(자료 마지막 날), rooms: {id: {b, type, cap}}, stays: {id: [[입실, 퇴실, 1?]]}  ← stayIndex.rooms 그대로(셋째 값 1 = UHC · VIP 같은 표기 칸),
         block: {id: 까닭}(판매 중지 · 운영 제외 · 긴급 하자 …), ready: {id: ready|insp|cleaning|dirty|dueout}(오늘 청소 상태, 없으면 ready),
         inn: {id: 1}(오늘 입실이 끝난 방), fixed: {"id|입실일": 1}(사람이 고정한 예약),
         soft: {id: [[시작, 끝]]}(예약표 분홍 칸 = 특이사항 — 추천 맨 아래 + 꼬리표, 자동으로 옮길 자리로 쓰지 않고 그 칸의 예약도 움직이지 않음, 2026-12-29 대표 "분홍색은 보통 특이사항 있는객실 표기긴해") } */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const DC = {}, IC = {}, day = s => DC[s] || (DC[s] = Math.round(Date.parse(s + "T00:00:00Z") / 864e5)), iso = n => IC[n] || (IC[n] = new Date(n * 864e5).toISOString().slice(0, 10));
  const LONG = 14, MAX = 5, MS = 800, WANT = 3, TUNE = 250;            // 장박(이 박수부터 옮기지 않음) · 옮기는 건수 상한 · 계산 시간 상한(ms) · 보일 안의 수 · 더 나은 자리를 고르는 시간(ms) — 바꾸는 곳은 여기 한 줄
  const CLEAN = { insp: 1, cleaning: 2, dirty: 3, dueout: 4 };   // 먼저 청소하면 되는 방의 순서(끝에 가까운 것부터)
  const hit = (a, s, e) => a.s < e && s < a.e;

  const soft = (S, r, s, e) => ((S.soft || {})[r] || []).some(x => day(x[0]) < e && s < day(x[1]));

  function build(S) {
    const t = day(S.today), by = {}, all = [];
    Object.keys(S.rooms).forEach(r => { by[r] = ((S.stays || {})[r] || []).map(x => {
      const o = { r, s: day(x[0]), e: day(x[1]), mark: !!x[2] };
      o.fix = o.mark || o.s < t || (o.s === t && !!(S.inn || {})[r]) || o.e - o.s >= LONG || !!(S.fixed || {})[r + "|" + x[0]] || soft(S, r, o.s, o.e);
      all.push(o); return o; }).filter(o => o.e > t); });
    return { t, by, all };
  }
  const guest = (M, rq) => { const f = day(rq.from); return (M.by[rq.room] || []).find(o => !o.mark && o.s <= f && f < o.e) || null; };
  const okRoom = (S, r) => !(S.block || {})[r];
  // 같은 타입 = 같은 동 + 예약표 객실 타입 글자가 같음(앞뒤 · 이어진 공백만 무시). 손님도 다른 예약도 같은 타입 안에서만(2026-12-29 대표 "일단 룸체인지는 같은 타입 안에서만 이동 가능해야함"). 타입을 모르는 방은 어느 방과도 같지 않다
  const tname = x => String((x && x.type) || "").replace(/\s+/g, " ").trim(), cls = (S, r) => { const t = tname(S.rooms[r]); return t ? S.rooms[r].b + "|" + t : ""; }, same = (S, a, b) => !!cls(S, a) && cls(S, a) === cls(S, b);
  // 직접 적은 호수가 같은 타입인지(결정 600 = 가: 다르면 경고 한 번 뒤 옮길 수 있음). why: ""(같음) · type(다른 타입) · small(더 작은 방) · unknown(타입을 모름)
  function kind(S, a, b) { const x = S.rooms[a], y = S.rooms[b], o = { from: tname(x), to: tname(y), why: "" }; if (!same(S, a, b)) o.why = !o.from || !o.to ? "unknown" : (y.cap || 0) && (y.cap || 0) < (x.cap || 0) ? "small" : "type"; return o; }
  const gap = (L, s, e) => { let a = 9, b = 9; L.forEach(o => { if (o.e <= s) a = Math.min(a, s - o.e); if (o.s >= e) b = Math.min(b, o.s - e); }); return a + b; };   // 앞뒤 빈틈 — 작을수록 딱 맞는 자리

  // 빈틈 손해(2026-12-29 대표 "가장 합리적인 방향으로 테트리스가 되어야하는데"): 이어진 빈 밤을 길이의 제곱으로 세어, 옮긴 뒤 얼마나 줄었나. 긴 빈자리를 잘게 쪼개면 크고 딱 맞는 틈을 메우면 작다
  const sq = (L, t, end) => { let c = t, n = 0; L.slice().sort((a, b) => a.s - b.s).forEach(o => { if (o.s > c) n += (o.s - c) * (o.s - c); c = Math.max(c, o.e); }); return end > c ? n + (end - c) * (end - c) : n; };
  const last = (S, M) => { let e = S.to ? day(S.to) : 0; if (!e) M.all.forEach(o => { e = Math.max(e, o.e); }); return Math.max(e, M.t + 30); };

  // 손님의 남은 박수가 통째로 비는 방. fit = 바로 됨 · clean = 청소만 끝나면 됨(많아야 3곳)
  function find(S, rq) {
    const M = build(S), g = guest(M, rq), s = day(rq.from), out = { fit: [], clean: [], nights: 0, to: "", beyond: false, none: !g, unknown: Object.keys(S.rooms).filter(r => okRoom(S, r) && !cls(S, r)).length, peers: Object.keys(S.rooms).filter(r => r !== rq.room && okRoom(S, r) && same(S, rq.room, r)).length };   // unknown = 타입을 몰라 뺀 방 수 · peers = 같은 타입의 다른 방 수
    if (!g) return out;
    out.to = iso(g.e); out.nights = g.e - s; out.beyond = !!S.to && g.e > day(S.to);
    const now = s === M.t, end = last(S, M);
    Object.keys(S.rooms).forEach(r => { if (r === rq.room || !okRoom(S, r)) return; if (!same(S, rq.room, r) || M.by[r].some(o => hit(o, s, g.e))) return;
      const st = now ? ((S.ready || {})[r] || "ready") : "ready", x = { room: r, gap: gap(M.by[r], s, g.e), loss: sq(M.by[r], M.t, end) - sq(M.by[r].concat({ s, e: g.e }), M.t, end), ready: st, note: soft(S, r, s, g.e) };
      (st === "ready" ? out.fit : out.clean).push(x); });
    const ord = (a, b) => a.note - b.note || a.loss - b.loss || a.gap - b.gap || (a.room < b.room ? -1 : 1);
    out.fit.sort(ord); out.clean = out.clean.sort((a, b) => a.note - b.note || (CLEAN[a.ready] || 9) - (CLEAN[b.ready] || 9) || ord(a, b)).slice(0, 3);
    return out;
  }

  // 자리를 만드는 계획: 아직 입실하지 않은 예약을 가장 적게 옮긴다(건수를 1부터 하나씩 늘려 봄 → 처음 찾은 건수가 가장 적은 건수)
  function plan(S, rq) {
    const F = find(S, rq), t0 = Date.now(), lim = rq.ms || MS, max = rq.max || MAX, out = Object.assign({}, F, { plans: [], done: true, tried: 0, near: [], split: null });
    if (F.none || F.fit.some(x => !x.note)) return out;   // 바로 되는 방이 특이사항 방뿐이면 옮기는 길도 함께 찾는다
    const M = build(S), g = guest(M, rq), s = day(rq.from), by = M.by, ids = Object.keys(S.rooms).filter(r => okRoom(S, r));
    const end = last(S, M), was = {}, base = {}, cand = {}, rooms = r0 => cand[r0] || (cand[r0] = ids.filter(r => r !== r0 && same(S, r0, r)));
    by[g.r] = by[g.r].filter(o => o !== g); if (g.s < s) by[g.r].push({ r: g.r, s: g.s, e: s, fix: true });
    ids.concat(g.r).forEach(r => { base[r] = by[r]; was[r] = sq(by[r], M.t, end); });
    const shut = rq.oldOk ? "" : g.r;                       // 하자로 비운 방에는 다른 예약을 넣지 않는다(이미 있던 뒤 예약은 그대로)
    const me = { r: g.r, s, e: g.e, lead: 1 }; let over = false, tight = false;
    // 이동 건수가 같은 안의 순서: 오늘 오는 손님을 적게 옮김 → 고칠 방이 적음 → 빈틈 손해가 적음 → 달을 걸친 예약이 적음 → 늦게 올 손님
    const score = m => { const T1 = {}; let td = 0, ed = 0, soon = 1e9, loss = 0; m.forEach(o => { T1[o.at] = 1; T1[o.r] = 1; if (!o.lead) { if (o.s === M.t) td++; soon = Math.min(soon, o.s - M.t); } if (iso(o.s).slice(0, 7) !== iso(o.e - 1).slice(0, 7)) ed++; });
      const R = Object.keys(T1); R.forEach(r => { if (r === shut) return; const out1 = m.filter(o => o.r === r && !o.lead).map(o => o.s + "|" + o.e), L = base[r].filter(o => out1.indexOf(o.s + "|" + o.e) < 0).concat(m.filter(o => o.at === r)); loss += was[r] - sq(L, M.t, end); });
      return [m.length, td, R.length, loss, ed, -soon]; };
    const less = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
    const clash = (r, x) => { if (soft(S, r, x.s, x.e)) return null; const c = []; for (const o of by[r]) if (hit(o, x.s, x.e)) { if (o.fix || o.at) return null; c.push(o); } return c; };
    const free = x => { for (const r of rooms(x.r)) if (r !== shut && !by[r].some(o => hit(o, x.s, x.e)) && !soft(S, r, x.s, x.e)) return true; return false; };
    function go(q, rem, moved, sink) {                      // q = 갈 곳을 정해야 할 예약들
      if (!q.length) return sink(moved);
      if ((++out.tried & 255) === 0 && Date.now() - (tight || t0) > (tight ? TUNE : lim)) { if (!tight) over = true; return true; }
      if (!rem) for (const x of q) if (!free(x)) return false;
      const x = q[q.length - 1], rest = q.slice(0, -1), L = [];
      for (const r of rooms(x.r)) { if (r === shut) continue; const c = clash(r, x); if (c && c.length <= rem) L.push([c.length, r, c, c.length ? 0 : sq(by[r], M.t, end) - sq(by[r].concat(x), M.t, end)]); }
      L.sort((a, b) => a[0] - b[0] || a[3] - b[3]);
      for (const [n, r, c] of L) { const keep = by[r]; by[r] = keep.filter(o => c.indexOf(o) < 0); const y = { r: x.r, s: x.s, e: x.e, at: r }; by[r].push(y);
        const stop = go(rest.concat(c), rem - n, moved.concat(y), sink); by[r] = keep; if (stop) return true; }
      return false;
    }
    const now = s === M.t;
    // 같은 타입 안에서만 옮기므로 밤마다 빈방 수는 그대로다 → 손님이 묵을 밤 가운데 빈방이 하나도 없는 밤이 있으면 어떻게 옮겨도 안 된다(바로 거름). full = 그 밤들(화면에 까닭으로 보임)
    const L0 = shut ? rooms(g.r) : rooms(g.r).concat(g.r); out.full = []; for (let d = s; d < g.e; d++) if (L0.every(q => soft(S, q, d, d + 1) || by[q].some(o => hit(o, d, d + 1)))) out.full.push(iso(d));
    // 방마다 옮기는 건수가 가장 적은 안을 찾고(찾기), 같은 건수 안에서 더 나은 자리가 있는지 마저 본다(고르기 — 시간이 다 되면 그때까지의 가장 나은 안)
    const found = [], had = {}, run = (r, k, sink) => { const c = clash(r, me); if (!c || !c.length || c.length > k) return; const keep = by[r]; by[r] = keep.filter(o => c.indexOf(o) < 0); const y = { r: g.r, s, e: g.e, at: r, lead: 1 }; by[r].push(y); go(c, k - c.length, [y], m => m.length === k + 1 && sink(m)); by[r] = keep; };
    for (let k = 1; k <= max && !over && !out.full.length && found.length < WANT; k++) for (const r of rooms(g.r)) {
      if (had[r] || (now && ((S.ready || {})[r] || "ready") !== "ready")) continue;
      run(r, k, m => { found.push({ r, k, m: m.slice(), v: score(m) }); had[r] = 1; return true; }); if (over) break;
    }
    if (found.length) { tight = Date.now(); found.sort((a, b) => less(a.v, b.v) ? -1 : less(b.v, a.v) ? 1 : 0).forEach(f => run(f.r, f.k, m => { const v = score(m); if (less(v, f.v)) { f.v = v; f.m = m.slice(); } return false; })); out.tuned = Date.now() - tight <= TUNE; }
    found.sort((a, b) => less(a.v, b.v) ? -1 : less(b.v, a.v) ? 1 : 0).forEach(f => { const p = pack(S, f.r, f.m, f.k, M.t); p.loss = f.v[3]; p.rooms = f.v[2]; out.plans.push(p); });
    out.done = !over; out.ms = Date.now() - t0;
    out.plans = out.plans.filter(p => verify(S, p).ok).slice(0, WANT);
    if (!out.plans.length) near(S, rq, out, g, s);
    return out;
  }
  function pack(S, to, mv, k, t) {
    const moves = mv.map(m => ({ from: m.r, to: m.at, s: iso(m.s), e: iso(m.e), lead: !!m.lead, month: iso(m.s).slice(0, 7) !== iso(m.e - 1).slice(0, 7), year: iso(m.s).slice(0, 4) !== iso(m.e - 1).slice(0, 4), today: m.s === t }));
    return { to, count: k, moves, steps: order(moves), edge: moves.filter(m => m.month).length, soon: Math.min.apply(null, mv.slice(1).map(m => m.s)) - t };
  }
  // 예약표에서 고칠 순서: 갈 자리가 이미 빈 것부터. 서로 물린 것(맞바꾸기)은 swap 표시 — 두 칸을 함께 고쳐야 한다
  function order(moves) {
    const L = moves.map(m => Object.assign({}, m, { a: day(m.s), b: day(m.e) })), out = []; let rn = 0;
    while (L.length) { let i = L.findIndex(m => !L.some(o => o !== m && o.from === m.to && o.a < m.b && m.a < o.b)); const swap = i < 0; if (swap) { i = 0; rn++; }
      const take = swap ? ring(L) : [L[i]]; take.forEach(m => { L.splice(L.indexOf(m), 1); const o = Object.assign({}, m, { swap }); if (swap) o.ring = rn; delete o.a; delete o.b; out.push(o); }); }
    return out;
  }
  // 함께 고칠 묶음 = 그 예약이 비켜야 하는 상대를 끝까지 따라간 것 가운데 가장 작은 묶음(상대가 둘 이상이어도 빠지지 않게)
  function ring(L) { let best = null; L.forEach(m => { const set = [m]; for (let i = 0; i < set.length; i++) L.forEach(o => { if (set.indexOf(o) < 0 && o.from === set[i].to && o.a < set[i].b && set[i].a < o.b) set.push(o); }); if (!best || set.length < best.length) best = set; }); return best; }

  // 마지막 검사 — 계산과 다른 방법으로: 옮긴 뒤 모든 방 · 모든 밤을 하나씩 세어 두 번 쓰인 밤이 있는지, 예약이 사라지거나 늘지 않았는지, 옮기면 안 되는 예약이 섞였는지
  function verify(S, p) {
    const M = build(S), clash = [], cells = {}, why = [], put = (r, a, b) => { for (let d = a; d < b; d++) { const k = r + "|" + d; if (cells[k]) clash.push([r, iso(d)]); cells[k] = 1; } };
    const mv = p.moves.map(m => ({ from: m.from, to: m.to, a: day(m.s), b: day(m.e), lead: m.lead, u: 0 })); let n0 = 0, n1 = 0;
    Object.keys(S.rooms).forEach(r => ((S.stays || {})[r] || []).forEach(x => { const a = day(x[0]), b = day(x[1]); if (b <= M.t) return; const m = mv.find(q => !q.u && q.from === r && q.b === b && (q.lead ? q.a >= a && q.a < b : q.a === a));
      n0 += b - a; if (!m) { put(r, a, b); return; } m.u = 1; const o = M.by[r].find(q => q.s === a && q.e === b); if (!m.lead && o && o.fix) why.push("옮길 수 없는 예약"); if (m.a > a) put(r, a, m.a); put(m.to, m.a, b); }));
    n1 = Object.keys(cells).length + clash.length;
    mv.forEach(m => { if (!m.u) why.push("예약표에 없는 예약"); if (!S.rooms[m.to] || !okRoom(S, m.to)) why.push("쓸 수 없는 방"); else if (!same(S, m.from, m.to)) why.push("타입이 맞지 않는 방"); if (S.rooms[m.to] && soft(S, m.to, m.a, m.b)) why.push("특이사항 칸"); }); if (n0 !== n1) why.push("밤 수가 다름");
    return { ok: !clash.length && !why.length, clash, why, nights: n1 };
  }
  // 답이 없을 때: 며칠까지 되는 방 · 중간에 한 번 옮기는 길
  function near(S, rq, out, g, s) {
    const M = build(S), now = s === M.t, L = Object.keys(S.rooms).filter(r => r !== rq.room && okRoom(S, r) && same(S, rq.room, r) && !soft(S, r, s, g.e) && !(now && ((S.ready || {})[r] || "ready") !== "ready"));
    out.near = L.map(r => { let e = g.e; M.by[r].forEach(o => { if (hit(o, s, g.e)) e = Math.min(e, Math.max(o.s, s)); }); return { room: r, nights: e - s, until: iso(e), short: g.e - e }; }).filter(x => x.nights > 0).sort((a, b) => b.nights - a.nights).slice(0, 3);
    const all = Object.keys(S.rooms).filter(r => r !== rq.room && okRoom(S, r) && same(S, rq.room, r) && !soft(S, r, s, g.e));
    for (const a of out.near) { const m = day(a.until), b = all.filter(r => r !== a.room && !M.by[r].some(o => hit(o, m, g.e)))[0]; if (b) { out.split = { a: a.room, b, on: a.until }; break; } }
  }
  // 순서대로 한 건씩 고쳐도 중간에 겹치지 않는가(맞바꾸기 swap은 이어진 묶음을 한 번에). 되돌리면 처음과 같은가
  function replay(S, p) {
    const t = day(S.today), at = {}, bad = [], key = () => Object.keys(at).sort().join(); Object.keys(S.rooms).forEach(r => ((S.stays || {})[r] || []).forEach(x => { for (let d = Math.max(t, day(x[0])); d < day(x[1]); d++) at[r + "|" + d] = 1; }));
    const first = key(), put = (L, f, g) => { L.forEach(m => { for (let d = day(m.s); d < day(m.e); d++) { if (!at[m[f] + "|" + d]) bad.push("빈 칸을 옮김"); delete at[m[f] + "|" + d]; } }); L.forEach(m => { for (let d = day(m.s); d < day(m.e); d++) { if (at[m[g] + "|" + d]) bad.push(m[g] + " " + iso(d)); at[m[g] + "|" + d] = 1; } }); };
    const G0 = []; p.steps.forEach((m, i) => { if (m.swap && i && p.steps[i - 1].swap && p.steps[i - 1].ring === m.ring) G0[G0.length - 1].push(m); else G0.push([m]); });
    G0.forEach(L => put(L, "from", "to")); G0.slice().reverse().forEach(L => put(L, "to", "from")); if (key() !== first) bad.push("되돌린 뒤 다름");
    return { ok: !bad.length, bad };
  }
  // 진행 체크: 직원이 예약표를 고친 뒤 연동된 날짜에서 그 이동이 보이는가. 옮긴 자리에 들어온 다른 예약을 옛 예약으로 잘못 보지 않게, 시작할 때의 날짜와 다 고친 뒤의 날짜를 견줘 무엇을 볼지 미리 정한다
  //   see: t = 새 방에 나타나야 함 · f = 옛 방에서 없어져야 함 · "" = 날짜가 같은 예약끼리 바꿔서 날짜로는 알 수 없음(직원이 직접 누름). a0 = 손님의 원래 입실일
  const nTo = (L, m) => (L || []).filter(x => !x[2] && x[1] === m.e && (m.lead ? x[0] <= m.s && x[0] >= m.a0 : x[0] === m.s)).length, nFrom = (L, m) => (L || []).filter(x => !x[2] && x[1] === m.e && x[0] === m.a0).length;
  function mark(stays, steps) {
    const A = {}, get = r => A[r] || (A[r] = ((stays || {})[r] || []).slice()), L = steps.map(m => { const g = m.lead && ((stays || {})[m.from] || []).find(x => !x[2] && x[0] <= m.s && x[1] === m.e); return Object.assign({}, m, { a0: g ? g[0] : m.s }); });
    L.forEach(m => { const a = get(m.from), i = a.findIndex(x => !x[2] && x[0] === m.a0 && x[1] === m.e); if (i >= 0) a.splice(i, 1); if (m.a0 < m.s) a.push([m.a0, m.s]); }); L.forEach(m => get(m.to).push([m.s, m.e]));
    return L.map(m => { const t0 = nTo((stays || {})[m.to], m), t1 = nTo(A[m.to], m), f0 = nFrom((stays || {})[m.from], m), f1 = nFrom(A[m.from], m); return Object.assign(m, { see: (t1 > t0 ? "t" : "") + (f1 < f0 ? "f" : ""), nt: t1, nf: f1 }); });
  }
  const moved = (m, to, from) => !!m.see && (m.see.indexOf("t") < 0 || nTo(to, m) >= m.nt) && (m.see.indexOf("f") < 0 || nFrom(from, m) <= m.nf);

  OPS.Tetris = { find, kind, plan, verify, replay, mark, moved, day, iso, LONG, MAX };
  if (typeof module !== "undefined" && module.exports) module.exports = OPS.Tetris;
})(typeof window !== "undefined" ? window : globalThis);
