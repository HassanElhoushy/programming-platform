/**
 * عدّ بنك الأسئلة من غير قصّ الألف صف.
 *
 * الصفحة كانت بتجمع الصفوف في الذاكرة. الدالة في
 * supabase/sql/41_perf_optimizations.sql ترجع نفس الأرقام في jsonb واحد.
 * لو الدالة مش موجودة لسه، الصفحة ترجع لجلب الصفحات. التحويل هنا هو
 * اللي بيحافظ إن «لسه» = الكل − اللي اتحل، حتى لو العدّ عدّى الألف.
 */

export interface RpcErrorLike {
  code?: string;
  message?: string;
}

export interface BankExamCounts {
  examId: string;
  total: number;
  mastered: number;
  wrong: number;
  unseen: number;
  forgot: number;
  /** الكل − اللي اتحل. غلط + ما اتشافش + أي حالة تانية. */
  todo: number;
}

export interface PracticePoolRow {
  id: string;
  examId: string;
  tier: string | null;
  position: number;
  state: string | null;
  forgot: boolean;
  seenAt: string | null;
}

export interface BoardBank {
  examId: string;
  title: string;
  lessonTitle: string | null;
  lessonPosition: number;
  lessonKind: string;
  chapterPosition: number;
  chapterKind: string;
  total: number;
  mastered: number;
  wrong: number;
  unseen: number;
  forgot: number;
  last: string | null;
}

export interface BoardQuestionRow {
  questionId: string;
  examId: string;
  state: "correct" | "wrong";
  forgot: boolean;
  tries: number;
  updatedAt: string;
  lastResponse: unknown;
  body: string;
  type: string;
  tier: string | null;
  points: number;
  blankCount: number;
}

export interface StudentBankBoard {
  banks: BoardBank[];
  rows: BoardQuestionRow[];
}

interface ProgressInput {
  questionId: string;
  state: string;
  forgot: boolean;
}

interface QuestionInput {
  id: string;
  examId: string;
}

export function isMissingRpc(error: RpcErrorLike | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "PGRST202" || error.code === "42883") return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("could not find the function") ||
    message.includes("schema cache") ||
    (message.includes("function") && message.includes("does not exist"))
  );
}

export function tallyQuestionProgress(
  questions: readonly QuestionInput[],
  progress: readonly ProgressInput[],
): BankExamCounts[] {
  const progressOf = new Map(progress.map((row) => [row.questionId, row]));
  const perExam = new Map<
    string,
    { total: number; mastered: number; wrong: number; unseen: number; forgot: number }
  >();

  for (const question of questions) {
    const entry = perExam.get(question.examId) ?? {
      total: 0,
      mastered: 0,
      wrong: 0,
      unseen: 0,
      forgot: 0,
    };
    entry.total += 1;
    const row = progressOf.get(question.id);
    if (row?.state === "correct") {
      entry.mastered += 1;
      if (row.forgot) entry.forgot += 1;
    } else if (row?.state === "wrong") {
      entry.wrong += 1;
    } else if (!row) {
      entry.unseen += 1;
    }
    perExam.set(question.examId, entry);
  }

  return [...perExam.entries()].map(([examId, entry]) => finishCounts(examId, entry));
}

export function parseBankSummary(payload: unknown): BankExamCounts[] | null {
  const value = asJson(payload);
  if (!Array.isArray(value)) return null;
  const counts: BankExamCounts[] = [];
  for (const row of value) {
    if (!isRecord(row)) return null;
    const examId = asId(row.exam_id);
    const total = asCount(row.total);
    const mastered = asCount(row.mastered);
    const wrong = asCount(row.wrong);
    const unseen = asCount(row.unseen);
    const forgot = asCount(row.forgot);
    if (
      !examId ||
      total === null ||
      mastered === null ||
      wrong === null ||
      unseen === null ||
      forgot === null
    ) {
      return null;
    }
    counts.push(finishCounts(examId, { total, mastered, wrong, unseen, forgot }));
  }
  return counts;
}

