-- =============================================================================
-- منصة البرمجة — 32: مساعد للتفعيل، وباقة أساسية بضغطة واحدة
--
-- شغّل هذا الملف بعد 31_lesson_video.sql.
-- من محرّر SQL في Supabase، والصقه كما هو. لو ظهر خطأ إن قيمة enum
-- جديدة مش آمنة جوه نفس المعاملة، شغّل سطر ALTER TYPE لوحده الأول
-- وبعدين باقي الملف.
--
-- ليه الاتنين في ملف واحد: التفعيل كان خطوتين (حالة الحساب، وبعدين
-- صلاحية المحتوى). الخطوة التانية كانت بتتنسي، فطالب يبقى «مفعّل»
-- والمحتوى مقفول. الباقة الأساسية بتعمل الاتنين في دالة واحدة، فلو
-- نصها فشل بيرجع كله.
--
-- والمساعد مش مدرّس تاني. يفتح قائمة الطلبة ويفعّل الباقة أو يوقفها.
-- التصحيح والمحتوى والمفاتيح والحذف وتغيير الأدوار تفضل على is_admin،
-- ومفيش سياسة كتابة للمساعد على الجداول دي. إخفاء زر من اللوحة مش حماية.
--
-- الباقة الأساسية = status نشط + full_access على مسار الطالب بس.
-- مدتها آخر يوم في السنة الدراسية، تاريخ واحد يعدّله المدرّس
-- (platform_settings.school_year_ends_on) ومش منسوخ على كل طالب:
-- لو اتغيّر، كل الباقات الأساسية تتبعه. اليوم نفسه لسه مفتوح،
-- وبتوقيت القاهرة. لو التاريخ فاضي، الصلاحية الشاملة تفضل زي ما هي
-- لحد ما يتحدد، عشان الترحيل ما يقفلش الطلبة الحاليين.
-- الصلاحيات التفصيلية (درس لوحده) ما بتقفش مع التاريخ.
-- عمود expires_at على الصف فاضٍ للأساسية؛ باقة لاحقة بتاريخ خاص
-- تملأه من فرع جديد في الدالة.
--
-- والتجربة: الطالب pending يفتح أول درس في مساره (ملفاته وفيديوه
-- وتدريباته kind = practice) من غير تفعيل. الامتحان والبنك وباقي
-- الدروس مقفولة في RLS، مش بإخفاء زر.
-- =============================================================================

alter type public.user_role add value if not exists 'assistant';

do $$ begin
  create type public.package_code as enum ('basic');
exception when duplicate_object then null; end $$;


-- ---------------------------------------------------------------------------
-- سجل الباقة. الكتابة من الدوال بس، مش من المتصفح.
-- expires_at فاضي يعني من غير انتهاء. الأساسية ممنوعة تاخد تاريخ.
-- ---------------------------------------------------------------------------
create table if not exists public.student_packages (
  student_id  uuid not null references public.profiles (id) on delete cascade,
  code        public.package_code not null,
  granted_at  timestamptz not null default now(),
  expires_at  timestamptz,
  granted_by  uuid references public.profiles (id) on delete set null,
  revoked_at  timestamptz,
  primary key (student_id, code),
  constraint student_packages_basic_no_expiry
    check (code <> 'basic' or expires_at is null)
);

comment on table public.student_packages is
  'الباقة الممنوحة. الأساسية تُطبَّق بفتح full_access، ومدتها تاريخ السنة في platform_settings مش expires_at. باقة لاحقة تقدر تملا expires_at.';

alter table public.student_packages enable row level security;

revoke all on table public.student_packages from public, anon, authenticated;
grant select on table public.student_packages to authenticated;


-- ---------------------------------------------------------------------------
-- هل المستدعي مساعد شغّال؟ مش مدرّس، ومش طالب.
-- ---------------------------------------------------------------------------
create or replace function public.is_assistant()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'assistant'
      and p.status = 'active'
  );
end;
$$;


