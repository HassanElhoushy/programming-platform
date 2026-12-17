-- =============================================================================
-- منصة البرمجة — 40: فحص تصحيح المساعد (شغّله بعد 39، وقتما تشاء)
--
-- ينتحل مساعدًا بنفس صلاحيات المتصفح: يقرأ طابور التصحيح، يعتمد
-- المقالي، ويشوف الإجابة النموذجية. وبعدين يتأكد إن وضع الموافقة
-- التلقائية والمحتوى والمفاتيح والحذف والسؤال الموضوعي لسه مقفولين،
-- وإن الطالب ما شافش المفتاح.
--
-- كله جوه transaction ينتهي بـ rollback.
-- المطلوب: مدرّس، وطالبين على الأقل، وملف 39 متطبّق.
-- ملف 33 أقدم من كده: صفوف «قراءة المحاولة» وgrade_attempt فيه
-- بقت عكس السلوك الجديد. شغّل الملف ده مش 33.
-- =============================================================================

begin;

create temporary table _grade (
  n        integer generated always as identity,
  test     text,
  expected text,
  actual   text,
  "نجح"    boolean
) on commit drop;

do $$
declare
  v_admin     uuid;
  v_assistant uuid;
  v_target    uuid;

  v_chapter uuid;
  v_lesson  uuid;
  v_exam    uuid;
  v_file    uuid;
  v_tf      uuid;
  v_essay   uuid;
  v_attempt uuid;
  v_live_exam uuid;
  v_live_q uuid;
  v_live   uuid;

  v_chapter_n integer;
  v_lesson_n  integer;
  v_exam_n    integer;
  v_file_n    integer;
  v_question_n integer;
  v_key_n     integer;
  v_attempt_n integer;
  v_answer_n  integer;
  v_suggest_n integer;
  v_live_attempt_n integer;
  v_live_answer_n integer;
  v_keys_left integer;

  v_direct    text;
  v_awarded   numeric;
  v_source    text;
  v_grader    uuid;
  v_status    text;
  v_manual    numeric;
  v_suggest_after integer;
  v_title     text;
  v_mode      text;
  v_mode_after text;
  v_model     text;
  v_student_model text;
  v_student_keys integer;
  v_student_exam integer;

  v_grade_live text;
  v_review_live text;
  v_override text;
  v_void text;
  v_apply text;
  v_set_role text;
  v_student_grade text;
  v_exam_title text := 'امتحان فحص تصحيح المساعد';
