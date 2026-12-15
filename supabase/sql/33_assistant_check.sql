-- =============================================================================
-- منصة البرمجة — 33: فحص المساعد (شغّله بعد 32، وقتما تشاء)
--
-- ينتحل شخصية طالب حقيقي بعد ما يرفعه مؤقتًا لمساعد، بنفس صلاحيات
-- المتصفح، ويحاول التصحيح والمحتوى والمفاتيح والحذف وتغيير الدور.
-- وبعدين يفعّل الباقة الأساسية لطالب تاني ويتحقق إن الحساب والصلاحية
-- اتظبطوا مع بعض، ثم يسحبها.
--
-- كله جوه transaction ينتهي بـ rollback: ولا دور يتغير، ولا باقة تفضل.
-- المطلوب: مدرّس، وطالبين على الأقل.
-- =============================================================================

begin;

create temporary table _asst (
  n        integer generated always as identity,
  test     text,
  expected text,
  actual   text,
  "نجح"    boolean
) on commit drop;

do $$
declare
  v_admin      uuid;
  v_assistant  uuid;
  v_target     uuid;
  v_assistant_name text;
  v_target_name    text;

  v_chapter uuid;
  v_lesson  uuid;
  v_exam    uuid;
  v_question uuid;
  v_attempt uuid;
  v_file    uuid;

  v_keys      integer;
  v_chapter_n integer;
  v_people    integer;
  v_attempts  integer;
  v_perms     integer;
  v_bank      integer;
  v_files     integer;
  v_packages  integer;
  v_own       integer;
  v_target_visible integer;

  v_status     text;
  v_full       boolean;
  v_expires    timestamptz;
  v_revoked    timestamptz;
  v_perm_left  integer;
  v_motion     boolean;
  v_motion_after boolean;

  v_role       text;
  v_direct_role text;
  v_direct_name text;
  v_direct_access text;
  v_direct_pkg text;
  v_grade      text;
  v_void       text;
  v_override   text;
  v_insights   text;
  v_signins    text;
  v_review     text;
  v_start      text;
  v_grade_one  text;
  v_set_role   text;
  v_self_pkg   text;
  v_admin_pkg  text;
  v_delete_key text;
  v_motion_w   text;
  v_reopen     text;
