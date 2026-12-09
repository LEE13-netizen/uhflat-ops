// 0041 보내기 스크립트(tools/gsheet-push/Code.gs) 시험 — 구글 · OPS를 흉내 내 Apps Script 없이 Node에서 돌린다.
//   확인: 비밀 머리글 · 단계 순서(plan → file → data) · 서버가 준 칸만 읽음 · 구글 오류는 종류만 보냄 · 두 곳 보내기 때 시트 한 번 읽기 · 폴더 사슬 기억.
//   사용: node tools/qa/gsheet-push-test.js <저장소>
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/appsscript.json'), 'utf8'));
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };

function world(opt) {
  opt = opt || {};
  const props = {}, cache = {}, log = [], triggers = [];
  const W = {
    props, cache, log, triggers, ops: [], google: [],
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: { getUuid: () => require('crypto').randomUUID(), formatDate: () => '2026-12-09' },
    ScriptApp: {
      getOAuthToken: () => 'gtok',
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: fn => ({ timeBased: () => ({ everyMinutes: n => ({ create: () => triggers.push({ fn, n, getHandlerFunction: () => fn }) }) }) }),
    },
    console: { log: m => log.push(String(m)), error: m => log.push('ERR ' + m) },
    UrlFetchApp: {
      fetch(url, o) {
        o = o || {};
        const res = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body) });
        if (/supabase\.co/.test(url)) {
          const b = JSON.parse(o.payload); W.ops.push({ url, b, secret: o.headers['x-sync-secret'], method: o.method });
          if (opt.ops401) return res(401, { error: 'x' });
          if (b.step === 'plan') return res(200, { status: 'plan', q: "name = '1209 청소표'", fields: 'files(id,name,createdTime,modifiedTime,parents)' });
          if (b.step === 'file') return res(200, opt.nochange ? { status: 'nochange' } : { status: 'need', fileId: 'F1', ranges: { head: ["'청소표(본관)'!A12:R12"], data: ["'청소표(본관)'!A1:F5", "'청소표(본관)'!C13:L700"] } });
          if (b.step === 'data') return res(200, { status: 'ok' });
          if (b.step === 'fail') return res(200, { status: 'fail', code: b.code });
        }
        W.google.push({ url, auth: (o.headers || {}).Authorization });
        if (opt.resv) {
          if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'RS', name: '01. 2026 [가짜] 예약표' }, { id: 'X', name: '01. 2026 [가짜] 예약표 사본' }] });
          if (/spreadsheets\/RS\?fields=/.test(url)) return res(200, { sheets: [{ properties: { title: '2026(본관)', gridProperties: { rowCount: 10, columnCount: 40 } } }, { properties: { title: '숨김', hidden: true, gridProperties: { rowCount: 1, columnCount: 1 } } }] });
          if (/values:batchGet/.test(url)) return res(200, { valueRanges: [{ values: [[], [], [null, 46364, 46365, 46366]] }] });
          if (/spreadsheets\/RS\?/.test(url)) return res(200, { sheets: [{ merges: [{}], data: [{ rowData: [{ values: [{ effectiveValue: { stringValue: '김가짜' }, note: '010-1234-5678 예약번호 12345678' }] }] }] }] });
        }
        if (opt.g403 && /drive\/v3\/files\?/.test(url)) return res(403, { error: { message: '010-1234-5678', errors: [{ reason: 'accessNotConfigured', message: '010-1234-5678' }] } });
        if (/drive\/v3\/files\?/.test(url)) return res(200, { files: [{ id: 'F1', name: '1209 청소표', parents: ['M12'] }] });
        const m = /drive\/v3\/files\/([^?]+)\?/.exec(url);
        if (m) return res(200, { parents: { M12: ['Y26'], Y26: ['TOP'], TOP: ['DRV'] }[m[1]] || [] });
        if (/sheets\.googleapis\.com/.test(url)) return res(200, { valueRanges: [{ range: 'x', values: [['머리']] }, { range: 'y', values: [[1]] }, { range: 'z' }] });
        return res(404, {});
      },
    },
  };
  const names = ['PropertiesService', 'CacheService', 'LockService', 'Utilities', 'ScriptApp', 'console', 'UrlFetchApp'];
  const api = new Function(...names, src + '\nreturn { setup, sync, useProd, stagingOff, status, newSecret, measureResv, measureResv2 };')(...names.map(n => W[n]));
  return Object.assign(W, api);
}

