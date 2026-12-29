// 되돌리기 = 처음: 무작위 저장 → audit_undo → 그 칸이 처음 값인지, 다른 사람이 나중에 바꾼 값을 덮지 않는지
//   쓰는 법: node undo.js <DB 번호> <초>
const D = require('./db.js'), L = require('./lib.js'), K = +process.argv[2] || 1, SEC = +process.argv[3] || 20, r = L.rng(K * 777), out = {};
const note = (k, x) => { const o = out[k] = out[k] || { n: 0, x: [] }; o.n++; if (o.x.length < 2) o.x.push(String(x).slice(0, 700)); };
const eq = (a, b) => JSON.stringify(sort(a)) === JSON.stringify(sort(b)), sort = v => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] != null).map(k => [k, sort(v[k])])) : v === undefined ? null : v);
const st = who => ({ at: 1e12 + r.i(1, 1e9), by: '시험' + who, uid: D.U[who] });
const VAL = { roomSvc: { co: () => st('FOH'), ext: () => st('FOH'), prio: () => r.pick([true, null]), reply: () => ({ type: r.pick(['time', 'refuse', 'none']), from: '11:00', to: '13:00', at: r.i(1, 1e9) }), start: () => st('FOH'), cleaned: () => Object.assign(st('FOH'), { kind: '객실청소', ln: { large: r.i(0, 9), small: r.i(0, 9) }, dirty: r.p(0.5) }), done: () => Object.assign(st('FOH'), { kind: '객실청소' }), asg: () => '직원' + r.i(1, 9) }, tpl: { title: () => '제목' + r.i(1, 99), cat: () => r.pick(['입실', '투어']), body: () => ({ all: { ko: '글' + r.i(1, 99) + '\n둘째' } }), pin: () => r.pick([1, 2, null]), hidden: () => r.p(0.5) }, settings: { stayCycle: () => r.i(2, 5), opt: () => ({ a: r.i(1, 9), b: { c: [r.i(1, 9), { d: '값' + r.i(1, 9) }] } }) } };
async function main() {
  const c = await D.conn('ops' + K), end = Date.now() + SEC * 1000; let n = 0, un = 0, ref = 0, save = 0; const why = {};
  const get = async (col, id) => { await c.query('reset role'); const q = await c.query('select data from public.ops_docs where col=$1 and id=$2', [col, id]); return q.rows[0] ? q.rows[0].data : null; };
  const put = async (u, col, id, p) => { await D.who(c, D.U[u]); try { await c.query('select public.ops_merge($1,$2,$3::jsonb)', [col, id, JSON.stringify(p)]); } catch (e) { why[col + ' ' + u + ': ' + e.message.slice(0, 80)] = (why[col + ' ' + u + ': ' + e.message.slice(0, 80)] || 0) + 1; return null; } await c.query('reset role'); save++; const a = (await c.query('select max(id) i from private.biz_audit where col=$1 and doc_id=$2', [col, id])).rows[0]; return a.i; };
  const undo = async (u, id) => { await D.who(c, D.U[u]); try { await c.query('select public.audit_undo($1,true)', [id]); un++; return ''; } catch (e) { ref++; return e.message; } };
  const strip = d => { if (!d) return d; const o = Object.assign({}, d); ['log', 'edits', 'updatedAt'].forEach(k => { o[k] = undefined; }); return JSON.parse(JSON.stringify(o)); };
  while (Date.now() < end) {
    const col = r.pick(['roomSvc', 'roomSvc', 'tpl', 'settings']), V = VAL[col], ks = Object.keys(V), rid = r.pick(['main-1201', 'main-1202', 'annex-301']), id = col === 'roomSvc' ? '2026-12-30__' + rid + (r.p(0.3) ? '' : '') : col === 'settings' ? 'main' : 'fz' + r.i(1, 9), mk = () => { const p = {}; for (let i = r.i(1, 3); i > 0; i--) { const k = r.pick(ks); p[k] = V[k](); } if (col === 'roomSvc') Object.assign(p, { date: '2026-12-30', roomId: rid, log: [{ at: Date.now(), act: '시험' }] }); return p; };
    const A = await get(col, id), p1 = mk(), a1 = await put('OWN', col, id, p1); n++; if (!a1) continue; const B = await get(col, id), mode = r.pick(['바로', '다른 칸 뒤', '같은 칸 뒤', '두 번']);
    if (A && eq(strip(A), strip(B))) continue;
    if (!A) { continue; }
    const keys = Object.keys(p1).filter(k => !['log', 'date', 'roomId'].includes(k) && !eq(A[k], B[k])); let C = B;
    if (mode === '다른 칸 뒤') { const k = ks.find(z => !(z in p1)); if (!k) continue; if (!await put('OWN', col, id, { [k]: V[k]() })) continue; C = await get(col, id); }
    if (!keys.length) { note('바꾼 칸 밖이 바뀜 — ' + col, JSON.stringify(Object.keys(B).filter(q => !eq(A[q], B[q])))); continue; }
    if (mode === '같은 칸 뒤') { const k = keys[0], v = V[k](); if (eq(v, B[k])) continue; if (!await put('OWN', col, id, { [k]: v })) continue; C = await get(col, id); if (eq(C[k], B[k])) continue; }
    const e = await undo('OWN', a1), Z = await get(col, id);
    if (mode === '같은 칸 뒤') { if (!e) note('나중에 바뀐 칸을 덮음', JSON.stringify({ col, k: keys[0], B: B[keys[0]], C: C[keys[0]], Z: Z[keys[0]] })); else if (!eq(strip(Z), strip(C))) note('거절했는데 값이 바뀜', col); if (e && !/[가-힣]/.test(e)) note('영어 오류', e); continue; }
    if (e) { note('되돌리기가 거절됨(' + mode + ') — ' + e.replace(/\d+/g, 'n').slice(0, 70), JSON.stringify({ col, p1 })); continue; }
    const want = Object.assign({}, strip(C)); keys.forEach(k => { if (A[k] === undefined) want[k] = undefined; else want[k] = A[k]; });
    if (!eq(strip(Z), JSON.parse(JSON.stringify(want)))) { const W2 = JSON.parse(JSON.stringify(want)), Z2 = strip(Z), bad = [...new Set(Object.keys(Z2).concat(Object.keys(W2)))].filter(k => !eq(Z2[k], W2[k])); note('되돌린 값이 처음과 다름(' + mode + ') — ' + col + '.' + bad.join(','), JSON.stringify(bad.map(k => ({ k, 처음: A[k], 저장: B[k], 되돌림: Z[k] })))); }
    if (mode === '두 번') { const e2 = await undo('OWN', a1); if (!e2) note('두 번 되돌려짐', col); }
  }
  console.log('DB', K, '자료', n, '저장', save, '되돌림', un, '거절', ref, JSON.stringify(why).slice(0, 500)); Object.entries(out).forEach(([k, v]) => console.log(k, '×' + v.n, v.x[0])); await c.end();
}
main().catch(e => { console.error('실패', e.stack.slice(0, 300)); process.exit(1); });
