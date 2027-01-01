/* 정산 화면(settle/) 저장 창구 — 정산 재설계 ⑤ (docs/정산엔진-재설계.md 4장, DB 규칙 0033)
   - 화면 코드는 Supabase를 직접 부르지 않고 이 파일만 쓴다(DEVELOPMENT.md "저장은 창구로만").
   - OPS와 같은 창의 로그인(sessionStorage "ops-auth-<환경>")을 그대로 쓴다. 새 로그인을 만들지 않는다.
   - 등급(결과 · 상세 · 관리)은 서버 프로필로 정하고, 서버 규칙(0033 RLS)이 마지막 관문이다.
   - 로그인이 없으면: 시험(로컬 주소)은 이 기기 저장(가짜 서버), 운영 주소는 막고 "OPS에서 다시 여세요".
   - 원본 파일은 저장하지 않는다. 지문(해시 · 이름 · 행 수 · 합계)과 결과 요약 · 특이사항만(대표 결정 ①). */
(function (G) {
  // 키핑 부서장에게 「청소 · 세탁 정산」 열기(0042 · 0046 서버 규칙 뒤 true, js/app.js HK_SETTLE_OPEN과 함께 — 설계 docs/키핑정산-더티룸-설계.md 2-4)
  //   시험판(로컬 주소)에서만 ?hkopen=1 로 미리 열어 볼 수 있다(화면 시험용 — 운영 주소에서는 무시)
  const HK_OPEN = false || (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && new URLSearchParams(location.search).get("hkopen") === "1");
  "use strict";
  const LIB = "../web/vendor/supabase-js-2.45.4.umd.js?v=dev", LIB_SRI = "sha384-0w2KAL2YHP6wKOkUDzkCDGgVvfmHnj02DHeQ6XcHOgTfFsGyonKOpShMH1x6nk9o";   // OPS index.html과 같은 파일(저장소, 2026-12-28) · 무결성 확인(보안 점검 C1)
  const isLocalHost = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const loadJs = (src, sri) => new Promise((ok, no) => { const s = document.createElement("script"), bad = () => { s.remove(); no(new Error("TOOL")); }; if (sri) { s.integrity = sri; s.crossOrigin = "anonymous"; } s.src = src; s.onload = ok; s.onerror = bad; document.head.appendChild(s); setTimeout(bad, 15000); });   // 화면을 막지 않고 도구를 받음. 15초 안에 안 오면 실패
  const hex = buf => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  async function sha256(bytes) {
    if (G.crypto && G.crypto.subtle) return hex(await G.crypto.subtle.digest("SHA-256", bytes));
    throw new Error("이 브라우저는 파일 지문(SHA-256)을 만들 수 없습니다.");
  }

  // 서버 거절 → 한국어(디자인 기준 5-8: 무엇이 · 왜 · 지금 할 일)
  function korErr(e) {
    const m = String((e && e.message) || e || ""), code = e && e.code;
    let msg;
    if (code === "40001" || /먼저 고쳤습니다/.test(m)) msg = "다른 직원이 먼저 고쳤습니다. 새로 불러온 뒤 다시 고쳐 주세요.";
    else if (code === "42501" || /row-level security|permission denied/i.test(m)) msg = /마감/.test(m) ? m : "이 일은 권한이 있는 직원만 할 수 있습니다.";
    else if (/단가 판|settle_config_value|업체 이름/.test(m)) msg = "단가 · 업체 이름 형식이 맞지 않습니다(적용 시작일 · 단가 숫자 · 업체 이름 40자 이내).";
    else if (code === "22023" || /긴 숫자/.test(m)) msg = "특이사항 글에 예약번호 전체 · 전화번호 같은 긴 숫자를 적을 수 없습니다(예약번호는 뒤 4자리 칸에).";
    else if (/Failed to fetch|NetworkError|network/i.test(m)) msg = "저장하지 못했습니다 — 인터넷 연결을 확인한 뒤 [다시 보내기]를 눌러 주세요.";
    else msg = "저장하지 못했습니다 — " + m;
    const err = new Error(msg); err.code = code || "settle_error"; err.retry = /Failed to fetch|NetworkError|network/i.test(m); return err;
  }

  // ---------- 서버(0033 표) ----------
  function serverApi(sb, me) {
    const T = (t) => sb.from(t);
    return {
      mode: "server",
      async fileSeen(kind, h) {
        const { data, error } = await T("settle_files").select("name, rows, total, uploaded_by, uploaded_at").eq("kind", kind).eq("sha256", h).maybeSingle();
        if (error) throw korErr(error); return data || null;
      },
      async putFile(f) {
        const { error } = await T("settle_files").insert({ branch_id: me.branch, kind: f.kind, sha256: f.sha256, name: f.name.slice(0, 200), rows: f.rows | 0, total: f.total == null ? null : Math.round(f.total) });
        if (error && error.code !== "23505") throw korErr(error);   // 같은 지문은 이미 있음 = 괜찮다(멱등)
      },
      async findRun(kind, period, key) {
        const { data, error } = await T("settle_runs").select("id, status, created_at, created_by, engine_ver").eq("kind", kind).eq("period", period).eq("files_key", key).maybeSingle();
        if (error) throw korErr(error); if (!data) return null;
        const r = await T("settle_results").select("*").eq("run_id", data.id);
        if (r.error) throw korErr(r.error);
        return Object.assign({}, data, { results: r.data || [] });
      },
      async putRun(run, results) {
        const { data, error } = await T("settle_runs").insert({ branch_id: me.branch, kind: run.kind, period: run.period, files_key: run.files_key, engine_ver: run.engine_ver, status: run.status }).select("id").single();
        let id = data && data.id, dup = false;
        if (error) {
          if (error.code !== "23505") throw korErr(error);
          // 같은 실행이 이미 있음(멱등). 지난번에 요약만 못 남겼다면 이어서 남긴다(내가 만든 실행만 서버가 허락).
          const ex = await this.findRun(run.kind, run.period, run.files_key);
          if (!ex || ex.results.length || !results.length) return { dup: true, id: ex && ex.id };
          id = ex.id; dup = true;
        }
        if (results.length) {
          const rr = await T("settle_results").insert(results.map(x => Object.assign({ run_id: id }, x)));
          if (rr.error) throw korErr(rr.error);
        }
        return { id, dup };
      },
      async putIssue(x) {
        const { data, error } = await T("settle_issues").insert(Object.assign({ branch_id: me.branch }, x)).select("id, version, period").single();
        if (error) throw korErr(error); return data;
      },
      // 특이사항 고치기(537): 읽은 판(version)이 지금 판일 때만. 0줄 = 그 사이 다른 직원이 고침(또는 권한 없음) → 덮어쓰지 않음
      async updateIssue(id, version, patch) {
        const { data, error } = await T("settle_issues").update(patch).eq("id", id).eq("version", version).select("id, version, period, status, updated_at");
        if (error) throw korErr(error); if (!data || !data.length) { const e = new Error("먼저 고쳤습니다"); e.code = "40001"; throw korErr(e); } return data[0];
      },
      async listIssues(period) {
        const { data, error } = await T("settle_issues").select("*").eq("period", period).order("occurred_on");
        if (error) throw korErr(error); return data || [];
      },
      // 2026-12-22 특이사항 되읽기: 적은 사람 이름(같은 지점 직원 — profiles 읽기 규칙 그대로). 못 읽으면 빈 칸(화면은 "직원")
      async names(uids) {
        const ids = [...new Set((uids || []).filter(Boolean))]; if (!ids.length) return {};
        const { data, error } = await sb.from("profiles").select("user_id, name").in("user_id", ids);
        if (error) return {}; const o = {}; (data || []).forEach(r => { o[r.user_id] = r.name; }); return o;
      },
      async config() {
        const { data, error } = await T("settle_config").select("key, value");
        if (error) throw korErr(error); const o = {}; (data || []).forEach(r => { o[r.key] = r.value; }); return o;
      },
      // 청소 단가 · 업체(0036 → 0043): 읽기 = 결과 등급(청소 정산을 보는 프론트 전원), 고치기 = 상세 등급. 판 모양 · 업체 글자 수는 서버가 다시 검사
      async cleanCfg() {
        const { data, error } = await T("settle_config").select("key, value").in("key", ["clean_prices", "clean_vendor"]);
        if (error) throw korErr(error); const o = {}; (data || []).forEach(r => { o[r.key] = r.value; });
        return { prices: o.clean_prices || null, vendor: o.clean_vendor || "" };
      },
      async putCleanCfg(key, value) {
        const { error } = await T("settle_config").upsert({ branch_id: me.branch, key, value }, { onConflict: "branch_id,key" });
        if (error) throw korErr(error);
      },
      // [web] 2026-12-09 세탁 대조 읽기(0042 linen_laundry · 0046 laundry_prices): 키핑 부서장 + 상세 등급만 서버가 내준다. 여기서는 읽기만(적기는 OPS 재고 화면)
      async laundry(since) {
        const [r, c] = await Promise.all([T("linen_laundry").select("*").gte("period", since.slice(0, 7)).order("at").limit(2000), T("settle_config").select("value").eq("key", "laundry_prices").maybeSingle()]);
        if (r.error) throw korErr(r.error); if (c.error) throw korErr(c.error);
        return { rows: r.data || [], hist: (c.data && c.data.value && c.data.value.hist) || [] };
      },
      // OPS 기록 읽기(청소 정산 자동): 날짜 칸으로 기간을 걸러 1,000줄씩 받는다. 읽기 규칙은 기존 ops_docs 그대로(지점 직원)
      async opsRange(col, from, to) {
        const out = [];
        for (let i = 0; i < 50000; i += 1000) {
          const { data, error } = await T("ops_docs").select("id, data").eq("col", col).gte("data->>date", from).lte("data->>date", to).order("id").range(i, i + 999);
          if (error) throw korErr(error);
          (data || []).forEach(r => out.push(Object.assign({ id: r.id }, r.data)));
          if (!data || data.length < 1000) break;
        }
        return out;
      },
      // 날짜가 문서 번호인 모음(roomDays = 날짜별 객실 상태 · 청소표 종류)을 기간으로 읽기 — 2026-12-22 결정 455(준비완료 청구 없음). 읽기 규칙은 ops_docs 그대로
      async opsDays(col, from, to) {
        const { data, error } = await T("ops_docs").select("id, data").eq("col", col).gte("id", from).lte("id", to).order("id").limit(62);
        if (error) throw korErr(error); return (data || []).map(r => Object.assign({ id: r.id }, r.data));
      },
      // 결정 530(DB 규칙 0107): 먼저 입실한 손님 중 예약표가 아직 따라오지 않은 것(입실일 기간). 방 · 날짜만 — 손님 값 없음
      async firstIn(from, to) {
        const { data, error } = await T("ops_docs").select("id, data").eq("col", "manualStays").not("data->pre", "is", null).gte("data->>start", from).lte("data->>start", to).limit(500);
        if (error) throw korErr(error); return (data || []).map(r => Object.assign({ id: r.id }, r.data));
      },
      async opsGet(col, id) {
        const { data, error } = await T("ops_docs").select("id, data").eq("col", col).eq("id", id).maybeSingle();
        if (error) throw korErr(error); return data ? Object.assign({ id: data.id }, data.data) : null;
      },
      // [web] 2026-12-09 0050 OPS 전체 고객 목록(대조 기준). 입실일 62일까지. 장부 볼 사람(프론트 · 관리 · OWNER, 서약 판 3) = 이름 포함, 정산만 = 뒤 4자리만
      async guestRecon(from, to) {
        const { data, error } = await sb.rpc("guest_recon", { p_from: from, p_to: to });
        if (error) throw korErr(error); return data || { rows: [], full: false, n: 0 };
      },
      // [web] 2026-12-17 결정 258 · DB 규칙 0071: DB 명단 16열 연락처 칸용 — 입실일 기간(최대 1년)의 방 · 입실일 · 예약번호 키 · 연락처 1 · 2.
      //   볼 사람 = 0028 그대로(프론트 · 관리 · OWNER 개인 계정, 서약 판 3, 공용 PIN 거절), 부를 때마다 조회 기록 1줄(값 없음). 이름은 돌려주지 않는다
      async guestContacts(from, to) {
        const { data, error } = await sb.rpc("guest_contacts", { p_from: from, p_to: to });
        if (error) throw korErr(error); return data || { rows: [], n: 0 };
      },
      // [web] 2026-12-18 결정 270 · DB 규칙 0072: 구글 예약표에서 온 정산 줄(달 · 동마다 1묶음)과 대조 열쇠. 개인 계정 · 정산 결과 등급만(273 = 가)
      //   want(결정 592 · DB 규칙 0114): 받을 조각 ["base"] = 금액 쪽 · ["memo"] = 메모 낱말 묶음 · ["base", "memo"]. 돌려주는 모양은 예전과 같고(payload에 받은 칸만) base_fp가 붙는다.
      //   규칙 적용 전 서버(함수 없음)면 예전 읽기로 한 번에 — 그때는 payload에 메모까지 다 들어 있다
      async sheetRead(ym, want) {
        const R = await sb.rpc("settle_sheet_parts", { p_ym: ym, p_want: want || ["base", "memo"] });
        if (!R.error) return (R.data || []).map(r => ({ bld: r.bld, payload: Object.assign({}, r.base, r.memo), synced_at: r.synced_at, changed_at: r.changed_at, src_modified: r.src_modified, fp: r.fp, base_fp: r.base_fp }));
        if (R.error.code !== "PGRST202" && R.error.code !== "42883") throw korErr(R.error);
        const { data, error } = await sb.rpc("settle_sheet_read", { p_ym: ym });
        if (error) throw korErr(error); return data || [];
      },
      // [web] 2026-12-23 DB 규칙 0102: 구글 청소표에서 온 청소 정산 자료(달마다). 볼 사람은 서버가 막음(0043 · 0046). 규칙 적용 전(함수 없음)이면 null → 화면은 예전 방식(OPS 완료 기록)
      async cleanRead(ym) {
        const { data, error } = await sb.rpc("settle_clean_read", { p_ym: ym });
        if (error) { if (error.code === "PGRST202" || error.code === "42883") return null; throw korErr(error); }
        return data || null;
      },
      // 정산 연동 상태 한 줄(0041 · 0072 sync_state) — 정한 시각에 자료가 안 들어왔을 때 까닭을 보이려고. 못 읽으면 null(까닭 없이 표시)
      async sheetState() {
        const { data, error } = await sb.from("sync_state").select("last_ok_at, last_try_at, last_code, last_msg").eq("source", "settle").maybeSingle();
        if (error || !data) return null;
        // 묶음(달 × 동)마다의 저장 실패(DB 규칙 0121). 규칙 적용 전이거나 못 읽으면 빈 목록 — 예전처럼 보임
        try { const F = await sb.rpc("settle_sheet_fails"); data.fails = (!F.error && F.data) || []; } catch (e) { data.fails = []; }
        return data;
      },
      async sheetSalt() {
        if (G.OPS_VIEW && G.OPS_VIEW.on()) return "view";   // 636 보는 중: 이 함수는 열쇠가 없으면 새로 만든다 → 서버에 묻지 않음. 열쇠는 올린 파일을 맞춰 볼 때만 쓰고, 보는 중에는 파일 올리기가 막힌다(web/view-as.js)
        const { data, error } = await sb.rpc("settle_sheet_salt");
        if (error) throw korErr(error); return data || "";
      },
      // 화면 동작 감사 기록(0039 audit_note, 값 없이)
      async note(act, p) {
        const { error } = await sb.rpc("audit_note", { p_act: act, p: p || {} });
        if (error) throw korErr(error);
      }
    };
  }

  // ---------- 시험판(로그인 없는 로컬 주소): 이 기기 저장 + 서버 규칙 흉내 ----------
  function localApi(me) {
    const K = "opsSettleLocal:v1";
    const load = () => { try { return JSON.parse(localStorage.getItem(K) || "null") || { files: {}, runs: [], results: [], issues: [] }; } catch (e) { return { files: {}, runs: [], results: [], issues: [] }; } };
    const save = d => { try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) { throw new Error("이 기기의 저장 공간이 부족합니다."); } };
    const deny = why => { const e = new Error(why); e.code = "42501"; throw korErr(e); };
    const LONG = /(\+?\d[\d \-().]*\d)/g;
    return {
      mode: "local",
      async fileSeen(kind, h) { return load().files[kind + ":" + h] || null; },
      async putFile(f) { if (!me.result) deny("결과 권한 없음"); const d = load(); const k = f.kind + ":" + f.sha256; if (!d.files[k]) d.files[k] = { name: f.name, rows: f.rows, total: f.total, uploaded_at: new Date().toISOString() }; save(d); },
      async findRun(kind, period, key) { const d = load(); const r = d.runs.find(x => x.kind === kind && x.period === period && x.files_key === key); return r ? Object.assign({}, r, { results: d.results.filter(x => x.run_id === r.id) }) : null; },
      async putRun(run, results) {
        if (!me.result || (run.kind === "month" && !me.detail)) deny("권한 없음");
        const d = load(); if (d.runs.some(x => x.kind === run.kind && x.period === run.period && x.files_key === run.files_key)) return { dup: true };
        const id = "r" + Date.now().toString(36); d.runs.push(Object.assign({ id, created_at: new Date().toISOString() }, run)); results.forEach(x => d.results.push(Object.assign({ run_id: id }, x))); save(d); return { id };
      },
      async putIssue(x) {
        if (!me.result && !(HK_OPEN && me.hkHead)) deny("권한 없음");
        ["cause", "action", "evidence_note", "room"].forEach(f => { const v = x[f]; if (v && (String(v).replace(/\d{4}-\d{2}-\d{2}/g, " ").match(LONG) || []).some(r => r.replace(/\D/g, "").length >= 9)) { const e = new Error("긴 숫자"); e.code = "22023"; throw korErr(e); } });
        if (x.res_last4 && !/^[A-Za-z0-9]{1,4}$/.test(x.res_last4)) { const e = new Error("긴 숫자"); e.code = "22023"; throw korErr(e); }
        const d = load(); const it = Object.assign({ id: "i" + Date.now().toString(36) + d.issues.length, version: 1, period: String(x.occurred_on).slice(0, 7), status: "미처리", created_at: new Date().toISOString(), created_by: "local" }, x); d.issues.push(it); save(d); return { id: it.id, version: 1, period: it.period };
      },
      async updateIssue(id, version, patch) {
        const d = load(), x = d.issues.find(i => i.id === id); if (!me.result || (x && x.kind === "month" && !me.detail)) deny("권한 없음");
        if (!x || x.version !== version) { const e = new Error("먼저 고쳤습니다"); e.code = "40001"; throw korErr(e); }
        Object.assign(x, patch, { version: version + 1, updated_at: new Date().toISOString(), updated_by: "local" }); save(d); return { id, version: x.version, period: x.period, status: x.status, updated_at: x.updated_at };
      },
      async listIssues(period) { return load().issues.filter(x => x.period === period); },
      async names() { return {}; },
      async config() { return { expedia_rate: 82, tolerance: 0 }; },
      // 시험판: OPS 화면(web/laundry.js 시험판)이 쓰는 같은 기기 저장을 읽는다
      async laundry(since) {
        if (!(me.detail || me.hkHead)) deny("권한 없음");
        const rd = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
        return { rows: (rd("opsFrame:v1:laundry") || []).filter(r => r.period >= since.slice(0, 7)), hist: rd("opsFrame:v1:laundryPrices") || [] };
      },
      async cleanCfg() { if (!me.result) deny("권한 없음"); let o = {}; try { o = JSON.parse(localStorage.getItem(K + ":cfg") || "{}") || {}; } catch (e) {} return { prices: o.clean_prices || null, vendor: o.clean_vendor || "" }; },
      async putCleanCfg(key, value) {
        if (!me.detail) deny("권한 없음");
        if (key === "clean_vendor" && !(typeof value === "string" && value.length >= 1 && value.length <= 40)) { const e = new Error("업체 이름"); e.code = "23514"; throw korErr(e); }
        if (key === "clean_prices" && !(value && Array.isArray(value.hist) && value.hist.length <= 200 && value.hist.every(h => h && /^\d{4}-\d{2}-\d{2}$/.test(h.from || "") && h.prices && typeof h.prices === "object"))) { const e = new Error("단가 판"); e.code = "22023"; throw korErr(e); }
        let o = {}; try { o = JSON.parse(localStorage.getItem(K + ":cfg") || "{}") || {}; } catch (e) {} o[key] = JSON.parse(JSON.stringify(value)); localStorage.setItem(K + ":cfg", JSON.stringify(o));
      },
      // 시험판: 같은 기기의 OPS 시험 자료(js/store.js 이 기기 저장 opsFrame:v1:<묶음>)를 읽는다
      async opsDays(col, from, to) { let o = {}; try { o = JSON.parse(localStorage.getItem("opsFrame:v1:" + col) || "{}") || {}; } catch (e) {} return Object.keys(o).filter(id => id >= from && id <= to).map(id => Object.assign({ id }, o[id])); },
      async opsRange(col, from, to) { let o = {}; try { o = JSON.parse(localStorage.getItem("opsFrame:v1:" + col) || "{}") || {}; } catch (e) {} return Object.keys(o).map(id => Object.assign({ id }, o[id])).filter(x => x.date >= from && x.date <= to); },
      async firstIn(from, to) { let o = {}; try { o = JSON.parse(localStorage.getItem("opsFrame:v1:manualStays") || "{}") || {}; } catch (e) {} return Object.values(o).filter(m => m && m.pre && m.start >= from && m.start <= to); },
      async opsGet(col, id) { let o = {}; try { o = JSON.parse(localStorage.getItem("opsFrame:v1:" + col) || "{}") || {}; } catch (e) {} return o[id] ? Object.assign({ id }, o[id]) : null; },
      // 시험판: 가짜 고객 목록(시험이 opsSettleLocal:guestList에 넣음). 없으면 빈 목록
      async guestRecon(from, to) {
        let o = null; try { o = JSON.parse(localStorage.getItem("opsSettleLocal:guestList") || "null"); } catch (e) { o = null; }
        const rows = ((o && o.rows) || []).filter(r => r.ci >= from && r.ci <= to);
        return { rows, full: !o || o.full !== false, n: rows.length, lastSync: (o && o.lastSync) || null, stale: false };
      },
      // 시험판: 가짜 연락처(시험이 opsSettleLocal:guestContacts에 넣음). 없으면 빈 목록
      async guestContacts(from, to) {
        let o = null; try { o = JSON.parse(localStorage.getItem("opsSettleLocal:guestContacts") || "null"); } catch (e) { o = null; }
        const rows = ((o && o.rows) || []).filter(r => r.ci >= from && r.ci <= to); return { rows, n: rows.length };
      },
      // 시험판: 가짜 정산 줄(시험이 opsSettleLocal:sheetSync에 { salt, months: { "YYYY-MM": [{bld, payload, synced_at, changed_at, fp}] } }로 넣음). 없으면 빈 목록
      async cleanRead(ym) { if (!me.result && !me.hkHead) deny("권한 없음"); try { return (JSON.parse(localStorage.getItem("opsSettleLocal:cleanDrive") || "null") || {})[ym] || null; } catch (e) { return null; } },
      //   want(0114): 서버처럼 받을 조각만 — 메모를 달라고 하지 않으면 memo · tk · rmap이 빠진다. base_fp = 이 칸의 지문(시험 자료에 fp가 있을 때)
      async sheetRead(ym, want) {
        if (!me.result) deny("권한 없음"); let o = null; try { o = JSON.parse(localStorage.getItem("opsSettleLocal:sheetSync") || "null"); } catch (e) { o = null; }
        const M = ["memo", "tk", "rmap"], w = want || ["base", "memo"]; (window.__sheetReads = window.__sheetReads || []).push(ym + ":" + w.join("+"));
        return (((o && o.months) || {})[ym] || []).map(r => Object.assign({}, r, { base_fp: r.base_fp || r.fp || "", payload: Object.fromEntries(Object.entries(r.payload || {}).filter(([k]) => w.includes(M.includes(k) ? "memo" : "base"))) }));
      },
      async sheetSalt() { if (!me.result) deny("권한 없음"); let o = null; try { o = JSON.parse(localStorage.getItem("opsSettleLocal:sheetSync") || "null"); } catch (e) { o = null; } return (o && o.salt) || ""; },
      async sheetState() { let o = null; try { o = JSON.parse(localStorage.getItem("opsSettleLocal:sheetSync") || "null"); } catch (e) { o = null; } return (o && o.state) || null; },
      async note(act, p) { const d = load(); (d.notes = d.notes || []).push({ act, p, at: new Date().toISOString() }); save(d); }
    };
  }

  // ---------- 시작: 누구인가 ----------
  const S = { mode: "pending", me: null, api: null };
  function block(msg, retry) {
    const put = () => {
      if (document.getElementById("stBlock")) return;
      const d = document.createElement("div"); d.id = "stBlock"; d.className = "block";
      d.innerHTML = '<div><b>' + msg + '</b><p>' + (/^권한 없음/.test(msg) ? "볼 수 있는 정산 메뉴는 OPS 메뉴에 보입니다." : retry ? "인터넷 연결을 확인한 뒤 다시 불러와 주세요." : "OPS에 로그인한 뒤 메뉴의 정산 화면을 같은 창에서 누르세요.") + '</p>' + (retry ? '<button type="button" class="btn main" id="stRetry">다시 불러오기</button>' : '<a class="btn main" href="../">OPS로 가기</a>') + '</div>';
      if (retry) d.querySelector("#stRetry").onclick = () => location.reload();
      document.body.appendChild(d);
    };
    if (document.body) put(); else document.addEventListener("DOMContentLoaded", put);
  }
  async function init() {
    const CFG = G.OPS_CONFIG;
    let raw = null;
    try { raw = CFG && sessionStorage.getItem("ops-auth-" + CFG.env); } catch (e) { raw = null; }
    if (raw && CFG && !G.supabase) await loadJs(LIB, LIB_SRI).catch(() => {});
    if (raw && CFG && !G.supabase) { S.mode = "nologin"; block("화면을 불러오지 못했습니다", true); return S; }   // 2026-12-28 도구를 못 받은 것 — 로그인이 풀린 것으로 말하지 않는다
    if (!raw || !CFG) {
      if (isLocalHost()) {
        // 시험판: 주소 ?grade=staff|detail|manage|legacy|hkhead|none 로 등급을 흉내(기본 = 프론트 일반, legacy = 프론트 공용 PIN 계정, hkhead = 키핑 부서장)
        const g = new URLSearchParams(location.search).get("grade") || "staff";
        S.me = { name: "시험", branch: "SEOCHO", result: g !== "none" && g !== "hkhead", detail: g === "detail" || g === "manage", manage: g === "manage", legacy: g === "legacy", head: g === "detail" || g === "manage", hkHead: g === "hkhead", grade: g };
        S.api = localApi(S.me);
        if (!S.me.result && !(HK_OPEN && S.me.hkHead)) { S.mode = "nologin"; block("권한 없음 — 정산 화면은 프론트 · 관리자만 씁니다"); return S; }
        S.mode = "local"; return S;
      }
      S.mode = "nologin"; block("OPS 로그인이 확인되지 않습니다"); return S;
    }
    const sb = G.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "ops-auth-" + CFG.env, storage: sessionStorage } });
    let user = null;
    try { const { data } = await sb.auth.getUser(); user = data && data.user; } catch (e) { user = null; }
    if (!user) { S.mode = "nologin"; block("OPS 로그인이 끝났습니다"); return S; }
    const { data: p } = await sb.from("profiles").select("name, role, lead, branch_id, active, departments(code)").eq("user_id", user.id).maybeSingle();
    // 화면 판정은 서버(0025 ops_actor · 0033)와 같은 규칙으로 메뉴만 정한다. 마지막 관문은 서버 규칙.
    //   결과 = OWNER · 프론트(관리 부서 일반 · 부서 없는 계정은 서버에서도 프론트) / 상세 = 관리(OWNER · 관리 부서 부서장) · 프론트 부서장 · 책임자 / 관리 = OWNER · 관리 부서 부서장
    if (p && p.active) {
      const owner = p.role === "super_admin", code = p.departments && p.departments.code;
      const dept = ["FO", "HK", "FM"].includes(code) ? code : (code === "MG" && owner ? "MG" : "FO");
      const manage = owner || (code === "MG" && p.role !== "staff");
      S.me = { name: p.name, uid: user.id, branch: p.branch_id, owner, head: manage || (p.role === "dept_admin" && dept === "FO"), result: owner || dept === "FO", manage, hkHead: dept === "HK" && p.role === "dept_admin",
               detail: manage || (dept === "FO" && (p.role === "dept_admin" || (p.role === "staff" && p.lead === true))) };
      if (G.OPS_VIEW && G.OPS_VIEW.on()) {   // 636 직원 화면 보기: 고른 직원의 등급으로(서버 규칙은 대표 그대로, 저장은 막힘)
        const v = await G.OPS_VIEW.apply({ kind: "personal", owner, uid: user.id }, sb);
        if (v.view) Object.assign(S.me, { name: v.name, owner: false, manage: false, head: v.head && v.dept === "FO", result: v.dept === "FO", hkHead: v.dept === "HK" && v.head, detail: v.dept === "FO" && (v.head || v.lead) });
      }
    } else if (!p) {
      // 예전 공용 계정(프로필 없음): 로그인 정보의 부서 · 소유자 표시. 실제 허용은 서버가 정한다.
      const m = user.app_metadata || {}, owner = m.owner === true || m.owner === "true";
      const ok = ["FO", "MG"].includes(m.dept);
      S.me = { name: "공용", branch: null, owner, result: owner || ok, detail: owner || m.dept === "MG", manage: owner || m.dept === "MG", legacy: true };
    } else { S.mode = "nologin"; block("정산 화면을 쓸 수 있는 계정이 아닙니다"); return S; }
    if (!S.me.result && !(HK_OPEN && S.me.hkHead)) { S.mode = "nologin"; block("권한 없음 — 정산 화면은 프론트 · 관리자만 씁니다"); return S; }
    S.api = serverApi(sb, S.me); S.mode = "server";
    G.OPS = G.OPS || {}; if (!G.OPS.SB) G.OPS.SB = sb;   // [web] 2026-12-09 정산 화면의 CSV · 인쇄도 감사 기록 한 줄(web/audit.js audit_note, 0039) — 같은 로그인 연결
    return S;
  }
  // ---------- 메뉴별 볼 사람(2026-12-07 대표 결정) — 판정은 여기 한 곳. OPS 메뉴(js/app.js settleCan)와 같은 기준 ----------
  //   [2026-12-08 대표 결정 82 = 가, DB 규칙 0043] DB 명단 · 청소 정산 · 일일 정산 = 결과 등급(프론트 전원 · 관리 부서 · OWNER — 서버 settle_result_ok). 키핑 · 시설은 못 봄
  //   월 정산 = 상세 등급(OWNER · 책임 매니저 · 프론트 · 관리 부서장 — 서버 na_err_ok). 청소 단가 · 업체 고치기도 상세 등급
  //   DB 명단은 예약자 성함 · 연락처를 다뤄 공용 PIN 계정은 뺀다(0028 결정 25와 같음, 서버 0043 settle_kind_ok('sdb'))
  //   청소 · 세탁 정산은 키핑 부서장도 보기 전용으로(대표 결정 44 · 64) — 서버 규칙 0042가 들어오면 HK_OPEN = true(js/app.js HK_SETTLE_OPEN과 함께)
  const CAN = { daily: m => !!m.result, db: m => !!m.result && !m.legacy, clean: m => !!m.result || (HK_OPEN && !!m.hkHead), month: m => !!m.detail };
  const NAMES = { daily: "일일 정산", db: "DB 명단", clean: "청소 정산", month: "월 정산" };
  function gate() {
    const menu = G.SETTLE_MENU;
    if (S.mode === "nologin" || !menu || !CAN[menu]) return S;
    if (!S.me || !CAN[menu](S.me)) {
      S.mode = "nologin";
      block("권한 없음 — " + NAMES[menu] + (menu === "month" ? "은 OWNER · 책임 매니저 · 프론트 · 관리 부서장만 봅니다"
        : menu === "db" && S.me && S.me.legacy ? "은 예약자 성함 · 연락처를 다뤄 공용 계정으로는 열 수 없습니다. 개인 계정으로 들어와 주십시오" : "은 프론트 직원 · 관리자만 봅니다"));
    }
    return S;
  }
  let initP = null;
  G.SettleStore = {
    state: S, sha256, korErr, CAN, HK_OPEN,
    // 다음 할 일 한 줄(UI 명확성 규칙 12-07, 원칙 6 "A를 하면 → 다음은 B"): list = 단계 글 3개, cur = 지금 단계(0~2), 다 끝나면 -1
    // 결정 530: 예약표가 아직 따라오지 않은 먼저 입실 한 줄. money = 정산 화면(매출에 아직 안 들어감) · 아니면 대조 화면(방이 다른 것도)
    async first(el, api, from, to, money) {
      if (!el || !api.firstIn) return; const k = from + "|" + to; el.dataset.k = k;
      let L = []; try { L = await api.firstIn(from, to); } catch (e) { L = []; }
      if (el.dataset.k !== k) return;
      const nm = m => ({ main: "본관 ", annex: "신관 " }[String(m.roomId).split("-")[0]] || "") + String(m.roomId).split("-")[1], md = d => +d.slice(5, 7) + "/" + +d.slice(8, 10), say = X => X.slice(0, 12).map(m => nm(m) + "호 " + md(m.start)).join(" · ") + (X.length > 12 ? ` 외 ${X.length - 12}건` : "");
      const N = L.filter(m => !m.pre.from), V = money ? [] : L.filter(m => m.pre.from);
      el.textContent = [N.length ? `! 예약표에 없는 입실 ${N.length}건(${say(N)})${money ? " — 예약표에 적어야 금액이 들어갑니다" : " — OPS에서 먼저 입실한 손님입니다. 예약표에 적어 주세요"}` : "", V.length ? `! 예약표와 방이 다른 입실 ${V.length}건(${say(V)}) — 예약표의 방을 고쳐 주세요` : ""].filter(Boolean).join(" / ");
      el.hidden = !el.textContent;
    },
    steps(el, list, cur) {
      if (!el) return;
      const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
      el.hidden = false;
      el.innerHTML = "다음 할 일: " + list.map((t, i) => `<span class="${i === cur ? "now" : (cur < 0 || i < cur) ? "done" : ""}">${"①②③④"[i]} ${esc(t)}</span>`).join(" → ");
    },
    loadJs,
    ready() { return initP || (initP = init().then(gate).catch(e => { console.warn("[정산 저장 연결]", e); S.mode = isLocalHost() ? "local" : "nologin"; if (S.mode === "nologin") block("OPS 서버에 연결하지 못했습니다"); return S; })); }
  };
  G.SettleStore.ready();
})(typeof window !== "undefined" ? window : globalThis);