ok(JSON.stringify(man.oauthScopes.slice().sort()) === JSON.stringify(['https://www.googleapis.com/auth/drive.metadata.readonly', 'https://www.googleapis.com/auth/script.external_request', 'https://www.googleapis.com/auth/script.scriptapp', 'https://www.googleapis.com/auth/spreadsheets.readonly']), '구글 권한 4개만(드라이브 이름 · 시각, 시트 읽기, 보내기, 실행 예약) — 편집 권한 없음');
ok(!/supabase\.co\/(rest|auth)|service_role|SYNC_SECRET\s*=\s*['"][0-9a-f]{16}/i.test(src), '스크립트에 비밀 · DB 직접 주소 없음(서버 함수 주소만)');

let w = world();
w.setup();
ok(/^[0-9a-f]{64}$/.test(w.props.SYNC_SECRET) && w.props.OPS_TARGETS === 'staging' && w.triggers.length === 1 && w.triggers[0].n === 5 && w.log.includes(w.props.SYNC_SECRET), 'setup: 비밀 64자 생성 · 보낼 곳 = 시험 · 5분 트리거 1개 · 비밀을 실행 기록에 1번 보여 줌');
const s0 = w.props.SYNC_SECRET; w.setup();
ok(w.props.SYNC_SECRET === s0 && w.triggers.length === 1, 'setup 다시: 비밀 그대로 · 트리거 겹치지 않음');

w.sync();
const steps = w.ops.map(o => o.b.step).join(',');
ok(steps === 'plan,file,data' && w.ops.every(o => o.secret === s0 && o.method === 'post' && /vgdavojjtfchdlfzngtk/.test(o.url)), '바뀐 파일: plan → file → data 순서 · 비밀 머리글 · 시험 주소로만');
const sheet = w.google.find(g => /sheets/.test(g.url));
const asked = sheet && decodeURIComponent(sheet.url).match(/ranges=[^&]+/g).map(x => x.slice(7));
ok(asked && asked.join('|') === "'청소표(본관)'!A12:R12|'청소표(본관)'!A1:F5|'청소표(본관)'!C13:L700" && /UNFORMATTED_VALUE/.test(sheet.url), '시트는 서버가 준 칸만(머리글 + 자료 순서) 읽음');
const dataB = w.ops.find(o => o.b.step === 'data').b;
ok(dataB.values.length === 3 && dataB.values.every(v => !('range' in v)) && JSON.stringify(dataB.chains.F1) === '["M12","Y26","TOP","DRV"]', 'data: 값만 보냄(범위 글자는 서버 것) · 상위 폴더 사슬 3단계 + 그 위 1개');
ok(w.google.every(g => g.auth === 'Bearer gtok'), '구글 호출은 스크립트 계정 토큰으로');
const nFolder = w.google.filter(g => /files\/[^?]+\?/.test(g.url)).length; w.ops.length = 0; w.google.length = 0; w.sync();
ok(nFolder === 3 && w.google.filter(g => /files\/[^?]+\?/.test(g.url)).length === 0, '폴더 사슬은 기억해 두고 다음 실행 때 다시 묻지 않음');

w = world({ nochange: true }); w.setup(); w.sync();
ok(w.ops.map(o => o.b.step).join(',') === 'plan,file' && !w.google.some(g => /sheets/.test(g.url)), '변경 없음: 시트를 읽지 않음(구글 1번 + OPS 2번)');

w = world({ g403: true }); w.setup(); w.sync();
const f = w.ops.find(o => o.b.step === 'fail');
ok(f && f.b.code === 'gperm' && Object.keys(f.b).join(',') === 'step,code' && !JSON.stringify(w.ops).includes('010-1234'), '구글 403: 종류(gperm)만 보냄 — 구글 오류 글은 보내지 않음');
ok(/파일 찾기 403 accessNotConfigured/.test(w.props.LAST) && !/010/.test(w.props.LAST + w.log.join(' ')), '구글 403: 스크립트 기록(status)에 단계 · 번호 · 이유 낱말만(구글 오류 글 · 값 없음)');

w = world(); w.setup(); w.useProd(); w.sync();
const urls = w.ops.filter(o => o.b.step === 'data').map(o => o.url);
ok(urls.length === 2 && /vgdav/.test(urls[0]) && /vtlze/.test(urls[1]) && w.google.filter(g => /sheets/.test(g.url)).length === 1, 'useProd: 시험 + 운영 두 곳 · 시트는 한 번만 읽음');
w.stagingOff(); ok(w.props.OPS_TARGETS === 'prod', 'stagingOff: 운영만');

w = world({ ops401: true }); w.setup(); let thrown = false; try { w.sync(); } catch (e) { thrown = true; }
ok(thrown && w.log.some(l => /SYNC_CALL_SECRET/.test(l)) && /오류/.test(w.props.LAST || '') && JSON.parse(w.props.RUN_MS).length === 1, 'OPS 401: 비밀 확인 안내 · 마지막 결과 · 실행 시간 기록 · 실행 실패로 끝남(구글 실패 메일 = 예비 알림)');
w.status(); ok(/평균 \d+ms/.test(w.log[w.log.length - 1]), 'status: 최근 실행 평균 시간 보여 줌(트리거 한도 확인용)');

w = world({ resv: true }); w.measureResv();
const ml = w.log.join('\n');
ok(/2026\(본관\) 10줄×40칸/.test(ml) && /메모 1 · 합친 칸 1/.test(ml) && !/김가짜|010-1234|12345678/.test(ml) && w.ops.length === 0, 'measureResv: 탭 · 줄 · 칸 · 메모 수 · 합친 칸 수만 기록(이름 · 메모 글 · 번호 없음) · OPS로 보내지 않음 · 사본 파일 무시');
w = world({ resv: true }); w.measureResv2();
const m2 = w.log.join('\n'), m2u = w.google.map(g => decodeURIComponent(g.url));
ok(/③ 두 탭 머리 줄 묶어 1번 \d+ms/.test(m2) && /⑥ 두 탭 −45~\+60일 묶어 1번 \(범위 2개\)/.test(m2) && /⑧/.test(m2) && !/김가짜|010-1234|12345678/.test(m2) && w.ops.length === 0 && m2u.some(u => (u.match(/ranges=/g) || []).length === 2 && /fields=sheets/.test(u)), 'measureResv2: 호출 시간 · 묶어 읽기(범위 여러 개를 1번에) · 다시 읽기 시간만 기록(값 · 메모 글 없음) · OPS로 보내지 않음');
console.log(fail ? '보내기 스크립트 시험: 실패 ' + fail : '보내기 스크립트 시험: 통과');
process.exit(fail ? 1 : 0);
