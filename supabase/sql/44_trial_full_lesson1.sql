-- =============================================================================
-- منصة الحوشي — 44: فتح الدرس الأول بالكامل ضمن التجربة المجانية
--
-- قبل هذا التحديث كان طالب التجربة (status = 'pending') يرى ملف الدرس الأول
-- وتدريبه (kind = 'practice') فقط، بينما امتحان الدرس الأول وبنك أسئلة الدرس
-- الأول مقفولان عليه.
--
-- هذا التحديث يفتح لطالب التجربة (في مساره فقط: عربي أو لغات) كل محتوى الدرس
-- الأول (trial_lesson_id(track)):
--   - ملفات الشرح والفيديو (مفتوحة مسبقاً)
--   - التدريب (kind = 'practice')
--   - الامتحان (kind = 'exam')
--   - بنك الأسئلة (kind = 'bank') بما في ذلك حفظ التقدّم في bank_progress
--
-- بينما يظل الدرس الثاني وما بعده وبقية الفصول والمسار الآخر مقفولين 100%،
-- مع الحفاظ الكامل على سرعة سياسات RLS (private.* set-based helpers ~20ms).
-- =============================================================================

-- 1) تحديث can_access_exam: إزالة قيد e.kind = 'practice' لطالب التجربة داخل درس التجربة فقط
create or replace function public.can_access_exam(p_exam_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_admin() then true
    when public.is_active_student() then exists (
      select 1
      from public.exams e
      join public.lessons l  on l.id = e.lesson_id
      join public.chapters c on c.id = l.chapter_id
      where e.id = p_exam_id
        and e.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    ) and public.has_grant('exam', p_exam_id)
    when public.is_pending_student() then exists (
      select 1
      from public.exams e
      join public.lessons l  on l.id = e.lesson_id
      join public.chapters c on c.id = l.chapter_id
      where e.id = p_exam_id
        and l.id = public.trial_lesson_id(public.my_content_track())
        and e.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    )
    else false
  end;
$$;

-- 2) تحديث private.accessible_exam_ids: فتح تدريب وامتحان وبنك الدرس الأول لطالب التجربة
create or replace function private.accessible_exam_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select
      p.id,
      p.role,
      p.status,
      p.track,
      p.full_access,
      public.school_year_open() as year_open
    from public.profiles p
    where p.id = (select auth.uid())
  )
  -- admin
  select e.id
  from public.exams e
  where exists (select 1 from me where me.role = 'admin' and me.status = 'active')

  union all

  -- active student
  select e.id
  from public.exams e
  join public.lessons l  on l.id = e.lesson_id
  join public.chapters c on c.id = l.chapter_id
  join me on me.role = 'student' and me.status = 'active'
  where e.archived_at is null
    and l.archived_at is null
    and c.archived_at is null
    and c.track = me.track
    and (
      (me.full_access and me.year_open)
      or exists (
        select 1 from public.permissions pm
        where pm.student_id = me.id
          and pm.resource_type = 'exam'
          and pm.resource_id = e.id
      )
    )

  union all

  -- pending student (all exams/practice/bank in trial lesson only)
  select e.id
  from public.exams e
  join public.lessons l  on l.id = e.lesson_id
  join public.chapters c on c.id = l.chapter_id
  join me on me.role = 'student' and me.status = 'pending'
  where l.id = public.trial_lesson_id(me.track)
    and e.archived_at is null
    and l.archived_at is null
    and c.archived_at is null
    and c.track = me.track;
$$;

revoke all on function private.accessible_exam_ids() from public, anon;
grant execute on function private.accessible_exam_ids() to authenticated;

