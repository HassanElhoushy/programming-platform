/**
 * تقرير التشغيل: التوكن، والنوافذ الزمنية، والأعداد اللي بتختفي
 * لما الجدول لسه مش موجود.
 *
 * مفيش شبكة ولا قاعدة. التشغيل: npx tsx scripts/check-ops-summary.ts
 */

import { readFileSync } from "node:fs";

import {
  OpsSummaryError,
  accessExpiringCount,
  addCalendarDays,
  allowOpsSummary,
  cairoDate,
  cairoDayStartIso,
  dailyMessageLimit,
  interpretCount,
  interpretSchoolYear,
  lastCairoDays,
  loadOpsSummary,
  missingSchema,
  schoolYearWithin30Days,
  studentsAtDailyLimit,
  tokensMatch,
  type CountResult,
  type ListResult,
  type OpsDb,
  type SchoolYearResult,
} from "../src/lib/ops-summary";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const secret = "a".repeat(64);

check("التوكن الصح يعدّي", allowOpsSummary({
  authorization: `Bearer ${secret}`,
  search: "",
  token: secret,
}));
check("Bearer صغيرة تعدّي والتوكن حروفه زي ما هي", allowOpsSummary({
  authorization: `bearer ${secret}`,
  search: "",
  token: secret,
}));
check("توكن غلط يترفض", !allowOpsSummary({
  authorization: "Bearer wrong",
  search: "",
  token: secret,
}));
check("من غير هيدر يترفض", !allowOpsSummary({
  authorization: null,
  search: "",
  token: secret,
}));
check("مخطط تاني يترفض", !allowOpsSummary({
  authorization: `Basic ${secret}`,
  search: "",
  token: secret,
}));
check("المتغير الفاضي يترفض حتى لو الهيدر فاضي", !allowOpsSummary({
  authorization: "Bearer ",
  search: "",
  token: "",
}));
check("المتغير مش موجود يترفض", !allowOpsSummary({
  authorization: `Bearer ${secret}`,
  search: "",
  token: undefined,
}));
check("التوكن في الرابط ما يعدّيش حتى مع هيدر صح", !allowOpsSummary({
  authorization: `Bearer ${secret}`,
  search: `?token=${secret}`,
  token: secret,
}));
check("أي query string يترفض", !allowOpsSummary({
  authorization: `Bearer ${secret}`,
  search: "?x=1",
  token: secret,
}));
check("مقارنة الأطوال المختلفة ما بترميش", tokensMatch("a", secret) === false);
check("هيدر طويل يترفض", !allowOpsSummary({
  authorization: `Bearer ${"b".repeat(300)}`,
  search: "",
  token: secret,
}));

function midnightIsCairoDay(isoDate: string): boolean {
  const start = new Date(cairoDayStartIso(isoDate));
  const before = new Date(start.getTime() - 1);
  return cairoDate(start) === isoDate && cairoDate(before) === addCalendarDays(isoDate, -1);
}

check("منتصف ليل القاهرة في يونيو يفتح اليوم نفسه", midnightIsCairoDay("2026-06-15"));
check("منتصف ليل القاهرة في ديسمبر يفتح اليوم نفسه", midnightIsCairoDay("2026-12-15"));
check(
  "٣٠ يوم من ١٥ ديسمبر توصل ١٤ يناير",
  addCalendarDays("2026-12-15", 30) === "2027-01-14",
);

const noon = new Date("2026-12-15T10:00:00.000Z");
check("تاريخ القاهرة لظهيرة ١٥ ديسمبر", cairoDate(noon) === "2026-12-15");
const days = lastCairoDays(noon, 7);
check(
  "آخر ٧ أيام قاهرية شاملة النهاردة",
  days[0] === "2026-12-09" && days[6] === "2026-12-15",
  days.join(","),
);
check("النهاردة جوه الثلاثين", schoolYearWithin30Days("2026-12-15", "2026-12-15"));
check("بعد ٣٠ يوم جوه النافذة", schoolYearWithin30Days("2027-01-14", "2026-12-15"));
check("بعد ٣١ يوم بره", !schoolYearWithin30Days("2027-01-15", "2026-12-15"));
check("امبارح مش «جاي»", !schoolYearWithin30Days("2026-12-14", "2026-12-15"));

check("الحد الفاضي ١٥", dailyMessageLimit(undefined) === 15);
check("الحد بيتقص عند ١٠٠", dailyMessageLimit("500") === 100);
check("الحد الأقل ١", dailyMessageLimit("0") === 1);

