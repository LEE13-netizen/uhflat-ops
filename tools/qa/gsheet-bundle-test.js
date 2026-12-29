// 서버 함수 gsheet-sync 배포 묶음(tools/deploy/gsheet-sync-bundle.js)이 저장소 원본과 같은 결과를 내는가 — 2026-12-29 결정 596
//   묶음은 rooms.js · seocho-ct.js에서 쓰는 함수만 잘라 낸다. 새 함수를 더하고 자를 자리를 안 고치면 저장소 시험은 통과해도 배포한 함수만 멈춘다(596에서 sheetMemo가 빠졌던 것)
// 가짜 자료만. 실행: node gsheet-bundle-test.js <저장소 뿌리> (xlsx가 있는 폴더에서, run-all 4-00)
const fs = require('fs'), path = require('path'), os = require('os'), XLSX = globalThis.XLSX = require('xlsx'); const ROOT = path.resolve(process.argv[2]);
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'gsb-')); require('child_process').execFileSync('node', [ROOT + '/tools/deploy/gsheet-sync-bundle.js', ROOT, D]);
let fail = 0; const ok = (c, m) => { if (!c) fail++; console.log((c ? '[PASS] ' : '[FAIL] ') + m); };
function run(sh, clean) {
  globalThis.OPS = undefined; [clean, sh + '/seocho-ct.js', sh + '/rooms.js', sh + '/clean-adapter.js', sh + '/clean-sync-core.js'].forEach(f => require(f));
  const O = globalThis.OPS, AD = O.CleanAdapter, C = require(sh + '/clean-sync-core.js'), L = AD.LAYOUT.sheets, ranges = [];
  Object.keys(L).forEach((tab, ti) => { const h = L[tab], cols = Object.keys(h.head), last = AD.colNum(h.last), put = o => { const r = Array(last + 1).fill(''); Object.keys(o).forEach(k => { r[AD.colNum(k)] = o[k]; }); return r; };
    const at = t => cols.find(k => h.head[k] === t), base = ti ? 1001 : 301, M = ['정비 부탁 ' + base + ' ' + (base + 1), '010 0000 0000\n11-15', '비번 1234*\n1130-1400', '', '★고정메모★\n수건 문고리'];
    ranges.push({ range: `'${tab}'!A${h.hdr}:${h.last}${h.hdr}`, values: [put(h.head)] });
    ranges.push({ range: `'${tab}'!A13:${h.last}17`, values: M.map((m, i) => put({ [at('호수')]: base + i, [at('객실구분')]: '1B', [at('청소')]: ['재실청소', '전체재실', '객실청소', '재실청소', '재실청소'][i], [h.memo]: m })) }); });
  const learned = O.SeochoCT.learnFromCleanSheet(AD.toWorkbook({ valueRanges: ranges }, XLSX)), cf = O.Rooms.cleanFrom(learned), p = AD.patchOf(Object.assign({ date: '2026-12-29' }, cf));
  return { patch: p, diff: C.diff(null, p) };
}
let a, b; try { a = run(ROOT + '/supabase/functions/_shared', ROOT + '/js/settle/clean.js'); } catch (e) { ok(false, '저장소 원본: ' + e.message); }
try { b = run(D + '/supabase/functions/_shared', D + '/supabase/functions/_shared/settle-clean.js'); } catch (e) { ok(false, '배포 묶음이 멈춤: ' + e.message); }
if (a && b) {
  const T = b.patch.memoTxt; ok(Object.keys(T).length === 8 && T['main-301'] === '정비 부탁 301 302' && T['main-302'] === '(연락처)\n11-15' && T['annex-1003'] === '비번 [가림]\n1130-1400', '묶음: 메모 글 · 가림이 됨 ' + JSON.stringify(T).slice(0, 160));
  ok(Object.keys(b.patch.cleanSheet).length === 10 && !!b.patch.requests['main-302'], '묶음: 청소 종류 · 요청 시간을 읽음'); ok(JSON.stringify(a) === JSON.stringify(b), '묶음 결과 = 저장소 원본 결과');
}
fs.rmSync(D, { recursive: true, force: true }); console.log('배포 묶음 시험: ' + (fail ? '실패' : '통과')); process.exit(fail ? 1 : 0);
