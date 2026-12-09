// [web] 2026-12-07 직원 "개인정보 및 업무정보 보호 서약" — 문구와 판 번호는 이 파일 한 곳에서만 관리한다(대표 결정 12-07, docs/예약자정보-0028-필수요건.md 2-6)
//   화면: web/auth.js(로그인 직후, 현재 판에 동의한 계정만 업무 화면으로) · 서버 기록: DB 규칙 0034(public.staff_pledges, 추가만 됨)
//   문구를 고치면 ver를 올린다 → 모든 계정이 다음 로그인 때 다시 동의한다(예전 판의 기록은 그대로 남는다).
//   판 1 = 공식 문구에서 1번의 "고객 연락처는 퇴실 후 14일이 지나면 자동으로 삭제됩니다."를 뺀 것(아직 연락처를 저장하지 않음).
//   판 2 = DB 규칙 0028 적용 때 그 문장과 백업 문장(2026-12-08 대표 결정, 질문 36 = 가, 필수요건 2-5 · 2-6)을 넣고 ver: 2
//          0028 규칙 파일이 서버 판(private.pledge_cur)을 2로 올린다 — 화면 판과 서버 판이 같아야 한다(tools/qa/ui-pledge.js가 대조)
//   판 3 = DB 규칙 0050(손님 장부) — 연락처 14일 → 3개월, 성명 · 예약번호 1년 문장 추가(2026-12-09 대표 결정 134 = 가). 0050이 서버 판을 3으로 올린다
window.OPS_PLEDGE = {
  ver: 3,
  ko: {
    title: "개인정보 및 업무정보 보호 서약",
    top: "본 시스템의 업무정보 및 고객정보를 촬영·캡처·복사하여 외부로 전송하거나, 업무 외 목적으로 이용하는 행위를 금지합니다.",
    items: [
      "본 시스템에는 고객의 예약정보(성명·예약번호·연락처) 및 임직원 정보가 포함되어 있습니다. 고객 성명·예약번호는 퇴실 후 1년이 지나면 자동으로 삭제됩니다. 고객 연락처는 퇴실 후 3개월이 지나면 자동으로 삭제됩니다. 삭제된 정보는 시스템 백업에 최대 7일간 더 남은 뒤 함께 삭제됩니다.",
      "본인은 업무 수행에 필요한 범위에서만 정보를 열람하며, 이를 외부로 유출하거나 제3자에게 제공하지 않습니다.",
      "본인은 메모·업무·인수인계에 고객의 연락처, 결제정보, 도어락 번호를 기재하지 않습니다.",
      "계정은 본인만 사용하며 타인과 공유하지 않습니다. 정보 열람 및 처리 내역은 시스템에 기록됩니다.",
      "업무 중 알게 된 개인정보를 유출하거나 부정하게 이용하는 경우 「개인정보 보호법」 등 관계 법령에 따라 민·형사상 책임을 질 수 있으며, 이 의무는 퇴사 후에도 유지됩니다."
    ],
    note: "※ 임직원 본인의 성명·소속·근무기록은 계정 및 업무 관리 목적으로만 이용됩니다.",
    check: "위 내용을 읽고 이해하였으며, 이에 동의합니다.",
    go: "동의하고 시작",
    // 아래는 서약 본문이 아닌 화면 안내(판 번호와 무관)
    hint: "체크해야 시작할 수 있습니다.", saving: "저장 중…", ver: "서약 문구 판",
    fail: "동의 기록을 저장하지 못했습니다. 인터넷 연결을 확인하고 [다시 보내기]를 눌러 주십시오. 저장되기 전에는 업무 화면으로 넘어가지 않습니다.",
    retry: "다시 보내기", out: "동의하지 않고 로그아웃",
    checking: "동의 기록을 확인하는 중…", recheck: "다시 확인", outPlain: "로그아웃",
    checkFail: "동의 기록을 확인하지 못했습니다. 인터넷 연결을 확인하고 [다시 확인]을 눌러 주십시오. 확인되기 전에는 업무 화면으로 넘어가지 않습니다."
  },
  en: {
    title: "Privacy and Work Information Protection Pledge",
    top: "Photographing, capturing, copying or sending any work or guest information from this system to outside parties, or using it for any purpose other than work, is prohibited.",
    items: [
      "This system contains guest reservation information (name, reservation number, contact) and staff information. Guest names and reservation numbers are deleted automatically 1 year after check-out. Guest contact details are deleted automatically 3 months after check-out. Deleted information may remain in system backups for up to 7 more days before it is also deleted.",
      "I will access information only to the extent necessary for my duties and will not disclose it externally or provide it to any third party.",
      "I will not write guest contact details, payment information or door-lock codes in notes, tasks or handovers.",
      "My account is for my use only and will not be shared. Access to and handling of information are recorded by the system.",
      "Leaking or misusing personal information obtained in the course of work may result in civil and criminal liability under the Personal Information Protection Act and related laws. This obligation continues after employment ends."
    ],
    note: "※ Staff names, departments and work records are used only for account and work management.",
    check: "I have read and understood the above, and I agree.",
    go: "Agree and start",
    hint: "Tick the box to start.", saving: "Saving…", ver: "Pledge version",
    fail: "Your agreement could not be saved. Check the internet connection and press [Send again]. You cannot continue until it is saved.",
    retry: "Send again", out: "Log out without agreeing",
    checking: "Checking your agreement record…", recheck: "Check again", outPlain: "Log out",
    checkFail: "Your agreement record could not be checked. Check the internet connection and press [Check again]. You cannot continue until it is checked."
  }
};
