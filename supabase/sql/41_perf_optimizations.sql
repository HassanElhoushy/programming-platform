-- =============================================================================
-- منصة البرمجة — 41: عدّ البنك في رحلة واحدة، وفهارس المسارات الساخنة
--
-- شغّل هذا الملف على Supabase بعد 40_assistant_grading_check.sql.
-- من محرّر SQL، والصقه كما هو. آمن يتشغّل أكتر من مرة.
--
-- صفحة البنك كانت بتجيب أسئلة المسار وصفوف التقدّم صفحة صفحة
-- (ألف صف في كل طلب) عشان تعدّ «اتحل / لسه». بعد ما البنك عدّى الألف
-- بقى فتح الصفحة عدة رحلات، والقصّ الصامت لسه خطر لو حد نسي الصفحة.
-- الدوال هنا ترجع jsonb واحد. حدّ PostgREST للألف صف ما يقصّش العدّ،
-- لأن الرد صف واحد مش جدول.
--
-- security invoker: سياسات RLS هي اللي بتحدد الصفوف. الدالة ما
-- بتبقاش باب يتخطى الصلاحية. تقدّم الطالب يتقيّد بـ auth.uid() كمان،
-- عشان ضمّ الجدول ما يجيبش صفوف غيره حتى لو السياسة اتوسعت غلط.
-- لوحة طالب في يد المدرّس بتتأكد إن المستدعي هو المدرّس أو الطالب نفسه
-- قبل ما تقرأ. المساعد مش مدرّس، فيرجّع فاضي.
--
-- التطبيق فيه احتياطي بالصفحات لو الدالة لسه ما اتطبّقتش. الاحتياطي
-- أبطأ، والعدّ يفضل كامل. السرعة دي بتظهر بعد تشغيل الملف.
--
-- الفهارس الموجودة وما اتكررتش هنا:
--   questions(exam_id, position)
--   exam_attempts(student_id, status)
--   exam_attempts(exam_id, student_id) where voided_at is null
--   answers(attempt_id) و answers(question_id)
--   bank_progress مفتاح (student_id, question_id) وفهرس question_id
--   exams(lesson_id) و exams(kind)
-- =============================================================================


-- ---------------------------------------------------------------------------
-- عدّ بنوك الطالب المفتوحة. كل سؤال ظاهر له، بما فيه المقالي لو وُجد،
-- عشان الرقم يطابق قائمة البنك مش جلسة التدريب (الجلسة بتستبعد المقالي).
-- ---------------------------------------------------------------------------
create or replace function public.get_bank_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'exam_id', s.exam_id,
        'total', s.total,
        'mastered', s.mastered,
        'wrong', s.wrong,
        'unseen', s.unseen,
        'forgot', s.forgot
      )
    ),
    '[]'::jsonb
  )
  from (
    select
      e.id as exam_id,
      count(q.id)::integer as total,
      count(q.id) filter (where bp.state = 'correct')::integer as mastered,
      count(q.id) filter (where bp.state = 'wrong')::integer as wrong,
      count(q.id) filter (where bp.question_id is null)::integer as unseen,
      count(q.id) filter (where bp.state = 'correct' and bp.forgot)::integer as forgot
    from public.exams e
    join public.questions q on q.exam_id = e.id
    left join public.bank_progress bp
      on bp.question_id = q.id
     and bp.student_id = (select auth.uid())
    where e.kind = 'bank'
      and e.is_open
      and e.archived_at is null
    group by e.id
  ) s;
$$;

revoke all on function public.get_bank_summary() from public, anon;
grant execute on function public.get_bank_summary() to authenticated;


-- ---------------------------------------------------------------------------
-- مفاتيح ترتيب جلسة التدريب، من غير نص السؤال. الصفحة ترتّب في الذاكرة
-- زي ما كانت، وتجيب نص الخمسة وعشرين سؤال اللي هيتعرضوا بس.
-- المقالي مستبعد هنا لأنه مستبعد من الجلسة.
-- ---------------------------------------------------------------------------
create or replace function public.get_bank_practice_pool(p_exam_ids uuid[])
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'exam_id', q.exam_id,
        'tier', q.tier,
        'position', q.position,
        'state', bp.state,
        'forgot', coalesce(bp.forgot, false),
        'updated_at', bp.updated_at
      )
    ),
    '[]'::jsonb
  )
  from public.questions q
  join public.exams e on e.id = q.exam_id
  left join public.bank_progress bp
    on bp.question_id = q.id
   and bp.student_id = (select auth.uid())
  where q.exam_id = any(coalesce(p_exam_ids, '{}'::uuid[]))
    and e.kind = 'bank'
    and e.is_open
    and e.archived_at is null
    and q.type <> 'essay';
