-- =============================================================================
-- منصة البرمجة — 35: مساعد المذاكرة
--
-- شغّله بعد 32_assistant_role.sql و33_assistant_check.sql و34_trial_year_check.sql
-- لو الملفات دي موجودة. مش بيستخدم جداولها ولا دوالها (لا student_packages
-- ولا is_assistant ولا trial_lesson_id). على قاعدة لسه عند 31_lesson_video.sql
-- يشتغل لوحده من غيرهم.
--
-- الطالب المفعّل يسأل عن دروسه. النص اللي بيتبعت للنموذج هو نص ملفات
-- الدرس بعد استخراجه، مش مفاتيح الأسئلة. question_keys لا يُقرأ من هنا
-- ولا تُضاف له سياسة.
--
-- الكتابة مش من المتصفح. الطالب يقرأ محادثاته فقط، والمدرّس يقرأ الكل
-- من محرر الجداول لو احتاج يراجع. الحد اليومي يتفرض جوا الدالة بالمفتاح
-- السرّي، فالطالب ما يقدرش يرفع الحد من الـ API.
--
-- حساب لسه ما اتفعّلش (pending) — حتى لو الدرس الأول مفتوح له تجربة —
-- ما يقدرش يفتح محادثة. الدالة ترفضه قبل أي إدراج.
-- =============================================================================

create table if not exists public.study_conversations (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  lesson_id   uuid references public.lessons (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- محادثة واحدة لكل درس، وواحدة عامة (lesson_id فارغ) لكل طالب.
create unique index if not exists study_conversations_lesson_idx
  on public.study_conversations (student_id, lesson_id)
  where lesson_id is not null;

create unique index if not exists study_conversations_general_idx
  on public.study_conversations (student_id)
  where lesson_id is null;

create index if not exists study_conversations_lesson_id_idx
  on public.study_conversations (lesson_id);

create index if not exists study_conversations_student_idx
  on public.study_conversations (student_id, updated_at desc);

drop trigger if exists study_conversations_touch_updated_at on public.study_conversations;
create trigger study_conversations_touch_updated_at
  before update on public.study_conversations
  for each row
  execute function public.touch_updated_at();


create table if not exists public.study_messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references public.study_conversations (id) on delete cascade,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  -- user أو assistant. الاسم speaker مش role عشان عمود profiles.role نوعه enum
  -- ومدقّق SQL يخلط بين الاتنين لو الاتنين اسمهم role.
  speaker          text not null,
  body             text not null,
  created_at       timestamptz not null default now(),
  constraint study_messages_speaker_check check (speaker in ('user', 'assistant')),
  constraint study_messages_body_len check (char_length(body) between 1 and 8000)
);

create index if not exists study_messages_conversation_idx
  on public.study_messages (conversation_id, created_at);

create index if not exists study_messages_student_idx
  on public.study_messages (student_id, created_at);


-- نص مستخرج من PDF الدرس. مش سر: الطالب يقدر ينزّل الملف نفسه.
-- الكتابة من السيرفر بعد ما RLS تقول إن الملف له. الفاضي يعني الملف
-- صورة أو فاضي، وبنخزّنه عشان ما نعيدش التحميل في كل سؤال.
create table if not exists public.lesson_file_text (
  file_id       uuid primary key references public.lesson_files (id) on delete cascade,
  body          text not null,
  source_bytes  bigint,
  extracted_at  timestamptz not null default now(),
  constraint lesson_file_text_body_len check (char_length(body) <= 30000)
);


alter table public.study_conversations enable row level security;
alter table public.study_messages      enable row level security;
alter table public.lesson_file_text    enable row level security;

revoke all on public.study_conversations from public, anon, authenticated;
revoke all on public.study_messages      from public, anon, authenticated;
revoke all on public.lesson_file_text    from public, anon, authenticated;

grant select on public.study_conversations to authenticated;
grant select on public.study_messages      to authenticated;
grant select on public.lesson_file_text    to authenticated;

drop policy if exists study_conversations_select on public.study_conversations;
create policy study_conversations_select
  on public.study_conversations
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_admin()
  );

drop policy if exists study_messages_select on public.study_messages;
create policy study_messages_select
  on public.study_messages
  for select
  to authenticated
  using (
    student_id = (select auth.uid())
    or public.is_admin()
  );

