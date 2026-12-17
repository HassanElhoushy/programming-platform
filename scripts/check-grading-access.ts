/**
 * المساعد يصحّح المقالي ويجهّز الاقتراح.
 * وضع الموافقة التلقائية، ودرجة السؤال الموضوعي، والمحتوى، والأدوار
 * تفضل على المدرّس.
 *
 * التشغيل: npx tsx --test scripts/check-grading-access.ts
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function functionBody(source: string, name: string): string {
  const marker = `export async function ${name}`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, name);
  const next = source.indexOf("\nexport async function ", start + marker.length);
  return source.slice(start, next === -1 ? source.length : next);
}

function firstGate(body: string): "requireStaff" | "requireAdmin" {
  const staff = body.indexOf("requireStaff()");
  const admin = body.indexOf("requireAdmin()");
  assert.ok(staff !== -1 || admin !== -1, body.slice(0, 180));
  if (staff === -1) return "requireAdmin";
  if (admin === -1) return "requireStaff";
  return staff < admin ? "requireStaff" : "requireAdmin";
}

describe("صلاحية التصحيح", () => {
  const students = read("src/app/actions/admin-students.ts");
  const ai = read("src/app/actions/ai-grading.ts");

  it("المساعد يعتمد المقالي ويجهّز الاقتراح", () => {
    assert.equal(firstGate(functionBody(students, "gradeAttemptAction")), "requireStaff");
    assert.equal(firstGate(functionBody(ai, "prepareAttemptAction")), "requireStaff");
  });

  it("وضع الموافقة التلقائية ودرجة السؤال الموضوعي للمدرّس", () => {
    assert.equal(firstGate(functionBody(ai, "setAiGradingModeAction")), "requireAdmin");
    assert.equal(firstGate(functionBody(students, "overrideAutoGradeAction")), "requireAdmin");
    assert.equal(firstGate(functionBody(students, "voidAttemptAction")), "requireAdmin");
    assert.equal(firstGate(functionBody(students, "setAssistantRoleAction")), "requireAdmin");
    assert.equal(firstGate(functionBody(students, "setFullAccessAction")), "requireAdmin");
    assert.equal(firstGate(functionBody(students, "resetStudentPasswordAction")), "requireAdmin");
  });

  it("إدارة المحتوى والامتحان والإعدادات ما بقتش للمساعد", () => {
    for (const file of [
      "src/app/actions/admin-content.ts",
      "src/app/actions/admin-exams.ts",
      "src/app/actions/motion-background.ts",
      "src/app/actions/retake-limit.ts",
    ]) {
      const source = read(file);
      assert.equal(source.includes("requireStaff("), false, file);
      assert.match(source, /requireAdmin\(\)/);
    }
  });
});

describe("صفحات التصحيح", () => {
  it("طلعت من مجموعة المدرّس والمساعد يوصل لها", () => {
    assert.equal(existsSync("src/app/admin/grading/page.tsx"), true);
    assert.equal(existsSync("src/app/admin/grading/[attemptId]/page.tsx"), true);
    assert.equal(existsSync("src/app/admin/(teacher)/grading/page.tsx"), false);

    const queue = read("src/app/admin/grading/page.tsx");
    const attempt = read("src/app/admin/grading/[attemptId]/page.tsx");
    const layout = read("src/app/admin/layout.tsx");
    const panel = read("src/app/admin/grading/ai-panel.tsx");

    assert.match(queue, /requireStaff\(\)/);
    assert.match(attempt, /requireStaff\(\)/);
    assert.equal(queue.includes("requireAdmin("), false);
    assert.equal(attempt.includes("requireAdmin("), false);
    assert.match(layout, /isAdmin \? NAV : ASSISTANT_NAV/);
    assert.match(layout, /href: "\/admin\/grading", label: "التصحيح"/);
    assert.match(layout, /href: "\/admin\/students", label: "الطلاب"/);
    assert.match(panel, /allowModeSwitch/);
    assert.match(panel, /المدرّس بس يغيّر الوضع/);
  });

  it("صفحة الطالب تورّي للمساعد رابط التسليم من غير إلغاء المحاولة", () => {
    const page = read("src/app/admin/students/[studentId]/page.tsx");
    assert.match(page, /allowVoid=\{false\}/);
    assert.match(page, /href=\{`\/admin\/grading\/\$\{attempt\.id\}`\}/);
    assert.match(page, /allowVoid && !attempt\.voided_at/);
  });

  it("صورة الإجابة تتفتح بعد قراءة المحاولة، مش بسياسة تخزين", () => {
    const route = read("src/app/answer-image/route.ts");
    assert.equal(route.includes('role === "assistant"'), false);
    assert.match(route, /exam_attempts/);
    assert.match(route, /createSignedUrl/);
  });

  it("تجهيز الاقتراح لسه بمفتاح الخدمة", () => {
    const run = read("src/lib/ai/run.ts");
    const body = run.slice(run.indexOf("export async function prepareAttempt"));
    assert.match(body, /createAdminClient\(\)/);
    assert.match(run, /admin\.rpc\("apply_ai_grades"/);
  });
});

describe("ترحيل قاعدة البيانات", () => {
  const sql = read("supabase/sql/39_assistant_grading.sql");

  it("يفتح القراءة والاعتماد للمساعد وما يوسّعش الإعدادات ولا التخزين", () => {
    assert.match(sql, /create or replace function public\.is_staff\(\)/);
    assert.match(sql, /if not public\.is_staff\(\)/);
    for (const table of [
      "chapters",
      "lessons",
      "exams",
      "questions",
      "question_keys",
      "exam_attempts",
      "answers",
      "ai_grade_suggestions",
    ]) {
      assert.match(sql, new RegExp(`on public\\.${table}`));
    }
    assert.match(sql, /question_keys_staff_select/);
    assert.match(sql, /for select to authenticated/);
    assert.match(sql, /attempt\.status <> 'in_progress'/);
    assert.match(sql, /v_is_assistant and not v_is_admin/);
    assert.match(sql, /delete from public\.ai_grade_suggestions/);
    assert.equal(/update\s+public\.platform_settings/i.test(sql), false);
    assert.equal(/policy\s+\w+\s+on\s+public\.platform_settings/i.test(sql), false);
    assert.equal(/on storage\./i.test(sql), false);
    assert.equal(/create policy[\s\S]{0,120}storage/i.test(sql), false);
    assert.equal(sql.includes("grant execute on function public.apply_ai_grades"), false);
  });
});
