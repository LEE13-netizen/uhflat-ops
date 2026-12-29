// 정산 시뮬레이션 실행기(대표 결정 613) — 묶음을 짧은 조각으로 나눠 CPU 수만큼 동시에 돌리고 한 줄씩 남긴다
//   쓰는 법: node run.js <저장소> <xlsx 모듈> <기록 폴더> <일꾼 수> <조각 초> <총 초> <도구:묶음:시작씨앗[:비중]> ...
//   같은 묶음은 끊긴 씨앗부터 이어 간다(기록 폴더/seed.json). 멈추기: 기록 폴더에 STOP 파일
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), [, , ROOT, XM, OUT, N, SEC, TOTAL, ...P] = process.argv;
const QA = path.join(ROOT, 'tools/qa'), SF = path.join(OUT, 'seed.json'), seeds = fs.existsSync(SF) ? JSON.parse(fs.readFileSync(SF)) : {}, t0 = Date.now(), STEP = 1e6;
const Q = P.map(s => { const [t, u, f, w] = s.split(':'); return { t, u, f: +f, w: +w || 1, used: 0 }; });
const file = t => (fs.existsSync(path.join(__dirname, t + '.js')) ? path.join(__dirname, t + '.js') : path.join(QA, t + '.js'));
const next = () => { const q = Q.slice().sort((a, b) => a.used / a.w - b.used / b.w)[0]; q.used++; const k = q.t + ':' + q.u + ':' + q.f, from = seeds[k] || q.f; seeds[k] = from + STEP; return { q, k, from }; };
// 조각마다 씨앗 자리를 따로 잡는다(겹치지 않게). 조각이 실제로 쓴 수는 기록에 남는다
const one = () => new Promise(done => { const { q, from } = next(); fs.writeFileSync(SF, JSON.stringify(seeds)); let o = '', e = ''; const p = spawn(process.execPath, ['--max-old-space-size=1500', file(q.t), ROOT, XM, q.u, from, STEP, '--sec', SEC]); p.stdout.on('data', x => { o += x; }); p.stderr.on('data', x => { e = (e + x).slice(-2000); });
  p.on('close', c => { let r; try { r = JSON.parse(o.trim().split('\n').pop()); } catch (x) { r = { cases: 0, runs: 0, viol: { ['돌지 않음 ' + c + ' ' + e.slice(-300)]: { n: 1, seeds: [from] } } }; } delete r.samples; fs.appendFileSync(path.join(OUT, 'log.jsonl'), JSON.stringify(Object.assign({ at: new Date().toISOString(), tool: q.t, unit: q.u, from }, r)) + '\n'); done(); }); });
Promise.all(Array.from({ length: +N }, async () => { while (Date.now() - t0 < +TOTAL * 1000 && !fs.existsSync(path.join(OUT, 'STOP'))) await one(); }));
