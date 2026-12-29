// 재고 무작위 사건(실사 · 입고 · 고침 · 취소 · 폐기 · 분실 · 타지점 · 오염 · 확인 · 돌려보냄) → 서버가 셈한 총재고를 적어 두고 oracle_stock.py가 결정 문서만 보고 다시 셈한다
//   쓰는 법: node stock.js <일꾼 1~4> <초> <결과 파일>
const D = require('./db.js'), L = require('./lib.js'), fs = require('fs');
const K = +process.argv[2] || 1, SEC = +process.argv[3] || 20, fd = fs.openSync(process.argv[4], 'w'), r = L.rng(K * 131 + 7);
const IT = ['dcs', 'dcq', 'mcs', 'mcq', 'pds', 'pdq', 'dfs', 'dfq', 'pc', 'small', 'large'];
const out = o => fs.writeSync(fd, JSON.stringify(o) + '\n');
async function main() {
  const c = await D.conn('ops' + K), own = D.U.OWN, end = Date.now() + SEC * 1000; await D.who(c, own);
  const mv = [], lg = []; let n = 0, rej = 0, chk = 0, req = 0;
  const q1 = async (sql, a) => { try { return { v: (await c.query(sql, a)).rows[0] }; } catch (e) { rej++; return { e: e.message }; } };
  while (Date.now() < end) {
    const b = r.pick(['main', 'annex']), item = r.pick(IT), p = r(); n++;
    if (p < 0.3) {
      const kind = r.p(0.35) ? 'count' : 'in', qty = r.pick([0, r.i(1, 9), r.i(10, 900), -1, 1.5, 100000]), rq = 'fuzz-' + K + '-' + (100000 + ++req), a = [kind, b, JSON.stringify([{ item, qty, calc: 0 }]), rq];
      const sql = 'select public.stock_put($1,$2,$3::jsonb,$4) v', x = await q1(sql, a), good = Number.isInteger(qty) && qty >= 0 && qty <= 99999;
      out({ t: 'try', good, ok: !!x.v, what: kind, qty });
      if (x.v) {
        const id = x.v.v.ids[0]; mv.push({ id, void: false }); out({ t: 'put', id, kind, b, item, qty });
        if (r.p(0.3)) { const y = await q1(sql, a); out({ t: 'again', same: !!y.v && y.v.v.ids[0] === id }); }
      }
    } else if (p < 0.45 && mv.length) {
      const m = r.pick(mv), qty = r.p(0.4) ? null : r.i(0, 500), x = await q1('select public.stock_fix($1,$2,$3) v', [m.id, qty, 'x']);
      out({ t: 'try', good: !m.void, ok: !!x.v, what: 'fix' });
      if (x.v) { if (qty === null) m.void = true; out({ t: 'fix', id: m.id, qty }); }
    } else if (p < 0.72) {
      const flow = r.pick(['discard', 'lost', 'out', 'soil']), qty = r.pick([0, -2, r.i(1, 50), 51, 501]), good = qty >= 1 && qty <= (flow === 'out' ? 500 : 50);
      const x = await q1("insert into public.linen_log(branch_id,b,kind,flow,item,qty,why,dest) values('SEOCHO',$1,'discard',$2,$3,$4,$5,$6) returning id", [b, flow, item, qty, flow === 'discard' ? 'torn' : null, flow === 'out' ? '강남점' : null]);
      out({ t: 'try', good, ok: !!x.v, what: flow, qty });
      if (x.v) { lg.push({ id: x.v.id, flow, st: '' }); out({ t: 'loss', id: x.v.id, b, item, flow, qty }); }
    } else if (lg.length) {
      const g = r.pick(lg), k = r.pick(['ok', 'ok', 'back', 'void', 'undo']), target = k === 'undo' ? g.rev : g.id;
      if (!target) continue;
      const good = k === 'undo' ? g.st === 'ok' || g.st === 'back' : k === 'void' ? g.st !== 'void' : g.st === '' && g.flow !== 'soil';
      const x = await q1("insert into public.linen_log(branch_id,b,kind,ref,note) values('SEOCHO','main',$1,$2,$3) returning id", [k === 'undo' ? 'void' : k, target, k === 'back' ? '사유' : null]);
      out({ t: 'try', good, ok: !!x.v, what: k + '/' + g.flow + '/' + g.st });
      if (x.v) { if (k === 'undo') { g.st = ''; g.rev = null; } else { g.st = k; if (k !== 'void') g.rev = x.v.id; else g.rev = null; } out({ t: 'rev', id: g.id, k }); }
    }
    if (n % 5 === 0) { const x = await q1("select public.linen_loss_list(d-1,d) v from (select (now() at time zone 'Asia/Seoul')::date d) z", []); chk++; out({ t: 'chk', now: x.v.v.now.map(z => [z.b, z.item, z.qty]), days: x.v.v.days.map(z => [z.b, z.item, z.flow, z.qty]) }); }
  }
  console.log(K, '사건', n, '서버 거절', rej, '셈 비교', chk); await c.end();
}
main().catch(e => { console.error(K, '실패', e.message); process.exit(1); });
