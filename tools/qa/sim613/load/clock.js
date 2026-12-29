// PostgreSQL 시계를 target(ms)으로 맞춘다: 실제 시각과의 차이(초)를 clock 파일에 쓴다(clock.c가 읽음)
const fs = require('fs');
module.exports = (pgdir, target) => { const b = Buffer.alloc(8); b.writeBigInt64LE(BigInt(Math.round((target - Date.now()) / 1000))); const f = fs.openSync(pgdir + '.x/clock', 'r+'); fs.writeSync(f, b, 0, 8, 0); fs.closeSync(f); };
