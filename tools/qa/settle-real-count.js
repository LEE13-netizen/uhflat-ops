// 실제 파일로 일일 · 월 대조를 돌려 「건수와 이유별 개수」만 보인다(이름 · 예약번호 · 예약 금액 · 파일 이름은 출력하지 않음). 저장소 · 서버에 아무것도 쓰지 않는다
//   쓰는 법: node tools/qa/settle-real-count.js 2026-11 예약표.xlsx 플랫폼1.xlsx 플랫폼2.csv … 윙스.xlsx(순서 상관없음, 없어도 됨. 비밀번호는 푼 파일)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), ROOT = path.join(__dirname, '../..');
const X = require(path.join(ROOT, 'web/vendor/xlsx-0.20.3.full.min.js')), L = require('./settle-case-lib.js')(ROOT, X), [M, ...F] = process.argv.slice(2);
if (!/^\d{4}-\d{2}$/.test(M || '') || F.length < 2) { console.log('쓰는 법: node tools/qa/settle-real-count.js 2026-11 예약표.xlsx 플랫폼파일…'); process.exit(2); }
const files = F.map((f, i) => { const b = fs.readFileSync(f); return { name: '파일' + (i + 1), bytes: new Uint8Array(b), sha256: crypto.createHash('sha256').update(b).digest('hex') }; });
const cnt = L => Object.entries(L.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => '   ' + k + ' ' + n + '건').join('\n') || '   없음';
const note = t => (/요율 다름 · 메모/.test(t) ? ' · 메모 금액과는 맞음' : /요율 다름 · 총지불금/.test(t) ? ' · 총지불금과는 맞음' : /요율 못 정함/.test(t) ? ' · 예약일 없음' : '');
const rate = r => (r ? `   익스 25% ${r.n25}건 · 끝수만 달라 맞다고 본 예약 ${r.ends}건 합 ${r.endV}원 · 예약일 없는 부킹 ${r.noRate}줄` : '');
const w = L.scr(), l = w.SettleMonth.load(files, null, null, 0), stop = o => (o.errors || []).length ? '멈춤 ' + o.errors.length + '가지(파일을 읽지 못했거나 빠짐)' : o.ask ? '같은 예약이 파일마다 달라 고르기 필요' : '';
console.log('읽은 파일: ' + l.files.map(f => (f.kind === 'platform' ? f.channel + ' ' + f.rows + '줄' : f.kind === 'sheet' ? '예약표' : f.kind === 'wings' ? '윙스 ' + f.rows + '줄' : '못 읽음(' + f.kind + ')')).join(' · '));
{ const T = {}; l.files.forEach(f => { if (f.inf && f.inf.st) Object.entries(f.inf.st).forEach(([t, n]) => { const u = f.inf.unk.some(x => x.t.slice(0, 40) === t), k = f.channel + ' 「' + t.replace(/\d{4,}/g, '#') + '」' + (u ? ' ← 모르는 상태' : ''); T[k] = (T[k] || 0) + n; }); }); console.log(' 파일의 상태 글자\n' + (Object.entries(T).sort((a, b) => b[1] - a[1]).map(([k, n]) => '   ' + k + ' ' + n + '줄').join('\n') || '   없음')); }
if (stop(l)) { console.log(stop(l)); process.exit(1); }
const m = w.SettleMonth.month(M, 0);
console.log(' ' + w.SettleJudge.tally(m.problems).text); const RT = {}; w.OPS.Settle.recon.state().platformFilesData.forEach(e => (e.rows || []).forEach(r => { if (!r.cancelled && !r.__dupOf && String(r.checkin || '').slice(0, 7) === M && r.rate !== undefined) { const k = e.channelType + ' ' + r.rate + '%'; RT[k] = (RT[k] || 0) + 1; } }));
console.log(`월 ${M}: ${m.status} · 대조 ${m.nCmp}건 · 자료 부족 ${m.lacks.length}건 · 예약표에만 ${m.miss.length}건`);
console.log(m.channels.map(c => `   ${c.channel}: 전체 ${c.n_all} · 맞음 ${c.n_ok} · 다름 ${c.n_mismatch} · 한쪽에만 ${c.n_missing}`).join('\n'));
console.log(' 정상 완료가 아닌 까닭: ' + (m.J ? m.J.why || '없음' : '')); console.log(' 다른 까닭\n' + cnt(m.problems.map(p => (p.soft ? '[주황] ' : '[빨강] ') + p.ch + ' ' + p.label + note(p.why))) + '\n 체크인이 이 달인 줄의 요율\n' + (Object.entries(RT).map(([k, n]) => '   ' + k + ' ' + n + '줄').join('\n') || '   없음') + '\n' + rate(m.rates));
const wing = (g, P) => { if (!g) return; const A = Object.values(g.by).flatMap(o => Object.entries(o)), C = {}; A.forEach(([k, e]) => { const c = C[k] || (C[k] = [0, 0, 0]); c[0] += e.n; c[1] += e.hit; c[2] += e.no; });
  console.log(` 윙스 유효 ${g.n - (g.cxlIn || 0)}줄 · 취소 ${g.cxl}줄(입실 ${g.from} ~ ${g.to})${g.noOta ? ' · OTA번호 칸 없음' : ''} · 조기 퇴실(정상) ${g.early.length}건 · 윙스 기간 밖 ${g.noSee}건 · 칸이 나뉘어 확인 못 함 ${g.unk.length}건 · 못 읽은 줄 ${g.lost} · 모르는 상태 ${g.odd}\n` + Object.entries(C).map(([k, c]) => `   ${k}: 윙스에서 찾음 ${c[1]}/${c[0]}${c[2] ? ' (기간 밖 ' + c[2] + ')' : ''}`).join('\n') + '\n 윙스 때문에 나온 것\n' + cnt(P.filter(p => p.wings || p.wname).map(p => (p.soft ? '[주황] ' : '[빨강] ') + (p.label || p.status))) + '\n 윙스 플랫폼별\n' + cnt(P.filter(p => p.wings).map(p => (p.chKey || p.ch) + ' ' + (p.label || p.status)))); };
wing(m.wings, m.problems);
const d = L.scr().SettleDaily.run(files, 0, null, null);
if (stop(d)) console.log('일일: ' + stop(d)); else console.log(`일일(파일 전체 기간): ${d.status} · 대조 ${d.nCompared}건\n 다른 까닭\n` + cnt(d.problems.map(p => (p.soft ? '[주황] ' : '[빨강] ') + (p.chKey || p.channel) + ' ' + p.status + (p.fromMonth ? '(월 대조에서)' : '') + note(p.reason))) + '\n' + rate(d.rates));
if (!stop(d)) wing(d.wings, d.problems);