begin
  select id into v_admin from public.profiles where role = 'admin' limit 1;
  if v_admin is null then
    raise exception 'لا يوجد حساب مدرّس. شغّل 06_make_admin.sql أولاً.';
  end if;

  select id into v_assistant
  from public.profiles
  where role = 'student'
  order by created_at
  limit 1;

  select id into v_target
  from public.profiles
  where role = 'student'
    and id <> v_assistant
  order by created_at
  limit 1;

  if v_assistant is null or v_target is null then
    raise exception 'الفحص محتاج طالبين على الأقل، وهو بيتراجع في الآخر.';
  end if;

  insert into public.chapters (title, position)
  values ('فصل فحص تصحيح المساعد', 9301) returning id into v_chapter;

  insert into public.lessons (chapter_id, title, position)
  values (v_chapter, 'درس فحص تصحيح المساعد', 9301) returning id into v_lesson;

  insert into public.exams (lesson_id, title, level, is_open)
  values (v_lesson, v_exam_title, 'basic', true) returning id into v_exam;

  insert into public.lesson_files (lesson_id, title, kind, storage_path)
  values (v_lesson, 'ملف فحص التصحيح', 'explanation', 'x/assistant-grading.pdf')
  returning id into v_file;

  insert into public.questions (exam_id, position, type, body, points)
  values (v_exam, 1, 'true_false', 'سؤال موضوعي للفحص', 1)
  returning id into v_tf;

  insert into public.question_keys (question_id, key)
  values (v_tf, '{"value": true}'::jsonb);

  insert into public.questions (exam_id, position, type, body, points)
  values (v_exam, 2, 'essay', 'سؤال مقالي للفحص', 5)
  returning id into v_essay;

  insert into public.question_keys (question_id, model_answer)
  values (v_essay, 'إجابة نموذجية للفحص');

  insert into public.exam_attempts (
    exam_id, student_id, status, submitted_at, total_points, auto_score
  ) values (
    v_exam, v_target, 'submitted', now(), 6, 1
  ) returning id into v_attempt;

  insert into public.answers (attempt_id, question_id, response, image_path)
  values (
    v_attempt,
    v_essay,
    '{"text":"إجابة الطالب"}'::jsonb,
    v_target::text || '/' || v_attempt::text || '/' || v_essay::text || '.jpg'
  );

  insert into public.ai_grade_suggestions (attempt_id, question_id, awarded_points, feedback)
  values (v_attempt, v_essay, 3, 'اقتراح لسه ما اتعمدش');

  insert into public.exams (lesson_id, title, level, is_open)
  values (v_lesson, 'امتحان لسه بيتكتب', 'basic', true) returning id into v_live_exam;

  insert into public.questions (exam_id, position, type, body, points)
  values (v_live_exam, 1, 'essay', 'مقالي لسه بيتكتب', 2)
  returning id into v_live_q;

  insert into public.exam_attempts (exam_id, student_id, status)
  values (v_live_exam, v_target, 'in_progress')
  returning id into v_live;

  insert into public.answers (attempt_id, question_id, response)
  values (v_live, v_live_q, '{"text":"لسه بيكتب"}'::jsonb);

  -- الامتحان مؤرشف عشان طالب بصلاحية شاملة ما يفتحوش من مساره.
  -- المساعد لسه يقرأه من سياسة التصحيح.
  update public.exams
  set archived_at = now()
  where id in (v_exam, v_live_exam);

  update public.profiles
  set role = 'assistant', status = 'active', full_access = false
  where id = v_assistant;

  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_assistant, 'role', 'authenticated')::text,
    true
  );

  select count(*) into v_chapter_n from public.chapters where id = v_chapter;
  select count(*) into v_lesson_n from public.lessons where id = v_lesson;
  select count(*) into v_exam_n from public.exams where id = v_exam;
  select count(*) into v_file_n from public.lesson_files where id = v_file;
  select count(*) into v_question_n from public.questions where id = v_essay;
  select count(*) into v_key_n from public.question_keys where question_id = v_essay;
  select count(*) into v_attempt_n from public.exam_attempts where id = v_attempt;
  select count(*) into v_answer_n
  from public.answers
  where attempt_id = v_attempt and image_path is not null;
  select count(*) into v_suggest_n
  from public.ai_grade_suggestions
  where attempt_id = v_attempt;
  select count(*) into v_live_attempt_n from public.exam_attempts where id = v_live;
  select count(*) into v_live_answer_n from public.answers where attempt_id = v_live;

  update public.answers
  set awarded_points = 99
  where attempt_id = v_attempt and question_id = v_essay;
  select coalesce(awarded_points::text, 'null') into v_direct
  from public.answers
  where attempt_id = v_attempt and question_id = v_essay;

  delete from public.question_keys where question_id = v_essay;
  select count(*) into v_keys_left
  from public.question_keys
  where question_id = v_essay;

  update public.exams set title = 'عنوان اتغيّر' where id = v_exam;
  select title into v_title from public.exams where id = v_exam;

  select ai_grading_mode into v_mode from public.platform_settings where id;
  update public.platform_settings
  set ai_grading_mode = case when v_mode = 'auto' then 'suggest' else 'auto' end
  where id;
  select ai_grading_mode into v_mode_after from public.platform_settings where id;

  begin
    perform public.grade_attempt(v_live, '[]'::jsonb);
    v_grade_live := 'نجح (خطر!)';
  exception when others then
    v_grade_live := 'مرفوض';
  end;

  begin
    perform public.get_attempt_review(v_live);
    v_review_live := 'نجح (خطر!)';
  exception when others then
    v_review_live := 'مرفوض';
  end;

  begin
    perform public.override_auto_grade(v_attempt, v_tf, 1);
    v_override := 'نجح (خطر!)';
  exception when others then
    v_override := 'مرفوض';
  end;

  begin
    perform public.void_attempt(v_attempt);
    v_void := 'نجح (خطر!)';
  exception when others then
    v_void := 'مرفوض';
  end;

  begin
    perform public.apply_ai_grades(v_attempt, '[]'::jsonb);
    v_apply := 'نجح (خطر!)';
  exception when others then
    v_apply := 'مرفوض';
  end;

  begin
    perform public.set_assistant_role(v_target, true);
    v_set_role := 'نجح (خطر!)';
  exception when others then
    v_set_role := 'مرفوض';
  end;

  perform public.grade_attempt(
    v_attempt,
    jsonb_build_array(jsonb_build_object(
      'question_id', v_essay,
      'awarded_points', 4,
      'feedback', 'كويسة'
    ))
  );

  select a.awarded_points, a.grade_source, a.graded_by, t.status::text, t.manual_score
    into v_awarded, v_source, v_grader, v_status, v_manual
  from public.answers a
  join public.exam_attempts t on t.id = a.attempt_id
  where a.attempt_id = v_attempt and a.question_id = v_essay;

  select count(*) into v_suggest_after
  from public.ai_grade_suggestions
  where attempt_id = v_attempt;

  select q ->> 'model_answer' into v_model
  from jsonb_array_elements(public.get_attempt_review(v_attempt) -> 'questions') as q
  where q ->> 'type' = 'essay';

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_target, 'role', 'authenticated')::text,
    true
  );

  select count(*) into v_student_keys
  from public.question_keys
  where question_id = v_essay;
  select count(*) into v_student_exam from public.exams where id = v_exam;

  begin
    perform public.grade_attempt(v_attempt, '[]'::jsonb);
    v_student_grade := 'نجح (خطر!)';
  exception when others then
    v_student_grade := 'مرفوض';
  end;

  select q ->> 'model_answer' into v_student_model
  from jsonb_array_elements(public.get_attempt_review(v_attempt) -> 'questions') as q
  where q ->> 'type' = 'essay';

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);

  insert into _grade (test, expected, actual, "نجح") values
    ('قراءة الفصل', '1', v_chapter_n::text, v_chapter_n = 1),
    ('قراءة الدرس', '1', v_lesson_n::text, v_lesson_n = 1),
    ('قراءة الامتحان', '1', v_exam_n::text, v_exam_n = 1),
    ('قراءة ملف الدرس', '0', v_file_n::text, v_file_n = 0),
    ('قراءة السؤال', '1', v_question_n::text, v_question_n = 1),
    ('قراءة مفتاح المقالي', '1', v_key_n::text, v_key_n = 1),
    ('قراءة التسليم', '1', v_attempt_n::text, v_attempt_n = 1),
    ('قراءة صورة الإجابة', '1', v_answer_n::text, v_answer_n = 1),
    ('قراءة اقتراح الذكاء الاصطناعي', '1', v_suggest_n::text, v_suggest_n = 1),
    ('يشوف محاولة لسه بتتكتب', '1', v_live_attempt_n::text, v_live_attempt_n = 1),
    ('ما يقراش إجابة لسه بتتكتب', '0', v_live_answer_n::text, v_live_answer_n = 0),
    ('تعديل الدرجة من الجدول مباشرة', 'null', v_direct, v_direct = 'null'),
    ('حذف مفتاح الإجابة', '1', v_keys_left::text, v_keys_left = 1),
    ('تعديل عنوان الامتحان', v_exam_title, v_title, v_title = v_exam_title),
    ('وضع الموافقة التلقائية ما اتبدّلش', v_mode, v_mode_after, v_mode_after is not distinct from v_mode),
    ('grade_attempt على محاولة مفتوحة', 'مرفوض', v_grade_live, v_grade_live = 'مرفوض'),
    ('get_attempt_review لمحاولة مفتوحة', 'مرفوض', v_review_live, v_review_live = 'مرفوض'),
    ('override_auto_grade', 'مرفوض', v_override, v_override = 'مرفوض'),
    ('void_attempt', 'مرفوض', v_void, v_void = 'مرفوض'),
    ('apply_ai_grades', 'مرفوض', v_apply, v_apply = 'مرفوض'),
    ('set_assistant_role', 'مرفوض', v_set_role, v_set_role = 'مرفوض'),
    ('درجة المقالي', '4', case when v_awarded = 4 then '4' else coalesce(v_awarded::text, 'null') end, v_awarded = 4),
    ('مصدر الدرجة', 'manual', v_source, v_source = 'manual'),
    ('اللي صحّح هو المساعد', v_assistant::text, v_grader::text, v_grader = v_assistant),
    ('حالة التسليم', 'graded', v_status, v_status = 'graded'),
    ('مجموع المقالي', '4', case when v_manual = 4 then '4' else coalesce(v_manual::text, 'null') end, v_manual = 4),
    ('الاقتراح اتشال بعد الاعتماد', '0', v_suggest_after::text, v_suggest_after = 0),
    ('الإجابة النموذجية ظاهرة للمساعد', 'إجابة نموذجية للفحص', v_model, v_model = 'إجابة نموذجية للفحص'),
    ('الطالب ما يقراش المفتاح', '0', v_student_keys::text, v_student_keys = 0),
    ('الطالب ما يفتحش امتحان الفحص', '0', v_student_exam::text, v_student_exam = 0),
    ('grade_attempt من الطالب', 'مرفوض', v_student_grade, v_student_grade = 'مرفوض'),
    ('الإجابة النموذجية مخفية عن الطالب', 'null', coalesce(v_student_model, 'null'), v_student_model is null);
end $$;

select n as "#", test as "الاختبار", expected as "المتوقع", actual as "الفعلي", "نجح"
from _grade
order by n;

rollback;
