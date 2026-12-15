-- =============================================================================
-- منصة البرمجة — 34: فحص التجربة وتاريخ السنة (بعد 32)
--
-- طالب pending يفتح أول درس في مساره: ملفاته وتدريبه، ومش الامتحان
-- ولا الدرس اللي بعده ولا مفاتيح الإجابات.
-- والباقة الأساسية (full_access) تقف بعد تاريخ السنة، والصلاحية
-- التفصيلية لأ.
--
-- جوه transaction وآخره rollback. محتاج طالب واحد على الأقل.
-- الفصل المؤقت ترتيبه سالب عشان يبقى «الأول» طول الفحص، وبعدين يترجع.
-- =============================================================================

begin;

create temporary table _trial (
  n        integer generated always as identity,
  test     text,
  expected text,
  actual   text,
  "نجح"    boolean
) on commit drop;

do $$
declare
  v_student uuid;
  v_name    text;
  v_chapter uuid;
  v_first   uuid;
  v_second  uuid;
  v_file1   uuid;
  v_file2   uuid;
  v_practice uuid;
  v_formal  uuid;
  v_q_practice uuid;
  v_q_formal uuid;

  v_files1   integer;
  v_files2   integer;
  v_see_prac integer;
  v_see_exam integer;
  v_qs_prac  integer;
  v_qs_exam  integer;
  v_keys     integer;
  v_start_ok text;
  v_start_no text;
  v_year_off integer;
  v_granular integer;
  v_year_on  integer;
  v_date_w   text;
begin
  select id, full_name into v_student, v_name
  from public.profiles
  where role = 'student'
  order by created_at
  limit 1;

  if v_student is null then
    raise exception 'الفحص محتاج طالب واحد على الأقل، وهو بيتراجع في الآخر.';
  end if;

  insert into public.chapters (title, position, kind, track)
  values ('فصل فحص التجربة', -100000, 'chapter', 'ar')
  returning id into v_chapter;

  insert into public.lessons (chapter_id, title, position, kind)
  values (v_chapter, 'الدرس الأول للفحص', 1, 'lesson')
  returning id into v_first;

  insert into public.lessons (chapter_id, title, position, kind)
  values (v_chapter, 'الدرس الثاني للفحص', 2, 'lesson')
  returning id into v_second;

  insert into public.lesson_files (lesson_id, title, kind, storage_path)
  values (v_first, 'ملف الدرس الأول', 'explanation', 'x/trial-1.pdf')
  returning id into v_file1;

  insert into public.lesson_files (lesson_id, title, kind, storage_path)
  values (v_second, 'ملف الدرس الثاني', 'explanation', 'x/trial-2.pdf')
  returning id into v_file2;

  insert into public.exams (lesson_id, title, level, kind, is_open)
  values (v_first, 'تدريب الدرس الأول', 'basic', 'practice', true)
  returning id into v_practice;

  insert into public.exams (lesson_id, title, level, kind, is_open)
  values (v_first, 'امتحان الدرس الأول', 'basic', 'exam', true)
  returning id into v_formal;

  insert into public.questions (exam_id, position, type, body, points)
  values (v_practice, 1, 'true_false', 'سؤال تدريب', 1)
  returning id into v_q_practice;

  insert into public.questions (exam_id, position, type, body, points)
  values (v_formal, 1, 'true_false', 'سؤال امتحان', 1)
  returning id into v_q_formal;

  insert into public.question_keys (question_id, key)
  values (v_q_practice, '{"value": true}'::jsonb),
         (v_q_formal, '{"value": false}'::jsonb);

  update public.profiles
  set role = 'student',
      status = 'pending',
      full_access = false,
      track = 'ar'
  where id = v_student;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );

  select count(*) into v_files1 from public.lesson_files where id = v_file1;
  select count(*) into v_files2 from public.lesson_files where id = v_file2;
  select count(*) into v_see_prac from public.exams where id = v_practice;
  select count(*) into v_see_exam from public.exams where id = v_formal;
  select count(*) into v_qs_prac from public.questions where id = v_q_practice;
  select count(*) into v_qs_exam from public.questions where id = v_q_formal;
  select count(*) into v_keys from public.question_keys;

  begin
    perform public.start_exam(v_practice);
    v_start_ok := 'نجح';
  exception when others then
    v_start_ok := 'مرفوض';
  end;

  begin
    perform public.start_exam(v_formal);
    v_start_no := 'نجح (خطر!)';
  exception when others then
    v_start_no := 'مرفوض';
  end;

  begin
    update public.platform_settings set school_year_ends_on = '1999-01-01' where id = true;
    if found then v_date_w := 'نجح (خطر!)'; else v_date_w := 'مرفوض'; end if;
  exception when others then
    v_date_w := 'مرفوض';
  end;

  ---------------------------------------------------------------------------
  -- الباقة خلّصت، والصلاحية التفصيلية لسه شغالة
  ---------------------------------------------------------------------------
  perform set_config('role', 'postgres', true);
  -- من غير sub، قفل profiles ما يفتكرش إن الطالب هو اللي بيعدّل نفسه.
  perform set_config('request.jwt.claims', '{}', true);

  update public.profiles
  set status = 'active', full_access = true
  where id = v_student;

  update public.platform_settings
  set school_year_ends_on = '2000-01-01'
  where id = true;

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  perform set_config('role', 'authenticated', true);

  select count(*) into v_year_off from public.lesson_files where id = v_file2;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);

  insert into public.permissions (student_id, resource_type, resource_id, granted_by)
  values (v_student, 'file', v_file2, v_student);

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  perform set_config('role', 'authenticated', true);

  select count(*) into v_granular from public.lesson_files where id = v_file2;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);

  update public.platform_settings
  set school_year_ends_on = '2999-12-31'
  where id = true;

  delete from public.permissions
  where student_id = v_student and resource_id = v_file2;

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_student, 'role', 'authenticated')::text,
    true
  );
  perform set_config('role', 'authenticated', true);

  select count(*) into v_year_on from public.lesson_files where id = v_file2;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);

  insert into _trial (test, expected, actual, "نجح") values
    ('الطالب', '—', v_name, true),
    ('ملف الدرس الأول', '1', v_files1::text, v_files1 = 1),
    ('ملف الدرس الثاني', '0', v_files2::text, v_files2 = 0),
    ('تدريب الدرس الأول', '1', v_see_prac::text, v_see_prac = 1),
    ('امتحان الدرس الأول', '0', v_see_exam::text, v_see_exam = 0),
    ('أسئلة التدريب', '1', v_qs_prac::text, v_qs_prac = 1),
    ('أسئلة الامتحان', '0', v_qs_exam::text, v_qs_exam = 0),
    ('مفاتيح الإجابات', '0', v_keys::text, v_keys = 0),
    ('بدء التدريب', 'نجح', v_start_ok, v_start_ok = 'نجح'),
    ('بدء الامتحان', 'مرفوض', v_start_no, v_start_no = 'مرفوض'),
    ('الطالب يغيّر تاريخ السنة', 'مرفوض', v_date_w, v_date_w = 'مرفوض'),
    ('بعد انتهاء السنة: ملف الباقة', '0', v_year_off::text, v_year_off = 0),
    ('بعد انتهاء السنة: صلاحية تفصيلية', '1', v_granular::text, v_granular = 1),
    ('قبل انتهاء السنة: ملف الباقة', '1', v_year_on::text, v_year_on = 1);
end $$;

select n as "#", test as "الاختبار", expected as "المتوقع", actual as "الفعلي", "نجح"
from _trial
order by n;

rollback;