export function sumBankCounts(rows: readonly BankExamCounts[]): BankExamCounts {
  return finishCounts(
    "",
    rows.reduce(
      (sum, row) => ({
        total: sum.total + row.total,
        mastered: sum.mastered + row.mastered,
        wrong: sum.wrong + row.wrong,
        unseen: sum.unseen + row.unseen,
        forgot: sum.forgot + row.forgot,
      }),
      { total: 0, mastered: 0, wrong: 0, unseen: 0, forgot: 0 },
    ),
  );
}

export function countsByExam(rows: readonly BankExamCounts[]): Map<string, BankExamCounts> {
  return new Map(rows.map((row) => [row.examId, row]));
}

export function parsePracticePool(payload: unknown): PracticePoolRow[] | null {
  const value = asJson(payload);
  if (!Array.isArray(value)) return null;
  const rows: PracticePoolRow[] = [];
  for (const row of value) {
    if (!isRecord(row)) return null;
    const id = asId(row.id);
    const examId = asId(row.exam_id);
    const position = asCount(row.position);
    if (!id || !examId || position === null) return null;
    const tier = row.tier;
    const state = row.state;
    const seenAt = row.updated_at;
    if (tier !== null && typeof tier !== "string") return null;
    if (state !== null && typeof state !== "string") return null;
    if (seenAt !== null && typeof seenAt !== "string") return null;
    rows.push({
      id,
      examId,
      tier,
      position,
      state,
      forgot: row.forgot === true,
      seenAt,
    });
  }
  return rows;
}

export function parseStudentBankBoard(payload: unknown): StudentBankBoard | null {
  const value = asJson(payload);
  if (!isRecord(value) || !Array.isArray(value.banks) || !Array.isArray(value.rows)) return null;

  const banks: BoardBank[] = [];
  for (const row of value.banks) {
    const bank = parseBoardBank(row);
    if (!bank) return null;
    banks.push(bank);
  }

  const rows: BoardQuestionRow[] = [];
  for (const row of value.rows) {
    const question = parseBoardQuestion(row);
    if (!question) return null;
    rows.push(question);
  }

  return { banks, rows };
}

export interface BoardProgressRow {
  question_id: string;
  state: "correct" | "wrong";
  forgot: boolean;
  tries: number;
  updated_at: string;
  last_response: unknown;
  questions: {
    body: string;
    type: string;
    tier: string | null;
    points: number;
    blank_count: number;
    exam_id: string;
    exams: {
      id: string;
      title: string;
      kind: "bank";
      lessons: {
        title: string;
        position: number;
        kind: string;
        chapters: { position: number; kind: string } | null;
      } | null;
    };
  };
}

/** نفس شكل الصف اللي كانت صفحة المدرّس بتبنيه من الاستعلام المتداخل. */
export function boardToProgressRows(board: StudentBankBoard): BoardProgressRow[] {
  const banks = new Map(board.banks.map((bank) => [bank.examId, bank]));
  return board.rows.map((row) => {
    const bank = banks.get(row.examId);
    return {
      question_id: row.questionId,
      state: row.state,
      forgot: row.forgot,
      tries: row.tries,
      updated_at: row.updatedAt,
      last_response: row.lastResponse,
      questions: {
        body: row.body,
        type: row.type,
        tier: row.tier,
        points: row.points,
        blank_count: row.blankCount,
        exam_id: row.examId,
        exams: {
          id: row.examId,
          title: bank?.title ?? "",
          kind: "bank",
          lessons: bank
            ? {
                title: bank.lessonTitle ?? bank.title,
                position: bank.lessonPosition,
                kind: bank.lessonKind,
                chapters: {
                  position: bank.chapterPosition,
                  kind: bank.chapterKind,
                },
              }
            : null,
        },
      },
    };
  });
}

export async function resolveBankSummary(input: {
  data: unknown;
  error: RpcErrorLike | null;
  legacy: () => Promise<{ counts: BankExamCounts[]; error: RpcErrorLike | null }>;
}): Promise<{ counts: BankExamCounts[] | null; error: RpcErrorLike | null; source: "rpc" | "legacy" }> {
  if (input.error && !isMissingRpc(input.error)) {
    return { counts: null, error: input.error, source: "rpc" };
  }
  if (!input.error) {
    const parsed = parseBankSummary(input.data);
    if (parsed) return { counts: parsed, error: null, source: "rpc" };
  }
  const legacy = await input.legacy();
  return { counts: legacy.error ? null : legacy.counts, error: legacy.error, source: "legacy" };
}

