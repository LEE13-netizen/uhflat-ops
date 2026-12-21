// qa:skip 시험이 아님 — 결정 422 ② 흐름 시험 계정 신청(GitHub Actions 「흐름 시험 계정 신청」 수동 실행이 부름)
// 2026-12-21 Ops 판단 "나(변형)": 대표가 GitHub Secrets에 PIN 4개(STG_FLOW_*_PIN)를 넣으면, 이 스크립트가 시험 DB의 가입 신청 함수(signup — 로그인 없이 부르는 공개 함수)를
//   불러 승인 대기 계정 4개를 만든다. 승인 · 부서장 지정은 작업 세션이 시험 DB에서(audit_logs와 함께). 설계 docs/배포-안전장치-422.md 11장.
// 지킬 것: ① 시험 DB 주소가 아니면 바로 멈춤 ② PIN 값은 어디에도 출력하지 않음(길이 · 일부도 안 냄) ③ 이미 있는 계정은 건너뜀
// 쓰는 법: node tools/qa/flow-staging/accounts.js [apply|check]
//   apply = 가입 신청 · check = 로그인이 되는지만(승인 뒤, 토큰은 버림)
const fs = require('fs'), vm = require('vm'), path = require('path');
const STAGING_HOST = 'vgdavojjtfchdlfzngtk.supabase.co';
const ACCOUNTS = [   // 로그인 아이디 = 이름(소문자). 부서장 등급 · 승인은 신청 뒤 시험 DB에서
  { name: 'qaflow-fo', dept: 'FO', secret: 'STG_FLOW_FO_PIN' },
  { name: 'qaflow-maid', dept: 'HK', b: 'main', secret: 'STG_FLOW_MAID_PIN' },
  { name: 'qaflow-hkhead', dept: 'HK', b: 'main', secret: 'STG_FLOW_HKHEAD_PIN' },
  { name: 'qaflow-fm', dept: 'FM', secret: 'STG_FLOW_FM_PIN' }];
function stagingCfg() {
  const ctx = { location: { pathname: '/', search: '?env=staging', hostname: 'flow.test' }, URLSearchParams, window: {} };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '../../../web/config.js'), 'utf8'), ctx);
  const c = ctx.window.OPS_CONFIG;
  if (!c || c.env !== 'staging' || new URL(c.supabaseUrl).host !== STAGING_HOST) { console.log('::error title=흐름 시험 계정::시험 DB 주소가 아님 — 멈춤'); process.exit(1); }
  return c;
}
// 서버 pinProblem과 같은 규칙(값은 출력하지 않는다)
function pinOk(p) { if (!/^\d{6}$/.test(p)) return false; if (/^(\d)\1{5}$/.test(p)) return false;
  const d = p.split('').map(Number); const up = d.every((x, i) => !i || x === (d[i - 1] + 1) % 10), dn = d.every((x, i) => !i || x === (d[i - 1] + 9) % 10); return !up && !dn; }
async function call(c, fn, body) {
  if (process.env.FLOW_ACCOUNTS_DRY === '1') throw new Error('시험용 마른 실행 — 서버를 부르지 않음');   // run-all 시험은 시험 DB에 신청을 보내지 않는다
  const r = await fetch(c.supabaseUrl + '/functions/v1/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: c.supabaseKey }, body: JSON.stringify(body) });
  let j = {}; try { j = await r.json(); } catch (e) {}
  return { status: r.status, error: String(j.error || '').slice(0, 120) };   // 서버 오류 글만(PIN 없음). 토큰 등 나머지는 버림
}
(async () => {
  const mode = process.argv[2] || 'apply', c = stagingCfg(); let bad = 0;
  for (const a of ACCOUNTS) {
    const pin = process.env[a.secret] || '';
    if (!pin) { console.log(`${a.name}: 비밀 ${a.secret} 없음`); bad++; continue; }
    if (!pinOk(pin)) { console.log(`${a.name}: ${a.secret}가 PIN 규칙(숫자 6자리 · 같은 숫자 반복 · 연속 숫자 금지)에 맞지 않음`); bad++; continue; }
    if (mode === 'check') {
      const r = await call(c, 'login', { login_id: a.name, pin });
      console.log(`${a.name}: ${r.status === 200 ? '로그인 됨' : '로그인 안 됨(' + r.status + ') ' + r.error}`); if (r.status !== 200) bad++;
      continue;
    }
    const r = await call(c, 'signup', Object.assign({ dept_code: a.dept, name: a.name, pin }, a.b ? { home_b: a.b } : {}));
    if (r.status === 200) console.log(`${a.name}: 가입 신청함(승인 대기)`);
    else if (r.status === 409) console.log(`${a.name}: 이미 있음 — 건너뜀`);
    else { console.log(`${a.name}: 실패(${r.status}) ${r.error}`); bad++; }
  }
  console.log(bad ? `결과: ${bad}개 실패` : '결과: 모두 처리'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('::error title=흐름 시험 계정::' + String(e && e.message || e).slice(0, 200)); process.exit(1); });
