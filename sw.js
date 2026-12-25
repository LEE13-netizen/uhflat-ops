/* 웹 푸시 서비스 워커(DB 규칙 0035 · web/push.js가 등록) — 알림을 받아 보이고, 누르면 OPS를 연다.
   - 화면 파일을 저장(캐시)하지 않는다 — 배포 방식(OPS_V · ?v=)과 부딪히지 않게.
     fetch 처리는 페이지 열기(navigate)만 네트워크로 그대로 넘긴다(캐시 없음). 크롬 설치 조건(설치 가능한 웹앱)을 맞추기 위한 것 —
     파일 · 서버(Supabase) 요청은 건드리지 않는다. 2026-12-21 Ops 11 지시(안드로이드 크롬 홈 화면 아이콘).
   - 페이지를 열 때 web/push.js가 등록이 없으면 같은 주소 · 같은 범위로 등록한다([알림 받기]와 같은 등록 하나).
   - 등록 주소의 env(?env=staging)를 기억해 알림을 누르면 같은 환경으로 연다.
   - 알림 내용은 기기 밖으로 다시 보내지 않는다. "열었음"은 화면이 ?push=기록번호를 받아 서버에 1번 알린다. */
const ENV = new URL(self.location.href).searchParams.get("env") || "";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.mode !== "navigate") return;            // 파일 · 서버 요청은 브라우저가 평소대로(서비스 워커 안 거침)
  e.respondWith(fetch(e.request));                      // 캐시 없이 그대로 네트워크로
});
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { t: "UHC OPS", b: e.data ? e.data.text() : "" }; }
  const tag = String(d.g || "ops").slice(0, 60);
  e.waitUntil(self.registration.showNotification(String(d.t || "UHC OPS").slice(0, 80), {
    body: String(d.b || "").slice(0, 160), tag, renotify: true,
    requireInteraction: /^sos-/.test(tag), vibrate: /^sos-/.test(tag) ? [400, 150, 400, 150, 400] : undefined,   // 긴급(0103): 눌러 닫을 때까지 남김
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
    // 결정 422 ④: 운영 범위(/)의 알림이 같은 주소 아래 미리 보기 창(/next/)으로 가지 않게 뺀다
    const sc = self.registration.scope, inNext = u => !/\/next\/$/.test(sc) && u.slice(sc.length).startsWith("next/");
    const same = all.find(c => c.url.startsWith(sc) && !inNext(c.url));
    if (same) { same.postMessage({ opsPush: 1, l: d.l || 0, u: d.u || "" }); return same.focus(); }
    return self.clients.openWindow(url.href);
  })());
});