-- ---------------------------------------------------------------------------
-- آخر قفل على profiles.
--
-- المساعد مالوش سياسة UPDATE أصلًا، فطلبه المباشر بيرفضه RLS.
-- القفل ده للمسار اللي بيتجاوز RLS: دوال security definer، ومفتاح
-- الخدمة. المساعد يقدر يغيّر حالة طالب وصلاحياته الشاملة بس.
-- الدور والاسم والموبايل والمسار لأ. نبضة آخر ظهور تفضل تكتب حقلها
-- على صف صاحبها. وطلب من غير مستخدم (محرّر SQL أو مفتاح الخدمة وقت
-- التسجيل) يعدّي، وإلا تعيين المدرّس وتسجيل المسار يقعوا.
-- ---------------------------------------------------------------------------
create or replace function public.guard_profile_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or public.is_admin() then
    return new;
  end if;

  if new.id = old.id
     and new.id = v_uid
     and new.role is not distinct from old.role
     and new.status is not distinct from old.status
     and new.full_access is not distinct from old.full_access
     and new.full_name is not distinct from old.full_name
     and new.phone is not distinct from old.phone
     and new.track is not distinct from old.track
     and new.created_at is not distinct from old.created_at
  then
    return new;
  end if;

  if public.is_assistant()
     and old.role = 'student'
     and new.role is not distinct from old.role
     and new.id = old.id
     and new.full_name is not distinct from old.full_name
     and new.phone is not distinct from old.phone
     and new.track is not distinct from old.track
     and new.created_at is not distinct from old.created_at
     and new.last_seen_at is not distinct from old.last_seen_at
  then
    return new;
  end if;

  raise exception 'FORBIDDEN' using errcode = '42501';
end;
$$;

revoke all on function public.guard_profile_write() from public, anon, authenticated;

drop trigger if exists profiles_guard_write on public.profiles;
create trigger profiles_guard_write
  before update on public.profiles
  for each row execute function public.guard_profile_write();


