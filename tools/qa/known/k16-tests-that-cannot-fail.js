// 시험 자체의 결함: 실패할 수 없는 시험 · 건너뛰어도 통과로 끝나는 시험(결정 613 ⑦). 글자로만 본다(시험을 돌리지 않음)
const fs = require('fs'), path = require('path');
module.exports = { id: 'k16', title: '배포 전 점검에 실패할 수 없는 시험 · 건너뛰어도 통과하는 시험이 있음', from: '613-⑦', fixed: false,
  async run(t) { const Q = t.ROOT + '/tools/qa', R = fs.readFileSync(Q + '/run-all.sh', 'utf8'), L = R.split('\n'), F = {}, add = (k, v) => (F[k] = F[k] || []).push(v), src = n => fs.readFileSync(`${Q}/${n}.js`, 'utf8'); t.pre('점검 스크립트에 시험이 있음', /node "\$QA\/svc-stage-test\.js"/.test(R));
    const run = [...new Set([...R.matchAll(/\$QA\/([\w-]+)\.js/g)].map(m => m[1]))].filter(n => fs.existsSync(`${Q}/${n}.js`) && !/lib|fixture|common/.test(n) && !/^\/\/ qa:skip/.test(src(n)));
    // ① 끝값을 1로 만드는 길이 없는 시험(예외로만 멈춤)
    run.filter(n => !/process\.exit\(|process\.exitCode|assert|throw /.test(src(n))).forEach(n => add('실패할 길이 없음', n));
    // ② 준비물이 없으면 통과로 끝냄
    run.filter(n => /(건너뜀|skip)[^\n]{0,160}process\.exit\(0\)|process\.exit\(0\)[^\n]{0,80}(건너뜀|없음)/i.test(src(n))).forEach(n => add('준비물이 없으면 통과', n));
    // ③ 점검 스크립트가 「건너뜀」을 찍고 실패로 세지 않음
    L.forEach((l, i) => { if (/건너뜀/.test(l) && !/^\s*#/.test(l) && !/건너뜀[^\n]*FAIL=1/.test(l)) add('점검 묶음을 건너뛰어도 통과', 'run-all.sh ' + (i + 1) + '째 줄'); });
    // ④ 화면 오류를 찍는 말이 점검이 찾는 말(errors로 시작하는 줄)과 달라 놓침
    fs.readdirSync(Q).filter(n => /^ui-.*\.js$/.test(n)).filter(n => /console\.log\('page errors'/.test(src(n.slice(0, -3)))).forEach(n => add('화면 오류를 찍지만 아무도 안 봄', n.slice(0, -3)));
    const n = Object.values(F).reduce((a, b) => a + b.length, 0); return { ok: !n, got: Object.entries(F).map(([k, v]) => k + ' ' + v.length + ': ' + v.join(', ')).join(' / ') }; } };
