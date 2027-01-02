// 서버 함수 gsheet-resv 배포 묶음(tools/deploy/gsheet-resv-bundle.js)이 저장소 원본과 같은 결과를 내는가 — gsheet-sync 묶음에서 함수가 빠졌던 것(결정 596)과 같은 일을 막음
//   gsheet-resv-test.js의 가짜 예약표 응답을 원본 · 묶음 두 쪽의 서버 계산에 넣고 결과를 비교. 실행: node resv-bundle-test.js <저장소 뿌리> <xlsx가 있는 폴더>
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process'); const ROOT = path.resolve(process.argv[2]), XD = path.resolve(process.argv[3] || '.');
if (process.argv[4]) {   // 한쪽 계산(따로 도는 프로세스 — 전역 OPS가 섞이지 않게)
  const D = process.argv[4], { T, wire } = JSON.parse(fs.readFileSync(process.argv[5], 'utf8')); ['seocho-ct.js', 'rooms.js', 'resv-sync-core.js'].forEach(f => require(D + '/' + f)); const O = globalThis.OPS, C = O.ResvSyncCore;
  const res = C.compute({ stays: C.clean(wire.stays), hid: C.cleanHid(wire.hid), nowMs: Date.parse(T + 'T03:00:00Z'), prop: { buildings: [{ id: 'main', name: '본관' }, { id: 'annex', name: '신관' }], rooms: { 'main-201': { b: 'main', no: '201' } } }, days: {}, busy: [], file: { id: 'F', name: '01. 2026 가짜 예약표' }, ROOMS: O.Rooms, CT: O.SeochoCT });
  console.log(JSON.stringify(res)); process.exit(0);
}
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'grb-')), fx = path.join(D, 'fx.json'); let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
const calc = d => { try { return execFileSync('node', [__filename, ROOT, XD, d, fx], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 26 }); } catch (e) { return '!' + String(e.stderr || e).split('\n').find(l => /Error/.test(l)); } };
execFileSync('node', [ROOT + '/tools/deploy/gsheet-resv-bundle.js', ROOT, D]); fs.copyFileSync(ROOT + '/tools/qa/gsheet-resv-test.js', D + '/t.js'); fs.symlinkSync(XD + '/node_modules', D + '/node_modules');
try { execFileSync('node', [D + '/t.js', ROOT], { env: Object.assign({}, process.env, { GSHEET_RESV_FIXTURE_OUT: fx }), stdio: 'ignore' }); } catch (e) { /* 그 시험의 실패는 그 시험이 알림 */ }
// 메신저 아이디(결정 638): 묶음 내보내기에 msgShape가 빠지면 이 손님이 있는 날 연동이 멈춘다 → 첫 손님 칸에 가짜 아이디를 넣어 두 쪽 모두 지나가게 한다
const F = JSON.parse(fs.readFileSync(fx, 'utf8')); let put = 0; const walk = v => { if (!v || typeof v !== 'object') return; if (v.g && typeof v.g === 'object' && !Array.isArray(v.g)) { v.g.msg = { id: '477', kind: '위챗' }; put++; return; } Object.values(v).forEach(walk); }; walk(F.wire.stays); fs.writeFileSync(fx, JSON.stringify(F));
const strip = s => s.replace(/"(at|updatedAt)":\d{12,}/g, '"$1":0'), a = strip(calc(ROOT + '/supabase/functions/_shared')), b = strip(calc(D + '/supabase/functions/_shared'));
ok(a[0] === '{' && JSON.parse(a).guests.length > 0, '저장소 원본: 손님 줄까지 계산됨 ' + (a[0] === '{' ? '' : a)); ok(put > 0 && a.includes('"477"'), '저장소 원본: 메신저 아이디(위챗 477)가 결과에 실림 · 손님 칸 ' + put); ok(b[0] === '{', '배포 묶음이 멈추지 않음 ' + (b[0] === '{' ? '' : b)); ok(a === b, '묶음 결과 = 저장소 원본 결과');
fs.rmSync(D, { recursive: true, force: true }); console.log('예약표 배포 묶음 시험: ' + (fail ? '실패' : '통과')); process.exit(fail ? 1 : 0);
