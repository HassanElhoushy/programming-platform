-- =============================================================================
-- منصة البرمجة — 31: لينك فيديو لكل درس
--
-- شغّل هذا الملف بعد 30_motion_background.sql.
--
-- المدرّس بيحط لينك شرح الدرس زي ما بيرفع ملف الشرح. اللينك مش ملف،
-- فمش بياخد من مساحة التخزين. الطالب يشوفه لو الدرس مفتوح له.
-- =============================================================================

alter table public.lessons
  add column if not exists video_url text;

alter table public.lessons
  drop constraint if exists lessons_video_url_https;

alter table public.lessons
  add constraint lessons_video_url_https
  check (video_url is null or video_url ~ '^https://[^[:space:]]+$');

create or replace function public.can_see_lesson(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_admin() then true
    when not public.is_active_student() then false
    else exists (
      select 1 from public.lesson_files f
      where f.lesson_id = p_lesson_id and public.can_access_file(f.id)
    ) or exists (
      select 1 from public.exams e
      where e.lesson_id = p_lesson_id and public.can_access_exam(e.id)
    ) or (
      public.can_access_lesson(p_lesson_id)
      and exists (
        select 1
        from public.lessons l
        where l.id = p_lesson_id
          and l.video_url is not null
      )
    )
  end;
$$;
