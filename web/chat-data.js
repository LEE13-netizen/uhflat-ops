/* [web] 2026-12-18 업무 채팅 데이터 층(그리기와 분리) — DB 규칙 0074 ~ 0078 · js/chatparse.js
   - 화면 모양(시안 v4 "운영 관제 센터", 대표 지시 2026-12-18)이 정해지기 전에도 바뀌지 않는 부분만 둔다: 읽기 · 실시간 · 읽음 · 보내기(해석 실어) · 기록 만들기 · 연결 · 고치기 · 「확인 필요」 · 업무별 상태 · 사전.
   - 기록 만들기는 보낸 사람 화면이 지금 쓰는 저장 함수로(OPS.Desk.request · OPS.Core.createTask · OPS.Desk.addLost) — 서버 권한 검사가 그대로 걸린다. 만든 뒤 chat_link(0076).
     서버가 남의 이름으로 기록을 만드는 길은 열지 않는다(설계 메모 11장 "기록 만들기", Ops 동의 2026-12-18).
   - 손님 정보: 시스템이 글에 덧붙이지 않는다. 해석 결과에 원문 없음(chatparse). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const COLS = "id,at,uid,name,dept,kind,body,lang,tr,rooms,bld,mention_uids,mention_depts,parse,parse_src,ref_col,ref_id,photos,reply_to,auto,deleted_at,deleted_by";
  const PAGE = 80;
  const REC = { deliv: "deliveries", defect: "tasks", lost: "lostFound" };
  const BN = { main: "본관", annex: "신관" };
  const sb = () => OPS.SB;
  const A = () => OPS.Auth || null;
  const missing = e => e && (e.code === "PGRST205" || e.code === "PGRST202" || e.code === "42P01" || e.code === "42883" || /Could not find the (table|function)|does not exist/.test(e.message || ""));
  const kerr = (e, d) => { const m = e && e.message; const x = new Error(m && /[가-힣]/.test(m) ? m : d); x.code = e && e.code; x.raw = m || ""; return x; };
  const cid = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const copy = v => Array.isArray(v) ? v.map(copy) : v && Object.getPrototypeOf(v) === Object.prototype ? Object.keys(v).reduce((o, k) => { o[k] = copy(v[k]); return o; }, {}) : v;
  const my = () => { const a = A(); return a ? { name: a.name || "", uid: a.uid || "", role: a.owner ? (a.dept || "FO") : a.dept } : null; };

  const D = {
    rooms: [], extra: [], on: null,      // on = true(0074 있음) · false(없음) · null(모름)
    async rpc(fn, args, d) { const { data, error } = await sb().rpc(fn, args); if (error) throw kerr(error, d || "처리하지 못했습니다. 잠시 뒤 다시 해 주세요."); return data; },
    // [web] 2026-12-20 채팅 글 사라짐 조사(운영 11:43 대표 글이 서버에 닿지 않음): 보내기에 시간 제한. 답이 없으면 요청을 끊고 "보내지 못함 [다시 보내기]"로.
    //   같은 보내기 번호(client_id)로 다시 보내므로, 늦게라도 첫 요청이 서버에 닿았으면 서버가 그 줄을 돌려준다(dup · 1줄, 0074 고유 색인)
    SEND_MS: 15000,
    async rpcT(fn, args, d, ms) {
      const c = typeof AbortController === "function" ? new AbortController() : null;
      let q = sb().rpc(fn, args); if (c && q && typeof q.abortSignal === "function") q = q.abortSignal(c.signal);
      let t; const late = new Promise((_, no) => { t = setTimeout(() => { try { if (c) c.abort(); } catch (e) {} const x = new Error(Math.round((ms || D.SEND_MS) / 1000) + "초 안에 서버 답이 없어 보내지 못했습니다. [다시 보내기]를 눌러 주세요(이미 갔으면 두 번 올라가지 않습니다)."); x.code = "TIMEOUT"; no(x); }, ms || D.SEND_MS); });
      try { const { data, error } = await Promise.race([q, late]); if (error) throw kerr(error, d || "처리하지 못했습니다. 잠시 뒤 다시 해 주세요."); return data; }
      finally { clearTimeout(t); }
    },

    // ---- 읽기 ----
    async latest(n) {
      const { data, error } = await sb().from("chat_msgs").select(COLS).order("id", { ascending: false }).limit(n || PAGE);
      if (error) { if (missing(error)) D.on = false; throw error; }
      D.on = true; return data || [];
    },
    async older(beforeId, n) {
      const { data, error } = await sb().from("chat_msgs").select(COLS).lt("id", beforeId).order("id", { ascending: false }).limit(n || PAGE);
      if (error) throw error; return data || [];
    },
    async since(afterId) {
      const { data, error } = await sb().from("chat_msgs").select(COLS).gt("id", afterId || 0).order("id", { ascending: true }).limit(500);
      if (error) throw error; return data || [];
    },
    async one(id) { const { data } = await sb().from("chat_msgs").select(COLS).eq("id", id).maybeSingle(); return data || null; },
    // 날짜별(보관함 「업무 대화」): 한국 날짜 하루 0시 ~ 24시
    async day(ymd) {
      const from = new Date(ymd + "T00:00:00+09:00").getTime();
      return this.range(from, from + 864e5);
    },
    // 시각 범위(ms) — 보관함 「업무 대화」의 "어제 야간 근무 이어 보기" · 인수인계 "이 근무 대화"(설계 메모 2판 D)
    async range(fromMs, toMs) {
      const { data, error } = await sb().from("chat_msgs").select(COLS).gte("at", new Date(fromMs).toISOString()).lt("at", new Date(toMs).toISOString()).order("id", { ascending: true }).limit(3000);
      if (error) throw error; return data || [];
    },
    // 한 객실 · 시각 범위(ms)의 글 — 손님 장부 「이 투숙 기간 기록」(결정 419). 글 안 호수(rooms, 객실 id)로만 찾는다(손님 이름으로 찾지 않음). 읽기 권한은 서버 RLS 그대로
    async room(rid, fromMs, toMs) {
      const { data, error } = await sb().from("chat_msgs").select(COLS).contains("rooms", [rid]).gte("at", new Date(fromMs).toISOString()).lt("at", new Date(toMs).toISOString()).order("id", { ascending: true }).limit(500);
      if (error) throw error; return data || [];
    },
    async lastRead() {
      const a = A(); if (!a) return 0;
      if (a.kind !== "personal") { try { return +(localStorage.getItem("ops.chat.read." + a.uid) || 0); } catch (e) { return 0; } }
      const { data } = await sb().from("chat_reads").select("last_id").eq("uid", (G.OPS_VIEW && OPS_VIEW.on() && OPS_VIEW.real() || a).uid).maybeSingle();
      return data ? +data.last_id || 0 : 0;
    },
    async markRead(id) {
      const a = A(); if (!a || !id) return;
      if (a.kind !== "personal") { try { localStorage.setItem("ops.chat.read." + a.uid, String(id)); } catch (e) {} return; }
      try { await sb().rpc("chat_read", { p_last: id }); } catch (e) {}
    },
    async people() {
      try { const { data } = await sb().from("profiles").select("user_id,name,title,active").eq("active", true).order("name").limit(300); return data || []; } catch (e) { return []; }
    },
    subscribe(onInsert, onUpdate, onSub) {
      return sb().channel("chat:msgs")
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_msgs" }, p => onInsert && onInsert(p.new))
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_msgs" }, p => onUpdate && onUpdate(p.new))
        .subscribe(s => { if (s === "SUBSCRIBED" && onSub) onSub(); });
    },

    // ---- 해석 재료: 객실 목록 · 추가 사전 ----
    // 객실 목록을 다 읽기 전에 보낸 글은 "1208호는 어느 동?"이 됨(2026-12-20 조사 덤 6, 시험 DB 글 2311) → 보내기는 목록을 기다린다(roomsWait, 최대 4초)
    roomsP: null,
    loadRooms() { D.roomsP = D._loadRooms(); return D.roomsP; },
    async roomsWait(ms) {
      if (D.rooms.length) return;
      const p = D.roomsP || D.loadRooms();
      await Promise.race([p.catch(() => {}), new Promise(r => setTimeout(r, ms || 4000))]);
    },
    async _loadRooms() {
      try {
        const { data } = await sb().from("ops_docs").select("data").eq("col", "property").eq("id", "main").maybeSingle();
        D.rooms = data && data.data && data.data.rooms ? Object.keys(data.data.rooms) : [];
      } catch (e) { D.rooms = []; }
      return D.rooms;
    },
    async loadDict() {
      try { const { data } = await sb().from("chat_dict").select("id,phrase,kind,item,added_name,added_at").is("removed_at", null).order("id"); D.extra = data || []; }
      catch (e) { D.extra = []; }
      return D.extra;
    },
    // [web] 2026-12-21 재고(결정 389 · 0092): 「기타」 품목 이름도 채팅 해석 낱말로(stock_items — 재고 화면에서 더한 이름, 원칙 4). 표가 없으면(0092 전) 빈 목록
    stockItems: [],
    async loadStockItems() {
      try { const { data, error } = await sb().from("stock_items").select("id,cat,name,unit,on_").order("sort"); if (error) throw error; D.stockItems = (data || []).filter(x => x.on_); }
      catch (e) { D.stockItems = []; }
      return D.stockItems;
    },
    // 재고 확정(0092): 보낸 사람 + 물어본 사람(묻는 글이 없으면 재고 관리자) — 서버가 쪽 · 권한을 정함
    stockConfirm(id) { return D.rpc("stock_chat_confirm", { p_msg: id }, "확정하지 못했습니다. 다시 눌러 주세요."); },
    stockUndo(id) { return D.rpc("stock_chat_undo", { p_msg: id }, "되돌리지 못했습니다."); },
    async stockStatus(ids) { try { return (await D.rpc("stock_chat_status", { p_ids: ids })) || {}; } catch (e) { return {}; } },
    // 지금(시험이 시각을 고정할 수 있게 한 곳) · 한국 시각 "HH:MM"
    now: () => Date.now(),
    hm(at) { const t = at == null ? D.now() : new Date(at).getTime(); return new Date((isFinite(t) ? t : D.now()) + 9 * 3600e3).toISOString().slice(11, 16); },
    ymd(at) { const t = at == null ? D.now() : new Date(at).getTime(); return new Date((isFinite(t) ? t : D.now()) + 9 * 3600e3).toISOString().slice(0, 10); },
    // [web] 2026-12-25 대표 지시 "하단에 비품관리는 뺴버려": 비품(생수 · 휴지 …) 재고는 세지 않는다 — 확정해도 볼 화면이 없음.
    //   비품만 있는 재고 글 = 대화(글로만 남음, 확인 필요에 안 올라감) · 린넨과 섞인 글 = 린넨만 재고로. 뺀 줄은 sup에(화면 표시용, 서버로 안 보냄)
    SUPPLY: ["water", "roll", "tissue", "pillow", "blanket", "topper", "detergent", "bag", "hanger", "iron", "mat", "scent"],
    isSup(id) { const x = (D.stockItems || []).find(i => i.id === id); return x ? x.cat === "supply" : D.SUPPLY.includes(id); },
    noSup(p) {
      if (!p || p.kind !== "stock") return p;
      const L = p.lines || [], sup = L.filter(l => D.isSup(l.id)); if (!sup.length) return p;
      return sup.length === L.length ? Object.assign({ kind: "chat", sup }, p.urgent ? { urgent: true } : {}, p.sos ? { sos: p.sos } : {}) : Object.assign({}, p, { lines: L.filter(l => !D.isSup(l.id)), sup });
    },
    // opt.replyTo = 답장한 글의 해석(재고 물음이면 그 품목 순서로 짝짓기) · opt.at = 글을 쓴 시각(이미 올린 글을 다시 읽을 때 — "오늘은 지난 시간"은 쓴 때 기준)
    parse(text, opt) {
      const P = OPS.ChatParse; if (!P) return null;
      const items = OPS.Desk ? OPS.Desk.ITEMS.concat(OPS.Desk.TASKS) : [];
      const a = A();
      const ctx = { rooms: D.rooms, bld: OPS.chatWorkB ? OPS.chatWorkB() : "", home: a && a.homeB || "", items, extra: D.extra,
        stockItems: (D.stockItems || []).filter(x => x.cat === "etc"), stockIds: (D.stockItems || []).map(x => x.id), now: D.hm(opt && opt.at), today: D.ymd(opt && opt.at), replyTo: opt && opt.replyTo || null, noStock: !(D.stockItems || []).length };   // 0092 전(재고 품목 표 없음)이면 재고로 읽지 않음 — 지금과 같음
      const run = () => D.noSup(P.parseMany ? P.parseMany(text, ctx) : P.parse(text, ctx));   // 호수가 둘 이상이면 건마다 나눔(결정 350 = 가) — 하나면 parse와 같음
      if (ctx.replyTo) return run();
      // [web] 2026-12-28 질문 570(휴대폰 버벅임): 채팅을 한 번 그릴 때 글마다 여러 번(80개면 560번) 처음부터 다시 읽던 것 → 같은 글 · 같은 재료면 읽어 둔 결과.
      //   재료(객실 목록 · 사전 · 재고 품목 · 불출 품목 · 근무 동 · 쓴 시각)가 하나라도 바뀌면 다시 읽는다. 돌려줄 때는 늘 사본(부르는 쪽이 고쳐 써도 다음 결과가 안 바뀜)
      const C = D.parseC, src = [P, D.rooms, D.extra, D.stockItems, items.length];
      if (!C.src || src.some((x, i) => x !== C.src[i]) || C.m.size > 3000) { C.src = src; C.m = new Map(); }
      const key = [ctx.bld, ctx.home, ctx.now, ctx.today, text].join("\u0001");
      if (!C.m.has(key)) C.m.set(key, run());
      return copy(C.m.get(key));
    },
    parseC: { src: null, m: new Map() },

    // ---- 보내기 ----
    // 돌려줌 { id, dup, parse(보낸 해석), made?: {col, id} | err?: 이유 }
    async send(body, opt) {
      opt = opt || {};
      const k = opt.key || cid();
      if (opt.parse === undefined) await D.roomsWait();
      const pz = opt.parse !== undefined ? opt.parse : D.parse(body, { replyTo: opt.replyParse || null });
      // 규칙이 못 잡은 글(kind none, need 없음)은 해석을 싣지 않는다 → 서버가 AI에 보낼지 정한다(0075 · 0078). 대화(chat) · 호수 없음(need)은 싣는다
      const slim = q => q.kind === "stock" ? { kind: "stock", ask: q.ask || undefined, b: q.b || undefined, lines: q.lines, urgent: q.urgent, need: q.need } : Object.assign({ kind: q.kind, room: q.room, rid: q.rid, items: q.qx ? [] : q.items, how: q.how, urgent: q.urgent, need: q.need },   // qx(99 초과 · 못 읽은 수): 서버가 99로 자르므로(0092 chat_parse_one) 틀린 수를 남기지 않게 품목을 비워 보냄 — 결과 줄은 글을 다시 읽어 실제 수를 보임(badQty)
        q.kind === "clean" ? { from: q.from, to: q.to, kinds: q.kinds, only: q.only, pm: q.pm } : {}, q.sos ? { sos: q.sos } : {});   // sos = 사람 안전 종류(결정 485, DB 규칙 0103) — 0103 전 서버는 이 칸만 버림
      // 청소 요청 칸(결정 326) — 서버는 DB 규칙 0082부터 받음, 그 전에는 서버가 해석을 비움
      // 여러 건(350): 건마다 같은 칸만(조각 글 frag는 보내지 않음 — 원문은 글 본문에만). 서버 0088 전에는 서버가 해석을 비움 → 화면이 글을 다시 읽어 결과 줄을 보임
      const sendParse = !pz || (pz.kind === "none" && !pz.need && !pz.sos) ? null : pz.kind === "multi" ? Object.assign({ kind: "multi", urgent: pz.urgent, list: pz.list.map(slim) }, pz.sos ? { sos: pz.sos } : {}) : slim(pz);
      const r = await D.rpcT("chat_send", { p_body: body, p_client_id: k, p_mentions: opt.mentions || [], p_reply: opt.reply || null, p_parse: sendParse }, "보내지 못했습니다. 연결을 확인하고 다시 보내 주세요.", D.SEND_MS);
      const out = { id: r && r.id, dup: !!(r && r.dup), key: k, parse: pz };
      // 다시 보내기로 이미 있던 줄(dup)이 와도 기록 만들기는 한다 — 첫 요청이 글만 남기고 끊겼을 수 있음. make는 이미 연결된 글이면 그대로 돌려줌(겹침 없음)
      // 2026-12-22 리허설 B4: 확인 필요(need — "수건 셋" 같은 애매한 수 · 두 동 같은 호수 등)인 한 건 글은 여러 건 글과 같이 기록을 바로 만들지 않는다(결정 411 · 293 ③ — 사람이 결과 줄 · 「확인 필요」에서 1번 정리)
      if (out.id && pz && REC[pz.kind] && !pz.need) {
        try { out.made = await D.make(out.id, body, pz); } catch (e) { out.err = e.message; out.errs = [{ msg: e.message }]; }   // errs = 어느 건이 왜 안 됐는지 → 화면이 그 글 결과 줄에 보임(재검수 A18)
      }
      if (out.id && pz && pz.kind === "multi") {   // 건마다 기록 → 연결(한 건이 실패해도 나머지는 만듦 — 실패한 건은 「확인 필요」 · 결과 줄 [다시 만들기])
        out.made = []; out.errs = []; const errs = [];
        for (let i = 0; i < pz.list.length; i++) {
          const q = pz.list[i]; if (q.need) continue;
          try {
            if (REC[q.kind]) out.made.push(Object.assign({ idx: i }, await D.make(out.id, q.frag || body, q, i)));
            else if (q.kind === "clean" && q.rid && D.canClean()) await D.applyClean(out.id, q);
          } catch (e) { errs.push((q.room || "") + " " + e.message); out.errs.push({ idx: i, msg: e.message }); }
        }
        if (errs.length) out.err = errs.join(" / ");
      }
      if (out.id && !out.dup && pz && pz.kind === "clean" && !pz.need && pz.rid && D.canClean()) {
        try { out.clean = await D.applyClean(out.id, pz); } catch (e) { out.err = e.message; out.errs = [{ msg: e.message }]; }
      }
      return out;
    },

    // 자동으로 기록하면 안 되는 수(2026-12-22 "생수 100병 → 1병" 고침): [{ id, n(실제로 읽은 수) | null(못 읽음), unit, raw }] 또는 null
    //   AI 해석 = 품목 수가 그대로 100 이상, 규칙 해석 = 서버에 품목이 비어 있음 → 이 기기에서 같은 글을 다시 읽음(idx = 여러 건 글의 그 건, 호수가 같을 때만)
    badQty(pz, body, idx) {
      if (!pz || pz.kind !== "deliv") return null;
      if (pz.qx) return pz.qx;
      const P = OPS.ChatParse || {}, max = pz.need ? P.QMAX || 99 : P.QCAP || 999, big = (pz.items || []).filter(x => x.qty > max).map(x => ({ id: x.id, n: x.qty, unit: "", raw: "" }));
      if (big.length) return big;
      if (pz.need !== "check" || (pz.items || []).length || !body) return null;
      const g = D.parse(body), q = g && g.kind === "multi" ? g.list[idx || 0] : g;
      return q && q.qx && q.room === pz.room ? q.qx : null;
    },
    // 100~999(대표 결정 465 = 가): 사람이 1번 확인하면 그 수 그대로 기록. 돌려줌 = 확인할 품목 [{id, qty, unit}] 또는 null(1,000 이상 · 못 읽은 수 · 동이나 방을 모르는 글)
    okQty(pz, body, idx) {
      const L = pz && pz.need === "check" && pz.rid ? D.badQty(pz, body, idx) : null, cap = OPS.ChatParse && OPS.ChatParse.QCAP || 999;
      if (!L || L.some(x => x.n == null || x.n > cap)) return null;
      let src = pz; if (!(pz.items || []).length || pz.qx) { const g = pz.qx ? pz : D.parse(body), q = g && g.kind === "multi" ? g.list[idx || 0] : g; if (!q || q.amb || q.room !== pz.room) return null; src = q; }
      return (src.items || []).map(x => ({ id: x.id, qty: x.qty, unit: (L.find(y => y.id === x.id) || {}).unit || "" }));
    },
    // [생수 100병 불출] 1번: 해석을 그 수로 고쳐 저장 → 서버가 돌려준 수가 같을 때만 기록. 0097 전 서버는 99로 줄여 돌려줌 → 원래대로 두고 기록하지 않음
    async confirmQty(msgId, body, idx) {
      const cur = await D.one(msgId), whole = cur && cur.parse, multi = !!(whole && whole.kind === "multi"), pz = multi ? (whole.list || [])[idx || 0] : whole;
      const items = pz && D.okQty(pz, body, multi ? idx || 0 : undefined); if (!items) throw new Error("이미 정리됐거나 확인할 수 없는 글입니다 — 화면을 새로 확인해 주세요");
      const fix = Object.assign({}, pz, { items: items.map(x => ({ id: x.id, qty: x.qty })) }); delete fix.need; delete fix.qx;
      const next = multi ? Object.assign({}, whole, { list: whole.list.map((q, i) => i === (idx || 0) ? fix : q) }) : fix;
      const got = await D.edit(msgId, next), g = got && got.kind === "multi" ? (got.list || [])[idx || 0] : got;
      const key = L => (L || []).map(x => x.id + "=" + x.qty).sort().join();
      if (!g || g.need || key(g.items) !== key(fix.items)) {
        try { await D.edit(msgId, whole); } catch (e) {}
        throw new Error("서버가 아직 100개 이상을 받지 못해 기록하지 않았습니다 — 99까지로 나눠 적어 주세요");
      }
      const loc = multi ? D.parse(body) : null, lq = loc && loc.kind === "multi" ? loc.list[idx || 0] : null;
      return D.make(msgId, lq && lq.room === fix.room && lq.frag || body, Object.assign({}, fix, (multi ? lq && lq.done : (D.parse(body) || {}).done) ? { done: true } : {}), multi ? idx || 0 : undefined);
    },
    // 글에 쓴 동에 그 호수가 없는 건(재검수 D1): "main" · "annex" · 없으면 ""
    noBld(m, idx) {
      if (!m || !m.body || !/본관|신관|본|신|main|new|annex/i.test(m.body)) return "";
      const g = D.parse(m.body, { at: m.at }), q = g && (g.kind === "multi" ? g.list[idx == null ? 0 : idx] : g); return q && q.nobld || "";
    },
    // 다른 동에는 그 호수가 있을 때 [신관 1206호로] 1번(Ops 판단 2026-12-23): 그 동 "main" · "annex", 수 · 물건이 분명하지 않으면 ""
    otherBld(m, idx) {
      const nb = D.noBld(m, idx); if (!nb) return "";
      const g = D.parse(m.body, { at: m.at }), q = g.kind === "multi" ? g.list[idx == null ? 0 : idx] : g, b = nb === "main" ? "annex" : "main";
      return q && !q.nbx && !q.amb && ["deliv", "defect", "lost"].includes(q.kind) && D.rooms.includes(b + "-" + q.room) ? b : "";
    },
    // 기록에 안 쓰인 요청 토막(재검수 2026-12-23 N3 · N6 · N7, chatparse left): 서버에는 없는 글이라 이 기기에서 같은 글을 다시 읽음(호수가 같을 때만). 없으면 ""
    doneSay: t => !!(OPS.ChatParse && OPS.ChatParse.doneSay && OPS.ChatParse.doneSay(t)),   // "입실 완료 · 갖다 드렸어요"처럼 알리기만 하는 글
    leftC: new Map(),
    // "1203 생수 취소요": 그 방 · 그 물건의 오늘 열린 불출 찾기 → 하나면 취소. 여럿 · 없음 = 하지 않고 까닭을 알림. 저장 = 지금 취소 함수(서버 규칙이 다시 판정)
    cxlOf(m, idx) { if (!m || !m.body || m.parse_src === "ai" || m.parse_src === "edit") return null; const g = D.parse(m.body, { at: m.at }), q = g && (g.kind === "multi" ? g.list[idx == null ? -1 : idx] : idx == null ? g : null); return q && q.cxl && q.rid ? { rid: q.rid, ids: q.cxl } : null; },
    async cxlFind(c) { const Dk = OPS.Desk, L = (await OPS.Store.all("deliveries")).filter(x => x && x.roomId === c.rid && x.date === OPS.ymd(Date.now()) && Dk.isOpen(x) && c.ids.some(k => (x.items || {})[k])); return L; },
    leftTxt(m, idx) {
      if (!m || !m.body || m.parse_src === "ai" || (m.parse && !m.parse.kind)) return "";
      const ck = m.id + "|" + m.at + "|" + m.body + "|" + (D.rooms || []).length + "|" + (OPS.chatWorkB ? OPS.chatWorkB() : ""); let g = D.leftC.get(ck);   // 화면을 그릴 때마다 다시 읽지 않게(글 하나 약 2ms)
      if (g === undefined) { if (D.leftC.size > 400) D.leftC.clear(); g = D.parse(m.body, { at: m.at }); D.leftC.set(ck, g); }
      const q = g && (g.kind === "multi" ? g.list[idx == null ? -1 : idx] : idx == null ? g : null), s = m.parse && (idx == null ? m.parse : (m.parse.list || [])[idx]);
      return q && q.left && (!s || (s.kind === "none" && s.need === "check" && (s.room || "") === (q.room || ""))) ? q.left : "";
    },
    // [불출로 · 시설로 · 그냥 대화] 1번: 그 건 해석을 고쳐 저장 → 기록 → 연결. 불출은 품목 목록에 없는 물건이라 글을 「기타」 칸에
    async fixLeft(m, idx, kind, txt) {
      const cur = await D.one(m.id), whole = cur && cur.parse || null, multi = idx != null, L = multi ? whole && whole.kind === "multi" ? whole.list : (D.parse(m.body, { at: m.at }) || {}).list || [] : null;
      const s = multi ? L[idx] : whole; if (multi && !s) throw new Error("고칠 건을 찾지 못했습니다 — 화면을 새로 확인해 주세요");
      if (multi ? s.kind !== "none" : (cur && cur.ref_id) || (whole && whole.kind !== "none")) throw new Error("이미 정리된 글입니다");
      const rid = (s && s.rid) || (D.parse(m.body, { at: m.at }) || {}).rid || (!multi && !D.noBld(m) && (m.rooms || []).length === 1 ? m.rooms[0] : ""), room = String(rid).split("-").slice(1).join("-") || (s && s.room) || "";
      if (kind !== "none" && !rid) throw new Error("어느 동인지 몰라 기록하지 않았습니다 — 본관 · 신관을 붙여 다시 보내 주세요");
      const q = { kind, room, rid, items: [] }, slim = x => { const o = Object.assign({}, x); ["frag", "qx", "why", "amb", "nq", "more", "tq", "left", "done", "nobld", "nbx", "cxl", "back"].forEach(k => delete o[k]); return o; };
      await D.edit(m.id, multi ? { kind: "multi", urgent: whole && whole.urgent, list: L.map((x, i) => i === idx ? q : slim(x)) } : q);
      return kind === "none" ? null : D.make(m.id, txt || m.body, Object.assign({}, q, kind === "deliv" ? { other: String(txt || "").replace(/\s+/g, " ").trim().slice(0, 80) } : {}), multi ? idx : undefined);
    },
    // 어느 방 것인지 모르는 건("1203 1204 생수 2병", 2026-12-22): 규칙 해석의 amb는 서버에 없음 → 이 기기에서 같은 글을 다시 읽음(호수가 같을 때만)
    ambRoom(pz, body, idx) {
      if (!pz || pz.need !== "check") return false; if (pz.amb) return true; if (!body) return false;
      const g = D.parse(body), q = g && g.kind === "multi" ? g.list[idx || 0] : null;
      return !!(q && q.amb && q.room === pz.room);
    },
    // 해석 결과로 기록 만들기 → 연결. 이미 연결됐으면 그대로
    //   idx = 여러 건 글의 몇 번째 건(결정 350, DB 규칙 0088) — 없으면 한 건 글(지금과 같음)
    half: new Map(),
    // 채팅에서 만든 시설 업무의 글 = 120자까지(업무 제목 한도와 같음). 예전에는 40자에서 잘려 "저녁 7시 이후에 와 달라"가 시설에 안 갔다(2026-12-28 질문 570 대표 답 "둘 다 고치기").
    //   비번 · 카드 번호는 자르기 전에 가린다(잘린 조각은 못 알아봄). 넘치면 끝에 … — 전체 글은 채팅에
    workTitle(body) { const t = String(body || "").replace(/\s+/g, " ").trim(), m = OPS.mask ? OPS.mask(t) : t; return m.length > 120 ? m.slice(0, 119) + "…" : m; },
    async make(msgId, body, pz, idx) {
      const col = REC[pz && pz.kind]; if (!col) return null;
      const me = my(); if (!me || !A() || A().kind !== "personal") throw new Error("개인 계정만 기록을 만듭니다");
      if (idx != null) { const ln = await D.linkOf(msgId, idx); if (ln) return { col: ln.col, id: ln.ref, already: true }; }
      else { const cur = await D.one(msgId); if (cur && cur.ref_id) return { col: cur.ref_col, id: cur.ref_id, already: true }; }
      if (!pz.rid) throw new Error("→ 호수를 넣으면 " + (pz.kind === "deliv" ? "불출" : pz.kind === "defect" ? "시설 업무" : "분실물") + "로 보냅니다");
      const b = String(pz.rid).split("-")[0], no = String(pz.rid).split("-").slice(1).join("-");
      // 기록은 만들었는데 글에 연결만 못 한 건 → [다시 만들기]는 새로 만들지 않고 그 기록에 연결만(재검수 A18, 두 번 만들어지지 않게)
      const hk = msgId + ":" + (idx != null ? idx : "") + ":" + col + ":" + pz.rid, half = D.half.get(hk);
      let made = half || null;
      if (half) { if (half.todo) { await OPS.Desk.done(Object.assign({}, half), me); half.todo = false; half.doneNow = true; } }
      else if (pz.kind === "deliv") {
        if (!OPS.Desk) throw new Error("불출 기능을 불러오지 못했습니다");
        if (D.badQty(pz, body, idx)) throw new Error("수량을 그대로 기록할 수 없어 불출을 만들지 않았습니다(확인 없이 99까지, 확인하면 999까지) — 수를 확인해 주세요");   // 1 · 99로 줄여 기록하지 않음
        const items = {}, tasks = {};
        (pz.items || []).forEach(x => { if (OPS.Desk.TASKS.some(t => t.id === x.id)) tasks[x.id] = true; else if (OPS.Desk.ITEMS.some(t => t.id === x.id)) items[x.id] = x.qty || 1; });
        // 같은 불출 겹침 막기(대표 결정 354 = 가, 50명 동시 사용 점검 2): 오늘 같은 방 · 같은 품목(할 일 포함)의 열린 불출이 있으면 새로 만들지 않고 거기에 연결
        //   한계: 거의 같은 순간(서로 저장 전)이면 못 막는다 — 그래도 기록은 사라지지 않음. 이미 한 불출(331)은 그대로 새 기록
        const same = !pz.done && !pz.other ? await D.openSameDeliv(pz.rid, items, tasks, D.askHint(pz, body)) : null;   // 결정 472 = 가: 수까지 같고 "더 · 추가 · 또"가 없을 때만 연결
        if (same) {
          await D.rpc("chat_link", idx != null ? { p_id: msgId, p_col: col, p_ref: same.id, p_idx: idx } : { p_id: msgId, p_col: col, p_ref: same.id });
          return { col, id: same.id, joined: true, by: same.by || "" };
        }
        made = await OPS.Desk.request({ roomId: pz.rid, b, building: BN[b] || b, no, items, tasks, other: pz.other || "", method: pz.how || "hang", urgent: !!pz.urgent, lack: me.role === "HK" && /없|부족|모자|missing|short(?![a-z])|not enough/i.test(body || "") }, me);
        if (pz.done && made && made.id) { D.half.set(hk, Object.assign({}, made, { todo: true })); await OPS.Desk.done(Object.assign({}, made), me); made.doneNow = true; }   // 이미 한 불출(결정 331 = 가): 누가 · 언제 = 글 쓴 사람 · 지금, 연결 전에 완료 → 키핑 할 일에 안 올라감
      } else if (pz.kind === "defect") {
        if (!OPS.Core) throw new Error("업무 기능을 불러오지 못했습니다");
        made = await OPS.Core.createTask({ kind: "repair", toDept: "FM", title: D.workTitle(body) || (no + " 하자"), detail: "채팅에서 자동",
          room: no, building: b, roomId: pz.rid, priority: pz.urgent ? "긴급" : "일반", onceId: "chat-" + msgId + (idx != null ? "-" + idx : "") }, me);
      } else if (pz.kind === "lost") {
        if (!OPS.Desk) throw new Error("분실물 기능을 불러오지 못했습니다");
        made = await OPS.Desk.addLost({ item: String(body || "").replace(/\s+/g, " ").trim().slice(0, 80), roomId: pz.rid, b, building: BN[b] || b, no, place: "기타" }, me);
      }
      if (!made || !made.id) throw new Error("기록을 만들지 못했습니다");
      D.half.set(hk, Object.assign({}, made, { todo: false }));
      await D.rpc("chat_link", idx != null ? { p_id: msgId, p_col: col, p_ref: made.id, p_idx: idx } : { p_id: msgId, p_col: col, p_ref: made.id }, "기록은 만들었는데 이 글에 연결하지 못했습니다. 다시 눌러 주세요.");
      D.half.delete(hk);
      return { col, id: made.id, done: !!made.doneNow };
    },
    // AI 결과로 기록 만들기(단톡 재생 F3, 2026-12-20 — 설계 메모 4-1-2 "AI 결과가 늦게 오면 보낸 사람 화면이 같은 길").
    //   서버(chat-ai)가 글의 해석을 parse_src = ai로 채우면, 그 글을 쓴 사람의 화면이 규칙 해석과 같은 길(make · applyClean)로 기록을 만든다.
    //   서버가 남의 이름으로 기록을 만드는 길은 만들지 않는다. 확인 필요(need)인 건은 만들지 않는다(사람이 「확인 필요」에서 정리).
    //   rid가 비었으면(AI가 호수만 줌) 객실 목록 · 글에 쓴 동(chatparse textBld) · 근무 동 · 소속 동으로 채우고, 채웠으면 해석을 고쳐 저장(chat_parse_edit)
    //   돌려줌 null(할 일 없음) | { made:[…], err? }
    fillRid(pz, body) {
      if (pz && pz.rid && pz.room && body) {   // 서버(AI)가 채운 동이 글에 쓴 동과 다르면 비움(재검수 D1 — 서버 함수가 옛 판이어도 다른 동에 기록하지 않게)
        const P = OPS.ChatParse, own = P && P.sureBld ? P.sureBld(body, String(pz.room)) : ""; if (own && String(pz.rid).split("-")[0] !== own) { const ok = own + "-" + pz.room; return Object.assign({}, pz, { rid: (D.rooms || []).includes(ok) ? ok : "" }); }
      }
      if (!pz || pz.rid || !pz.room) return pz;
      const ids = (D.rooms || []).filter(id => String(id).split("-").slice(1).join("-") === String(pz.room)); if (!ids.length) return pz;
      const P = OPS.ChatParse, a = A();
      if (P && P.roomBlds && P.roomBlds(body, String(pz.room)).length > 1) return pz;   // 한 글에 본관 · 신관 같은 호수 — 근무 동으로 짐작하지 않음
      const pick = b => b && ids.find(id => String(id).split("-")[0] === b);
      const said = P && P.textBld ? P.textBld(String(body || "").toLowerCase().replace(/\s+/g, " "), String(pz.room)) : "";
      { const own = P && P.sureBld ? P.sureBld(body, String(pz.room)) : ""; if (own && !pick(own)) return pz; }   // 글에 쓴 동에 없는 호수(재검수 D1) — 다른 동으로 채우지 않음
      const rid = pick(said) || (ids.length === 1 ? ids[0] : (pick(OPS.chatWorkB ? OPS.chatWorkB() : "") || pick(a && a.homeB) || ""));
      if (!rid) return pz;
      const q = Object.assign({}, pz, { rid }); if (q.need === "bld") delete q.need; return q;
    },
    async makeAi(m) {
      if (!m || m.parse_src !== "ai" || !m.parse || m.deleted_at || m.ref_id) return null;
      const a = A(); if (!a || a.kind !== "personal" || !a.uid || m.uid !== a.uid) return null;   // 보낸 사람 화면만
      const p0 = m.parse, multi = p0.kind === "multi";
      const L = multi ? (p0.list || []) : [p0];
      const fixed = L.map(q => D.fillRid(q, m.body)), changed = fixed.some((q, i) => q !== L[i]);
      const todo = fixed.map((q, i) => ({ q, i })).filter(({ q }) => !q.need && q.rid && (REC[q.kind] || (q.kind === "clean" && D.canClean())));
      if (!todo.length) return null;
      const out = { made: [], errs: [] }, errs = [];
      if (changed) { const np = multi ? Object.assign({}, p0, { list: fixed }) : fixed[0]; try { await D.edit(m.id, np); } catch (e) {} }
      for (const { q, i } of todo) {
        try {
          if (REC[q.kind]) out.made.push(Object.assign({ idx: multi ? i : null }, await D.make(m.id, m.body, q, multi ? i : undefined)));
          else { await D.applyClean(m.id, q); out.made.push({ idx: multi ? i : null, clean: true }); }
        } catch (e) { errs.push((q.room || "") + " " + e.message); out.errs.push({ idx: multi ? i : undefined, msg: e.message }); }
      }
      if (errs.length) out.err = errs.join(" / ");
      return out;
    },
    // 연결할지 새로 만들지 볼 단서(472): more = "더 · 추가 · 또", nq = 수를 안 쓴 품목. 서버 · AI 해석에는 없는 칸이라 이 기기에서 글을 다시 읽음(글을 못 읽으면 1이고 글에 수가 없는 것만 "안 씀")
    askHint(pz, body) {
      const P = OPS.ChatParse || {}, more = !!pz.more || !!(P.hasMore && P.hasMore(body)); if (pz.nq) return { more, nq: pz.nq };
      const g = body ? D.parse(body) : null, q = g && (g.kind === "multi" ? g.list : [g]).find(x => x.kind === "deliv" && x.room === pz.room);
      if (q) return { more: g.kind === "multi" ? !!(pz.more || q.more) : more, nq: q.nq || [] };
      const num = /[0-9]/.test(String(body || "").split(pz.room || "-").join(" "));
      return { more, nq: num ? [] : (pz.items || []).filter(x => x.qty === 1).map(x => x.id) };
    },
    // 오늘 같은 방 · 같은 품목 · 할 일 · 같은 수의 열린 불출(354 + 472). 하나라도 수가 다르거나 "더"가 있으면 null(새로 만듦 — 빠지는 것보다 겹치는 쪽이 안전). 수를 안 쓴 품목은 수를 보지 않음. 못 읽으면 null
    async openSameDeliv(rid, items, tasks, hint) {
      const h = hint || {}; if (h.more) return null; const nq = h.nq || [];
      const St = OPS.Store, Dk = OPS.Desk; if (!St || !Dk) return null;
      let L; try { L = St.listWhere ? await St.listWhere("deliveries", "roomId", rid) : (await St.all("deliveries")).filter(x => x.roomId === rid); } catch (e) { return null; }
      const key = (it, tk) => Object.keys(it || {}).filter(k => it[k]).sort().join(",") + "|" + Object.keys(tk || {}).filter(k => tk[k]).sort().join(",");
      const want = key(items, tasks), today = OPS.ymd(Date.now());
      return (L || []).filter(x => x && x.date === today && Dk.isOpen(x) && key(x.items, x.tasks) === want && !Object.keys(items || {}).some(k => !nq.includes(k) && (x.items || {})[k] !== items[k])).sort((a, b) => (a.at || 0) - (b.at || 0))[0] || null;
    },
    // 여러 건 글의 그 건 연결(0088 chat_links). 표가 없으면(0088 전) null
    async linkOf(msgId, idx) {
      try { const { data, error } = await sb().from("chat_links").select("col,ref").eq("msg_id", msgId).eq("idx", idx).maybeSingle(); return error ? null : data; } catch (e) { return null; }
    },
    // 이미 한 불출(331)을 되돌리기 = 그 불출 기록을 「취소」로(지우지 않음 · 0039 감사 기록에 남음). 글 쓴 사람만(화면), 서버 규칙이 다시 판정
    async undoDoneDeliv(msgId, idx) {
      const m = idx != null ? await D.linkOf(msgId, idx).then(l => l && { ref_col: l.col, ref_id: l.ref }) : await D.one(msgId);
      if (!m || m.ref_col !== "deliveries" || !m.ref_id) throw new Error("되돌릴 불출 기록이 없습니다");
      const doc = await OPS.Store.get("deliveries", m.ref_id); if (!doc) throw new Error("불출 기록을 찾지 못했습니다");
      if (doc.cancel) return true;
      await OPS.Desk[doc.done && OPS.Desk.undoDone ? "undoDone" : "cancel"](Object.assign({ id: m.ref_id }, doc), my());
      return true;
    },
    // ---- 청소 요청(결정 326 = 가) ----------------------------------------------------------
    //   채팅 글 → 오늘 그 방 재실 요청(roomSvc reply — 지금 「청소 · 재실」 표가 쓰는 저장 함수 그대로). 서버 규칙 0021: reply = 프론트 · 관리 · OWNER만
    //   시간 없음 = 기본 정비 시간대(설정 한 곳 stayWin) · "15~"(from만) = 기존 "복귀 모름"(~20:00) · 수건만 · 청소 안 함 = 청소 X(결정 180과 같은 값)
    //   구글 청소표에는 쓰지 않음(212 = 가). 메모 칸에 글 본문을 옮기지 않음(손님 정보 섞임 막기, 0028 조건 3) — 글 번호(cm)만 남김
    canClean() { const a = A(); return !!(a && a.kind === "personal" && (a.owner || ["FO", "MG"].includes(a.dept))); },
    cleanWin(pz) {
      const win = String((OPS.CTX && OPS.CTX.stayWin) || "10:00~16:00").split("~");
      if (!pz.from && pz.to) {   // "15시 전까지" = 정비 시간대 시작부터 그 시각까지
        if (pz.to <= win[0]) throw new Error(pz.to + " 전까지는 정비 시간대(" + win.join("~") + ")보다 일러 넣지 않았습니다 — 청소표에서 시간을 직접 넣어 주세요");
        return { from: win[0], to: pz.to };
      }
      if (!pz.from) return { from: win[0], to: win[1], dflt: true };
      return pz.to ? { from: pz.from, to: pz.to } : { from: pz.from, noRet: true };
    },
    // 이미 넣어 둔 오늘 그 방의 청소 시간(재검수 A4): 화면이 보이는 값과 같은 규칙(reqPick — OPS 값과 청소표 값 중 더 나중 쪽). 없으면 null
    async keptWin(date, rid, cur) {
      const day = await OPS.Store.get("roomDays", date), q = day && day.requests && day.requests[rid], qAt = day && day.requestsAt && day.requestsAt[rid];
      const r = cur && cur.reply, x = OPS.Svc.reqPick && OPS.Svc.reqPick(cur, q, qAt) === "sheet" ? q : r && r.type === "time" ? r : null;
      return x && x.from && x.to ? Object.assign({ from: x.from, to: x.to, kept: true }, x.noRet ? { noRet: true } : {}) : null;
    },
    // 청소는 안 해도 쓰레기 · 침구는 해 달라는 글(재검수 N1): 청소 X의 글 칸에 함께("쓰레기 수거" → 키핑 화면은 「쓰레기·수건만」으로 보임)
    withKinds: (txt, pz) => [txt].concat((pz.kinds || []).filter(k => k !== "정비" && k !== "전체 정비" && !(txt && k === "수건 교체"))).filter(Boolean).join(" + "),
    // 수건만 요청 글: 장수를 썼으면 "수건만 2장"(서버 해석에는 장수 칸이 없어 이 기기에서 글을 다시 읽음)
    async towelTxt(msgId, pz) {
      if (pz.tq) return pz.tq;
      try { const m = await D.one(msgId), g = m && m.body ? D.parse(m.body, { at: m.at }) : null, q = g && (g.kind === "multi" ? g.list : [g]).find(x => x.kind === "clean" && x.only === "towel" && x.room === pz.room && x.tq); return q ? q.tq : "수건만"; } catch (e) { return "수건만"; }
    },
    async applyClean(msgId, pz) {
      if (!OPS.Svc || !OPS.Store) throw new Error("청소 요청 기능을 불러오지 못했습니다");
      const me = my(); if (!me || !D.canClean()) throw new Error("청소 요청 반영은 프론트 · 관리가 합니다");
      if (!pz.rid) throw new Error("→ 호수를 넣으면 청소 요청으로 넣습니다");
      const date = OPS.ymd(Date.now()), sid = OPS.Svc.sid(date, pz.rid);
      const P = OPS.ChatParse; if (P && P.cleanPast && P.cleanPast(pz, D.hm())) throw new Error("오늘은 지난 시간 — 내일 요청인가요? 청소표에 넣지 않았습니다");   // 재검수 A11(AI 해석 · 나중에 누른 [청소표에 넣기]도 같은 곳에서)
      const cur = await OPS.Store.get("roomSvc", sid);
      const FIN = "이미 끝난 방 — 확인 필요. 다시 청소하려면 청소표에서 그 방 요청을 저장해 주세요";   // 618: 끝난 기록을 지우지 않는다
      if (cur && cur.done) throw new Error(FIN);
      let doc, w = null, add = false;
      try {
      if (pz.only === "none") doc = await OPS.Svc.replyRefuse(date, pz.rid, cur || null, me, D.withKinds("", pz), msgId);
      else if (pz.only === "towel") doc = await OPS.Svc.replyRefuse(date, pz.rid, cur || null, me, D.withKinds(await D.towelTxt(msgId, pz), pz), msgId);
      else {
        w = (!pz.from && !pz.to && await D.keptWin(date, pz.rid, cur)) || D.cleanWin(pz);   // 시각을 안 쓴 요청은 넣어 둔 시간을 덮지 않음
        // 먼저 넣은 요청의 종류 · 메모는 지우지 않고 더함(2026-12-23 — "11~15 정비" 뒤에 "쓰레기도 수거"를 쓰면 정비가 사라지던 것). 청소 안 함 · 수건만이었으면 새 요청으로 바뀜
        const r0 = cur && cur.reply && cur.reply.type === "time" ? cur.reply : null, k0 = r0 && r0.kinds || [], k1 = (pz.kinds || []).length ? pz.kinds : k0.length ? [] : ["정비"], memo = r0 && r0.items || "";
        add = !!r0 && (!!memo || k0.some(k => !k1.includes(k)));
        doc = await OPS.Svc.request(date, pz.rid, cur || null, me, Object.assign({ kinds: [...new Set(k0.concat(k1))], memo, cm: msgId }, { from: w.from, to: w.to, noRet: !!w.noRet }));
      }
      } catch (e) { throw e && e.finished ? new Error(FIN) : e; }   // 읽은 직후 저장하기 전에 끝난 방
      return { date, rid: pz.rid, sid, reply: doc && doc.reply, dflt: !!(w && w.dflt), kept: !!(w && w.kept), add };
    },
    // 청소 요청이 「확인 필요」인 까닭(chatparse why): 서버에는 없음 → 이 기기에서 같은 글을 다시 읽음(호수가 같을 때만)
    cleanWhy(pz, body, at, idx) {
      if (!pz || pz.need !== "check") return ""; if (pz.why) return pz.why; if (!body) return "";
      const g = D.parse(body, { at }), q = g && g.kind === "multi" ? g.list[idx || 0] : g;
      return q && q.kind === "clean" && q.room === pz.room && q.why || "";
    },
    // [본관 | 신관] 고르기(두 동에 같은 호수): 해석에 동을 채워 저장. idx = 여러 건 글의 그 건(DB 규칙 0088). 돌려줌 = 채운 그 건
    async pickBld(msgId, whole, b, idx) {
      const slim = q => { const o = Object.assign({}, q); ["frag", "qx", "why", "amb", "nq", "more", "tq", "left", "done", "nobld", "nbx", "cxl", "back"].forEach(k => delete o[k]); return o; };
      const multi = idx != null, q0 = multi ? (whole.list || [])[idx] : whole; if (!q0 || !q0.room) throw new Error("고를 건을 찾지 못했습니다");
      const rid = b + "-" + q0.room; if (D.rooms.length && !D.rooms.includes(rid)) throw new Error("그 동에 없는 호수입니다");
      const q = Object.assign(slim(q0), { rid }); delete q.need;
      await D.edit(msgId, multi ? { kind: "multi", urgent: whole.urgent, list: whole.list.map((x, i) => i === idx ? q : slim(x)) } : q);
      return q;
    },
    // 결과 줄 상태: 오늘 그 방 reply가 이 글에서 온 것인지(cm) · 다른 값으로 바뀌었는지
    async cleanState(msgId, pz) {
      if (!pz || !pz.rid || !OPS.Store || !OPS.Svc) return null;
      const date = OPS.ymd(Date.now()), cur = await OPS.Store.get("roomSvc", OPS.Svc.sid(date, pz.rid)).catch(() => null), r = cur && cur.reply;
      return { mine: !!(r && r.cm === msgId), other: !!(r && r.cm !== msgId), none: !r, done: !!(cur && cur.done), reply: r || null };
    },
    // 여러 글의 청소 상태를 한 번에(단톡 재생 F2, 2026-12-20): 글마다 roomSvc 1건씩 읽던 것을 오늘 그 방들 문서 한 번 읽기로.
    //   list = [{ key, msgId, pz }] → Map(key → cleanState와 같은 모양). 같은 방이 여러 글에 나와도 문서는 한 번만 읽음.
    //   저장소에 getMany가 없으면(로컬 저장 · 시험) 지금처럼 하나씩.
    async cleanStates(list) {
      const out = new Map(); if (!list || !list.length || !OPS.Store || !OPS.Svc) return out;
      const date = OPS.ymd(Date.now()), sidOf = x => OPS.Svc.sid(date, x.pz.rid);
      const L = list.filter(x => x && x.pz && x.pz.rid), docs = new Map();
      const sids = [...new Set(L.map(sidOf))];
      const B = OPS.Store.backend;
      if (B && typeof B.getMany === "function" && sids.length) (await B.getMany("roomSvc", sids)).forEach(d => docs.set(d.id, d));
      else for (const id of sids) { const c = await OPS.Store.get("roomSvc", id).catch(() => null); if (c) docs.set(id, c); }
      L.forEach(x => { const cur = docs.get(sidOf(x)) || null, r = cur && cur.reply;
        out.set(x.key, { mine: !!(r && r.cm === x.msgId), other: !!(r && r.cm !== x.msgId), none: !r, done: !!(cur && cur.done), reply: r || null }); });
      return out;
    },
    // 되돌리기 = 기존 0039 경로(audit_mine → audit_undo, 누른 사람 권한으로 서버가 다시 판정)
    async undoClean(pz, ask) {
      const date = OPS.ymd(Date.now()), sid = OPS.Svc.sid(date, pz.rid);
      const m = await D.rpc("audit_mine", { p: { col: "roomSvc", doc_id: sid, limit: 1 } }, "되돌릴 기록을 찾지 못했습니다");
      const row = m && m.rows && m.rows[0];
      if (!row || row.undone || !row.can) throw new Error("되돌릴 수 있는 내 기록이 없습니다(최근 24시간 · 본인 것만). 청소표에서 고쳐 주세요");
      const pv = await D.rpc("audit_undo", { p_id: row.id, p_confirm: false });
      if (ask && !ask(pv)) return false;
      await D.rpc("audit_undo", { p_id: row.id, p_confirm: true });
      return true;
    },
    async link(msgId, col, ref) { return D.rpc("chat_link", { p_id: msgId, p_col: col, p_ref: ref }); },
    async edit(msgId, pz) { return D.rpc("chat_parse_edit", { p_id: msgId, p_parse: pz }); },
    async del(msgId) { return D.rpc("chat_delete", { p_id: msgId }, "지우지 못했습니다."); },
    async need() { try { return (await D.rpc("chat_need", {})) || []; } catch (e) { return missing(e) ? [] : Promise.reject(e); } },
    async refStatus(ids) { if (!ids || !ids.length) return []; try { return (await D.rpc("chat_ref_status", { p_ids: ids.slice(0, 500) })) || []; } catch (e) { return []; } },
    async dictAdd(phrase, kind, item) { const r = await D.rpc("chat_dict_add", { p_phrase: phrase, p_kind: kind, p_item: item || null }); await D.loadDict(); return r; },
    async dictRemove(id) { const r = await D.rpc("chat_dict_remove", { p_id: id }); await D.loadDict(); return r; },
    async dictPreview(phrase) { return D.rpc("chat_dict_preview", { p_phrase: phrase }); },
    // 사진(0077 · 0094 결정 423 = 가): 한도 · 올리기 규칙은 web/chat.js의 PH 한 곳(OPS_CHAT_PH)을 쓴다(원칙 4). 돌려줌 { names, failed }
    async photos(msgId, blobs, opt) {
      const a = A(); if (!a || a.kind !== "personal") throw new Error("개인 계정만 사진을 올립니다");
      if (!G.OPS_CHAT_PH) throw new Error("사진 올리기를 준비하지 못했습니다. 새로 불러와 주세요.");
      return G.OPS_CHAT_PH.upload(sb(), await D.branch(), msgId, blobs, opt);
    },
    async branch() {
      if (D._br) return D._br;
      try { const { data } = await sb().from("profiles").select("branch_id").eq("user_id", A().uid).maybeSingle(); D._br = data && data.branch_id || "SEOCHO"; } catch (e) { D._br = "SEOCHO"; }
      return D._br;
    },
    REC, newKey: cid
  };
  OPS.ChatData = D;
})(typeof window !== "undefined" ? window : globalThis);