$$;

revoke all on function public.get_bank_practice_pool(uuid[]) from public, anon;
grant execute on function public.get_bank_practice_pool(uuid[]) to authenticated;


-- ---------------------------------------------------------------------------
-- لوحة بنك طالب واحد للمدرّس: العدّ الكامل، وصفوف التقدّم من غير ما
-- شجرة الدرس تتكرر على كل سؤال. المفاتيح والشرح مش هنا.
-- ---------------------------------------------------------------------------
create or replace function public.get_student_bank_board(p_student_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_rows  jsonb;
  v_banks jsonb;
begin
  if p_student_id is null
     or ((select auth.uid()) is distinct from p_student_id and not public.is_admin())
  then
    return '{"banks":[],"rows":[]}'::jsonb;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', bp.question_id,
        'exam_id', e.id,
        'state', bp.state,
        'forgot', bp.forgot,
        'tries', bp.tries,
        'updated_at', bp.updated_at,
        'last_response', bp.last_response,
        'body', q.body,
        'type', q.type,
        'tier', q.tier,
        'points', q.points,
        'blank_count', q.blank_count
      )
    ),
    '[]'::jsonb
  )
  into v_rows
  from public.bank_progress bp
  join public.questions q on q.id = bp.question_id
  join public.exams e on e.id = q.exam_id
  where bp.student_id = p_student_id
    and e.kind = 'bank';

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'exam_id', e.id,
        'title', e.title,
        'lesson_title', l.title,
        'lesson_position', l.position,
        'lesson_kind', l.kind,
        'chapter_position', c.position,
        'chapter_kind', c.kind,
        'total', counts.total,
        'mastered', counts.mastered,
        'wrong', counts.wrong,
        'unseen', counts.unseen,
        'forgot', counts.forgot,
        'last', counts.last_at
      )
    ),
    '[]'::jsonb
  )
  into v_banks
  from public.exams e
  join public.lessons l on l.id = e.lesson_id
  join public.chapters c on c.id = l.chapter_id
  join (
    select
      q.exam_id,
      count(q.id)::integer as total,
      count(q.id) filter (where bp.state = 'correct')::integer as mastered,
      count(q.id) filter (where bp.state = 'wrong')::integer as wrong,
      count(q.id) filter (where bp.question_id is null)::integer as unseen,
      count(q.id) filter (where bp.state = 'correct' and bp.forgot)::integer as forgot,
      max(bp.updated_at) as last_at
    from public.questions q
    left join public.bank_progress bp
      on bp.question_id = q.id
     and bp.student_id = p_student_id
    where q.exam_id in (
      select q2.exam_id
      from public.bank_progress bp2
      join public.questions q2 on q2.id = bp2.question_id
      join public.exams e2 on e2.id = q2.exam_id
      where bp2.student_id = p_student_id
        and e2.kind = 'bank'
    )
    group by q.exam_id
  ) counts on counts.exam_id = e.id
  where e.kind = 'bank';

  return jsonb_build_object('banks', v_banks, 'rows', v_rows);
end;
$$;

revoke all on function public.get_student_bank_board(uuid) from public, anon;
grant execute on function public.get_student_bank_board(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- فهارس ناقصة على الفلاتر اللي بتتكرر في كل فتح صفحة.
-- ---------------------------------------------------------------------------

-- درس + نوع + أرشيف مع بعض. الفهارس القديمة كل عمود لوحده.
create index if not exists exams_lesson_kind_archived_idx
  on public.exams (lesson_id, kind, archived_at);

-- طابور التصحيح: حالة submitted من غير ما نمشي على محاولات الطلبة كلها.
create index if not exists exam_attempts_submitted_queue_idx
  on public.exam_attempts (submitted_at)
  where status = 'submitted' and voided_at is null;

-- صفحة الطالب: محاولاته الحيّة مرتبة بوقت البداية.
create index if not exists exam_attempts_student_open_idx
  on public.exam_attempts (student_id, started_at desc)
  where voided_at is null;
