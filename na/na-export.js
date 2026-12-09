/* [OPS] 2026-12-08 야간 검수(na/) 폐지 2단계 "남은 기록 내보내기"(docs/야간검수-폐지-이관표.md 2장, 대표 답 12-08 "4~8가")
   - 이 기기(브라우저)에 남은 나이트 오딧 자료를 지우기 전에 파일로 받는다. 기록이 하나도 사라지면 안 된다.
   - 파일 1개(uhc-na-leftover) — 브라우저가 한 번에 두 파일 내려받기를 막는 경우가 있어 하나로 묶는다
     · data: 이관표 2장의 저장 자리 전부(예약 오류 · 컴플레인 · 정산 확인 · 기입자 · 변경 이력 · 월 총정리 · 월 마감 · 통계 · 청소 정산 · 청소표 · 예약표 합계 캐시) 원문.
       화면 설정(사이드바 · 테마 등)은 넣지 않는다. 개인정보가 있을 수 있으므로 저장소 · 공유 폴더에 두지 않는다(화면에 안내).
     · ops: 예약 오류 · 컴플레인 전부를 기존 "OPS로 자료 전달"과 같은 모양(uhc-staff-export)으로.
       OPS 야간 기록 "나이트 오딧 파일 올리기"가 이 파일을 그대로 받는다(js/naudit.js parse가 ops만 읽고, 가린 뒤 저장 — data 원문은 서버에 가지 않음).
       같은 기록 = 기기 번호 + 고유번호라 이미 보낸 것은 겹치지 않는다.
   - 관리자용 · 직원용 둘 다. 서버에 아무것도 쓰지 않고, 이 기기 자료도 지우지 않는다(지우기는 OPS에 올린 뒤 따로).
   - 계산(collect)은 화면과 분리해 시험한다(tools/qa/ui-na-export.js). */
