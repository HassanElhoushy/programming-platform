-- =============================================================================
-- منصة البرمجة — 38: فحص إعادة المحاولة
--
-- شغّله بعد 37_self_retakes.sql. جوّه معاملة وآخرها rollback، ما يغيّرش بيانات.
-- المطلوب: حساب مدرّس وحساب طالب مفعّل.
--
-- لو ملف 32 متطبّق، الفحص يزود إن التجربة تعيد تدريب الدرس الأول بس،
-- وإن الباقة المنتهية ما تعيدش، والصلاحية التفصيلية لسه تعيد.
-- من غيره السطر ده يتعلّم «لسه مش متطبق» وينجح، والباقي يتفحص على الحال.
-- =============================================================================

begin;

create temporary table _retake (
  n        integer generated always as identity,
  test     text,
  expected text,
  actual   text,
  "نجح"    boolean
) on commit drop;

do $$
declare
  v_student uuid;
  v_admin   uuid;
  v_name    text;
  v_track   public.content_track;

  v_chapter uuid;
  v_lesson  uuid;
  v_limit   uuid;
  v_closed  uuid;
  v_bank    uuid;
  v_essay   uuid;
  v_denied  uuid;
  v_essay_q uuid;

  v_first_id   uuid;
  v_active_id  uuid;
  v_admin_try  uuid;
  v_other      uuid;
  v_started    uuid;
  v_retaken    uuid;
  v_by         uuid;
  v_voided     timestamptz;
  v_status     text;
  v_rows       integer;
  v_self_voids integer;
  v_admin_voids integer;
  v_submit     jsonb;

  r_first        text;
  r_second       text;
  r_student_void text;
  r_touch_other  text;
  r_touch_cap    text;
  r_admin_stamp  text;
  r_start        text;
  r_still_capped text;
  r_raise        text;
  r_trig_other   text;
  r_other_safe   text;
  r_trig_limit   text;
  r_closed       text;
  r_bank         text;
  r_denied       text;
  r_blocked      text;
  r_pending      text;
  r_open_retake  text;
  r_essay_flag   text;
  r_essay_new    text;
  r_essay_owner  text;