-- 3) تحديث private.visible_lesson_ids: اتساقاً مع can_see_lesson لطالب التجربة
create or replace function private.visible_lesson_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select
      p.id,
      p.role,
      p.status,
      p.track,
      p.full_access,
      public.school_year_open() as year_open
    from public.profiles p
    where p.id = (select auth.uid())
  )
  -- admin
  select l.id
  from public.lessons l
  where exists (select 1 from me where me.role = 'admin' and me.status = 'active')

  union all

  -- active student
  select l.id
  from public.lessons l
  join public.chapters c on c.id = l.chapter_id
  join me on me.role = 'student' and me.status = 'active'
  where l.archived_at is null
    and c.archived_at is null
    and c.track = me.track
    and (
      exists (
        select 1 from public.lesson_files f
        where f.lesson_id = l.id
          and f.archived_at is null
          and (
            (me.full_access and me.year_open)
            or exists (
              select 1 from public.permissions pm
              where pm.student_id = me.id
                and pm.resource_type = 'file'
                and pm.resource_id = f.id
            )
          )
      )
      or exists (
        select 1 from public.exams e
        where e.lesson_id = l.id
          and e.archived_at is null
          and (
            (me.full_access and me.year_open)
            or exists (
              select 1 from public.permissions pm
              where pm.student_id = me.id
                and pm.resource_type = 'exam'
                and pm.resource_id = e.id
            )
          )
      )
      or (
        l.video_url is not null
        and (
          (me.full_access and me.year_open)
          or exists (
            select 1 from public.permissions pm
            where pm.student_id = me.id
              and pm.resource_type = 'lesson'
              and pm.resource_id = l.id
          )
        )
      )
    )

  union all

  -- pending student (trial lesson only)
  select l.id
  from public.lessons l
  join public.chapters c on c.id = l.chapter_id
  join me on me.role = 'student' and me.status = 'pending'
  where l.id = public.trial_lesson_id(me.track)
    and l.archived_at is null
    and c.archived_at is null
    and c.track = me.track
    and (
      exists (
        select 1 from public.lesson_files f
        where f.lesson_id = l.id
          and f.archived_at is null
      )
      or exists (
        select 1 from public.exams e
        where e.lesson_id = l.id
          and e.archived_at is null
      )
      or l.video_url is not null
    );
$$;

revoke all on function private.visible_lesson_ids() from public, anon;
grant execute on function private.visible_lesson_ids() to authenticated;

-- 4) تحديث check_bank_answer: حفظ تقدّم طالب التجربة في بنك الدرس الأول أيضاً
create or replace function public.check_bank_answer(p_question_id uuid, p_response jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_q       public.questions%rowtype;
  v_exam    public.exams%rowtype;
  v_correct boolean;
  v_awarded numeric(6, 2);
  v_key     jsonb;
  v_expl    text;
begin
  select * into v_q from public.questions where id = p_question_id;
  if not found then
    raise exception 'QUESTION_NOT_FOUND' using errcode = 'P0002';
  end if;

  select * into v_exam from public.exams where id = v_q.exam_id;

  -- الشرط الحاكم: هذه الدالة لا تعمل إلا داخل البنك، مهما كان المنادي.
  if v_exam.kind <> 'bank' then
    raise exception 'NOT_A_BANK_QUESTION' using errcode = '42501';
  end if;

  if v_exam.archived_at is not null or not v_exam.is_open then
    raise exception 'BANK_CLOSED' using errcode = '42501';
  end if;

  if not public.can_access_exam(v_q.exam_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  -- المقالي لا مكان له هنا: قيمة البنك في الرد الفوري وهو لا يملكه.
  if v_q.type = 'essay' then
    raise exception 'ESSAY_NOT_IN_BANK' using errcode = '42501';
  end if;

  select g.is_correct, g.awarded into v_correct, v_awarded
  from public.grade_one(p_question_id, p_response) as g;

  select k.key, k.explanation into v_key, v_expl
  from public.question_keys k where k.question_id = p_question_id;

  if public.is_active_student() or public.is_pending_student() then
    insert into public.bank_progress (student_id, question_id, state, last_response)
    values (
      (select auth.uid()),
      p_question_id,
      case when v_correct then 'correct' else 'wrong' end,
      case when v_correct then null else p_response end
    )
    on conflict (student_id, question_id) do update
      set state         = case when public.bank_progress.state = 'correct' or v_correct
                               then 'correct' else 'wrong' end,
          forgot        = not v_correct and public.bank_progress.state = 'correct',
          last_response = case when v_correct then public.bank_progress.last_response
                               else p_response end,
          tries         = public.bank_progress.tries + 1,
          updated_at    = now();
  end if;

  return jsonb_build_object(
    'is_correct',  v_correct,
    'awarded',     v_awarded,
    'points',      v_q.points,
    'correct',     v_key,
    'explanation', nullif(trim(coalesce(v_expl, '')), '')
  );
end;
$$;
