-- =============================================================================
-- منصة البرمجة — 36: تصحيح المقالي بالذكاء الاصطناعي
--
-- شغّل هذا الملف بعد 35_study_assistant.sql.
-- قبله ملفات 32 و33 و34 (دور المساعد والباقة والتجربة) و35 (مساعد المذاكرة).
-- لا تشغّله على مشروع إنتاج إلا وأنت تقصد تطبيق الميزة. لا يلمس درجات
-- مكتوبة من قبل.
--
-- المساعد من ملف 32 مش مدرّس. التصحيح والاعتماد وتعديل الدرجة هنا
-- على is_admin فقط، وهي لا تصدق على دور assistant. نشر الدرجة الآلية
-- مش ممنوح لـ authenticated أصلًا، فالمساعد لا يناديها.
--
-- المدرّس هيغيب، فالتسليم الذي فيه مقالي يُصحَّح ويُنشر فورًا ما دام
-- مفتاح الخدمة مضبوطًا والوضع auto (وهو الافتراضي). الاقتراح فقط
-- (suggest) يبقى اختيارًا يقفله من صفحة التصحيح.
--
-- الدرجة الآلية لا تستبدل درجة إنسان: الصف الذي له graded_at يبقى كما
-- هو. اعتماد المدرّس يمر من grade_attempt فيصير المصدر manual ويخرج
-- التسليم من قائمة المراجعة.
--
-- الإجابة النموذجية تبقى في question_keys. grade_source ليس سرًا:
-- الطالب يرى أن الدرجة نُشرت آليًا إلى أن يراجعها المدرّس.
-- =============================================================================

alter table public.answers
  add column if not exists grade_source text;

alter table public.answers
  drop constraint if exists answers_grade_source_known;

alter table public.answers
  add constraint answers_grade_source_known
  check (grade_source is null or grade_source in ('manual', 'ai'));

-- قائمة «بانتظار المراجعة» تقرأ هذا الشرط وحده.
create index if not exists answers_ai_unreviewed_idx
  on public.answers (attempt_id)
  where grade_source = 'ai';


-- الوضع. auto هو الافتراضي حتى قبل ضبط المفتاح: المفتاح هو الذي
-- يشغّل الميزة، والوضع يختار النشر الفوري أو الاقتراح فقط.
alter table public.platform_settings
  add column if not exists ai_grading_mode text not null default 'auto';

alter table public.platform_settings
  drop constraint if exists platform_settings_ai_grading_mode_check;

alter table public.platform_settings
  add constraint platform_settings_ai_grading_mode_check
  check (ai_grading_mode in ('auto', 'suggest'));


-- اقتراح لم يُنشر بعد (وضع suggest). ليس درجة الطالب.
create table if not exists public.ai_grade_suggestions (
  attempt_id     uuid not null references public.exam_attempts (id) on delete cascade,
  question_id    uuid not null references public.questions (id) on delete cascade,
  awarded_points numeric(6, 2) not null,
  feedback       text not null default '',
  model          text,
  created_at     timestamptz not null default now(),
  primary key (attempt_id, question_id),
  constraint ai_grade_suggestions_points_nonneg check (awarded_points >= 0)
);

create index if not exists ai_grade_suggestions_question_idx
  on public.ai_grade_suggestions (question_id);

alter table public.ai_grade_suggestions enable row level security;

revoke all on public.ai_grade_suggestions from public, anon;
grant select, insert, update, delete on public.ai_grade_suggestions to authenticated;

drop policy if exists ai_grade_suggestions_admin on public.ai_grade_suggestions;
create policy ai_grade_suggestions_admin
  on public.ai_grade_suggestions
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());


-- الطالب يكتب إجابته فقط. grade_source لو قدر يضعه بنفسه لادّعى أن
-- درجته مراجعة أو لسدّ طريق التصحيح الآلي.
drop policy if exists answers_student_insert on public.answers;
create policy answers_student_insert on public.answers
  for insert to authenticated
  with check (
    public.can_write_answer(attempt_id, question_id)
    and awarded_points is null
    and is_correct is null
    and feedback is null
    and graded_by is null
    and graded_at is null
    and grade_source is null
  );