begin
  select id into v_admin
  from public.profiles
  where role = 'admin' and status = 'active'
  limit 1;
  if v_admin is null then
    raise exception 'لا يوجد حساب مدرّس. شغّل 06_make_admin.sql أولاً.';
  end if;

  select id, full_name, track into v_student, v_name, v_track
  from public.profiles
  where role = 'student' and status = 'active'
  order by created_at
  limit 1;
  if v_student is null then
    raise exception 'لا يوجد طالب مفعّل. فعّل حساب طالب من لوحة المدرّس.';
  end if;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);

  update public.profiles
  set status = 'active', full_access = true
  where id = v_student;

  update public.platform_settings set max_extra_attempts = 1 where id;

  insert into public.chapters (title, position, track)
  values ('فصل فحص الإعادة', 9301, v_track)
  returning id into v_chapter;

  insert into public.lessons (chapter_id, title, position)
  values (v_chapter, 'درس فحص الإعادة', 9301)
  returning id into v_lesson;

  insert into public.exams (lesson_id, title, level, kind, is_open)
  values
    (v_lesson, 'امتحان الحد', 'basic', 'practice', true),
    (v_lesson, 'امتحان مقفول', 'basic', 'practice', false),
    (v_lesson, 'بنك فحص', 'basic', 'bank', true),
    (v_lesson, 'امتحان مقالي', 'basic', 'exam', true),
    (v_lesson, 'امتحان من غير صلاحية', 'basic', 'practice', true);

  select id into v_limit  from public.exams where lesson_id = v_lesson and title = 'امتحان الحد';
  select id into v_closed from public.exams where lesson_id = v_lesson and title = 'امتحان مقفول';
  select id into v_bank   from public.exams where lesson_id = v_lesson and title = 'بنك فحص';
  select id into v_essay  from public.exams where lesson_id = v_lesson and title = 'امتحان مقالي';
  select id into v_denied from public.exams where lesson_id = v_lesson and title = 'امتحان من غير صلاحية';

  insert into public.questions (exam_id, position, type, body, points)
  values (v_essay, 1, 'essay', 'اكتب سطر', 5)
  returning id into v_essay_q;

  insert into public.exam_attempts (exam_id, student_id, status, submitted_at, auto_score, total_points)
  values (v_limit, v_student, 'graded', now(), 1, 1)
  returning id into v_first_id;

  insert into public.exam_attempts (exam_id, student_id, status, submitted_at, auto_score, total_points)
  values (v_limit, v_admin, 'graded', now(), 1, 1)
  returning id into v_other;

  insert into public.exam_attempts (exam_id, student_id, status, submitted_at)
  values (v_closed, v_student, 'graded', now());

  insert into public.exam_attempts (exam_id, student_id, status, submitted_at)
  values (v_bank, v_student, 'graded', now());

  insert into public.exam_attempts (exam_id, student_id, status, submitted_at)
  values (v_denied, v_student, 'submitted', now());

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );

  v_active_id := public.retake_exam(v_limit);

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);

  select a.voided_by, a.voided_at into v_by, v_voided
  from public.exam_attempts a
  where a.id = v_first_id;

  select a.status::text into v_status
  from public.exam_attempts a
  where a.id = v_active_id;

  if v_voided is not null and v_by = v_student and v_status = 'in_progress' then
    r_first := 'تمام';
  else
    r_first := 'الإلغاء أو البداية غلط';
  end if;

  update public.exam_attempts
  set status = 'graded', submitted_at = now(), auto_score = 1, total_points = 1
  where id = v_active_id;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );

  begin
    perform public.retake_exam(v_limit);
    r_second := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%RETAKE_LIMIT%' then r_second := 'مرفوض'; else r_second := sqlerrm; end if;
  end;

  begin
    perform public.void_attempt(v_active_id);
    r_student_void := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%FORBIDDEN%' then r_student_void := 'مرفوض'; else r_student_void := sqlerrm; end if;
  end;

  begin
    update public.exam_attempts
    set voided_at = now(), voided_by = v_student
    where id = v_other;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then r_touch_other := 'مرفوض'; else r_touch_other := 'نجح (خطر!)'; end if;
  exception when others then
    r_touch_other := 'مرفوض';
  end;

  begin
    update public.platform_settings set max_extra_attempts = 30 where id;
    get diagnostics v_rows = row_count;
    if v_rows = 0 then r_touch_cap := 'مرفوض'; else r_touch_cap := 'نجح (خطر!)'; end if;
  exception when others then
    r_touch_cap := 'مرفوض';
  end;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_admin, 'role', 'authenticated')::text,
    true
  );
  perform public.void_attempt(v_active_id);

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
  select voided_by into v_by from public.exam_attempts where id = v_active_id;
  if v_by = v_admin then r_admin_stamp := 'المدرّس'; else r_admin_stamp := coalesce(v_by::text, 'فاضي'); end if;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  v_admin_try := public.start_exam(v_limit);
  if v_admin_try is not null and v_admin_try is distinct from v_active_id then
    r_start := 'نجح';
  else
    r_start := 'ما بدأش';
  end if;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
  update public.exam_attempts
  set status = 'graded', submitted_at = now(), auto_score = 0, total_points = 1
  where id = v_admin_try;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  begin
    perform public.retake_exam(v_limit);
    r_still_capped := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%RETAKE_LIMIT%' then r_still_capped := 'مرفوض'; else r_still_capped := sqlerrm; end if;
  end;

  -- فوق الحد حتى لو التحديث عدّى RLS: المحفّز يرفض، ومحاولة الغير كمان.
  perform set_config('role', 'postgres', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );

  begin
    update public.exam_attempts
    set voided_at = now(), voided_by = v_student
    where id = v_other and voided_at is null;
    r_trig_other := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%FORBIDDEN%' then r_trig_other := 'مرفوض'; else r_trig_other := sqlerrm; end if;
  end;

  begin
    update public.exam_attempts
    set voided_at = now(), voided_by = v_student
    where id = v_admin_try and voided_at is null;
    r_trig_limit := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%RETAKE_LIMIT%' then r_trig_limit := 'مرفوض'; else r_trig_limit := sqlerrm; end if;
  end;

  perform set_config('request.jwt.claims', '{}', true);
  select voided_at into v_voided from public.exam_attempts where id = v_other;
  if v_voided is null then r_other_safe := 'سليم'; else r_other_safe := 'اتلغت'; end if;

  update public.platform_settings set max_extra_attempts = 2 where id;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  begin
    perform public.retake_exam(v_limit);
    r_raise := 'نجح';
  exception when others then
    r_raise := sqlerrm;
  end;

  begin
    perform public.retake_exam(v_closed);
    r_closed := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%EXAM_CLOSED%' then r_closed := 'مرفوض'; else r_closed := sqlerrm; end if;
  end;

  begin
    perform public.retake_exam(v_bank);
    r_bank := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%BANK_NOT_AN_EXAM%' then r_bank := 'مرفوض'; else r_bank := sqlerrm; end if;
  end;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
  update public.profiles set full_access = false where id = v_student;
  delete from public.permissions where student_id = v_student;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  begin
    perform public.retake_exam(v_denied);
    r_denied := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%FORBIDDEN%' then r_denied := 'مرفوض'; else r_denied := sqlerrm; end if;
  end;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
  update public.profiles set status = 'blocked', full_access = true where id = v_student;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  begin
    perform public.retake_exam(v_limit);
    r_blocked := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%FORBIDDEN%' then r_blocked := 'مرفوض'; else r_blocked := sqlerrm; end if;
  end;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
  update public.profiles set status = 'pending', full_access = false where id = v_student;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  begin
    perform public.retake_exam(v_essay);
    r_pending := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%FORBIDDEN%' then r_pending := 'مرفوض'; else r_pending := sqlerrm; end if;
  end;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
  update public.profiles set status = 'active', full_access = true where id = v_student;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );

  begin
    v_started := public.start_exam(v_essay);
    begin
      perform public.retake_exam(v_essay);
      r_open_retake := 'نجح (خطر!)';
    exception when others then
      if sqlerrm like '%ATTEMPT_IN_PROGRESS%' then r_open_retake := 'مرفوض'; else r_open_retake := sqlerrm; end if;
    end;

    insert into public.answers (attempt_id, question_id, response)
    values (v_started, v_essay_q, '{"text":"إجابة أولى"}'::jsonb);
    v_submit := public.submit_exam(v_started);
    if (v_submit ->> 'has_essay') = 'true' then
      r_essay_flag := 'true';
    else
      r_essay_flag := coalesce(v_submit ->> 'has_essay', 'فاضي');
    end if;

    v_retaken := public.retake_exam(v_essay);
    insert into public.answers (attempt_id, question_id, response)
    values (v_retaken, v_essay_q, '{"text":"إجابة تانية"}'::jsonb);
    perform public.submit_exam(v_retaken);
  exception when others then
    r_essay_new := sqlerrm;
  end;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);

  if r_essay_new is null then
    select a.status::text into v_status from public.exam_attempts a where a.id = v_retaken;
    if v_status = 'submitted' then r_essay_new := 'submitted'; else r_essay_new := coalesce(v_status, 'فاضي'); end if;
  end if;

  select a.voided_by into v_by from public.exam_attempts a where a.id = v_started;
  if v_by = v_student then r_essay_owner := 'الطالب'; else r_essay_owner := coalesce(v_by::text, 'فاضي'); end if;

  select count(*) into v_self_voids
  from public.exam_attempts
  where exam_id = v_limit and student_id = v_student and voided_by = v_student;

  select count(*) into v_admin_voids
  from public.exam_attempts
  where exam_id = v_limit and voided_by = v_admin;

  insert into _retake (test, expected, actual, "نجح") values
    ('الطالب', '—', v_name, true),
    ('أول إعادة: إلغاء الطالب وبداية جديدة', 'تمام', r_first, r_first = 'تمام'),
    ('تاني إعادة والحد 1', 'مرفوض', r_second, r_second = 'مرفوض'),
    ('الطالب ينادي إلغاء المدرّس', 'مرفوض', r_student_void, r_student_void = 'مرفوض'),
    ('تعديل محاولة الغير من المتصفح', 'مرفوض', r_touch_other, r_touch_other = 'مرفوض'),
    ('الطالب يغيّر حد الإعادة', 'مرفوض', r_touch_cap, r_touch_cap = 'مرفوض'),
    ('إلغاء المدرّس متسجل باسمه', 'المدرّس', r_admin_stamp, r_admin_stamp = 'المدرّس'),
    ('بعد إلغاء المدرّس يقدر يبدأ', 'نجح', r_start, r_start = 'نجح'),
    ('البداية دي ما زودتش رصيده', 'مرفوض', r_still_capped, r_still_capped = 'مرفوض'),
    ('محفّز يرفض إلغاء محاولة الغير', 'مرفوض', r_trig_other, r_trig_other = 'مرفوض'),
    ('محاولة الغير لسه قائمة', 'سليم', r_other_safe, r_other_safe = 'سليم'),
    ('محفّز يرفض فوق الحد', 'مرفوض', r_trig_limit, r_trig_limit = 'مرفوض'),
    ('رفع الحد يدّي إعادة', 'نجح', r_raise, r_raise = 'نجح'),
    ('إلغاءات الطالب على امتحان الحد', '2', v_self_voids::text, v_self_voids = 2),
    ('إلغاء المدرّس مش متحسب طالب', '1', v_admin_voids::text, v_admin_voids = 1),
    ('امتحان مقفول', 'مرفوض', r_closed, r_closed = 'مرفوض'),
    ('البنك مش إعادة امتحان', 'مرفوض', r_bank, r_bank = 'مرفوض'),
    ('من غير صلاحية', 'مرفوض', r_denied, r_denied = 'مرفوض'),
    ('حساب موقوف', 'مرفوض', r_blocked, r_blocked = 'مرفوض'),
    ('مستني بره الدرس المجاني', 'مرفوض', r_pending, r_pending = 'مرفوض'),
    ('إعادة ومحاولة لسه مفتوحة', 'مرفوض', r_open_retake, r_open_retake = 'مرفوض'),
    ('تسليم المقالي فيه مقال', 'true', r_essay_flag, r_essay_flag = 'true'),
    ('المحاولة الجديدة اتسلمت وفيها المقال', 'submitted', r_essay_new, r_essay_new = 'submitted'),
    ('إلغاء المقالي متسجل باسم الطالب', 'الطالب', r_essay_owner, r_essay_owner = 'الطالب');

  if (
       select count(distinct p.proname)
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname in ('is_pending_student', 'school_year_open')
     ) < 2 then
    insert into _retake (test, expected, actual, "نجح") values
      ('التجربة وانتهاء الباقة', 'بعد ملف 32', 'لسه مش متطبق', true);
  else
    begin
      execute $chk$
        do $inner$
        declare
          v_student uuid;
          v_admin   uuid;
          v_track   public.content_track;
          v_chapter uuid;
          v_first   uuid;
          v_second  uuid;
          v_practice uuid;
          v_formal  uuid;
          v_other_exam uuid;
          v_expired uuid;
          v_try     uuid;
          v_msg     text;
          v_by      uuid;
        begin
          perform set_config('role', 'postgres', true);
          perform set_config('request.jwt.claims', '{}', true);

          select id into v_admin
          from public.profiles where role = 'admin' and status = 'active' limit 1;

          select id, track into v_student, v_track
          from public.profiles
          where role = 'student' and status = 'active'
          order by created_at
          limit 1;

          update public.platform_settings set max_extra_attempts = 5 where id;
          update public.profiles
          set status = 'pending', full_access = false
          where id = v_student;
          delete from public.permissions where student_id = v_student;

          insert into public.chapters (title, position, kind, track)
          values ('فصل تجربة الإعادة', -1000000, 'chapter', v_track)
          returning id into v_chapter;

          insert into public.lessons (chapter_id, title, position, kind)
          values (v_chapter, 'درس أول تجربة', 1, 'lesson')
          returning id into v_first;

          insert into public.lessons (chapter_id, title, position, kind)
          values (v_chapter, 'درس تاني تجربة', 2, 'lesson')
          returning id into v_second;

          insert into public.exams (lesson_id, title, level, kind, is_open)
          values (v_first, 'تدريب التجربة', 'basic', 'practice', true)
          returning id into v_practice;

          insert into public.exams (lesson_id, title, level, kind, is_open)
          values (v_first, 'امتحان التجربة', 'basic', 'exam', true)
          returning id into v_formal;

          insert into public.exams (lesson_id, title, level, kind, is_open)
          values (v_second, 'تدريب الدرس التاني', 'basic', 'practice', true)
          returning id into v_other_exam;

          insert into public.exam_attempts (exam_id, student_id, status, submitted_at, auto_score, total_points)
          values
            (v_practice, v_student, 'graded', now(), 1, 1),
            (v_formal, v_student, 'graded', now(), 1, 1),
            (v_other_exam, v_student, 'graded', now(), 1, 1);

          perform set_config('role', 'authenticated', true);
          perform set_config(
            'request.jwt.claims',
            json_build_object('sub', v_student, 'role', 'authenticated')::text,
            true
          );

          begin
            v_try := public.retake_exam(v_practice);
            v_msg := 'نجح';
          exception when others then
            v_msg := sqlerrm;
          end;

          perform set_config('role', 'postgres', true);
          perform set_config('request.jwt.claims', '{}', true);
          if v_msg = 'نجح' then
            select voided_by into v_by
            from public.exam_attempts
            where exam_id = v_practice and student_id = v_student and voided_at is not null
            order by voided_at desc
            limit 1;
            if v_by is distinct from v_student then
              v_msg := 'اتلغت باسم حد تاني';
            end if;
          end if;

          insert into _retake (test, expected, actual, "نجح") values
            ('تجربة: إعادة تدريب الدرس الأول', 'نجح', v_msg, v_msg = 'نجح');

          perform set_config('role', 'authenticated', true);
          perform set_config(
            'request.jwt.claims',
            json_build_object('sub', v_student, 'role', 'authenticated')::text,
            true
          );

          begin
            perform public.retake_exam(v_formal);
            v_msg := 'نجح (خطر!)';
          exception when others then
            if sqlerrm like '%FORBIDDEN%' then v_msg := 'مرفوض'; else v_msg := sqlerrm; end if;
          end;

          begin
            perform public.retake_exam(v_other_exam);
            v_try := null;
          exception when others then
            if sqlerrm like '%FORBIDDEN%' then v_try := v_other_exam; else v_try := null; end if;
          end;

          perform set_config('role', 'postgres', true);
          perform set_config('request.jwt.claims', '{}', true);

          insert into _retake (test, expected, actual, "نجح") values
            ('تجربة: امتحان الدرس الأول', 'مرفوض', v_msg, v_msg = 'مرفوض'),
            ('تجربة: تدريب درس تاني', 'مرفوض', case when v_try is null then 'غلط' else 'مرفوض' end, v_try is not null);

          perform set_config('role', 'postgres', true);
          perform set_config('request.jwt.claims', '{}', true);

          update public.profiles
          set status = 'active', full_access = true
          where id = v_student;

          execute 'update public.platform_settings set school_year_ends_on = ''1999-01-01'' where id';

          insert into public.chapters (title, position, kind, track)
          values ('فصل باقة منتهية', 9302, 'chapter', v_track)
          returning id into v_chapter;

          insert into public.lessons (chapter_id, title, position, kind)
          values (v_chapter, 'درس الباقة', 1, 'lesson')
          returning id into v_first;

          insert into public.exams (lesson_id, title, level, kind, is_open)
          values (v_first, 'امتحان الباقة', 'basic', 'exam', true)
          returning id into v_expired;

          insert into public.exam_attempts (exam_id, student_id, status, submitted_at, auto_score, total_points)
          values (v_expired, v_student, 'graded', now(), 1, 1);

          perform set_config('role', 'authenticated', true);
          perform set_config(
            'request.jwt.claims',
            json_build_object('sub', v_student, 'role', 'authenticated')::text,
            true
          );

          begin
            perform public.retake_exam(v_expired);
            v_msg := 'نجح (خطر!)';
          exception when others then
            if sqlerrm like '%FORBIDDEN%' then v_msg := 'مرفوض'; else v_msg := sqlerrm; end if;
          end;

          perform set_config('role', 'postgres', true);
          perform set_config('request.jwt.claims', '{}', true);

          insert into _retake (test, expected, actual, "نجح") values
            ('باقة منتهية', 'مرفوض', v_msg, v_msg = 'مرفوض');

          insert into public.permissions (student_id, resource_type, resource_id, granted_by)
          values (v_student, 'exam', v_expired, v_admin);

          perform set_config('role', 'authenticated', true);
          perform set_config(
            'request.jwt.claims',
            json_build_object('sub', v_student, 'role', 'authenticated')::text,
            true
          );

          begin
            perform public.retake_exam(v_expired);
            v_msg := 'نجح';
          exception when others then
            v_msg := sqlerrm;
          end;

          perform set_config('role', 'postgres', true);
          perform set_config('request.jwt.claims', '{}', true);

          insert into _retake (test, expected, actual, "نجح") values
            ('صلاحية تفصيلية بعد انتهاء الباقة', 'نجح', v_msg, v_msg = 'نجح');
        end
        $inner$
      $chk$;
    exception when others then
      insert into _retake (test, expected, actual, "نجح") values
        ('التجربة وانتهاء الباقة', 'نجح', sqlerrm, false);
    end;
  end if;
end $$;

select n as "#", test as "الاختبار", expected as "المتوقع", actual as "الفعلي", "نجح"
from _retake
order by n;

rollback;
