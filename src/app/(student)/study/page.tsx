import { notFound } from "next/navigation";

import { StudyChat } from "@/components/study-chat";
import { PageHeader } from "@/components/ui/primitives";
import { requireStudent } from "@/lib/auth";
import { canUseStudyAssistant } from "@/lib/study/access";
import { studyAssistantConfigured } from "@/lib/study/config";
import { studyCopy } from "@/lib/study/copy";
import { loadStudyPanel } from "@/lib/study/panel";
import type { UiLocale } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const session = await requireStudent();
  return {
    title: session.profile.track === "en" ? "Ask · Programming" : "اسأل · منصة البرمجة",
  };
}

export default async function StudyPage() {
  const session = await requireStudent();
  if (!canUseStudyAssistant(session.profile, studyAssistantConfigured())) {
    notFound();
  }

  const locale: UiLocale = session.profile.track === "en" ? "en" : "ar";
  const copy = studyCopy(locale);
  const supabase = await createClient();
  const study = await loadStudyPanel(supabase, session.profile, null);

  return (
    <>
      <PageHeader title={copy.headingGeneral} subtitle={copy.hint} />
      {study.status === "ready" ? (
        <StudyChat
          locale={locale}
          lessonId={null}
          heading={null}
          messages={study.panel.messages}
          remaining={study.panel.remaining}
          limit={study.panel.limit}
        />
      ) : (
        <p className="text-sm text-ink-2">{copy.unavailable}</p>
      )}
    </>
  );
}
