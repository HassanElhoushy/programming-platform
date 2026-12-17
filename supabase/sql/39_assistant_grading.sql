-- =============================================================================
-- منصة البرمجة — 39: المساعد يصحّح المقالي
--
-- شغّل هذا الملف بعد 38_self_retakes_check.sql.
-- من محرّر SQL في Supabase، والصقه كما هو.
--
-- المساعد من ملف 32 كان يفتح الطلبة والباقة فقط. التصحيح والمفاتيح
-- كانوا على is_admin. هنا يقرأ ما يلزم لصفحة التصحيح، ويعتمد درجة
-- المقالي من grade_attempt، ويشوف الإجابة النموذجية وهو بيراجع.
-- وضع «موافقة تلقائية على تصحيح المقالي» يفضل كتابة المدرّس على
-- platform_settings. المحتوى والامتحانات والحذف والأدوار زي ما هم.
--
-- ملف 33 اتكتب قبل كده وبيتوقع إن المساعد ما يقرأش المحاولات وما
-- يناديش grade_attempt. بعد الملف ده الصفوف دي هتبان فاشلة لو أعدت
-- تشغيل 33. الفحص الحالي هو 40، وبيرجع كله في الآخر.
--
-- صور إجابات المقالي مش سياسة تخزين. الـ buckets بلا سياسات عمداً،
-- والرابط الموقّع يطلع من مسار /answer-image بعد ما سياسة المحاولة
-- تسمح للمساعد يقرأ الصف. لا تضف سياسة على التخزين.
--
-- نشر الدرجة الآلية (apply_ai_grades) لسه مش ممنوح لـ authenticated.
-- السيرفر بيناديها بمفتاح الخدمة بعد ما الإجراء يتأكد إن المستدعي
-- مدرّس أو مساعد. المساعد ما يبدّلش وضع النشر.
-- =============================================================================


-- ---------------------------------------------------------------------------
-- مدرّس أو مساعد شغّال. مش طالب.
-- ---------------------------------------------------------------------------
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or public.is_assistant();
$$;

revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;


-- ---------------------------------------------------------------------------
-- قراءة بس، عشان طابور التصحيح وصفحة التسليم يرسموا المسار والاسم.
-- الكتابة تفضل على سياسات is_admin القديمة. مفيش سياسة ملفات ولا
-- صلاحيات ولا بنك: المساعد مش بيدير المحتوى.
-- ---------------------------------------------------------------------------
drop policy if exists chapters_staff_select on public.chapters;
create policy chapters_staff_select on public.chapters
  for select to authenticated
  using ((select public.is_staff()));

drop policy if exists lessons_staff_select on public.lessons;
create policy lessons_staff_select on public.lessons
  for select to authenticated
  using ((select public.is_staff()));

drop policy if exists exams_staff_select on public.exams;
create policy exams_staff_select on public.exams
  for select to authenticated
  using ((select public.is_staff()));

drop policy if exists questions_staff_select on public.questions;
create policy questions_staff_select on public.questions
  for select to authenticated
  using ((select public.is_staff()));

-- المفاتيح سرّ. القراءة للمساعد عشان الإجابة النموذجية والمفتاح
-- وهو بيصحّح. الكتابة تفضل للمدرّس من السياسة القديمة (for all).
drop policy if exists question_keys_staff_select on public.question_keys;
create policy question_keys_staff_select on public.question_keys
  for select to authenticated
  using ((select public.is_staff()));

drop policy if exists exam_attempts_staff_select on public.exam_attempts;
create policy exam_attempts_staff_select on public.exam_attempts
  for select to authenticated
  using ((select public.is_staff()));

-- إجابة لسه بتتكتب ما تتفتحش. التسليم وبعده بس.
-- التعديل المباشر على الجدول مقفول؛ الاعتماد يعدّي من grade_attempt.
drop policy if exists answers_staff_select on public.answers;
create policy answers_staff_select on public.answers
  for select to authenticated
  using (
    (select public.is_staff())
    and exists (
      select 1
      from public.exam_attempts attempt
      where attempt.id = answers.attempt_id
        and attempt.status <> 'in_progress'
    )
  );

