// qa:skip 50명 동시 사용 L3 준비 — 시험 DB에 가짜 계정 qa50-01~10 가입 신청(손으로 돌림). docs/동시사용-50명-점검.md 12장
//   가입 함수(signup)의 한도(승인 대기 기준 10분 6건)를 지키려고 6개 → 10분 쉼 → 4개로 나눈다(중간 승인 없이 승인 SQL 1번으로 끝내려고).
//   PIN은 여기서 무작위로 만들어 저장소 밖 파일(QA50_PINS, 권한 600)에만 쓴다 — 화면 · 로그에 찍지 않는다.
//   실행: NODE_USE_ENV_PROXY=1 QA50_PINS=/저장소밖/pins.json node tools/qa/conc-accounts.js
const fs = require('fs'), crypto = require('crypto'), path = require('path');
const F = process.env.QA50_PINS; if (!F || path.resolve(F).startsWith(path.resolve(__dirname, '../..') + path.sep)) throw new Error('QA50_PINS = 저장소 밖 파일 경로가 필요합니다');
const cfg = fs.readFileSync(__dirname + '/../../web/config.js', 'utf8'), st = cfg.slice(cfg.indexOf('staging:'));
const URL = st.match(/supabaseUrl: *"([^"]+)"/)[1], KEY = st.match(/supabaseKey: *"([^"]+)"/)[1];
if (!/vgdavojjtfchdlfzngtk/.test(URL)) throw new Error('시험 DB가 아님 — 멈춤');
const bad = p => /^(\d)\1{5}$/.test(p) || [1, 9].some(k => [...p].every((x, i) => !i || +x === (+p[i - 1] + k) % 10));
const pin = () => { for (;;) { const p = String(crypto.randomInt(1e6)).padStart(6, '0'); if (!bad(p)) return p; } };
const PLAN = [['01', 'FO'], ['02', 'FO'], ['03', 'FO'], ['04', 'HK', 'main'], ['05', 'HK', 'main'], ['06', 'HK', 'main'], ['07', 'HK', 'annex'], ['08', 'HK', 'annex'], ['09', 'FM'], ['10', 'HK', 'main']];
(async () => {
  const PINS = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {}; let sent = 0;
  for (const [n, dept, home] of PLAN) {
    const id = 'qa50-' + n; if (PINS[id]) { console.log(id, '이미 신청함'); continue; }
    if (sent === 6) { console.log('6건 신청 — 가입 한도(10분 6건) 때문에 10분 20초 쉼'); await new Promise(r => setTimeout(r, 620e3)); }
    const p = pin();
    const r = await fetch(URL + '/functions/v1/signup', { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, authorization: 'Bearer ' + KEY }, body: JSON.stringify({ dept_code: dept, name: id, pin: p, home_b: home || '' }) });
    const j = await r.json().catch(() => ({})); if (r.status !== 200) throw new Error(id + ' 가입 ' + r.status + ' ' + (j.error || ''));
    PINS[id] = p; sent++; fs.writeFileSync(F, JSON.stringify(PINS), { mode: 0o600 }); console.log(id, dept, '신청됨');
  }
  console.log('끝 — 신청', Object.keys(PINS).length, '계정. 다음: 승인 SQL 1번');
})().catch(e => { console.error(e.message); process.exit(1); });
