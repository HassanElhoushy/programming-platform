import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";

import {
  PermissionsPanel,
  type PermissionChapter,
} from "./permissions-panel";
import { ResetPassword } from "./reset-password";
import { StudentBankSection } from "./bank-section";
import {
  setAssistantRoleAction,
  setFullAccessAction,
  setStudentStatusAction,
  setStudentTrackAction,
  voidAttemptAction,
} from "@/app/actions/admin-students";
import { PackageCard } from "../package-card";
import { ActionButton } from "@/components/action-button";
import { Badge, DataRow, Fold, QueryError, SectionTitle } from "@/components/ui/primitives";
import { requireStaff } from "@/lib/auth";
import { readSchoolYear } from "@/lib/school-year";
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatScore,
  lessonPath,
  percentage,
} from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ContentTrack, UserStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<UserStatus, { tone: "ok" | "wait" | "bad"; label: string }> = {
  active: { tone: "ok", label: "مفعّل" },
  pending: { tone: "wait", label: "بانتظار الموافقة" },
  blocked: { tone: "bad", label: "موقوف" },
};

interface LessonRow {
  id: string;
  title: string;
  position: number;
  kind: string;
}

export default async function StudentDetailPage({
  params,
}: PageProps<"/admin/students/[studentId]">) {
  const session = await requireStaff();
  const isAdmin = session.profile.role === "admin";
  const { studentId } = await params;
  const supabase = await createClient();
  const schoolYearPromise = readSchoolYear();

  const { data: student, error: studentError } = await supabase
    .from("profiles")
    .select("id, full_name, phone, status, full_access, track, created_at, last_seen_at, role")
    .eq("id", studentId)
    .maybeSingle();

  if (studentError) {
    return (
      <>
        <BackLink />
        <QueryError message={studentError.message} />
      </>
    );
  }

  if (!student || student.role !== "student") notFound();

  const status = student.status as UserStatus;
  const track = student.track as ContentTrack;
  const badge = STATUS_BADGE[status];
  const lastSeen = student.last_seen_at;

  if (!isAdmin) {
    const [schoolYear, attemptsRes] = await Promise.all([
      schoolYearPromise,
      supabase
        .from("exam_attempts")
        .select(
          "id, status, started_at, submitted_at, time_spent_seconds, exceeded_duration, auto_score, manual_score, total_points, voided_at, exams(title, lessons(position, kind, chapters(position, kind)))",
        )
        .eq("student_id", studentId)
        .order("started_at", { ascending: false }),
    ]);
    const attemptRows = attemptsRes.data;
    const attemptsError = attemptsRes.error;

    return (
      <>
        <BackLink />
        <StudentHeading
          name={student.full_name}
          phone={student.phone}
          createdAt={student.created_at}
          lastSeen={lastSeen}
          badge={badge}
          fullAccess={student.full_access}
          track={track}
        />
        <PackageCard
          studentId={studentId}
          status={status}
          fullAccess={student.full_access}
          track={track}
          showGranularHint={false}
          endsOn={schoolYear.endsOn}
          yearError={schoolYear.error}
        />
        {attemptsError ? (
          <QueryError message={attemptsError.message} />
        ) : (
          <ExamAttempts
            attempts={(attemptRows ?? []) as AttemptRow[]}
            studentId={studentId}
            allowVoid={false}
          />
        )}
      </>
    );
  }

  const [schoolYear, chaptersRes, filesRes, examsRes, permsRes, eventsRes, attemptsRes] =
    await Promise.all([
      schoolYearPromise,
      supabase
        .from("chapters")
        .select("id, title, position, kind, track, lessons(id, title, position, kind)")
        .eq("track", student.track)
        .is("archived_at", null)
        .order("position"),
      supabase
        .from("lesson_files")
        .select("id, lesson_id, title, kind")
        .is("archived_at", null)
        .order("position"),
      supabase
        .from("exams")
        .select("id, lesson_id, title")
        .is("archived_at", null)
        .order("created_at"),
      supabase
        .from("permissions")
        .select("resource_type, resource_id")
        .eq("student_id", studentId),
      supabase
        .from("file_events")
        .select("file_id, action, created_at")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false }),
      supabase
        .from("exam_attempts")
        .select(
          "id, status, started_at, submitted_at, time_spent_seconds, exceeded_duration, auto_score, manual_score, total_points, voided_at, exams(title, lessons(position, kind, chapters(position, kind)))",
        )
        .eq("student_id", studentId)
        .order("started_at", { ascending: false }),
    ]);

  const filesByLesson = new Map<string, { id: string; title: string; kind: string }[]>();
  for (const file of filesRes.data ?? []) {
    const list = filesByLesson.get(file.lesson_id) ?? [];
    list.push({ id: file.id, title: file.title, kind: file.kind });
    filesByLesson.set(file.lesson_id, list);
  }

  const examsByLesson = new Map<string, { id: string; title: string }[]>();
  for (const exam of examsRes.data ?? []) {
    const list = examsByLesson.get(exam.lesson_id) ?? [];
    list.push({ id: exam.id, title: exam.title });
    examsByLesson.set(exam.lesson_id, list);
  }

  const chapters: PermissionChapter[] = (chaptersRes.data ?? []).map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    position: chapter.position,
    kind: chapter.kind,
    lessons: ((chapter.lessons as unknown as LessonRow[]) ?? [])
      .sort((a, b) => a.position - b.position)
      .map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        position: lesson.position,
        kind: lesson.kind,
        files: filesByLesson.get(lesson.id) ?? [],
        exams: examsByLesson.get(lesson.id) ?? [],
      })),
  }));

  const granted = (permsRes.data ?? []).map(
    (p) => `${p.resource_type}:${p.resource_id}`,
  );

  /* نشاط الملفات: عدد المرات وآخر مرة لكل ملف */
  const fileStats = new Map<
    string,
    { views: number; downloads: number; last: string }
  >();
  for (const event of eventsRes.data ?? []) {
    const entry = fileStats.get(event.file_id) ?? {
      views: 0,
      downloads: 0,
      last: event.created_at,
    };
    if (event.action === "download") entry.downloads += 1;
    else entry.views += 1;
    fileStats.set(event.file_id, entry);
  }

  const fileTitles = new Map(
    (filesRes.data ?? []).map((f) => [f.id, f.title as string]),
  );

  const attempts = attemptsRes.data ?? [];

  return (
    <>
      <BackLink />
      <StudentHeading
        name={student.full_name}
        phone={student.phone}
        createdAt={student.created_at}
        lastSeen={lastSeen}
        badge={badge}
        fullAccess={student.full_access}
        track={track}
      />

      <PackageCard
        studentId={studentId}
        status={status}
        fullAccess={student.full_access}
        track={track}
        showGranularHint
        endsOn={schoolYear.endsOn}
        yearError={schoolYear.error}
      />

      {/* ------------------------------------------------------------- */}
      <section className="mb-8">
        <SectionTitle>تحكم تفصيلي</SectionTitle>

        <div className="card flex flex-col gap-4 px-4 py-4 sm:px-5">
          <div>
            <p className="text-sm font-medium text-ink">المسار</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-3">
              الطالب اختاره وهو بيسجّل. بيشوف محتوى المسار ده بس، حتى لو
              فتحت له كل الصلاحيات. تقدر تغيّره قبل ما تفعّل الحساب.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ActionButton
                action={setStudentTrackAction.bind(null, studentId, "ar")}
                className={student.track === "ar" ? "btn btn-primary" : "btn btn-secondary"}
                confirm={
                  student.track !== "ar" && student.status === "active"
                    ? "هيشوف محتوى العربي بس. دروس اللغات هتختفي من عنده."
                    : undefined
                }
              >
                عربي
              </ActionButton>
              <ActionButton
                action={setStudentTrackAction.bind(null, studentId, "en")}
                className={student.track === "en" ? "btn btn-primary" : "btn btn-secondary"}
                confirm={
                  student.track !== "en" && student.status === "active"
                    ? "هيشوف محتوى اللغات بس. دروس العربي هتختفي من عنده."
                    : undefined
                }
              >
                لغات
              </ActionButton>
            </div>
          </div>

          <div className="divider flex flex-wrap items-center gap-2 pt-4">
            {student.status !== "active" ? (
              <ActionButton
                action={setStudentStatusAction.bind(null, studentId, "active")}
                className="btn btn-primary"
              >
                فعّل الحساب
              </ActionButton>
            ) : null}

            {student.status !== "blocked" ? (
              <ActionButton
                action={setStudentStatusAction.bind(null, studentId, "blocked")}
                className="btn btn-danger"
                confirm="الطالب مش هيقدر يدخل حسابه. درجاته هتفضل محفوظة."
              >
                أوقف الحساب
              </ActionButton>
            ) : null}

            {student.status === "blocked" ? (
              <ActionButton
                action={setStudentStatusAction.bind(null, studentId, "pending")}
                className="btn btn-secondary"
              >
                رجّعه بانتظار الموافقة
              </ActionButton>
            ) : null}
          </div>

          <div className="divider pt-4">
            <ResetPassword studentId={studentId} />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      <Fold
        title="الصلاحيات"
        hint={
          student.full_access
            ? student.track === "en"
              ? "مفتوح له كل محتوى اللغات"
              : "مفتوح له كل محتوى العربي"
            : undefined
        }
      >
        <div className="mb-3">
          <ActionButton
            action={setFullAccessAction.bind(null, studentId, !student.full_access)}
            className="btn btn-secondary text-xs"
          >
            {student.full_access ? "اسحب كل الصلاحيات" : "افتح كل الصلاحيات"}
          </ActionButton>
        </div>

        <PermissionsPanel
          studentId={studentId}
          chapters={chapters}
          granted={granted}
          fullAccess={student.full_access}
        />
      </Fold>

      <ExamAttempts
        attempts={attempts as AttemptRow[]}
        studentId={studentId}
        allowVoid
      />

      {/* ------------------------------------------------------------- */}
      <StudentBankSection studentId={studentId} />

      {/* ------------------------------------------------------------- */}
      <Fold
        title="الملفات اللي فتحها"
        hint={
          fileStats.size === 0
            ? "ما فتحش أي ملف لسه"
            : fileStats.size === 1
              ? "ملف واحد"
              : `${fileStats.size} ملف`
        }
      >
        {fileStats.size === 0 ? (
          <p className="card px-4 py-6 text-center text-sm text-ink-3">
            ما فتحش أي ملف لسه
          </p>
        ) : (
          <div className="card px-4 py-2 sm:px-5">
            <div className="divide-y-[0.5px] divide-line">
              {Array.from(fileStats.entries()).map(([fileId, stats]) => (
                <DataRow key={fileId} label={fileTitles.get(fileId) ?? "ملف محذوف"}>
                  <span className="text-ink-2">
                    {stats.views > 0 ? `${stats.views} فتح` : ""}
                    {stats.views > 0 && stats.downloads > 0 ? " · " : ""}
                    {stats.downloads > 0 ? `${stats.downloads} تحميل` : ""}
                    {" · آخر مرة "}
                    {formatDateTime(stats.last)}
                  </span>
                </DataRow>
              ))}
            </div>
          </div>
        )}
      </Fold>

      <section className="mb-8">
        <SectionTitle>دور المساعد</SectionTitle>
        <div className="card flex flex-col gap-3 px-4 py-4 sm:px-5">
          <p className="text-sm leading-relaxed text-ink-2">
            المساعد يدخل على قائمة الطلبة والتصحيح. يفعّل الباقة أو يوقفها،
            ويراجع المقالي ويعتمد الدرجة. مش بيشوف الدروس ولا بنك الأسئلة،
            ومش يقدر يمسح حاجة ولا يغيّر الأدوار ولا وضع الموافقة التلقائية.
          </p>
          <ActionButton
            action={setAssistantRoleAction.bind(null, studentId, true)}
            className="btn btn-secondary"
            confirm="الحساب ده هيقدر يفعّل الطلبة ويسحب الباقة ويصحّح المقالي. مش هيشوف الدروس ولا بنك الأسئلة، ومش هيغيّر وضع التصحيح التلقائي، ومش هيفضل طالب."
          >
            خلّيه مساعد
          </ActionButton>
        </div>
      </section>
    </>
  );
}