-- ---------------------------------------------------------------------------
-- تفعيل باقة. الأساسية: الحساب يشتغل ومحتوى مساره يتفتح، في نفس الدالة.
-- ---------------------------------------------------------------------------
create or replace function public.apply_student_package(
  p_student_id uuid,
  p_package    public.package_code
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.profiles%rowtype;
begin
  if not (public.is_admin() or public.is_assistant()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_student
  from public.profiles
  where id = p_student_id
  for update;

  if not found or v_student.role <> 'student' then
    raise exception 'NOT_A_STUDENT' using errcode = 'P0002';
  end if;

  -- المساعد يفعّل المستني، ويقدر يعيد الباقة على حساب شغال.
  -- الحساب اللي المدرّس وقفه ما يرجعش إلا المدرّس نفسه.
  if public.is_assistant() and v_student.status = 'blocked' then
    raise exception 'STUDENT_BLOCKED' using errcode = '42501';
  end if;

  if p_package = 'basic' then
    update public.profiles
    set status = 'active',
        full_access = true
    where id = p_student_id
      and role = 'student';

    insert into public.student_packages (
      student_id, code, granted_at, expires_at, granted_by, revoked_at
    ) values (
      p_student_id, 'basic', now(), null, (select auth.uid()), null
    )
    on conflict (student_id, code) do update
      set granted_at = excluded.granted_at,
          expires_at = null,
          granted_by = excluded.granted_by,
          revoked_at = null;
  else
    -- قيمة اتضافت للنوع ولسه ملهاش أثر. نرفضها بدل ما نفتح نص حساب.
    raise exception 'UNKNOWN_PACKAGE' using errcode = '22023';
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- سحب الباقة الأساسية وإيقاف الحساب. الصلاحيات التفصيلية تفضل في الجدول
-- بس الحساب الموقوف مش طالب نشط، فمش بتفتح حاجة لحد ما المدرّس يرجّعه.
-- ---------------------------------------------------------------------------
create or replace function public.revoke_student_package(
  p_student_id uuid,
  p_package    public.package_code
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student public.profiles%rowtype;
begin
  if not (public.is_admin() or public.is_assistant()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_student
  from public.profiles
  where id = p_student_id
  for update;

  if not found or v_student.role <> 'student' then
    raise exception 'NOT_A_STUDENT' using errcode = 'P0002';
  end if;

  if p_package = 'basic' then
    update public.profiles
    set status = 'blocked',
        full_access = false
    where id = p_student_id
      and role = 'student';

    update public.student_packages
    set revoked_at = now()
    where student_id = p_student_id
      and code = 'basic'
      and revoked_at is null;
  else
    raise exception 'UNKNOWN_PACKAGE' using errcode = '22023';
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- المدرّس بس يعيّن مساعد أو يرجّعه طالب. الدالة ما بتعملش مدرّس.
-- المساعد يرجع طالب موقوف من غير صلاحية شاملة، عشان ما يبقاش
-- في طابور «بانتظار الموافقة» ولا يفضل المحتوى مفتوح له.
-- ---------------------------------------------------------------------------
create or replace function public.set_assistant_role(
  p_user_id         uuid,
  p_make_assistant  boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.profiles%rowtype;
begin
  if not public.is_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_user
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'NOT_A_STUDENT' using errcode = 'P0002';
  end if;

  if p_make_assistant then
    if v_user.role = 'assistant' then
      return;
    end if;
    if v_user.role <> 'student' then
      raise exception 'NOT_A_STUDENT' using errcode = 'P0002';
    end if;

    update public.student_packages
    set revoked_at = coalesce(revoked_at, now())
    where student_id = p_user_id
      and revoked_at is null;

    update public.profiles
    set role = 'assistant',
        status = 'active',
        full_access = false
    where id = p_user_id;
  else
    if v_user.role = 'student' then
      return;
    end if;
    if v_user.role <> 'assistant' then
      raise exception 'NOT_AN_ASSISTANT' using errcode = 'P0002';
    end if;

    update public.profiles
    set role = 'student',
        status = 'blocked',
        full_access = false
    where id = p_user_id;
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- قراءة بس. المساعد يشوف باقات الطلبة، ومش يكتبها من الجدول.
-- ---------------------------------------------------------------------------
drop policy if exists student_packages_select on public.student_packages;
create policy student_packages_select on public.student_packages
  for select to authenticated
  using (
    public.is_admin()
    or (
      public.is_assistant()
      and exists (
        select 1 from public.profiles p
        where p.id = student_packages.student_id
          and p.role = 'student'
      )
    )
  );

drop policy if exists profiles_assistant_select_students on public.profiles;
create policy profiles_assistant_select_students on public.profiles
  for select to authenticated
  using (
    public.is_assistant()
    and role = 'student'
  );


-- ---------------------------------------------------------------------------
-- آخر يوم في السنة. تاريخ واحد لكل الباقات الأساسية.
-- ---------------------------------------------------------------------------
alter table public.platform_settings
  add column if not exists school_year_ends_on date;


create or replace function public.school_year_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select s.school_year_ends_on is null
          or s.school_year_ends_on >= (timezone('Africa/Cairo', now()))::date
      from public.platform_settings s
      where s.id
    ),
    true
  );
$$;


-- الصلاحية الشاملة تقف بعد تاريخ السنة. صف permissions لوحده لأ.
create or replace function public.has_grant(
  p_type public.permission_resource,
  p_id   uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (
      public.school_year_open()
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid())
          and p.role = 'student'
          and p.status = 'active'
          and p.full_access
      )
    )
    or exists (
      select 1 from public.permissions pm
      where pm.student_id = (select auth.uid())
        and pm.resource_type = p_type
        and pm.resource_id = p_id
    );
$$;


create or replace function public.is_pending_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'student'
      and p.status = 'pending'
  );
$$;


-- أول درس حقيقي في المسار: أصغر فصل غير مؤرشف، ثم أصغر درس جواه.
-- المراجعات مش تجربة مجانية.
create or replace function public.trial_lesson_id(p_track public.content_track)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.id
  from public.lessons l
  join public.chapters c on c.id = l.chapter_id
  where c.track = p_track
    and c.archived_at is null
    and l.archived_at is null
    and c.kind = 'chapter'
    and l.kind = 'lesson'
  order by c.position, l.position, l.id
  limit 1;
$$;


create or replace function public.can_access_lesson(p_lesson_id uuid)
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
      from public.lessons l
      join public.chapters c on c.id = l.chapter_id
      where l.id = p_lesson_id
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    ) and public.has_grant('lesson', p_lesson_id)
    when public.is_pending_student() then exists (
      select 1
      from public.lessons l
      join public.chapters c on c.id = l.chapter_id
      where l.id = p_lesson_id
        and l.id = public.trial_lesson_id(public.my_content_track())
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    )
    else false
  end;
