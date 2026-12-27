/* PAPA 밴 예약(결정 545 · DB 규칙 0109): 시트 한 줄 → papa_put 한 줄. 서버 함수 gsheet-papa와 시험 tools/qa/papa-core-test.js가 같은 파일을 쓴다.
   받는 칸(이 순서): N · 탑승자명 · 지점 · 숙박호수 · 종류 · 공항 · 승하차 시간 · 출/도 · 항공편명 · 연락처 · 예약일시 · 탑승일시 · 리드타임 · 탑승인원 · 러기지 수량 · 금액 · 배차여부
   값은 날짜 일련번호 · 시각 소수 · 글자가 섞여 온다. 못 읽으면 짐작하지 않고 표시(flag · rcode)만 남긴다. 오류 글에 시트 값을 넣지 않는다. */
(function (G) {
  const HEAD = ["N", "탑승자명", "지점", "숙박호수", "종류", "공항", "승하차시간", "출/도", "항공편명", "연락처", "예약일시", "탑승일시", "리드타임", "탑승인원", "러기지수량", "금액", "배차여부"];
  const DAY = 864e5, ZERO = Date.UTC(1899, 11, 30), DOW = "일월화수목금토";
  const str = v => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  const clip = (v, n) => { const s = str(v); return s ? s.slice(0, n) : null; };
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const headOk = h => Array.isArray(h) && h.length === HEAD.length && h.every((x, i) => str(x).replace(/\s/g, "") === HEAD[i]);
  const bldOf = v => { const s = str(v); return !/서초/.test(s) ? null : /별관|신관/.test(s) ? "annex" : /본관/.test(s) ? "main" : null; };

  // 호수: 글자의 본/신이 지점 칸보다 먼저이고 다음 번호까지 이어짐. 층 2~18 · 호수 1~24가 아닌 번호가 섞이면 못 읽은 것으로
  function rooms(v, bld) {
    const s = str(v); if (!s) return { rooms: [], rcode: "blank" };
    const out = []; let b = bld, bad = false;
    for (const m of s.matchAll(/(본관?|신관?|별관)|(\d+)/g)) {
      if (m[1]) { b = m[1][0] === "본" ? "main" : "annex"; continue; }
      const n = +m[2], ok = m[2].length >= 3 && m[2].length <= 4 && Math.floor(n / 100) >= 2 && Math.floor(n / 100) <= 18 && n % 100 >= 1 && n % 100 <= 24;
      if (ok) { if (!out.includes(b + "-" + n)) out.push(b + "-" + n); } else bad = true;
    }
    return bad || !out.length || out.length > 10 ? { rooms: [], rcode: "text" } : { rooms: out, rcode: null };
  }
  // 날짜: 숫자면 연도까지 들어 있다. 글자(월 · 일만)면 기준일(예약일)에 가장 가까운 해. 요일은 확인용
  function date(v, ref, fwd) {
    if (typeof v === "number") return v > 4e4 && v < 6e4 ? { d: iso(ZERO + Math.floor(v) * DAY) } : { bad: true };
    const s = str(v), m = /(?:(\d{4}|\d{2})\s*[.\-\/년]\s*)?(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})(?!\d)/.exec(s); if (!m) return { bad: true };
    const mo = +m[2], da = +m[3], R = Date.parse(ref + "T00:00:00Z") + (fwd ? 10 : 0) * DAY, y0 = new Date(R).getUTCFullYear();
    const at = y => { const t = Date.UTC(y, mo - 1, da), x = new Date(t); return x.getUTCMonth() === mo - 1 && x.getUTCDate() === da ? t : null; };
    const c = (m[1] ? [m[1].length === 2 ? 2000 + +m[1] : +m[1]] : [y0 - 1, y0, y0 + 1]).map(at).filter(t => t !== null); if (!c.length) return { bad: true };
    const t = c.sort((a, b) => Math.abs(a - R) - Math.abs(b - R))[0], w = /\(?\s*([월화수목금토일])\s*(?:요일)?\s*\)?\s*$/.exec(s.slice(m.index + m[0].length).replace(/^[.일\s]*(?=[(월화수목금토일])/, ""));
    return { d: iso(t), dow: !!w && DOW[new Date(t).getUTCDay()] !== w[1] };
  }
  // 시각: 13시 이상이면 오전/오후를 무시. 0시대(오전 12시대)는 낮 12시를 잘못 적었을 수 있어 확인 표시
  function time(v) {
    let h, m;
    if (typeof v === "number") {
      if (Number.isInteger(v) && v >= 100 && v <= 2359) { h = Math.floor(v / 100); m = v % 100; }
      else if (v >= 0 && !Number.isInteger(v)) { const t = Math.round((v % 1) * 1440) % 1440; h = Math.floor(t / 60); m = t % 60; } else return { bad: true };
    } else {
      const s = str(v).toLowerCase(), am = /오전|am|a\.m/.test(s), pm = /오후|pm|p\.m/.test(s), q = /(\d{1,2})\s*(?::|시|;)\s*(\d{1,2})?/.exec(s) || /(?:^|\D)(\d{2})(\d{2})(?!\d)/.exec(s);
      if (!q) return { bad: true };
      h = +q[1]; m = +(q[2] || 0); if (pm && h < 12) h += 12; else if (am && h === 12) h = 0;
    }
    if (h > 23 || m > 59) return { bad: true };
    return { t: String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0"), odd: h === 0 };
  }
  const int = (v, lo, hi) => { const m = /-?\d+/.exec(str(v)); const n = m ? +m[0] : NaN; return n >= lo && n <= hi ? n : null; };
  const phone = v => { const s = clip(v, 80); return s && /^10\d{8}$/.test(s) ? "0" + s : s; };   // 숫자 칸이면 앞 0이 빠져 온다
  const money = v => typeof v === "number" ? Math.round(v).toLocaleString("en-US") : clip(v, 40);

  // rows = 서초 줄(시트 순서). 돌려줌 = papa_put의 rows. 번호 · 종류를 못 읽은 줄은 { n: null }로 넘겨 서버가 "못 읽은 줄 있음"을 알게 한다
  function parse(list, today) {
    let last = null;   // 가까운 위쪽 줄의 예약일(글자 날짜의 해를 정하는 기준)
    const nums = list.map(r => typeof r[10] === "number" ? date(r[10], today).d || null : null); let first = nums.find(Boolean) || today;
    return list.map((r, i) => {
      const b0 = bldOf(r[2]); if (!b0) return null;   // 다른 지점: 와도 버림
      const n = int(r[0], 1, 999999), kind = /픽업/.test(str(r[4])) ? "pickup" : /[샌센]딩/.test(str(r[4])) ? "send" : null;
      if (nums[i]) last = nums[i];
      if (!n || !kind) return { n: null };
      const bk = date(r[10], last || first), booked = bk.d || null, rd = date(r[11], booked || last || first, true), tm = time(r[6]), rm = rooms(r[3], b0), flag = [];
      if (rd.bad) flag.push("date"); else if (rd.dow) flag.push("dow");
      if (tm.bad || tm.odd) flag.push("time");
      const dir = str(r[7]);
      return { n, booked, lead: int(r[12], -999, 9999), bld: rm.rooms.length ? rm.rooms[0].split("-")[0] : b0, rooms: rm.rooms, rcode: rm.rcode, kind, dir: /도착/.test(dir) ? "arr" : /출발/.test(dir) ? "out" : null,
        airport: clip(r[5], 40), date: rd.d || null, time: tm.t || null, flag, flight: clip(r[8], 40), people: int(r[13], 0, 99), bags: clip(r[14], 40),
        car: { PAPA: "papa", "외부": "ext", "대기": "wait", X: "fail" }[str(r[16]).toUpperCase()] || null, name: clip(r[1], 80), phone: phone(r[9]), amount: money(r[15]) };
    }).filter(Boolean);
  }
  const CODES = ["gapi", "gperm", "header", "script", "budget"];
  G.OPS = G.OPS || {}; G.OPS.PapaCore = { HEAD, CODES, headOk, bldOf, rooms, date, time, parse };
  if (typeof module !== "undefined" && module.exports) module.exports = G.OPS.PapaCore;
})(typeof globalThis !== "undefined" ? globalThis : this);
