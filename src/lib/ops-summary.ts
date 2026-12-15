import { createHash, timingSafeEqual } from "node:crypto";

/**
 * تقرير تشغيل أسبوعي. أعداد فقط، من غير أسماء ولا إيميلات ولا موبايلات
 * ولا معرّفات. المقارنة هنا بوقت ثابت عشان طول التوكن ما يتسرّبش من زمن الرد.
 */

const HEADER_MAX = 200;
const DAY_MS = 24 * 60 * 60 * 1000;
const CAIRO = "Africa/Cairo";

export class OpsSummaryError extends Error {
  constructor() {
    super("ops summary query failed");
  }
}

export type QueryError = { code?: string; message?: string };

export type CountResult = {
  count: number | null;
  error: QueryError | null;
};

export type ListResult = {
  rows: Record<string, unknown>[];
  error: QueryError | null;
};

export type SchoolYearResult = {
  data: unknown;
  error: QueryError | null;
};

export type ProfileFilter =
  | { kind: "total" }
  | { kind: "track"; track: "ar" | "en" }
  | { kind: "new"; sinceIso: string }
  | { kind: "pending" }
  | { kind: "blocked" }
  | { kind: "full_access_active" };

export type AttemptFilter =
  | { kind: "submitted_since"; sinceIso: string }
  | { kind: "waiting" };

/**
 * الاستعلامات اللي بتحتاج جدول أو عمود لسه مش على main بترجع null
 * لما القاعدة تقول إن العمود مش موجود. أي خطأ تاني يوقف التقرير،
 * عشان صفر كاذب ما يبانش كأن مفيش طلبة.
 */
export interface OpsDb {
  countProfiles(filter: ProfileFilter): Promise<CountResult>;
  countAttempts(filter: AttemptFilter): Promise<CountResult>;
  readSchoolYear(): Promise<SchoolYearResult>;
  countPackagesGrantedSince(sinceIso: string): Promise<CountResult>;
  countPackagesExpiring(nowIso: string, untilIso: string): Promise<CountResult>;
  countStudyMessagesSince(sinceIso: string): Promise<CountResult>;
  listUserStudyMessages(sinceIso: string, page: number, pageSize: number): Promise<ListResult>;
  listAiUnreviewed(page: number, pageSize: number): Promise<ListResult>;
}

export type OpsSummary = {
  server_time: string;
  school_year_ends_on: string | null;
  students: {
    total: number;
    by_track: { ar: number; en: number };
    new_last_7_days: number;
    pending: number;
    activated_last_7_days: number | null;
    blocked: number;
    access_expiring_30_days: number | null;
  };
  exams: {
    submitted_last_7_days: number;
  };
  essays: {
    waiting_for_grading: number;
    ai_graded_unreviewed: number | null;
  };
  study_assistant: {
    messages_last_7_days: number | null;
    students_at_daily_limit: number | null;
  };
};

export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer ([^\s]+)$/i.exec(header);
  return match ? match[1] : null;
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** وقت ثابت مهما اختلف طول النص. === كانت هتختلف مع أول حرف مختلف. */
export function tokensMatch(provided: string, expected: string): boolean {
  return timingSafeEqual(digest(provided), digest(expected));
}

/**
 * التوكن من الهيدر بس. أي query string يرفض الطلب حتى لو الهيدر صح،
 * عشان السر ما يتمشيش في الرابط ولا يتسجل كطلب ناجح.
 * لو المتغير فاضي، النتيجة زي التوكن الغلط: رفض، من غير ما نقول ليه.
 */
export function allowOpsSummary(input: {
  authorization: string | null;
  search: string;
  token: string | undefined;
}): boolean {
  const header = input.authorization ?? "";
  const provided = header.length > HEADER_MAX ? "" : (bearerToken(header) ?? "");
  const expected = input.token ?? "";
  const matches = tokensMatch(provided, expected || "ops-summary-unset");
  if (input.search !== "") return false;
  return expected !== "" && matches;
}

export function missingSchema(error: QueryError): boolean {
  const code = error.code ?? "";
  if (code === "PGRST204" || code === "PGRST205" || code === "42P01" || code === "42703") {
    return true;
  }
  const message = error.message ?? "";
  return message.includes("schema cache") || message.includes("does not exist");
}

