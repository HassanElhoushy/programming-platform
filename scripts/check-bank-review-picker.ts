/**
 * «راجع اللي اتحل» يعرض الدرس اللي اتحل فيه سؤال، ويخفي الفصل الفاضي.
 * «اختار دروسك» يفضل على الشجرة كاملة.
 *
 * التشغيل: npx tsx --test scripts/check-bank-review-picker.ts
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  chapterSolvedCount,
  visiblePickerChapters,
} from "../src/app/(student)/bank/select/review-solved";

interface Lesson {
  id: string;
  mastered: number;
  todo: number;
}

interface Chapter {
  id: string;
  label: string;
  lessons: Lesson[];
}

function tree(): Chapter[] {
  return [
    {
      id: "ch-mixed",
      label: "الفصل الأول",
      lessons: [
        { id: "solved-a", mastered: 3, todo: 1 },
        { id: "unsolved", mastered: 0, todo: 4 },
        { id: "solved-b", mastered: 1, todo: 0 },
      ],
    },
    {
      id: "ch-empty",
      label: "الفصل الثاني",
      lessons: [
        { id: "wrong-only", mastered: 0, todo: 2 },
        { id: "unseen", mastered: 0, todo: 5 },
      ],
    },
    {
      id: "ch-solved",
      label: "الفصل الثالث",
      lessons: [{ id: "solved-c", mastered: 5, todo: 0 }],
    },
  ];
}

describe("راجع اللي اتحل", () => {
  it("يسيب الدروس المتحلّة في الفصل المختلط ويحافظ على ترتيبها", () => {
    const visible = visiblePickerChapters(tree(), true);
    const mixed = visible.find((chapter) => chapter.id === "ch-mixed");
    assert.ok(mixed);
    assert.equal(mixed.label, "الفصل الأول");
    assert.deepEqual(
      mixed.lessons.map((lesson) => lesson.id),
      ["solved-a", "solved-b"],
    );
    assert.equal(chapterSolvedCount(mixed), 4);
    assert.equal(
      mixed.lessons.every((lesson) => lesson.mastered > 0),
      true,
    );
  });

  it("يخفي الفصل اللي مفيش فيه درس اتحل", () => {
    const visible = visiblePickerChapters(tree(), true);
    assert.deepEqual(
      visible.map((chapter) => chapter.id),
      ["ch-mixed", "ch-solved"],
    );
    assert.equal(
      visible.some((chapter) => chapter.lessons.some((lesson) => lesson.mastered === 0)),
      false,
    );
  });

  it("صفر أسئلة متحلّة يرجّع قائمة فاضية", () => {
    const none: Chapter[] = [
      {
        id: "ch-a",
        label: "الفصل الأول",
        lessons: [{ id: "a", mastered: 0, todo: 8 }],
      },
      { id: "ch-b", label: "الفصل الثاني", lessons: [] },
    ];
    assert.deepEqual(visiblePickerChapters(none, true), []);
    assert.deepEqual(visiblePickerChapters([], true), []);
  });

  it("درس بسؤال واحد متحل يظهر، والغلط لوحده لأ", () => {
    const visible = visiblePickerChapters(
      [
        {
          id: "ch",
          label: "الفصل",
          lessons: [
            { id: "one", mastered: 1, todo: 9 },
            { id: "misses", mastered: 0, todo: 9 },
          ],
        },
      ],
      true,
    );
    assert.equal(visible.length, 1);
    assert.deepEqual(
      visible[0].lessons.map((lesson) => lesson.id),
      ["one"],
    );
    assert.equal(chapterSolvedCount(visible[0]), 1);
  });

  it("ما يغيّرش الشجرة الأصلية", () => {
    const source = tree();
    const before = source[0].lessons.map((lesson) => lesson.id);
    visiblePickerChapters(source, true);
    assert.deepEqual(
      source[0].lessons.map((lesson) => lesson.id),
      before,
    );
    assert.equal(source[1].lessons.length, 2);
  });
});

describe("اختار دروسك", () => {
  it("يرجّع نفس الشجرة وفيها الدروس اللي ما اتحلتش", () => {
    const source = tree();
    const visible = visiblePickerChapters(source, false);
    assert.equal(visible, source);
    assert.deepEqual(
      visible.map((chapter) => chapter.id),
      ["ch-mixed", "ch-empty", "ch-solved"],
    );
    assert.deepEqual(
      visible[0].lessons.map((lesson) => lesson.id),
      ["solved-a", "unsolved", "solved-b"],
    );
    assert.equal(chapterSolvedCount(visible[1]), 0);
  });
});

describe("صفحة الاختيار", () => {
  const page = readFileSync("src/app/(student)/bank/select/page.tsx", "utf8");

  it("القص على وضع المراجعة، والفاضي له جملة بالعربي والإنجليزي", () => {
    assert.match(page, /visiblePickerChapters\(chapters, review\)/);
    assert.match(page, /review && visible\.length === 0/);
    assert.match(page, /لسه ما حلّيتش أي سؤال في البنك/);
    assert.match(page, /You have not solved any bank questions yet/);
    assert.match(page, /LessonPicker chapters=\{visible\}/);
  });
});
