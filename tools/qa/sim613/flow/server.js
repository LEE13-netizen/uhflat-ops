// 가짜 서버: 문서 저장소 + 운영 DB 규칙(0018 · 0020 · 0021 · 0032 · 0053 · 0057 · 0061 · 0093 · 0100 · 0101)을 옮긴 판정. 실제 DB에는 붙지 않는다.
const J = JSON.stringify, copy = v => v === undefined ? undefined : JSON.parse(J(v));
const canon = x => Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.keys(x).filter(k => x[k] !== undefined).sort().reduce((o, k) => (o[k] = canon(x[k]), o), {}) : x;
const same = (a, b) => J(canon(a == null ? null : a)) === J(canon(b == null ? null : b));
const FLOW = { '접수': ['배정', '진행 중', '보류', '취소'], '배정': ['진행 중', '접수', '보류', '취소'], '진행 중': ['완료 대기', '완료', '보류'], '완료 대기': ['완료', '진행 중'], '보류': ['진행 중', '접수', '취소'], '완료': ['진행 중'], '취소': [] };
const FREE = ['status', 'updatedAt', 'startedAt', 'doneAt', 'ack'];
const FO_ONLY = ['vip', 'kindSet', 'reply', 'sent', 'late', 'ext', 'prio', 'pwGiven', 'foAck', 'foCoAck', 'ci', 'ns'];
const STEP = ['start', 'cleaned', 'done', 'stillIn', 'hkAck', 'co'];
const APPEND = new Set(['taskEvents', 'handoffs', 'handovers', 'duty', 'daySnap']);
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
const deny = m => { const e = new Error(m); e.code = '42501'; e.ko = true; return e; };
class Server {
  constructor(world) { this.w = world; this.cols = {}; this.clients = []; this.audit = []; this.viol = []; this.seq = 0; this.nWrites = 0; this.denied = new Map(); this.hooks = []; }
  col(c) { return this.cols[c] || (this.cols[c] = new Map()); }
  get(c, id) { const v = this.col(c).get(id); return v ? Object.assign({ id }, copy(v)) : null; }
  list(c) { return [...this.col(c)].map(([id, v]) => Object.assign({ id }, copy(v))); }
  check(u, c, id, old, neu, op) {
    if (!u) return neu;                               // 서버 함수(연동)
    if (u.owner) return neu;
    const d = u.dept, head = !!u.head, lead = !!u.lead, strip = (o, ks) => { const x = Object.assign({}, o || {}); ks.forEach(k => delete x[k]); delete x.id; return x; };
    if (op === 'delete') { if (c === 'manualStays') { if (d !== 'FO') throw deny('직접 추가 예약 지우기는 프론트만'); return null; } throw deny('지우기는 SYSTEM OWNER만'); }
    if (APPEND.has(c)) { if (old) throw deny(c + ' 고치기 불가(추가만)'); if (c === 'duty') return Object.assign({}, neu, { byUid: u.uid, by: u.name }); return c === 'daySnap' ? Object.assign({}, neu, { uid: u.uid, by: u.name }) : Object.assign({}, neu, { uid: u.uid, role: d, by: u.name }); }
    if (c === 'tasks') {
      if (!old) { if (neu.status !== '접수') throw deny('새 업무는 접수 상태로만'); if (neu.fromDept !== d) throw deny('요청 부서는 내 부서여야'); return Object.assign({}, neu, { createdUid: u.uid, createdRole: d, createdBy: u.name }); }
      if (!same(strip(neu, FREE), strip(old, FREE))) throw deny('업무 내용은 SYSTEM OWNER만');
      const s0 = old.status, s1 = neu.status;
      if (s0 !== s1) { if (!(FLOW[s0] || []).includes(s1)) throw deny(`허용되지 않는 상태 이동 ${s0}→${s1}`); const fd = old.fromDept, td = old.toDept;
        const ok = (head && (d === td || d === fd)) || (s0 === '완료 대기' || s0 === '완료' ? d === fd : s1 === '취소' ? d === fd : d === td || (d === 'FO' && ['진행 중', '완료 대기', '완료'].includes(s1)));
        if (!ok) throw deny(`${d} 부서는 ${s0}→${s1} 불가`); }
      return neu;
    }
    if (c === 'property' || c === 'roomDays' || c === 'stayIndex' || c === 'manualStays') { if (d !== 'FO') throw deny(c + ' 저장은 프론트만'); return neu; }
    if (c === 'ooo') { if (d !== 'FM') throw deny('판매 중지는 시설 · 관리만'); return neu; }
    if (c === 'settings') { if (!(head || lead)) throw deny('설정은 부서장만'); return neu; }
    if (c === 'staff') throw deny('직원 목록은 OWNER만');
    if (c === 'linenCfg') { if (!(id !== 'insp' && head && d === 'HK')) throw deny('린넨 기준표는 키핑 부서장만'); return neu; }
    if (c === 'roomSvc') {
      const bad = FO_ONLY.filter(k => !same(old ? old[k] : null, neu[k])); if (d !== 'FO' && bad.length) throw deny('프론트만 바꾸는 칸(' + bad + ')');
      if (old) { const o = old.log || [], n = neu.log || []; let k = -1; for (let i = 0; i <= Math.min(n.length, 3); i++) if (n.length - i <= o.length && n.length >= Math.min(o.length + i, 20) && same(n.slice(i), o.slice(0, n.length - i))) { k = i; break; }
        if (k < 0) throw deny('청소 기록 이력을 고치거나 지움'); const M = ['log', 'updatedAt', 'date', 'roomId', 'propertyId']; if (k === 0 && !same(strip(neu, M), strip(old, M))) throw deny('청소 상태를 바꾸면서 이력 없음'); }
      const ch = k => !same(old ? old[k] : null, neu[k]), rid = id.split('__')[1], date = id.split('__')[0], rb = rid.split('-')[0];
      if (d === 'FM') { if (STEP.concat('asg').some(ch)) throw deny('퇴실 · 청소 단계 · 담당은 프론트와 키핑이'); return neu; }
      if (d === 'HK') {
        const step = STEP.some(ch), asg = ch('asg'); if (!step && !asg) return neu;
        if (u.homeB && rb !== u.homeB) throw deny('다른 동 방');
        if (head || lead || u.title === '하우스맨') return neu;
        const day = this.col('roomDays').get(date) || {}, r = (day.rooms || {})[rid] || null, dk = (day.cleanSheet || {})[rid];
        if (neu.done != null && !(old && old.done) && !neu.ext) { const ds = r && !r.ask ? r.stay : null; if ((/^퇴실/.test(ds || '') && !['재실청소', '전체재실'].includes(dk || '')) || (!ds && dk === '객실청소')) throw deny('입실 가능은 부서장 · 하우스맨'); }
        if (asg) { if (!(neu.asg && neu.asg.to === u.uid)) throw deny('담당은 부서장이'); }
        if (!step) return neu;
        let who; if (neu.asg && typeof neu.asg === 'object') { if (neu.asg.to) { if (neu.asg.to === u.uid) return neu; throw deny('다른 직원 담당'); } who = neu.asg.name || ''; } else who = (day.assign || {})[rid] || '';
        const L = String(who).split(/[\/,·&+]/).map(norm).filter(Boolean); if (!L.length) throw deny('배정 안 된 방'); if (!L.includes(norm(u.name))) throw deny('다른 직원 담당 방');
      }
      return neu;
    }
    return neu;
  }
  write(u, c, id, f, op) {
    const m = this.col(c), old = m.get(id) || null; let neu;
    try { neu = this.check(u, c, id, old, op === 'delete' ? null : f(old), op); }
    catch (e) { const k = `${u ? u.dept + (u.head ? '장' : u.title === '하우스맨' ? '하' : '') : '연동'}|${c}|${e.message}`; this.denied.set(k, (this.denied.get(k) || 0) + 1); throw e; }
    this.nWrites++; const at = this.w.now; const before = old, after = neu ? copy(neu) : null; if (after) { delete after.id; m.set(id, after); } else m.delete(id);
    const ev = { n: ++this.seq, at, u: u ? u.uid : '', c, id, before, after }; this.audit.push(ev); if (this.audit.length > 6000) this.audit.splice(0, 2000);
    this.hooks.forEach(h => h(ev, u));
    this.clients.forEach(k => k.push(c, id, after)); return after;
  }
  merge(u, c, id, p) { return this.write(u, c, id, old => { const q = copy(p), o = Object.assign({}, old || {}); if (Array.isArray(q.log)) q.log = q.log.concat(o.log || []).slice(0, 20); return Object.assign(o, q); }); }
  mergeIf(u, c, id, p, x) { const o = this.col(c).get(id) || {}; if (Object.keys(x || {}).some(k => !same(o[k], x[k]))) return false; this.merge(u, c, id, p); return true; }
}
// 직원 한 명의 저장 창구: 실제 web/store-supabase.js처럼 내 저장은 바로 내 사본에, 남의 저장은 늦게 도착
function client(srv, u, net) {
  const map = {}, w = [], q = []; const C = c => map[c] || (map[c] = new Map(srv.list(c).map(x => { const id = x.id; delete x.id; return [id, x]; })));
  const emit = c => w.forEach(x => { if (x.c === c && x.on) x.dirty = true; });
  const addLog = (add, old) => { const h = new Set((old || []).slice(0, add.length + 5).map(x => J(x))); return add.filter(x => !h.has(J(x))).concat(old || []).slice(0, 20); };
  const local = (c, id, v) => { if (v == null) C(c).delete(id); else { const x = copy(v); delete x.id; C(c).set(id, x); } emit(c); };
  const patchL = (c, id, p) => { const o = C(c).get(id) || {}, q2 = Object.assign({}, p); if (Array.isArray(q2.log)) q2.log = addLog(q2.log, o.log); local(c, id, Object.assign({}, o, q2)); };
  const neterr = () => new Error('Failed to fetch');
  const lost = [], sig = d => J(d, (k, v) => typeof v === 'number' && v >= 1e12 ? 0 : v);
  // net(op) → '' 정상 · 'no' 서버에 닿지 않음 · 'lost' 저장됐는데 응답을 못 받음
  const go = async (op, f, after) => { const r = net(op); if (r === 'no') throw k.OPS.saveErr(neterr()); let v; try { v = f(); } catch (e) { throw e; } if (r === 'lost') throw k.OPS.saveErr(neterr()); if (after) after(v); return v; };
  let n = 0;
  const k = { u, OPS: null, dirty: () => w.some(x => x.dirty), q,
    push(c, id, v) { if (map[c] || w.some(x => x.c === c)) q.push([c, id, v ? copy(v) : null]); },
    // 밀린 알림을 받는다(화면을 볼 때). frozen이면 받지 않음(오래 열어 둔 화면)
    sync() { while (q.length) { const [c, id, v] = q.shift(); if (v == null) C(c).delete(id); else C(c).set(id, v); emit(c); } },
    deliver() { let any = false; w.forEach(x => { if (!x.dirty || !x.on) return; x.dirty = false; any = true; const L = []; C(x.c).forEach((v, id) => { if (!x.f || v[x.f] === x.v) L.push(Object.assign({ id }, copy(v))); }); x.fn(L); }); return any; } };
  k.backend = { kind: 'db',
    add: (c, d) => { const s = sig(d); const hit = lost.find(x => x.c === c && x.s === s && srv.w.now - x.at < 6e5 && srv.col(c).has(x.id)); if (hit) { lost.splice(lost.indexOf(hit), 1); local(c, hit.id, d); return Promise.resolve(hit.id); }
      const id = 's' + srv.w.now.toString(36) + (++n).toString(36) + u.uid; return go('add', () => { try { srv.write(u, c, id, () => copy(d)); } finally {} return id; }, () => local(c, id, d)).catch(e => { if (e.kind === 'net') lost.push({ c, s, id, at: srv.w.now }); throw e; }); },
    set: (c, id, d) => go('set', () => srv.write(u, c, id, () => copy(d)), () => local(c, id, d)),
    update: (c, id, p) => go('update', () => { if (!srv.col(c).has(id)) throw deny('기록 없음'); srv.write(u, c, id, o => Object.assign({}, o, copy(p))); }, () => { if (C(c).has(id)) local(c, id, Object.assign({}, C(c).get(id), p)); }),
    merge: (c, id, p) => go('merge', () => srv.merge(u, c, id, p), () => patchL(c, id, p)),
    mergeIf: (c, id, p, x) => go('mergeIf', () => srv.mergeIf(u, c, id, p, x), ok => { if (ok) patchL(c, id, p); }),
    addOnce: (c, id, d) => go('addOnce', () => { if (srv.col(c).has(id)) return false; srv.write(u, c, id, () => copy(d)); return true; }, ok => { if (ok) local(c, id, d); }),
    remove: (c, id) => go('remove', () => srv.write(u, c, id, null, 'delete'), () => local(c, id, null)),
    get: async (c, id) => { if (net('get')) throw k.OPS.saveErr(neterr(), '불러오기'); return srv.get(c, id); },
    all: async c => srv.list(c), getMany: async (c, ids) => ids.map(i => srv.get(c, i)).filter(Boolean),
    listWhere: async (c, f, v) => srv.list(c).filter(x => x[f] === v), refresh() {},
    watch: (c, fn) => { C(c); const x = { c, fn, on: true, dirty: true }; w.push(x); return () => { x.on = false; w.splice(w.indexOf(x), 1); }; },
    watchWhere: (c, f, v, fn) => { C(c); const x = { c, f, v, fn, on: true, dirty: true }; w.push(x); return () => { x.on = false; w.splice(w.indexOf(x), 1); }; } };
  srv.clients.push(k); return k;
}
module.exports = { Server, client, copy, same, canon };
