-- =============================================================================
-- منصة البرمجة — 37: إعادة الامتحان بحد، من غير ما المدرّس يلغي كل مرة
--
-- شغّل هذا الملف بعد 36_ai_grading.sql.
-- لو ملفات 32–36 لسه ما اتطبّقتش، شغّلها الأول بالترتيب. الملف ده ما
-- يستبدلش start_exam ولا submit_exam، عشان تجربة الدرس الأول وتصحيح
-- المقالي (الآلي أو بالذكاء الاصطناعي) يفضلوا على نفس الطريق.
--
-- آمن يتشغّل أكتر من مرة.
-- =============================================================================

-- رقم واحد للمنصة كلها: كام محاولة زيادة فوق الأولى. 2 يعني 3 محاولات.
-- صفر يقفل الإعادة من عند الطالب. إلغاء المدرّس مش بيتحسب من الرقم ده.
alter table public.platform_settings
  add column if not exists max_extra_attempts integer;

alter table public.platform_settings
  alter column max_extra_attempts set default 2;

update public.platform_settings
set max_extra_attempts = 2
where id and max_extra_attempts is null;

alter table public.platform_settings
  alter column max_extra_attempts set not null;

alter table public.platform_settings
  drop constraint if exists platform_settings_max_extra_attempts_range;

alter table public.platform_settings
  add constraint platform_settings_max_extra_attempts_range
  check (max_extra_attempts between 0 and 30);

insert into public.platform_settings (id, motion_background)
values (true, false)
on conflict (id) do nothing;

-- عدّ الإلغاءات اللي الطالب عملها بنفسه. إلغاء المدرّس voided_by بتاعه
-- مش بيساوي الطالب، فمش بيدخل العدّاد.
create index if not exists exam_attempts_self_void_idx
  on public.exam_attempts (exam_id, student_id)
  where voided_at is not null and voided_by = student_id;


-- ---------------------------------------------------------------------------
-- الحد الحالي. لو الصف ناقص نرجّع الافتراضي، عشان الإعادة ما تقعش.
-- ---------------------------------------------------------------------------
create or replace function public.platform_retake_cap()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.max_extra_attempts from public.platform_settings s where s.id),
    2
  );
$$;


