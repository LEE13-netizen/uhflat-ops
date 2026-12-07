/* 씨앗 값(seed)으로 정해지는 난수. 같은 seed = 같은 순서의 값 = 같은 시뮬레이션 결과(재현).
   Math.random은 쓰지 않는다. 시나리오마다 따로 갈라 쓰면(fork) 한 시나리오를 바꿔도 다른 시나리오 난수가 밀리지 않는다. */
function mulberry32(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function hashStr(str) { let h = 2166136261 >>> 0; for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
function makeRng(seed) {
  const r = mulberry32(seed);
  const api = {
    seed,
    next: r,
    chance: p => r() < p,
    int: (a, b) => a + Math.floor(r() * (b - a + 1)),
    pick: a => a[Math.floor(r() * a.length)],
    shuffle: a => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; },
    norm: (m, sd) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); },
    logn: (med, p95) => med * Math.exp(Math.log(p95 / med) / 1.645 * api.norm(0, 1)),
    fork: label => makeRng((seed ^ hashStr(label)) >>> 0)
  };
  return api;
}
module.exports = { makeRng, hashStr };
