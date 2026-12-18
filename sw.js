/* 웹 푸시 서비스 워커(DB 규칙 0035 · web/push.js가 등록) — 알림을 받아 보이고, 누르면 OPS를 연다.
   - 화면 파일을 저장(캐시)하지 않는다(fetch 처리 없음) — 배포 방식(OPS_V)과 부딪히지 않게.
   - 등록 주소의 env(?env=staging)를 기억해 알림을 누르면 같은 환경으로 연다.
   - 알림 내용은 기기 밖으로 다시 보내지 않는다. "열었음"은 화면이 ?push=기록번호를 받아 서버에 1번 알린다. */
const ENV = new URL(self.location.href).searchParams.get("env") || "";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { t: "UHC OPS", b: e.data ? e.data.text() : "" }; }
  const tag = String(d.g || "ops").slice(0, 60);
  e.waitUntil(self.registration.showNotification(String(d.t || "UHC OPS").slice(0, 80), {
    body: String(d.b || "").slice(0, 160), tag, renotify: true,
    icon: "icon-192.png", badge: "icon-192.png", data: { u: d.u || "", l: d.l || 0 }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const d = e.notification.data || {}, q = new URLSearchParams(String(d.u || "").replace(/^\?/, ""));
  if (ENV) q.set("env", ENV);
  if (d.l) q.set("push", String(d.l));
  const url = new URL(self.registration.scope); url.search = q.toString();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const same = all.find(c => c.url.startsWith(self.registration.scope));
    if (same) { same.postMessage({ opsPush: 1, l: d.l || 0, u: d.u || "" }); return same.focus(); }
    return self.clients.openWindow(url.href);
  })());
});
