/**
 * عدّ البنك فوق ألف صف، واحتياطي الدالة لو لسه ما اتطبّقتش،
 * وكوكي الجلسة اللي الـ proxy يقدر يتخطى من غيرها.
 *
 * التشغيل: npx tsx --test scripts/check-bank-summary.ts
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  boardToProgressRows,
  countsByExam,
  isMissingRpc,
  parseBankSummary,
  parsePracticePool,
  parseStudentBankBoard,
  resolveBankSummary,
  resolvePracticePool,
  sumBankCounts,
  tallyQuestionProgress,
} from "../src/lib/bank-summary";
import { progressOrigin } from "../src/lib/progress-origin";
import { hasSupabaseAuthCookie } from "../src/lib/supabase/session-cookie";

describe("tallyQuestionProgress", () => {
  it("يعدّ فوق ألف سؤال من غير قص", () => {
    const questions = Array.from({ length: 5046 }, (_, index) => ({
      id: `q-${index}`,
      examId: index < 2523 ? "ar" : "en",
    }));
    const progress = questions.slice(0, 1800).map((question, index) => ({
      questionId: question.id,
      state: index % 4 === 0 ? "wrong" : "correct",
      forgot: index % 4 === 1,
    }));

    const counts = tallyQuestionProgress(questions, progress);
    const total = sumBankCounts(counts);
    assert.equal(total.total, 5046);
    assert.equal(countsByExam(counts).get("ar")?.total, 2523);
    assert.equal(countsByExam(counts).get("en")?.total, 2523);
    assert.equal(total.mastered + total.todo, 5046);
    assert.ok(total.mastered > 1000);
    assert.ok(total.unseen > 1000);
    assert.equal(total.forgot > 0, true);
  });

  it("اللي ما اتحلّش هو الكل ناقص الصح، والنسيان ما ينزّلش الإتقان", () => {
    const counts = tallyQuestionProgress(
      [
        { id: "a", examId: "lesson" },
        { id: "b", examId: "lesson" },
        { id: "c", examId: "lesson" },
        { id: "d", examId: "lesson" },
      ],
      [
        { questionId: "a", state: "correct", forgot: false },
        { questionId: "b", state: "correct", forgot: true },
        { questionId: "c", state: "wrong", forgot: false },
      ],
    );
    assert.deepEqual(counts, [
      {
        examId: "lesson",
        total: 4,
        mastered: 2,
        wrong: 1,
        unseen: 1,
        forgot: 1,
        todo: 2,
      },
    ]);
  });
});

describe("parseBankSummary", () => {
  it("يحفظ 5046 كما هي، ويقبل النص لو جيه متسلسل", () => {
    const parsed = parseBankSummary(
      JSON.stringify([
        { exam_id: "lesson", total: 5046, mastered: 1100, wrong: 40, unseen: 3906, forgot: 7 },
      ]),
    );
    assert.equal(parsed?.[0]?.total, 5046);
    assert.equal(parsed?.[0]?.todo, 3946);
    assert.equal(parsed?.[0]?.forgot, 7);
  });

  it("شكل ناقص يرجّع null عشان الصفحة ترجع للصفحات", () => {
    assert.equal(parseBankSummary([{ exam_id: "lesson", total: 3 }]), null);
    assert.equal(parseBankSummary({ exam_id: "lesson" }), null);
    assert.equal(parseBankSummary(null), null);
  });
});

describe("resolveBankSummary", () => {
  it("الدالة الناقصة تروح للاحتياطي، والخطأ الحقيقي لأ", async () => {
    let legacyCalls = 0;
    const missing = await resolveBankSummary({
      data: null,
      error: { code: "PGRST202", message: "Could not find the function public.get_bank_summary" },
      legacy: async () => {
        legacyCalls += 1;
        return {
          counts: tallyQuestionProgress(
            [{ id: "q", examId: "lesson" }],
            [],
          ),
          error: null,
        };
      },
    });
    assert.equal(missing.source, "legacy");
    assert.equal(missing.counts?.[0]?.total, 1);
    assert.equal(legacyCalls, 1);

    const broken = await resolveBankSummary({
      data: null,
      error: { code: "57014", message: "canceling statement due to statement timeout" },
      legacy: async () => {
        throw new Error("ما ينفعش نكمّل على رقم ناقص");
      },
    });
    assert.equal(broken.source, "rpc");
    assert.equal(broken.counts, null);
    assert.match(broken.error?.message ?? "", /timeout/);
  });

  it("الرد السليم ما يناديش الاحتياطي", async () => {
    const result = await resolveBankSummary({
      data: [{ exam_id: "lesson", total: 1200, mastered: 3, wrong: 2, unseen: 1195, forgot: 0 }],
      error: null,
      legacy: async () => {
        throw new Error("الاحتياطي اتنده من غير داعي");
      },
    });
    assert.equal(result.source, "rpc");
    assert.equal(result.counts?.[0]?.todo, 1197);
  });
});

describe("parsePracticePool", () => {
  it("صف بايظ يرجّع الكل null عشان الترتيب ما ينقصش سؤال", () => {
    assert.equal(
      parsePracticePool([
        { id: "q1", exam_id: "bank", tier: "definition", position: 1, state: null, forgot: false, updated_at: null },
        { id: "q2", exam_id: "bank", position: "تاني" },
      ]),
      null,
    );
  });

  it("يحفظ الحالة والمستوى لترتيب الجلسة", async () => {
    const resolved = await resolvePracticePool({
      data: [
        {
          id: "q1",
          exam_id: "bank",
          tier: "trap",
          position: 4,
          state: "wrong",
          forgot: false,
          updated_at: "2026-01-01T00:00:00Z",
        },
      ],
      error: null,
      legacy: async () => {
        throw new Error("الاحتياطي اتنده من غير داعي");
      },
    });
    assert.equal(resolved.rows?.[0]?.state, "wrong");
    assert.equal(resolved.rows?.[0]?.tier, "trap");
    assert.equal(resolved.rows?.[0]?.position, 4);
  });
});

describe("parseStudentBankBoard", () => {
  it("يبني صف التقدّم وعدّ الدرس من غير ما يقصّ الإجمالي", () => {
    const board = parseStudentBankBoard({
      banks: [
        {
          exam_id: "exam-1",
          title: "بنك",
          lesson_title: "المتغيرات",
          lesson_position: 2,
          lesson_kind: "lesson",
          chapter_position: 1,
          chapter_kind: "chapter",
          total: 1090,
          mastered: 10,
          wrong: 2,
          unseen: 1078,
          forgot: 1,
          last: "2026-02-01T00:00:00Z",
        },
      ],
      rows: [
        {
          question_id: "q1",
          exam_id: "exam-1",
          state: "wrong",
          forgot: false,
          tries: 2,
          updated_at: "2026-02-01T00:00:00Z",
          last_response: { option_ids: ["a"] },
          body: "سؤال",
          type: "mcq_single",
          tier: "application",
          points: 1,
          blank_count: 0,
        },
      ],
    });
    assert.ok(board);
    assert.equal(board.banks[0]?.total, 1090);
    const rows = boardToProgressRows(board);
    assert.equal(rows[0]?.questions.exams.lessons?.title, "المتغيرات");
    assert.equal(rows[0]?.questions.exams.kind, "bank");
    assert.equal(rows[0]?.questions.blank_count, 0);
    assert.deepEqual(rows[0]?.last_response, { option_ids: ["a"] });
  });

  it("يعرف إن الدالة مش موجودة", () => {
    assert.equal(isMissingRpc({ code: "42883", message: "function does not exist" }), true);
    assert.equal(isMissingRpc({ code: "PGRST202", message: "Could not find the function" }), true);
    assert.equal(isMissingRpc({ message: "permission denied" }), false);
    assert.equal(isMissingRpc(null), false);
  });
});

describe("progressOrigin", () => {
  it("الصفحة العربية من اليمين حتى لو حقل البريد ltr، والإنجليزي من الشمال", () => {
    assert.equal(progressOrigin("rtl", "rtl"), "right");
    assert.equal(progressOrigin(null, "rtl"), "right");
    assert.equal(progressOrigin("ltr", "rtl"), "left");
    assert.equal(progressOrigin(undefined, undefined), "right");
  });
});

describe("hasSupabaseAuthCookie", () => {
  it("يتخطى الزائر، وما يتخطاش جلسة متقسمة أو مسار الدخول", () => {
    assert.equal(hasSupabaseAuthCookie([]), false);
    assert.equal(hasSupabaseAuthCookie(["theme", "locale"]), false);
    assert.equal(hasSupabaseAuthCookie(["sb-abc-auth-token"]), true);
    assert.equal(hasSupabaseAuthCookie(["sb-abc-auth-token.0", "sb-abc-auth-token.1"]), true);
    assert.equal(hasSupabaseAuthCookie(["sb-abc-auth-token-code-verifier"]), true);
  });
});
