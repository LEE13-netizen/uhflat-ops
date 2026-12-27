/* 당일 손님 바로 입실(질문 530) 화면 그림 — 가짜 자료. 실제 앱의 스타일 파일(web/*.css)을 그대로 불러오고 칸만 그린다. 앱 코드는 바꾸지 않음 */
(function () {
  const Q = new URLSearchParams(location.search), sc = Q.get("s"), pc = Q.get("pc") === "1";
  const css = document.createElement("style"); css.textContent = `
  body{background:var(--bg)!important;color:var(--ink);font-family:var(--font-ui);margin:0;overflow:hidden}
  .wrap530{display:grid;gap:14px;padding:${pc ? "18px 22px" : "10px 10px"};${pc ? "grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);align-items:start" : ""}}
  .bar530{grid-column:1/-1;display:flex;align-items:center;gap:10px;font-size:13px;color:var(--muted)} .bar530 b{color:var(--ink);font-size:18px}
  .ccarr{border:1px solid var(--line);border-radius:14px;overflow:hidden}
  .ccarr .arr-r{padding:9px 0}.ccarr .arr-rd{justify-self:start}
  .arrnew{width:100%;min-height:48px;margin:2px 0 8px;font-size:15px}
  .ccarr .arr-no{display:flex;align-items:center;min-height:32px}.ccarr .arr-nm{display:flex;align-items:center;min-height:32px;font-size:16px}
  ${pc ? "" : `.ccarr .arr-r{grid-template-columns:auto minmax(0,1fr)!important;grid-template-areas:"no nm" "mt mt" "act act"!important}.ccarr .arr-r.has{grid-template-areas:"no nm" "mt mt" "act act" "tag tag"!important}.ccarr .arr-act{justify-content:stretch;margin-top:6px}.ccarr .arr-act .btn{min-height:44px;flex:1}.ccarr .arr-act .btn.main{flex:1.6;order:9}.ccarr .arr-ok{flex:1.6}`}
  .wl530{margin:0 0 10px;padding:9px 12px;border-radius:10px;background:var(--fill);font-size:13px;line-height:1.45;color:var(--muted)}.wl530.w{background:var(--warn-bg);color:var(--ink)}.wl530.w b{color:var(--warn)}
  .f-tag{grid-column:1/-1;display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px;padding:8px 10px;border-radius:10px;background:var(--warn-bg);color:var(--ink);font-size:13px;line-height:1.4}
  .f-tag b{color:var(--warn)}.f-tag.hot{background:var(--hot-bg)}.f-tag.hot b{color:var(--hot)}.f-tag .btn{margin-left:auto;min-height:${pc ? 36 : 44}px}
  .ccarr .arr-r{grid-template-areas:"no nm act" "mt mt act"}.ccarr .arr-r.has{grid-template-areas:"no nm act" "mt mt act" "tag tag tag"}.ccarr .arr-r.has .f-tag{grid-area:tag}
  .okline{margin:0 0 8px;padding:10px 12px;border-radius:10px;background:var(--ok-bg);font-size:14px;line-height:1.45}.okline b{color:var(--ok)}
  .sheet{background:var(--card);border:1px solid var(--line);border-radius:${pc ? "16px" : "22px 22px 0 0"};padding:16px;box-shadow:var(--shadow-float)}
  .phone .dim{position:fixed;inset:0;background:rgb(0 0 0/.55);display:flex;align-items:flex-end}.phone .dim .sheet{width:100%;box-sizing:border-box;max-height:96%;padding-bottom:20px}
  .sheet h3{margin:0 0 2px;font-size:19px}.sheet .sub{margin:0 0 8px;font-size:13px}
  .stp{display:flex;align-items:baseline;gap:8px;margin:10px 0 6px;font-weight:600;font-size:15px}.stp i{font-style:normal;display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:var(--brand);color:var(--on-brand);font-size:12px}.stp span{font-weight:400;font-size:12.5px;color:var(--muted)}
  .tyc{display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap}.tyc button,.nt button{min-height:${pc ? 36 : 44}px;padding:0 13px;border-radius:999px;border:1px solid var(--line);background:var(--fill);color:var(--ink);font:500 14px var(--font-ui)}
  .tyc .on,.nt .on{background:var(--brand);color:var(--on-brand);border-color:var(--brand)}
  .rg{display:grid;grid-template-columns:repeat(${pc ? 5 : 4},1fr);gap:8px}.rg button{min-height:56px;border-radius:10px;border:1px solid var(--line);background:var(--fill);color:var(--ink);font:600 17px/1.15 var(--font-num);font-variant-numeric:tabular-nums}
  .rg small{display:block;margin-top:3px;font:400 12px var(--font-ui);color:var(--muted)}.rg .on{background:var(--brand);color:var(--on-brand);border-color:var(--brand)}.rg .on small{color:var(--on-brand)}
  .mor{width:100%;margin-top:8px;min-height:44px;text-align:left;border:0;border-top:1px solid var(--hair);background:none;color:var(--muted);font:500 13.5px var(--font-ui)}
  .inp{width:100%;box-sizing:border-box;min-height:48px;border-radius:10px;border:1px solid var(--line);background:var(--fill);color:var(--ink);padding:0 14px;font:500 17px var(--font-ui)}
  .nt{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.nt em{font-style:normal;color:var(--muted);font-size:13.5px;margin-left:4px}
  .go{display:flex;gap:8px;margin-top:10px}.go .btn{min-height:52px;font-size:16px}.go .main{flex:1}
  .wn{margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--warn-bg);font-size:13.5px;line-height:1.45}.wn b{color:var(--warn)}
  .er{margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--hot-bg);font-size:14px;line-height:1.45}.er b{color:var(--hot)}
  .oth{padding:16px;border:1px solid var(--line);border-radius:14px}.oth h3{margin:0;font-size:18px}.oth h4{margin:16px 0 6px;font-size:13.5px;color:var(--muted);font-weight:600}.oth .sub{margin:6px 0 0;font-size:13px}
  .bt{display:flex;gap:8px}.bt .t{width:104px;padding:9px 10px;border-radius:8px;border:1px solid var(--line);background:var(--fill);font-size:12.5px;color:var(--ink)}.bt b{display:block;font-size:17px}.bt i{display:block;margin-top:3px;font-style:normal;font-size:12px;color:var(--warn)}
  .ln{margin:0;padding:10px 12px;border-radius:10px;background:var(--fill);font-size:14px;line-height:1.5}.ln span{color:var(--muted);font-size:12.5px}.ln.hot{background:var(--hot-bg)}
  .fk{position:fixed;right:10px;${pc ? "top:20px" : "top:10px"};font-size:11px;color:var(--muted);z-index:9}`;
  document.head.appendChild(css); document.body.className = pc ? "pc" : "phone"; document.body.removeAttribute("style");
  const chg = `<button class="btn sm">방 바꾸기</button>`;
  const row = (no, nm, mt, rd, cls, act, tag, hot) => `<div class="arr-r${tag ? " has" : ""}"><span class="arr-no">${no}</span><span class="arr-nm">${nm}</span><span class="arr-mt">${mt.replace(chg, "")} · <b class="arr-rd t-${cls}">${rd}</b></span><span class="arr-act">${mt.includes(chg) ? chg : ""}${act}</span>${tag ? `<div class="f-tag${hot ? " hot" : ""}">${tag}</div>` : ""}</div>`;
  const go = `<button class="btn main">입실</button><button class="btn sm">노쇼</button>`, done = t => `<span class="arr-ok">✓ 입실 ${t}</span><button class="btn sm">입실 취소</button>`;
  const base = [["본 1105", "SAMPLE, ALEX", "2박 · 부킹", "입실 가능", "ok"], ["본 1207", "가짜손님", "1박 · 아고다", "청소 · 인스펙 중", "wait"], ["신 0811", "가짜이름", "3박 · 야놀자", "입실 가능", "ok"]];
  const list = (n, left, ok, rows) => `<section class="card arrcard arrcc ccarr"><div class="arrh"><h3>금일 입실 <b>${n}</b>실 · 남음 <b>${left}</b></h3><span class="btn sm arrup">윙스 파일 올리기</span></div>
    <button class="btn main arrnew">＋ 당일 손님 입실</button>${ok || ""}<div class="arrfind"><input placeholder="호수 · 성함으로 찾기"></div><div class="arrlist">${rows}</div></section>`;
  const plain = base.map(b => row(b[0], b[1], b[2] + chg, b[3], b[4], go)).join("");
  const stp = (i, t, s) => `<div class="stp"><i>${i}</i>${t}<span>${s || ""}</span></div>`;
  const wl = n => n ? `<div class="wl530 w"><b>윙스에 배정 안 된 오늘 입실 ${n}건</b> — 그만큼 방을 남겨 두세요</div>` : `<div class="wl530">윙스 대조 전 — 배정 안 된 예약이 있는지 아직 모릅니다</div>`;
  const tiles = (on, gone) => `<div class="rg">${[["1203", "더블"], ["1204", "더블"], ["1310", "트윈"], ["1412", "더블"], ["1508", "트윈"], ["1601", "더블"], ["1609", "패밀리"], ["1702", "더블"]].filter(r => r[0] !== gone).map(r => `<button class="${r[0] === on ? "on" : ""}">${r[0]}<small>${r[1]}</small></button>`).join("")}</div>
    <button class="mor">아직 정비 중인 빈방 5실 보기 ▾</button>`;
  const types = `<div class="tyc"><button class="on">본관 8</button><button>신관 6</button><button>더블</button><button>트윈</button><button>패밀리</button></div>`;
  const form = (o = {}) => `<div class="sheet"><h3>당일 손님 입실</h3><p class="sub">예약표에 아직 없는 손님을 지금 바로 들입니다.</p>
    ${stp(1, "방", "지금 들어갈 수 있는 방만 보입니다")}${wl(o.taken ? 0 : 2)}${o.taken ? `<div class="er" style="margin:0 0 10px"><b>1203호는 방금 다른 손님이 배정된 방입니다.</b><br>다른 방을 골라 주세요. 적은 성함은 그대로 있습니다.</div>` : ""}${o.taken ? types.replace("본관 8", "본관 7") : types}${tiles(o.taken ? "" : "1203", o.taken ? "1203" : "")}
    ${stp(2, "성함")}<input class="inp" value="가짜당일">
    ${stp(3, "퇴실일")}<div class="nt"><button class="on">1박</button><button>2박</button><button>3박</button><button>날짜 고르기</button><em>12/28(월) 퇴실</em></div>
    <button class="mor">예약번호 · 플랫폼(선택) ▾</button>
    <div class="go"><button class="btn">취소</button><button class="btn main"${o.taken ? " disabled" : ""}>${o.taken ? "방을 골라 주세요" : "1203호 입실"}</button></div></div>`;
  const move = `<div class="sheet"><h3>방 바꾸기 · 1207호 → 1204호</h3><p class="sub">가짜손님 · 1박 · 12/28(월) 퇴실</p>${wl(2)}${types}${tiles("1204")}
    <div class="wn"><b>바꾼 뒤 할 일</b> — 예약표에서도 1204호로 고쳐 주세요. 고치면 표시가 저절로 없어집니다.</div>
    <div class="go"><button class="btn">방만 바꾸기</button><button class="btn main">1204호로 바꾸고 입실</button></div></div>`;
  const wait = row("본 1203", "가짜당일", "1박", "당일 손님", "ok", done("14:02"), `<span><b>예약표에 적어 주세요</b> · 1203호 12/27~12/28</span>`);
  const ok = `<div class="okline"><b>✓ 1203호 입실</b> — 모든 직원 화면에 반영됐습니다. 다음: <b style="color:var(--ink)">예약표에 1203호를 적어 주세요.</b></div>`;
  const states = wait
    + row("본 1204", "가짜손님", "1박 · 아고다", "방 바꿈", "ok", done("13:20"), `<span><b>예약표에 아직 1207호</b> · 42분 지남 → 1204호로 고쳐 주세요</span>`, 1)
    + row("본 1412", "SAMPLE, KIM", "2박", "당일 손님", "ok", done("12:51"), `<span><b>예약표는 1508호</b> — 어느 방이 맞나요? 1412호가 맞으면 예약표를 고쳐 주세요</span><button class="btn sm">예약표대로 1508호</button>`, 1)
    + row("신 0915", "가짜영문", "1박", "당일 손님", "ok", done("12:30"), `<span><b>예약표 성함이 다릅니다</b> — 예약표 0915호를 확인하세요</span><button class="btn sm">같은 손님입니다</button>`, 1);
  const others = `<section class="card oth"><h3>같은 순간 다른 직원 화면</h3><p class="sub">14:02에 [1203호 입실]을 누른 뒤</p>
    <h4>배치도(모든 부서)</h4><div class="bt"><span class="t w"><b>1203</b>입실 완료<i>예약표 전</i></span><span class="t"><b>1204</b>입실 완료<i>예약표 전</i></span><span class="t"><b>1207</b>공실<i>1204호로 옮김</i></span></div><p class="sub">성함은 지금처럼 프론트 · 관리에만. 키핑 · 시설은 호수와 상태만.</p>
    <h4>커맨드 센터 자동 기록</h4><p class="ln">입실 · 1203 · 김직원 <span>14:02</span></p>
    <h4>30분 뒤 프론트 알림</h4><p class="ln hot">⚠ 예약표에 아직 없음 · 1204 (예약표에는 1207) — 예약표에 적어 주세요 <span>13:50</span></p>
    <h4>내일 「청소 · 재실」 · 내일 청소표</h4><p class="ln">2박 손님은 재실 청소에 나옵니다. 구글 청소표에는 예약표를 고쳐야 나오므로 만들기 전에 「예약표에 없는 방 n실」을 먼저 보여 줍니다.</p></section>`;
  const wrap = b => `<div class="wrap530">${pc ? `<div class="bar530"><b>커맨드 센터</b> 금일 입실</div>` : ""}${b}</div><span class="fk">가짜 자료 · 시안</span>`;
  const over = (l, f) => pc ? wrap(l + f) : wrap(l) + `<div class="dim">${f}</div>`;
  const L0 = list(3, 3, "", plain);
  document.body.innerHTML = { list: wrap(L0 + (pc ? form() : "")), form: over(L0, form()), taken: over(L0, form({ taken: 1 })), move: over(L0, move), done: wrap(list(4, 3, ok, wait + plain)), states: wrap(list(7, 3, "", states) + (pc ? others : "")) }[sc];
})();
