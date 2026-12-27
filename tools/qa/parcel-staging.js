// qa:skip 택배 보관 장부(DB 규칙 0106) 실제 파일 시험 — 시험 DB 전용, 손으로 돌림. 진짜 사진 파일이 올라가고 10분 뒤 정말 없어지는지 본다(SQL로는 못 보는 것)
//   시험 DB 주소(vgdavojjtfchdlfzngtk.supabase.co) 접속이 허용된 환경에서만 된다. PIN은 무작위로 만들어 저장소 밖 파일(PCL_PIN, 권한 600)에만 쓴다.
//   ① NODE_USE_ENV_PROXY=1 PCL_PIN=/저장소밖/pin node tools/qa/parcel-staging.js signup    가짜 계정 qapcl-fo 가입 신청
//   ② 시험 DB SQL: update public.profiles set active = true, pending = false, approved_at = now() where login_id = 'qapcl-fo' and pending;
//   ③ NODE_USE_ENV_PROXY=1 PCL_PIN=… node tools/qa/parcel-staging.js run                  약 13분(10분 기다림 포함)
//      run 대신 quick = 10분 기다림만 뺀 것(1분 안, 캐시 · 권한 줄 확인용. 지우기는 예약 작업이 10분 뒤 알아서 한다)
//      같은 이름 계정이 이미 있으면 PCL_ID=qapcl-fo2 처럼 다른 이름으로(SQL의 이름도 같이)
//   ④ 시험 DB SQL: update public.profiles set active = false where login_id = 'qapcl-fo';
const fs = require('fs'), crypto = require('crypto'), path = require('path');
const F = process.env.PCL_PIN; if (!F || path.resolve(F).startsWith(path.resolve(__dirname, '../..') + path.sep)) throw new Error('PCL_PIN = 저장소 밖 파일 경로가 필요합니다');
const cfg = fs.readFileSync(__dirname + '/../../web/config.js', 'utf8'), st = cfg.slice(cfg.indexOf('staging:'));
const BASE = st.match(/supabaseUrl: *"([^"]+)"/)[1], KEY = st.match(/supabaseKey: *"([^"]+)"/)[1], ID = process.env.PCL_ID || 'qapcl-fo', B = 'parcel-photos';
if (!/vgdavojjtfchdlfzngtk/.test(BASE)) throw new Error('시험 DB가 아님 — 멈춤');
// 1x1 흰 JPEG(가짜 사진)
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
let T = '', bad = 0;
const say = (ok, t, x) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + t + (x === undefined ? '' : ' — ' + x)); };
const post = (p, body, tok) => fetch(BASE + p, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + (tok || KEY) }, body: JSON.stringify(body) }).then(async r => ({ s: r.status, j: await r.json().catch(() => null) }));
const rpc = async (f, a) => { const r = await post('/rest/v1/rpc/' + f, a || {}, T); if (r.s !== 200) throw new Error(f + ' ' + r.s + ' ' + JSON.stringify(r.j)); return r.j; };
const put = (name, body, type) => fetch(`${BASE}/storage/v1/object/${B}/${name}`, { method: 'POST', headers: { apikey: KEY, authorization: 'Bearer ' + T, 'content-type': type || 'image/jpeg' }, body }).then(r => r.status);
// ?x= : 저장소 앞 캐시를 거치지 않고 서버 답을 본다(12/27 — 같은 로그인 · 같은 주소는 지워질 때까지 캐시 사본이 나왔음)
const get = (name, tok, pub) => fetch(`${BASE}/storage/v1/object/${pub ? 'public' : 'authenticated'}/${B}/${name}?x=${crypto.randomUUID()}`, { headers: { apikey: KEY, authorization: 'Bearer ' + (tok || KEY) } }).then(async r => ({ s: r.status, n: (await r.arrayBuffer()).byteLength }));
const wait = s => new Promise(r => setTimeout(r, s * 1000));
(async () => {
  if (process.argv[2] === 'signup') {
    let p; do p = String(crypto.randomInt(1e6)).padStart(6, '0'); while (/^(\d)\1{5}$/.test(p) || [1, 9].some(k => [...p].every((x, i) => !i || +x === (+p[i - 1] + k) % 10)));
    const r = await post('/functions/v1/signup', { dept_code: 'FO', name: ID, pin: p }); if (r.s !== 200) throw new Error('가입 ' + r.s + ' ' + (r.j && r.j.error));
    fs.writeFileSync(F, p, { mode: 0o600 }); return console.log('가입 신청함 — 이제 승인 SQL(②)');
  }
  const l = await post('/functions/v1/login', { login_id: ID, pin: fs.readFileSync(F, 'utf8').trim() }); if (l.s !== 200) throw new Error('로그인 ' + l.s + ' ' + (l.j && l.j.error));
  T = l.j.access_token;
  const no = await post('/rest/v1/rpc/parcel_list', {}, T); if (no.s !== 200) { say(no.s === 403 && no.j && no.j.hint === 'pledge', '서약 전에는 거절', no.s); await post('/rest/v1/staff_pledges', { version: 3, lang: 'ko' }, T); }
  const place = (await rpc('parcel_list')).places[0], id = crypto.randomUUID();
  say((await rpc('parcel_add', { p: { id, place, name: '시험손님' } })).st === 'held', '받기(이름만)');
  const n1 = await rpc('parcel_shot', { p_id: id });
  say(await put('SEOCHO/' + crypto.randomUUID() + '.jpg', JPG) >= 400, '받지 않은 이름으로는 못 올림');
  say(await put(n1, Buffer.from('x'), 'text/plain') >= 400, 'JPEG가 아니면 못 올림');
  say(await put(n1, Buffer.alloc(1100000)) >= 400, '1MB 넘으면 못 올림');
  const u = await put(n1, JPG); say(u === 200, '사진 올리기', u);
  say((await rpc('parcel_shot_done', { p_id: id })).photo === 'ok', '올라온 것 확인');
  const name = await rpc('parcel_photo', { p_id: id }), g = await get(name, T); say(g.s === 200 && g.n === JPG.length, '사진 보기', g.s + ' · ' + g.n + '바이트');
  say((await get(name)).s >= 400 && (await get(name, null, true)).s >= 400, '로그인 없이는 못 봄');
  const ls = await post(`/storage/v1/object/list/${B}`, { prefix: 'SEOCHO', limit: 10 }, T); say(!Array.isArray(ls.j) || !ls.j.length, '파일 목록은 안 보임');
  await fetch(`${BASE}/storage/v1/object/${B}/${name}`, { method: 'DELETE', headers: { apikey: KEY, authorization: 'Bearer ' + T } }); say((await get(name, T)).s === 200, '직원은 파일을 못 지움');
  await rpc('parcel_end', { p_ids: [id] }); say((await get(name, T)).s >= 400, '찾아감 뒤에는 못 봄');
  say((await rpc('parcel_undo', { p_id: id })).photo === 'ok' && (await get(name, T)).s === 200, '10분 안에 되돌리면 사진이 다시 보임');
  await rpc('parcel_end', { p_ids: [id] }); const t1 = Date.now();
  say((await get(name, T)).s >= 400, '되돌렸다가 다시 찾아감 뒤에도 못 봄');
  if (process.argv[2] === 'quick') { console.log(bad ? `결과: 실패 ${bad}` : '결과: 통과(지우기는 안 봄)'); process.exit(bad ? 1 : 0); }
  console.log('10분 기다림…');
  let row; for (;;) { await wait(30); row = (await rpc('parcel_list')).done.find(x => x.id === id); const m = (Date.now() - t1) / 60000; if (row && row.photo === 'gone' && !row.wipeAt) { say(m >= 10 && m < 13, '손님 정보 · 사진 지움 표시', m.toFixed(1) + '분'); break; } if (m > 15) { say(false, '15분이 지나도 안 지워짐'); break; } }
  const back = await rpc('parcel_undo', { p_id: id }); say(back.photo === 'gone' && !back.name, '지운 뒤 되돌려도 사진 · 이름은 없음'); await rpc('parcel_end', { p_ids: [id] });
  console.log('시험 택배 번호 ' + id + ' · 파일이 정말 없는지는 SQL로도: select count(*) from storage.objects where bucket_id = \'' + B + '\' → 0');
  console.log(bad ? `결과: 실패 ${bad}` : '결과: 통과'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('멈춤: ' + e.message); process.exit(1); });
