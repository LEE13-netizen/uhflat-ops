// 시계 · 난수 · 직원 · 연동을 묶은 가짜 하루
const { makePage, FILES } = require('./page'), { Server, client, copy, same } = require('./server'), { Hotel, makeRooms, CORE, ROOMS, addDays } = require('./hotel');
process.env.TZ = 'Asia/Seoul';
const rng = s => { let a = s >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const ymd = ms => { const d = new Date(ms + 9 * 36e5); return d.toISOString().slice(0, 10); };
const at = (d, hm) => Date.parse(d + 'T' + hm + ':00+09:00');
const STAFF = [
  { uid: 'fo1', name: '김프론', dept: 'FO' }, { uid: 'fo2', name: '이프론', dept: 'FO', w: 390 }, { uid: 'foh', name: '박프장', dept: 'FO', head: true },
  { uid: 'hm1', name: '하우일', dept: 'HK', title: '하우스맨', homeB: 'main' }, { uid: 'hm2', name: '하우이', dept: 'HK', title: '하우스맨', homeB: 'annex' },
  { uid: 'hkh', name: '최키장', dept: 'HK', head: true, homeB: 'main' }, { uid: 'hkh2', name: '정키장', dept: 'HK', head: true, homeB: 'annex' },
  { uid: 'rm1', name: '메이일', dept: 'HK', homeB: 'main', w: 390 }, { uid: 'rm2', name: '메이이', dept: 'HK', homeB: 'main', w: 390 }, { uid: 'rm3', name: '메이삼', dept: 'HK', homeB: 'annex', w: 390 }, { uid: 'rm4', name: '메이사', dept: 'HK', homeB: 'annex', w: 390 },
  { uid: 'fm1', name: '시설일', dept: 'FM', w: 390 }, { uid: 'fmh', name: '시설장', dept: 'FM', head: true }, { uid: 'own', name: '대표', dept: 'MG', owner: true }];
class World {
  constructor(o) { Object.assign(this, { seed: 1, start: '2026-12-29', days: 3, fm: 3, fa: 3, nm: 6, na: 6, staff: STAFF, pNo: 0, pLost: 0 }, o); this.rand = rng(this.seed * 7919 + 13); this.now = this.t0 = at(this.start, this.hm || '00:05');
    this.srv = new Server(this); this.hotel = new Hotel(this, makeRooms(this.fm, this.fa, this.nm, this.na), this.start, this.days); this.errs = []; this.pages = []; this.syncLog = []; }
  flush() { return new Promise(r => setImmediate(r)); }
  pick(L) { return L[Math.floor(this.rand() * L.length)]; }
  today() { return ymd(this.now); }
  // ---- 예약표 연동(gsheet-resv와 같은 계산 · 같은 저장 칸) ----
  syncResv(force) {
    const T = this.today(), S = this.srv, prop = S.get('property', 'main'), days = {}; for (let i = -62; i <= 1; i++) { const d = addDays(T, i), x = S.col('roomDays').get(d); if (x) { const o = { cleanSheet: copy(x.cleanSheet) }; if (i >= 0) o.rooms = copy(x.rooms); Object.keys(x).forEach(k => { if (k.slice(0, 4) === 'fix:') o[k] = copy(x[k]); }); days[d] = o; } }
    const busy = S.list('roomSvc').filter(x => x.date === T && (x.co || x.start || x.cleaned || x.done)).map(x => x.roomId);
    const y = S.col('roomDays').get(addDays(T, -1));
    const r = CORE.compute({ stays: this.hotel.stays(T), hid: {}, nowMs: this.now, prop, days, busy, file: '시험', ROOMS, CT: null, yRooms: y && y.rooms });
    if (r.apply.hold && !force) { this.syncLog.push({ at: this.now, hold: 1, diff: r.apply.diff }); return r; }
    const p2 = copy(r.apply.property); S.merge(null, 'property', 'main', { rooms: p2.rooms, buildings: p2.buildings, src: p2.src, updatedAt: this.now });
    Object.entries(r.apply.days).forEach(([d, rooms]) => S.merge(null, 'roomDays', d, { date: d, rooms, src: { reservation: { file: '구글 연동', at: this.now } } }));
    S.write(null, 'stayIndex', 'main', () => Object.assign({ at: this.now }, copy(r.apply.stayIndex))); this.syncLog.push({ at: this.now, n: r.apply.n }); return r;
  }
  // ---- 청소표(그날 아침 사람이 만든 표) → 연동. 담당이 바뀐 방만 OPS 담당을 지운다(시작한 방 제외, 결정 70) ----
  makeSheet(d) { const x = this.srv.col('roomDays').get(d); if (!x) return; const K = {}, A = {}, Q = {}, R = this.rand, maids = this.staff.filter(s => s.dept === 'HK' && !s.head && s.title !== '하우스맨');
    Object.entries(x.rooms || {}).forEach(([id, r]) => { const k = /^퇴실/.test(r.stay) ? (R() < 0.04 ? this.pick(['재실청소', '전체재실']) : '객실청소') : r.stay === '연박' ? (R() < 0.03 ? '객실청소' : r.clean || '재실청소') : r.stay === '입실' && R() < 0.3 ? '준비완료' : ''; if (!k || R() < 0.02) return; K[id] = k;
      const L = maids.filter(m => m.homeB === id.split('-')[0]); const z = R(); A[id] = z < 0.86 ? this.pick(L).name : z < 0.9 ? L.map(m => m.name).slice(0, 2).join('/') : z < 0.93 ? '없는이름' : ''; if (!A[id]) delete A[id]; if (/재실/.test(k) && R() < 0.35) Q[id] = this.pick([{ from: '10:00', to: '12:00' }, { from: '13:00', to: '15:00' }, { from: '15:00', to: '20:00' }]); });
    this.sheet = { d, K, A, Q }; }
  syncClean() { const s = this.sheet; if (!s || s.d !== this.today()) return; const S = this.srv, cur = S.col('roomDays').get(s.d) || {}, old = cur.assign || {}, rq = {}; Object.keys(s.Q).concat(Object.keys(cur.requests || {})).forEach(id => { if (!same((cur.requests || {})[id], s.Q[id])) rq[id] = this.now; });
    S.merge(null, 'roomDays', s.d, { date: s.d, cleanSheet: copy(s.K), assign: copy(s.A), requests: copy(s.Q), requestsAt: Object.assign({}, cur.requestsAt || {}, rq) });
    Object.keys(Object.assign({}, old, s.A)).forEach(id => { if ((old[id] || '') === (s.A[id] || '')) return; const v = S.col('roomSvc').get(s.d + '__' + id); if (v && v.asg && !v.start && !v.cleaned && !v.done) S.merge(null, 'roomSvc', s.d + '__' + id, { asg: null, updatedAt: this.now, log: [{ at: this.now, by: '청소표 연동', uid: '', role: 'FO', act: '담당 → 청소표대로(연동)' }] }); }); }
  // 예약표가 하루 중에 바뀐다: 취소 · 방 이동 · 연장 · 줄임 · 당일 예약
  churn() { const T = this.today(), R = this.rand, H = this.hotel, z = R(), live = H.bk.filter(b => !b.x && addDays(b.s, b.n) >= T && b.s <= addDays(T, 2)); const free = (room, s, n, me) => { for (let i = 0; i < n; i++) { const o = H.at(room, addDays(s, i)); if (o && o !== me) return false; } return true; }; const b = live.length ? this.pick(live) : null;
    if (z < .2) { if (!b || b.s < T) return ''; b.x = 1; return '취소 ' + b.room + ' ' + b.s; }
    if (z < .5) { if (!b) return ''; const to = this.pick(H.rooms), id = to.b + '-' + to.no; if (id === b.room) return ''; if (b.s >= T) { if (!free(id, b.s, b.n, b)) return ''; const o = b.room; b.room = id; return `입실 전 방 이동 ${o}→${id}`; }
      const left = b.n - Math.round((Date.parse(T) - Date.parse(b.s)) / 864e5); if (left < 1 || !free(id, T, left, b)) return ''; const o = b.room; b.n -= left; H.add(id, T, left, { resNo: b.resNo }); return `투숙 중 방 이동 ${o}→${id}`; }
    if (z < .65) { if (!b || b.s > T) return ''; const e = addDays(b.s, b.n); if (!free(b.room, e, 1, b)) return ''; b.n++; return '연장 ' + b.room; }
    if (z < .75) { if (!b || b.n < 2 || addDays(b.s, b.n - 1) < T) return ''; b.n--; return '줄임 ' + b.room; }
    const r = this.pick(H.rooms), id = r.b + '-' + r.no, n = 1 + Math.floor(R() * 2); if (!free(id, T, n)) return ''; H.add(id, T, n); return '당일 예약 ' + id; }
  churnSheet() { const s = this.sheet, R = this.rand, ids = Object.keys(s.K); if (!ids.length) return ''; const id = this.pick(ids), z = R(), L = this.staff.filter(m => m.dept === 'HK' && !m.head && m.title !== '하우스맨' && m.homeB === id.split('-')[0]); if (z < .6) { s.A[id] = this.pick(L).name; return '담당 ' + id + ' ' + s.A[id]; } if (z < .8) { s.Q[id] = { from: '14:00', to: '16:00' }; return '요청 ' + id; } s.K[id] = this.pick(['객실청소', '재실청소', '전체재실']); return '종류 ' + id + ' ' + s.K[id]; }
  // ---- 직원 화면 ----
  async login(u, ls) {
    const P = makePage(this, u, ls), g = P.g; P.net = () => { const r = this.rand(); return r < this.pNo ? 'no' : r < this.pNo + this.pLost ? 'lost' : ''; };
    const k = P.k = client(this.srv, u, op => P.net(op));
    P.run('js/model.js'); const O = g.OPS; k.OPS = O;
    O.Auth = { kind: u.legacy ? 'legacy' : 'personal', uid: u.uid, login_id: u.uid, name: u.name, title: u.title || '', role: u.owner ? 'super_admin' : u.head ? 'dept_admin' : 'staff', dept: u.dept, deptName: '', owner: !!u.owner, head: !!u.head, lead: !!u.lead, admin: !!(u.owner || u.head), allowed: u.owner ? ['FO', 'HK', 'FM', 'MG'] : [u.dept], homeB: u.homeB || '', hbKnown: true, lock() {} };
    const roster = this.staff.map(s => ({ user_id: s.uid, name: s.name, clean_name: '', active: true, departments: { code: s.dept } }));
    O.SB = { from: () => { const c = { select: () => c, eq: () => c, in: () => c, order: () => c, then: (a, b) => Promise.resolve({ data: roster, error: null }).then(a, b) }; return c; }, rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), storage: { from: () => ({ createSignedUrl: async () => ({ data: null, error: { message: 'x' } }) }) } };
    g.claude = { use: async x => x === 'user' ? { id: async () => u.uid, me: async () => ({ id: u.uid, name: u.name }), profiles: async ids => Object.fromEntries((ids || []).map(i => [i, this.staff.find(s => s.uid === i)]).filter(x => x[1]).map(([i, s]) => [i, { name: s.name }])), can: async () => true, isOwner: async () => !!u.owner } : null };
    for (const f of FILES.slice(1)) { P.run(f); if (f === 'js/store.js') { O.Store.init = async function () { this.backend = k.backend; return 'db'; }; } }
    P.A = g.__A; await this.flush(); for (let i = 0; i < 6; i++) { k.deliver(); await P.tick(); await this.flush(); } this.pages.push(P); return P;
  }
  // 직원이 자기 화면을 본다: 밀린 알림 → 타이머 → 다시 그리기
  async look(P, fresh = true) { if (fresh) P.k.sync(); P.k.deliver(); this.now += 25; await P.tick(); if (P.k.dirty()) { P.k.deliver(); this.now += 25; await P.tick(3); } }
}
module.exports = { World, STAFF, rng, ymd, at, addDays, copy, same };
if (require.main === module) (async () => {
  const big = process.argv[2] === 'big'; const w = new World(big ? { fm: 9, fa: 7, nm: 14, na: 15, hm: '08:00' } : { hm: '08:00' }); w.syncResv(); w.makeSheet(w.today()); w.syncClean();
  console.log('rooms', w.hotel.rooms.length, JSON.stringify(w.syncLog));
  for (const u of STAFF) { const t = Date.now(); const P = await w.login(u); const t1 = Date.now(); for (let i = 0; i < 10; i++) P.A.render(); const h = P.document.getElementById('view').innerHTML; console.log(u.name, 'login', t1 - t, 'ms render', (Date.now() - t1) / 10, 'tab', P.A.st.tab, 'html', h.length, 'btn', P.document.querySelectorAll('button').length, 'err', P.errors.length, P.errors.slice(0, 3).map(e => e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
})();