(function (G) {
  "use strict";
  // 기존 직원용 "OPS로 자료 전달"(na/index.html XFER_COLS)과 같은 칸
  const XFER_COLS = {
    reservationErrors: ["type", "date", "platform", "room", "content", "amount", "impactDir", "amountBefore", "amountAfter", "status", "remark", "errorBy", "createdAt", "createdBy", "updatedAt", "updatedBy"],
    nightComplaints: ["date", "time", "room", "category", "type", "severity", "followUp", "followUpDone", "content", "action", "handler", "status", "note", "createdAt", "createdBy", "updatedAt", "updatedBy"]
  };
  // 이관표 2장 "기기에 저장된 자료" — 보관 파일에 넣는 자리(앞부분이 같으면 모두)
  const KEEP_PREFIX = ["uhcLocalDb:v1:", "uhcSeochoLongNights"];
  const KEEP_EXACT = ["uhcSeochoClean.v1", "uhcSeochoCT.v1", "uhcSeochoSheetSum.v1", "confirmTomb:v1"];
  const keep = k => KEEP_EXACT.indexOf(k) >= 0 || KEEP_PREFIX.some(p => k.indexOf(p) === 0);
  const pad = n => String(n).padStart(2, "0");
  const kst = ms => { const d = new Date(ms + 9 * 36e5); return { ymd: d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()), hm: pad(d.getUTCHours()) + pad(d.getUTCMinutes()) }; };

  function deviceId(ls) {
    try {
      let v = ls.getItem("uhcDeviceId");
      if (!v) { v = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); ls.setItem("uhcDeviceId", v); }   // 직원용과 같은 방식 · 같은 자리
      return v;
    } catch (e) { return "d-unknown"; }
  }
  function readMap(ls, key) { try { const o = JSON.parse(ls.getItem(key) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }

  // ls = localStorage(또는 같은 모양), now = 시각(ms). 파일 내용 2개와 건수를 돌려준다(내려받기는 run이 한다)
  function collect(ls, now, edition) {
    const keys = [];
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && keep(k)) keys.push(k); }
    keys.sort();
    const data = {};
    keys.forEach(k => { const raw = ls.getItem(k); try { data[k] = JSON.parse(raw); } catch (e) { data[k] = raw; } });
    const device = deviceId(ls);
    const records = {};
    Object.keys(XFER_COLS).forEach(col => {
      const m = readMap(ls, "uhcLocalDb:v1:" + col);
      records[col] = Object.keys(m).sort().map(id => { const x = m[id] || {}, o = { localId: id }; XFER_COLS[col].forEach(f => { if (x[f] !== undefined) o[f] = x[f]; }); return o; });
    });
    const sizes = {};
    keys.forEach(k => { const v = data[k]; sizes[k] = v && typeof v === "object" ? (Array.isArray(v) ? v.length : Object.keys(v).length) : 1; });
    const n = records.reservationErrors.length + records.nightComplaints.length;
    const staff = { kind: "uhc-staff-export", v: 1, device, by: "남은 기록 내보내기", exportedAt: now, shiftDate: kst(now - 12 * 36e5).ymd, noIssue: !n, build: "na-leftover-1", leftover: true, records };
    const archive = { kind: "uhc-na-leftover", v: 1, device, edition: edition || "", exportedAt: now, keys: sizes, data, ops: staff };
    return { archive, staff, counts: { keys: keys.length, re: records.reservationErrors.length, cp: records.nightComplaints.length } };
  }

  function download(name, obj) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // 내보낸 기록(체크표용): 이 기기에 "언제 · 어느 기기 · 몇 건"을 남겨 화면에 계속 보인다(보관 파일에는 넣지 않는 자리)
  const DONE_KEY = "uhcNaLeftoverDone";
  const lastDone = () => { try { const o = JSON.parse(G.localStorage.getItem(DONE_KEY) || "null"); return o && o.at ? o : null; } catch (e) { return null; } };
  function doneText(o) { const t = kst(o.at); return `이 기기 내보냄: ${t.ymd} ${t.hm.slice(0, 2)}:${t.hm.slice(2)} · 기기 …${String(o.device).slice(-6)} · 예약오류 ${o.re}건 · 컴플레인 ${o.cp}건 · 저장 자리 ${o.keys}곳`; }

  function run() {
    const now = Date.now(), ed = (G.UHC_EDITION || (document.body.className.match(/edition-(\w+)/) || [])[1] || "");
    const r = collect(G.localStorage, now, ed), t = kst(now), stamp = t.ymd.replace(/-/g, "") + "-" + t.hm, dev = String(r.archive.device).slice(-6);
    download(`UHC_나이트오딧_남은기록_${dev}_${stamp}.json`, r.archive);
    try { G.localStorage.setItem(DONE_KEY, JSON.stringify({ at: now, device: r.archive.device, re: r.counts.re, cp: r.counts.cp, keys: r.counts.keys })); } catch (e) {}
    return r;
  }

  // 화면: 맨 위 띠 하나(관리자용 · 직원용 둘 다). 다음 할 일 ① 내보내기 → ② OPS에 올리기 → ③ 받은 파일 지우기
  function mount() {
    const at = document.getElementById("viewSplash") || document.getElementById("appMain"); if (!at || document.getElementById("naLeftBar")) return;   // 첫 화면 · 메뉴 화면 모두 위에 보이게
    const bar = document.createElement("div"); bar.className = "staff-banner"; bar.id = "naLeftBar";
    bar.innerHTML = '<span><b>야간 검수는 곧 OPS로 옮겨집니다</b> — 이 기기에 남은 기록을 먼저 파일로 받아 두세요. 다음 할 일: <b>① [남은 기록 내보내기]</b> → ② 받은 파일을 OPS(메뉴 → 야간 기록 → 나이트 오딧 파일 올리기)에 올리기 → ③ 받은 파일 지우기<br>' +
      '<b id="naLeftWarn">받은 파일에는 손님 · 직원 정보가 있을 수 있습니다. OPS에 올린 뒤 이 기기에서 지우세요 · 공유 폴더 · 카톡에 두지 마세요.</b> 야간 검수 화면의 기록은 지우지 않습니다(내보내기만).</span>' +
      '<button type="button" id="naLeftBtn">남은 기록 내보내기</button><span id="naLeftDone"></span><span id="naLeftMsg" role="status"></span>';
    at.parentNode.insertBefore(bar, at);
    const showDone = () => { const o = lastDone(); G.document.getElementById("naLeftDone").textContent = o ? doneText(o) : "이 기기: 아직 내보내지 않음"; };
    showDone();
    bar.querySelector("#naLeftBtn").addEventListener("click", () => {
      let r; try { r = run(); } catch (e) { G.document.getElementById("naLeftMsg").textContent = "만들지 못했습니다 — " + (e && e.message || e); return; }
      showDone();
      G.document.getElementById("naLeftMsg").textContent = `파일 1개를 만들었습니다(저장 자리 ${r.counts.keys}곳 · 예약오류 ${r.counts.re}건 · 컴플레인 ${r.counts.cp}건). 이 기기의 자료는 지우지 않았습니다.`;
    });
  }

  G.NAExport = { collect, run, mount, KEEP_EXACT, KEEP_PREFIX };
  if (G.document) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount(); }
})(typeof window !== "undefined" ? window : globalThis);