drop policy if exists ai_grade_suggestions_staff_select on public.ai_grade_suggestions;
create policy ai_grade_suggestions_staff_select
  on public.ai_grade_suggestions
  for select to authenticated
  using ((select public.is_staff()));


-- ---------------------------------------------------------------------------
-- حفظ المدرّس أو المساعد يعتمد الدرجة ويمسح علامة الذكاء الاصطناعي،
-- ويشيل الاقتراح اللي اتراجع. أي حفظ من هنا، حتى لو الرقم ما تغيّرش،
-- يعني إن إنسان راجع. السؤال الموضوعي مش من هنا.
-- ---------------------------------------------------------------------------
create or replace function public.grade_attempt(p_attempt_id uuid, p_grades jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.exam_attempts%rowtype;
  v_uid     uuid := (select auth.uid());
  v_g       jsonb;
  v_qid     uuid;
  v_points  numeric(6, 2);
  v_awarded numeric(6, 2);
  v_manual  numeric(7, 2);
  v_pending integer;
begin
  if not public.is_staff() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_attempt from public.exam_attempts where id = p_attempt_id for update;
  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_attempt.status = 'in_progress' then
    raise exception 'NOT_SUBMITTED' using errcode = '42501';
  end if;

  for v_g in select * from jsonb_array_elements(public.jsonb_arr(p_grades))
  loop
    v_qid := (v_g ->> 'question_id')::uuid;

    select q.points into v_points
    from public.questions q
    where q.id = v_qid
      and q.exam_id = v_attempt.exam_id
      and q.type = 'essay';

    if not found then
      continue;
    end if;

    v_awarded := least(greatest(coalesce((v_g ->> 'awarded_points')::numeric, 0), 0), v_points);

    insert into public.answers (
      attempt_id, question_id, awarded_points, feedback, graded_by, graded_at, grade_source, updated_at
    ) values (
      p_attempt_id,
      v_qid,
      v_awarded,
      nullif(trim(coalesce(v_g ->> 'feedback', '')), ''),
      v_uid,
      now(),
      'manual',
      now()
    )
    on conflict (attempt_id, question_id) do update
      set awarded_points = excluded.awarded_points,
          feedback       = excluded.feedback,
          graded_by      = excluded.graded_by,
          graded_at      = excluded.graded_at,
          grade_source   = 'manual';
  end loop;

  select coalesce(sum(a.awarded_points), 0)
    into v_manual
  from public.questions q
  join public.answers a on a.question_id = q.id and a.attempt_id = p_attempt_id
  where q.exam_id = v_attempt.exam_id and q.type = 'essay';

  select count(*)
    into v_pending
  from public.questions q
  left join public.answers a on a.question_id = q.id and a.attempt_id = p_attempt_id
  where q.exam_id = v_attempt.exam_id
    and q.type = 'essay'
    and (a.graded_at is null);

  update public.exam_attempts set
    manual_score = v_manual,
    status       = case when v_pending = 0 then 'graded' else 'submitted' end::public.attempt_status
  where id = p_attempt_id;

  delete from public.ai_grade_suggestions s
  where s.attempt_id = p_attempt_id
    and exists (
      select 1
      from public.answers a
      join public.questions q on q.id = a.question_id
      where a.attempt_id = p_attempt_id
        and a.question_id = s.question_id
        and q.type = 'essay'
        and a.grade_source = 'manual'
        and a.graded_at is not null
    );

  return jsonb_build_object(
    'manual_score', v_manual,
    'pending',      v_pending,
    'status',       case when v_pending = 0 then 'graded' else 'submitted' end
  );
end;
$$;


-- ---------------------------------------------------------------------------
-- المراجعة. المساعد يشوف تسليمًا خلّص، والإجابة النموذجية والمفتاح
-- ظاهرين له عشان يصحّح. محاولة لسه بتتكتب لأ: إجابة الطالب الحية
-- ما تخرجش من الدالة حتى لو السياسة على الجدول قفلتها.
-- المدرّس زي ما كان، والطالب لسه مربوط بـ reveal_answers.
-- ---------------------------------------------------------------------------
create or replace function public.get_attempt_review(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt      public.exam_attempts%rowtype;
  v_exam         public.exams%rowtype;
  v_lesson       public.lessons%rowtype;
  v_chapter      public.chapters%rowtype;
  v_is_admin     boolean := public.is_admin();
  v_is_assistant boolean := public.is_assistant();
  v_reveal       boolean;
  v_questions    jsonb;
begin
  select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_is_assistant and not v_is_admin then
    if v_attempt.status = 'in_progress' then
      raise exception 'NOT_SUBMITTED' using errcode = '42501';
    end if;
  elsif not v_is_admin then
    if v_attempt.student_id <> (select auth.uid()) then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;
    if v_attempt.status = 'in_progress' then
      raise exception 'NOT_SUBMITTED' using errcode = '42501';
    end if;
  end if;

  select * into v_exam    from public.exams    where id = v_attempt.exam_id;
  select * into v_lesson  from public.lessons  where id = v_exam.lesson_id;
  select * into v_chapter from public.chapters where id = v_lesson.chapter_id;

  v_reveal := v_is_admin or v_is_assistant or v_exam.reveal_answers;

  select coalesce(jsonb_agg(s.payload order by s.pos), '[]'::jsonb)
    into v_questions
  from (
    select
      q.position as pos,
      jsonb_build_object(
        'id',          q.id,
        'position',    q.position,
        'type',        q.type,
        'body',        q.body,
        'points',      q.points,
        'blank_count', q.blank_count,
        'options', coalesce((
          select jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body, 'role', o.role) order by o.position)
          from public.question_options o
          where o.question_id = q.id
        ), '[]'::jsonb),
        'response',       a.response,
        'image_path',     a.image_path,
        'feedback',       a.feedback,
        'grade_source',   a.grade_source,
        'awarded_points', case when v_reveal or q.type = 'essay' then a.awarded_points end,
        'is_correct',     case when v_reveal then a.is_correct end,
        'correct',        case when v_reveal then k.key end,
        'model_answer',   case when v_reveal then nullif(trim(coalesce(k.model_answer, '')), '') end
      ) as payload
    from public.questions q
    left join public.answers a
      on a.attempt_id = p_attempt_id and a.question_id = q.id
    left join public.question_keys k
      on k.question_id = q.id
    where q.exam_id = v_attempt.exam_id
  ) s;

  return jsonb_build_object(
    'attempt', jsonb_build_object(
      'id',                 v_attempt.id,
      'status',             v_attempt.status,
      'started_at',         v_attempt.started_at,
      'submitted_at',       v_attempt.submitted_at,
      'time_spent_seconds', v_attempt.time_spent_seconds,
      'exceeded_duration',  v_attempt.exceeded_duration,
      'auto_score',         v_attempt.auto_score,
      'manual_score',       v_attempt.manual_score,
      'total_points',       v_attempt.total_points
    ),
    'exam', jsonb_build_object(
      'id',               v_exam.id,
      'title',            v_exam.title,
      'level',            v_exam.level,
      'kind',             v_exam.kind,
      'duration_minutes', v_exam.duration_minutes,
      'reveal_answers',   v_exam.reveal_answers
    ),
    'lesson_position',  v_lesson.position,
    'lesson_title',     v_lesson.title,
    'lesson_kind',      v_lesson.kind,
    'chapter_position', v_chapter.position,
    'chapter_title',    v_chapter.title,
    'chapter_kind',     v_chapter.kind,
    'reveal',           v_reveal,
    'questions',        v_questions
  );
end;
$$;
