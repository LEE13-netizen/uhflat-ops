/* 웹 푸시 보내기 핵심(DB 규칙 0035 · 서버 함수 push-send) — 표준 Web Push(RFC 8291 aes128gcm 암호화 + RFC 8292 VAPID).
   - 외부 라이브러리 없이 WebCrypto만 쓴다(Deno 서버 함수와 Node 시험 tools/qa/webpush-test.js가 같은 파일을 씀).
   - 비밀(VAPID 개인 키)은 부르는 쪽이 JWK로 넘긴다. 이 파일 · 기록(console)에 키 · 구독 주소 · 알림 글을 남기지 않는다. */
(function (G) {
  const C = () => G.crypto;
  const te = new TextEncoder();
  const b64u = u8 => { let s = ""; const a = new Uint8Array(u8); for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64u = s => { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
  const cat = (...xs) => { const n = xs.reduce((a, x) => a + x.length, 0), o = new Uint8Array(n); let p = 0; xs.forEach(x => { o.set(x, p); p += x.length; }); return o; };

  // 새 VAPID 키 한 쌍: { jwk(개인, 서버 비밀에만), pub(b64url 65바이트, 화면에 줌) }
  async function vapidKeys() {
    const k = await C().subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const jwk = await C().subtle.exportKey("jwk", k.privateKey), raw = new Uint8Array(await C().subtle.exportKey("raw", k.publicKey));
    return { jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, pub: b64u(raw) };
  }
  const pubOfJwk = jwk => b64u(cat(new Uint8Array([4]), unb64u(jwk.x), unb64u(jwk.y)));

  // VAPID 머리: Authorization: vapid t=<JWT ES256>, k=<공개 키>
  async function vapidAuth(endpoint, jwk, subject, nowSec) {
    const aud = new URL(endpoint).origin, exp = (nowSec || Math.floor(Date.now() / 1000)) + 12 * 3600;
    const h = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" }))), p = b64u(te.encode(JSON.stringify({ aud, exp, sub: subject })));
    const key = await C().subtle.importKey("jwk", Object.assign({ ext: true }, jwk, { key_ops: ["sign"] }), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    const sig = new Uint8Array(await C().subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(h + "." + p)));   // WebCrypto = r||s 64바이트(JWT ES256 그대로)
    return "vapid t=" + h + "." + p + "." + b64u(sig) + ", k=" + pubOfJwk(jwk);
  }

  async function hkdf(salt, ikm, info, len) {
    const k = await C().subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
    return new Uint8Array(await C().subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
  }

  // RFC 8291 aes128gcm 암호화. opts.salt · opts.asKeys는 시험용(정해진 값으로 결과 확인)
  async function encrypt(payload, p256dhB64, authB64, opts) {
    opts = opts || {};
    const ua = unb64u(p256dhB64), authS = unb64u(authB64);
    if (ua.length !== 65 || ua[0] !== 4) throw new Error("bad_p256dh");
    if (authS.length !== 16) throw new Error("bad_auth");
    const as = opts.asKeys || await C().subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const asPub = new Uint8Array(await C().subtle.exportKey("raw", as.publicKey));
    const uaKey = await C().subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const ecdh = new Uint8Array(await C().subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
    const ikm = await hkdf(authS, ecdh, cat(te.encode("WebPush: info\0"), ua, asPub), 32);
    const salt = opts.salt || C().getRandomValues(new Uint8Array(16));
    const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
    const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
    const body = typeof payload === "string" ? te.encode(payload) : payload;
    if (body.length > 3800) throw new Error("too_big");
    const k = await C().subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
    const ct = new Uint8Array(await C().subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, cat(body, new Uint8Array([2]))));
    const rs = new Uint8Array([0, 0, 16, 0]);   // 4096
    return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
  }

  // 한 기기로 보내기 → { status: 'sent' | 'gone' | 'fail', http }
  async function send(sub, payloadObj, o) {
    let body;
    try { body = await encrypt(JSON.stringify(payloadObj), sub.p256dh, sub.auth); } catch (e) { return { status: "fail", http: 0, why: String(e.message || e).slice(0, 20) }; }
    const headers = { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(o.ttl || 3600), Urgency: o.urgent ? "high" : "normal",
      Authorization: await vapidAuth(sub.endpoint, o.jwk, o.subject) };
    if (o.topic && /^[A-Za-z0-9_-]{1,32}$/.test(o.topic)) headers.Topic = o.topic;   // 같은 일의 다시 울림은 아직 안 받은 것을 바꿔 씀
    try {
      const r = await (o.fetch || G.fetch)(sub.endpoint, { method: "POST", headers, body });
      return { status: r.status >= 200 && r.status < 300 ? "sent" : r.status === 404 || r.status === 410 ? "gone" : "fail", http: r.status };
    } catch (e) { return { status: "fail", http: 0 }; }
  }

  G.OPS = G.OPS || {}; G.OPS.WebPush = { vapidKeys, vapidAuth, encrypt, send, b64u, unb64u, pubOfJwk };
})(typeof window !== "undefined" ? window : globalThis);
