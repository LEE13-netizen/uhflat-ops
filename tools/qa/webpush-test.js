// 웹 푸시 핵심(supabase/functions/_shared/webpush.js) 시험 — 받는 쪽(브라우저 역할)을 이 시험이 RFC 8291대로 직접 풀어 본다. 가짜 키 · 가짜 주소, 밖으로 보내지 않음.
const path = require("path"), ROOT = path.resolve(process.argv[2] || path.join(__dirname, "../.."));
globalThis.crypto = globalThis.crypto || require("crypto").webcrypto;
require(path.join(ROOT, "supabase/functions/_shared/webpush.js"));
const W = globalThis.OPS.WebPush, S = globalThis.crypto.subtle, te = new TextEncoder();
let fail = 0; const ok = (c, m) => { console.log((c ? "[PASS] " : "[FAIL] ") + m); if (!c) fail++; };
async function hkdf(salt, ikm, info, len) { const k = await S.importKey("raw", ikm, "HKDF", false, ["deriveBits"]); return new Uint8Array(await S.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8)); }
const cat = (...x) => { const o = new Uint8Array(x.reduce((a, b) => a + b.length, 0)); let p = 0; x.forEach(b => { o.set(b, p); p += b.length; }); return o; };
(async () => {
  // 받는 기기(브라우저)의 키
  const ua = await S.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const uaPub = new Uint8Array(await S.exportKey("raw", ua.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16));
  const msg = JSON.stringify({ t: "알림 시험", b: "1713 생수 3 — 가짜", u: "#/chat/1", l: 7 });
  const enc = await W.encrypt(msg, W.b64u(uaPub), W.b64u(auth));
  // 풀기(RFC 8291 3.4 · RFC 8188)
  const salt = enc.slice(0, 16), rs = (enc[16] << 24) | (enc[17] << 16) | (enc[18] << 8) | enc[19], idl = enc[20], asPub = enc.slice(21, 21 + idl), ct = enc.slice(21 + idl);
  ok(rs === 4096 && idl === 65 && asPub[0] === 4, "머리(salt · rs 4096 · 보낸 쪽 공개 키 65바이트)");
  const asKey = await S.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await S.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, cat(te.encode("WebPush: info\0"), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const pt = new Uint8Array(await S.decrypt({ name: "AES-GCM", iv: nonce }, await S.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), ct));
  ok(pt[pt.length - 1] === 2 && new TextDecoder().decode(pt.slice(0, -1)) === msg, "받는 쪽이 풀면 같은 글(마지막 칸 구분 0x02)");
  // 다른 auth로는 못 풂
  let bad = false; try { const ik2 = await hkdf(crypto.getRandomValues(new Uint8Array(16)), ecdh, cat(te.encode("WebPush: info\0"), uaPub, asPub), 32); const c2 = await hkdf(salt, ik2, te.encode("Content-Encoding: aes128gcm\0"), 16); await S.decrypt({ name: "AES-GCM", iv: nonce }, await S.importKey("raw", c2, "AES-GCM", false, ["decrypt"]), ct); } catch (e) { bad = true; }
  ok(bad, "다른 기기 비밀(auth)로는 못 풂");
  // VAPID
  const V = await W.vapidKeys();
  ok(V.pub.length === 87 && !("d" in { pub: V.pub }) && V.jwk.d, "VAPID 키 한 쌍(공개 키 65바이트 b64url · 개인 키 JWK)");
  ok(W.pubOfJwk(V.jwk) === V.pub, "JWK에서 공개 키 다시 만들기");
  const h = await W.vapidAuth("https://push.example.test/abc/def", V.jwk, "https://ops.example.test/", 1000);
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
  ok(!!m && m[4] === V.pub, "Authorization: vapid t=…, k=공개 키");
  const claims = JSON.parse(Buffer.from(m[2].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString());
  ok(claims.aud === "https://push.example.test" && claims.exp === 1000 + 43200 && claims.sub === "https://ops.example.test/", "aud = 푸시 서버 주소 · exp 12시간 · sub");
  const pubKey = await S.importKey("raw", W.unb64u(V.pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  ok(await S.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, W.unb64u(m[3]), te.encode(m[1] + "." + m[2])), "서명이 공개 키로 확인됨(ES256)");
  // send: 결과 나누기(가짜 fetch — 밖으로 안 나감)
  const sub = { endpoint: "https://push.example.test/x", p256dh: W.b64u(uaPub), auth: W.b64u(auth) };
  const f = code => async (u, init) => { f.last = init; return { status: code }; };
  const o = { jwk: V.jwk, subject: "https://ops.example.test/", topic: "chat_12", urgent: true };
  ok((await W.send(sub, { t: "x" }, Object.assign({ fetch: f(201) }, o))).status === "sent", "201 → sent");
  ok(f.last.headers["Content-Encoding"] === "aes128gcm" && f.last.headers.Urgency === "high" && f.last.headers.Topic === "chat_12", "머리: aes128gcm · Urgency · Topic");
  ok((await W.send(sub, { t: "x" }, Object.assign({ fetch: f(410) }, o))).status === "gone", "410 → gone(구독 끔)");
  ok((await W.send(sub, { t: "x" }, Object.assign({ fetch: f(404) }, o))).status === "gone", "404 → gone");
  ok((await W.send(sub, { t: "x" }, Object.assign({ fetch: f(500) }, o))).status === "fail", "500 → fail");
  ok((await W.send(Object.assign({}, sub, { p256dh: "AAAA" }), { t: "x" }, Object.assign({ fetch: f(201) }, o))).status === "fail", "망가진 구독 키 → fail(보내지 않음)");
  console.log(fail ? "SOME FAIL" : "ALL PASS");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
