/* 청소표 담당 이름의 한 글자 다른 표기 찾기(대표 결정 632 · 633, DB 규칙 0122). 비슷한지 계산하는 곳은 이 파일 하나 — 화면과 저장 검사는 기억한 표기(clean_alts)와 정확히 비교만 한다
   설계 · 틀릴 위험: docs/청소표이름-비슷한표기-632-설계.md · 시험: tools/qa/name-near-test.js
   이름은 모두 공백 없이 소문자(private.own_norm)로 받는다. 이름 값은 로그에 남기지 않는다 */
(function (G) {
  const HAN = /^[가-힣]{2,20}$/;
  const jamo = ch => { const n = ch.charCodeAt(0) - 0xac00; return [Math.floor(n / 588), Math.floor(n % 588 / 28), n % 28]; };
  // 글자 수가 같고, 한 글자의 모음 또는 받침 한 곳만 다름(첫소리가 다르면 아님)
  function near(a, b) {
    if (!HAN.test(a || "") || !HAN.test(b || "") || a.length !== b.length || a === b) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) { const x = jamo(a[i]), y = jamo(b[i]); if (x[0] !== y[0]) return false; d += (x[1] !== y[1]) + (x[2] !== y[2]); if (d > 1) return false; }
    return d === 1;
  }
  // inp = clean_alt_input 결과 { names: [{b, n}], accts: [{name, clean, b}], alts: [{b, n, k, s}] } → { add: [{b, n, k, s}], drop: [{b, n, k}] }
  //   후보 = 같은 동(담당 동이 빈 계정 포함) 활성 키핑 계정의 이름. 같은 이름을 쓰는 계정이 둘이면 후보 하나. 후보 이름이 둘 이상이면 아무것도 하지 않는다
  //   auto = 세 글자 이상 · 그 이름을 쓰는 계정이 모두 담당 동이 정해짐. 그 밖(두 글자 등)은 ask = 부서장이 누름
  function plan(inp) {
    const A = (inp && inp.accts) || [], L = (inp && inp.alts) || [], add = [], drop = [], exact = new Set();
    A.forEach(a => { if (a.name) exact.add(a.name); if (a.clean) exact.add(a.clean); });
    ((inp && inp.names) || []).forEach(x => {
      if (!x.b || !HAN.test(x.n || "") || exact.has(x.n)) return;
      const mine = L.filter(c => c.b === x.b && c.n === x.n);
      if (mine.some(c => c.s === "auto" || c.s === "ok")) return;
      const K = new Map();
      A.filter(a => !a.b || a.b === x.b).forEach(a => new Set([a.name, a.clean]).forEach(k => { if (near(x.n, k)) K.set(k, (K.has(k) ? K.get(k) : true) && !!a.b); }));
      const asks = mine.filter(c => c.s === "ask");
      if (K.size !== 1) { asks.forEach(c => drop.push({ b: c.b, n: c.n, k: c.k })); return; }
      const [k, home] = [...K][0];
      asks.filter(c => c.k !== k).forEach(c => drop.push({ b: c.b, n: c.n, k: c.k }));
      if (mine.some(c => c.k === k)) return;   // 이미 물었거나 [아님]을 누른 짝
      add.push({ b: x.b, n: x.n, k, s: x.n.length >= 3 && home ? "auto" : "ask" });
    });
    return { add: add.slice(0, 60), drop: drop.slice(0, 60) };
  }
  // 서버 함수가 부르는 한 줄: 실패하거나 늦어도(0122가 없는 DB 포함) 부른 쪽의 일은 그대로 끝난다
  async function fill(admin, date, ms) {
    let t; const late = new Promise(r => { t = setTimeout(() => r("late"), ms || 3000); });
    const job = (async () => {
      const r = await admin.rpc("clean_alt_input", { p_date: date }); if (r.error || !r.data) return "none";
      const p = plan(r.data); if (!p.add.length && !p.drop.length) return "same";
      const w = await admin.rpc("clean_alt_fill", { p }); return w.error ? "fail" : w.data;
    })().catch(() => "fail");
    try { return await Promise.race([job, late]); } finally { clearTimeout(t); }
  }
  const API = { near, plan, fill };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  G.OPS = G.OPS || {}; G.OPS.NameNear = API;
})(typeof window !== "undefined" ? window : globalThis);
