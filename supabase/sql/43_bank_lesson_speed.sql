-- =============================================================================
-- منصة الحوشي — 43: تسريع سياسة RLS لجدول question_options وفتح دروس البنك
--
-- السياسة القديمة question_options_select كانت تنادي
-- EXISTS (SELECT 1 FROM questions q WHERE q.id = question_options.question_id
--         AND can_read_exam_questions(q.exam_id))
-- مما جعل Postgres يبني hashed SubPlan بعمل Seq Scan على كل أسئلة الجدول
-- ومناداة can_read_exam_questions() أكثر من 2,500 مرة في كل فتح درس من البنك
-- (~10.7–11.6 ثانية لتحميل اختيارات 25 سؤالاً فقط!).
--
-- هنا نضيف دالة private.readable_question_ids() (STABLE SECURITY DEFINER في
-- سكيما private غير المكشوفة) تُقيَّم مرة واحدة لكل استعلام، ونغلّف is_admin()
-- بـ (select public.is_admin()) في question_options_admin_write وبقية سياسات
-- صفحات الطالب المتكررة (profiles, exam_attempts, answers, permissions).
--
-- نفس الصلاحيات 100% بلا أي تغيير في قواعد الوصول.
-- =============================================================================

create or replace function private.readable_question_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select q.id
  from public.questions q
  where q.exam_id in (select private.readable_question_exam_ids());
$$;

revoke all on function private.readable_question_ids() from public, anon;
grant execute on function private.readable_question_ids() to authenticated;

alter policy question_options_select on public.question_options
  using (
    (select public.is_admin())
    or question_id in (select private.readable_question_ids())
  );

alter policy question_options_admin_write on public.question_options
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy profiles_select_self_or_admin on public.profiles
  using (
    id = (select auth.uid())
    or (select public.is_admin())
  );

alter policy exam_attempts_select on public.exam_attempts
  using (
    student_id = (select auth.uid())
    or (select public.is_admin())
  );

alter policy exam_attempts_admin_write on public.exam_attempts
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy answers_select on public.answers
  using (
    (select public.is_admin())
    or exists (
      select 1
      from public.exam_attempts a
      where a.id = answers.attempt_id
        and a.student_id = (select auth.uid())
        and a.status = 'in_progress'::public.attempt_status
    )
  );

alter policy answers_admin_write on public.answers
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

alter policy permissions_select on public.permissions
  using (
    student_id = (select auth.uid())
    or (select public.is_admin())
  );

alter policy permissions_admin_write on public.permissions
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
