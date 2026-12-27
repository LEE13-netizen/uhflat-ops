// 시험용: 엑셀 파일에 비밀번호 걸기(MS-OFFCRYPTO) — agile(엑셀 2010~, SHA512 · AES256) · standard(엑셀 2007 꼴, SHA1 · AES128). 푸는 쪽 = js/office-crypto.js
const C = require('crypto');
module.exports = X => {
  const h = (a, ...b) => { const m = C.createHash(a); b.forEach(x => m.update(x)); return m.digest(); }, u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }, u16 = s => Buffer.from(s, 'utf16le'), pad = (b, n) => (b.length % n ? Buffer.concat([b, Buffer.alloc(n - b.length % n)]) : b), b64 = b => b.toString('base64');
  const enc = (alg, k, iv, d) => { const c = C.createCipheriv(alg, k, iv); c.setAutoPadding(false); return Buffer.concat([c.update(d), c.final()]); };
  const pack = (info, pkg) => { const f = X.CFB.utils.cfb_new(); X.CFB.utils.cfb_add(f, '/EncryptionInfo', info); X.CFB.utils.cfb_add(f, '/EncryptedPackage', pkg); return new Uint8Array(X.CFB.write(f, { type: 'buffer' })); }, size = n => Buffer.concat([u32(n), u32(0)]);
  function agile(bytes, pw) {
    const S = C.randomBytes(16), K = C.randomBytes(16), key = C.randomBytes(32), spin = 100000, cbc = (k, iv, d) => enc('aes-256-cbc', k, iv, d); let H = h('sha512', S, u16(pw)); for (let i = 0; i < spin; i++) H = h('sha512', u32(i), H);
    const bk = a => h('sha512', H, Buffer.from(a)).subarray(0, 32), v = C.randomBytes(16);
    const vi = cbc(bk([254, 167, 210, 118, 59, 75, 158, 121]), S, v), vh = cbc(bk([215, 170, 15, 109, 48, 97, 52, 78]), S, h('sha512', v)), kv = cbc(bk([20, 110, 11, 231, 171, 172, 208, 214]), S, key), d = Buffer.from(bytes), seg = [];
    for (let o = 0, i = 0; o < d.length; o += 4096, i++) seg.push(cbc(key, h('sha512', K, u32(i)).subarray(0, 16), pad(d.subarray(o, o + 4096), 16)));
    const at = s => `saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512" saltValue="${b64(s)}"`;
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><keyData ${at(K)}/><keyEncryptors><keyEncryptor uri="http://schemas.microsoft.com/office/2006/keyEncryptor/password"><p:encryptedKey spinCount="${spin}" ${at(S)} encryptedVerifierHashInput="${b64(vi)}" encryptedVerifierHashValue="${b64(vh)}" encryptedKeyValue="${b64(kv)}"/></keyEncryptor></keyEncryptors></encryption>`;
    return pack(Buffer.concat([Buffer.from([4, 0, 4, 0, 64, 0, 0, 0]), Buffer.from(xml)]), Buffer.concat([size(d.length)].concat(seg)));
  }
  function standard(bytes, pw) {
    const S = C.randomBytes(16); let H = h('sha1', S, u16(pw)); for (let i = 0; i < 50000; i++) H = h('sha1', u32(i), H); H = h('sha1', H, u32(0));
    const x = (p) => { const b = Buffer.alloc(64, p); for (let i = 0; i < 20; i++) b[i] ^= H[i]; return h('sha1', b); }, key = Buffer.concat([x(0x36), x(0x5c)]).subarray(0, 16), ecb = d => enc('aes-128-ecb', key, null, d), v = C.randomBytes(16);
    const hd = Buffer.concat([u32(0x24), u32(0), u32(0x660e), u32(0x8004), u32(128), u32(0x18), u32(0), u32(0), u16('Microsoft Enhanced RSA and AES Cryptographic Provider\0')]);
    return pack(Buffer.concat([Buffer.from([4, 0, 2, 0]), u32(0x24), u32(hd.length), hd, u32(16), S, ecb(v), u32(20), ecb(pad(h('sha1', v), 32))]), Buffer.concat([size(bytes.length), ecb(pad(Buffer.from(bytes), 16))]));
  }
  return { agile, standard };
};
