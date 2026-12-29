// 서버 함수(rpc) 퍼징: 맞는 인자에서 하나를 이상한 값으로. 성공한 이상한 값 · 영어(그대로 나가는) 오류 · 시간 넘김을 모은다. 호출마다 되돌림(rollback)
//   쓰는 법: node rpc.js <일꾼 1~4> <인자마다 횟수> [g = 받아들인 값도 보임]
const D = require('./db.js'), L = require('./lib.js');
const K = +process.argv[2] || 1, N = +process.argv[3] || 40, r = L.rng(K * 97), T = '2026-12-30';
const dv = [null, '2026-02-30', '1900-01-01', '9999-12-31', '0001-01-01', 'infinity', '-infinity', '', 'x', '２０２６-12-30'];
const iv = [null, -1, 0, 1, 1.5, 2147483647, 2147483648, 9e18, 'x', '１'];
const jv = [null, {}, [], [[]], [null], [1], ['x'], 'str', 1, true, { a: { b: { c: [[[[]]]] } } }, Array.from({ length: 5000 }, () => ({}))];
const tv = () => r.pick(L.NASTY.concat(['x'.repeat(1e5), '가'.repeat(2001)]));
const g1 = { room: 'main-1203', ci: T, out: '2027-01-02', name: '홍시험', resNo: 'AB12345' };
// 이름: [계정, { 인자: [꼴, 맞는 값] }]
const S = {
  audit_list: ['OWN', { p: ['j', { from: T, to: T, limit: 20 }] }],
  audit_mine: ['FO1', { p: ['j', { limit: 3 }] }],
  audit_logins: ['OWN', { p: ['j', {}] }],
  audit_note: ['FO1', { p_act: ['t', 'export_csv'], p: ['j', { n: 1 }] }],
  chat_send: ['FO1', { p_body: ['t', '1203호 생수 2병'], p_client_id: ['t', 'c-1'], p_mentions: ['a', []], p_reply: ['i', null], p_parse: ['j', { kind: 'deliv', room: '1203', rid: 'main-1203', items: [{ id: 'water', qty: 2 }] }] }],
  chat_sos_send: ['FO1', { p_kind: ['t', 'fire'], p_body: ['t', 'x'], p_client_id: ['t', 'c-2'] }],
  chat_dict_add: ['FO1', { p_phrase: ['t', '물건너'], p_kind: ['t', 'item'], p_item: ['t', 'water'] }],
  chat_ref_status: ['FO1', { p_ids: ['a', [1]] }],
  clean_make_request: ['FO1', { p_date: ['d', '2026-12-31'] }],
  clean_memo_set: ['FO1', { p_room: ['t', 'main-1203'], p_text: ['t', '메모'] }],
  clean_sheet_done: ['FO1', { p_from: ['d', T], p_to: ['d', T], p_bld: ['t', null], p_no: ['t', null] }],
  door_pw_set: ['FO1', { p_room: ['t', 'main-1203'], p_pw: ['t', '1234*'] }],
  door_pw_bulk: ['FO1', { p_rows: ['j', [{ room: 'main-1203', pw: '1234' }]] }],
  guest_board: ['FO1', { p_date: ['d', T] }],
  guest_contacts: ['FO1', { p_from: ['d', T], p_to: ['d', T] }],
  guest_get: ['FO1', { p_room: ['t', 'main-1203'], p_date: ['d', T] }],
  guest_put: ['FO1', { p: ['j', Object.assign({ phones: [{ n: '01012345678', s: 'manual' }] }, g1)], p_version: ['i', null] }],
  guest_put_many: ['FO1', { p_rows: ['j', [Object.assign({ phones: ['01012345678'] }, g1)]], p_from: ['t', 'resv'] }],
  guest_first_put: ['FO1', { p: ['j', { room: 'main-1204', ci: null, out: null, name: '김시험', key: 'k1' }] }],
  guest_search: ['FO1', { p_q: ['t', '홍'], p_from: ['d', T], p_to: ['d', T], p_room: ['t', null], p_state: ['t', null], p_offset: ['i', 0] }],
  guest_recon: ['FO1', { p_from: ['d', T], p_to: ['d', T] }],
  guest_note_set: ['FO1', { p_room: ['t', 'main-1203'], p_ci: ['d', T], p_note: ['t', 'x'], p_version: ['i', 1] }],
  linen_loss_list: ['HKH', { p_from: ['d', T], p_to: ['d', T] }],
  stock_moves_list: ['HKH', { p_from: ['d', T], p_to: ['d', T] }],
  stock_put: ['HKH', { p_kind: ['t', 'count'], p_b: ['t', 'main'], p_lines: ['j', [{ item: 'large', qty: 100, calc: 90, note: 'x' }]], p_req: ['t', 'r1'] }],
  stock_item_put: ['HKH', { p_id: ['t', null], p_name: ['t', '새 품목'], p_unit: ['t', '개'], p_on: ['b', true] }],
  notice_put: ['FOH', { p_id: ['i', null], p_scope: ['t', 'FO'], p_title: ['t', '제목'], p_body: ['t', '글'], p_from: ['d', T], p_to: ['d', T], p_msg: ['i', null] }],
  parcel_add: ['FO1', { p: ['j', { id: '00000000-0000-4000-8000-0000000fffff', room: 'main-1203', place: '프론트', name: '홍시험', phone: '01012345678' }] }],
  parcel_find: ['FO1', { p_q: ['t', '홍'] }],
  papa_list: ['FO1', { p_from: ['d', T], p_to: ['d', T] }],
  papa_act: ['FO1', { p_id: ['i', 1], p_act: ['t', 'room'], p_room: ['t', 'main-1203'] }],
  push_subscribe: ['FO1', { p_endpoint: ['t', 'https://fcm.googleapis.com/x'], p_p256dh: ['t', 'B'.repeat(87)], p_auth: ['t', 'A'.repeat(22)], p_device: ['t', 'x'] }],
  settle_clean_read: ['OWN', { p_ym: ['t', '2026-12'] }],
  settle_sheet_read: ['OWN', { p_ym: ['t', '2026-12'] }],
  gsheet_apply_clean: ['', { p: ['j', { date: T, set: { cleanSheet: { 'main-1203': '재실청소' } }, del: {}, revert: [], seen: {}, changes: [], file: { id: 'x', name: '1230 청소표', modified: '2026-12-30T00:00:00Z' }, ms: 1, why: 'x' }] }],
  gsheet_apply_resv: ['', { p: ['j', { days: { [T]: { 'main-1203': { stay: '연박', clean: '재실청소' } } }, stayIndex: { rooms: {} }, property: { rooms: {} }, file: 'x', n: 0, changes: [], at: 1 }] }],
  guest_put_sync: ['', { p_rows: ['j', [Object.assign({ phones: ['01012345678'] }, g1)]], p_branch: ['t', 'SEOCHO'], p_seen: ['j', { from: T, to: '2027-01-30', keys: [['main-1203', T]] }] }],
  papa_put: ['', { p: ['j', { rows: [{ n: 1, kind: 'pickup' }] }] }],
  settle_clean_put: ['', { p: ['j', { branch: 'SEOCHO', bld: 'main', d: T, rows: [] }] }],
  settle_sheet_put: ['', { p: ['j', { branch: 'SEOCHO', ym: '2026-12', bld: 'main', payload: {} }] }]
};
const TY = { j: '::jsonb', t: '::text', i: '', d: '::date', a: '', b: '::boolean' };
const BAD = [null, '', ' ', 0, -1, 1.5, 1e21, '1e5', true, [], {}, [[]], T, '2026-02-30', '１２', 'NaN', 'x'.repeat(5000), '__proto__', '\u202e', '👍', '가나'.normalize('NFD'), -99999, 99999, '9'.repeat(30)];
// 자료 안쪽 한 칸을 이상한 값으로 바꾸거나 뺀다
function mut(o) {
  const c = JSON.parse(JSON.stringify(o)), P = [];
  const walk = x => { if (x && typeof x === 'object') Object.keys(x).forEach(k => { P.push([x, k]); walk(x[k]); }); };
  walk(c);
  if (!P.length || r.p(0.15)) return r.pick(jv);
  const [x, k] = r.pick(P);
  if (r.p(0.2)) { if (Array.isArray(x)) x.splice(+k, 1); else x[k] = undefined; } else x[k] = r.pick(BAD);
  return c;
}
const READ = /list|search|get|read|board|recon|status|contacts|mine|logins|find|sheet_done/;
async function main() {
  const c = await D.conn('ops' + K), eng = {}, good = {}; let n = 0, ok = 0, kr = 0;
  const kst = (await c.query("select (now() at time zone 'Asia/Seoul')::date::text d")).rows[0].d;
  S.guest_first_put[1].p[1].ci = kst; S.guest_first_put[1].p[1].out = L.add(kst, 2);
  const names = Object.keys(S).filter((x, i) => i % 4 === K - 1);
  for (const f of names) {
    const [u, A] = S[f], ks = Object.keys(A);
    for (let i = -1; i < N * ks.length; i++) {
      const at = i < 0 ? -1 : i % ks.length;
      const vals = ks.map((k, j) => {
        const [t, v] = A[k]; if (j !== at) return v;
        if (t === 'j') return mut(v || {});
        if (t === 't') return tv();
        if (t === 'd') return r.pick(dv);
        if (t === 'i') return r.pick(iv);
        if (t === 'b') return r.pick([null, 'x']);
        return r.pick([null, [], ['x'], [null], [-1]]);
      });
      const q = 'select to_jsonb(x) v from public.' + f + '(' + ks.map((k, j) => k + ' => $' + (j + 1) + TY[A[k][0]]).join(',') + ') x';
      const pv = vals.map((v, j) => A[ks[j]][0] === 'j' ? (v === undefined ? null : JSON.stringify(v)) : v);
      n++; await c.query('begin');
      try {
        await D.who(c, u ? D.U[u] : null); const x = await c.query(q, pv); ok++;
        if (at >= 0 && !READ.test(f)) { const kk = f + '.' + ks[at], s = JSON.stringify(vals[at]); (good[kk] = good[kk] || new Set()).add(String(s).slice(0, 190) + ' ⇒ ' + JSON.stringify((x.rows[0] || {}).v || null).slice(0, 110)); }
      } catch (e) {
        const m = e.message.split('\n')[0];
        if (/[가-힣]/.test(m)) kr++;
        else { const kk = f + ' | ' + e.code + ' ' + m.slice(0, 110); (eng[kk] = eng[kk] || []).push(at < 0 ? '맞는 값' : ks[at] + '=' + String(JSON.stringify(vals[at])).slice(0, 70)); }
      }
      await c.query('rollback');
    }
  }
  console.log('## ' + K + ': 함수 ' + names.length + ' 호출 ' + n + ' 성공 ' + ok + ' 한국어로 거절 ' + kr);
  Object.entries(eng).forEach(([k, v]) => console.log('영어오류', k, '×' + v.length, v[0]));
  if (process.argv[4]) Object.entries(good).forEach(([k, v]) => { console.log('받아들임', k, v.size); [...v].slice(0, 14).forEach(x => console.log('   ', x)); });
  await c.end();
}
main().catch(e => { console.error(K, '실패', e.message); process.exit(1); });