$$;


create or replace function public.can_access_file(p_file_id uuid)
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
      from public.lesson_files f
      join public.lessons l  on l.id = f.lesson_id
      join public.chapters c on c.id = l.chapter_id
      where f.id = p_file_id
        and f.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    ) and public.has_grant('file', p_file_id)
    when public.is_pending_student() then exists (
      select 1
      from public.lesson_files f
      join public.lessons l  on l.id = f.lesson_id
      join public.chapters c on c.id = l.chapter_id
      where f.id = p_file_id
        and l.id = public.trial_lesson_id(public.my_content_track())
        and f.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    )
    else false
  end;
$$;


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
        and e.kind = 'practice'
        and l.id = public.trial_lesson_id(public.my_content_track())
        and e.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    )
    else false
  end;
$$;


create or replace function public.can_see_lesson(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.is_admin() then true
    when not (public.is_active_student() or public.is_pending_student()) then false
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


-- للواجهة: درس في مسار الطالب بس مش من التجربة. ما ترجّعش عنوان ولا ملف.
create or replace function public.lesson_visibility(p_lesson_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.can_see_lesson(p_lesson_id) or public.can_access_lesson(p_lesson_id) then 'open'
    when public.is_pending_student() and exists (
      select 1
      from public.lessons l
      join public.chapters c on c.id = l.chapter_id
      where l.id = p_lesson_id
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    ) then 'locked'
    else 'missing'
  end;
$$;


create or replace function public.exam_visibility(p_exam_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.can_access_exam(p_exam_id) then 'open'
    when public.is_pending_student() and exists (
      select 1
      from public.exams e
      join public.lessons l on l.id = e.lesson_id
      join public.chapters c on c.id = l.chapter_id
      where e.id = p_exam_id
        and e.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = public.my_content_track()
    ) then 'locked'
    else 'missing'
  end;
$$;


-- بدء الامتحان كان يشترط طالبًا مفعّلًا. التجربة تدخل من can_access_exam
-- على تدريب الدرس الأول فقط، فالشرط القديم كان هيقفلها حتى بعد فتح السياسة.
create or replace function public.start_exam(p_exam_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_exam    public.exams%rowtype;
  v_attempt public.exam_attempts%rowtype;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  if not public.can_access_exam(p_exam_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_exam from public.exams where id = p_exam_id;

  if v_exam.kind = 'bank' then
    raise exception 'BANK_NOT_AN_EXAM' using errcode = '42501';
  end if;

  select * into v_attempt
  from public.exam_attempts
  where exam_id = p_exam_id and student_id = v_uid and voided_at is null;

  if found then
    return v_attempt.id;
  end if;

  if not v_exam.is_open then
    raise exception 'EXAM_CLOSED' using errcode = '42501';
  end if;

  insert into public.exam_attempts (exam_id, student_id)
  values (p_exam_id, v_uid)
  returning * into v_attempt;

  return v_attempt.id;
end;
$$;


-- طالب التجربة يحل التدريب، بس مقاله ما يدخلش طابور تصحيح المدرّس،
-- وصورة الإجابة تتشال لو اتكتبت بطلب مباشر. التصحيح الآلي زي ما هو.
create or replace function public.submit_exam(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt   public.exam_attempts%rowtype;
  v_exam      public.exams%rowtype;
  v_q         record;
  v_ans       public.answers%rowtype;
  v_correct   boolean;
  v_awarded   numeric(6, 2);
  v_auto      numeric(7, 2) := 0;
  v_total     numeric(7, 2) := 0;
  v_has_essay boolean := false;
  v_pending   boolean := false;
  v_elapsed   integer;
  v_exceeded  boolean;
begin
  select * into v_attempt from public.exam_attempts where id = p_attempt_id for update;

  if not found then
    raise exception 'ATTEMPT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_attempt.student_id <> (select auth.uid()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if v_attempt.voided_at is not null then
    raise exception 'ATTEMPT_VOIDED' using errcode = '42501';
  end if;
  if v_attempt.status <> 'in_progress' then
    raise exception 'ALREADY_SUBMITTED' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.profiles p
    where p.id = v_attempt.student_id
      and p.status = 'pending'
  ) into v_pending;

  select * into v_exam from public.exams where id = v_attempt.exam_id;

  v_elapsed  := greatest(0, floor(extract(epoch from (now() - v_attempt.started_at)))::integer);
  v_exceeded := v_exam.duration_minutes is not null
                and v_elapsed > v_exam.duration_minutes * 60;

  for v_q in
    select q.id, q.type, q.points
    from public.questions q
    where q.exam_id = v_attempt.exam_id
    order by q.position
  loop
    v_total := v_total + v_q.points;

    if v_q.type = 'essay' then
      v_has_essay := true;
      continue;
    end if;

    v_ans := null;
    select * into v_ans from public.answers
      where attempt_id = p_attempt_id and question_id = v_q.id;

    select g.is_correct, g.awarded into v_correct, v_awarded
    from public.grade_one(v_q.id, v_ans.response) as g;

    v_auto := v_auto + v_awarded;

    insert into public.answers (attempt_id, question_id, response, awarded_points, is_correct, updated_at)
    values (p_attempt_id, v_q.id, v_ans.response, v_awarded, v_correct, now())
    on conflict (attempt_id, question_id) do update
      set awarded_points = excluded.awarded_points,
          is_correct     = excluded.is_correct;
  end loop;

  if v_pending then
    update public.answers
    set image_path = null
    where attempt_id = p_attempt_id
      and image_path is not null;
    v_has_essay := false;
  end if;

  update public.exam_attempts set
    status             = case when v_has_essay then 'submitted' else 'graded' end::public.attempt_status,
    submitted_at       = now(),
    time_spent_seconds = v_elapsed,
    exceeded_duration  = v_exceeded,
    auto_score         = v_auto,
    manual_score       = case when v_has_essay then null else 0 end,
    total_points       = v_total
  where id = p_attempt_id;

  return jsonb_build_object(
    'attempt_id',        p_attempt_id,
    'auto_score',        v_auto,
    'total_points',      v_total,
    'has_essay',         v_has_essay,
    'time_spent_seconds', v_elapsed,
    'exceeded_duration', v_exceeded
  );
end;
$$;


revoke all on function public.is_assistant() from public, anon;
revoke all on function public.apply_student_package(uuid, public.package_code) from public, anon;
revoke all on function public.revoke_student_package(uuid, public.package_code) from public, anon;
revoke all on function public.set_assistant_role(uuid, boolean) from public, anon;

grant execute on function public.is_assistant() to authenticated;
grant execute on function public.apply_student_package(uuid, public.package_code) to authenticated;
grant execute on function public.revoke_student_package(uuid, public.package_code) to authenticated;
grant execute on function public.set_assistant_role(uuid, boolean) to authenticated;

revoke all on function public.school_year_open() from public, anon;
revoke all on function public.is_pending_student() from public, anon;
revoke all on function public.trial_lesson_id(public.content_track) from public, anon, authenticated;
revoke all on function public.lesson_visibility(uuid) from public, anon;
revoke all on function public.exam_visibility(uuid) from public, anon;

grant execute on function public.school_year_open() to authenticated;
grant execute on function public.is_pending_student() to authenticated;
grant execute on function public.lesson_visibility(uuid) to authenticated;
grant execute on function public.exam_visibility(uuid) to authenticated;
