/* 정산 연동 자료 → 정산 엔진 입력(결정 270 · 272 = 가, 설계 docs/정산-예약표연동-270-설계.md 3-2)
   - 예약표 파일 대신 서버에 저장된 "정산 줄"(settle_sheet_read)로 엔진(js/settle/recon.js)을 돌린다. 엔진 계산은 한 글자도 바꾸지 않는다.
   - 구글 안(tools/gsheet-push/Settle.gs stPayload_)에서 메모 원문 · 손님 이름 · 전화번호 · 예약번호 전체를 빼고, 메모에서 뽑은 낱말을
     열쇠(salt)로 뒤섞은 값(HMAC-SHA256 앞 48비트)만 보냈다. 여기서는 올린 플랫폼 파일의 예약번호 · 전화 · 이름을 같은 열쇠로 뒤섞어
     메모 낱말 목록에 있는 것만 모아 "대신 메모"를 만든다 → 엔진의 메모 찾기(2차 대조 · 월 대조)가 원문 없이 같은 판정을 낸다.
   - 예약번호: 시트 칸에는 같은 꼴의 가짜 번호가 오고(앞부분 = 엔진 순서 판단에 필요한 만큼만 진짜), 플랫폼 파일에 있는 번호면 그 번호로 바꿔 넣는다.
     화면에 보일 때는 뒤 4자리만(disp).
   - 한계(설계 7장): 가림표 이름(김*수) · 기호가 섞인 예약번호 · 낱말 경계를 넘는 이름 일부는 맞추지 못한다 → "확인 필요"로 남는다.
   - 손님 정보는 저장하지 않는다(엔진 메모리 안에서만). 열쇠는 화면 메모리에만 둔다. */