interface AttemptRow {
  id: string;
  status: string;
  started_at: string;
  submitted_at: string | null;
  time_spent_seconds: number | null;
  exceeded_duration: boolean;
  auto_score: number | null;
  manual_score: number | null;
  total_points: number | null;
  voided_at: string | null;
  exams: unknown;
}

function ExamAttempts({
  attempts,
  studentId,
  allowVoid,
}: {
  attempts: AttemptRow[];
  studentId: string;
  allowVoid: boolean;
}) {
  return (
    <Fold
      title="الامتحانات"
      hint={
        attempts.length === 0
          ? "ما دخلش أي امتحان لسه"
          : attempts.length === 1
            ? "محاولة واحدة"
            : `${attempts.length} محاولة`
      }
    >
      {attempts.length === 0 ? (
        <p className="card px-4 py-6 text-center text-sm text-ink-3">
          ما دخلش أي امتحان لسه
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {attempts.map((attempt) => {
            const exam = attempt.exams as {
              title: string;
              lessons: {
                position: number;
                kind: string;
                chapters: { position: number; kind: string } | null;
              } | null;
            } | null;

            const earned =
              Number(attempt.auto_score ?? 0) + Number(attempt.manual_score ?? 0);
            const graded = attempt.status === "graded";

            return (
              <div key={attempt.id} className="card px-4 py-3.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-ink-3">
                      {lessonPath(
                        exam?.lessons?.chapters?.position ?? 0,
                        exam?.lessons?.position ?? 0,
                        exam?.lessons?.kind,
                        exam?.lessons?.chapters?.kind,
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-medium text-ink">
                      {exam?.title}
                    </p>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {attempt.voided_at ? (
                        <Badge tone="muted">محاولة ملغاة</Badge>
                      ) : attempt.status === "in_progress" ? (
                        <Badge tone="wait">تحت الحل</Badge>
                      ) : graded ? (
                        <Badge tone="ok">تم التصحيح</Badge>
                      ) : (
                        <Badge tone="wait">بانتظار التصحيح</Badge>
                      )}
                      {attempt.exceeded_duration ? (
                        <Badge tone="bad">تجاوز الوقت</Badge>
                      ) : null}
                    </div>

                    <p className="tnum mt-2 text-xs text-ink-3">
                      بدأ {formatDateTime(attempt.started_at)}
                      {attempt.submitted_at
                        ? ` · سلّم ${formatDateTime(attempt.submitted_at)}`
                        : ""}
                      {attempt.time_spent_seconds !== null
                        ? ` · استغرق ${formatDuration(attempt.time_spent_seconds)}`
                        : ""}
                    </p>
                  </div>

                  <div className="shrink-0 text-left">
                    {graded ? (
                      <>
                        <p className="tnum text-sm font-semibold text-ink">
                          {percentage(earned, attempt.total_points)}
                        </p>
                        <p className="tnum text-xs text-ink-3">
                          {formatScore(earned, attempt.total_points)}
                        </p>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="divider mt-3 flex flex-wrap items-center gap-2 pt-3">
                  {attempt.status !== "in_progress" && !attempt.voided_at ? (
                    <Link
                      href={`/admin/grading/${attempt.id}`}
                      prefetch={false}
                      className="btn btn-secondary text-xs"
                    >
                      افتح التسليم
                    </Link>
                  ) : null}

                  {allowVoid && !attempt.voided_at ? (
                    <ActionButton
                      action={voidAttemptAction.bind(null, attempt.id, studentId)}
                      className="btn btn-ghost text-xs"
                      confirm="المحاولة دي هتتلغي والطالب هيقدر يحل الامتحان من جديد. السجل القديم هيفضل محفوظ."
                    >
                      اسمح بإعادة المحاولة
                    </ActionButton>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Fold>
  );
}

function BackLink() {
  return (
    <Link
      href="/admin/students"
      className="mb-4 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink"
    >
      <ChevronRight className="size-4" strokeWidth={1.5} />
      الطلاب
    </Link>
  );
}

function StudentHeading({
  name,
  phone,
  createdAt,
  lastSeen,
  badge,
  fullAccess,
  track,
}: {
  name: string;
  phone: string;
  createdAt: string;
  lastSeen: string | null;
  badge: { tone: "ok" | "wait" | "bad"; label: string };
  fullAccess: boolean;
  track: ContentTrack;
}) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold text-ink sm:text-2xl">{name}</h1>
        <Badge tone={badge.tone}>{badge.label}</Badge>
        {fullAccess ? <Badge tone="accent">كل الصلاحيات</Badge> : null}
        <Badge tone="muted">{track === "en" ? "لغات" : "عربي"}</Badge>
      </div>
      <p dir="ltr" className="tnum mt-1 text-right text-sm text-ink-2">
        {phone}
      </p>
      <p className="tnum mt-0.5 text-xs text-ink-3">
        سجّل في {formatDate(createdAt)}
        {lastSeen ? ` · آخر دخول ${formatDateTime(lastSeen)}` : " · ما دخلش بعد"}
      </p>
    </div>
  );
}