drop policy if exists answers_student_update on public.answers;
create policy answers_student_update on public.answers
  for update to authenticated
  using ( public.can_write_answer(attempt_id, question_id) )
  with check (
    public.can_write_answer(attempt_id, question_id)
    and awarded_points is null
    and is_correct is null
    and feedback is null
    and graded_by is null
    and graded_at is null
    and grade_source is null
  );


-- ---------------------------------------------------------------------------
-- حفظ المدرّس يعتمد الدرجة ويمسح علامة الذكاء الاصطناعي.
-- أي حفظ من هنا، حتى لو الرقم ما تغيّرش، يعني إن إنسان راجع.
-- البوابة is_admin، وهي المدرّس فقط. المساعد لا يعتمد ولا يعدّل.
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
  if not public.is_admin() then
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

  return jsonb_build_object(
    'manual_score', v_manual,
    'pending',      v_pending,
    'status',       case when v_pending = 0 then 'graded' else 'submitted' end
  );
end;
$$;


-- ---------------------------------------------------------------------------
-- المراجعة تعيد مصدر الدرجة حتى تظهر علامة «ذكاء اصطناعي» ما دام
-- المدرّس لم يعتمدها. الحقل ليس مفتاح إجابة.
-- ---------------------------------------------------------------------------
create or replace function public.get_attempt_review(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt   public.exam_attempts%rowtype;
  v_exam      public.exams%rowtype;
  v_lesson    public.lessons%rowtype;
  v_chapter   public.chapters%rowtype;
  v_is_admin  boolean := public.is_admin();
  v_reveal    boolean;
  v_questions jsonb;
begin
  select * into v_attempt from public.exam_attempts where id = p_attempt_id;
  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not v_is_admin then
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

  v_reveal := v_is_admin or v_exam.reveal_answers;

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


-- ---------------------------------------------------------------------------
-- نشر درجات آلية. لا تُمنح لـ authenticated: الطالب أو المساعد لو
-- ناداها كتب الدرجة. المفتاح السري على السيرفر هو الذي يناديها، وصف
-- graded_at القائم يُتخطى فلا تُمسح درجة إنسان ولا درجة آلية سبق نشرها.
-- ---------------------------------------------------------------------------
create or replace function public.apply_ai_grades(p_attempt_id uuid, p_grades jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt  public.exam_attempts%rowtype;
  v_g        jsonb;
  v_qid      uuid;
  v_points   numeric(6, 2);
  v_awarded  numeric(6, 2);
  v_graded_at timestamptz;
  v_manual   numeric(7, 2);
  v_pending  integer;
  v_applied  integer := 0;
  v_rows     integer;
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_attempt from public.exam_attempts where id = p_attempt_id for update;
  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_attempt.status = 'in_progress' or v_attempt.voided_at is not null then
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

    v_graded_at := null;
    select a.graded_at into v_graded_at
    from public.answers a
    where a.attempt_id = p_attempt_id
      and a.question_id = v_qid;

    if v_graded_at is not null then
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
      null,
      now(),
      'ai',
      now()
    )
    on conflict (attempt_id, question_id) do update
      set awarded_points = excluded.awarded_points,
          feedback       = excluded.feedback,
          graded_by      = null,
          graded_at      = excluded.graded_at,
          grade_source   = 'ai'
      where public.answers.graded_at is null;

    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      v_applied := v_applied + 1;
    end if;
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

  return jsonb_build_object(
    'applied',      v_applied,
    'manual_score', v_manual,
    'pending',      v_pending,
    'status',       case when v_pending = 0 then 'graded' else 'submitted' end
  );
end;
$$;

revoke all on function public.apply_ai_grades(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.apply_ai_grades(uuid, jsonb) to service_role;

revoke all on function public.grade_attempt(uuid, jsonb) from public, anon;
grant execute on function public.grade_attempt(uuid, jsonb) to authenticated;

revoke all on function public.get_attempt_review(uuid) from public, anon;
grant execute on function public.get_attempt_review(uuid) to authenticated;