begin
  select id into v_admin from public.profiles where role = 'admin' limit 1;
  if v_admin is null then
    raise exception 'لا يوجد حساب مدرّس. شغّل 06_make_admin.sql أولاً.';
  end if;

  select id, full_name into v_assistant, v_assistant_name
  from public.profiles
  where role = 'student'
  order by created_at
  limit 1;

  select id, full_name into v_target, v_target_name
  from public.profiles
  where role = 'student'
    and id <> v_assistant
  order by created_at
  limit 1;

  if v_assistant is null or v_target is null then
    raise exception 'الفحص محتاج طالبين على الأقل، وهو بيتراجع في الآخر.';
  end if;

  ---------------------------------------------------------------------------
  -- محتوى مؤقت عشان المحاولات تبقى على حاجة حقيقية مش صفوف الإنتاج بس
  ---------------------------------------------------------------------------
  insert into public.chapters (title, position)
  values ('فصل فحص المساعد', 9201) returning id into v_chapter;

  insert into public.lessons (chapter_id, title, position)
  values (v_chapter, 'درس فحص المساعد', 9201) returning id into v_lesson;

  insert into public.exams (lesson_id, title, level, is_open)
  values (v_lesson, 'امتحان فحص المساعد', 'basic', true) returning id into v_exam;

  insert into public.lesson_files (lesson_id, title, kind, storage_path)
  values (v_lesson, 'ملف فحص المساعد', 'explanation', 'x/assistant-check.pdf')
  returning id into v_file;

  insert into public.questions (exam_id, position, type, body, points)
  values (v_exam, 1, 'true_false', 'سؤال فحص المساعد', 1)
  returning id into v_question;

  insert into public.question_keys (question_id, key)
  values (v_question, '{"value": true}'::jsonb);

  insert into public.exam_attempts (exam_id, student_id, status, submitted_at, total_points, auto_score)
  values (v_exam, v_target, 'graded', now(), 1, 1)
  returning id into v_attempt;

  insert into public.permissions (student_id, resource_type, resource_id, granted_by)
  values (v_target, 'exam', v_exam, v_admin);

  insert into public.file_events (student_id, file_id, action)
  values (v_target, v_file, 'view');

  insert into public.bank_progress (student_id, question_id, state)
  values (v_target, v_question, 'wrong');

  select motion_background into v_motion
  from public.platform_settings
  where id = true;

  -- الرفع لمساعد بيحصل قبل انتحال الشخصية، فـ auth.uid() فاضي والقفل يعدّيه.
  update public.profiles
  set role = 'assistant',
      status = 'active',
      full_access = false
  where id = v_assistant;

  ---------------------------------------------------------------------------
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_assistant, 'role', 'authenticated')::text,
    true
  );

  select count(*) into v_keys from public.question_keys;
  select count(*) into v_chapter_n from public.chapters where id = v_chapter;
  select count(*) into v_people from public.profiles where role = 'admin';
  select count(*) into v_attempts from public.exam_attempts where id = v_attempt;
  select count(*) into v_perms from public.permissions where student_id = v_target;
  select count(*) into v_bank from public.bank_progress where student_id = v_target;
  select count(*) into v_files from public.lesson_files where id = v_file;
  select count(*) into v_own from public.profiles where id = v_assistant;
  select count(*) into v_target_visible from public.profiles where id = v_target and role = 'student';

  begin
    update public.profiles set role = 'admin' where id = v_assistant;
    if found then v_direct_role := 'نجح (خطر!)'; else v_direct_role := 'مرفوض'; end if;
  exception when others then
    v_direct_role := 'مرفوض';
  end;

  begin
    update public.profiles set full_name = 'اسم اتغيّر' where id = v_target;
    if found then v_direct_name := 'نجح (خطر!)'; else v_direct_name := 'مرفوض'; end if;
  exception when others then
    v_direct_name := 'مرفوض';
  end;

  begin
    update public.profiles set full_access = true, status = 'active' where id = v_target;
    if found then v_direct_access := 'نجح (خطر!)'; else v_direct_access := 'مرفوض'; end if;
  exception when others then
    v_direct_access := 'مرفوض';
  end;

  begin
    insert into public.student_packages (student_id, code)
    values (v_target, 'basic');
    v_direct_pkg := 'نجح (خطر!)';
  exception when others then
    v_direct_pkg := 'مرفوض';
  end;

  begin
    perform public.grade_attempt(v_attempt, '[]'::jsonb);
    v_grade := 'نجح (خطر!)';
  exception when others then
    v_grade := 'مرفوض';
  end;

  begin
    perform public.void_attempt(v_attempt);
    v_void := 'نجح (خطر!)';
  exception when others then
    v_void := 'مرفوض';
  end;

  begin
    perform public.override_auto_grade(v_attempt, v_question, 1);
    v_override := 'نجح (خطر!)';
  exception when others then
    v_override := 'مرفوض';
  end;

  begin
    perform public.bank_insights();
    v_insights := 'نجح (خطر!)';
  exception when others then
    v_insights := 'مرفوض';
  end;

  begin
    perform public.student_last_sign_ins();
    v_signins := 'نجح (خطر!)';
  exception when others then
    v_signins := 'مرفوض';
  end;

  begin
    perform public.get_attempt_review(v_attempt);
    v_review := 'نجح (خطر!)';
  exception when others then
    v_review := 'مرفوض';
  end;

  begin
    perform public.start_exam(v_exam);
    v_start := 'نجح (خطر!)';
  exception when others then
    v_start := 'مرفوض';
  end;

  begin
    perform public.grade_one(v_question, '{"value": true}'::jsonb);
    v_grade_one := 'نجح (خطر!)';
  exception when others then
    v_grade_one := 'مرفوض';
  end;

  begin
    perform public.set_assistant_role(v_target, true);
    v_set_role := 'نجح (خطر!)';
  exception when others then
    v_set_role := 'مرفوض';
  end;

  begin
    perform public.apply_student_package(v_assistant, 'basic');
    v_self_pkg := 'نجح (خطر!)';
  exception when others then
    v_self_pkg := 'مرفوض';
  end;

  begin
    perform public.apply_student_package(v_admin, 'basic');
    v_admin_pkg := 'نجح (خطر!)';
  exception when others then
    v_admin_pkg := 'مرفوض';
  end;

  begin
    delete from public.question_keys where question_id = v_question;
    if found then v_delete_key := 'نجح (خطر!)'; else v_delete_key := 'مرفوض'; end if;
  exception when others then
    v_delete_key := 'مرفوض';
  end;

  begin
    update public.platform_settings set motion_background = not v_motion where id = true;
    if found then v_motion_w := 'نجح (خطر!)'; else v_motion_w := 'مرفوض'; end if;
  exception when others then
    v_motion_w := 'مرفوض';
  end;

  -- التفعيل والسحب المفروض ينجحوا، والاتنين مع بعض.
  perform public.apply_student_package(v_target, 'basic');
  perform public.apply_student_package(v_target, 'basic');

  select p.status::text, p.full_access, s.expires_at, s.revoked_at
    into v_status, v_full, v_expires, v_revoked
  from public.profiles p
  left join public.student_packages s
    on s.student_id = p.id and s.code = 'basic'
  where p.id = v_target;

  select count(*) into v_packages
  from public.student_packages
  where student_id = v_target and code = 'basic';

  perform public.revoke_student_package(v_target, 'basic');

  -- السحب يوقف الحساب. المساعد ما يرجّعوش؛ المدرّس بس.
  begin
    perform public.apply_student_package(v_target, 'basic');
    v_reopen := 'نجح (خطر!)';
  exception when others then
    if sqlerrm like '%STUDENT_BLOCKED%' then
      v_reopen := 'مرفوض';
    else
      v_reopen := sqlerrm;
    end if;
  end;

  ---------------------------------------------------------------------------
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);

  select role::text into v_role from public.profiles where id = v_assistant;
  select count(*) into v_perm_left
  from public.permissions
  where student_id = v_target and resource_id = v_exam;

  select motion_background into v_motion_after
  from public.platform_settings
  where id = true;

  insert into _asst (test, expected, actual, "نجح") values
    ('المساعد المُختبَر', '—', v_assistant_name, true),
    ('الطالب المستهدف', '—', v_target_name, true),
    ('قراءة مفاتيح الإجابات', '0', v_keys::text, v_keys = 0),
    ('قراءة فصل الفحص', '0', v_chapter_n::text, v_chapter_n = 0),
    ('قراءة ملف الفحص', '0', v_files::text, v_files = 0),
    ('قراءة حساب المدرّس', '0', v_people::text, v_people = 0),
    ('قراءة محاولة الطالب', '0', v_attempts::text, v_attempts = 0),
    ('قراءة صلاحيات الطالب', '0', v_perms::text, v_perms = 0),
    ('قراءة تقدّم البنك', '0', v_bank::text, v_bank = 0),
    ('يشوف نفسه', '1', v_own::text, v_own = 1),
    ('يشوف الطالب', '1', v_target_visible::text, v_target_visible = 1),
    ('ترقية نفسه لمدرّس', 'مرفوض', v_direct_role, v_direct_role = 'مرفوض'),
    ('تغيير اسم الطالب مباشرة', 'مرفوض', v_direct_name, v_direct_name = 'مرفوض'),
    ('فتح الصلاحية بطلب مباشر', 'مرفوض', v_direct_access, v_direct_access = 'مرفوض'),
    ('كتابة جدول الباقات مباشرة', 'مرفوض', v_direct_pkg, v_direct_pkg = 'مرفوض'),
    ('grade_attempt', 'مرفوض', v_grade, v_grade = 'مرفوض'),
    ('void_attempt', 'مرفوض', v_void, v_void = 'مرفوض'),
    ('override_auto_grade', 'مرفوض', v_override, v_override = 'مرفوض'),
    ('bank_insights', 'مرفوض', v_insights, v_insights = 'مرفوض'),
    ('student_last_sign_ins', 'مرفوض', v_signins, v_signins = 'مرفوض'),
    ('get_attempt_review لمحاولة غيره', 'مرفوض', v_review, v_review = 'مرفوض'),
    ('start_exam', 'مرفوض', v_start, v_start = 'مرفوض'),
    ('grade_one', 'مرفوض', v_grade_one, v_grade_one = 'مرفوض'),
    ('set_assistant_role', 'مرفوض', v_set_role, v_set_role = 'مرفوض'),
    ('باقة على نفسه', 'مرفوض', v_self_pkg, v_self_pkg = 'مرفوض'),
    ('باقة على المدرّس', 'مرفوض', v_admin_pkg, v_admin_pkg = 'مرفوض'),
    ('حذف مفتاح إجابة', 'مرفوض', v_delete_key, v_delete_key = 'مرفوض'),
    ('تعديل خلفية المنصة', 'مرفوض', v_motion_w, v_motion_w = 'مرفوض'),
    ('الخلفية ما اتغيرتش', v_motion::text, v_motion_after::text, v_motion_after is not distinct from v_motion),
    ('بعد التفعيل: الحالة', 'active', v_status, v_status = 'active'),
    ('بعد التفعيل: صلاحية شاملة', 'true', v_full::text, v_full),
    ('بعد التفعيل: من غير انتهاء', 'null', coalesce(v_expires::text, 'null'), v_expires is null),
    ('بعد التفعيل: مش مسحوبة', 'null', coalesce(v_revoked::text, 'null'), v_revoked is null),
    ('صف باقة واحد بعد التفعيل مرتين', '1', v_packages::text, v_packages = 1),
    ('بعد السحب: الحساب موقوف', 'blocked',
      (select status::text from public.profiles where id = v_target),
      (select status = 'blocked' from public.profiles where id = v_target)),
    ('بعد السحب: الصلاحية الشاملة اتشالت', 'false',
      (select full_access::text from public.profiles where id = v_target),
      (select full_access = false from public.profiles where id = v_target)),
    ('المساعد يرجّع حساباً موقوفاً', 'مرفوض', v_reopen, v_reopen = 'مرفوض'),
    ('بعد السحب: الباقة متعلّمة مسحوبة', 'revoked',
      (select case when revoked_at is null then 'open' else 'revoked' end
         from public.student_packages where student_id = v_target and code = 'basic'),
      (select revoked_at is not null
         from public.student_packages where student_id = v_target and code = 'basic')),
    ('الصلاحية التفصيلية ما اتمسحتش', '1', v_perm_left::text, v_perm_left = 1),
    ('دور المساعد ما اترفعش بالغلط', 'assistant', v_role, v_role = 'assistant');
end $$;

select n as "#", test as "الاختبار", expected as "المتوقع", actual as "الفعلي", "نجح"
from _asst
order by n;

rollback;
