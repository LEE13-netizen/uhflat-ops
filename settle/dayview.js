/* 정산 그날 표의 예약 줄 · 특이사항 양식(2026-12-23 Ops 11기) — 일일 정산 화면과 월 정산의 날짜 펼침이 같은 줄 · 같은 저장 길을 쓴다(원칙 4).
   예약 줄은 일일 대조 결과(SettleDaily.run problems) 그대로. 저장은 settle-store.js putIssue 하나. 예약번호는 뒤 4자리만. */
(function (G) {
  "use strict";
  // 엔진 상태 → 검수 형식 묶음 이름 · 고칠 곳(계산은 그대로, 이름만 — docs/정산-정확성-현황-검수화면-v1.md 2장)
  const KINDS = [
    ["금액 다름", "예약표 금액 · 플랫폼 수수료"],
    ["플랫폼에만 있음", "예약표에 적기 · 방 배정"],
    ["파일에 없음", "플랫폼에서 예약 · 취소 확인"],
    ["예약 정보 오류", "예약표 메모(플랫폼 · 예약번호)"],
    ["취소 반영 안 됨", "예약표에서 취소 반영"],
    ["금액 같음 · 비고 확인", "아래 근거의 비고"],
    ["예약번호 고치기", "예약표 메모의 예약번호"]];
  const kindOf = p => p.status === "예약번호 고치기" ? KINDS[6] : p.status === "값불일치" ? KINDS[0] : p.status === "시트미기재" ? KINDS[1] : p.status === "플랫폼미확인" ? KINDS[2] : /예약정보|오류/.test(p.status) ? KINDS[3] : p.status === "취소건" ? KINDS[4] : p.status === "일치" ? KINDS[5] : [p.status || "확인 필요", "아래 근거"];
  const won = n => (n == null ? "—" : Math.round(n).toLocaleString("ko-KR") + "원"), signWon = n => (n > 0 ? "+" : "") + won(n);
  // 차이 풀이에 넣는 값(예약표 − 플랫폼 파일)
  const gap = p => [kindOf(p)[0], (p.sheetAmount || 0) - (p.platformAmount || 0)];

  // 예약 한 줄. id = 줄 번호(화면 안에서 하나), notes = 이미 적은 특이사항 줄(html), src = 예약표 출처 글
  //   o.wg = 윙스 결과(올렸을 때만) — 숙박을 세 자료로 보임(결정 519)
  function probLi(p, id, o) {
    const WG = o.wg && G.SettleWings, w3 = WG ? WG.rowTxt(p, o.wg) : "";
    const A = G.SettleAudit, esc = A.esc, has = !!(o.notes || "");
    const ev = A.evidence(["칸", "예약표", "플랫폼 파일", "차이"].concat(w3 ? ["윙스"] : []), [
      ["날짜", p.date, p.date, ""], ["객실", p.roomText || "—", p.roomText || "—", ""], ["예약번호 뒤 4자리", A.last4(p.resNo), A.last4(p.resNo), ""],
      ["금액", won(p.sheetAmount), won(p.platformAmount), p.diff ? signWon(p.diff) : ""], ["판정", p.status, "", ""]].concat(w3 ? WG.evRows(p, o.wg) : []).map(x => (w3 ? x.concat(["", ""]).slice(0, 5) : x)),
      o.src + " · " + (p.channel || "채널 없음") + " 파일 · 엔진 근거: " + G.SettleDaily.maskLong(p.reason));
    return `<li data-i="${id}" class="pl-sub${p.soft ? " soft" : ""}">
        <div class="av-row"><span class="c c1">└ ${esc(p.date.slice(5).replace("-", "/"))} · ${esc(p.roomText || "—")}</span><span class="c c2">${esc(kindOf(p)[0])}</span><span class="c c3">${esc(A.last4(p.resNo))}</span>
          <span class="c why">${p.sheetAmount == null && p.platformAmount == null && w3 ? "" : `예약표 ${won(p.sheetAmount)} ↔ 파일 ${won(p.platformAmount)}`}${w3}</span><span class="c r">${p.diff == null ? '<span class="q">—</span>' : p.diff ? `<span class="x">${signWon(p.diff)}</span>` : "0"}</span><span class="c fix">고칠 곳 <b>${esc(p.fix || kindOf(p)[1])}</b></span></div>
        ${o.notes || ""}
        <div class="av-li-act"><button type="button" class="btn" data-issue="${id}">${has ? "특이사항 더 적기" : "특이사항 남기기"}</button><span class="st" id="is${id}"></span><details><summary>근거 보기(양쪽 값)</summary>${ev}</details></div>
      </li>`;
  }
  // 일일 불일치 한 건 → 저장할 특이사항(원인 기본 글 · 칸). 어느 화면에서 적어도 kind = daily(그날 일일 정산에도 보임)
  const l4 = no => String(no || "").replace(/[^A-Za-z0-9]/g, "").slice(-4) || null, int = n => (n == null ? null : Math.round(n));
  const issueOf = (p, period, runId) => ({ cause: G.SettleDaily.maskLong(p.status + " — " + p.reason).slice(0, 500),
    row: { occurred_on: p.date || period, kind: "daily", res_last4: l4(p.resNo), room: G.SettleIssues.roomKey(p.roomText) || null, amount_before: int(p.sheetAmount), amount_after: int(p.platformAmount), run_id: runId || null } });

  // [특이사항 남기기] 양식. x = { cause, row }, me = 로그인, onSaved(저장된 줄) = 목록에 더하고 다시 그리기, okText = 저장 뒤 한 줄
  function openForm(li, id, x, me, onSaved, okText) {
    if (li.querySelector("form")) return;
    const $ = k => G.document.getElementById(k), f = G.document.createElement("form");
    f.innerHTML = `<label for="c${id}">원인 (고쳐도 됩니다)</label><textarea id="c${id}" maxlength="500" required>${G.SettleAudit.esc(x.cause)}</textarea>
      <label for="a${id}">조치 (선택)</label><textarea id="a${id}" maxlength="500" placeholder="예: 예약표 금액 수정함, 플랫폼에 문의함"></textarea>
      <div class="act"><button class="btn main" type="submit">특이사항 저장</button><button class="btn" type="button" data-x>닫기</button></div>`;
    li.appendChild(f);
    f.querySelector("[data-x]").onclick = () => f.remove();
    f.onsubmit = async ev => {
      ev.preventDefault();
      const S = await G.SettleStore.ready(), out = $("is" + id);
      out.className = "saving"; out.textContent = "저장 중…";
      try {
        const row = Object.assign({}, x.row, { cause: f.querySelector("#c" + id).value.trim(), action: f.querySelector("#a" + id).value.trim() || null, run_id: S.mode === "server" ? x.row.run_id : null });
        const got = await S.api.putIssue(row);
        f.remove();   // 저장한 양식은 닫고(다시 그릴 때 되살리지 않음), 다른 줄에 열어 둔 양식은 그대로
        onSaved(Object.assign({ id: got && got.id, created_at: new Date().toISOString(), created_by: S.mode === "server" ? (me && me.uid) : "local", status: "미처리" }, row));
        const o2 = $("is" + id); if (o2) { o2.className = "saved"; o2.textContent = "✓ 특이사항 저장됨 — " + okText; }
      } catch (err) { out.className = "failed"; out.textContent = "! " + err.message + " — 고친 뒤 [저장]을 다시 누르세요"; }
    };
  }
  G.SettleDayView = { kindOf, gap, probLi, issueOf, openForm };
})(typeof window !== "undefined" ? window : globalThis);
