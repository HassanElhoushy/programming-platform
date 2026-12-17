/**
 * صفحات PostgREST وعدّ questions(count).
 * التشغيل: npx tsx --test scripts/check-postgrest-pages.ts
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { embeddedCount, fetchAllPages, POSTGREST_PAGE_SIZE } from "../src/lib/postgrest-pages";

describe("fetchAllPages", () => {
  it("الصفحة الفاضية نداء واحد بالنطاق الافتراضي", async () => {
    const calls: [number, number][] = [];
    const result = await fetchAllPages(async (from, to) => {
      calls.push([from, to]);
      return { data: [], error: null };
    });
    assert.equal(POSTGREST_PAGE_SIZE, 1000);
    assert.deepEqual(calls, [[0, 999]]);
    assert.deepEqual(result, { data: [], error: null });
  });

  it("صفحة أقصر من الحد تخلّص من غير نداء تاني", async () => {
    const result = await fetchAllPages(async () => ({ data: ["a", "b"], error: null }));
    assert.deepEqual(result.data, ["a", "b"]);
    assert.equal(result.error, null);
  });

  it("يجمع الصفحات لحد ما الصفحة ترجع أقل من حجمها", async () => {
    const all = ["a", "b", "c", "d", "e"];
    const calls: [number, number][] = [];
    const result = await fetchAllPages(
      async (from, to) => {
        calls.push([from, to]);
        return { data: all.slice(from, to + 1), error: null };
      },
      { pageSize: 2 },
    );
    assert.deepEqual(calls, [
      [0, 1],
      [2, 3],
      [4, 5],
    ]);
    assert.deepEqual(result.data, all);
    assert.equal(result.error, null);
  });

  it("صفحة كاملة وبعدها فاضية يعني العدد مضاعف الحجم بالظبط", async () => {
    const calls: [number, number][] = [];
    const result = await fetchAllPages(
      async (from, to) => {
        calls.push([from, to]);
        return { data: from === 0 ? ["a", "b"] : [], error: null };
      },
      { pageSize: 2 },
    );
    assert.deepEqual(calls, [
      [0, 1],
      [2, 3],
    ]);
    assert.deepEqual(result.data, ["a", "b"]);
  });

  it("data فاضية من غير error صفحة فاضية مش فشل", async () => {
    const result = await fetchAllPages(async () => ({ data: null, error: null }));
    assert.deepEqual(result, { data: [], error: null });
  });

  it("الخطأ في أول صفحة أو في صفحة لاحقة يرجّع فشل من غير صفوف ناقصة", async () => {
    const first = await fetchAllPages(async () => ({
      data: null,
      error: { message: "تعذّر" },
    }));
    assert.deepEqual(first.data, []);
    assert.equal(first.error?.message, "تعذّر");

    let calls = 0;
    const later = await fetchAllPages(
      async () => {
        calls += 1;
        if (calls === 1) return { data: ["a", "b"], error: null };
        return { data: ["c"], error: { message: "انقطع" } };
      },
      { pageSize: 2 },
    );
    assert.equal(calls, 2);
    assert.deepEqual(later.data, []);
    assert.equal(later.error?.message, "انقطع");
  });

  it("مصدر ما يخلّصش يقف عند السقف بدل ما يرجّع عينة صامتة", async () => {
    let calls = 0;
    const result = await fetchAllPages(
      async () => {
        calls += 1;
        return { data: ["x", "y"], error: null };
      },
      { pageSize: 2, maxRows: 4 },
    );
    assert.ok(calls >= 3);
    assert.deepEqual(result.data, []);
    assert.ok(result.error);
  });

  it("عدد الصفوف المساوي للسقف بالظبط لسه نجاح لو الصفحة اللي بعده فاضية", async () => {
    const all = ["a", "b", "c", "d"];
    const result = await fetchAllPages(
      async (from, to) => ({ data: all.slice(from, to + 1), error: null }),
      { pageSize: 2, maxRows: 4 },
    );
    assert.deepEqual(result.data, all);
    assert.equal(result.error, null);
  });

  it("حجم صفحة بايظ فشل من غير ما يلف", async () => {
    let calls = 0;
    const result = await fetchAllPages(
      async () => {
        calls += 1;
        return { data: [], error: null };
      },
      { pageSize: 0 },
    );
    assert.equal(calls, 0);
    assert.deepEqual(result.data, []);
    assert.ok(result.error);
  });
});

describe("embeddedCount", () => {
  it("يقرأ عدّ PostgREST المضمّن", () => {
    assert.equal(embeddedCount([{ count: 22 }]), 22);
    assert.equal(embeddedCount([{ count: 0 }]), 0);
    assert.equal(embeddedCount(1848), 1848);
    assert.equal(embeddedCount({ count: 7 }), 7);
  });

  it("الشكل البايظ صفر مش رقم متخيّل", () => {
    assert.equal(embeddedCount([]), 0);
    assert.equal(embeddedCount(null), 0);
    assert.equal(embeddedCount(undefined), 0);
    assert.equal(embeddedCount([{ count: null }]), 0);
    assert.equal(embeddedCount([{ count: -1 }]), 0);
    assert.equal(embeddedCount(Number.NaN), 0);
    assert.equal(embeddedCount({}), 0);
  });
});
