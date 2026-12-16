-- 0069 청소표 연동 "날짜 칸 틀림 · 내용 맞아 반영" 경고 자리(대표 결정 237 = 가)
--   근거: CLAUDE.md "(2026-12-14 대표 결정 236 …)" 아래 질문 237 · "(2026-12-15 대표 답 묶음 — 214 · 222 · 223 · 224 · 228 · 237)"
--   대표 답(Ops 8기 채팅 원문, 2026-12-15 약 15:0x KST) "… 237 가" — 작은 DB 규칙 1개, 시험 DB 진행 · PR 합치기 승인.
--   운영 적용은 합친 뒤 백업하고 적용 직전 대표(Ops)에게 알림. 설계: docs/청소표-날짜칸-내용확인-236-메모.md 6 · 7장.
--
-- 왜: 236 = 다로 날짜 칸이 틀려도 내용이 오늘 예약과 맞으면 반영한다. 그런데 반영 성공(gsheet_apply_clean, 0051)은
--   last_code · last_msg를 비우고, gsheet_sync_mark는 nochange · fail만 받아 "성공 + 경고"를 둘 자리가 없었다 → 화면에 안 보임.
--   실패 기록을 빌리면 실패 횟수(fail_streak) · 멈춤 경고 기준과 섞이므로 쓰지 않는다.
--
-- 바꾸는 것(gsheet_sync_mark 하나):
--   1) 새 상태 'warn': last_code · last_msg만 쓴다. last_ok_at · fail_streak는 건드리지 않는다(멈춤 판단 그대로).
--      code는 정해 둔 목록만('datewarn') — 다른 글자면 거절. msg는 300자(서버 함수가 만든 글, 시트 값 없음 — 날짜 · 일치율 숫자만).
--      sync_runs에는 코드가 바뀌었거나 1시간에 1번만 남긴다(fail과 같은 방식, status = 'warn').
--   2) 'nochange'(파일이 안 바뀌어 읽지 않음): 직전 코드가 'datewarn'이면 그 경고를 지우지 않는다
--      (파일이 그대로면 날짜 칸도 그대로 틀림). 그 밖에는 지금처럼 비운다.
--   반영 성공(gsheet_apply_clean)은 지금처럼 비운다 → 서버 함수 gsheet-sync가 반영 뒤 날짜 칸이 여전히 틀리면 'warn'을 다시 부른다.
-- 그대로인 것: 부르는 사람 = service_role만(함수 권한 그대로 — create or replace는 권한을 바꾸지 않음) · 표 권한 · RLS.
-- sync_runs.status 검사 제약(sync_runs_status)에 'warn'을 더한다(아래 2).
-- 되돌리기: supabase/rollback/0069_gsheet_sync_warn.down.sql (0041 정의로). 여러 번 돌려도 같다.

-- 1) gsheet_sync_mark ----------------------------------------------------------------------------
create or replace function public.gsheet_sync_mark(p jsonb)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare s public.sync_state; st text := p ->> 'status'; code text := left(coalesce(p ->> 'code', ''), 20); msg text := left(coalesce(p ->> 'msg', ''), 300);
begin
  select * into s from public.sync_state where source = 'clean' for update;
  if st = 'nochange' then
    if s.last_code = 'datewarn' then   -- 0069: 파일이 그대로면 날짜 칸 경고도 그대로 둔다
      update public.sync_state set last_ok_at = now(), fail_streak = 0 where source = 'clean';
    else
      update public.sync_state set last_ok_at = now(), fail_streak = 0, last_code = null, last_msg = null where source = 'clean';
    end if;
  elsif st = 'warn' then   -- 0069: 반영은 됐지만 알릴 것(지금은 datewarn만)
    if code is distinct from 'datewarn' then
      raise exception '알 수 없는 경고입니다' using errcode = '22023';
    end if;
    update public.sync_state set last_code = code, last_msg = msg where source = 'clean';
    if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
      insert into public.sync_runs (status, why, code, msg) values ('warn', coalesce(p ->> 'why', ''), code, msg);
      update public.sync_state set fail_logged_at = now() where source = 'clean';
    end if;
  elsif st = 'fail' then
    update public.sync_state set last_code = code, last_msg = msg, fail_streak = fail_streak + 1 where source = 'clean';
    if s.last_code is distinct from code or s.fail_logged_at is null or s.fail_logged_at < now() - interval '1 hour' then
      insert into public.sync_runs (status, why, code, msg) values ('fail', coalesce(p ->> 'why', ''), code, msg);
      update public.sync_state set fail_logged_at = now() where source = 'clean';
    end if;
  else
    raise exception '알 수 없는 상태입니다' using errcode = '22023';
  end if;
end $function$;

-- 2) sync_runs.status 검사 제약에 'warn' 더함 (운영 확인 2026-12-15: sync_runs_status = ok · fail — 시험 DB는 적용 전에 같은지 확인) ----------
alter table public.sync_runs drop constraint if exists sync_runs_status;
alter table public.sync_runs add constraint sync_runs_status check (status = any (array['ok'::text, 'fail'::text, 'warn'::text]));
