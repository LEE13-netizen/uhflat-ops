import sys
p,src=sys.argv[1],sys.argv[2]; s=open(src,encoding='utf-8').read()
def r(a,b,n=1):
    global s
    assert s.count(a)>=1,a[:80]; s=s.replace(a,b,n)
# 표시 글(누르는 것 아님): 급한 것 하나 진하게, 나머지 옅게
r('    const foEd = x =>','''    const V6 = window.__v603 || "";
    const v6Tags = x => { const s = x.s || {}, T = [], add = (t, k, c) => T.push([t, k, c || ""]);
      if (s.prio) add(`입실 ${s.prio.time} 우선`, 1); if (vipDoc(x.id)) add("VIP" + (vipDoc(x.id).vipOk ? " ✓" : ""), 1);
      { const w = fmWorst(openFm(x.id)); if (w) add(fmPlan(w).k === "done" ? "수리 조치함" : "수리 중", 1); }
      if (s.late && s.co) add("레이트 " + s.late.time, 3); if (x.sameDayIn && !s.prio) add("당일 입실", 3); if (s.pwGiven) add("비번 제공", 3); if ((x.rule || x.fmemo) && canRule()) add("고정 규칙", 3);
      if (s.co && !s.start && V6 !== "B") add(`퇴실 ${tAt(s.co)}${s.co.role && s.co.role !== "FO" ? "(" + OPS.deptName(s.co.role) + ")" : ""}`, 2); T.sort((a, b) => a[1] - b[1]); return T; };
    const v6Tag = x => { const T = v6Tags(x); if (!T.length) return ""; return `<span class="v6t">${T.map((t, i) => `<span class="${i === 0 && t[1] === 1 ? "hot" : ""}">${esc(t[0])}</span>`).join('<i aria-hidden="true"> · </i>')}</span>`; };
    const v6Time = x => { const s = x.s || {}, a = []; if (s.co && !s.start && V6 === "B") a.push(`퇴실 ${tAt(s.co)}${s.co.role && s.co.role !== "FO" ? "(" + OPS.deptName(s.co.role) + ")" : ""}`); const m = s.start && s.cleaned ? Math.round((s.cleaned.at - s.start.at) / 60000) : null; if (s.start) a.push("시작 " + tAt(s.start)); if (s.cleaned) a.push(`끝 ${tAt(s.cleaned)}${m != null ? `(${m}분)` : ""}`); return a.length ? `<small class="cttime">${esc(a.join(" · "))}</small>` : ""; };
    const v6St = x => `<span class="v6s">${ctStage(x)}</span>` + (V6 === "A" && !foSub ? v6Tag(x) : "") + v6Time(x);
    const v6Main = x => foC(x) ? `<button type="button" class="btn ctgo main" data-svc="foco" data-id="${esc(x.id)}">확인</button>` : foA(x) ? `<button type="button" class="btn ctgo main" data-svc="foack" data-id="${esc(x.id)}">확인</button>` : btn(x);
    const v6More = x => `<button type="button" class="btn v6m" data-svc="${st.svcEdit === x.id ? "close" : "edit"}" data-id="${esc(x.id)}" aria-expanded="${st.svcEdit === x.id}" aria-label="${esc(rLabel(x.r))} 더 보기 — 레이트 · 연장 · 우선 · 비번 제공 · 퇴실 취소"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor"><circle cx="4" cy="10" r="1.7"/><circle cx="10" cy="10" r="1.7"/><circle cx="16" cy="10" r="1.7"/></svg></button>`;
    const v6Ed = (x, need) => { const s = x.s || {}, id = esc(x.id); return `<div class="v6ed">
      ${s.co || s.done ? "" : `<div class="v6g"><b>레이트·연장</b><label class="tw"><input type="time" id="lt-${id}" value="${esc(s.late ? s.late.time : "13:00")}" aria-label="레이트 시각"></label><button type="button" class="btn sm main" data-svc="late" data-id="${id}">레이트 지정</button><button type="button" class="btn sm" data-svc="ext" data-id="${id}">연장(오늘 청소 없음)</button></div>`}
      ${s.done ? "" : `<div class="v6g"><b>우선</b><label class="tw"><input type="time" id="pt-${id}" value="${esc(s.prio ? s.prio.time : "15:00")}" aria-label="입실 시각"></label><button type="button" class="btn sm" data-svc="prio" data-id="${id}">우선 준비</button>${s.prio ? `<button type="button" class="btn sm" data-svc="unprio" data-id="${id}">우선 해제</button>` : ""}</div>`}
      <div class="v6g"><b>그 밖에</b><label class="tg"><input type="checkbox" data-svc="pw" data-id="${id}" ${s.pwGiven ? "checked" : ""}> 비번 제공</label>${s.co ? `<button type="button" class="btn sm" data-svc="unco" data-id="${id}">퇴실 완료 취소(${esc(tAt(s.co))})</button>` : ""}${s.ext ? `<button type="button" class="btn sm" data-svc="unext" data-id="${id}">연장 취소</button>` : ""}${(x.rule || x.fmemo) && canRule() ? `<button type="button" class="btn sm" data-ctmemo="${id}">고정 규칙 보기</button>` : ""}${stageMenuBtn(x, false)}${need ? "" : `<button type="button" class="btn sm v6x" data-svc="close" data-id="${id}">닫기</button>`}</div>
      ${s.co || s.done ? "" : `<p class="sub hint">연장은 예약표에 적어야 다음 날부터 연박으로 잡힙니다.</p>`}</div>`; };
    const foEd = x =>''')