const missing: CountResult = {
  count: null,
  error: { code: "PGRST205", message: "Could not find the table in the schema cache" },
};
check("جدول ناقص على استعلام اختياري يبقى null", interpretCount(missing, true) === null);
check("عمود ناقص كود 42703 يبقى null", interpretCount({
  count: null,
  error: { code: "42703", message: "column does not exist" },
}, true) === null);
check("عمود ناقص في الكاش PGRST204 يبقى null", missingSchema({ code: "PGRST204", message: "" }));

let threw = false;
try {
  interpretCount({ count: null, error: { code: "XX000", message: "boom" } }, true);
} catch (error) {
  threw = error instanceof OpsSummaryError;
}
check("خطأ مش نقص سكيمة يوقف التقرير", threw);

threw = false;
try {
  interpretCount({ count: null, error: { code: "PGRST205", message: "missing" } }, false);
} catch (error) {
  threw = error instanceof OpsSummaryError;
}
check("نقص سكيمة على عدّ مطلوب يوقف التقرير", threw);

check(
  "تاريخ السنة معروف وفاضي",
  JSON.stringify(interpretSchoolYear({ data: { school_year_ends_on: null }, error: null })) ===
    JSON.stringify({ known: true, date: null }),
);
check(
  "عمود السنة مش موجود",
  JSON.stringify(interpretSchoolYear({
    data: null,
    error: { code: "PGRST204", message: "schema cache" },
  })) === JSON.stringify({ known: false, date: null }),
);

const today = "2026-12-15";
check(
  "من غير عمود ولا جدول الانتهاء null",
  accessExpiringCount({
    schoolYearKnown: false,
    schoolYearEndsOn: null,
    fullAccessActive: 9,
    packageExpiring: null,
    todayCairo: today,
  }) === null,
);
check(
  "السنة جوه ٣٠ يوم تعدّ أصحاب الصلاحية الشاملة",
  accessExpiringCount({
    schoolYearKnown: true,
    schoolYearEndsOn: "2027-01-10",
    fullAccessActive: 4,
    packageExpiring: 1,
    todayCairo: today,
  }) === 5,
);
check(
  "السنة بعيدة والصفوف المنتهية لوحدها",
  accessExpiringCount({
    schoolYearKnown: true,
    schoolYearEndsOn: "2027-06-30",
    fullAccessActive: 4,
    packageExpiring: 2,
    todayCairo: today,
  }) === 2,
);
check(
  "التاريخ فاضي يعني محدش هيتقفل لوحده",
  accessExpiringCount({
    schoolYearKnown: true,
    schoolYearEndsOn: null,
    fullAccessActive: 4,
    packageExpiring: null,
    todayCairo: today,
  }) === 0,
);

const limitDays = ["2026-12-14", "2026-12-15"];
const hit = studentsAtDailyLimit(
  [
    { student: "s-one", at: "2026-12-15T08:00:00.000Z" },
    { student: "s-one", at: "2026-12-15T09:00:00.000Z" },
    { student: "s-two", at: "2026-12-15T08:00:00.000Z" },
    { student: "s-one", at: "2026-12-01T08:00:00.000Z" },
    { student: "s-one", at: "2026-12-01T09:00:00.000Z" },
  ],
  2,
  limitDays,
);
check("طالب واحد بس عدّى الحد جوه الأيام", hit === 1);

const empty: CountResult = { count: 0, error: null };
const counts = new Map<string, number>([
  ["total", 12],
  ["ar", 8],
  ["en", 4],
  ["new", 2],
  ["pending", 3],
  ["blocked", 1],
  ["full", 5],
  ["submitted", 6],
  ["waiting", 2],
]);

function okCount(name: string): Promise<CountResult> {
  return Promise.resolve({ count: counts.get(name) ?? 0, error: null });
}

const planted = "student-should-not-leak";
const db: OpsDb = {
  countProfiles(filter) {
    if (filter.kind === "total") return okCount("total");
    if (filter.kind === "track") return okCount(filter.track);
    if (filter.kind === "new") return okCount("new");
    if (filter.kind === "pending") return okCount("pending");
    if (filter.kind === "blocked") return okCount("blocked");
    return okCount("full");
  },
  countAttempts(filter) {
    return okCount(filter.kind === "waiting" ? "waiting" : "submitted");
  },
  readSchoolYear(): Promise<SchoolYearResult> {
    return Promise.resolve({
      data: null,
      error: { code: "PGRST204", message: "schema cache" },
    });
  },
  countPackagesGrantedSince: () => Promise.resolve(missing),
  countPackagesExpiring: () => Promise.resolve(missing),
  countStudyMessagesSince: () => Promise.resolve(missing),
  listUserStudyMessages: () => Promise.resolve({ rows: [], error: missing.error }),
  listAiUnreviewed: () => Promise.resolve({ rows: [], error: missing.error } satisfies ListResult),
};

