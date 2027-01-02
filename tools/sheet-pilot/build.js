// 사본 시트에 붙일 한 파일을 만든다: 계산 코드(앱과 같은 파일 그대로) + 서버 글 + 창. node tools/sheet-pilot/build.js (→ Pilot.gs) · --check = 최신인지만
'use strict';
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '../..'), rd = f => fs.readFileSync(path.join(R, f), 'utf8');
const libs = ['js/tetris.js', 'js/seocho-ct.js', 'js/settle/sdb.js', 'settle/db-recon.js', 'js/sheet-fix.js', 'tools/sheet-pilot/agoda.js'].map(rd).join('\n;\n'); if (/<\/script|<!--/i.test(libs)) throw new Error('창에 넣을 수 없는 글자');
const mail = rd('tools/sheet-pilot/mail.html').replace('/*CSS*/', () => /<style>([\s\S]*?)<\/style>/.exec(rd('tools/sheet-pilot/dialog.html'))[1]);
const out = rd('tools/sheet-pilot/Pilot.js') + rd('tools/sheet-pilot/Mail.js') + '\nvar PILOT_HTML = ' + JSON.stringify(rd('tools/sheet-pilot/dialog.html')) + ';\nvar MAIL_HTML = ' + JSON.stringify(mail) + ';\nfunction PILOT_LIB() {\n' + libs + '\n}\n';
const F = path.join(__dirname, 'Pilot.gs'); module.exports = out; if (require.main === module) { if (process.argv[2] === '--check') { const ok = fs.existsSync(F) && fs.readFileSync(F, 'utf8') === out; console.log(ok ? 'Pilot.gs 최신' : 'Pilot.gs가 옛것 — node tools/sheet-pilot/build.js'); process.exit(ok ? 0 : 1); } fs.writeFileSync(F, out); console.log('줄', out.split('\n').length, '크기', out.length); }
