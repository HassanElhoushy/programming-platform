-- =============================================================================
-- منصة الحوشي — 42: تسريع سياسات RLS لبنك الأسئلة وصفحات الطالب
--
-- السياسات القديمة كانت تنادي can_read_exam_questions(exam_id) و can_access_exam(id)
-- و can_see_lesson(id) و is_admin() لكل صف على حدة (حوالي 2.8ms لكل سؤال،
-- فـ get_bank_summary() كانت تاخد 3.6–4.7 ثانية).
--
-- هنا ننشئ دوال set-based في سكيما private (غير مكشوفة في PostgREST Data API)
-- تُقيَّم مرة واحدة لكل استعلام (hashed SubPlan / InitPlan) بدل مرة لكل صف،
-- ونغلّف is_admin() في (select public.is_admin()) في السياسات المتأثرة
-- (بما فيها سياسات *_admin_write لأن FOR ALL بتندمج مع SELECT).
--
-- نفس الصلاحيات 100% بلا أي تغيير في قواعد الوصول:
--   - admin: يرى الكل
--   - assistant: عبر سياسات *_staff_select (بدون تغيير)
--   - active student: حسب المسار track و full_access + school_year_open() أو permissions
--   - pending student: درس التجربة trial_lesson_id(track) وامتحانات practice فقط
--   - blocked / anon: لا شيء
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- 1) معرّفات الامتحانات/البنوك المسموح للطالب (أو المدرّس) بالوصول إليها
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

  -- pending student (trial lesson practice exams only)
  select e.id
  from public.exams e
  join public.lessons l  on l.id = e.lesson_id
  join public.chapters c on c.id = l.chapter_id
  join me on me.role = 'student' and me.status = 'pending'
  where e.kind = 'practice'
    and l.id = public.trial_lesson_id(me.track)
    and e.archived_at is null
    and l.archived_at is null
    and c.archived_at is null
    and c.track = me.track;
$$;

revoke all on function private.accessible_exam_ids() from public, anon;
grant execute on function private.accessible_exam_ids() to authenticated;

-- 2) معرّفات الامتحانات/البنوك المسموح بقراءة أسئلتها
create or replace function private.readable_question_exam_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select e.id
  from public.exams e
  where exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.status = 'active'
  )

  union all

  select e.id
  from public.exams e
  where not exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.status = 'active'
  )
    and e.id in (select private.accessible_exam_ids())
    and (
      e.is_open
      or exists (
        select 1 from public.exam_attempts a
        where a.exam_id = e.id
          and a.student_id = (select auth.uid())
          and a.voided_at is null
      )
    );
$$;

revoke all on function private.readable_question_exam_ids() from public, anon;
grant execute on function private.readable_question_exam_ids() to authenticated;

-- 3) معرّفات الدروس الظاهرة للمستخدم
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
          and e.kind = 'practice'
          and e.archived_at is null
      )
      or l.video_url is not null
    );
$$;

revoke all on function private.visible_lesson_ids() from public, anon;
grant execute on function private.visible_lesson_ids() to authenticated;

-- 4) معرّفات الفصول الظاهرة للمستخدم (غير المأرشفة ولها درس ظاهر غير مأرشف)
create or replace function private.visible_chapter_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct l.chapter_id
  from public.lessons l
  where l.archived_at is null
    and l.id in (select private.visible_lesson_ids());
$$;

revoke all on function private.visible_chapter_ids() from public, anon;
grant execute on function private.visible_chapter_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- تحديث سياسات SELECT و *_admin_write على الجداول الخمسة
-- ---------------------------------------------------------------------------

alter policy questions_select on public.questions
  using (
    (select public.is_admin())
    or exam_id in (select private.readable_question_exam_ids())
  );

alter policy questions_admin_write on public.questions
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy exams_select on public.exams
  using (
    (select public.is_admin())
    or id in (select private.accessible_exam_ids())
  );

alter policy exams_admin_write on public.exams
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy lessons_select on public.lessons
  using (
    (select public.is_admin())
    or id in (select private.visible_lesson_ids())
  );

alter policy lessons_admin_write on public.lessons
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy chapters_select on public.chapters
  using (
    (select public.is_admin())
    or (
      archived_at is null
      and id in (select private.visible_chapter_ids())
    )
  );

alter policy chapters_admin_write on public.chapters
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy bank_progress_select on public.bank_progress
  using (
    (select public.is_admin())
    or student_id = (select auth.uid())
  );
