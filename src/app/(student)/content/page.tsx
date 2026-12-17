import Link from "next/link";
import { BookOpen, ChevronLeft } from "lucide-react";

import { SubscribePanel } from "@/components/subscribe-panel";
import { EmptyState, PageHeader } from "@/components/ui/primitives";
import { requireStudent } from "@/lib/auth";
import { studentPageMetadata } from "@/lib/brand";
import { chapterHint, chapterName, lessonName, reviewScope, type UiLocale } from "@/lib/format";
import { readSchoolYear, schoolYearIsOpen } from "@/lib/school-year";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata() {
  const session = await requireStudent();
  return {
    ...studentPageMetadata("المحتوى", "Content", session.profile.track === "en"),
  };
}
export const dynamic = "force-dynamic";

interface LessonRow {
  id: string;
  title: string;
  position: number;
  kind: string;
  video_url: string | null;
}

export default async function ContentPage() {
  const session = await requireStudent();
  const locale: UiLocale = session.profile.track === "en" ? "en" : "ar";
  const en = locale === "en";
  const pending = session.profile.status === "pending";
  const supabase = await createClient();

  const [schoolYear, chaptersRes, filesRes, examsRes] = await Promise.all([
    pending ? Promise.resolve(null) : readSchoolYear(),
    supabase
      .from("chapters")
      .select("id, title, position, kind, lessons(id, title, position, kind, video_url)")
      .is("archived_at", null)
      .order("position"),
    supabase.from("lesson_files").select("id, lesson_id").is("archived_at", null),
    supabase.from("exams").select("id, lesson_id, kind").is("archived_at", null),
  ]);
  const expired =
    !pending &&
    session.profile.full_access &&
    schoolYear !== null &&
    !schoolYear.error &&
    !schoolYearIsOpen(schoolYear.endsOn);

  const chapters = chaptersRes.data ?? [];

  const fileCounts = new Map<string, number>();
  for (const f of filesRes.data ?? []) {
    fileCounts.set(f.lesson_id, (fileCounts.get(f.lesson_id) ?? 0) + 1);
  }

  const examCounts = new Map<string, number>();
  for (const e of examsRes.data ?? []) {
    if (e.kind === "bank") continue;
    examCounts.set(e.lesson_id, (examCounts.get(e.lesson_id) ?? 0) + 1);
  }

  /*
   * الدرس عنوان فوق محتوى. لو مفيش ملف ولا امتحان ظاهر (RLS شالتهم)،
   * البطاقة هتقول «لا يوجد محتوى متاح» وتوهِم إن المدرّس فتح المراجعة.
   */
  const visible = chapters
    .map((c) => ({
      ...c,
      lessons: ((c.lessons as unknown as LessonRow[]) ?? [])
        .sort((a, b) => a.position - b.position)
        .filter(
          (lesson) =>
            (fileCounts.get(lesson.id) ?? 0) + (examCounts.get(lesson.id) ?? 0) > 0 ||
            Boolean(lesson.video_url),
        ),
    }))
    .filter((c) => c.lessons.length > 0);

  return (
    <>
      <PageHeader
        title={en ? "Content" : "المحتوى"}
        subtitle={en ? "Your lessons and files, by chapter" : "دروسك وملفاتها مرتبة بالفصول"}
      />

      {expired ? (
        <SubscribePanel
          mode="expired"
          fullName={session.profile.full_name}
          phone={session.profile.phone}
          track={session.profile.track}
          email={session.email}
          endsOn={schoolYear?.endsOn}
        />
      ) : null}

      {visible.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={
            pending
              ? en
                ? "The free lesson has no files yet"
                : "الدرس المجاني لسه من غير ملفات"
              : en
                ? "No lesson is open for you yet"
                : "لسه ما اتفتحش لك أي درس"
          }
          hint={
            pending
              ? en
                ? "When the first lesson gets a video, a file, a practice set, or an exam, it shows up here. Its question bank is on the Question bank page."
                : "أول ما الدرس الأول يبقى فيه فيديو أو ملف أو تدريب أو امتحان، هيظهر هنا. بنك أسئلته في صفحة بنك الأسئلة."
              : en
                ? "When your teacher opens a lesson, you will find it here with its files."
                : "أول ما المدرّس يفتح لك درساً هتلاقيه هنا بملفاته."
          }
        />
      ) : (
        <div className="flex flex-col gap-8">
          {visible.map((chapter) => (
            <section key={chapter.id}>
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-ink">
                  {chapterName(chapter.position, chapter.kind, locale)}
                </h2>
                <p className="text-xs text-ink-3">
                  {chapterHint(chapter.kind, chapter.title, locale)}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {chapter.lessons.map((lesson) => {
                  const nFiles = fileCounts.get(lesson.id) ?? 0;
                  const nExams = examCounts.get(lesson.id) ?? 0;

                  const parts = [
                    lesson.video_url ? (en ? "Video" : "فيديو") : null,
                    nFiles > 0 ? (en ? `${nFiles} file${nFiles === 1 ? "" : "s"}` : `${nFiles} ملف`) : null,
                    nExams > 0
                      ? en
                        ? `${nExams} practice or exam`
                        : `${nExams} تدريب أو امتحان`
                      : null,
                  ].filter(Boolean);

                  return (
                    <Link
                      key={lesson.id}
                      href={`/content/${lesson.id}`}
                      className="card card-hover flex items-center gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-ink-3">
                          {chapter.kind === "review"
                            ? en
                              ? "Review"
                              : "مراجعة"
                            : lessonName(lesson.position, lesson.kind, locale)}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-medium text-ink">
                          {lesson.title}
                        </p>
                        {chapter.kind === "review" ? (
                          <p className="mt-1 text-xs leading-relaxed text-ink-3">
                            {reviewScope(lesson.position, locale)}
                          </p>
                        ) : null}
                        <p className="mt-1 text-xs text-ink-3">
                          {parts.length > 0
                            ? parts.join(" · ")
                            : en
                              ? "Nothing is available"
                              : "لا يوجد محتوى متاح"}
                        </p>
                      </div>
                      <ChevronLeft
                        className="size-4 shrink-0 text-ink-3 ltr:rotate-180"
                        strokeWidth={1.5}
                      />
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {pending ? (
        <div className="mt-8">
          <SubscribePanel
            mode="trial"
            fullName={session.profile.full_name}
            phone={session.profile.phone}
            track={session.profile.track}
            email={session.email}
          />
        </div>
      ) : null}
    </>
  );
}