-- النص المستخرج للطالب المفعّل اللي الملف مفتوح له. is_active_student
-- موجود من 02، فالحساب المعلّق ما يقراش الكاش حتى لو can_access_file
-- اتوسّع لاحقًا لدرس التجربة.
drop policy if exists lesson_file_text_select on public.lesson_file_text;
create policy lesson_file_text_select
  on public.lesson_file_text
  for select
  to authenticated
  using (
    public.is_admin()
    or (
      public.is_active_student()
      and public.can_access_file(file_id)
    )
  );


-- ---------------------------------------------------------------------------
-- هل هذا الطالب المفعّل يشوف الدرس؟ نفس قاعدة can_see_lesson، لكن بهوية
-- ممرَّرة لأن النداء جاي من المفتاح السرّي و auth.uid() فيه فاضي.
-- pending و blocked يرجّعوا false حتى لو فيه صف صلاحية.
-- ---------------------------------------------------------------------------
create or replace function public.student_can_see_lesson(
  p_student_id uuid,
  p_lesson_id  uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_student_id
      and p.role = 'student'
      and p.status = 'active'
  )
  and (
    exists (
      select 1
      from public.lesson_files f
      join public.lessons l on l.id = f.lesson_id
      join public.chapters c on c.id = l.chapter_id
      join public.profiles p on p.id = p_student_id
      where f.lesson_id = p_lesson_id
        and f.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = p.track
        and (
          p.full_access
          or exists (
            select 1 from public.permissions pm
            where pm.student_id = p_student_id
              and pm.resource_type = 'file'
              and pm.resource_id = f.id
          )
        )
    )
    or exists (
      select 1
      from public.exams e
      join public.lessons l on l.id = e.lesson_id
      join public.chapters c on c.id = l.chapter_id
      join public.profiles p on p.id = p_student_id
      where e.lesson_id = p_lesson_id
        and e.archived_at is null
        and l.archived_at is null
        and c.archived_at is null
        and c.track = p.track
        and (
          p.full_access
          or exists (
            select 1 from public.permissions pm
            where pm.student_id = p_student_id
              and pm.resource_type = 'exam'
              and pm.resource_id = e.id
          )
        )
    )
    or exists (
      select 1
      from public.lessons l
      join public.chapters c on c.id = l.chapter_id
      join public.profiles p on p.id = p_student_id
      where l.id = p_lesson_id
        and l.archived_at is null
        and c.archived_at is null
        and c.track = p.track
        and l.video_url is not null
        and (
          p.full_access
          or exists (
            select 1 from public.permissions pm
            where pm.student_id = p_student_id
              and pm.resource_type = 'lesson'
              and pm.resource_id = p_lesson_id
          )
        )
    )
  );
$$;


