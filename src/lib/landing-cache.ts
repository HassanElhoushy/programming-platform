import "server-only";

import { unstable_cache } from "next/cache";

import {
  allLandingCountsFailed,
  landingFacts,
  landingStatsClient,
  type HeadCount,
  type LandingFact,
} from "@/lib/landing-stats";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * شريط أرقام صفحة الزائر. الزائر مش داخل، والرقم ما بيتغيرش كل ثانية.
 * الفشل الكامل ما يتخزّنش: الصفحة ترجع الاحتياطي المكتوب، والطلب الجاي
 * يحاول تاني. نجاح جزئي يتخزّن وخانة الفشل تاخد احتياطيها.
 */
async function loadFreshLandingFacts(): Promise<LandingFact[]> {
  const source = landingStatsClient(createAdminClient());
  const counts: HeadCount[] = await Promise.all([
    source.countChapters(),
    source.countLessons(),
    source.countPracticesAndExams(),
    source.countQuestions(),
  ]);
  if (allLandingCountsFailed(counts)) {
    throw new Error("landing stats unavailable");
  }
  const [chapters, lessons, practicesAndExams, questions] = counts;
  return landingFacts({
    chapters: chapters.error ? null : chapters.count,
    lessons: lessons.error ? null : lessons.count,
    practicesAndExams: practicesAndExams.error ? null : practicesAndExams.count,
    questions: questions.error ? null : questions.count,
  });
}

export const readCachedLandingFacts = unstable_cache(
  loadFreshLandingFacts,
  ["landing-public-stats", "ar"],
  { revalidate: 300 },
);
