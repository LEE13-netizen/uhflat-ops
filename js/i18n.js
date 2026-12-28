/* 영문 화면(외국인 근무자용). 기기마다 켜고 끈다.
   방식: 화면에 그려진 글자를 사전으로 바꿔 보여 준다. 저장되는 값(상태·품목·메모)은 한글 그대로라
   한글 화면과 영문 화면을 쓰는 사람이 같은 기록을 본다.
   범위: 키핑·야간 근무자가 쓰는 화면(현황판, 청소·재실 키핑 화면, 불출·분실물, 객실 창, 머리·메뉴) 우선.
   사전에 없는 문장(설정 안내 등)은 한글로 남는다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  // 긴 문장부터 바꾼다(짧은 낱말이 긴 문장을 먼저 망가뜨리지 않게)
  const PHRASES = [
    // 2026-12-27 택배(web/parcel.js)
    ["택배 받기", "Receive a parcel"], ["호수 · 이름 · 전화 뒤 4자리", "Room, name, or last 4 phone digits"], ["예: 1203 또는 홍길동", "e.g. 1203 or a name"], ["송장 찍고 저장", "Photo & save"], ["사진 없이 저장", "Save, no photo"], ["손님이 찾아가면 사진과 이름은 10분 뒤 지워집니다.", "Photo and name are deleted 10 min after pick-up."], ["누구 택배인가요?", "Whose parcel?"], ["오늘 퇴실한 손님", "Checked out today"], ["오늘 나갈 손님", "Leaving today"], ["다음에 들어올 손님", "Next guest"], ["지금 손님", "Current guest"], ["송장 이름과 같은지 보세요.", "Check it matches the label."], ["지금 예약된 손님이 없습니다. 호수만 저장합니다.", "No guest booked now. Saved by room only."], ["손님 확인 중…", "Checking guest…"], ["손님 목록에서 찾는 중…", "Searching guests…"], ["손님 목록에 없습니다. 적은 그대로 저장하면 됩니다.", "Not in the guest list. Save it as typed."], ["연락처 (있으면)", "Phone (if any)"], ["나중에 방이 정해지면 저절로 이어집니다", "Links to the room later by itself"], ["다시 고르기", "Choose again"], ["먼저 볼 것", "Check first"], ["보관 중인 택배가 없습니다.", "No parcels in storage."], ["보관 중인 택배", "Parcels in storage"], ["퇴실한 손님", "Guest left"], ["방 정해지기 전", "No room yet"], ["송장 보기", "View label"], ["송장 닫기", "Close label"], ["이것만 찾아감", "Picked up (this one)"], ["찾아감", "Picked up"], ["다른 손님 것임", "Wrong guest"], ["이 이름으로 바꾸기", "Use this name"], ["입실 예약과 이름이 같습니다", "booking has the same name"], ["이 손님 맞음", "Same guest"], ["사진 지워짐", "Photo deleted"], ["사진 다시 올리기", "Upload photo again"], ["끝난 택배", "Finished parcels"], ["손님에게 연락해 주세요", "please contact the guest"], ["보관 위치 · ", "Kept at · "], ["택배", "Parcels"],
    // 2026-12-27 투숙 기간 기록(web/room-stay.js)
    ["이번 투숙", "This stay"], ["지난 기록 전부", "All past records"], ["「기록 없음」은 OPS에 적힌 것이 없다는 뜻입니다. 청소를 안 했다는 뜻이 아닙니다.", "\"No record\" means nothing was written in OPS. It does not mean the room was not cleaned."], ["청소 기록 불러오는 중… 합계는 다 읽은 뒤에 보입니다.", "Loading cleaning records… totals appear after loading."], ["아직 청소 기록 없음", "No cleaning record yet"], ["청소 기록 없는 날", "days with no cleaning record:"], ["청소 기록 없음", "No cleaning record"], ["청소 때 넣음", "Put in room"], ["따로 받은 비품", "Items delivered"], ["수 기록 없는 청소", "cleanings without counts:"], ["넣은 수건 · 린넨 수 기록 없음", "Linen count not recorded"], ["넣은 수건 · 린넨", "Linen put in:"], ["수 기록 없음", "No count recorded"], ["직접 센 수", "counted"], ["기본값 · 세지 않음", "default · not counted"], ["프론트가 대신 누름 — 실제 청소 시각과 다를 수 있음", "Entered by Front — real cleaning time may differ"], ["프론트가 대신 누름", "entered by Front:"], ["손님이 안 함 요청", "guest declined:"], ["손님이 청소 안 함 요청", "Guest declined cleaning"], ["청소 안내에 답 없음", "No reply to cleaning notice"], ["시작 시각 기록 없음", "start time not recorded"], ["완료 기록 없음", "no finish record"], ["린넨 더 넣음", "Extra linen"], ["청소표에 적힌 시간", "time on cleaning sheet"], ["청소 안내 보냄", "Cleaning notice sent"], ["방문했는데 손님이 안에 계심", "Visited — guest was in the room"], ["청소 완료를 눌렀다가 취소함", "Cleaning done was pressed, then cancelled"], ["요청한 방법:", "requested method:"], ["전달 기록 없음", "no delivery record"], ["아직 전달 기록 없음", "not delivered yet"], ["일부만 전달", "partly delivered:"], ["(수량은 아래)", " (see below)"], ["입실 전", "before check-in"], ["손님에게 보낼 글 복사", "Copy text for guest"], ["인수인계 · 채팅", "Handover · chat"], ["투숙 기록 거르기", "Filter stay records"], ["객실 이력 보기", "Room history view"], ["청소 · 수건 · 비품 · 시설 · 업무 · 분실물", "cleaning · towels · items · repair · tasks · lost & found"],
    // 2026-12-24 「최근 내 기록」 · 되돌리기 확인 창(web/mine.js) — 룸메이드 영어 화면에서 한국어로 남던 것
    ["최근 내 기록", "My recent records"], ["24시간 · 나만 보임", "last 24 hours · only you see this"], ["되돌림", "Undone"],
    ["이 기록을 되돌립니다.", "Undo this record?"], ["방법: 바뀐 칸을 전 값으로", "How: put back what it was before"], ["방법: 메모를 바로 전 글로", "How: put back the previous memo"], ["방법: 저장 직전 판으로", "How: go back to just before saving"], ["방법: 취소 기록을 남김(원래 기록은 그대로)", "How: add a cancel record (the first record stays)"],
    ["OPS 안의 기록만 되돌립니다. 이미 나간 알림 · 문자 · 사람이 한 일은 되돌아가지 않습니다", "Only the record in OPS is undone. Alerts already sent and work already done do not change."],
    ["OPS 안의 기록만 되돌립니다. 이미 나간 알림 · 문자는 되돌리지 못합니다.", "Only the record in OPS is undone. Alerts already sent do not change."],
    ["이 일도 감사 기록에 남았습니다.", "This is also kept in the log."], ["처리하지 못했습니다. 잠시 뒤 다시 해 주십시오.", "It did not work. Please try again in a moment."],
    ["되돌린 기록은 다시 되돌릴 수 없습니다(필요하면 화면에서 다시 하세요)", "This was already undone. If needed, do it again on the screen."],
    // 2026-12-24 「잠금 화면 알림」 창 · 단순 화면 [알림 받기]
    ["대 · 최근 7일 받은 알림", " · alerts in the last 7 days"], ["안드로이드 · ", "Android · "], ["아이폰 · ", "iPhone · "], ["삼성 인터넷", "Samsung Internet"], ["· 크롬", "· Chrome"], ["잠금 화면 알림이 꺼져 있습니다", "Lock-screen alerts are off"], ["알림 받기", "Turn on alerts"], ["잠금 화면 알림", "Lock-screen alerts"], ["공용 계정으로는 알림을 받을 수 없습니다.", "Shared accounts cannot get alerts."], ["개인 계정으로 들어와 주십시오.", "Please log in with your own account."], ["아이폰은 홈 화면에 추가한 OPS에서만 알림을 받습니다.", "On iPhone, alerts work only in OPS added to the Home Screen."], ["아래 3단계를 한 번 하면 됩니다.", "Do the 3 steps below once."], ["이 브라우저는 잠금 화면 알림을 받지 못합니다.", "This browser cannot get lock-screen alerts."], ["안드로이드는 크롬, 아이폰은 홈 화면에 추가한 OPS로 열어 주세요.", "Use Chrome on Android, or OPS added to the Home Screen on iPhone."], ["이 기기에서 알림이 막혀 있습니다.", "Alerts are blocked on this device."], ["기기 설정 → 알림에서 이 앱(브라우저)을 허용한 뒤 [알림 받기]를 눌러 주세요.", "Allow this app (browser) in device Settings → Notifications, then tap [Turn on alerts]."], ["이 기기는 아직 알림을 받지 않습니다.", "This device does not get alerts yet."], ["[알림 받기]를 누르고 허용하면 휴대폰이 잠겨 있어도 업무 알림이 옵니다.", "Tap [Turn on alerts] and allow. Work alerts then come even when the phone is locked."], ["이 기기는 알림을 받는 중입니다.", "This device gets alerts."], ["다음 → [알림 시험]으로 실제로 오는지 확인해 주세요.", "Next → tap [Test alert] to check that it arrives."], ["알림 시험", "Test alert"], ["이 기기 끄기", "Turn off here"], ["사파리", "Safari"], ["에서 OPS를 열고 아래", "— open OPS in it, then tap"], ["단추(네모에 위 화살표)", "button below (square with an up arrow)"], ["크롬 · 다른 앱에서는 안 됩니다. iOS 16.4 이상", "Not in Chrome or other apps. iOS 16.4 or later"], ["홈 화면에 추가", "Add to Home Screen"], ["홈 화면에 UHC 아이콘이 생깁니다", "A UHC icon appears on the Home Screen"], ["아이콘으로 OPS를 열고", "Open OPS from that icon"], ["여기서 [알림 받기] → 허용", "here tap [Turn on alerts] → Allow"], ["나를 부른 글과 근무 중 우리 부서 일이 옵니다", "You get messages that call you, and work for your department while you are on shift"], ["내 계정으로 알림을 받는 기기", "Devices getting alerts on my account:"], ["최근 7일 받은 알림", "Alerts in the last 7 days"], ["열어 본 것", "opened"], ["마지막 받음", "last received"], ["이런 글이 오면 알립니다", "You get an alert for:"], ["「업무 대화」에서 나를 부른 글 · 내가 맡은 방이 적힌 글 · 근무 중일 때 우리 부서를 부른 글과 우리 부서로 온 불출 · 시설 업무 · 분실물", "Work chat messages that call you · that mention a room assigned to you · that call your department while you are on shift · new deliveries, repairs and lost items for your department while you are on shift"], ["이 기기로 알림을 받습니다.", "This device now gets alerts."], ["이 기기는 더 이상 알림을 받지 않습니다.", "This device no longer gets alerts."], ["알림이 막혀 있습니다. 기기 설정에서 이 앱(브라우저)의 알림을 허용해 주세요.", "Alerts are blocked. Allow alerts for this app (browser) in device settings."], ["알림 허용을 누르지 않았습니다. 다시 [알림 받기]를 눌러 주세요.", "You did not allow alerts. Tap [Turn on alerts] again."], ["알림 서버에 연결하지 못했습니다. 잠시 뒤 다시 눌러 주세요.", "Could not reach the alert server. Try again soon."], ["알림 받기를 저장하지 못했습니다.", "Could not save."], ["시험 알림을 보내지 못했습니다. 잠시 뒤 다시 눌러 주세요.", "Could not send the test alert. Try again soon."], ["받는 기기가 없습니다. 먼저 [알림 받기]를 눌러 주세요.", "No device gets alerts. Tap [Turn on alerts] first."],
    // 머리·메뉴
    ["통합 업무 시스템", "Hotel Ops"], ["1인 시험판", "single-user trial"], ["작성자 이름", "Your name"], ["주간 파트", "Day shift"], ["야간 파트", "Night shift"],
    ["다크 모드", "Dark mode"], ["주간 모드", "Day mode"], ["이 기기에만 저장", "Saved on this device only"], ["저장 중…", "Saving…"], ["저장 실패", "Save failed"], ["실시간", "Live"],
    ["현황판", "Room board"], ["운영판", "Operations board"], ["커맨드 센터", "Command center"], ["보관함", "Archive"], ["업무 기록", "Work records"], ["청소표", "Cleaning sheet"], ["운영 요약", "Operations summary"], ["보관함 · 정산", "Archive · Settlement"], ["야간 기록", "Night log"], ["청소·재실", "Cleaning"], ["불출·분실물", "Supplies & Lost items"], ["할 일", "To-do"], ["처리 대기", "Pending"], ["처리 대기 없음", "Nothing pending"], ["처리 대기에서 처리", "Handle in Pending"], ["교대·인수인계", "Handover"], ["체크리스트", "Checklist"],
    ["이슈 목록", "Issues"], ["이력", "History"], ["통계", "Stats"], ["설정", "Settings"], ["3단계", "later"], ["4단계", "later"], ["준비 중", "Coming soon"], ["매니지먼트", "Management"], ["서버에 연결되지 않았습니다 — 이 화면은 다른 기기와 연동되지 않습니다", "Not connected to the shared database — this screen does not sync with other devices"], ["서버에 연결하는 중…", "Connecting to the shared database…"], ["다시 연결", "Reconnect"], ["링크 복사", "Copy link"], ["부서를 선택해 주십시오", "Choose your department"], ["관리자 화면은 이 시스템 소유자만 들어갈 수 있습니다.", "Only the owner of this system can open the admin screen."], ["부서별 열린 업무(프론트·키핑·시설)", "Open tasks by department (Front, HK, Engineering)"], ["퇴실 청소", "Check-out cleaning"], ["재실 청소", "Stay-over service"], ["할 청소", "To clean"], ["할 재실 청소", "To service"], ["연장·청소 없음", "Extended · no cleaning"], ["요청 없음·청소 X", "No request · no cleaning"], ["청소하지 않는 재실 객실", "stay-over rooms not serviced"], ["퇴실 청소를 모두 마쳤습니다.", "All check-out rooms are done."], ["재실 청소 요청을 모두 마쳤습니다.", "All stay-over requests are done."], ["프론트가 퇴실 완료를 누르면 할 청소로 올라갑니다", "moves up when Front marks checked out"], ["누가 사용합니까? 부서를 누르면 열립니다.", "Who is using this? Tap your department to open."], ["긴급 업무", "Urgent tasks"], ["프론트가 답할 것", "For Front to answer"], ["입실 가능 / 퇴실", "Ready / check-outs"], ["불출 진행 중", "Deliveries open"], ["잠금", "Lock"], ["자동 잠금", "Auto-lock"], ["5분 뒤", "after 5 min"], ["10분 뒤", "after 10 min"], ["30분 뒤", "after 30 min"], ["야간 검수 (직원용)", "Night audit (staff)"], ["야간 검수 (관리자용)", "Night audit (admin)"], ["소유자에게만 보임 · 새 창", "owner only · new window"], ["완료 취소", "Undo done"], ["요청 입력", "Enter request"], ["요청 수정", "Edit request"], ["요청 없음", "No request"], ["청소 요청", "Service requested"], ["재실 청소 요청", "Stay-over service requests"], ["쓰레기 수거", "Trash pickup"], ["수건 교체", "Towel change"], ["침구 교체", "Linen change"], ["비품 전달", "Amenity drop-off"], ["재실 요청 미입력", "Stay-over request not entered"], ["메모(선택) 예: 생수 2", "Memo (optional) e.g. 2 water"], ["시작", "From"], ["끝", "To"], ["저장", "Save"], ["보기 전용", "View only"], ["보기 전용으로 연결되었습니다 — 여기서 누른 내용은 저장되지 않습니다", "Connected as view-only — nothing you do here is saved"], ["또는 화면 아무 곳에 파일을 끌어다 놓기", "or drag the file anywhere onto the screen"], ["예약표는 프론트·관리자만 올릴 수 있습니다", "Only Front Office and Management can upload the reservation sheet"],
    ["프론트", "Front"], ["키핑", "Housekeeping"], ["시설", "Engineering"], ["관리자", "Management"],
    // 현황판
    ["실시간 반영 중", "Live updates on"], ["마지막 변경", "last change"], ["내 저장", "my last save"], ["숙박 상태는 예약표", "stay status from reservation sheet"],
    ["이 기기에만 저장(다른 기기와 공유 안 됨)", "Saved on this device only (not shared)"],
    ["화면에서 아직 안 본 것", ": not seen yet"], ["미확인", "New"], ["부서별 열린 업무", "open tasks by dept"], ["진행 중 불출", "supply request open"],
    ["업무 있는 객실만", "Rooms with tasks only"], ["호수 검색", "Room no."], ["보기 방식", "View"], ["블록", "Blocks"], ["배치도", "Floor plan"], ["새 배치", "New layout"], ["기존 배치", "Old layout"], ["전체 보기", "Show all"],
    ["해당하는 객실이 없습니다.", "No matching rooms."], ["상태:", "status:"], ["반영", "loaded"],
    ["숙박 상태가 아직 없습니다. 객실판은 그대로 쓰고, 예약표를 올리면 퇴실·입실·연박이 표시됩니다", "No stay status yet. Front uploads the reservation sheet to show check-out / check-in / stay-over"],
    // 야간 기록(2026-12-02)
    ["야간 기록 마감", "Close night log"], ["일일 정산에서 특이사항 적기 ▶", "Add notes in Daily settlement ▶"], ["특이사항 찾기", "Find notes"], ["이상 없음으로 마감", "Close: nothing to report"], ["마감 다시 하기", "Close again"], ["아직 마감 안 함", "Not closed yet"], ["마감함", "Closed"], ["이 밤에 내가 적은 기록", "My records tonight"], ["내가 적은 기록", "My records"], ["예약 오류 적기", "Record a booking error"], ["시설·컴플레인 적기", "Record a facility issue / complaint"], ["기록 고치기", "Edit record"], ["근무를 끝낼 때 한 번 누릅니다. 적을 일이 없던 밤도 눌러 주세요. 관리자 화면에 \"이상 없음\"으로 남습니다.", "Press once when your shift ends, even if nothing happened. Managers will see \"nothing to report\"."], ["정정 전 금액(원)", "Amount before (KRW)"], ["정정 후 금액(원)", "Amount after (KRW)"], ["영향 금액(원)", "Impact amount (KRW)"], ["기입 오류자(알면)", "Entered by (if known)"], ["후속 조치 완료일", "Follow-up done on"], ["시각(24시간제)", "Time (24h)"], ["정정 전·후를 적으면 영향 금액과 증감은 자동으로 계산합니다. 전·후를 모르면 아래 두 칸만 적습니다.", "Enter before/after and the impact is calculated. If unknown, fill only the two fields below."], ["투숙객 이름·전화·카드 번호는 적지 않습니다. 전화번호·예약번호처럼 긴 숫자는 저장할 때 자동으로 가립니다.", "Do not enter guest names, phone or card numbers. Long numbers (phone, booking no.) are masked on save."], ["심각도는 처리 상태와 별개로 일 자체의 무게입니다. 경찰 인계 등 안전 사건은 상태 \"보고 필요\", 심각도 \"긴급\"으로 남깁니다.", "Severity is how serious the event is, separate from status. For safety incidents (e.g. police), use status \"Report needed\" and severity \"Urgent\"."], ["여기에는 내가 적은 기록만 보입니다. 전체 기록과 금액 합계는 관리자 \"특이사항\"에 모입니다.", "Only your own records are shown here. Managers see all records and totals."], ["기록 저장", "Save record"], ["고친 내용 저장", "Save changes"], ["내용 고치기", "Edit details"], ["상태 바꾸기", "Change status"], ["고치기 취소", "Cancel edit"], ["고치는 중:", "Editing:"], ["아직 적은 기록이 없습니다.", "No records yet."], ["매출 증가(+)", "Revenue up (+)"], ["매출 감소(−)", "Revenue down (−)"], ["필요(다음 근무에서 마무리)", "Needed (next shift)"], ["전·후를 적었으면 비워 둠", "leave empty if before/after given"], ["예약표에 잘못 적은 사람", "who entered it wrong"], ["최근 30일", "last 30 days"], ["적은 때", "Recorded"], ["판매금액·입금가 혼동", "Gross vs net amount mix-up"], ["중복 입력(두 방)", "Entered twice (two rooms)"], ["예약 누락", "Booking missing"], ["월 경계 나눔 오류", "Month-split error"], ["날짜 잘못 입력", "Wrong date"], ["방 배정이 PMS와 다름", "Room differs from PMS"], ["금액·글자 오타", "Amount / text typo"], ["정보 누락", "Info missing"], ["취소건이 매출로 남음", "Cancelled but still in revenue"], ["기타 예약 오류", "Other booking error"], ["냉방/난방", "Heating / cooling"], ["수도/배관", "Water / plumbing"], ["전기/조명", "Power / lighting"], ["전자기기/IT", "Devices / IT"], ["안전/보안", "Safety / security"], ["청소/위생", "Cleaning / hygiene"], ["예약/정산", "Booking / billing"], ["직원응대", "Staff service"],
    // 숙박·청소 상태
    ["퇴실·입실", "C/O + C/I"], ["퇴·입", "C/O+C/I"], ["퇴실→입실", "C/O→C/I"], ["전체 화면 끝내기", "Exit full screen"], ["전체 화면", "Full screen"], ["퇴→입", "C/O→C/I"], ["퇴실 완료·청소 대기", "Checked out · to clean"], ["손님 아직 있음", "Guest still in"], 
    ["무응답·청소 없음", "No reply · no cleaning"], ["쓰레기·수건만", "Trash/towels only"], ["입실 가능", "Inspected · ready"], ["청소 끝(인스펙 대기)", "Cleaned (to inspect)"],
    ["인스펙 대기", "To inspect"], ["청소 대기", "To clean"], ["청소 중", "Cleaning"], ["청소 시작", "Start cleaning"], ["시작 없이 바로 청소 완료", "Done without start"], ["청소 완료", "Cleaned"], ["청소 없음", "No cleaning"],
    ["회신 대기", "Waiting reply"], ["발송 전", "Not sent"], ["시간 확정", "Time set"], ["요청만", "Requests only"],
    ["전체재실", "Full stay-over"], ["재실청소", "Stay-over service"], ["VIP 인스펙 대기", "VIP inspection pending"], ["VIP 인스펙", "VIP inspection"], ["전체 청소", "Full clean"], ["일반 청소", "Light service"], ["퇴실 완료", "Checked out"], ["객실청소", "Check-out cleaning"], ["당일 입실", "Same-day check-in"], ["퇴실 전", "Before check-out"], 
    ["입실 우선", "priority check-in"], ["우선 준비", "Priority"], ["레이트", "Late C/O"], ["연장", "Extended"], ["무응답", "No reply"], ["청소 X", "No cleaning"], ["청소 끝", "Cleaned"],
    ["퇴실", "Check-out"], ["입실", "Check-in"], ["연박", "Stay-over"], ["공실", "Vacant"], ["재실", "In-house"], ["예상", "est."],
    // 키핑 청소 화면
    ["오늘 할 청소", "Today's cleaning"], ["지금 할 청소가 없습니다.", "Nothing to clean now."], ["아직 없습니다.", "None yet."], 
    ["아직 손님 있음 → 프론트에 알림", "Guest still inside → tell Front"], ["프론트 답 기다리는 중", "Waiting for Front"], ["알림)", "sent)"],
    ["당일 입실 퇴실 → 퇴실 → 재실 시간순 → 요청만. 깜빡이는 줄은 새로 들어온 내용이니 확인을 눌러 주십시오.", "Same-day check-in rooms first → check-outs → stay-overs by time → requests only. Press OK on highlighted rows (new info)."],
    ["프론트가 퇴실 완료를 누르면 위 목록으로 올라갑니다. 방문했는데 손님이 있으면 알림을 눌러 주십시오. 프론트가 레이트·연장으로 답하면 여기 표시됩니다.", "When Front marks checked out, the room moves up to the list. If a guest is still inside, press the alert. Front's late/extension reply shows here."],
    ["실은 아직 목록에 없습니다.", " rooms not listed yet."], ["키핑 확인", "HK OK"], ["키핑 미확인", "HK not seen"], ["요청:", "Request:"], ["추가:", "Note:"],
    // 불출·분실물
    ["불출 요청", "Supply request"], ["진행 중인 요청이 없습니다.", "No open requests."], ["끝난 요청 숨기기", "Hide finished"], ["끝난 요청 보기", "Show finished"],
    ["진행 중", "Open"], ["가는 중", "On my way"], ["일부만", "Partly"], ["못 함", "Can't do"], ["일부 완료", "Partly done"], ["다시 요청", "Request again"],
    ["손님 객실 안", "guest in room"], ["수건 재고 (오늘)", "Towel stock (today)"], ["오늘 기록 없음", "No count today"], ["세탁·건조 중 (예: 203호 큰 10)", "Washing/drying (e.g. rm 203 large 10)"],
    ["키핑이 린넨실 수량을 적으면 모두에게 보입니다. 3시간 넘게 갱신이 없으면 시간이 붉게 보입니다.", "Housekeeping enters linen-room counts; everyone sees them. Time turns red after 3 hours without update."],
    ["긴급 → 기한 → 들어온 순. 30분이 넘은 요청은 시간이 붉게 보입니다. 오늘 요청 합계:", "Urgent → deadline → oldest. Requests over 30 min turn red. Today's total:"],
    ["분실물 등록", "Register item"], ["분실물", "Lost & found"], ["발견일", "Found on"], ["물건", "Item"], ["보관 위치", "Stored at"], ["사진 찍어 둠", "Photo taken"], ["사진 있음", "photo"],
    ["찾기 (호수 또는 물건)", "Search (room or item)"], ["찾는 분실물이 없습니다.", "Nothing found."], ["발견일:", "Found on:"], ["하루만 보는 중", "— this day only"], ["날짜 풀기", "Clear date"], ["등록된 분실물이 없습니다.", "No items registered."], ["보관으로 되돌리기", "Back to stored"],
    ["고객 전달", "Returned to guest"], ["폐기", "Discarded"], ["보관", "Stored"], ["발견", "found"],
    ["린넨실 분실물 카트", "Linen-room lost cart"], ["본관 프론트", "Main front desk"], ["신관 프론트", "New-wing front desk"], ["객실 냉장고", "Room fridge"],
    ["큰수건", "Large towel"], ["작은수건", "Small towel"],
    // [web] 2026-12-17 「린넨 · 세탁」 화면(업무 흐름 명확화 3 · 4 · 5번)
    ["린넨 · 세탁", "Linen & Laundry"], ["① 린넨실 수 적기", "① Linen room count"], ["린넨실 선반에 지금 있는 수", "On the linen room shelf now"], ["직접 센 값 · 장", "counted by hand · pcs"],
    ["청소 기록 자동 합계", "Auto total from cleaning records"], ["장 · 오늘 객실에 넣은 수 · 따로 적지 않음", "pcs · put in rooms today · nothing to enter"], ["오늘 아직 청소 기록이 없습니다.", "No cleaning records yet today."],
    ["빨간 시각 = 3시간 넘게 갱신 없음", "Red time = not updated for over 3 hours"], 
    ["오늘 아직 안 셈", "Not counted today"], ["바스(장)", "Bath (pcs)"], ["페이스(장)", "Face (pcs)"], ["세탁·건조 중 (예: 203호 바스 10)", "Washing/drying (e.g. rm 203 bath 10)"],
    ["연결이 끊겨 저장됐는지 모릅니다 — 그대로 다시 저장을 눌러 주세요. 이미 저장됐어도 두 번 저장되지 않습니다.", "Connection lost — not sure if it was saved. Press Save again as is. It will not be saved twice."],
    ["연결이 끊겨 저장됐는지 모릅니다 — 그대로 다시 [저장]을 눌러 주세요. 이미 저장됐어도 두 번 저장되지 않습니다.", "Connection lost — not sure if it was saved. Press [Save] again as is. It will not be saved twice."],
    ["연결이 끊겨 저장됐는지 모릅니다 — 그대로 다시 [취소]를 눌러 주세요. 이미 저장됐어도 두 번 저장되지 않습니다.", "Connection lost — not sure if it was saved. Press [Cancel] again as is. It will not be saved twice."],
    ["조금 전 연결이 끊겨 저장됐는지 모릅니다 — 아래 「최근 실사 · 입고」 맨 위를 먼저 보세요.", "The connection dropped a moment ago — not sure if it was saved. Check the top of the recent counts and incoming list below first."],
    ["연결이 끊겨 저장됐는지 모릅니다 — 위 품목 표에 없을 때만 다시 더해 주세요.", "Connection lost — not sure if it was saved. Add it again only if it is not in the item table above."],
    ["이 화면: 린넨 · 세탁", "This screen: Linen & Laundry"], ["재고", "Stock"], ["실사 적기", "Count stock"], ["입고 적기", "Record incoming"], ["이불 커버 S", "Duvet cover S"], ["이불 커버 Q", "Duvet cover Q"], ["매트 커버 S", "Mattress cover S"], ["매트 커버 Q", "Mattress cover Q"], ["패드 S", "Pad S"], ["패드 Q", "Pad Q"], ["베개피", "Pillow cover"], ["바스 타올", "Bath towel"], ["페이스 타올", "Face towel"], ["이불솜 S", "Duvet S"], ["이불솜 Q", "Duvet Q"], ["재고는 따로 세지 않습니다 — 글로만 남음", "stock is not tracked — kept as a message only"], ["실사 저장", "Save count"], ["입고 저장", "Save incoming"], ["본관에 실사 저장", "Save count · Main"], ["신관에 실사 저장", "Save count · New wing"], ["본관에 입고 저장", "Save incoming · Main"], ["신관에 입고 저장", "Save incoming · New wing"],
    ["최근 실사 · 입고", "Recent counts · incoming"], ["잘못 적었으면 그 줄에서 [고치기] · [취소] — 지워지지 않고 고친 사람이 남습니다.", "Wrong entry? Tap [Edit] or [Cancel] on that line — nothing is deleted; who changed it stays on record."], ["0으로 기록:", "Recorded as 0:"], ["— 린넨실 수를 세고, 세탁 업체 수와 맞추고, 폐기를 확인하는 곳", "— count the linen room, match the laundry company's numbers, confirm discards"],
    // [web] 2026-12-18 결정 280 잠금 화면 접속 줄
    ["화면 잠김 — 부서를 고르면 다시 엽니다", "Screen locked — choose your department to open"], ["대기", "Waiting"],
    ["지금 할 일 ▶", "Do now ▶"], ["→ 다음:", "→ Next:"], ["① 수 적기", "① Count"], ["② 세탁 대조", "② Laundry check"], ["③ 폐기 확인", "③ Discard check"], ["명세 올 때", "when invoiced"],
    ["기준 설정", "Standards"], ["기본 수량 · 인실 · 인스펙 항목 — 가끔 · 부서장", "default counts · occupancy · inspection items — occasional · head"], ["끝난 분실물", "Finished lost items"],
    // [web] 2026-12-13 린넨 8품목(web/hk-linen.js ITEMS)
    ["바스 타월", "Bath towel"], ["페이스 타월", "Face towel"], ["매트리스 커버 퀸(침대)", "Mattress cover Queen (bed)"], ["매트리스 커버 퀸(토퍼)", "Mattress cover Queen (topper)"],
    ["매트리스 커버 싱글(침대)", "Mattress cover Single (bed)"], ["매트리스 커버 싱글(토퍼)", "Mattress cover Single (topper)"],
    ["퀸 토퍼 커버", "Queen topper cover"], ["싱글 토퍼 커버", "Single topper cover"], ["퀸 커버", "Queen cover"], ["싱글 커버", "Single cover"], ["침구 세트(예전)", "Bedding set (old)"], ["페이스북", "Facebook"], ["＋ 린넨", "+ Linen"], ["린넨 추가 기입", "Extra linen"], ["정비 중 더 갈은 수만 누릅니다(걷은 수 = 넣은 수). 청소 때 센 수에 더해집니다.", "Tap only the extra pieces you changed (taken out = put in). Added to the count from cleaning."],
    ["더 갈은 수를 누르세요", "Tap the extra pieces"], ["이 방 오늘 추가 기입", "Extra linen today in this room"], ["정비 중 린넨을 더 갈았을 때", "When you changed extra linen during cleaning"], ["바스", "Bath"], ["페이스", "Face"], ["생수", "Water"], ["롤휴지", "Toilet paper"], ["각티슈", "Tissue box"], ["베개", "Pillow"], ["이불", "Duvet"], ["토퍼", "Topper"],
    ["세제", "Detergent"], ["쓰레기봉투", "Trash bag"], ["옷걸이", "Hanger"], ["스팀다리미", "Steam iron"], ["발매트", "Bath mat"], ["아직 안 적음", "Not entered yet"], ["적기", "Enter"], ["오늘 수량 알리기", "Share today's count"], ["퇴실 뒤 돌아올 것 더하기", "Add items coming back after check-out"], ["회수함", "Returned"], ["일부만 · 못 받음", "Partly / not returned"], ["새 방으로 가져감", "Moved to new room"], ["회수 취소", "Undo return"], ["토퍼 세트", "Topper set"], ["확인 전", "Not checked yet"], ["고치기", "Edit"], ["발향기", "Scent diffuser"], ["사용 수건 수거", "Collect used towels"],
    ["문고리+벨링", "Door handle + bell"], ["직접 전달(벨링)", "Ring bell, hand over"], ["부재중 입실", "Guest out, enter"], ["프론트로", "To front desk"], ["문고리", "Door handle"],
    ["큰", "Large"], ["작은", "Small"],
    // 객실 창
    ["투숙 날짜", "Stay dates"], ["룸타입", "Room type"], ["오늘 퇴실", "check-out today"], ["투숙 없음", "no stay"], ["정보 없음 · 예약표를 반영하면 입실일~퇴실일이 나옵니다", "No info · load the reservation sheet to see check-in~check-out"], ["성함 · 연락처는 프론트 · 관리만 봄", "name · contact: Front · Admin only"], ["투숙 기간", "Stay period"], ["투숙 중", "in house"], ["다음 입실", "Next check-in"], ["오늘 밤이 마지막", "last night tonight"], ["전후 숙박 접기", "Hide other stays"], ["전후 숙박", "Other stays"],
    ["직접 추가", "added manually"], ["예약표 표기 칸(UHC·Miss 등)", "sheet mark (UHC/Miss)"], ["기준 투숙·예정 없음 (예약표 반영 범위 안에서)", "no stay or booking (within sheet range)"],
    ["월 경계 표시를 읽지 못한 파일이라 월말·월초에 걸친 숙박은 둘로 나뉘어 보일 수 있습니다.", "Month-border marks were not read; stays across month end may appear split."],
    ["열린 이슈가 없습니다.", "No open issues."], ["열린 이슈", "Open issues"], ["인수인계 정리", "Handover notes"], ["최근 24시간 동안 이 객실의 처리 기록이 없습니다.", "No activity in the last 24 hours."], ["최근 24시간", "last 24 h"],
    ["부서별 비고", "Notes by department"], ["이 객실로 업무 등록", "New task for this room"], ["이 객실 예약 추가", "Add booking"], ["청소·재실 탭에서 처리", "Open in Cleaning"], ["청소표 탭에서 처리", "Open in Cleaning sheet"], ["비어 있음", "Empty"],
    ["세 부서 모두 볼 수 있고, 각 부서는 자기 칸만 고칠 수 있습니다. 카드번호·비밀번호는 자동으로 가려집니다. 투숙객 이름·연락처는 적지 마십시오.", "All departments can read; each edits only its own note. Card numbers and passwords are hidden automatically. Do not write guest names or contacts."],
    ["완료 대기", "Awaiting confirmation"], ["확인 필요", "Needs check"], ["기한 초과", "Overdue"], ["열린 업무", "open tasks"], ["업무", "task"],
    ["\"그 객실 청소 때 발견된 것 있나요?\"는 여기서 호수로 찾습니다. 고객 이름은 적지 않습니다. 사진 1장을 붙일 수 있습니다(선택).", "Search by room number or item. Do not write guest names. You can attach 1 photo (optional)."],
    ["분실물을 등록했습니다.", "item registered."], ["요청을 보냈습니다.", "request sent."], ["재고를 저장했습니다.", "Stock saved."],
    ["객실 → 품목·수량 → 방법. 키핑 화면에 한/영으로 뜨고, 키핑이 그 요청에서 완료를 누르면 여기서 바로 보입니다.", "Room → items → method. Shows in Korean/English for housekeeping; when they press Done it shows here."],
    ["재실: 안내 발송 → 고객 회신(시간 / 청소 X / 무응답) → 키핑 확인 → 완료. 무응답은 청소하지 않습니다. 퇴실: 퇴실 완료 → 키핑 확인 → 완료. 비밀번호를 제공한 객실은 퇴실 완료 때 비번 변경 업무가 생깁니다.", "Stay-over: Front messages guest → guest replies (time / no cleaning / no reply) → HK OK → Done. No reply = no cleaning. Check-out: Front marks checked out → HK OK → Done."],
    ["실. 프로그램(PMS) 재실 수와 다르면 예약표를 확인해 주십시오.", " rooms. If this differs from the PMS in-house count, check the reservation sheet."],
    ["전날 밤 투숙", "Last night in-house"], ["오늘 밤 투숙", "tonight in-house"], ["실 = ", " rooms = "],
    ["서버에 연결되지 않아 이 브라우저에만 저장됩니다. 다른 기기에서는 보이지 않습니다.", "Not connected to the shared DB: saved in this browser only, not visible on other devices."],
    ["기록은 이 페이지의 서버에 저장됩니다. 1인 시험판이며 역할은 화면 위에서 바꿉니다. 실제 투숙객 정보는 넣지 마십시오.", "Records are saved in this page's shared DB. Do not enter real guest information."],
    ["수정", "Edit"], ["쓰기", "Write"], ["취소", "Cancel"], ["닫기", "Close"], ["완료", "Done"], ["확인", "OK"], ["긴급", "Urgent"], ["불출", "Supplies"], ["비고", "Note"],
    // ---- 현장 단순 화면 묶음(키핑 일반 직원, 2026-12-06) — js/app.js fsView · 설계 7-7. 단순 화면에 보이는 말은 모두 이 묶음(과 위의 청소 종류 · 요청 종류)에 둔다.
    //      자동 시험 tools/qa/ui-fieldsimple.js가 영문 화면에 한글이 남는지(사전 밖 문장) 확인한다. 사람이 쓴 글(메모 · 이름)은 번역하지 않는다
    ["← 옆으로 밀면 나머지 방 →", "← Scroll sideways for more rooms →"], ["근무 끝을 눌렀나요?", "Did you end your shift?"], ["근무 시작", "Start shift"], ["근무 끝", "End shift"], ["근무를 시작합니다.", "starting your shift."], ["(내 담당 방)", "(my rooms)"], ["나중에", "Later"], ["님,", ","],
    ["다음: 부서장이 방을 주면 「내 방」에 나옵니다", "Next: rooms your supervisor gives you appear under My rooms"], ["근무 시작을 누르세요", "Tap Start shift"],
    ["맡긴 것 없음", "Nothing sent"], ["손님께 다시 안내", "tell the guest again"], ["다른 부서에 맡기기", "Send to another team"], ["내가 처리할 것", "My to-do"], ["더 거르기", "More filters"],
    ["남은 방", "Left"], ["끝난 방", "Done"], ["배정 대기", "Waiting for rooms"], ["내 방 불러오는 중", "Loading your rooms"], ["잠시만 기다려 주세요", "One moment, please"], ["전체 방 보기", "Show all rooms"], ["전체 방입니다", "— all rooms"], ["근무 동을 골라 주세요", "Choose your building"], ["잘못 골랐으면 [근무 끝]을 누르고 다시 근무 시작을 누르면 됩니다.", "Wrong building? Tap [End shift], then start your shift again."], ["고른 동의 방만 보입니다", "You will see only that building"], ["다른 동에 내 계정으로 배정된 방", "Rooms assigned to you in the other building"], ["부서장에게 이 번호를 알려 주세요", "Tell your team leader these numbers"], ["보기만", "view only"], ["뒤로", "Back"], ["부서장 배정 전입니다", "Your team lead has not assigned rooms yet"], ["부서장 · 하우스맨이 배정하면 여기에 뜹니다", "Your rooms appear here once the team lead or houseman assigns them"], ["배정 안 된 방입니다. 담당은 부서장 · 하우스맨이 정합니다 — 맡아야 하면 커맨드 센터로 요청해 주세요.", "Unassigned room. The team lead or houseman assigns rooms — ask in the Command Center if you should take it."], ["새 내용", "New"], ["새로 배정됨", "Newly assigned"], ["다른 담당으로 바뀜", "Moved to another person"], ["담당 없음으로 바뀜", "Unassigned"], ["배정이 바뀌었습니다", "Your rooms changed"],
    ["▶ 시작", "▶ Start"], ["✔ 끝", "✔ Finished"], ["✔ 입실 가능", "✔ Room ready"], ["✔ 청소 완료", "✔ Done"], ["손님 나감 ▶ 시작", "Guest left ▶ Start"], ["손님 있음 → 프론트", "Guest inside → Front desk"], ["담당 없는 방", "Unassigned room"], 
    ["들어가지 마세요", "Do not enter"], ["이후 가능", "or later"], ["프론트 답 기다림", "Waiting for front desk"], ["수리 중 · 부서장 확인", "Repair open · team lead will release"], ["수리 중", "Under repair"], ["⏳ 기다림", "⏳ Waiting"],
    ["시간 미정", "Time not set"], ["복귀 모름", "Return time unknown"], ["✔ 모두 끝났습니다", "✔ All done"], ["로그아웃", "Log out"],
    ["⚠ 문제 알리기", "⚠ Problem"], ["🙋 도움", "🙋 Help"], ["방 고르기", "Room"], ["방 없음", "No room"], ["방을 골라 주세요", "Choose a room"],
    // 2026-12-07 고장 신고 사진 1장(0038)
    ["📷 사진 1장(선택)", "📷 1 photo (optional)"], ["손님 얼굴 · 문서 · 도어락 화면은 찍지 마세요. 사진은 1년 뒤 자동으로 지워집니다.", "Do not photograph guests' faces, documents or door-lock screens. Photos are deleted automatically after 1 year."],
    ["✓ 사진 1장", "✓ 1 photo"], ["↓ 그림을 누르면 사진과 함께 보냅니다", "↓ Tap a picture to send it with the photo"], ["빼기", "Remove"],
    ["사진을 올리지 못했습니다. 업무는 보냈습니다.", "The photo was not uploaded. The report was sent."], ["다시 올리기", "Upload again"], ["사진 없이 두기", "Leave without photo"],
    ["📷 사진 보기", "📷 View photo"], ["📷 사진은 1년이 지나 지워졌습니다", "📷 Photo deleted after 1 year"], ["📷 사진 1장 · 올린 사람 · 시설 · 부서장급만 볼 수 있습니다", "📷 1 photo · only the sender, facilities and managers can view it"],
    ["📷 사진", "📷 Photo"], [" · 사진 1장", " · 1 photo"], [" · 사진은 올리지 못했습니다", " · photo not uploaded"],
    // 2026-12-09 업무 사진(결정 106 · 0049): 완료 사진 · 분실물 사진
    ["↓ 그림을 누르면 사진과 함께 완료 보고합니다", "↓ Tap a picture to report done with the photo"], ["↓ 완료 단추를 누르면 사진과 함께 저장합니다", "↓ Tap the finish button to save it with the photo"],
    ["대신 해결함]을 누르면 사진과 함께 저장합니다", "resolved for them] saves it with the photo"], ["키핑이 갖다 드리면 완료로 바뀝니다", "Turns to Done when Housekeeping delivers"], ["키핑 대신 갖다 드림", "I delivered it for Housekeeping"], ["시설 대신 해결함", "Resolved for Engineering"], ["키핑 대신 해결함", "Resolved for Housekeeping"], ["→ 손님께 다시 안내", "→ tell the guest again"], ["↓ [분실물 등록]을 누르면 사진과 함께 저장합니다", "↓ Tap [Register item] to save it with the photo"],
    [" · 사진 1장 붙임", " · 1 photo attached"], [" · 사진은 3장까지라 붙이지 않았습니다", " · photo not attached (3 at most)"],
    ["사진을 올리지 못했습니다. 완료는 저장했습니다.", "The photo was not uploaded. The completion was saved."], ["사진을 올리지 못했습니다. 분실물은 등록했습니다.", "The photo was not uploaded. The lost item was recorded."],
    ["📷 완료 사진 보기", "📷 View completion photo"], ["📷 사진만", "📷 Photos only"], ["📷 완료 사진은 지워졌습니다", "📷 Completion photo deleted"], ["📷 완료 사진은 1년이 지나 지워졌습니다", "📷 Completion photo deleted after 1 year"],
    ["사진 있음(옛 기록 · 파일 없음)", "Photo noted (old record · no file)"], ["신분증 · 카드 앞면은 찍지 마세요.", "Do not photograph ID cards or the front of bank cards."], ["분실물은 신분증 · 카드 앞면을 찍지 마세요.", "For lost items, do not photograph ID cards or the front of bank cards."],
    ["이 사진을 지울까요? 되돌릴 수 없습니다. 지운 것은 기록에 남습니다.", "Delete this photo? This cannot be undone. The deletion is kept on record."],
    ["✓ 사진을 지웠습니다 · 기록에 남겼습니다", "✓ Photo deleted · recorded"], ["✓ 사진을 지웠습니다 · 기록은 다음 로그인 때 남깁니다", "✓ Photo deleted · the record will be saved at the next sign-in"],
    ["이미 사진이 있습니다", "A photo is already attached"], ["분실물을 등록했습니다 ·", "item registered ·"],
    ["사진을 붙였습니다", "photo attached"], ["사진은 올리지 못했습니다", "photo not uploaded"], ["✓ 사진을 올렸습니다", "✓ Photo uploaded"], ["사진을 올리지 못했습니다. 잠시 뒤 다시 눌러 주세요", "Photo not uploaded. Please try again shortly"],
    ["사진 파일이 아닙니다", "Not a photo file"], ["사진을 읽지 못했습니다", "Could not read the photo"], ["사진이 너무 큽니다", "The photo is too large"], ["이 업무에는 이미 사진이 있습니다", "This task already has a photo"],
    ["사진을 불러오지 못했습니다(볼 수 없는 사진이거나 지워졌습니다)", "Could not load the photo (not viewable or deleted)"], ["사진이 없습니다", "No photo"],
    ["사진 지우기", "Delete photo"], ["📷 사진은 지워졌습니다", "📷 Photo deleted"], ["이 사진을 지울까요? 되돌릴 수 없습니다. 지운 것은 업무 이력에 남습니다.", "Delete this photo? This cannot be undone. The deletion is kept in the task history."],
    ["사진을 지우지 못했습니다", "Could not delete the photo"], ["✓ 사진을 지웠습니다 · 업무 이력에 남겼습니다", "✓ Photo deleted · recorded in the task history"], ["✓ 사진을 지웠습니다 · 이력은 다음 로그인 때 남깁니다", "✓ Photo deleted · the history line will be saved at the next sign-in"],
    ["전기·조명", "Light / power"], ["물·배관", "Water / plumbing"], ["냉난방", "Heating / cooling"], ["TV·기기", "TV / devices"], ["가구·파손", "Furniture / damage"], ["분실물 발견", "Lost item found"],
    ["도움 필요", "Need help"], ["린넨 부족", "Linen short"], ["비품 부족", "Supplies short"],
    ["손님 나감 · 청소 시작", "Guest left · cleaning started"], ["프론트에 알렸습니다", "Front desk notified"], ["시설에 알렸습니다", "Facilities notified"], ["부서장에게 알렸습니다", "Team lead notified"], ["이미 알렸습니다", "already reported"],
    // 2026-12-09 인스펙 PR ②: [발견] 줄의 등록 칸(사진 · 보관 위치) · 프론트 「새 분실물」 줄 · [받았음]
    ["↓ [등록]을 누르면 사진과 함께 기록합니다", "↓ Tap [Register] to record it with the photo"], ["본관 프론트에 두세요", "leave it at the main front desk"], ["신관 프론트에 두세요", "leave it at the new-wing front desk"],
    ["객실 냉장고에 두세요", "leave it in the room fridge"], ["보관 위치: 기타", "stored at: other"],
    /* 2026-12-09 인스펙 PR ③ — 부서장 「오늘 인스펙」 · 「인스펙 안 된 방」 · 인스펙만 · CSV */
    ["아직 끝난 인스펙이 없습니다.", "No inspections finished yet."], [" — 항목을 읽지 않고 누른 것일 수 있습니다. [방별로 보기]에서 확인하세요.", " — items may have been tapped without reading. See [By room]."],
    ["방별로 보기", "By room"], ["접기", "Hide"], ["오늘 인스펙", "Today's inspections"], ["인스펙만", "Inspection only"], ["너무 빠름", "Too fast"],
    ["인스펙 안 된 방이 없습니다", "no rooms left to inspect"], ["남은 인스펙 안 된 방", "not inspected yet:"], ["인스펙 안 된 방 확인 중…", "Checking rooms not inspected…"], ["인스펙 안 된 방을 확인하지 못했습니다.", "Could not check rooms not inspected."],
    ["인스펙 안 된 방", "Rooms not inspected"], ["다시 확인", "Check again"], ["방금 다시 확인하지 못해 조금 전 값입니다.", "Could not refresh — showing the last result."],
    ["일 동안 인스펙 기록이 없는 방입니다.", " days: no inspection record."], ["일 안에 모든 방을 인스펙했습니다.", " days: every room inspected."],
    ["「인스펙 안 된 방」은 인스펙을 켠 지 ", "[Rooms not inspected] starts "], ["일 뒤부터 알립니다(", " days after inspection is turned on ("], ["일 남음).", " days left)."],
    [" 청소가 없는 방은 [인스펙 ▶]으로 인스펙만 합니다. 손님이 있는 방(재실)은 청소 때 함께 합니다.", " Use [Inspect ▶] for rooms with no cleaning. Occupied rooms are inspected when cleaned."],
    ["청소 없이 인스펙만", "inspection only (no cleaning)"], ["누르던 답이 있습니다 · 이어 하기", "Saved answers · continue"], ["지금은 알릴 방이 없습니다.", "Nothing to show now."], ["확인 중…", "Checking…"], ["확인하지 못했습니다.", "Could not check."],
    ["인스펙 기록은 키핑 부서장 · 책임 매니저가 내려받습니다.", "Inspection records are downloaded by the housekeeping lead."], ["인스펙 기록", "Inspection records"],
    ["날짜가 바뀌었습니다 — 창을 닫고 「인스펙 안 된 방」을 다시 열어 주세요", "The date changed — close this and open [Rooms not inspected] again"],
    ["남은 새 분실물", "New lost items left:"], ["프론트 받기 전", "Front desk has not received it yet"], ["새 분실물", "New lost items"], ["받았음을 취소했습니다 — 다시 「새 분실물」로 보입니다", "Receipt undone — it shows as a new lost item again"],
    ["받았음 취소", "Undo received"], ["받았음", "Received"], ["분실물 받았습니다", "lost item received"], ["· 받음 ", "· received "], ["— [보기]에서 확인하세요", "— see [View]"], ["분실물 보관 위치:", "lost item stored at:"],
    ["✓ 확인했습니다", "✓ Got it"], ["확인했습니다", "Got it"], ["분실물 기록", "Lost item recorded"], ["린넨실 분실물 카트에 두세요", "put it on the lost-item cart in the linen room"], ["저장됨", "Saved"],
    ["되돌리기", "Undo"], ["퇴실 확인·청소 시작으로 바꿨습니다. 프론트에 알림이 갑니다", "Guest left · cleaning started. Front desk is notified"], ["청소 시작으로 바꿨습니다", "Cleaning started"], ["인스펙 대기로 바꿨습니다", "Cleaning finished"],
    ["입실 가능으로 바꿨습니다. 프론트에 바로 알림이 갑니다", "Room ready. Front desk is notified"], ["청소 완료로 바꿨습니다", "Cleaning done"], ["인스펙 완료 — VIP 객실이라 부서장·관리자 VIP 인스펙 후 입실 가능이 됩니다", "Finished — VIP room: ready after the team lead's VIP inspection"],
    // ---- 시설 단순 화면 묶음(시설 일반 직원, 2026-12-06) — js/app.js fmView · 설계 5장. 자동 시험 tools/qa/ui-fieldsimple-fm.js가 영문 화면에 한글이 남는지 확인한다
    ["프론트가 대신 처리한 일", "Done by Front Desk"], ["우리 부서가 없는 시간에 프론트가 직접 끝낸 일입니다(최근 24시간). 다시 할 필요는 없고, 보고 알아 두면 됩니다.", "Front Desk finished these while your team was away (last 24 hours). Nothing to redo — just take note."], ["프론트 처리", "Front Desk"],
    ["아주 더러운 방(더티룸)일 때만 누릅니다. 다시 누르면 꺼집니다", "Tap only for a very dirty room. Tap again to turn off"], ["더티룸으로 표시했습니다 → 다음: [청소 완료]를 누르면 함께 기록됩니다(다시 누르면 꺼짐).", "Marked as dirty room → next: tap [Cleaned] to save it (tap again to turn off)."], ["더티룸 표시를 껐습니다.", "Dirty room mark turned off."], ["완료한 방의 더티룸 표시는 키핑 부서장 · 책임 매니저가 고칩니다.", "Only the housekeeping head or lead can change the dirty room mark after cleaning."], ["더티룸(정산: 재실 청소 1 + 배달 1)", "dirty room (billing: stay-over 1 + delivery 1)"], ["✓ 더티룸 켜짐", "✓ Dirty room ON"], ["아주 더러운 방(더티룸)일 때만 · 청소 정산에 배달 1이 더해집니다", "Only for a very dirty room · adds 1 delivery to cleaning billing"], ["✓ 더티룸", "✓ Dirty room"], ["더티룸", "Dirty room"], ["걷음(세탁으로 나감)", "Collected (to laundry)"], ["걷음", "Collected"], ["린넨: [청소 끝]을 누르고 [이상 없음] 1번, 다르면 고칩니다", "Linen: tap [Cleaned], then [All normal] once — change only if different"], ["린넨: [완료]를 누르고 [이상 없음] 1번, 다르면 고칩니다", "Linen: tap [Done], then [All normal] once — change only if different"],
    ["린넨 세기 — 걷은 것 · 넣은 것", "Count linen — taken out · put in"], ["실제로 센 수를 누릅니다. 회색 \"기본\"은 참고입니다(기본과 2개 넘게 다르면 부서장 화면에 모입니다).", "Tap the number you actually counted. Grey \"default\" is for reference (more than 2 off goes to the head's screen)."],
    ["① 걷은 것(세탁으로 나감)", "① Taken out (to laundry)"], ["② 넣은 것", "② Put in"], ["이번 청소 해당 없음 · 0", "Not in this cleaning · 0"], ["넣었음", "I put some"], ["다르게 넣었음", "Put in a different number"], ["투입 = 회수와 같음", "Put in = same as taken out"], ["회수와 같음", "Same as taken out"],
    ["걷은 수를 누르세요: ", "Tap taken-out numbers: "], ["넣은 수를 누르세요(같으면 [회수와 같음]): ", "Tap put-in numbers (same? [Same as taken out]): "], ["바꿨으면 펼치기", "Changed some? Open"],   // 2026-12-14 청소 기록 안내 줄 · 접은 해당 없음 줄
    // 2026-12-22 린넨 = 기본대로 1번 + 다를 때만(web/hk-linen.js countDlg)
    ["린넨 기록", "Linen record"], ["이 방 기본", "Room default"], ["이상 없음 — 기본대로", "All normal — as default"], ["(이번 숙박에 더 드린 수건 포함)", "(includes extra towels given during this stay)"], ["걷은 것", "Taken out"],
    ["기본 수량 없음 — 이 품목은 센 수를 누릅니다(걷은 수 = 넣은 수)", "No default set — tap the number you counted (taken out = put in)"], ["다른 품목만 − / + 로 고칩니다.", "Change only the items that differ with − / +."],
    ["걷은 수는 기본대로입니다.", "Taken out stays standard."], ["걷은 수는 넣은 수와 같습니다.", "Taken out = put in."], ["걷은 수도 다름 ▸", "Taken out differs too ▸"], ["기록할 값", "Will save"], ["넣은 것 = 걷은 것", "Put in = taken out"], ["린넨을 먼저 고르세요", "Choose linen first"],
    ["린넨: [이상 없음] 또는 [다르게 넣었음]을 누르세요", "Linen: tap [All normal] or [Put in a different number]"], ["기본 수량이 없는 품목을 누르세요: ", "Tap numbers for items with no default: "], ["다른 품목의 수를 고치세요(같으면 [이상 없음])", "Change the items that differ (same? tap [All normal])"],
    ["(기본대로)", "(as default)"], ["✔ 기록할 준비 됨", "✔ Ready"], ["고르기 전", "Not chosen"],
    ["걷은 수를 모두 누르세요", "Tap all taken-out numbers"], ["넣은 수를 모두 누르세요", "Tap all put-in numbers"], ["(기본과 다름)", "(differs from default)"],
    ["객실 밖(린넨실 등)에서 발견했으면 객실 없이 적습니다.", "If found outside a room (linen room etc.), save without a room."], ["폐기를 적었습니다. 부서장이 확인하면 반영됩니다.", "discard saved. It counts after the head checks it."],
    ["찢어지거나 못 쓰는 린넨이 있으면", "If any linen is torn or unusable,"], ["못 쓰거나 더럽거나 없어진 린넨이 있으면", "If any linen is unusable, dirty or missing,"], ["폐기 · 오염 · 분실", "Linen issue"], ["내가 적은 폐기 · 오염 · 분실", "My linen issues"], ["(이 방으로 적히고, 저장하면 여기로 돌아옵니다)", "(saved for this room, then you come back here)"], ["내가 적은 폐기", "My discards"], ["폐기 · 오염 · 분실 적기", "Linen issue"], ["세탁해 다시 씁니다 — 재고는 그대로", "Washed and used again — stock unchanged"], ["찾지 못했습니다", "Not found"], ["버립니다", "Thrown away"], ["오염(못 씀)", "Soiled (unusable)"], ["재고 그대로", "Stock unchanged"], ["오염을 적었습니다. 세탁해 다시 쓰므로 재고는 그대로입니다.", "soiled saved. It is washed and used again, stock unchanged."], ["분실을 적었습니다. 부서장이 확인하면 총재고에서 빠집니다.", "lost saved. It leaves the stock after the head checks it."], ["③ 사진", "③ Photo"], ["폐기 적기", "Discard linen"], ["확인 대기", "Waiting check"], ["돌려보냄", "Sent back"], ["① 품목", "① Item"], ["② 수량", "② Count"], ["③ 사유", "③ Reason"], ["④ 사진", "④ Photo"], ["(선택 — 없어도 저장됩니다)", "(optional — you can save without it)"], ["↓ [저장]을 누르면 사진과 함께 저장합니다", "↓ Tap [Save] to save it with the photo"], ["사진을 올리지 못했습니다. 폐기는 적었습니다.", "The photo was not uploaded. The discard was saved."], ["사진 없음", "No photo"], ["품목을 고르세요", "Pick an item"], ["사유를 고르세요", "Pick a reason"],
    ["매트리스 커버", "Mattress cover"], ["이불 커버", "Duvet cover"], ["베개 커버", "Pillow cover"], ["찢어짐", "Torn"], ["변색", "Stained"], ["남의 것", "Not ours"], ["오염", "Soiled"],
    ["삭제·해제되었습니다", "deleted / cleared"], ["취소되었습니다", "cancelled"], ["등록되었습니다", "registered"], ["수정되었습니다", "updated"], ["처리되었습니다", "done"], ["저장되었습니다", "saved"],   // 공통 저장 알림(okWord)
    // 2026-12-09 인스펙(룸메이드 청소 인스펙션 — web/hk-insp.js). 항목 글 · 구역 이름은 기준표 값이라 번역하지 않는다(항목마다 영어 글 칸은 따로)
    ["인스펙 결과", "Inspection result"], ["인스펙 완료 → 입실 가능", "Inspected → ready"], ["인스펙 완료 · 입실 가능", "Inspected · ready"], ["인스펙 완료", "Inspected"], ["인스펙하기", "Inspect"], ["인스펙을 기다리고 있습니다.", "Waiting for inspection."], ["청소·인스펙 먼저", "Clean & inspect first"], ["인스펙 항목", "Inspection items"], ["인스펙 켜기", "Turn inspection on"], ["인스펙 끄기", "Turn inspection off"], [" · 이어 하기", " · continue"], ["인스펙 끝", "Inspection done"], ["인스펙", "Inspection"], ["청소 시작 전 확인", "Check before you start"], ["인스펙 ▶", "Inspect ▶"], ["✔ 인스펙 끝", "✔ Inspection done"], ["확인 · 청소 계속", "OK · keep cleaning"], ["다음 구역 ▶", "Next area ▶"],
    ["시설에 알리는 중…", "Telling maintenance…"], ["알리지 못했습니다", "Could not send"], ["다시 알리기", "Send again"], ["시설에 알리지 못한 문제가 있습니다 — [다시 알리기]를 눌러 주세요", "A problem was not sent to maintenance — tap [Send again]"], ["물건(선택)", "Item (optional)"], ["특이 사항 글을 적어 주세요", "Please write the note"], ["특이 사항", "Note"], ["분실물 [등록]을 눌러 주세요", "Tap [Register] for the lost item"],
    ["나머지 항목은 청소를 마친 뒤 [인스펙 ▶]에서 확인합니다.", "Check the rest in [Inspect ▶] after cleaning."], ["모두 확인했습니다.", "All checked."], ["끝나지 않은 시설 업무 ", "Open maintenance jobs: "], ["건 — 인스펙만 저장됩니다. 입실 가능은 부서장이 확인합니다.", " — only the inspection is saved. The team lead releases the room."],
    // 2026-12-19 결정 360 = 가(P4): 청소 기록 창 단계 번호를 실제 순서대로(① 수건 · 린넨 → ② 인스펙) — 아래 옛 번호 문장도 남겨 둠(다른 화면 · 옛 자료)
    ["② 인스펙 → ① 수건 · 린넨 → [청소 완료]. 창을 닫아도 누른 것은 남습니다.", "② Inspection → ① Towels · linen → [Done]. What you tapped stays even if you close this."], ["청소 끝을 저장했습니다. 이제 ② 인스펙을 모두 누르고 [✔ 인스펙 완료] → 그다음 [✔ 입실 가능].", "Cleaning finished is saved. Now tap all of ② Inspection and [✔ Inspection done] → then [✔ Room ready]."], ["청소 끝을 저장했습니다. 이제 ② 인스펙을 모두 누르고 [✔ 인스펙 완료 · 입실 가능] 1번이면 끝.", "Cleaning finished is saved. Now tap all of ② Inspection, then [✔ Inspected · ready] once and you are done."], ["청소 끝을 저장했습니다. 이제 ② 인스펙을 모두 누르고 [✔ 인스펙 완료] → 시설 업무가 끝나면 부서장이 입실 가능", "Cleaning finished is saved. Now tap all of ② Inspection and [✔ Inspection done] → the team lead releases the room after the repair"], ["① 수건 · 린넨을 고르고 [✔ 청소 완료] → ② 인스펙을 마치고 [✔ 인스펙 완료 · 입실 가능]. 창을 닫아도 누른 것은 남습니다.", "Choose ① Towels · linen and [✔ Done] → finish ② Inspection and [✔ Inspected · ready]. What you tapped stays even if you close this."], ["① 수건 · 린넨을 고르고 [✔ 청소 완료] → ② 인스펙을 마치고 [✔ 인스펙 완료]. 창을 닫아도 누른 것은 남습니다.", "Choose ① Towels · linen and [✔ Done] → finish ② Inspection and [✔ Inspection done]. What you tapped stays even if you close this."], ["① 수건 · 린넨을 고르고 [✔ 청소 완료] → ② 인스펙을 마치고 [✔ 인스펙 완료] → [✔ 입실 가능]. 창을 닫아도 누른 것은 남습니다.", "Choose ① Towels · linen and [✔ Done] → finish ② Inspection and [✔ Inspection done] → [✔ Room ready]. What you tapped stays even if you close this."], ["② 인스펙 → ① 수건 · 린넨 → [✔ 청소 완료]. 창을 닫아도 누른 것은 남습니다.", "② Inspection → ① Towels · linen → [✔ Done]. What you tapped stays even if you close this."], ["① 수건 · 린넨", "① Towels · linen"], ["② 인스펙", "② Inspection"],
    ["① 수건 · 린넨 → ② 인스펙 → [✔ 청소 완료]. 창을 닫아도 누른 것은 남습니다.", "① Towels · linen → ② Inspection → [✔ Done]. What you tapped stays even if you close this."],
    ["① 수건 · 린넨을 고르고 [✔ 청소 완료] → ② 인스펙 체크 → [✔ 체크 끝 · 인스펙 대기]. 창을 닫아도 누른 것은 남습니다.", "Choose ① Towels · linen and [✔ Done] → check ② Inspection → [✔ Check done · wait for inspection]. What you tapped stays even if you close this."],
    ["청소 끝을 저장했습니다. 이제 ② 인스펙 항목을 모두 체크하고 [✔ 체크 끝 · 인스펙 대기] → 부서장 · 하우스맨이 확인합니다.", "Cleaning finished is saved. Now check all ② Inspection items and tap [✔ Check done · wait for inspection] → the team lead or houseman checks."],
    ["수건 · 린넨", "Towels · linen"],
    ["수건 · 린넨을 고르고 [✔ 청소 완료]. 창을 닫아도 누른 것은 남습니다.", "Choose towels · linen and tap [✔ Done]. What you tapped stays even if you close this."],
    ["일 동안 인스펙 · 청소 기록이 없는 방입니다.", " days: no inspection or cleaning record."], ["일 안에 모든 방을 인스펙 · 청소했습니다.", " days: every room inspected or cleaned."],
    [" 청소가 없는 방은 [인스펙 ▶]으로 인스펙만 합니다. 손님이 있는 방(재실)은 재실 청소를 마치면 목록에서 빠집니다.", " Use [Inspect ▶] for rooms with no cleaning. Occupied rooms (stay-over) drop off the list once their stay-over cleaning is done."],
    // 청소 작업 화면(2026-12-12 — js/app.js workDraw): 청소 시작 → 인스펙 · 수건 · 청소 완료 한 화면
    ["① 인스펙 → ② 수건 · 린넨 → [청소 완료]. 창을 닫아도 누른 것은 남습니다.", "① Inspection → ② Towels · linen → [Done]. What you tapped stays even if you close this."], ["인스펙 항목이 아직 없습니다. 키핑 부서장이 「재고」 화면에서 넣으면 여기에 나옵니다.", "No inspection items yet. They appear here once the housekeeping lead adds them in Stock."], ["이 방은 린넨 기본 수량이 없어 기록하지 않습니다. 키핑 부서장이 「재고」 화면 린넨 기준표에서 넣습니다.", "No linen default for this room, so no count. The housekeeping lead adds it in the Stock linen table."],
    ["실제로 센 수를 누릅니다. 회색 \"기본\"은 참고입니다.", "Tap the number you counted. Grey \"default\" is for reference."], ["걷은 것(세탁으로 나감)", "Taken out (to laundry)"], ["넣은 것", "Put in"], ["걷은 수건 · 린넨 수를 모두 누르세요", "Tap all taken-out towel · linen numbers"], ["넣은 수를 모두 누르세요(같으면 [회수와 같음])", "Tap all put-in numbers (or [Same as taken out])"],
    ["린넨: [▶ 시작]을 누르고 [이상 없음] 1번, 다르면 고칩니다", "Linen: tap [▶ Start], then [All normal] once — change only if different"], ["린넨: 「청소 기록」에서 [이상 없음] 1번, 다르면 고칩니다", "Linen: tap [All normal] once in Cleaning record — change only if different"],
    ["✔ 청소 완료 → 입실 가능", "✔ Done → room ready"],
    ["청소 끝을 저장했습니다. 이제 ① 인스펙을 모두 누르고 [✔ 인스펙 완료] → 그다음 [✔ 입실 가능].", "Cleaning finished is saved. Now tap all of ① Inspection and [✔ Inspection done] → then [✔ Room ready]."],
    // 2026-12-15 결정 223: [인스펙 완료]가 입실 가능까지 함께
    ["청소 끝을 저장했습니다. 이제 ① 인스펙을 모두 누르고 [✔ 인스펙 완료 · 입실 가능] 1번이면 끝.", "Cleaning finished is saved. Now tap all of ① Inspection, then [✔ Inspected · ready] once and you are done."],
    ["청소 끝을 저장했습니다. 이제 ① 인스펙을 모두 누르고 [✔ 인스펙 완료] → 시설 업무가 끝나면 부서장이 입실 가능", "Cleaning finished is saved. Now tap all of ① Inspection and [✔ Inspection done] → the team lead releases the room after the repair"],
    ["② 수건 · 린넨을 세고 [✔ 청소 완료] → ① 인스펙을 마치고 [✔ 인스펙 완료 · 입실 가능]. 창을 닫아도 누른 것은 남습니다.", "Count ② Towels · linen and [✔ Done] → finish ① Inspection and [✔ Inspected · ready]. What you tapped stays even if you close this."],
    ["② 수건 · 린넨을 세고 [✔ 청소 완료] → ① 인스펙을 마치고 [✔ 인스펙 완료]. 창을 닫아도 누른 것은 남습니다.", "Count ② Towels · linen and [✔ Done] → finish ① Inspection and [✔ Inspection done]. What you tapped stays even if you close this."],
    ["줄을 눌러 체크 목록을 보고 [✔ 인스펙 완료 · 입실 가능]을 누릅니다.", "Tap a row, check the list and tap [✔ Inspected · ready]."],
    ["✔ 인스펙 완료 · 입실 가능", "✔ Inspected · ready"],
    ["② 수건 · 린넨을 세고 [✔ 청소 완료] → ① 인스펙을 마치고 [✔ 인스펙 완료] → [✔ 입실 가능]. 창을 닫아도 누른 것은 남습니다.", "Count ② Towels · linen and [✔ Done] → finish ① Inspection and [✔ Inspection done] → [✔ Room ready]. What you tapped stays even if you close this."],
    ["① 인스펙 → ② 수건 · 린넨 → [✔ 청소 완료]. 창을 닫아도 누른 것은 남습니다.", "① Inspection → ② Towels · linen → [✔ Done]. What you tapped stays even if you close this."],
    ["✓ 청소 끝 · 수건 · 린넨 기록함", "✓ Cleaning finished · towels · linen recorded"], ["✔ 인스펙 완료", "✔ Inspection done"], ["건 — 입실 가능은 부서장이 확인합니다.", " — the team lead releases the room."], ["청소 기록 ▶", "Record cleaning ▶"], ["기록 이어 하기 ▶", "Continue record ▶"], ["모두 기록했습니다.", "All recorded."], ["② 수건 · 린넨", "② Towels · linen"], ["세는 중", "Counting"], ["같으면 위 단추 1번.", "If the same, tap the button above once."], ["다르게 넣었음 ▸", "Put in a different number ▸"], ["다르게 넣었으면 아래에서 누릅니다.", "If you put in a different number, tap below."], ["걷은 것을 다 누르면 [회수와 같음]이 켜집니다.", "[Same as taken out] turns on after all taken-out numbers."], ["✔ 다 셈", "✔ Counted"], ["7 이상", "7 or more"], ["① 인스펙", "① Inspection"], ["청소 기록", "Cleaning record"],
    ["건 — 청소 끝 · 인스펙만 저장됩니다. 입실 가능은 부서장이 확인합니다.", " — only cleaning-finished and inspection are saved. The team lead releases the room."],
    ["✓ 확인했습니다 — 청소를 마치면 [인스펙 ▶]을 누르세요", "✓ OK — after cleaning, tap [Inspect ▶]"], ["✓ 취소했습니다 — 시설 업무도 취소됐습니다", "✓ Cancelled — the maintenance job is cancelled too"], ["시설이 이미 시작했습니다 — 시설에 직접 알려 주세요", "Maintenance already started — please tell them directly"],
    [" — 입실 가능은 부서장이 확인합니다", " — the team lead releases the room"], ["문제 없음", "no problems"], ["너무 빠른 인스펙", "checked too fast"], ["문제 취소", "Cancel problem"],
    ["린넨 수량 고치기", "Change linen count"], ["수량 고치기", "Change count"], ["린넨", "Linen"], ["(고침)", "(changed)"], ["이대로", "Use this"], ["기본값으로", "Back to default"], ["침구 세트", "Bedding set"], ["침구", "Bedding"],
    ["인실 모르는 방 — 린넨 자동 기록 안 함", "Room size not set — linen is not recorded"], ["인실 기본 수량 없음 — 린넨 자동 기록 안 함", "-person default not set — linen is not recorded"], ["실제로 넣은 수와 다를 때만 고칩니다.", "Change only if you used a different number."], ["청소 끝 · 완료를 누를 때 이 수량이 함께 기록됩니다.", "This count is saved when you tap Done."],
    ["수량을 고쳤습니다. 청소 끝 · 완료를 누르면 함께 기록됩니다.", "Count changed. It is saved when you tap Done."], ["기본값으로 되돌렸습니다.", "Back to default."], ["기본값:", "Default:"], ["인실)", "-person)"], ["하나 줄이기", "one less"], ["하나 늘리기", "one more"],
    ["남은 일", "Left"], ["확인 기다림", "Waiting for check"], ["새 업무", "New tasks"], ["✔ 지금 할 일이 없습니다", "✔ Nothing to do right now"], ["위치 없음", "No location"],
    ["✔ 완료 보고", "✔ Report done"], ["▶ 다시 시작", "▶ Resume"], ["⏸ 보류", "⏸ Hold"], ["🚫 방 못 씀", "🚫 No use"], 
    // 2026-12-07 ERR-050 저장 실패 알림(js/store.js OPS.saveErr · js/app.js toast)
    ["저장하지 못했습니다 — ", "Not saved — "], ["지우지 못했습니다 — ", "Not deleted — "], ["불러오지 못했습니다 — ", "Could not load — "],
    ["인터넷이 끊겼습니다. 연결을 확인한 뒤 다시 보내 주세요.", "No internet. Check the connection and send again."],
    ["로그인이 끝났습니다. 다시 로그인한 뒤 눌러 주세요.", "You were signed out. Sign in and tap again."],
    ["이 계정에는 권한이 없습니다. 부서장에게 확인해 주세요.", "This account is not allowed to do this. Ask your manager."],
    ["서버에서 오류가 났습니다. 잠시 뒤 다시 보내 주세요. 계속되면 관리자에게 알려 주세요.", "Server error. Send again in a moment. If it keeps failing, tell a manager."],
    ["인터넷이 다시 연결됐습니다. [다시 보내기]를 눌러 주세요.", "Back online. Tap [Send again]."],
    ["화면이 바뀌었습니다. 이미 저장됐을 수 있으니 화면을 확인하고, 안 됐으면 그 단추를 다시 눌러 주세요.", "The screen has changed. It may already be saved. Check the screen, and tap the button again if it is not."],
    ["인스펙 항목이 아직 없습니다. [✔ 청소 완료]까지만 누르면 부서장 · 하우스맨이 방을 확인합니다.", "No inspection items yet. Just tap [✔ Done] — the head or houseman will check the room."],
    ["수건 · 린넨을 고르고 [✔ 청소 완료] → 부서장 · 하우스맨이 확인합니다. 창을 닫아도 누른 것은 남습니다.", "Choose towels & linen, then [✔ Done] → the head or houseman checks. Your taps stay if you close this."],
    ["퇴실 방 입실 가능은 부서장 · 하우스맨이 방을 확인하고 누릅니다.", "The head or houseman checks a check-out room and marks it ready."], ["청소 완료 → 부서장 · 하우스맨이 확인합니다", "Cleaning done → the head or houseman will check"],
    ["다시 청소", "Clean again"], ["아직 풀지 마세요", "Do not release yet"], ["이 방에 끝나지 않은 시설 업무가 있습니다", "Open repairs in this room:"],
    ["저장 안 됨 · 다시 보내기", "Not saved · Send again"], ["저장 안 됨", "Not saved"], ["고른 것은 그대로 있습니다.", "Your choices are still here."],
    ["어제 시작한 방", "Started yesterday"], ["이어서 끝내기", "Finish it"], ["끝내면 오늘 방으로 돌아갑니다", "Finish it to go back to today's rooms"], ["오늘 방", "Today's rooms"],
    ["다시 보내기", "Send again"],
    ["「중요」로 고정", "Pin as important"], ["고정 내리기", "Unpin"], ["중요", "Important"],
    ["채팅", "Chat"], ["수건만", "Towels only"],
    // 2026-12-07 앱 안 알림 소리(js/app.js Snd · sndSet)
    ["🔔 알림 소리 켬 — 새 업무 · 불출이 오면 이 소리가 납니다.", "🔔 Alert sound on — you will hear this sound when new work or a supply request arrives."],
    ["🔔 알림 소리 켬 — 새 업무 · 불출이 오면 소리가 납니다.", "🔔 Alert sound on — a sound plays when new work or a supply request arrives."],
    ["🔕 알림 소리 끔 — 화면 알림만 옵니다(진동은 그대로).", "🔕 Alert sound off — on-screen alerts only (vibration stays on)."],
    ["휴대폰 무음 모드이거나 화면이 꺼져 있으면 소리가 나지 않습니다.", "No sound if the phone is on silent or the screen is off."],
    ["🔔 이 소리가 납니다.", "🔔 This is the sound."], ["🔔 소리 들어 보기", "🔔 Play the sound"], ["알림 소리", "Alert sound"],
    ["소리를 내지 못했습니다. 휴대폰 소리 크기와 무음 모드를 확인해 주세요.", "Could not play the sound. Check the phone volume and silent mode."],
    ["이 브라우저는 알림 소리를 낼 수 없습니다. 화면 알림만 옵니다.", "This browser cannot play alert sounds. On-screen alerts only."],
    ["✔ 판매 중지 풀기", "✔ Release"], ["판매 중지 풀기", "Release room"],
    ["🚫 판매 중지 중", "🚫 Off sale"], ["판매 중지 풀림", "back on sale"], ["판매 중지", "Off sale"], ["↩ 반려", "↩ Sent back"], ["오늘 입실", "Check-in today"], ["입실 대기", "Awaiting check-in"], ["비번 변경", "Door code change"], ["수리", "Repair"],
    // 시설 조치 상태(2026-12-08, 설계 5-5) — 업무 줄 · 객실 꼬리표 · 입실 예정 객실 하자가 같은 네 이름을 쓴다
    ["시설 확인 전", "Not checked yet"], ["오늘 조치 가능", "Can fix today"], ["오늘 가능", "Available today"], ["조치 불가", "Cannot fix"], ["조치함", "Fixed"], ["오늘 가능 취소", "Undo \"today\""], ["오늘 조치 가능으로 알렸습니다", "marked as can fix today"], ["오늘 조치 가능을 취소했습니다", "\"can fix today\" undone"],
    ["'오늘 조치 가능' → 넘김", "\"can fix today\" → carried over"], ["어제 시작", "Started yesterday"], ["어제 '오늘 조치 가능' → 넘김", "Yesterday: \"can fix today\" → carried over"], ["오늘 못 하는 이유를 고르면 저장됩니다.", "Pick why it cannot be done today — it saves right away."],
    ["업무 이력을 받지 못했습니다. 조치 상태와 예정일이 덜 보이고, 기한 초과 숫자가 덜 잡힐 수 있습니다.", "Could not load task history. Fix status and expected dates may be missing, and overdue counts may be low."],
    ["고침", "Fixed"], ["부품 교체", "Part replaced"], ["점검 · 이상 없음", "Checked · no fault"], ["부품 기다림", "Waiting for parts"], ["부품 대기", "Waiting for parts"], ["📅 예정일", "📅 Expected date"], ["예정일 지남", "Past expected date"], ["예정일 모름", "Date unknown"], ["3일 뒤", "In 3 days"], ["1주 뒤", "In 1 week"], ["날짜 고르기", "Pick a date"], ["언제 다시 할 수 있는지 고르면 저장됩니다.", "Pick when work can resume. It saves at once."], ["바뀐 예정일을 고르면 저장됩니다.", "Pick the new date. It saves at once."], ["외부 업체", "Outside contractor"], ["손님 있음", "Guest inside"], ["다음 근무", "Next shift"],
    ["어떻게 했는지 고르면 저장됩니다.", "Pick what you did — it saves right away."], ["이유를 고르면 저장됩니다.", "Pick a reason — it saves right away."], ["이 객실을 다시 팔 수 있게 합니다.", "This room goes back on sale."],
    ["이 객실을 판매 중지로 바꿉니다. 프론트 운영판에 바로 보입니다.", "This room is taken off sale. The front desk sees it right away."], ["이 객실은 판매 중지 중입니다. 수리가 끝났으면 풀어 주세요.", "This room is off sale. Release it if the repair is finished."], ["그대로 두기", "Keep as is"],
    ["호수(없으면 비워 두기)", "Room (leave empty if none)"], ["없는 호수입니다", "No such room"], ["동을 골라 주세요", "Choose the building"], ["목록에 넣었습니다", "added to your list"], ["부품·자재 부족", "Parts short"],
    ["다시 시작했습니다", "resumed"], ["시작했습니다", "started"], ["완료 보고 · 확인 기다림", "reported · waiting for check"], ["완료했습니다", "done"], ["보류했습니다", "on hold"], ["방금", "just now"],
    ["다른 사람이 먼저 이 업무 상태를 바꿨습니다. 바뀐 상태를 확인하고 다시 눌러 주십시오.", "Someone else changed this task first. Check it and tap again."],
    ["예약표", "reservation sheet"], ["오늘", "Today"], ["전체", "All"], ["본관", "Main"], ["신관", "New wing"], ["기준", "basis"],
    // 2026-12-07 영어 1차(업체 키핑 · 시설 단순 화면, CLAUDE.md 3단계 단톡 ①): 단순 화면을 영어로 돌려 남던 문장
    ["퇴실한 객실 청소(청소표의 객실청소)", "Cleaning a checked-out room (Room clean on the cleaning sheet)"], ["재실 · 쓰레기·수건·정리", "In-house · trash, towels, tidy-up"],
    ["재실 · 침구·욕실·바닥까지 전체", "In-house · full: bedding, bathroom, floor"], ["에서 새 업무", " · new task"],
    ["비번 변경 (비밀번호 제공 객실 퇴실)", "Change door code (code was given · checked out)"], ["접수로 되돌리기", "Back to received"],
    ["누르면 보낸 사람에게 받았다고 보입니다.", "The sender will see that you received it."],
    ["→ 할 일 목록에 있습니다", "→ in your to-do list"], [" 지금 닫아도 처리 대기에 남아 있습니다.", " If you close it now, it stays in Pending."], ["메모:", "Memo:"], ["이유:", "Reason:"], [" 몫)", ")"],
    // 2026-12-07 인수인계 정리: 인수인계 창([근무 끝]) · 받기 창([근무 시작]) · 인수인계 기록
    ["인수인계 기록은 고치거나 지울 수 없습니다. 남은 일은 그대로 다음 근무자에게 넘어갑니다.", "Handover records cannot be edited or deleted. Unfinished work passes to the next shift as it is."],
    ["누가 받는지는 미리 정해지지 않습니다. 다음 근무에서 근무 시작을 누른 사람이 받고, 받으면 인수인계 기록에 이름이 남습니다.", "The receiver is not fixed in advance. Whoever starts the next shift receives it, and their name is recorded in the handover log."],
    ["남은 일이 있으면 넘기는 이유를 적어 주십시오.", "Please write why work is left."],
    ["예) 부품 대기, 손님 외출 중, 다음 근무에서 이어서", "e.g. waiting for parts, guest out, continue next shift"],
    ["예) 1207호 23시 도착 예정, 1504호 리모컨 교체 부품 내일 입고", "e.g. room 1207 arrives 23:00; parts for 1504 come tomorrow"],
    ["예) 1207호 23시 도착 예정", "e.g. room 1207 arrives 23:00"], ["예) 1504호 재실 요청 15시 이후", "e.g. room 1504 stay-over service after 15:00"], ["예) 1504호 리모컨 교체 부품 내일 입고", "e.g. parts for room 1504 remote come tomorrow"], ["예) 1203호 소음 불만 — 내일 아침 다시 확인", "e.g. room 1203 noise complaint — check again tomorrow morning"],   // 2026-12-21 결정 207 네 칸
    ["— 받으면 인수인계 기록에 \"받음\"으로 보입니다.", "— shown as \"Received\" in the handover log once someone receives it."],
    ["인수인계하고 근무 끝", "Hand over & end shift"], ["인수인계 남기기", "Leave handover"], ["인수인계를 남겼습니다", "Handover saved"], ["인수인계를 받았습니다", "Handover received"],
    ["받지 않은 인수인계가 있습니다", "You have a handover to receive"], ["받지 않은 인수인계", "Handover not received"], ["인수인계 받기", "Receive handover"], ["인수인계 받음", "Handover received"], ["인수인계 보냄", "Handover sent"],
    ["인수인계 기록", "Handover log"], ["인수인계", "Handover"], ["받는 사람", "To"], ["다음 근무에서 이어서", "Continue next shift"], 
    ["남은 내 일이 없습니다.", "Nothing left on my side."], ["남은 내 일", "My unfinished work"], ["남긴 일 없음", "nothing left"], ["남긴 일", "left"], ["넘겨받은 일", "Work handed to you"],
    ["메모(모두 선택 · 빈 칸은 받는 사람에게 안 보임)", "Notes (all optional · empty boxes are not shown to the receiver)"],   // 2026-12-21 결정 207 네 칸
    ["의견 보내기", "Send feedback"],   // 2026-12-21 결정 421
    ["자주 쓰는 이유", "Common reasons"], ["남은 일을 넘기는 이유", "Why work is left"], ["손님 재실 · 외출 중", "Guest in room / out"], ["부품 · 물품 대기", "Waiting for parts / supplies"], ["시간 부족", "Not enough time"],
    ["앞 근무자가 남긴 메모는 없습니다.", "No memo from the previous shift."], ["아직 아무도 받지 않음", "Not received yet"], ["(대신 확인)", "(by head)"], ["받음:", "Received:"],
    ["우리 부서로 온 열린 업무", "Open tasks for our dept"], ["청소 안 된 재실", "Stay-over not cleaned"], ["퇴실 완료 후 아직 입실 가능 아님", "Checked out, not ready yet"], ["VIP 인스펙 안 끝남", "VIP inspection not done"],
    ["내 담당 방 기준", "my rooms"],
    // 2026-12-08 0028 예약자 정보(객실 창 · 재실 안내). 이름 · 번호 자체는 data-noi18n으로 번역하지 않는다
    ["프론트 · 관리만 봄 · 퇴실 1년(연락처 3개월) 뒤 자동 삭제", "Front & management only · auto-deleted 1 year after check-out (phone: 3 months)"],
    ["예약자 정보 자동 삭제가 36시간 넘게 돌지 않았습니다. 화면에서는 지난 값을 지우고 있지만, SYSTEM OWNER에게 알려 주십시오.", "Guest info auto-delete has not run for over 36 hours. Old values are hidden here, but please tell the SYSTEM OWNER."],
    ["번호를 누르면 전화, [문자]는 안내 문구가 채워진 문자가 열립니다.", "Tap a number to call; [Text] opens a message with the notice filled in."],
    ["업무 · 인수인계 · 비고에는 옮겨 적지 않습니다.", "Do not copy it into tasks, handovers or notes."],
    ["오늘 들어올 손님 보기", "Show arriving guest"], ["들어올 손님 보기", "Show arriving guest"], ["나가는 손님 보기", "Show departing guest"], ["나간 손님 보기", "Show departed guest"],
    ["오늘 들어올 손님", "Arriving today"], ["들어올 손님", "Arriving guest"], ["나가는 손님", "Departing guest"], ["나간 손님", "Departed guest"], ["투숙 중 손님", "Staying guest"], ["입실한 손님", "Checked-in guest"],
    ["이 날짜 예약자 정보 없음", "No guest info for this date"], ["투숙 기간이 없어 적을 수 없습니다", "no stay period, so it cannot be entered"], ["투숙 날짜가 없어 적을 수 없습니다", "no stay dates, so it cannot be entered"],
    ["예약자 정보를 저장했습니다.", "Guest info saved."], ["예약자 정보", "Guest info"], ["연락처(주)", "Phone (main)"], ["연락처(보조)", "Phone (2nd)"],
    ["예약자명", "Guest name"], ["예약번호", "Booking no."], ["예약자", "Guest"],
    // 2026-12-09 객실 이력 세 부서 공유(결정 38). 한 낱말짜리(객실 이력 · 청소 · 더 보기 · 다시 읽기 · 기록 ›)는 아래 EXACT
    ["업무 · 시설 · 청소 · 불출 · 분실물", "tasks · repairs · cleaning · supplies · lost items"], ["객실 이력 거르기", "Filter room history"],
    ["반복: 최근 30일", "Repeated in the last 30 days:"], ["근본 원인 점검이 필요할 수 있습니다.", "The root cause may need a check."],
    ["지난 청소 기록 읽는 중…", "Loading past cleaning records…"], ["지난 청소 기록을 읽지 못했습니다", "Could not load past cleaning records"],
    ["청소 끝 · 인스펙 대기", "Cleaned · to inspect"], /* 2026-12-22 리허설 B5: 메이드 인스펙 마지막 단추 · 결과 줄(낱말 단위로 섞이던 것) */ ["체크 끝 · 인스펙 대기", "Check done · wait for inspection"], ["체크 저장", "Checklist saved"], ["인스펙 대기(부서장 · 하우스맨이 확인)", "waiting for inspection (team lead or houseman checks)"], ["부서장 · 하우스맨 확인", "team lead or houseman checks"], ["부서장 · 하우스맨", "team lead · houseman"], /* 2026-12-22 리허설 B6: 「담당 없음」 이름 하나 */ ["담당 없음 · 지금 할 방", "Unassigned · ready now"], ["지금 할 방", "ready now"], ["담당 없음", "Unassigned"], ["점검 대기", "To inspect"],   /* 옛 기록 글자(결정 151 전에 저장된 청소 이력 "청소 끝·점검 대기")도 영어 화면에서 읽히게 남긴다 — 새 기록은 "인스펙 대기" */ ["열림 · ", "Open · "], ["· 예정 ", "· expected "],
    ["사진은 올린 사람 · 시설 · 부서장급만 볼 수 있습니다", "Only the sender, facilities and managers can view the photo"],
    // 2026-12-18 업무 채팅(web/chat.js). 글 본문 · 이름은 data-noi18n으로 바꾸지 않는다
    ["손님 연락처 · 카드 정보는 올리지 마세요.", "Do not post guest phone numbers or card details."],
    ["공용 계정은 읽기만 합니다. 글은 개인 계정으로 보내 주세요.", "Shared accounts can only read. Please send from your personal account."],
    ["아직 글이 없습니다. 아래 칸에 쓰고 [보내기]를 누르면 지점 전체가 봅니다.", "No messages yet. Type below and tap [Send] — everyone at this property will see it."],
    ["이 거르기에 맞는 글이 없습니다. [전체]를 눌러 보세요.", "No messages match this filter. Tap [All]."],
    ["지점 전체 방 · 글은 1년 보관", "Whole-property room · kept for 1 year"], ["자동 기록", "Auto records"], ["글 쓰기 · @이름", "Message · @name"], 
    ["업무 대화", "Work chat"], ["이전 글 더 보기", "Show earlier messages"], ["여기부터 새 글", "New messages"], ["이 글 지우기", "Delete this message"],
    // 2026-12-19 린넨 · 세탁 맨 위 판정 한 줄(디자인 교정 C, Ops 요청 — 영어 화면 쓰는 부서장 · 업체 책임자)
    ["세탁 기록을 불러오지 못함 — 아래 ② 세탁 대조 확인", "Could not load laundry records — see ② Laundry check below"],
    ["세탁 7일 누적 차이(업체 − 우리)", "Laundry 7-day diff (vendor − ours):"], ["세탁: 최근 7일 업체 숫자 없음", "Laundry: no vendor counts in the last 7 days"],
    ["세탁 7일 누적 일치", "Laundry 7-day totals match"], ["오늘 린넨실 수 다 셈", "Linen room counted today"], ["오늘 안 센 동", "Buildings not counted today:"],
    ["업체 숫자 안 적은 날", "Days without vendor count:"], ["업체 품목을 일부만 적은 날", "Days with some items left blank:"], ["세탁: 적은 품목은 7일 누적 같음", "Laundry: entered items match over 7 days"], ["폐기 확인 대기", "Discards to confirm:"],
    ["방문했지만 못 들어감", "Visited, could not enter"], ["못 들어감 기록함", "Could not enter — saved"], ["못 들어감 취소함", "Could not enter — undone"], ["못 들어감", "Couldn't enter"], ["방해 금지", "Do not disturb"], ["손님이 거절", "Guest declined"], ["안에 계심", "Guest inside"], ["왜 못 들어갔나요?", "Why couldn't you enter?"], ["못 들어간 방", "Couldn't enter"], ["못 들어간 까닭", "Reason"],
    ["객실 이력으로", "Room history"], ["객실 기록", "Room log"], ["더 보기", "More"], ["다시 읽기", "Retry"], ["전체 정비", "Full cleaning"], ["거르기", "Filter"], ["두 동", "Both"], ["하루 앞으로", "Previous day"], ["하루 뒤로", "Next day"], ["호수로 찾기", "Find by room number"], ["청소표에 있는데 아직 청소 기록이 없는 방", "On the cleaning sheet, no cleaning record yet:"], ["청소표에 있는데 청소 기록이 없는 방", "On the cleaning sheet, no cleaning record:"],
    ["「기록 없음」은 OPS에 적힌 것이 없다는 뜻입니다. 손님이 안 한다고 했거나 갔는데 못 들어간 방은 여기에 없습니다.", "\"No record\" means nothing was written in OPS. Rooms where the guest declined or staff could not enter are not listed here."], ["7일 · 30일은 호수를 끝까지 적으면 나옵니다.", "For 7 or 30 days, type the full room number."],
    ["룸체인지한 손님 —", "Guest changed rooms —"], ["기록을 이어서 봅니다.", "records shown together."], ["청소 기록 불러오는 중…", "Loading cleaning records…"], ["청소 기록을 읽지 못했습니다", "Could not load cleaning records"], ["이 조건의 기록이 없습니다.", "No records match."],
    ["보내는 중…", "Sending…"], ["지운 글", "Deleted message"], ["나를 부름", "mentions you"], ["내 부서", "My dept"], ["내 동", "My building"],
    // 2026-12-28 하우스맨 영어 화면(대표 지시 영어 가이드북 — 커맨드 센터 · 청소표 · 인스펙 · 객실 창 · 보내기 · 분실물 · 인수인계 · 배치도)
    ["청소 진행", "Cleaning progress"], ["퇴실 · 정비 전", "Checked out · not cleaned"], ["시간 지난 청소", "Late cleaning"], ["20분 넘은 업무", "Tasks over 20 min"], ["열린 하자", "Open repairs"], ["누르면 커맨드 센터 「오늘 업무」 — 불출마다 [가는 중] · [완료]", "Opens \"Today's tasks\" in Command center: [On my way] · [Done]"],
    ["오늘 업무", "Today's tasks"], ["불출 대기", "Deliveries waiting"], ["한 것 예: 바스 타월 대신 페이스 타월 4", "e.g. gave 4 face towels, not bath towels"], ["이유 예: 바스 타월 재고 없음 / no bath towel", "e.g. no bath towels in stock"],
    ["오늘 퇴실 · 정비 전", "Out today · not cleaned"], ["정비 중", "Cleaning"], ["정비 전", "Not cleaned"], ["타 운영사", "Other operator"], ["EV · 계단", "Lift · stairs"], ["바로 글 쓰기", "Write a message"], ["새 글", "New messages"], ["펼치기", "Open"], ["본관 근무 중", "On duty · Main"], ["신관 근무 중", "On duty · New wing"], ["본관 근무", "Main"], ["신관 근무", "New wing"],
    ["객실 미완료: 청소 안 된 재실", "Rooms not finished: stay-over not cleaned"], ["퇴실 후 입실 가능 아님", "checked out, not ready"], ["처리할 것", "To do"], ["고객 요청", "Guest request"], ["새로 옴", "New"], ["객실·위치", "Room or place"], ["받을 부서", "Send to"], ["보낼 부서", "Send to"], ["상세 내용", "Details"], ["다른 부서에 맡긴 것", "Sent to other departments"], ["끝난 업무·불출", "Finished work"],
    ["예: 1203, 로비", "e.g. 1203, lobby"], ["예: 샤워기 누수, 에어컨 안 됨", "e.g. shower leaking, air con not working"], ["카드번호·객실 비밀번호는 자동으로 가려집니다.", "Card numbers and door codes are hidden automatically."], ["적기 — 아래 카드", "Write below"], ["아래 목록 맨 위", "top of the list below"],
    ["님 담당", ": your rooms"], ["내 방", "My rooms"], ["배정된 방이 없습니다. 하우스맨 · 부서장은 보통 배정이 없습니다 — 동 전체는 [전체]를 누르세요.", "You have no rooms of your own. This is normal for housemen and supervisors. Tap [All] to see the building."],
    ["동 전체 현황 보기 (날짜·본관/신관·숫자)", "Show the whole building"], ["체크 보기 · 인스펙 ▶", "View checks · Inspect ▶"], ["「내 방」만 보는 중", "Showing my rooms only"], ["실 — 동 전체는 위 [전체]", "rooms — tap [All] for the building"], ["오늘 청소표 아직 안 올림", "Today's sheet is not in yet"], ["오늘 청소할 방이 없습니다.", "No rooms to clean today."],
    ["시간 없음", "no time"], ["체크 목록 없음", "No checklist"], ["호수 찾기", "Find a room"],
    ["인스펙 — 룸메이드 체크", "Inspection — attendant's checklist"], ["이상 없음", "No problem"], ["방을 확인한 뒤 [", "Look at the room, then tap ["], ["]를 누릅니다. [다시 청소]를 누르면 담당의 「내 방」에 다시 올라갑니다.", "]. [Clean again] sends the room back to the attendant."], [" 끝나지 않은 시설 업무가 있어 입실 가능은 따로 확인합니다.", " A repair is still open, so \"ready\" is confirmed separately."],
    ["다시 할 곳(선택)", "What to clean again (optional)"], ["예: 욕실 바닥, 침대 밑", "e.g. bathroom floor, under the bed"], ["손님 이름 · 연락처는 적지 마세요", "Do not write guest names or phone numbers"],
    ["도어락 비번", "Door code"], ["이 객실로 보내기", "Send a task for this room"], ["손님 요청 → 프론트에 전달", "Guest request → Front desk"], ["키핑 읽음", "Read by Housekeeping"], ["잘못 누르면 화면 아래 \"되돌리기\"를 6초 안에 누르십시오. 목록으로 한꺼번에 처리하려면", "Wrong tap? Press \"Undo\" at the bottom within 6 seconds. To handle many rooms, open"],
    ["고객 이름은 적지 않습니다.", "Do not write the guest's name."], ["고객 전달 · 폐기로 끝난 것", "Returned or discarded"], ["예: 1512", "e.g. 1512"], ["예: 검정 충전기, 은색 반지", "e.g. black charger, silver ring"], ["예: 1209 또는 충전기", "e.g. 1209 or charger"], ["호수 또는 내용", "Room or word"], ["이 기간에 끝난 기록이 없습니다.", "Nothing finished in this period."],
    ["다음 근무로 인계", "Passed to the next shift"], ["다음 근무자", "Next shift"], ["기타 업무", "Other tasks"], ["인수인계·마감", "Handovers"], ["이슈 보관함", "Issue archive"], ["진행 중인 것", "Open ones"], ["줄을 누르면 그 업무의 처리 기록 전체(누가·언제·무엇을)가 열립니다.", "Tap a line to see who did what, and when."],
    ["지금 창고에 있는 수를 적으세요. 처음이라 비어 있습니다.", "Enter how many are in the store room now."], ["지금 창고에 있는 수입니다. 전에 적은 수에서 이어 셌으니 다를 때만 고치세요.", "This is the count in the store room now. Change it only if it is wrong."], ["이불 · 베개는 토퍼 세트에 들어갈 것까지 함께 셉니다.", "Count all duvets and pillows, including those for topper sets."],
    ["창고에 돌아온 것은 먼저 [회수함]을 누른 뒤 수를 고치세요.", "Tap [Returned] first, then change the count."], ["회수 확인", "Items to collect"], ["창고에 돌아오면 누르세요. 지금 가능한 수로 옮겨 갑니다.", "Tap when the item is back in the store room."],
    ["오늘 청소표에 담당이 없습니다. 청소표 담당 칸에 이름을 적어 올리거나 부서장에게 요청하십시오.", "No names on today's sheet yet. Ask your supervisor."], ["오늘 청소표에 담당이 없습니다. 청소표 담당 칸에 이름을 적어 올리거나 \"담당 바꾸기\"로 정하십시오.", "No names on today's sheet. Add them on the sheet, or use \"Change assignee\"."],
    ["지금 할 청소가 없습니다", "Nothing to clean now"], ["프론트가 퇴실 완료를 누르거나 재실 요청이 오면 여기에 뜹니다.", "Rooms show here when Front marks a check-out or a guest asks for service."], ["님 담당 방에", ":"],
    ["퇴실 확인·시작", "Guest left · Start"], ["손님 나감 확인 → 청소 시작", "Guest has left → Start cleaning"], ["손님이 아직 있음", "Guest still inside"], ["시작 · 끝", "Start · finish"], ["번역 보기", "Show translation"], ["지난 달", "Last month"], ["이번 달", "This month"], ["CSV 내려받기 · 엑셀에서 바로 열림", "Download CSV · opens in Excel"], ["CSV 내려받기", "Download CSV"], ["예: ", "e.g. "],
    ["손님 정보 · 메모 · 요청 글은 들어가지 않습니다. 기간 안의 하루라도 기록을 받지 못하면 파일을 만들지 않습니다.", "Guest details, memos and requests are not included. No file is made if any day fails to load."],
  ];
  // 낱말보다 먼저 통째로 바꾸는 꼴(숫자 · 이름이 끼어 사전 한 줄로 못 적는 것). 2026-12-28: 짧은 낱말이 먼저 바뀌어 "Main 근무" · "Check-out 뒤 +2"처럼 섞이던 원인을 여기서 막는다
  const PRE = [
    [/^(\s*)요청 (.+) · (\d\d:\d\d)/, "$1Asked by $2 · $3"], [/^(\s*)시작 (\d\d:\d\d)(?= ·|\s*$)/, "$1Start $2"], [/(^|· )끝 (\d\d:\d\d)/, "$1end $2"], [/(^|· )완료 (\d\d:\d\d)/, "$1done $2"], [/(\d\d:\d\d)\((\d+)분\)/g, "$1 ($2 min)"],
    [/^(\s*)지금 (프론트|키핑|시설|관리) 다음 할 일/, (m, w, d) => w + "Next for " + { 프론트: "Front", 키핑: "Housekeeping", 시설: "Engineering", 관리: "Management" }[d]], [/· (본관|신관)만/, (m, d) => "· " + (d === "본관" ? "Main" : "New wing") + " only"], [/^(\s*)개 · 문제 없음/, "$1 items · no problems"], [/^(\s*)퇴실 뒤 \+(\d+)/, "$1+$2 after check-out"], [/^(\s*)회수 확인이 (\d+)방 남았습니다\./, "$1$2 rooms still have items to collect."], [/^(\s*)새 글 (\d+\+?)/, "$1New messages $2"], [/(\d{1,2})월 (\d{1,2})일/g, "$1/$2"],
    [/→ (프론트|키핑|시설|관리) · /, (m, d) => "→ " + { 프론트: "Front", 키핑: "Housekeeping", 시설: "Engineering", 관리: "Management" }[d] + " · "], [/^(\s*)지난 (\d+)일(\s*)$/, "$1Last $2 days$3"], [/^(\s*)(\d+)일(\s*)$/, "$1$2 days$3"]
  ];
  const RULES = [
    [/· 정비(?![가-힣])/g, "· cleaning"], [/^(\s*)적음 · /g, "$1noted · "], [/· (\d+)일(?= [▴▾])/g, "· $1 days"], [/^(\s*)(7|30)일(\s*)$/g, "$1$2 days$3"],
    [/요청 (?=\d\d:\d\d)/g, "asked "], [/전달 (?=\d\d:\d\d)/g, "delivered "], [/못 드림 (?=\d)/g, "not delivered "], [/(\d\d:\d\d) 적음/g, "$1 noted"],
    [/^근무 전$/, "Off duty"], [/^근무 중$/, "On duty"], [/^부터$/, " start"], [/^근무 기록 확인 중$/, "Checking shift"], [/^동을 골라 주세요$/, "Choose a building"], [/^내 근무$/, "My shift"],
    [/^되돌렸습니다\((.*)\)\. /, "Undone ($1). "], [/그 뒤에 (.+?)님이 \((.+?)\) 바꿔서 되돌릴 수 없습니다/, "$1 changed it after you ($2), so it cannot be undone"],
    [/같은 때 함께 저장한 기록이 (\d+)개 더 있습니다\. 필요하면 차례로 되돌려 주십시오\./, "$1 more records were saved at the same time. Undo them one by one if needed."],
    [/남은 항목 (\d+)개/g, "$1 left"], [/문제 (\d+)건/g, "$1 problem(s)"],   // 2026-12-09 인스펙
    [/^To (\d+)실 · /g, "$1 done · "], [/Rooms not inspected (\d+)실 보기/g, "Rooms not inspected: $1 · view"], [/최근 (\d+) days: /g, "Last $1 days: "],   // 2026-12-09 인스펙 PR ③(낱말 바꾸기가 먼저 돈 뒤의 모양)
    [/급 (\d+) · \+(\d+)/g, "urg $1 · +$2"],   // 미마감 띠 [+n]
    [/외 (\d+)건 — see \[View\]/g, "+$1 more — see [View]"],   // 「새 분실물」 줄(낱말 바꾸기가 먼저 돈 뒤의 모양)
    [/메모 (\d+)건/g, "memo $1"],
    [/남은 일 (\d+)건을 넘기는 이유\(필수\)/g, "Why $1 item(s) are left (required)"], [/남은 글자 (\d+)자\(네 칸 합계 (\d+)자\)/g, "$1 characters left ($2 total, four boxes)"], [/(\d+)자 넘음 — 줄여 주세요\(합계 (\d+)자\)/g, "$1 characters over — please shorten ($2 total)"], [/Left (\d+)건을 넘기는 이유\(필수\)/g, "Why $1 item(s) are left (required)"], [/\((\d{1,2}:\d{2})부터\)/g, "(from $1)"], [/(\d{1,2}:\d{2})부터/g, "from $1"],
    [/(\d+)분 전/g, "$1 min ago"], [/(\d+)시간 전/g, "$1 h ago"], [/30일 (\d+)번째/g, "#$1 in 30 days"], [/(\d+)일째/g, "day $1"], [/(\d+)박째/g, "night $1"], [/(\d+)박 남음/g, "$1 left"], [/(\d+)박/g, "$1 nights"], [/(\d+)일 뒤/g, "in $1 days"],
    [/(\d+)장/g, "$1 pcs"], [/(\d+)실/g, "$1 rooms"], [/(\d+)건/g, "$1"], [/(\d{1,2}):(\d{2})까지/g, "by $1:$2"], [/(\d{3,4})호/g, "#$1"], [/(\d+)F\b/g, "$1F"],
    [/\((일|월|화|수|목|금|토)\)/g, (m, d) => "(" + { 일: "Sun", 월: "Mon", 화: "Tue", 수: "Wed", 목: "Thu", 금: "Fri", 토: "Sat" }[d] + ")"],
    [/(\((?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)\)) 밤(?![가-힣])/g, "$1 night"],
    [/Days without vendor count: (\d+)일/g, "Days without vendor count: $1"],   // 2026-12-19 린넨 판정 줄(낱말 바꾸기가 먼저 돈 뒤의 모양)
    [/시험 알림을 보냈습니다\(기기 (\d+)대 중 (\d+)대\)\. 몇 초 안에 이 기기에 알림이 와야 합니다\./g, "Test alert sent ($2 of $1 devices). It should arrive on this device in a few seconds."],
    [/(\d+)분(?![가-힣])/g, "$1 min"], [/(\d+)초(?![가-힣])/g, "$1 s"]   // 2026-12-09 걸린 시간("4분" · "12초")
  ];
  // 글자 하나짜리 이름표처럼 다른 낱말 속에도 들어가는 것은 칸 전체가 그 글자일 때만 바꾼다
  const EXACT = { "대화": "Chat", "나": "Me", "알림": "Alerts", "층": "Floor", "A동": "Wing A", "B동": "Wing B", "복도": "Corridor", "종류": "Type", "점검": "Check", "보내기": "Send", "표": "Table", "판": "Board", "남은": "Left", "실": "rooms", "진행": "Progress", "담당": "Assigned", "막힘": "Blocked", "접수": "Received", "맞춤": "Fit", "개 보기": " items · view", "공지": "Notice", "가+": "A+", "· 항목": "·", "이 글": "This message", "하루": "1 day", "비품": "Items", "기록 없음": "No record", "적음": "noted", "공유": "Share", "그": "Then", "정상": "OK", "분실": "Lost", "하자": "Repair", "자동": "Auto", "전체 방": "All rooms", "없음": "None", "발견": "Found", "등록": "Register", "보기": "View", "기본": "default", "폐기": "Discard", "저장": "Save", "장": "pcs", "객실 이력": "Room history", "의견": "Feedback", "이슈": "Issue", "청소": "Cleaning", "더 보기": "Show more", "다시 읽기": "Retry", "기록": "Log", "기록이 없습니다.": "No records.", "예정": "Expected", "내일": "Tomorrow", "모레": "In 2 days", "모름": "Unknown", "동": "Building", "호수": "Room", "기타": "Other", "요청": "Request", "방법": "Method", "기한(선택)": "Deadline (optional)", "기타(선택)": "Other (optional)", "메모(선택)": "Memo (optional)", "입실일": "Check-in date", "박수": "Nights", "추가": "Add", "삭제": "Delete", "남기기": "Post", "메뉴": "Menu", "표시 설명": "Legend", "발송": "Sent", "작": "Small", "주간": "Day", "야간": "Night", "날짜": "Date", "유형": "Type", "플랫폼": "Platform", "내용": "Details", "상태": "Status", "증감": "Increase / decrease", "구분": "Category", "심각도": "Severity", "조치": "Action taken", "후속 조치": "Follow-up", "미해결": "Open", "해결": "Resolved", "보류": "On hold", "일반": "Normal", "주의": "Caution", "불필요": "Not needed", "처리 완료": "Done", "처리 중": "In progress", "보고 필요": "Report needed", "컴플레인": "Complaint", "고르기": "Select", "예약 오류": "Booking error", "시설·컴플레인": "Facility / Complaint", "객실 번호": "Room no.", "지금 근무": "Current shift", "야간 기록": "Night log", "소음": "Noise", "문자": "Text", "고치기": "Edit", "적기": "Enter", "연락처": "Phone", "직접": "Manual" };
  const sorted = PHRASES.slice().sort((a, b) => b[0].length - a[0].length);
  const HAS_KO = /[가-힣]/;
  // 두 글자까지의 한글 낱말은 앞뒤가 한글이 아닐 때만 바꾼다("끝난" → "To난", "미완료" → "미Done", 이름 "정재실" 속의 "재실"을 막음). 정규식 뒤돌아보기는 옛 사파리에서 화면이 멈춰 쓰지 않는다
  const SHORT = /^[가-힣]{1,2}$/;
  function word(t, ko, en) {
    let out = "", at = 0, i;
    while ((i = t.indexOf(ko, at)) >= 0) {
      const z = i + ko.length, ok = !(i && HAS_KO.test(t[i - 1])) && !(z < t.length && HAS_KO.test(t[z]));
      out += t.slice(at, i) + (ok ? en : ko); at = z;
    }
    return out + t.slice(at);
  }
  function tr(text) {
    if (!text || !HAS_KO.test(text)) return text;
    const k = text.trim();
    if (EXACT[k]) return text.replace(k, EXACT[k]);
    let t = text;
    for (const [re, to] of PRE) t = t.replace(re, to);
    for (const [ko, en] of sorted) if (t.includes(ko)) t = SHORT.test(ko) ? word(t, ko, en) : t.split(ko).join(en);
    for (const [re, to] of RULES) t = t.replace(re, to);
    return t;
  }
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT"]);
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { fixText(root); return; }
    if (root.nodeType === 1 && (root.nodeName === "INPUT" || root.nodeName === "TEXTAREA")) { fixAttrs(root); return; }
    if (root.nodeType !== 1 || SKIP.has(root.nodeName) || root.closest && root.closest("[data-noi18n]")) return;
    fixAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: n => n.nodeType === 1 ? (SKIP.has(n.nodeName) || n.hasAttribute("data-noi18n") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) : NodeFilter.FILTER_ACCEPT
    });
    let n; while ((n = tw.nextNode())) { if (n.nodeType === 3) fixText(n); else fixAttrs(n); }
    root.querySelectorAll && root.querySelectorAll("input[placeholder],textarea[placeholder],input[aria-label]").forEach(fixAttrs);
    // 채팅 글 아래 결과 줄(.chres) — 글 본문은 번역하지 않지만(data-noi18n) 그 안의 결과 줄은 시스템이 쓴 글이라 바꾼다
    root.querySelectorAll && root.querySelectorAll("[data-noi18n] .chres").forEach(e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let k; while ((k = w.nextNode())) fixText(k); });
  }
  function fixText(n) {
    const p = n.parentNode;
    if (!p || SKIP.has(p.nodeName)) return;
    const v = n.nodeValue, t = tr(v);
    if (t === v) return;
    // 값 없는 <option>은 글자가 곧 저장 값이므로 원래 글자를 값으로 고정해 둔다
    if (p.nodeName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", v);
    n.nodeValue = t;
  }
  function fixAttrs(el) {
    for (const a of ["placeholder", "title", "aria-label"]) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && HAS_KO.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); }
    }
  }
  let obs = null;
  function set(lang) {
    const en = lang === "en";
    document.documentElement.lang = en ? "en" : "ko";
    if (obs) { obs.disconnect(); obs = null; }
    if (!en) return;
    walk(document.body);
    obs = new MutationObserver(ms => {
      obs.disconnect();
      ms.forEach(m => { if (m.type === "characterData") fixText(m.target); else if (m.type === "attributes") fixAttrs(m.target); else m.addedNodes.forEach(walk); });
      obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "title", "aria-label"] });
  }
  OPS.I18n = { set, tr, walk };
})(typeof window !== "undefined" ? window : globalThis);