(function (G) {
  "use strict";
  const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const SYMS = "!#$%&()*+:;<=>?@";
  const SYM_RUN = /[!#$%&()*+:;<=>?@]{12,}/g;

  // ---- SHA-256 · HMAC(동기, 짧은 값 수천 개라 crypto.subtle보다 빠르고 Node 시험과 같은 코드) ----
  const K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function utf8(s) { const o = []; for (let i = 0; i < s.length; i++) { let c = s.charCodeAt(i); if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { const d = s.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } } if (c < 0x80) o.push(c); else if (c < 0x800) o.push(0xc0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) o.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else o.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); } return o; }
  function sha256(bytes) {
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], l = bytes.length;
    const m = bytes.slice(); m.push(0x80); while (m.length % 64 !== 56) m.push(0);
    const bl = l * 8; m.push(0, 0, 0, Math.floor(bl / 0x100000000) & 255, bl >>> 24 & 255, bl >>> 16 & 255, bl >>> 8 & 255, bl & 255);
    const w = new Array(64);
    for (let i = 0; i < m.length; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = m[i + 4 * t] << 24 | m[i + 4 * t + 1] << 16 | m[i + 4 * t + 2] << 8 | m[i + 4 * t + 3];
      for (let t = 16; t < 64; t++) { const a = w[t - 15], b = w[t - 2]; const s0 = (a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3, s1 = (b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ b >>> 10; w[t] = w[t - 16] + s0 + w[t - 7] + s1 | 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7), ch = e & f ^ ~e & g, t1 = h + S1 + ch + K256[t] + w[t] | 0;
        const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10), mj = a & b ^ a & c ^ b & c, t2 = S0 + mj | 0;
        h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
      }
      H[0] = H[0] + a | 0; H[1] = H[1] + b | 0; H[2] = H[2] + c | 0; H[3] = H[3] + d | 0; H[4] = H[4] + e | 0; H[5] = H[5] + f | 0; H[6] = H[6] + g | 0; H[7] = H[7] + h | 0;
    }
    const out = []; H.forEach(x => out.push(x >>> 24 & 255, x >>> 16 & 255, x >>> 8 & 255, x & 255)); return out;
  }
  function hmacFn(key) {
    let k = utf8(String(key)); if (k.length > 64) k = sha256(k); while (k.length < 64) k.push(0);
    const ip = k.map(x => x ^ 0x36), op = k.map(x => x ^ 0x5c);
    return msg => sha256(op.concat(sha256(ip.concat(utf8(String(msg))))));
  }
  function b64(b) { let s = ""; for (let i = 0; i < 6; i += 3) { const x = (b[i] & 255) << 16 | (b[i + 1] & 255) << 8 | b[i + 2] & 255; s += B64[x >> 18 & 63] + B64[x >> 12 & 63] + B64[x >> 6 & 63] + B64[x & 63]; } return s; }
  const tk = (mac, t, v) => t + b64(mac(t + "|" + v));
  const normKey = s => s === null || s === undefined ? "" : String(s).replace(/[^0-9a-zA-Z]/g, "").toUpperCase();
  const normName = s => String(s || "").toLowerCase().replace(/[\s\/,.\-·_]/g, "");            // = 엔진 identifyInSheet normName
  function nameKeys(name) {                                                                        // = 엔진 mmNameKeys
    const n = String(name || "").toLowerCase().replace(/[^a-z가-힣]/g, " ").trim();
    if (!n || /\*/.test(String(name))) return [];
    const parts = n.split(/\s+/).filter(Boolean), out = new Set([parts.join("")]);
    if (parts.length > 1) out.add(parts.slice().reverse().join(""));
    return [...out].filter(k => k.length >= 3 || /[가-힣]/.test(k) && k.length >= 2);
  }
  const sym = (t, n) => { let s = ""; while (s.length < n) for (let i = 0; i < t.length && s.length < n; i++) s += SYMS[t.charCodeAt(i) % 16]; return s; };
  // v2 낱말 번호(x) → 사전 낱말을 붙인 t(= Settle.gs stPack_의 반대)
  function unpack(M, tk) {
    let t = M.t || "", v = 0, prev = -1; const x = M.x || "";
    for (let i = 0; i < x.length; i++) { const c = B64.indexOf(x[i]); v = v * 32 + (c & 31); if (!(c & 32)) { prev += v + 1; t += tk.slice(prev * 9, prev * 9 + 9); v = 0; } }
    return t;
  }
  const ymdDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; };

  // 올린 플랫폼 파일에서 대조에 쓰는 값만 모음(엔진 identifyInSheet · mmPlatformUnits · mmSecondPass와 같은 방식으로 뽑음)
  function platformValues(entries) {
    const ids = new Set, res = new Set, short = new Set, ph8 = new Set, phPre = new Set, names = new Set, toks = [];
    (entries || []).forEach(e => (e.rows || []).forEach(r => {
      [r.resNo, r.resNoFull].concat(r.altIds || []).forEach(v => {
        if (v === null || v === undefined) return;
        const s = String(v), k = normKey(s); if (k) ids.add(k);
        if (s.includes("-")) s.split("-").forEach(p => { const pk = normKey(p); if (pk && pk.length >= 4) ids.add(pk); });
      });
      const rs = r.resNo === null || r.resNo === undefined ? "" : String(r.resNo);
      if (normKey(rs).length >= 6) { if (/^[0-9A-Za-z]+$/.test(rs)) res.add(rs); } else if (normKey(rs)) short.add(rs);
      const ph = String(r.phone || ""), p8 = ph.length >= 9 ? ph.slice(-8) : ""; if (/^\d{8}$/.test(p8)) ph8.add(p8);
      const pd = ph.replace(/\D/g, ""); if (pd.length >= 8) ph8.add(pd.slice(-8)); if (pd.length >= 7 && pd.length <= 8 && pd[0] === "0") phPre.add(pd);
      const nm = normName(r.name);
      if (nm.length >= 3 && !nm.includes("*")) { if (/^[a-z가-힣]+$/.test(nm)) names.add(nm); const nd = nm.replace(/\d+$/, ""); if (nd.length >= 3 && /^[a-z가-힣]+$/.test(nd)) names.add(nd); }
      nameKeys(r.name).forEach(k => names.add(k));
      const tt = String(r.name || "").toLowerCase().replace(/,/g, " ").split(/[\s\/\-·_]+/).map(t => t.replace(/[^0-9a-z가-힣]/g, "")).filter(t => t.length >= 2);
      if (tt.length >= 2) toks.push(tt);
    }));
    return { ids, res, short, ph8, phPre, names, toks };
  }

  // parts: settle_sheet_read 줄들([{bld, payload}]), salt: 열쇠, entries: 엔진 platformFilesData
  // → { inputs: 엔진 setInputs에 넣을 것 + sheetRows, dual, disp(번호) → 화면용, stats }
  function build(parts, salt, entries) {
    if (parts.some(p => (p.payload.cells || []).length && !p.payload.memo)) throw new Error("예약표 메모 자료가 아직 없습니다");   // 592: 메모를 받기 전에 대조하면 거짓 불일치 — SettleSheet.memo를 먼저
    const mac = hmacFn(salt), V = platformValues(entries);
    const H = {}; const h = (t, v) => { const k = t + "|" + v; return H[k] || (H[k] = tk(mac, t, v)); };
    // 1) 가짜 예약번호 → 플랫폼 번호(같은 번호가 플랫폼 파일에 있을 때만)
    const rmap = {}, r4 = {};
    parts.forEach(p => { Object.assign(rmap, p.payload.rmap || {}); Object.assign(r4, p.payload.r4 || {}); });
    const real = {}; V.ids.forEach(id => { const t = rmap[h("R", id)]; if (t && !real[t]) real[t] = id; });
    const fake = {}; Object.keys(r4).forEach(t => { if (!real[t] && V.ids.has(normKey(t))) fake[t] = t + "Z"; });   // 가짜 번호가 우연히 다른 플랫폼 번호와 같으면 비켜 둠
    const resOf = t => !t ? null : real[t] || fake[t] || t;
    // 2) 메모 묶음 → 대신 메모(엔진이 메모에서 찾는 값 중 이 메모에 실제로 있던 것만)
    // v2(낱말 사전): 묶음마다 사전(tk)이 달라 합치기 전에 묶음 안에서 t(한 메모 낱말) + 사전[x]로 v1 모양의 t로 되돌린다
    const memo = {}; parts.forEach(p => { const P = p.payload, m = P.memo || {}; if (!P.tk) { Object.assign(memo, m); return; } Object.keys(m).forEach(g => { memo[g] = Object.assign({}, m[g], { t: unpack(m[g], P.tk) }); }); });
    // 플랫폼 값 → 뒤섞은 값 사전(값 하나에 대신 메모에 넣을 줄). 메모마다 자기 낱말만 사전에서 찾는다(메모 수 × 플랫폼 값 수를 돌지 않음)
    const dict = new Map, put = (t, v, line) => { const k = h(t, v); const a = dict.get(k); if (a) a.push(line); else dict.set(k, [line]); };
    V.res.forEach(r => put("K", normKey(r), r));
    V.ids.forEach(id => { if (id.length < 6) return; put("K", id, id); if (/^\d+$/.test(id)) put("D", id, "Q" + id); });
    V.short.forEach(r => put("L", r, r));
    V.ph8.forEach(p => put("P", p, p));
    V.phPre.forEach(p => put("Q", p, p.padEnd(11, "0")));
    V.names.forEach(n => put("N", n, n));
    const byFirst = new Map; V.toks.forEach(tt => { const k = h("W", tt[0]); const a = byFirst.get(k); if (a) a.push(tt); else byFirst.set(k, [tt]); });
    const pseudo = {};
    const textOf = gid => {
      if (pseudo[gid] !== undefined) return pseudo[gid];
      const M = memo[gid]; if (!M) return (pseudo[gid] = null);
      const add = new Set, T = new Set;
      for (let i = 0; i + 9 <= M.t.length; i += 9) { const t = M.t.slice(i, i + 9); T.add(t); const a = dict.get(t); if (a) a.forEach(x => add.add(x)); }
      T.forEach(t => { if (t[0] !== "W") return; const a = byFirst.get(t); if (a) a.forEach(tt => { if (tt.every(w => T.has(h("W", w)))) add.add(tt.join(" ")); }); });
      const lines = [sym(M.h, 80) + (M.o ? " 소유주" : ""), sym(M.b, 16)];
      if (M.pay) lines.push(M.pay); if (M.rate) lines.push(M.rate);
      return (pseudo[gid] = lines.concat([...add].sort()).join("\n"));
    };
    // 3) 엔진 입력(파일 올리기와 같은 순서: 본관 전체 → 신관 전체, 그 안은 날짜순)
    const ord = parts.slice().sort((a, b) => (a.bld === b.bld ? 0 : a.bld === "main" ? -1 : 1) || (a.payload.ym || a.ym || "").localeCompare(b.payload.ym || b.ym || ""));
    const sheetCells = [], sheetRows = [], spans = [], dates = new Set, books = {};
    let dual = false, spanFail = false;
    ord.forEach(p => {
      const P = p.payload; dual = dual || !!P.dual; spanFail = spanFail || !!P.spanFail;
      // 엔진이 메모 낱말로 모르던 플랫폼(에어비앤비, 2026-12-24): 옛 구글 스크립트가 보낸 묶음은 칸의 플랫폼이 비어 있다 → 같은 방 · 날짜 밤 줄(칸 색으로 알아낸 플랫폼)에서 채운다
      const byNight = {}; (P.nights || []).forEach(n => { if (n[4] === "에어비앤비" && n[2] === "sold") byNight[n[1] + "|" + String(n[0]).slice(0, 10)] = n[4]; });
      (P.cells || []).forEach(c => {
        const cmt = c[7] ? textOf(c[7]) : null, rn = resOf(c[4]);
        const x = { date: ymdDate(c[0]), room: c[1], amount: c[2], channel: c[3] || (!c[6] && byNight[c[1] + "|" + String(c[0]).slice(0, 10)]) || null, reservationNo: rn, guestName: null, nonOta: !!c[5], noComment: !!c[6], rawComment: cmt };
        sheetCells.push(x);
        if (x.channel && x.reservationNo) sheetRows.push({ date: x.date, room: x.room, amount: x.amount, channel: x.channel, reservationNo: x.reservationNo, nonOta: x.nonOta, comment: cmt });
      });
      (P.spans || []).forEach(s => spans.push(s));
      (P.dates || []).forEach(d => dates.add(d));
      if (P.book) { const b = books[p.bld] || (books[p.bld] = { R: P.book.R, days: {}, months: {}, issues: [] }); Object.assign(b.days, P.book.days || {}); Object.assign(b.months, P.book.months || {}); (P.book.issues || []).forEach(i => { const k = JSON.stringify(i); if (!b.issues.some(j => JSON.stringify(j) === k)) b.issues.push(i); }); }
    });
    spans.sort((a, b) => a[3] - b[3]);
    const sheetSpans = spanFail ? null : spans.map(s => s[4] ? { room: s[0], ad: s[1], n: s[2], rooms: s[4] } : { room: s[0], ad: s[1], n: s[2], rooms: undefined });
    const sheetBook = books.main && books.annex ? null : books.main || books.annex || null;
    const fakeList = Object.keys(r4).filter(t => !real[t]).sort((a, b) => b.length - a.length);
    return {
      dual, books, sheetBookSingle: sheetBook,
      inputs: { sheetCells, sheetDates: [...dates].sort(), sheetSpans },
      sheetRows,
      disp: t => (t && r4[t] && !real[t] ? "…" + r4[t] : t),
      // 엔진이 만든 글(근거 · 비고)에서 가짜 번호 → "…뒤 4자리", 대신 메모의 기호 줄 → "예약표 메모"(원문은 예약표에서 봄)
      clean: x => { let s = String(x === null || x === undefined ? "" : x); fakeList.forEach(t => { if (s.includes(t)) s = s.split(t).join("…" + r4[t]); }); return s.replace(SYM_RUN, "예약표 메모"); },
      stats: { cells: sheetCells.length, memos: Object.keys(memo).length, matchedRes: Object.keys(real).length, fakeRes: Object.keys(r4).length - Object.keys(real).length, shifted: Object.keys(fake).length }
    };
  }

  // 엔진에 넣기: E = OPS.Settle.recon, 플랫폼 파일은 먼저 E.addPlatform으로 올려 둔다
  function apply(E, parts, salt, W) {
    const s = E.state(), b = build(parts, salt, s.platformFilesData);
    if (W) W.__seochoDual = b.dual;
    const book = b.books.main && b.books.annex ? E.mergeBooks(b.books.main, b.books.annex) : b.sheetBookSingle;
    E.setInputs(Object.assign({}, b.inputs, { sheetBook: book }));
    b.runDayOpts = { sheetRows: b.sheetRows, sheetCacheSchemaStale: false };
    return b;
  }

  // 칸이 있는 달만(재검수 ③) — 묶음은 있는데 칸이 0인 달은 대조할 예약표가 없는 것과 같다
  const monthsOf = parts => { const has = p => { const P = (p && p.payload) || {}; return !!((P.cells || []).length || (P.nights || []).length); };
    return [...new Set((parts || []).filter(has).map(p => String((p.payload && p.payload.ym) || p.ym || "").slice(0, 7)).filter(Boolean))].sort(); };

  // 묶음이 없는 동(재검수 ③ C16): 다른 동 묶음은 있는데 이 동 묶음이 없는 달 → ["신관 12월"]
  const full = p => !!((p.payload.cells || []).length || (p.payload.nights || []).length);   // 묶음은 있는데 칸이 0이면 자료가 없는 것과 같음
  const noBld = (parts, yms) => [].concat(...[...new Set(yms)].filter(m => (parts || []).some(p => p.ym === m && full(p))).map(m => [["main", "본관"], ["annex", "신관"]].filter(([b]) => !parts.some(p => p.ym === m && p.bld === b && full(p))).map(([, n]) => `${n} ${+m.slice(5, 7)}월`)));
  G.SettleSync = { noBld, monthsOf, build, apply, hmacFn, sha256, tk, platformValues, unpack };
})(typeof window !== "undefined" ? window : globalThis);