-- ---------------------------------------------------------------------------
-- كام مرة الطالب ألغى محاولته في الامتحان ده. مش بتكشف عدّاد حد تاني.
-- ---------------------------------------------------------------------------
create or replace function public.self_void_count(p_exam_id uuid, p_student_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is distinct from p_student_id and not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return (
    select count(*)::integer
    from public.exam_attempts a
    where a.exam_id = p_exam_id
      and a.student_id = p_student_id
      and a.voided_by = p_student_id
      and a.voided_at is not null
  );
end;
$$;


create or replace function public.extra_attempts_left(p_exam_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then 0
    else greatest(
      0,
      public.platform_retake_cap()
        - public.self_void_count(p_exam_id, (select auth.uid()))
    )
  end;
$$;


-- ---------------------------------------------------------------------------
-- الإلغاء نفسه، سواء جه من الدالة أو من تحديث مباشر لو سياسة اتفتحت بالغلط.
-- المدرّس يعدّي وإلغاؤه ما يتخصمش. محرّر SQL ومفتاح الخدمة من غير مستخدم
-- يعدّوا، زي قفل الملف الشخصي. الطالب ما يلغيش غير محاولته، وفي الحد.
-- ---------------------------------------------------------------------------
create or replace function public.guard_exam_attempt_void()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    return new;
  end if;

  if public.is_admin() then
    if new.voided_by is distinct from v_uid then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.student_id is distinct from v_uid or new.voided_by is distinct from v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if old.status not in ('submitted', 'graded') then
    raise exception 'ATTEMPT_IN_PROGRESS' using errcode = '42501';
  end if;

  -- الإلغاء يغيّر الختمين بس. الدرجة وباقي الصف يفضلوا سجل المحاولة القديمة.
  if new.exam_id is distinct from old.exam_id
     or new.status is distinct from old.status
     or new.started_at is distinct from old.started_at
     or new.submitted_at is distinct from old.submitted_at
     or new.time_spent_seconds is distinct from old.time_spent_seconds
     or new.exceeded_duration is distinct from old.exceeded_duration
     or new.auto_score is distinct from old.auto_score
     or new.manual_score is distinct from old.manual_score
     or new.total_points is distinct from old.total_points
     or new.feedback_seen_at is distinct from old.feedback_seen_at
  then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if public.self_void_count(old.exam_id, v_uid) >= public.platform_retake_cap() then
    raise exception 'RETAKE_LIMIT' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists exam_attempts_guard_void on public.exam_attempts;
create trigger exam_attempts_guard_void
  before update of voided_at on public.exam_attempts
  for each row
  when (old.voided_at is null and new.voided_at is not null)
  execute function public.guard_exam_attempt_void();


-- ---------------------------------------------------------------------------
-- الطالب يلغى محاولته المتسلّمة ويبدأ واحدة جديدة. المقالي في الجديدة
-- يتصحح من submit_exam زي أي تسليم، مش من هنا.
-- الصلاحية هي can_access_exam: بعد ملف 32، الباقة المنتهية والتجربة
-- بره تدريب الدرس الأول يترفضوا من نفس البوابة اللي بتمنع البدء.
-- ---------------------------------------------------------------------------
create or replace function public.retake_exam(p_exam_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_exam    public.exams%rowtype;
  v_attempt public.exam_attempts%rowtype;
  v_new     uuid;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  if not public.can_access_exam(p_exam_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_exam from public.exams where id = p_exam_id;
  if not found then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_exam.kind = 'bank' then
    raise exception 'BANK_NOT_AN_EXAM' using errcode = '42501';
  end if;

  if not v_exam.is_open then
    raise exception 'EXAM_CLOSED' using errcode = '42501';
  end if;

  select * into v_attempt
  from public.exam_attempts
  where exam_id = p_exam_id
    and student_id = v_uid
    and voided_at is null
  for update;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_attempt.student_id is distinct from v_uid then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_attempt.status not in ('submitted', 'graded') then
    raise exception 'ATTEMPT_IN_PROGRESS' using errcode = '42501';
  end if;

  if public.self_void_count(p_exam_id, v_uid) >= public.platform_retake_cap() then
    raise exception 'RETAKE_LIMIT' using errcode = '42501';
  end if;

  update public.exam_attempts
  set voided_at = now(),
      voided_by = v_uid
  where id = v_attempt.id
    and student_id = v_uid
    and voided_at is null;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.exam_attempts (exam_id, student_id)
  values (p_exam_id, v_uid)
  returning id into v_new;

  return v_new;
end;
$$;


-- ---------------------------------------------------------------------------
-- مفيش سياسة كتابة للطالب على المحاولة. السياسة التقييدية دي ما بتدّيش
-- صلاحية؛ هي بتقفل الإلغاء لو سياسة تانية اتوسعت بالغلط: مش محاولة غيرك،
-- ومش فوق الحد. المدرّس يعدّي. الدالة فوق بتتجاوز RLS وبتمر من المحفّز.
-- ---------------------------------------------------------------------------
drop policy if exists exam_attempts_void_guard on public.exam_attempts;
create policy exam_attempts_void_guard on public.exam_attempts
  as restrictive
  for update
  to authenticated
  using (
    (select public.is_admin())
    or student_id = (select auth.uid())
  )
  with check (
    (select public.is_admin())
    or (
      student_id = (select auth.uid())
      and voided_by = (select auth.uid())
      and voided_at is not null
      and status in ('submitted', 'graded')
      and public.self_void_count(exam_id, (select auth.uid()))
          < public.platform_retake_cap()
    )
  );


revoke all on function public.platform_retake_cap()           from public, anon, authenticated;
revoke all on function public.self_void_count(uuid, uuid)     from public, anon, authenticated;
revoke all on function public.extra_attempts_left(uuid)       from public, anon;
revoke all on function public.guard_exam_attempt_void()       from public, anon, authenticated;
revoke all on function public.retake_exam(uuid)               from public, anon;

grant execute on function public.platform_retake_cap()        to authenticated;
grant execute on function public.self_void_count(uuid, uuid)  to authenticated;
grant execute on function public.extra_attempts_left(uuid)    to authenticated;
grant execute on function public.retake_exam(uuid)            to authenticated;