export function interpretCount(result: CountResult, optional: boolean): number | null {
  if (result.error) {
    if (optional && missingSchema(result.error)) return null;
    throw new OpsSummaryError();
  }
  if (result.count === null) throw new OpsSummaryError();
  return result.count;
}

export function cairoDate(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CAIRO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

export function addCalendarDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

/** من الأقدم للأحدث، شامل النهاردة بتوقيت القاهرة. */
export function lastCairoDays(now: Date, count: number): string[] {
  const today = cairoDate(now);
  const days: string[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    days.push(addCalendarDays(today, -offset));
  }
  return days;
}

/** منتصف ليل القاهرة ليوم YYYY-MM-DD، كوقت UTC. */
export function cairoMidnightIso(isoDate: string): string {
  const probe = new Date(`${isoDate}T00:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(probe);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(
    pick("year"),
    pick("month") - 1,
    pick("day"),
    pick("hour"),
    pick("minute"),
    pick("second"),
  );
  const offsetMs = asUtc - probe.getTime();
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day) - offsetMs).toISOString();
}

export function schoolYearWithin30Days(endsOn: string, todayCairo: string): boolean {
  return endsOn >= todayCairo && endsOn <= addCalendarDays(todayCairo, 30);
}

function asDate(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 10) return null;
  const date = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

export function interpretSchoolYear(result: SchoolYearResult): {
  known: boolean;
  date: string | null;
} {
  if (result.error) {
    if (missingSchema(result.error)) return { known: false, date: null };
    throw new OpsSummaryError();
  }
  if (!result.data || typeof result.data !== "object") return { known: true, date: null };
  const value = (result.data as Record<string, unknown>).school_year_ends_on;
  return { known: true, date: asDate(value) };
}

/**
 * انتهاء الباقة الأساسية تاريخ واحد للكل. expires_at على الصف فاضي
 * للأساسية، فلو اتملأ لباقة لاحقة نعدّه لوحده. الاتنين مش موجودين على
 * main، فالنتيجة null لحد ما العمود أو الجدول يظهر.
 */
export function accessExpiringCount(input: {
  schoolYearKnown: boolean;
  schoolYearEndsOn: string | null;
  fullAccessActive: number;
  packageExpiring: number | null;
  todayCairo: string;
}): number | null {
  if (!input.schoolYearKnown && input.packageExpiring === null) return null;
  let total = 0;
  if (
    input.schoolYearKnown &&
    input.schoolYearEndsOn !== null &&
    schoolYearWithin30Days(input.schoolYearEndsOn, input.todayCairo)
  ) {
    total += input.fullAccessActive;
  }
  if (input.packageExpiring !== null) total += input.packageExpiring;
  return total;
}

/** نفس سقف الدالة في قاعدة البيانات: فاضي يعني ١٥، ومن ١ لـ ١٠٠. */
export function dailyMessageLimit(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return 15;
  const value = Number(raw);
  if (!Number.isFinite(value)) return 15;
  return Math.min(100, Math.max(1, Math.trunc(value)));
}

export type StudyMessage = { student: string; at: string };

/**
 * طالب عدّى الحد في أي يوم قاهري من الأيام دي. المعرّف بيتستخدم
 * للتجميع جوه الدالة وبس، واللي بيرجع رقم.
 */
export function studentsAtDailyLimit(
  messages: StudyMessage[],
  limit: number,
  days: readonly string[],
): number {
  const allowed = new Set(days);
  const perDay = new Map<string, number>();
  for (const message of messages) {
    const day = cairoDate(new Date(message.at));
    if (!allowed.has(day)) continue;
    const key = `${day}\n${message.student}`;
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const students = new Set<string>();
  for (const [key, count] of perDay) {
    if (count >= limit) students.add(key.slice(key.indexOf("\n") + 1));
  }
  return students.size;
}

function distinctAttemptCount(rows: Record<string, unknown>[]): number {
  const ids = new Set<string>();
  for (const row of rows) {
    const id = row.attempt_id;
    if (typeof id === "string") ids.add(id);
  }
  return ids.size;
}

function studyMessages(rows: Record<string, unknown>[]): StudyMessage[] {
  const messages: StudyMessage[] = [];
  for (const row of rows) {
    if (typeof row.student_id === "string" && typeof row.created_at === "string") {
      messages.push({ student: row.student_id, at: row.created_at });
    }
  }
  return messages;
}

async function requiredCount(result: Promise<CountResult>): Promise<number> {
  const value = interpretCount(await result, false);
  if (value === null) throw new OpsSummaryError();
  return value;
}

async function optionalCount(result: Promise<CountResult>): Promise<number | null> {
  return interpretCount(await result, true);
}

const PAGE_SIZE = 1000;
const PAGE_CAP = 20;

async function listAll(
  load: (page: number, pageSize: number) => Promise<ListResult>,
): Promise<Record<string, unknown>[] | null> {
  const rows: Record<string, unknown>[] = [];
  for (let page = 0; page < PAGE_CAP; page += 1) {
    const result = await load(page, PAGE_SIZE);
    if (result.error) {
      if (missingSchema(result.error)) return null;
      throw new OpsSummaryError();
    }
    rows.push(...result.rows);
    if (result.rows.length < PAGE_SIZE) return rows;
  }
  throw new OpsSummaryError();
}

export async function loadOpsSummary(
  db: OpsDb,
  now: Date,
  dailyLimitRaw: string | undefined,
): Promise<OpsSummary> {
  const rollingSince = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const until = new Date(now.getTime() + 30 * DAY_MS).toISOString();
  const nowIso = now.toISOString();
  const days = lastCairoDays(now, 7);
  const cairoSince = cairoMidnightIso(days[0]);

  const [
    total,
    trackAr,
    trackEn,
    fresh,
    pending,
    blocked,
    fullAccess,
    submitted,
    waiting,
    schoolYear,
    activated,
    packageExpiring,
    studyCount,
    aiRows,
  ] = await Promise.all([
    requiredCount(db.countProfiles({ kind: "total" })),
    requiredCount(db.countProfiles({ kind: "track", track: "ar" })),
    requiredCount(db.countProfiles({ kind: "track", track: "en" })),
    requiredCount(db.countProfiles({ kind: "new", sinceIso: rollingSince })),
    requiredCount(db.countProfiles({ kind: "pending" })),
    requiredCount(db.countProfiles({ kind: "blocked" })),
    requiredCount(db.countProfiles({ kind: "full_access_active" })),
    requiredCount(db.countAttempts({ kind: "submitted_since", sinceIso: rollingSince })),
    requiredCount(db.countAttempts({ kind: "waiting" })),
    db.readSchoolYear().then(interpretSchoolYear),
    optionalCount(db.countPackagesGrantedSince(rollingSince)),
    optionalCount(db.countPackagesExpiring(nowIso, until)),
    optionalCount(db.countStudyMessagesSince(rollingSince)),
    listAll((page, pageSize) => db.listAiUnreviewed(page, pageSize)),
  ]);

  let studentsAtLimit: number | null = null;
  if (studyCount !== null) {
    const rows = await listAll((page, pageSize) =>
      db.listUserStudyMessages(cairoSince, page, pageSize),
    );
    if (rows === null) throw new OpsSummaryError();
    studentsAtLimit = studentsAtDailyLimit(
      studyMessages(rows),
      dailyMessageLimit(dailyLimitRaw),
      days,
    );
  }

  return {
    server_time: nowIso,
    school_year_ends_on: schoolYear.known ? schoolYear.date : null,
    students: {
      total,
      by_track: { ar: trackAr, en: trackEn },
      new_last_7_days: fresh,
      pending,
      activated_last_7_days: activated,
      blocked,
      access_expiring_30_days: accessExpiringCount({
        schoolYearKnown: schoolYear.known,
        schoolYearEndsOn: schoolYear.date,
        fullAccessActive: fullAccess,
        packageExpiring,
        todayCairo: days[days.length - 1],
      }),
    },
    exams: {
      submitted_last_7_days: submitted,
    },
    essays: {
      waiting_for_grading: waiting,
      ai_graded_unreviewed: aiRows === null ? null : distinctAttemptCount(aiRows),
    },
    study_assistant: {
      messages_last_7_days: studyCount,
      students_at_daily_limit: studentsAtLimit,
    },
  };
}