async function main() {
const summary = await loadOpsSummary(db, noon, undefined);
const body = JSON.stringify(summary);
check("الملخص من غير الجداول الجديدة أعداده موجودة والباقي null",
  summary.students.total === 12 &&
    summary.students.by_track.ar === 8 &&
    summary.students.by_track.en === 4 &&
    summary.students.new_last_7_days === 2 &&
    summary.students.pending === 3 &&
    summary.students.blocked === 1 &&
    summary.students.activated_last_7_days === null &&
    summary.students.access_expiring_30_days === null &&
    summary.school_year_ends_on === null &&
    summary.exams.submitted_last_7_days === 6 &&
    summary.essays.waiting_for_grading === 2 &&
    summary.essays.ai_graded_unreviewed === null &&
    summary.study_assistant.messages_last_7_days === null &&
    summary.study_assistant.students_at_daily_limit === null &&
    summary.server_time === noon.toISOString(),
);
check("الرد ما فيهوش المعرّف المزروع", !body.includes(planted));

const present: OpsDb = {
  ...db,
  readSchoolYear: () => Promise.resolve({
    data: { school_year_ends_on: "2027-01-10" },
    error: null,
  }),
  countPackagesGrantedSince: () => Promise.resolve({ count: 3, error: null }),
  countPackagesExpiring: () => Promise.resolve({ count: 1, error: null }),
  countStudyMessagesSince: () => Promise.resolve({ count: 4, error: null }),
  async listUserStudyMessages() {
    return {
      rows: [
        { student_id: planted, created_at: "2026-12-15T08:00:00.000Z" },
        { student_id: planted, created_at: "2026-12-15T09:00:00.000Z" },
        { student_id: "other-student", created_at: "2026-12-15T08:00:00.000Z" },
      ],
      error: null,
    };
  },
  async listAiUnreviewed() {
    return {
      rows: [
        { attempt_id: "attempt-a" },
        { attempt_id: "attempt-a" },
        { attempt_id: "attempt-b" },
      ],
      error: null,
    };
  },
};

const full = await loadOpsSummary(present, noon, "2");
const fullBody = JSON.stringify(full);
check(
  "بعد الجداول: التفعيل والانتهاء والمساعد والمراجعة أرقام",
  full.school_year_ends_on === "2027-01-10" &&
    full.students.activated_last_7_days === 3 &&
    full.students.access_expiring_30_days === 6 &&
    full.study_assistant.messages_last_7_days === 4 &&
    full.study_assistant.students_at_daily_limit === 1 &&
    full.essays.ai_graded_unreviewed === 2,
  JSON.stringify({
    year: full.school_year_ends_on,
    activated: full.students.activated_last_7_days,
    expiring: full.students.access_expiring_30_days,
    messages: full.study_assistant.messages_last_7_days,
    limited: full.study_assistant.students_at_daily_limit,
    ai: full.essays.ai_graded_unreviewed,
  }),
);
check("حتى الملخص الكامل ما يطلّعش معرّف ولا نص رسالة", !fullBody.includes(planted) && !fullBody.includes("attempt-"));

const adapter = readFileSync("src/lib/ops-summary-db.ts", "utf8").replace(/\s*\n\s*/g, " ");
const pattern = /\.from\(\s*"(\w+)"\s*\)\s*\.select\(\s*"([^"]*)"/g;
const found: string[] = [];
let match: RegExpExecArray | null;
while ((match = pattern.exec(adapter))) {
  found.push(`${match[1]} :: ${match[2]}`);
}
const allowedTables = new Set(["profiles", "exam_attempts", "answers", "platform_settings"]);
check(
  "الاستعلامات ما بتسحبش نص رسالة ولا ملاحظة ولا اسم",
  !/select\(\s*"[^"]*(body|feedback|full_name|phone|email|response)/.test(adapter),
);
check(
  "إعادة الحل المتبطلة مش داخلة عدّ التسليم",
  adapter.includes('.is("voided_at", null)'),
);
check(
  "فحص الاستعلامات ما يشوفش جدول اسمه متغير",
  found.length > 0 &&
    found.every((item) => allowedTables.has(item.split(" :: ")[0])) &&
    found.every((item) => !item.includes("grade_source") && !item.includes("school_year") && !item.includes("student_id")),
  found.join(" | "),
);
check("صفر عدّ ناجح يفضل صفر", interpretCount(empty, false) === 0);

console.log(`\n${pass}/${pass + fail}`);
process.exit(fail === 0 ? 0 : 1);
}

main();
