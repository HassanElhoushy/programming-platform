/**
 * تصحيح المقالي سؤال سؤال: سقف التزامن، أمثلة المعايرة،
 * والحفظ الجزئي، وإعادة المحاولة اللي تكمّل الناقص.
 *
 * التشغيل: npx tsx --test scripts/check-essay-grading-batch.ts
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { gradingFailureMessage, GRADING_MAX_TOKENS } from "../src/lib/ai/chat";
import {
  EXAMPLES_PER_QUESTION,
  GRADING_CONCURRENCY,
  gradeAttemptEssays,
  partitionEssays,
  type EssayToPartition,
  type ModelGradeCall,
} from "../src/lib/ai/grade-batch";
import { gradingRetryForcesAll } from "../src/lib/ai/retry";
import type { GradedExample, QuestionToGrade } from "../src/lib/ai/essay-grade";

const EXAM = "exam-1";
const MODEL = "gemini-3.8-flash";

function question(id: string, body: string): QuestionToGrade {
  return {
    questionId: id,
    body,
    maxPoints: 5,
    modelAnswer: "إجابة نموذجية",
    answerText: `${body} — إجابة الطالب طويلة بما يكفي`,
  };
}

function example(questionId: string, answer: string, points: number): GradedExample {
  return {
    questionId,
    examId: EXAM,
    questionBody: `نص ${questionId}`,
    maxPoints: 5,
    modelAnswer: null,
    answerText: answer,
    awardedPoints: points,
    feedback: "ملاحظة المدرّس",
  };
}

function essay(partial: Partial<EssayToPartition> & Pick<EssayToPartition, "questionId">): EssayToPartition {
  return {
    body: `سؤال ${partial.questionId}`,
    maxPoints: 5,
    modelAnswer: null,
    answerText: "إجابة مكتوبة",
    hasImage: false,
    gradedAt: null,
    suggestion: null,
    ...partial,
  };
}

function gradeOf(call: ModelGradeCall, points = 2) {
  return {
    ok: true as const,
    awardedPoints: points,
    feedback: `ملاحظة ${call.question.questionId}`,
    model: MODEL,
  };
}

describe("سؤال لكل نداء", () => {
  it("ينادي سؤال سؤال بسقف اتنين، ومثالين كحد أقصى لكل سؤال", async () => {
    const questions = ["q1", "q2", "q3", "q4"].map((id) => question(id, `اشرح ${id} بالتفصيل`));
    const pool = questions.flatMap((item) => [
      example(item.questionId, `أول مثال ${item.questionId}`, 4),
      example(item.questionId, `تاني مثال ${item.questionId}`, 3),
      example(item.questionId, `تالت مثال ${item.questionId}`, 1),
    ]);
    const calls: ModelGradeCall[] = [];
    const deadlines: number[] = [];
    let active = 0;
    let maxActive = 0;
    let savedWhileOtherInFlight = false;
    const saved: string[] = [];
    const deadline = 50_000;

    const result = await gradeAttemptEssays({
      examId: EXAM,
      track: "ar",
      needsModel: questions,
      pool,
      ready: [],
      defaultModel: MODEL,
      publishRequested: true,
      deadline,
      now: () => 0,
      gradeOne: async (call, sharedDeadline) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        calls.push(call);
        deadlines.push(sharedDeadline);
        const wait = call.question.questionId === "q1" ? 20 : 80;
        await new Promise((resolve) => setTimeout(resolve, wait));
        active -= 1;
        return gradeOf(call);
      },
      saveOne: async (grade) => {
        if (active > 0) savedWhileOtherInFlight = true;
        saved.push(grade.questionId);
        return null;
      },
      saveMany: async () => null,
      publish: async () => null,
    });

    assert.equal(EXAMPLES_PER_QUESTION, 2);
    assert.equal(GRADING_CONCURRENCY, 2);
    assert.equal(maxActive, 2);
    assert.equal(calls.length, 4);
    assert.equal(savedWhileOtherInFlight, true);
    assert.deepEqual(deadlines, [deadline, deadline, deadline, deadline]);
    assert.ok(GRADING_MAX_TOKENS >= 2048 && GRADING_MAX_TOKENS <= 8192);

    let attached = 0;
    for (const call of calls) {
      assert.equal(call.examples.length, 2);
      assert.ok(call.examples.every((item) => item.questionId === call.question.questionId));
      assert.deepEqual(
        call.examples.map((item) => item.answerText),
        [`أول مثال ${call.question.questionId}`, `تاني مثال ${call.question.questionId}`],
      );
      const user = call.messages.find((message) => message.role === "user")?.content ?? "";
      const ids = [...user.matchAll(/^question_id: (\S+)/gm)].map((match) => match[1]);
      assert.deepEqual(ids, [call.question.questionId]);
      attached += call.examples.length;
    }
    assert.equal(attached, 8);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.published, true);
    assert.deepEqual(saved.sort(), ["q1", "q2", "q3", "q4"]);
  });

  it("المهلة المشتركة تقفل اللي لسه ما بدأش لما الوقت يخلص", async () => {
    const questions = ["q1", "q2", "q3", "q4"].map((id) => question(id, `سؤال ${id}`));
    let now = 0;
    const deadline = 50_000;
    const started: string[] = [];
    const saved: string[] = [];
    let published = false;

    const result = await gradeAttemptEssays({
      examId: EXAM,
      track: "ar",
      needsModel: questions,
      pool: [],
      ready: [],
      defaultModel: MODEL,
      publishRequested: true,
      deadline,
      now: () => now,
      gradeOne: async (call) => {
        started.push(call.question.questionId);
        if (started.length >= 2) now = deadline;
        return gradeOf(call, 1);
      },
      saveOne: async (grade) => {
        saved.push(grade.questionId);
        return null;
      },
      saveMany: async () => null,
      publish: async () => {
        published = true;
        return null;
      },
    });

    assert.equal(started.length, 2);
    assert.equal(saved.length, 2);
    assert.equal(published, false);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "timeout");
      assert.match(result.error, /الطلب اتأخر واتقفل/);
      assert.match(result.error, /الاقتراحات اللي خلصت اتحفظت/);
      assert.match(result.error, /الأسئلة الباقية/);
      assert.deepEqual(
        result.saved.map((grade) => grade.questionId).sort(),
        saved.sort(),
      );
    }
  });
});

describe("نجاح جزئي", () => {
  it("يحفظ اللي خلص وما ينشرش المحاولة الناقصة", async () => {
    const questions = ["q1", "q2", "q3", "q4"].map((id) => question(id, `سؤال ${id}`));
    const ready = [{ questionId: "empty", awardedPoints: 0, feedback: "الإجابة فاضية." }];
    const saved: string[] = [];
    const readySaves: string[][] = [];
    let published = false;
    const timeout = gradingFailureMessage({ reason: "timeout", status: null });

    const result = await gradeAttemptEssays({
      examId: EXAM,
      track: "ar",
      needsModel: questions,
      pool: [],
      ready,
      defaultModel: MODEL,
      publishRequested: true,
      deadline: 50_000,
      now: () => 0,
      gradeOne: async (call) => {
        if (call.question.questionId === "q3") return { error: timeout, reason: "timeout" };
        return gradeOf(call, 9);
      },
      saveOne: async (grade) => {
        saved.push(grade.questionId);
        assert.equal(grade.awardedPoints <= 5, true);
        return null;
      },
      saveMany: async (grades) => {
        readySaves.push(grades.map((grade) => grade.questionId));
        return null;
      },
      publish: async () => {
        published = true;
        return null;
      },
    });

    assert.deepEqual(saved.sort(), ["q1", "q2", "q4"]);
    assert.deepEqual(readySaves, [["empty"]]);
    assert.equal(published, false);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "timeout");
      assert.match(result.error, /الطلب اتأخر واتقفل/);
      assert.match(result.error, /اتحفظت/);
      assert.match(result.error, /السؤال الباقي/);
      assert.deepEqual(
        result.saved.map((grade) => grade.questionId).sort(),
        ["empty", "q1", "q2", "q4"],
      );
    }
  });

  it("لو كل الأسئلة فشلت من غير ما حاجة تتحفظ، الرسالة تفضل سبب الفشل بس", async () => {
    const rate = gradingFailureMessage({ reason: "rate_limit", status: 429 });
    let published = false;
    const result = await gradeAttemptEssays({
      examId: EXAM,
      track: "ar",
      needsModel: [question("q1", "سؤال")],
      pool: [],
      ready: [],
      defaultModel: MODEL,
      publishRequested: true,
      deadline: 50_000,
      now: () => 0,
      gradeOne: async () => ({ error: rate, reason: "rate_limit" }),
      saveOne: async () => null,
      saveMany: async () => null,
      publish: async () => {
        published = true;
        return null;
      },
    });

    assert.equal(published, false);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "rate_limit");
      assert.match(result.error, /429/);
      assert.equal(result.error.includes("اتحفظت"), false);
      assert.deepEqual(result.saved, []);
    }
  });
});

describe("إعادة الاقتراح", () => {
  const partialEssays = [
    essay({
      questionId: "q1",
      suggestion: { awardedPoints: 3, feedback: "كويس" },
    }),
    essay({
      questionId: "q2",
      suggestion: { awardedPoints: 1, feedback: "ناقص" },
    }),
    essay({ questionId: "q3" }),
    essay({ questionId: "q4" }),
    essay({ questionId: "photo", answerText: "", hasImage: true }),
    essay({ questionId: "done", gradedAt: "2026-01-01T00:00:00Z", suggestion: null }),
  ];

  it("الاقتراح الناقص يكمّل الأسئلة اللي مالهاش اقتراح وما يعيدش المحفوظ", () => {
    const force = gradingRetryForcesAll([
      { alreadyGraded: false, imageOnly: false, hasSuggestion: true },
      { alreadyGraded: false, imageOnly: false, hasSuggestion: true },
      { alreadyGraded: false, imageOnly: false, hasSuggestion: false },
      { alreadyGraded: false, imageOnly: false, hasSuggestion: false },
      { alreadyGraded: false, imageOnly: true, hasSuggestion: false },
      { alreadyGraded: true, imageOnly: false, hasSuggestion: false },
    ]);
    assert.equal(force, false);
    const parts = partitionEssays(partialEssays, force, "ar");
    assert.deepEqual(
      parts.needsModel.map((item) => item.questionId),
      ["q3", "q4"],
    );
    assert.deepEqual(
      parts.ready.map((item) => item.questionId),
      ["q1", "q2"],
    );
    assert.deepEqual(
      parts.skipped.map((item) => item.reason),
      ["image", "graded"],
    );
  });

  it("لو كل الأسئلة المنتظرة ليها اقتراح، الإعادة تعيدهم كلهم", () => {
    const complete = partialEssays.filter((item) => item.questionId === "q1" || item.questionId === "q2");
    const force = gradingRetryForcesAll([
      { alreadyGraded: false, imageOnly: false, hasSuggestion: true },
      { alreadyGraded: false, imageOnly: false, hasSuggestion: true },
    ]);
    assert.equal(force, true);
    const parts = partitionEssays(complete, force, "ar");
    assert.deepEqual(
      parts.needsModel.map((item) => item.questionId),
      ["q1", "q2"],
    );
    assert.deepEqual(parts.ready, []);
  });

  it("الزرار والسيرفر موصولين بالقرار ده", () => {
    const form = readFileSync("src/app/admin/grading/[attemptId]/grading-form.tsx", "utf8");
    const page = readFileSync("src/app/admin/grading/[attemptId]/page.tsx", "utf8");
    const run = readFileSync("src/lib/ai/run.ts", "utf8");
    const action = readFileSync("src/app/actions/ai-grading.ts", "utf8");

    assert.match(form, /gradingRetryForcesAll\(/);
    assert.equal(form.includes("retry(true)"), false);
    assert.match(form, /result\.saved/);
    assert.match(form, /prepareAttemptAction\(attemptId, force\)/);
    assert.match(run, /partitionEssays\(essays, opts\.force, track\)/);
    assert.match(run, /needsModel: parts\.needsModel/);
    assert.match(run, /gradeAttemptEssays\(/);
    assert.match(run, /Date\.now\(\) \+ GRADING_CALL_TIMEOUT_MS/);
    assert.equal(run.includes("buildGradingMessages"), false);
    assert.match(action, /prepareAttempt\(attemptId, \{ force, publish: "from-setting" \}\)/);
    assert.equal(page.includes("prepareAttempt"), false);
  });

  it("فتح صفحة التسليم يقرأ الاقتراح المحفوظ وما يشغّلش الموديل", () => {
    const page = readFileSync("src/app/admin/grading/[attemptId]/page.tsx", "utf8");
    const queue = readFileSync("src/app/admin/grading/page.tsx", "utf8");
    const form = readFileSync("src/app/admin/grading/[attemptId]/grading-form.tsx", "utf8");
    const exam = readFileSync("src/app/actions/exam.ts", "utf8");

    assert.equal(page.includes("prepareAttempt"), false);
    assert.match(page, /from\("ai_grade_suggestions"\)/);
    assert.match(page, /suggestionsRes\.error/);
    assert.match(page, /Promise\.all\(/);
    assert.equal(queue.includes("prepareAttempt"), false);
    assert.match(queue, /from\("ai_grade_suggestions"\)/);
    assert.match(form, /اقترح الدرجات/);
    assert.match(form, /صحّح وابعت الدرجة/);
    assert.match(form, /aria-busy=\{preparing\}/);
    assert.match(form, /prepareAttemptAction\(attemptId, force\)/);
    assert.match(exam, /autoGradeSubmittedAttempt\(/);
    assert.match(exam, /after\(\(\) => job\)/);
  });
});