r('${foOutEd(x, need)}</td></tr>`; };','${V6 ? v6Ed(x, need) : foOutEd(x, need)}</td></tr>`; };')
r('const need = foNeed(x); if (!need && st.svcEdit !== x.id) return "";\n      return `<tr','const need = foNeed(x); if (!need && st.svcEdit !== x.id) return "";\n      return `<tr')
# PC 줄
r('${ctReq(x) ? reqB(x) + ctChat(x) : ""}${xtra(x)}${memoB(x)}${axO(x) && !foSub ?','${ctReq(x) && !(V6 && foO(x)) ? reqB(x) + ctChat(x) : ""}${xtra(x)}${memoB(x)}${axO(x) && !foSub && !(V6 && foO(x)) ?')
r('</td><td>${st0(x)}</td><td class="ctwho">','</td>${V6 === "B" ? `<td class="ctm v6c">${foO(x) ? v6Tag(x) : ""}</td>` : ""}<td>${V6 && foO(x) ? v6St(x) : st0(x)}</td><td class="ctwho">')
r('<td class="ctgoc">${ctMemoOf(x)','<td class="ctgoc">${V6 && foO(x) && foSub ? v6Tag(x) : ""}${ctMemoOf(x)')
r('</span>`}${btn(x)}</td>${NT ? ntCells','</span>`}${V6 && foO(x) ? v6Main(x) + v6More(x) : btn(x)}</td>${NT ? ntCells')
r('<th>진행</th><th>담당</th><th class="ctgoh">','${V6 === "B" ? `<th class="ctm v6c">표시</th>` : ""}<th>진행</th><th>담당</th><th class="ctgoh">')
r('NC = 8 +','NC = 8 + (window.__v603 === "B" ? 1 : 0) +')
# 휴대폰: 둘째 줄 = 표시 글 + 메모 글만, 단추 줄 없음
r('${ctReq(x) || ctMemoOf(x) || xtra(x) || ntC(x) ?','${(!(V6 && foO(x)) && ctReq(x)) || ctMemoOf(x) || xtra(x) || ntC(x) ?')
r('<div class="ctsubi">${reqB(x, true)}${ctReq(x) ? ctChat(x) : ""}','<div class="ctsubi">${V6 && foO(x) ? "" : reqB(x, true) + (ctReq(x) ? ctChat(x) : "")}')
r('${axO(x) && foSub && axAct(x) ?','${axO(x) && foSub && !(V6 && foO(x)) && axAct(x) ?')
open(p,'w',encoding='utf-8').write(s)
