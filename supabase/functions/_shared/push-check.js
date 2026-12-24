/* push-send가 받은 "보낼 내용"을 확인한다(서버 함수와 시험 tools/qa/push-kind-test.js가 같은 파일을 씀).
   2026-12-24: DB(0076 · 0084)는 종류를 'chat-deliveries' · 'chat-tasks' · 'chat-lostFound'로 보내는데, 여기 검사와 push_log(0035)의 kind 검사는
   소문자 · 숫자 · 밑줄 20자만 받아 불출 · 시설 업무 · 분실물 알림과 다시 울림이 모두 400으로 거절됐다 → 이름을 먼저 맞춘 뒤 검사한다.
   이미 맞는 이름(chat · sos · sos_warn · test)은 그대로다. */
(function (G) {
  const KIND_RE = /^[a-z][a-z0-9_]{0,19}$/, REF_RE = /^[A-Za-z0-9_:.-]{1,60}$/, URL_RE = /^(\?[A-Za-z0-9_=&.-]{1,120})?$/;   // URL = 누르면 열 주소의 ?… 부분(# 은 부서 고르기에 쓰여 쓰지 않음 — sw.js)
  const kind = v => String(v == null ? "" : v).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 20);
  // 보낼 수 있으면 { uids, kind, ref, url, tag }, 아니면 { err: 맞지 않는 칸 이름 }
  function check(b) {
    const uids = Array.isArray(b.uids) ? b.uids.map(String).filter(x => /^[0-9a-f-]{36}$/.test(x)).slice(0, 200) : [];
    const k = kind(b.kind), ref = b.ref == null ? null : String(b.ref), url = String(b.url || "");
    const err = !uids.length ? "uids" : !KIND_RE.test(k) ? "kind" : ref && !REF_RE.test(ref) ? "ref" : !URL_RE.test(url) ? "url" : "";
    if (err) return { err };
    return { uids, kind: k, ref, url, tag: b.tag || k + (ref ? "_" + ref : "") };
  }
  G.OPS = G.OPS || {}; G.OPS.PushCheck = { kind, check, KIND_RE };
  if (typeof module !== "undefined" && module.exports) module.exports = G.OPS.PushCheck;
})(typeof globalThis !== "undefined" ? globalThis : this);
