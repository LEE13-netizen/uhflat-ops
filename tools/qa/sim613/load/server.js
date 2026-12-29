// 결정 613 ③: 실제 index.html · supabase-js를 그대로 붙이는 이 컴퓨터 안 서버.
//   표 · 함수 · 권한 = 로컬 PostgreSQL에 올린 supabase/migrations 그대로(직원 계정 권한으로 실행). PostgREST · GoTrue · Realtime · Storage는 앱이 쓰는 만큼만 흉내.
//   고장 넣기: srv.fault = { lat, latp, err, hang, drop } (drop = 저장은 됐는데 답이 끊김)
const zlib = require('zlib'), http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const NM = process.env.SIM_NM || '/tmp/claude-0/s/577859236258/scratchpad/npm/node_modules';
const { Pool, Client } = require(NM + '/pg'), WS = require(NM + '/ws');
const ROOT = process.env.SIM_ROOT || path.resolve(__dirname, '../../../..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const id = s => '"' + String(s).replace(/"/g, '""') + '"';
module.exports = async function start({ port, db, pgdir, pgport, rnd = Math.random, max = 8, headless }) {
  const pg = { host: pgdir, port: pgport, user: 'postgres', database: db };
  const pool = new Pool({ ...pg, max, connectionTimeoutMillis: headless ? 10000 : 0 }); pool.on('error', () => {}); pool.on('connect', c => c.on('error', () => {}));
  const srv = { fault: {}, writes: [], errs: [], blobs: new Map(), pool, reqs: 0, users: new Map(), socks: new Set() };
  const token = u => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email, app_metadata: u.app || {}, exp: 4102444800, iat: 1700000000, session_id: u.id }) + '.x';
  const claims = req => { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); try { return JSON.parse(Buffer.from(t.split('.')[1], 'base64url').toString()); } catch (e) { return { role: 'anon' }; } };
  const userOf = c => ({ id: c.sub, aud: 'authenticated', role: 'authenticated', email: c.email, app_metadata: c.app_metadata || {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
  srv.session = u => ({ access_token: token(u), refresh_token: 'r-' + u.id, token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: userOf({ sub: u.id, email: u.email, app_metadata: u.app }) });
  // 실시간 확인은 따로 연결 2개(실제 Supabase처럼 저장 요청과 연결을 나눠 쓰지 않음)
  const rpool = headless ? pool : new Pool({ ...pg, max: 2 }); rpool.on('error', () => {}); rpool.on('connect', c => c.on('error', () => {}));
  async function tx(c, f, PL = pool) {
    const cl = await PL.connect(); if (c.wait) c.wait(); 
    try {
      await cl.query('begin');
      const role = c.role === 'authenticated' ? 'authenticated' : c.role === 'service_role' ? 'service_role' : 'anon';
      await cl.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true), set_config('request.headers', '{}', true)`, [JSON.stringify(c), c.sub || '']);
      await cl.query('set local role ' + role); await cl.query("set local statement_timeout = '8s'");
      const r = await f(cl); await cl.query('commit'); return r;
    } catch (e) { await cl.query('rollback').catch(() => {}); throw e; } finally { cl.release(); }
  }
  srv.tx = tx;
  // ---- PostgREST ----
  const split = s => { const o = []; let d = 0, q = false, c = ''; for (let i = 0; i < s.length; i++) { const x = s[i]; if (x === '\\' && q) { c += x + s[++i]; continue; } if (x === '"') q = !q; if (!q) { if (x === '(') d++; if (x === ')') d--; if (x === ',' && !d) { o.push(c); c = ''; continue; } } c += x; } if (c) o.push(c); return o; };
  const unq = s => s[0] === '"' ? s.slice(1, -1).replace(/\\(.)/g, '$1') : s;
  const col = c => { const m = /^([a-z_0-9]+)(->>?.+)?$/i.exec(c.trim()); if (!m) throw Object.assign(new Error('bad col ' + c), { code: 'PGRST100' }); return 't.' + id(m[1]) + (m[2] ? m[2].replace(/(->>?)([^->]+)/g, (_, a, b) => a + "'" + b.replace(/'/g, "''") + "'") : ''); };
  function cond(c, v, P) {
    let not = ''; if (v.startsWith('not.')) { not = 'not '; v = v.slice(4); }
    const m = /^([a-z]+)\.([\s\S]*)$/.exec(v), op = m[1], x = m[2], p = z => { P.push(z); return '$' + P.length; };
    const B = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike', cs: '@>', cd: '<@', ov: '&&' };
    if (op === 'is') return `${not}(${col(c)} is ${/^(null|true|false)$/.test(x) ? x : 'null'})`;
    if (op === 'in') { const L = split(x.slice(1, -1)).map(unq); return L.length ? `${not}(${col(c)} in (${L.map(p).join(',')}))` : 'false'; }
    if (!B[op]) throw Object.assign(new Error('op ' + op), { code: 'PGRST100' });
    return `${not}(${col(c)} ${B[op]} ${p(/^i?like$/.test(op) ? x.replace(/\*/g, '%') : x)})`;
  }
  const logic = (s, j, P) => '(' + split(s.replace(/^\(|\)$/g, '')).map(e => { const g = /^(and|or)(\(.*\))$/.exec(e); if (g) return logic(g[2], g[1], P); const m = /^((?:"[^"]*"|[^.])+)\.([\s\S]*)$/.exec(e); return cond(unq(m[1]), m[2].replace(/^([a-z]+)\."([\s\S]*)"$/, (_, a, b) => a + '.' + b.replace(/\\(.)/g, '$1')), P); }).join(` ${j} `) + ')';
  function sel(s) {
    return split(s || '*').map(x => { x = x.trim(); if (x === '*') return 't.*'; const m = /^(?:([a-z_]+):)?([a-z_]+)(?:!inner)?\((.*)\)$/.exec(x);
      if (m) return `(select row_to_json(d) from (select ${m[3]} from public.${id(m[2])} z where z.id = t.${id(m[2] === 'departments' ? 'dept_id' : 'branch_id')}) d) as ${id(m[1] || m[2])}`;
      const a = /^([a-z_0-9]+):(.+)$/.exec(x); return a ? col(a[2]) + ' as ' + id(a[1]) : /->/.test(x) ? col(x) + ' as ' + id(x.split(/->>?/).pop()) : col(x); }).join(', ');
  }
  const where = (q, P) => { const W = []; for (const [k, v] of q) { if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue; W.push(k === 'or' || k === 'and' ? logic(v, k, P) : cond(k, v, P)); } return W.length ? ' where ' + W.join(' and ') : ''; };
  const order = q => { const o = q.get('order'); return o ? ' order by ' + o.split(',').map(x => { const a = x.split('.'); return col(a[0]) + (a.includes('desc') ? ' desc' : ' asc') + (a.includes('nullsfirst') ? ' nulls first' : a.includes('nullslast') ? ' nulls last' : ''); }).join(', ') : ''; };
  const pks = {}; async function pk(t) { return pks[t] || (pks[t] = (await pool.query(`select a.attname from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=any(i.indkey) where i.indrelid=to_regclass($1) and i.indisprimary`, ['public.' + t])).rows.map(r => r.attname)); }
  async function rest(req, t, q, body, c) {
    const pref = req.headers.prefer || '', rep = /return=representation/.test(pref);
    return tx(c, async cl => {
      const P = [];
      if (req.method === 'GET' || req.method === 'HEAD') {
        const w = where(q, P); let n = null;
        if (/count=/.test(pref)) n = (await cl.query(`select count(*)::int n from public.${id(t)} t${w}`, P)).rows[0].n;
        const lim = q.get('limit'), off = q.get('offset');
        const r = await cl.query(`select coalesce(json_agg(x), '[]')::text j from (select ${sel(q.get('select'))} from public.${id(t)} t${w}${order(q)}${lim ? ' limit ' + (+lim) : ''}${off ? ' offset ' + (+off) : ''}) x`, P);
        return { rows: r.rows[0].j, n };
      }
      if (req.method === 'DELETE') { const r = await cl.query(`with d as (delete from public.${id(t)} t${where(q, P)} returning t.*) select coalesce(json_agg(d),'[]')::text j from d`, P); return { rows: rep ? r.rows[0].j : null, k: 1 }; }
      const J = JSON.parse(body || '{}'), arr = Array.isArray(J) ? J : [J], ks = [...new Set(arr.flatMap(Object.keys))];
      P.push(JSON.stringify(req.method === 'PATCH' ? J : arr));
      if (req.method === 'PATCH') { const r = await cl.query(`with s as (select * from json_populate_record(null::public.${id(t)}, $1::json)), d as (update public.${id(t)} t set ${ks.map(k => id(k) + ' = s.' + id(k)).join(', ')} from s${where(q, P)} returning t.*) select coalesce(json_agg(d),'[]')::text j from d`, P); return { rows: rep ? r.rows[0].j : null, k: 1 }; }
      let on = ''; const mg = /resolution=merge-duplicates/.test(pref), ig = /resolution=ignore-duplicates/.test(pref);
      if (mg || ig) { const K = q.get('on_conflict') ? q.get('on_conflict').split(',') : await pk(t), U = ks.filter(k => !K.includes(k)); on = ` on conflict (${K.map(id).join(',')}) do ` + (ig || !U.length ? 'nothing' : 'update set ' + ks.map(k => `${id(k)} = excluded.${id(k)}`).join(', ')); }
      const text = `insert into public.${id(t)} as t (${ks.map(id).join(',')}) select ${ks.map(id).join(',')} from json_populate_recordset(null::public.${id(t)}, $1::json)${on}`;
      if (!rep) { await cl.query(text, P); return { rows: null, k: 1 }; }
      const r = await cl.query(`with d as (${text} returning t.*) select coalesce(json_agg(x),'[]')::text j from (select ${sel(q.get('select'))} from d t) x`, P); return { rows: r.rows[0].j, k: 1 };
    });
  }
  const fns = {}; async function sig(f) {
    if (fns[f]) return fns[f];
    const r = await pool.query(`select p.proargnames n, p.proargmodes m, p.pronargs k, p.proretset s, t.typtype tt, t.typname tn, p.provolatile v, (select array_agg(format_type(x.o, null) order by x.i) from unnest(p.proargtypes) with ordinality x(o, i)) ty from pg_proc p join pg_type t on t.oid = p.prorettype where p.pronamespace = 'public'::regnamespace and p.proname = $1`, [f]);
    return (fns[f] = r.rows);
  }
  async function rpc(f, body, c) {
    const A = JSON.parse(body || '{}'), K = Object.keys(A), S = (await sig(f)).find(s => K.every(k => (s.n || []).slice(0, s.k).includes(k)));
    if (!S) throw Object.assign(new Error('Could not find the function public.' + f + '(' + K.join(', ') + ') in the schema cache'), { code: 'PGRST202', status: 404 });
    return tx(c, async cl => {
      const ty = k => S.ty[S.n.indexOf(k)], call = `public.${id(f)}(${K.map(k => `${id(k)} => a.${id(k)}`).join(', ')})`;
      const from = K.length ? `json_to_record($1::json) as a(${K.map(k => id(k) + ' ' + ty(k)).join(', ')})` : '(select 1) a', P = K.length ? [JSON.stringify(A)] : [];
      const comp = S.tt === 'c' || S.tn === 'record';
      let r;
      if (S.s) r = await cl.query(`select coalesce(json_agg(f), '[]')::text j from ${from}, lateral ${call} f`, P);
      else if (S.tn === 'void') { await cl.query(`select ${call} from ${from}`, P); return { rows: null, v: S.v }; }
      else r = await cl.query(`select to_json(${call})::text j from ${from}`, P);
      return { rows: r.rows.length ? (r.rows[0].j == null ? 'null' : r.rows[0].j) : 'null', v: S.v, k: S.v === 'v', comp };
    });
  }
  srv.rest = rest; srv.rpc = rpc; if (headless) { srv.close = () => pool.end(); return srv; }
  // ---- 서버 함수(필요한 만큼) ----
  async function fn(name, J, c) {
    const byLogin = async l => (await pool.query(`select p.user_id id, p.auth_email email, p.active, p.pending from profiles p where p.login_id = $1`, [l])).rows[0];
    if (name === 'login') { const u = await byLogin(String(J.login_id || '').trim()); return u && u.active ? [200, srv.session(u)] : [401, { error: '이름(아이디) 또는 PIN이 맞지 않습니다.' }]; }
    if (name === 'change-pin') return J.current_pin === '135790' ? [200, { ok: true }] : [400, { error: '현재 PIN이 맞지 않습니다.' }];
    if (name === 'staff-admin' && srv.staffFn) { const r = await srv.staffFn(J, c); if (r) return r; }
    if (name === 'staff-admin') { const me = (await pool.query('select * from profiles where user_id=$1', [c.sub])).rows[0]; const L = (await pool.query('select p.*, d.code dept_code, d.name dept_name from profiles p join departments d on d.id = p.dept_id order by p.name')).rows; return [200, { ok: true, me, staff: me && me.role === 'super_admin' ? L : L.filter(x => me && x.dept_id === me.dept_id), departments: (await pool.query('select * from departments order by sort')).rows, items: [], counts: {}, batches: [] }]; }
    return [503, { error: '이 시험 서버에는 없는 기능입니다.' }];
  }
  // ---- Realtime ----
  const conns = new Set();
  const lst = new Client(pg); lst.on('error', () => {}); await lst.connect(); await lst.query('listen sim_rt');
  srv.rtOff = false;
  lst.on('notification', async m => {
    const { t, op, k } = JSON.parse(m.payload); if (srv.rtOff) return;
    for (const cn of conns) for (const [topic, ch] of cn.ch) {
      const hit = ch.pc.filter(p => p.table === t && (p.event === '*' || p.event === op)); if (!hit.length) continue;
      let rec = {};
      if (op !== 'DELETE') { try { rec = await tx(ch.c, async cl => { const K = Object.keys(k); const r = await cl.query(`select to_jsonb(t) j from public.${id(t)} t where ${K.map((x, i) => `${id(x)}::text = $${i + 1}`).join(' and ')}`, K.map(x => String(k[x]))); return r.rows[0] && r.rows[0].j; }, rpool); } catch (e) { rec = null; } if (!rec) continue; }
      for (const h of hit) { const f = /^([a-z_]+)=eq\.(.*)$/.exec(h.filter || ''); if (f && op !== 'DELETE' && String(rec[f[1]]) !== f[2]) continue;
        cn.send({ topic, event: 'postgres_changes', ref: null, payload: { ids: [h.id], data: { type: op, schema: 'public', table: t, commit_timestamp: new Date().toISOString(), columns: [], record: op === 'DELETE' ? {} : rec, old_record: op === 'DELETE' ? k : k, errors: null } } }); }
    }
  });
  const wss = new WS.Server({ noServer: true }); let pid = 0;
  wss.on('connection', ws => {
    const cn = { ch: new Map(), send: o => { try { ws.send(JSON.stringify(o)); } catch (e) {} } }; conns.add(cn); srv.socks.add(ws);
    ws.on('close', () => { conns.delete(cn); srv.socks.delete(ws); }); ws.on('error', () => {});
    ws.on('message', d => { let m; try { m = JSON.parse(d); } catch (e) { return; }
      const ok = r => cn.send({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: r || {} } });
      if (m.event === 'phx_join') { const cfg = (m.payload || {}).config || {}, pc = (cfg.postgres_changes || []).map(p => ({ ...p, id: ++pid }));
        cn.ch.set(m.topic, { pc, c: claims({ headers: { authorization: 'Bearer ' + (m.payload.access_token || '') } }), key: ((cfg.presence || {}).key) || 'k' }); ok({ postgres_changes: pc });
        cn.send({ topic: m.topic, event: 'presence_state', payload: {}, ref: null });
        if (pc.length) setTimeout(() => cn.send({ topic: m.topic, event: 'system', ref: null, payload: { extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL', channel: m.topic } }), 150); return; }
      if (m.event === 'phx_leave') { cn.ch.delete(m.topic); return ok(); }
      if (m.event === 'presence') { ok(); const ch = cn.ch.get(m.topic); if (ch && m.payload.event === 'track') cn.send({ topic: m.topic, event: 'presence_diff', ref: null, payload: { joins: { [ch.key]: { metas: [{ phx_ref: 'p' + (++pid), ...m.payload.payload }] } }, leaves: {} } }); return; }
      ok(); });
  });
  // ---- HTTP ----
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
  const cache = {}, gzc = new Map();
  const H = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
    const out = (s, b, h) => { if (res.destroyed) return; let B = b == null ? null : Buffer.isBuffer(b) ? b : Buffer.from(typeof b === 'string' ? b : JSON.stringify(b)); if (req.lg) req.lg.n = B ? B.length : 0;
      const hd = { ...cors, ...(srv.noKeep ? { connection: 'close' } : {}), 'content-type': 'application/json', 'cache-control': 'no-store', ...h }, go = x => { if (res.destroyed) return; res.writeHead(s, hd); res.end(x == null ? undefined : x); };
      if (!srv.gzip || !B || B.length < 1000 || !/gzip/.test(req.headers['accept-encoding'] || '') || /image/.test(hd['content-type'])) return go(B);
      hd['content-encoding'] = 'gzip'; if (gzc.has(b)) return go(gzc.get(b)); zlib.gzip(B, { level: 5 }, (e, z) => { if (Buffer.isBuffer(b)) gzc.set(b, z); if (req.lg) req.lg.z = z.length; go(z); }); };
    if (req.method === 'OPTIONS') return out(204);
    if (!/^\/(rest|auth|functions|storage)\/v1\//.test(p)) {
      const f = path.join(ROOT, p.endsWith('/') ? p + 'index.html' : p); if (!f.startsWith(ROOT)) return out(403);
      try { let b = cache[f]; if (!b) { b = fs.readFileSync(f); if (f.endsWith('web/config.js')) b = Buffer.from(b.toString().replace(/https:\/\/vtlzettgvppkjrvipvyj\.supabase\.co/, 'http://127.0.0.1:' + port).replace(/https:\/\/vgdavojjtfchdlfzngtk\.supabase\.co/, 'http://127.0.0.1:1')); if (f === path.join(ROOT, 'index.html')) b = Buffer.from(b.toString().replace(/^.*fonts\.googleapis\.com.*$/gm, '')); cache[f] = b; }
        return out(200, b, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=3600' }); } catch (e) { return out(404, 'not found'); }
    }
    srv.reqs++; const T0 = performance.now(), LG = { t: Date.now() }; req.lg = LG; if (srv.log) { srv.log.push(LG); res.on('close', () => { LG.ms = +(performance.now() - T0).toFixed(1); LG.st = res.statusCode; }); }
    const bufs = []; for await (const x of req) bufs.push(x); const raw = Buffer.concat(bufs), body = raw.toString(), c = claims(req); Object.assign(LG, { m: req.method, p: p.replace('/rest/v1/', ''), q: decodeURIComponent(u.search), body: body.slice(0, 4000), uid: (c.sub || '').slice(-2) });
    if (srv.part && p.startsWith('/' + srv.part + '/')) return out(503, { message: 'down' });
    const F = srv.fault, wr = req.method !== 'GET' && req.method !== 'HEAD';
    if (/^\/(rest|functions|storage)/.test(p)) {
      if (F.lat && rnd() < (F.latp == null ? 1 : F.latp)) await new Promise(r => setTimeout(r, F.lat * (0.5 + rnd())));
      if (F.hang && rnd() < F.hang) { srv.faulted = (srv.faulted || 0) + 1; return; }
      if (F.err && rnd() < F.err) { srv.faulted = (srv.faulted || 0) + 1; return out(503, { message: 'upstream connect error', code: '' }); }
    }
    // 정해 둔 저장 하나에 고장 넣기(faults.js): cut = 서버에 닿기 전 끊김 · 502 = 닿기 전 거절 · slow = 5초 늦음 · drop = 저장됐는데 답이 끊김 · 502after = 저장됐는데 502 · hang = 저장됐는데 답이 안 옴
    const hk = srv.hook && /^\/rest/.test(p) ? srv.hook(req.method, p.slice(9), body, c, u.search) : null; if (hk) srv.faulted = (srv.faulted || 0) + 1;
    if (hk === 'cut') return req.socket.destroy(); if (hk === '502') return out(502, '<html>502 Bad Gateway</html>', { 'content-type': 'text/html' }); if (hk === '401') return out(401, { code: 'PGRST301', message: 'JWT expired' }); if (hk === 'perm') return out(403, { code: '42501', message: 'new row violates row-level security policy for table "ops_docs"' }); if (hk === 'clash') { const x = JSON.parse(body), y = Array.isArray(x) ? x[0] : x; await pool.query(`insert into ops_docs (branch_id, col, id, data) select branch_id, $1, $2, '{"clash":1,"by":"다른 직원"}' from ops_docs limit 1`, [y.col, y.id]); srv.clash = y; }
    if (hk === 'slow') await new Promise(r => setTimeout(r, 5000));
    const done = (s, b, h, w) => { if (hk === 'drop') return req.socket.destroy(); if (hk === '502after') return out(502, '<html>502 Bad Gateway</html>', { 'content-type': 'text/html' }); if (hk === 'hang') { (srv.hung = srv.hung || []).push(req.socket); return; } if (w) srv.writes.push({ at: Date.now(), m: req.method, p: p.replace('/rest/v1/', ''), q: u.search, body: body.slice(0, 1500), uid: c.sub }); if (w && F.drop && rnd() < F.drop) { srv.faulted = (srv.faulted || 0) + 1; return req.socket.destroy(); } out(s, b, h); };
    try {
      if (p.startsWith('/auth/v1/')) {
        if (p.endsWith('/user')) return c.sub ? out(200, userOf(c)) : out(401, { msg: 'no' });
        if (p.endsWith('/token')) { const J = JSON.parse(body || '{}'); if (u.searchParams.get('grant_type') === 'password') { const x = [...srv.users.values()].find(x => x.email === J.email && x.shared); return x ? out(200, srv.session(x)) : out(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' }); } const x = srv.users.get(String(J.refresh_token || '').slice(2)); return x ? out(200, srv.session(x)) : out(400, { error: 'invalid_grant' }); }
        return out(204);
      }
      if (p.startsWith('/functions/v1/')) { const [s, b] = await fn(p.slice(14), JSON.parse(body || '{}'), c); return done(s, b, null, false); }
      if (p.startsWith('/storage/v1/object/')) {
        let k = p.slice(19);
        if (k.startsWith('list/')) { const bk = k.slice(5), J = JSON.parse(body || '{}'), pf = (J.prefix || '') + '/'; const r = await tx(c, cl => cl.query(`select name, created_at from storage.objects where bucket_id=$1 and name like $2 order by name limit 1000`, [bk, pf + '%'])); return out(200, r.rows.map(x => ({ name: x.name.slice(pf.length), id: x.name, created_at: x.created_at, updated_at: x.created_at, metadata: {} }))); }
        if (k.startsWith('sign/') && req.method === 'POST') { k = k.slice(5); const J = JSON.parse(body || '{}'); if (J.paths) return out(200, J.paths.map(x => ({ path: x, signedURL: srv.blobs.has(k + '/' + x) ? '/object/sign/' + k + '/' + x + '?token=t' : null, error: srv.blobs.has(k + '/' + x) ? null : 'Either the object does not exist or you do not have access to it' }))); return srv.blobs.has(k) ? out(200, { signedURL: '/object/sign/' + k + '?token=t' }) : out(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); }
        if (req.method === 'GET') { k = k.replace(/^(sign|authenticated|public)\//, ''); const b = srv.blobs.get(k); return b ? out(200, b, { 'content-type': 'image/jpeg' }) : out(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); }
        if (req.method === 'POST' || req.method === 'PUT') { const [bk, ...r] = k.split('/'); await tx(c, cl => cl.query('insert into storage.objects (bucket_id, name, owner, owner_id) values ($1,$2,$3::uuid,$4)', [bk, r.join('/'), c.sub, c.sub])); srv.blobs.set(k, raw); return done(200, { Key: k, Id: crypto.randomUUID() }, null, true); }
        if (req.method === 'DELETE') { const J = JSON.parse(body || '{}'), L = J.prefixes || [], o = []; for (const x of L) { const n = await tx(c, cl => cl.query('delete from storage.objects where bucket_id=$1 and name=$2', [k, x])); if (n.rowCount) { srv.blobs.delete(k + '/' + x); o.push({ name: x }); } } return done(200, o, null, true); }
        return out(404, {});
      }
      const t = p.slice(9);
      if (t.startsWith('rpc/')) { const r = await rpc(t.slice(4), body, c); return done(r.rows == null ? 204 : 200, r.rows, null, r.k !== false && r.v === 'v'); }
      const r = await rest(req, t, u.searchParams, body, c);
      if (/vnd\.pgrst\.object/.test(req.headers.accept || '')) { const L = JSON.parse(r.rows || '[]'); if (L.length !== 1) return out(406, { code: 'PGRST116', details: `The result contains ${L.length} rows`, hint: null, message: 'JSON object requested, multiple (or no) rows returned' }); return done(200, L[0], null, r.k); }
      if (req.method === 'HEAD') return out(200, null, { 'content-range': '*/' + r.n });
      return done(r.rows == null ? (req.method === 'POST' ? 201 : 204) : 200, r.rows, r.n != null ? { 'content-range': '0-0/' + r.n } : null, r.k);
    } catch (e) {
      const code = e.code || 'XX000'; srv.errs.push({ at: Date.now(), p: req.method + ' ' + p, q: u.search.slice(0, 200), code, m: String(e.message).slice(0, 300), body: body.slice(0, 600), uid: c.sub });
      out(e.status || (code === '42501' ? 403 : code === '23505' ? 409 : code === '42P01' ? 404 : 400), { code, message: e.message, details: e.detail || null, hint: e.hint || null });
    }
  });
  H.on('upgrade', (req, s, h) => { if (srv.wsOff || !req.url.startsWith('/realtime/')) return s.destroy(); wss.handleUpgrade(req, s, h, ws => wss.emit('connection', ws)); });
  await new Promise((r, j) => { H.on('error', j); H.listen(port, '127.0.0.1', r); });
  srv.close = async () => { for (const s of srv.socks) s.terminate(); H.closeAllConnections && H.closeAllConnections(); H.close(); await lst.end().catch(() => {}); await pool.end().catch(() => {}); if (rpool !== pool) await rpool.end().catch(() => {}); };
  return srv;
};