export async function resolvePracticePool(input: {
  data: unknown;
  error: RpcErrorLike | null;
  legacy: () => Promise<{ rows: PracticePoolRow[]; error: RpcErrorLike | null }>;
}): Promise<{ rows: PracticePoolRow[] | null; error: RpcErrorLike | null; source: "rpc" | "legacy" }> {
  if (input.error && !isMissingRpc(input.error)) {
    return { rows: null, error: input.error, source: "rpc" };
  }
  if (!input.error) {
    const parsed = parsePracticePool(input.data);
    if (parsed) return { rows: parsed, error: null, source: "rpc" };
  }
  const legacy = await input.legacy();
  return { rows: legacy.error ? null : legacy.rows, error: legacy.error, source: "legacy" };
}

function finishCounts(
  examId: string,
  entry: { total: number; mastered: number; wrong: number; unseen: number; forgot: number },
): BankExamCounts {
  return {
    examId,
    total: entry.total,
    mastered: entry.mastered,
    wrong: entry.wrong,
    unseen: entry.unseen,
    forgot: entry.forgot,
    todo: Math.max(0, entry.total - entry.mastered),
  };
}

function parseBoardBank(value: unknown): BoardBank | null {
  if (!isRecord(value)) return null;
  const examId = asId(value.exam_id);
  const title = typeof value.title === "string" ? value.title : null;
  const lessonKind = typeof value.lesson_kind === "string" ? value.lesson_kind : null;
  const chapterKind = typeof value.chapter_kind === "string" ? value.chapter_kind : null;
  const lessonPosition = asCount(value.lesson_position);
  const chapterPosition = asCount(value.chapter_position);
  const total = asCount(value.total);
  const mastered = asCount(value.mastered);
  const wrong = asCount(value.wrong);
  const unseen = asCount(value.unseen);
  const forgot = asCount(value.forgot);
  const lessonTitle = value.lesson_title;
  const last = value.last;
  if (
    !examId ||
    title === null ||
    !lessonKind ||
    !chapterKind ||
    lessonPosition === null ||
    chapterPosition === null ||
    total === null ||
    mastered === null ||
    wrong === null ||
    unseen === null ||
    forgot === null
  ) {
    return null;
  }
  if (lessonTitle !== null && typeof lessonTitle !== "string") return null;
  if (last !== null && typeof last !== "string") return null;
  return {
    examId,
    title,
    lessonTitle,
    lessonPosition,
    lessonKind,
    chapterPosition,
    chapterKind,
    total,
    mastered,
    wrong,
    unseen,
    forgot,
    last,
  };
}

function parseBoardQuestion(value: unknown): BoardQuestionRow | null {
  if (!isRecord(value)) return null;
  const questionId = asId(value.question_id);
  const examId = asId(value.exam_id);
  const state = value.state === "correct" || value.state === "wrong" ? value.state : null;
  const tries = asCount(value.tries);
  const points = asNumber(value.points);
  const blankCount = asCount(value.blank_count);
  const updatedAt = typeof value.updated_at === "string" && value.updated_at ? value.updated_at : null;
  const body = typeof value.body === "string" ? value.body : null;
  const type = typeof value.type === "string" && value.type ? value.type : null;
  const tier = value.tier;
  if (
    !questionId ||
    !examId ||
    !state ||
    tries === null ||
    points === null ||
    blankCount === null ||
    !updatedAt ||
    body === null ||
    !type
  ) {
    return null;
  }
  if (tier !== null && typeof tier !== "string") return null;
  return {
    questionId,
    examId,
    state,
    forgot: value.forgot === true,
    tries,
    updatedAt,
    lastResponse: value.last_response ?? null,
    body,
    type,
    tier,
    points,
    blankCount,
  };
}

function asJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asId(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function asCount(value: unknown): number | null {
  const number = asNumber(value);
  if (number === null || !Number.isInteger(number)) return null;
  return number;
}

function asNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return value;
}
