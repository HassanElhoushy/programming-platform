import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cairoDateKey, schoolYearIsOpen } from "../src/lib/school-year-open";

/** يونيو في القاهرة UTC+3. */
const june5 = new Date("2027-06-05T10:00:00Z");
const june5Late = new Date("2027-06-05T20:00:00Z");
const june6Early = new Date("2027-06-05T21:30:00Z");
const june1 = new Date("2027-06-01T00:30:00Z");
const june9 = new Date("2027-06-09T12:00:00Z");

describe("cairoDateKey", () => {
  it("يكمّل الشهر واليوم بصفر", () => {
    assert.equal(cairoDateKey(june5), "2027-06-05");
    assert.equal(cairoDateKey(june1), "2027-06-01");
    assert.equal(cairoDateKey(june9), "2027-06-09");
  });
});

describe("schoolYearIsOpen", () => {
  it("تاريخ فاضي يعني مفتوحة", () => {
    assert.equal(schoolYearIsOpen(null, june5), true);
  });

  it("أيام 1–9 ما تخلّيش آخر الشهر يبان منتهي", () => {
    assert.equal(schoolYearIsOpen("2027-06-30", june5), true);
    assert.equal(schoolYearIsOpen("2027-06-30", june1), true);
    assert.equal(schoolYearIsOpen("2027-06-30", june9), true);
  });

  it("يوم النهاية نفسه لسه مفتوح، واليوم اللي بعده لأ", () => {
    assert.equal(schoolYearIsOpen("2027-06-05", june5), true);
    assert.equal(schoolYearIsOpen("2027-06-05", june5Late), true);
    assert.equal(schoolYearIsOpen("2027-06-05", june6Early), false);
    assert.equal(schoolYearIsOpen("2027-06-01", june1), true);
    assert.equal(schoolYearIsOpen("2027-06-09", june9), true);
    assert.equal(schoolYearIsOpen("2027-06-08", june9), false);
  });
});
