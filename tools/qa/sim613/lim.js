// 시간 제한(환경 SEC 초)과 실제로 돌린 수. ok(i) = 계속해도 되나, 끝날 때 "DONE n"을 한 줄 남긴다
const END = process.env.SEC ? Date.now() + process.env.SEC * 1000 : Infinity; let n = 0; process.on('exit', () => console.log('DONE ' + n));
module.exports = { ok: i => { if (Date.now() >= END) return false; n = i + 1; return true; } };
