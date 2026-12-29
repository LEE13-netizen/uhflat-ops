/* 객실 기준 정보와 날짜별 객실 상태.
   서초 예약표 → 동·호수·타입(기준 정보) + 퇴실·입실·연박·청소 유형(그날 상태)
   서초 청소표 → 객실구분과 그날 실제 청소 유형(예약표 추정보다 우선)
   이름·연락처·예약번호·코멘트는 메모리에서만 쓰고 저장하지 않는다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const CT = () => OPS.SeochoCT;
  const BNAME = { main: "본관", annex: "신관" };
  // 파일 읽기 도구: npm 원본 그대로 저장소(web/vendor)에 둔 파일 + 무결성 확인(SRI) — 주소 · 내용이 바뀌면 브라우저가 실행하지 않는다(보안 점검 C1, 2026-12-18).
  //   해시는 npm 같은 판 파일의 sha384(tools/qa/sri-test.js가 run-all에서 다시 계산해 맞춰 봄). 판을 올릴 때는 주소와 해시를 함께 바꾼다
  // 저장소에 둔 도구(web/vendor)의 주소: 이 파일(js/rooms.js) 기준 ../web/vendor/ — 어느 화면(뿌리 · settle · na)에서 불러도 같은 곳. 서버(Deno) · node 시험에서는 쓰지 않음
  const VENDOR = (typeof document !== "undefined" && document.currentScript && document.currentScript.src) ? new URL("../web/vendor/", document.currentScript.src).href : "web/vendor/";
  const LIB = {
    xlsx: ["XLSX", VENDOR + "xlsx-0.20.3.full.min.js?v=dev", "sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT"],   // 결정 305(2026-12-18): SheetJS 0.20.3(cdn.sheetjs.com 원본, Apache-2.0)을 저장소 web/vendor에 둠 — 0.18.5의 알려진 취약점(조작된 파일) 때문
    jszip: ["JSZip", VENDOR + "jszip-3.10.1.min.js?v=dev", "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG"],   // 2026-12-28: jsDelivr에서 못 받으면 숨긴 행을 못 읽어, 같은 판 원본(npm)을 저장소에 둠 — 암호 푸는 forge도
    forge: ["forge", VENDOR + "node-forge-1.4.0.min.js?v=dev", "sha384-wX64sW+w67fcBkYc40eYEvKyZMtpFujAPnxJPPMvE6fT3WDOJDZOAAny4rWgoBYq"]
  };

  function loadScript(url, sri) {
    return new Promise((ok, no) => {
      const s = document.createElement("script");
      if (sri) { s.integrity = sri; s.crossOrigin = "anonymous"; }
      s.src = url; s.onload = ok;
      s.onerror = () => no(new Error("엑셀 읽기 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주십시오."));
      document.head.appendChild(s);
    });
  }
  async function need(...names) {
    for (const n of names) if (!G[LIB[n][0]]) await loadScript(LIB[n][1], LIB[n][2]);
  }

  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const roomId = (b, no) => b + "-" + no;

  // 예약표의 본관·신관을 이미 등록된 같은 이름의 동에 연결한다(직접 만든 "본관"과 예약표 "본관"이 따로 생기지 않게)
  function bmapOf(prev) {
    const m = { main: "main", annex: "annex" };
    ((prev && prev.buildings) || []).forEach(x => { ["main", "annex"].forEach(k => { if (x.name === BNAME[k]) m[k] = x.id; }); });
    return m;
  }

  OPS.Rooms = {
    BNAME, roomId, addDays, need, bmapOf,

    // 파일 한 개를 읽어 종류를 판별한다. askPassword: 암호가 걸린 파일일 때 호출되는 함수(문자열 반환)
    async readFile(file, askPassword, opts) {
      await need("xlsx");
      let bytes = new Uint8Array(await file.arrayBuffer());
      if (OPS.isEncryptedOfficeFile && OPS.isEncryptedOfficeFile(bytes)) {
        await need("forge");
        const pw = askPassword ? await askPassword(file.name) : "";
        if (!pw) throw new Error(file.name + ": 암호가 걸린 파일입니다. 암호를 입력해 주십시오.");
        try { bytes = OPS.decryptOfficeFile(bytes, pw); }
        catch (e) { throw new Error(file.name + ": " + (/WRONG_PASSWORD/.test(e.message) ? "암호가 맞지 않습니다." : e.message)); }
      }
      const X = G.XLSX;
      const names = X.read(bytes, { type: "array", bookSheets: true }).SheetNames.map(n => String(n).trim());
      const clean = names.filter(n => /^청소표\s*\(\s*(본관|신관)\s*\)$/.test(n));
      if (clean.length) {
        const wb = X.read(bytes, { type: "array", sheets: clean, cellNF: true });
        const L = CT().learnFromCleanSheet(wb);
        return { kind: "clean", fileName: file.name, learned: L };
      }
      const yr = names.filter(n => /^\d{4}\((본관|신관)\)$/.test(n));
      if (!yr.length) throw new Error(file.name + ": 예약표(2026(본관)·2026(신관) 시트)도 청소표(청소표(본관)·청소표(신관) 시트)도 아닙니다.");
      const styles = !!(opts && opts.styles);   // [web] 관리자: 월 매출(칸 색 = 플랫폼)까지 계산
      const wb = X.read(bytes, { type: "array", sheets: yr, cellNF: true, cellStyles: styles });
      const stays = CT().readStays(wb);
      let borders = true;
      try { await need("jszip"); await CT().readMonthBorders(bytes, wb, stays); } catch (e) { borders = false; }
      // [web] 2026-12-04 숨긴 행: 올리는 사람 권한과 상관없이 항상 읽는다(파일 원문에서 줄 표시만 읽어 빠르다). 못 읽으면 전에 저장된 표시를 그대로 둔다
      let hidden = null;
      try { await need("jszip"); hidden = await this.readHidden(bytes, stays); } catch (e) { hidden = null; }
      this.dropMiss(stays);   // 결정 475: Miss = 빈방
      this.takeBlocks(stays);   // 질문 606: 못 파는 밤
      return { kind: "reservation", fileName: file.name, stays, borders, hidden, wb: styles ? wb : undefined };
    },

    // [web] 2026-12-23 대표 결정 475 = 가(원문 "475 빈방"): 예약표 칸에 "Miss"라고 적힌 밤 = 그날 못 판 빈방.
    //   전에는 묵은 밤으로 읽어 다음 날이 "퇴실·입실"이나 연박이 되고, 뒤 칸이 "연장"이면 손님 입실일이 하루 당겨졌다.
    //   → 읽은 숙박(stays)에서 Miss 칸을 지운다. 객실 상태 · 투숙 기간 · 손님 줄 · 오늘 밤 공실이 모두 이 값에서 나온다.
    //   부르는 곳 = 예약표 파일 읽기(readFile) · 예약표 연동 서버(resv-sync-core compute) 두 곳. 여러 번 불러도 같다.
    //   예외: Miss(이어진 Miss 포함) 바로 앞 칸과 바로 뒤 칸이 같은 예약번호 = 묵는 중간에 낀 것 → 지우지 않는다(지금처럼 "실제 투숙 · 빈방 확인" 표시).
    //   UHC · VIP 등 다른 표기는 그대로. 돌려주는 값: { main|annex: { drop: 지운 칸 수, keep: 남긴 칸 수 } }
    // [web] 2026-12-29 질문 606(대표 답 대기): 아무도 묵지 않지만 팔 수도 없는 밤(객실보수 등, 예약표 점유율 수식과 같은 글자). 전에는 빈방으로 읽었다.
    //   투숙 칸으로 두면 연박 · 재실 청소가 생기므로 칸에서 빼서 R.blk = [[날짜, 끝난 다음 날, 글자]]로 옮긴다. 두 번 불러도 같다.
    //   → 그날 상태 = 공실 + 표시 "예약표 표기 객실보수", 투숙 기간에는 표기(셋째 값 1). 새 저장 칸 없음. VVIP · 소유주 · 단기투숙은 사람이 묵으므로 VIP처럼 투숙 칸 그대로
    BLK_FLAG: /^예약표 표기 (객실보수|준비중|신규인수|인수완료|오픈예정|배정불가)/,
    takeBlocks(stays) {
      ["main", "annex"].forEach(src => Object.values(((stays || {})[src] || {}).rooms || {}).forEach(R => Object.keys(R.cells || {}).forEach(k => {
        const c = R.cells[k]; if (!c.txt || !this.BLK_FLAG.test("예약표 표기 " + c.txt)) return;
        (R.blk = R.blk || []).push([c.s, this.addDays(c.e, 1), c.txt]); delete R.cells[k];
      })));
    },
    dropMiss(stays) {
      const out = {}, isMiss = c => /^miss$/i.test(String((c && c.txt) || "").trim());   // 글자가 정확히 Miss인 칸만("Miss Kim" 같은 글은 지금처럼 확인 표시) — 운영 12/9~23의 Miss 칸은 모두 이 꼴
      const books = c => (c.ids || []).filter(k => k[0] === "b").concat(c.g && c.g.resNo ? ["r" + c.g.resNo] : []);
      ["main", "annex"].forEach(src => {
        const S = stays && stays[src], n = out[src] = { drop: 0, keep: 0 }; if (!S) return;
        Object.values(S.rooms).forEach(R => {
          const L = Object.keys(R.cells || {}).map(k => [k, R.cells[k]]).sort((a, b) => a[1].s.localeCompare(b[1].s));
          for (let i = 0; i < L.length; i++) {
            if (!isMiss(L[i][1])) continue;
            let j = i; while (j + 1 < L.length && isMiss(L[j + 1][1]) && L[j + 1][1].s === this.addDays(L[j][1].e, 1)) j++;
            const a = i > 0 && this.addDays(L[i - 1][1].e, 1) === L[i][1].s ? L[i - 1][1] : null, b = j + 1 < L.length && L[j + 1][1].s === this.addDays(L[j][1].e, 1) ? L[j + 1][1] : null;
            const mid = !!(a && b) && books(a).some(k => books(b).indexOf(k) >= 0);
            for (; i <= j; i++) { if (mid) n.keep++; else { delete R.cells[L[i][0]]; n.drop++; } }
            i = j;
          }
        });
      });
      return out;
    },

    // [web] 2026-12-04 예약표에서 숨긴 행(본사 사용 · 판매하지 않는 호수 등)을 읽어 stays[동].rooms[호수].hid 에 적는다.
    //   - 동마다 가장 최근 해 시트 기준(월 매출 계산과 같은 시트). 그 시트에 없는 호수는 그 호수가 있는 가장 최근 시트
    //   - 걸러 보기(필터)가 켜진 채 저장된 시트 · 객실 줄의 20% 넘게 숨겨진 시트는 "숨긴 행"으로 믿지 않는다(일시적으로 가린 줄일 수 있음) → 적용하지 않고 알린다
    //   돌려주는 값: { main|annex: { read, sheet, nos: [숨긴 호수], skip: "filter"|"many"|"" } }
    HID_MAX: 0.2,
    // 파일 원문에서 연도 시트마다 숨긴 행 번호(1부터)와 필터가 켜져 있는지를 읽는다. 못 읽으면 null
    async hiddenSheets(bytes) {
      const Z = G.JSZip; if (!Z || !bytes) return null;
      const zip = await Z.loadAsync(bytes);
      const txt = async p => { const f = zip.file(p); return f ? await f.async("string") : ""; };
      const wbx = await txt("xl/workbook.xml"), rels = await txt("xl/_rels/workbook.xml.rels");
      if (!wbx) return null;
      const relT = {};
      rels.replace(/<Relationship\b[^>]*>/g, t => { const id = (t.match(/Id="([^"]+)"/) || [])[1], tg = (t.match(/Target="([^"]+)"/) || [])[1]; if (id && tg) relT[id] = tg.replace(/^\/?xl\//, "").replace(/^\//, ""); return t; });
      const unesc = v => String(v).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
      const sheets = {};   // 시트 이름 → { rows: Set(1부터 센 숨긴 행), filter }
      for (const m of wbx.match(/<sheet\b[^>]*>/g) || []) {
        const name = unesc((m.match(/name="([^"]*)"/) || [])[1] || "").trim(), rid = (m.match(/r:id="([^"]+)"/) || [])[1];
        if (!/^\d{4}\((본관|신관)\)$/.test(name) || !rid || !relT[rid]) continue;
        const xml = await txt("xl/" + relT[rid]); if (!xml) continue;
        const rows = new Set(); const re = /<row\b([^>]*)>/g; let r;
        while ((r = re.exec(xml))) { if (/\shidden="(1|true)"/.test(r[1])) { const n = (r[1].match(/\sr="(\d+)"/) || [])[1]; if (n) rows.add(+n); } }
        sheets[name] = { rows, filter: /<filterColumn\b/.test(xml) };
      }
      return sheets;
    },
    async readHidden(bytes, stays) {
      if (!stays) return null;
      return this.hiddenFrom(await this.hiddenSheets(bytes), stays);
    },
    // [web] 2026-12-09 예약표 연동(0045): 숨긴 행 판정만 따로 — 파일 경로(hiddenSheets, 줄 번호 Set)와 연동 경로(스크립트가 보낸 줄 번호 배열)가 같은 판정을 쓴다
    hiddenFrom(sheets, stays) {
      if (!sheets || !stays) return null;
      const out = {};
      ["main", "annex"].forEach(src => {
        const S = stays[src]; if (!S) return;
        const names = Object.keys(sheets).filter(n => n.endsWith("(" + BNAME[src] + ")")).sort();
        if (!names.length) return;
        const latest = names[names.length - 1], all = Object.entries(S.rooms);
        const pick = R => (R.rows && R.rows[latest] !== undefined) ? latest : names.slice().reverse().find(n => R.rows && R.rows[n] !== undefined);
        const hidNos = all.filter(([, R]) => { const n = pick(R); return !!n && (sheets[n].rows.has ? sheets[n].rows.has(R.rows[n] + 1) : (sheets[n].rows || []).indexOf(R.rows[n] + 1) >= 0); }).map(([no]) => no);
        const skip = names.some(n => sheets[n].filter) ? "filter" : hidNos.length > all.length * this.HID_MAX ? "many" : "";
        if (!skip) { S.hidRead = true; const hs = new Set(hidNos); all.forEach(([no, R]) => { R.hid = hs.has(no); }); }
        out[src] = { read: !skip, sheet: latest, nos: hidNos.sort((a, c) => +a - +c), skip };
      });
      return out;
    },

    // 객실 기준 정보: 예약표의 호수 열 기준. 청소표의 객실구분이 있으면 타입으로 쓴다.
    masterFrom(stays, learnedMaster, prev) {
      const rooms = Object.assign({}, (prev && prev.rooms) || {});
      const buildings = ((prev && prev.buildings) || []).map(x => Object.assign({}, x));
      const bm = bmapOf(prev);
      ["main", "annex"].forEach(src => {
        const S = stays && stays[src];
        if (!S) return;
        const b = bm[src];
        if (!buildings.some(x => x.id === b)) buildings.push({ id: b, name: BNAME[src] });
        Object.entries(S.rooms).forEach(([no, R]) => {
          const lm = (learnedMaster && learnedMaster[src] && learnedMaster[src][no]) || {};
          const id = roomId(b, no);
          const hid = S.hidRead ? !!R.hid : !!(rooms[id] && rooms[id].hid);   // [web] 2026-12-04 숨긴 행 표시(못 읽은 날은 전 값 유지). 호수는 지우지 않는다 — 화면에서만 거른다
          rooms[id] = {
            b, building: BNAME[src], no,
            dong: lm.dong || R.dong || "",
            type: lm.label || (rooms[id] && rooms[id].type) || R.label || "",
            sheetType: R.label || ""
          };
          if (hid) rooms[id].hid = true;
        });
      });
      return { buildings, rooms };
    },

    // 날짜 T의 객실 상태: 서초 청소표 생성 로직(generate)을 그대로 쓰고, 전날 밤 비어 있던 방은 입실·공실로 채운다.
    // [web] history: 올려 둔 과거 청소표 { 날짜: { main|annex: { 호수: "전체재실"|"재실청소"… } } } — 전체 청소 날짜의 기준점
    // [web] 2026-12-04 breaks: 프론트가 "실제 퇴실"로 확정한 칸 { 객실 id: [그 칸이 시작한 날짜…] } — 그 칸은 앞 예약과 잇지 않는다(예약표를 다시 올려도 확정 유지)
    dayFrom(stays, T, learnedMaster, bm, history, breaks) {
      bm = bm || { main: "main", annex: "annex" };
      const cut = new Set();
      if (breaks) ["main", "annex"].forEach(src => { const S = stays && stays[src]; if (!S) return; Object.entries(S.rooms).forEach(([no, R]) => {
        (breaks[roomId(bm[src], no)] || []).forEach(d => { const c = Object.values(R.cells || {}).find(x => x.s === d); if (c) { c.brk = true; if (d === T) cut.add(roomId(bm[src], no)); } });
      }); });
      const g = CT().generate(stays, T, history || {}, learnedMaster || { main: {}, annex: {} }, {});
      const out = {};
      ["main", "annex"].forEach(src => {
        const b = bm[src];
        (g[src] || []).forEach(r => {
          const flags = (r.flags || []).concat(r.risk || []).filter(f => !/객실구분 미확인|청소표 없음/.test(f)).slice(0, 3);
          out[roomId(b, r.room)] = { stay: r.state || "연박", clean: r.kind || "", sameDayIn: r.state === "퇴실·입실", flags };   // [web] today="당일"은 오늘 퇴실 표시라 당일 입실 판단에 쓰지 않는다
          if (typeof r.day === "number") out[roomId(b, r.room)].day = r.day;   // [web] 체크인 후 며칠째(7일 점검용)
          if (r.nameDiff) out[roomId(b, r.room)].ask = 1;   // [web] 2026-12-04 성함이 다른 연박 = 확인 필요(확정 전에는 정비 목록에 올리지 않는다)
          if (cut.has(roomId(b, r.room))) out[roomId(b, r.room)].cut = 1;   // [web] 확정("실제 퇴실")으로 끊어 읽은 방 — "연박 맞음"으로 바꾸면 화면에서 되돌린다
        });
        const S = stays && stays[src];
        if (!S) return;
        Object.entries(S.rooms).forEach(([no, R]) => {
          const id = roomId(b, no), bk = (R.blk || []).find(x => x[0] <= T && T < x[1]), bf = bk ? ["예약표 표기 " + bk[2]] : [];
          if (out[id]) { if (bk) out[id].flags = bf.concat(out[id].flags).slice(0, 3); return; }   // 오늘 나가고 그 밤부터 못 파는 방
          const c = R.cells[T];
          out[id] = c ? { stay: "입실", clean: "", flags: c.txt ? ["예약표 표기 " + c.txt] : [] } : { stay: "공실", clean: "", flags: bf };
        });
      });
      return out;
    },

    // [web] 2026-12-07 ERR-029 예약표를 반영하기 전에 "오늘" 객실 상태가 얼마나 바뀌는지 센다. 화면 확인 창과 (7단계) 자동 반영이 같은 함수를 쓴다.
    //   재실 = 연박, 퇴실 = 퇴실 + 퇴실·입실, 입실 = 입실 + 퇴실·입실
    //   big = 재실 또는 퇴실이 5실 이상 · 30% 이상 줄 때(지금 상태가 하나도 없으면 false)
    //   lost = busy(오늘 진행 기록이 있는 객실 id) 가운데 지금은 재실 · 퇴실인데 새 상태에서는 아닌 객실
    dayDiff(prev, next, busy) {
      const cnt = R => { const c = { stay: 0, out: 0, inn: 0 }; Object.values(R || {}).forEach(x => { const v = x && x.stay; if (v === "연박") c.stay++; if (v === "퇴실" || v === "퇴실·입실") c.out++; if (v === "입실" || v === "퇴실·입실") c.inn++; }); return c; };
      const a = cnt(prev), b = cnt(next), drop = k => a[k] - b[k] >= 5 && b[k] <= a[k] * 0.7;
      const live = x => !!x && (x.stay === "연박" || x.stay === "퇴실" || x.stay === "퇴실·입실");
      const lost = (busy || []).filter(id => live((prev || {})[id]) && !live((next || {})[id]));
      return { before: a, after: b, lost, big: drop("stay") || drop("out") };
    },

    // 객실별 투숙 기간(입실일~퇴실일). 이름·채널·코멘트는 넣지 않는다.
    // 예약표 칸이 월초에 나뉘어 있어도 서초 규칙(stayStart/stayEnd)으로 한 숙박으로 잇는다.
    // from~to: 저장할 범위(퇴실일이 from 이후이고 입실일이 to 이전인 숙박만)
    spansFrom(stays, bm, from, to) {
      bm = bm || { main: "main", annex: "annex" };
      const out = {};
      ["main", "annex"].forEach(src => {
        const S = stays && stays[src];
        if (!S) return;
        Object.entries(S.rooms).forEach(([no, R]) => {
          const seen = new Set(), list = [];
          Object.values(R.cells || {}).sort((a, b) => a.s.localeCompare(b.s)).forEach(c => {
            const st0 = CT().stayStart(R, c), end = CT().stayEnd(R, c), co = this.addDays(end, 1);
            const k = st0 + "|" + co;
            if (seen.has(k) || co < from || st0 > to) return;
            seen.add(k);
            list.push(c.txt ? [st0, co, 1] : [st0, co]);   // 1 = 예약이 아니라 표기만 있는 칸(UHC·VIP 등, 결정 475 뒤 Miss는 빈방이라 없음)
          });
          // [web] 표기 칸(UHC·Miss 등)은 이어진 날마다 기간이 하나씩 생겨 겹친다(실데이터: 한 객실 188건) → 겹치거나 맞닿은 것을 하나로 합친다
          const res = list.filter(x => x.length === 2), mk = list.filter(x => x.length === 3).sort((a, c) => a[0].localeCompare(c[0]) || a[1].localeCompare(c[1]));
          (R.blk || []).forEach(x => { if (x[1] >= from && x[0] <= to) mk.push([x[0], x[1], 1]); }); if (R.blk) mk.sort((a, c) => a[0].localeCompare(c[0]) || a[1].localeCompare(c[1]));
          const merged = [];
          mk.forEach(x => { const l = merged[merged.length - 1]; if (l && x[0] <= l[1]) { if (x[1] > l[1]) l[1] = x[1]; } else merged.push(x.slice()); });
          const all = res.concat(merged).sort((a, c) => a[0].localeCompare(c[0]));
          if (all.length) out[roomId(bm[src], no)] = all;
        });
      });
      return out;
    },

    // [web] 2026-12-29 결정 596(0118): 청소표 메모 글을 저장 · 보이기 전에 다듬는 곳(한 곳). 카드 · 전화(8자리부터) · 이메일 · 비번 꼴을 가리고 1,000자까지. 손님 이름은 가려낼 수 없다
    //   호수 둘("1901 1902") · 시간 + 호수("13-21 1208")는 전화가 아니다: 띄어 쓴 토막이 모두 청소표에 있는 호수(rooms) · 시간 범위 · 호수 뒤 수량이면 그대로. 010 · 국가번호 · 하이픈 번호는 가림
    SHEET_MEMO_MAX: 1000,
    maskTel(v, rooms) {
      const has = n => !!rooms && (rooms.has ? rooms.has(n) : rooms.includes(n));
      return String(v).replace(/\+?\d[\d\- ().]{6,}\d/g, m => { if (m.replace(/\D/g, "").length < 8) return m; let n = 0;
        // 시각 범위("1130-1400" · "11.30-13.00" · "1030 - 1230" · "10-1630")는 앞 < 뒤이고 시 24 · 분 59까지일 때만 시간으로 본다. 앞뒤에 숫자 · 하이픈이 더 붙으면 전화
        const min = (h, x) => +h > 24 || +(x || 0) > 59 ? -1 : +h * 60 + +(x || 0);
        const w = m.replace(/(?<![\d+.\-]|\d ?- ?)(\d{1,2})(?:\.?(\d{2}))?\s*-\s*(\d{1,2})(?:\.?(\d{2}))?(?![\d.]|\s*-)/g, (x, a, b, c, d) => { const p = min(a, b), q = min(c, d); if (p < 0 || p >= q) return x; n++; return " T "; });
        const fine = w.trim().split(/ +/).every(t => t === "T" || /^\d{3,4}$/.test(t) && has(t) ? ++n : /^\d{1,2}-\d{1,2}$/.test(t) || (n > 0 && /^[1-9]\d?$/.test(t))); return fine && n ? m : "(연락처)"; });
    },
    sheetMemo(v, rooms) {
      const END = "\n… (뒤는 청소표에서)";
      const t = this.maskTel(String(v == null ? "" : v).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, " "), rooms)
        .replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g, "(이메일)")
        .replace(/(비밀번호|비번|도어락|패스워드|password|passcode|pw|(?:door|room)\s*code|출입\s*코드|도어\s*코드)(\s*(?:은|는)?\s*[:：=]?\s*)[0-9*#]{3,}/gi, "$1$2[가림]")
        .replace(/(\d{3,4}\s*호\s*[:：]\s*)\d{4,6}(?!\d)/g, "$1[가림]").replace(/(^|[^\d])\d{4,6}\*/g, "$1[가림]")
        .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      const A = Array.from(t); if (t.length <= this.SHEET_MEMO_MAX) return t;
      let o = ""; for (const c of A) { if (o.length + c.length > this.SHEET_MEMO_MAX - END.length) break; o += c; } return o.trimEnd() + END;
    },

    // 청소표: 그날 실제 청소 유형
    cleanFrom(learned, bm) {
      bm = bm || { main: "main", annex: "annex" };
      const date = learned.date.main || learned.date.annex || "";
      const out = {};
      ["main", "annex"].forEach(src => Object.entries(learned.kinds[src] || {}).forEach(([no, k]) => { out[roomId(bm[src], no)] = k; }));
      // [web] 담당(룸메이드) — 청소표 담당 칸
      const assign = {};
      ["main", "annex"].forEach(src => Object.entries((learned.assign || {})[src] || {}).forEach(([no, n]) => { assign[roomId(bm[src], no)] = n; }));
      // [web] 재실 요청 시간 — 청소표 메모/비고
      const requests = {};
      ["main", "annex"].forEach(src => Object.entries((learned.requests || {})[src] || {}).forEach(([no, q]) => { requests[roomId(bm[src], no)] = q; }));
      // [web] 2026-12-09 대표 결정 115 = 가: 청소표 객실구분을 시트 글자 그대로(그날 문서 cleanType) — 표 타입 칸 · 완료 기록 · 청소 정산이 이 값을 먼저 쓴다
      const types = {};
      ["main", "annex"].forEach(src => Object.entries((learned.master || {})[src] || {}).forEach(([no, m]) => { if (m && m.label && learned.kinds[src] && learned.kinds[src][no]) types[roomId(bm[src], no)] = String(m.label).slice(0, 40); }));
      // [web] 2026-12-18 결정 194 = 가(0060): 청소표 메모 칸에 글이 있는 방 = 1 · 2026-12-29 결정 596(0118): 가린 글 = memoTxt(서버 연동만 저장)
      const memoFlag = {}, memoTxt = {}, nos = new Set([].concat(...["main", "annex"].map(b => Object.keys(learned.kinds[b] || {}).concat(Object.keys((learned.master || {})[b] || {})))));
      ["main", "annex"].forEach(src => Object.entries((learned.memo || {})[src] || {}).forEach(([no, v]) => { const id = roomId(bm[src], no), t = this.sheetMemo(v, nos); memoFlag[id] = 1; if (t) memoTxt[id] = t; }));
      return { date, kinds: out, assign, requests, types, memoFlag, memoTxt, master: learned.master };
    },

    // [web] 2026-12-08 0028 예약자 정보: 예약표 칸 메모 → 예약 한 건(객실 · 입실일 · 퇴실일)마다 {name, resNo, phones}.
    //   기간 [from, to]에 걸친 예약만(지금 묵는 손님 · 곧 올 손님). 표기 칸(UHC·Miss 등)은 뺀다. 결과는 OPS.Guest.putMany로만 보낸다
    guestRows(stays, bm, from, to) {
      bm = bm || { main: "main", annex: "annex" };
      const by = new Map();
      ["main", "annex"].forEach(src => {
        const S = stays && stays[src]; if (!S) return;
        Object.entries(S.rooms).forEach(([no, R]) => Object.values(R.cells || {}).forEach(c => {
          if (c.txt || !(c._cm || c.g)) return;   // [web] 2026-12-09 0045: 연동 경로는 메모 원문 대신 스크립트가 꺼낸 결과(c.g)만 온다
          const ci = CT().stayStart(R, c), co = this.addDays(CT().stayEnd(R, c), 1);
          if (co < from || ci > to) return;
          const g = c.g || CT().guestOf(c._cm); if (!g.name && !g.resNo && !g.phones.length && !g.msg) return;
          const room = roomId(bm[src], no), k = room + "|" + ci;
          const o = by.get(k) || { room, ci, out: co, name: "", resNo: "", phones: [], platform: "", hasMsg: false, msg: null };
          if (co > o.out) o.out = co;
          if (!o.name) o.name = g.name; if (!o.resNo) o.resNo = g.resNo;
          if (!o.platform && c.ch) o.platform = String(c.ch).slice(0, 40);   // [web] 2026-12-12 플랫폼(예약표 채널 글자 — 0050 칸, 지금까지 보내지 않아 0건이었음)
          g.phones.forEach(n => { if (o.phones.length < 2 && o.phones.indexOf(n) < 0) o.phones.push(n); });
          // [web] 2026-12-18 0062(결정 211): 연동 경로(c.g)에 msg 칸이 있으면(없음 = null 포함) 그 숙박의 메신저 아이디로 보냄 — 서버가 그대로 맞춤(사라지면 비움). 파일 올리기는 보내지 않음
          if (c.g && Object.prototype.hasOwnProperty.call(c.g, "msg")) { o.hasMsg = true; if (!o.msg && c.g.msg) o.msg = { id: c.g.msg.id, kind: c.g.msg.kind }; }
          by.set(k, o);
        }));
      });
      return [...by.values()].map(o => { const r = { room: o.room, ci: o.ci, out: o.out, phones: o.phones }; if (o.name) r.name = o.name; if (o.resNo) r.resNo = o.resNo; if (o.platform) r.platform = o.platform; if (o.hasMsg) r.msg = o.msg; return r; });
    },
    // 2026-12-14 결정 238: 예약표에서 읽은 모든 숙박의 (방, 입실일) — 손님 정보가 없는 칸도 넣는다(guestRows와 같은 범위 · 같은 방 번호).
    //   서버(guest_put_sync p_seen)가 이 목록에 없는 줄을 '사라짐'으로 표시한다. 값(이름 · 번호)은 없음.
    stayKeys(stays, bm, from, to) {
      bm = bm || { main: "main", annex: "annex" };
      const seen = new Set();
      ["main", "annex"].forEach(src => {
        const S = stays && stays[src]; if (!S) return;
        Object.entries(S.rooms).forEach(([no, R]) => Object.values(R.cells || {}).forEach(c => {
          if (c.txt) return;
          const ci = CT().stayStart(R, c), co = this.addDays(CT().stayEnd(R, c), 1);
          if (co < from || ci > to) return;
          seen.add(roomId(bm[src], no) + "|" + ci);
        }));
      });
      return [...seen].map(k => { const i = k.lastIndexOf("|"); return [k.slice(0, i), k.slice(i + 1)]; });
    },
    // 청소표 연락처 칸 → 그날 묵는 예약(spans = stayIndex.rooms 형식 { 객실: [[입실, 퇴실], ...] })에 붙인다. 번호 모양만(메신저 아이디는 버림)
    guestFromClean(learned, bm, spans) {
      bm = bm || { main: "main", annex: "annex" };
      const date = (learned && (learned.date.main || learned.date.annex)) || "", out = [];
      if (!date || !learned.contact) return out;
      ["main", "annex"].forEach(src => Object.entries(learned.contact[src] || {}).forEach(([no, x]) => {
        const n = String((x && x.id) || "").replace(/[^0-9+]/g, "");
        if (!/^(0|\+)[0-9]{7,15}$/.test(n)) return;
        const room = roomId(bm[src], no), sp = ((spans || {})[room] || []).find(z => z.length === 2 && z[0] <= date && date < z[1]);
        if (sp) out.push({ room, ci: sp[0], out: sp[1], phones: [n] });
      }));
      return out;
    },

    // 업무의 객실 표기를 객실 기준 정보에 맞춘다. 번호가 두 동에 다 있으면 동을 알아야 한다.
    resolve(task, master) {
      if (!master || !master.rooms) return null;
      if (task.roomId && master.rooms[task.roomId]) return task.roomId;
      const no = String(task.room || "").replace(/호$/, "").trim();
      if (!/^\d{3,4}$/.test(no)) return null;
      const n = String(+no);
      if (task.building) { const id = roomId(task.building, n); return master.rooms[id] ? id : null; }
      const hits = Object.keys(master.rooms).filter(id => master.rooms[id].no === n);
      return hits.length === 1 ? hits[0] : null;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
