// 정산 무작위 시험의 짧은 판(대표 결정 601 "짧은 판은 앞으로 배포 때마다") — 씨앗이 고정이라 늘 같은 자료, 새 문제가 하나라도 나오면 실패
//   쓰는 법: node settle-fuzz-short.js <저장소> <xlsx 모듈>. 긴 판은 settle-fuzz.js · 결과와 문제 번호는 docs/정산-무작위시험-597.md
const { spawn } = require('child_process'), path = require('path'), [, , ROOT, XM] = process.argv;
// 아직 안 고친 알려진 문제(번호 = 문서 2장). 고치면 여기서 지운다 — 지운 뒤 다시 나오면 실패한다
const KNOWN = [
  [4, /^금액: (일일|월) 차이가 심은 금액과 다름 — .* · (예약표 [2-9]칸 · 파일 \d줄|예약표 \d칸 · 파일 [2-9]줄)$/],
  [4, /^금액: 월 차이가 심은 금액과 다름 — 플랫폼을 다르게 적음 · /],
  [4, /^금액: 일일 차이가 심은 금액과 다름 — 입실일 틀림 · /],
  [5, /^같은 파일을 두 번 올림.*: /],
  [6, /^하루 파일: 맞는데 (확인 대기|불일치 있음): .*(기간 밖|파일 없음|대조 안 됨|대조 못 함|구분 없는)/],
  [7, /^하루 파일: 맞는데 불일치 있음: .*시트 중복 의심/],
  [9, /^틀린 날이 「일치」 — 확정과 취소가 함께\[네이버/],
  ['기준 2(문제 아님) ', /^지난달 체크인 줄이 없는 달 파일: (일일|월) 확인 대기 — /],
  [12, /^줄 · 파일 순서를 바꿈: /]
];
const RUNS = [['settle-fuzz', 'clean', 1, 60], ['settle-fuzz', 'one', 1, 93], ['settle-fuzz', 'near', 1, 40], ['settle-fuzz', 'same', 1, 8], ['settle-fuzz', 'parts', 1, 15], ['settle-fuzz', 'file', 1, 15], ['settle-fuzz', 'day', 1, 20], ['settle-fuzz', 'two', 1, 24], ['settle-fuzz', 'wings', 1, 40], ['settle-fuzz', 'direct', 1, 20], ['settle-fuzz-clean', 'count', 1, 200], ['settle-fuzz-clean', 'label', 1, 40], ['settle-fuzz-clean', 'path', 1, 10]];
const one = a => new Promise(done => { let o = '', e = ''; const p = spawn(process.execPath, [path.join(__dirname, a[0] + '.js'), ROOT, XM, a[1], a[2], a[3]]); p.stdout.on('data', x => { o += x; }); p.stderr.on('data', x => { e += x; }); p.on('close', () => { try { done(JSON.parse(o.trim().split('\n').pop())); } catch (x) { done({ cases: 0, runs: 0, viol: { ['돌지 않음: ' + e.slice(0, 200)]: { n: 1, seeds: [] } } }); } }); });
(async () => {
  let bad = 0, cases = 0, runs = 0; const known = {}, Q = RUNS.slice(), t0 = Date.now();
  await Promise.all([0, 1, 2].map(async () => { for (let a; (a = Q.shift());) { const r = await one(a), name = a[0].slice(7) + ' ' + a[1]; cases += r.cases; runs += r.runs; if (!r.cases || r.cases < a[3]) { bad++; console.log(`[FAIL] ${name}: ${a[3]}건 중 ${r.cases}건만 돎`); }
    Object.entries(r.viol).forEach(([k, v]) => { const K = KNOWN.find(x => x[1].test(k)); if (K) { known[K[0]] = (known[K[0]] || 0) + v.n; return; } bad++; console.log(`[FAIL] 새 문제 — ${k} (${v.n}건, 다시 보기: node tools/qa/${a[0]}.js <저장소> <xlsx> ${a[1]} ${v.seeds[0]} 1 --show 3)`); });
    Object.entries(r.err || {}).forEach(([k, o]) => { if (a[1] === 'label' && o.맞음 !== o.심음) { bad++; console.log('[FAIL] 새 문제 — ' + k + ' ' + JSON.stringify(o)); } }); } }));
  console.log(`   지어낸 자료 ${cases}건 · 계산 ${runs}번 · ${Math.round((Date.now() - t0) / 1000)}초 · 아직 안 고친 알려진 문제: ${Object.keys(known).map(k => (isNaN(k) ? k : k + '번 ') + known[k] + '건').join(' · ') || '없음'}`);
  console.log(bad ? 'SOME FAIL ' + bad : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
