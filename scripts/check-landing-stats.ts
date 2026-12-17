/**
 * احتياطي شريط أرقام صفحة الزائر، ولو قاعدة البيانات ردت أو فشلت.
 * التشغيل: npx tsx --test scripts/check-landing-stats.ts
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  LANDING_STATS_FALLBACK,
  allLandingCountsFailed,
  landingFacts,
  loadLandingFacts,
  type HeadCount,
  type LandingStatsSource,
} from "../src/lib/landing-stats";

const FALLBACK_VALUES = ["7", "23", "59", "1905"];
const LABELS = ["فصول", "درس", "تدريب وامتحان", "سؤال"];

function ok(count: number): HeadCount {
  return { count, error: null };
}

function fail(message: string): HeadCount {
  return { count: null, error: { message } };
}

function source(partial: Partial<Record<keyof LandingStatsSource, HeadCount | "throw">>): LandingStatsSource {
  const read = (key: keyof LandingStatsSource, value: HeadCount): (() => PromiseLike<HeadCount>) => {
    return () => {
      const picked = partial[key];
      if (picked === "throw") throw new Error("شبكة");
      return Promise.resolve(picked ?? value);
    };
  };
  return {
    countChapters: read("countChapters", ok(0)),
    countLessons: read("countLessons", ok(0)),
    countPracticesAndExams: read("countPracticesAndExams", ok(0)),
    countQuestions: read("countQuestions", ok(0)),
  };
}

describe("landingFacts", () => {
  it("من غير أعداد يرجّع آخر أرقام مكتوبة", () => {
    const facts = landingFacts(null);
    assert.deepEqual(
      facts.map((fact) => fact.value),
      FALLBACK_VALUES,
    );
    assert.deepEqual(
      facts.map((fact) => fact.label),
      LABELS,
    );
    assert.equal(LANDING_STATS_FALLBACK.questions, 1905);
  });

  it("الأعداد الحية تحل محل الاحتياطي", () => {
    const facts = landingFacts({
      chapters: 7,
      lessons: 23,
      practicesAndExams: 59,
      questions: 2024,
    });
    assert.deepEqual(
      facts.map((fact) => fact.value),
      ["7", "23", "59", "2024"],
    );
  });

  it("الصفر عدّ صحيح، والقيمة البايظة ترجع احتياطي خانتها", () => {
    const facts = landingFacts({
      chapters: 0,
      lessons: Number.NaN,
      practicesAndExams: -1,
      questions: Number.POSITIVE_INFINITY,
    });
    assert.deepEqual(
      facts.map((fact) => fact.value),
      ["0", "23", "59", "1905"],
    );
  });
});

describe("allLandingCountsFailed", () => {
  it("الأربعة وقعوا، والصفر لوحده مش فشل", () => {
    assert.equal(
      allLandingCountsFailed([fail("a"), fail("b"), fail("c"), fail("d")]),
      true,
    );
    assert.equal(allLandingCountsFailed([ok(0), fail("b"), fail("c"), fail("d")]), false);
    assert.equal(allLandingCountsFailed([]), false);
  });
});

describe("loadLandingFacts", () => {
  it("يقرأ الأربع خانات", async () => {
    const facts = await loadLandingFacts(
      source({
        countChapters: ok(7),
        countLessons: ok(23),
        countPracticesAndExams: ok(59),
        countQuestions: ok(2024),
      }),
    );
    assert.deepEqual(
      facts.map((fact) => fact.value),
      ["7", "23", "59", "2024"],
    );
  });

  it("فشل خانة واحدة يرجّع احتياطيها والباقي حي", async () => {
    const facts = await loadLandingFacts(
      source({
        countChapters: ok(7),
        countLessons: ok(23),
        countPracticesAndExams: ok(59),
        countQuestions: fail("permission denied"),
      }),
    );
    assert.deepEqual(
      facts.map((fact) => fact.value),
      ["7", "23", "59", "1905"],
    );
  });

  it("رمي الاستثناء يرجّع الشريط كله من الاحتياطي", async () => {
    const facts = await loadLandingFacts(source({ countChapters: "throw" }));
    assert.deepEqual(
      facts.map((fact) => fact.value),
      FALLBACK_VALUES,
    );
  });
});