create or replace function public.ensure_study_conversation(
  p_student_id uuid,
  p_lesson_id  uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_id uuid;
begin
  if not exists (
    select 1
    from public.profiles p
    where p.id = p_student_id
      and p.role = 'student'
      and p.status = 'active'
  ) then
    raise exception 'NOT_ACTIVE' using errcode = '42501';
  end if;

  if p_lesson_id is not null
     and not public.student_can_see_lesson(p_student_id, p_lesson_id) then
    raise exception 'NO_LESSON' using errcode = '42501';
  end if;

  if p_lesson_id is null then
    insert into public.study_conversations (student_id, lesson_id)
    values (p_student_id, null)
    on conflict (student_id) where lesson_id is null
    do nothing
    returning id into v_id;
  else
    insert into public.study_conversations (student_id, lesson_id)
    values (p_student_id, p_lesson_id)
    on conflict (student_id, lesson_id) where lesson_id is not null
    do nothing
    returning id into v_id;
  end if;

  if v_id is null then
    select c.id into v_id
    from public.study_conversations c
    where c.student_id = p_student_id
      and c.lesson_id is not distinct from p_lesson_id
    order by c.updated_at desc
    limit 1;
  end if;

  return v_id;
end;
$fn$;


create or replace function public.append_study_message(
  p_student_id      uuid,
  p_conversation_id uuid,
  p_speaker         text,
  p_body            text,
  p_daily_limit     integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_owner uuid;
  v_body  text;
  v_limit integer;
  v_start timestamptz;
  v_count integer;
  v_id    uuid;
begin
  if p_speaker not in ('user', 'assistant') then
    raise exception 'BAD_SPEAKER' using errcode = '22023';
  end if;

  -- قفل صف الطالب عشان طلبين في نفس اللحظة ما يعدّوش الحد سوا.
  perform 1
  from public.profiles p
  where p.id = p_student_id
    and p.role = 'student'
    and p.status = 'active'
  for update;

  if not found then
    raise exception 'NOT_ACTIVE' using errcode = '42501';
  end if;

  select c.student_id into v_owner
  from public.study_conversations c
  where c.id = p_conversation_id;

  if v_owner is null or v_owner is distinct from p_student_id then
    raise exception 'NO_CONVERSATION' using errcode = '42501';
  end if;

  v_body := trim(coalesce(p_body, ''));
  if char_length(v_body) < 1 or char_length(v_body) > 8000 then
    raise exception 'EMPTY_MESSAGE' using errcode = '22023';
  end if;

  if p_speaker = 'user' then
    if char_length(v_body) > 1500 then
      raise exception 'EMPTY_MESSAGE' using errcode = '22023';
    end if;

    v_limit := least(100, greatest(1, coalesce(p_daily_limit, 15)));
    v_start := date_trunc('day', pg_catalog.now() at time zone 'Africa/Cairo')
               at time zone 'Africa/Cairo';

    select count(*) into v_count
    from public.study_messages m
    where m.student_id = p_student_id
      and m.speaker = 'user'
      and m.created_at >= v_start;

    if v_count >= v_limit then
      raise exception 'DAILY_LIMIT' using errcode = 'P0001';
    end if;
  end if;

  insert into public.study_messages (conversation_id, student_id, speaker, body)
  values (p_conversation_id, p_student_id, p_speaker, v_body)
  returning id into v_id;

  update public.study_conversations
  set updated_at = pg_catalog.now()
  where id = p_conversation_id;

  return v_id;
end;
$fn$;


-- لو النموذج وقع قبل أي رد، نرجّع الرسالة عشان ما تتحسبش من حد النهارده.
create or replace function public.release_study_message(
  p_student_id uuid,
  p_message_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  delete from public.study_messages m
  where m.id = p_message_id
    and m.student_id = p_student_id
    and m.speaker = 'user'
    and m.created_at > pg_catalog.now() - interval '20 minutes'
    and not exists (
      select 1
      from public.study_messages a
      where a.conversation_id = m.conversation_id
        and a.speaker = 'assistant'
        and a.created_at >= m.created_at
    );
end;
$fn$;


create or replace function public.study_message_owner()
returns trigger
language plpgsql
set search_path = ''
as $fn$
declare
  v_owner uuid;
begin
  select c.student_id into v_owner
  from public.study_conversations c
  where c.id = new.conversation_id;

  if v_owner is null or v_owner is distinct from new.student_id then
    raise exception 'STUDENT_MISMATCH' using errcode = '42501';
  end if;

  return new;
end;
$fn$;

drop trigger if exists study_messages_owner on public.study_messages;
create trigger study_messages_owner
  before insert on public.study_messages
  for each row
  execute function public.study_message_owner();


revoke all on function public.student_can_see_lesson(uuid, uuid) from public, anon, authenticated;
revoke all on function public.ensure_study_conversation(uuid, uuid) from public, anon, authenticated;
revoke all on function public.append_study_message(uuid, uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.release_study_message(uuid, uuid) from public, anon, authenticated;
revoke all on function public.study_message_owner() from public, anon, authenticated;

grant execute on function public.student_can_see_lesson(uuid, uuid) to service_role;
grant execute on function public.ensure_study_conversation(uuid, uuid) to service_role;
grant execute on function public.append_study_message(uuid, uuid, text, text, integer) to service_role;
grant execute on function public.release_study_message(uuid, uuid) to service_role;

-- صاحب الدالة لسه محتاج ينفّذ التريجر بعد سحب صلاحية public.
do $fn$
begin
  execute format(
    'grant execute on function public.study_message_owner() to %I',
    current_user
  );
end;
$fn$;
