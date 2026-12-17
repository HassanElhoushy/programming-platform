/**
 * مساعد المذاكرة اتشال من تجربة الطالب. الفحص يتأكد إن الصفحات
 * والنداء اختفوا، وإن شريط الطالب فضّل زي ما كان من غير «اسأل»،
 * وإن حساب يوم القاهرة لسه سليم عشان تقرير التشغيل.
 *
 * التشغيل: npx tsx scripts/check-study-assistant.ts
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { cairoDayStart } from "../src/lib/cairo-time";
import { studentNav } from "../src/lib/student-nav";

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

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, "../src");

check("صفحة اسأل اتشالت", !existsSync(join(src, "app/(student)/study/page.tsx")));
check("نداء المساعد اتقال", !existsSync(join(src, "app/api/study")));
check("لوحة الشات اتشالت", !existsSync(join(src, "components/study-chat.tsx")));
check("مكتبة المساعد اتشالت", !existsSync(join(src, "lib/study")));

const arNav = studentNav("ar").map((item) => item.href);
const enNav = studentNav("en").map((item) => `${item.href}:${item.label}`);
check("الشريط العربي من غير اسأل", arNav.join(",") === "/dashboard,/content,/bank,/results");
check(
  "شريط اللغات من غير Ask",
  enNav.join(",") === "/dashboard:Home,/content:Content,/bank:Question bank,/results:Results",
);
check("مفيش رابط للمساعد", !arNav.includes("/study") && !enNav.some((item) => item.startsWith("/study")));

function walk(dir: string, out: string[]) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(path);
  }
}

const files: string[] = [];
walk(src, files);
const leaked = files.filter((file) => {
  const text = readFileSync(file, "utf8");
  return (
    text.includes("/api/study") ||
    text.includes('href: "/study"') ||
    text.includes("StudyChat") ||
    text.includes("@/lib/study")
  );
});
check("مفيش كود طالب لسه بيوصل للمساعد", leaked.length === 0, leaked.join(", "));

const landing = readFileSync(join(src, "app/landing-steps.tsx"), "utf8");
check("أسئلة صفحة الزائر لسه موجودة", landing.includes("اسأل، وأنا أجاوبك") && landing.includes("مين صاحب المنصة؟"));
check("صفحة الزائر مش بتربط على المساعد", !landing.includes("/study") && !landing.includes("مساعد مذاكرة"));

const instant = new Date("2026-07-15T22:30:00.000Z");
const start = cairoDayStart(instant);
const cairoHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Cairo",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
}).format(start);
const cairoDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(instant);
const startDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(start);
check(
  "بداية اليوم منتصف الليل في القاهرة",
  cairoHour === "00:00" && startDay === cairoDay && start.getTime() <= instant.getTime(),
);

console.log("");
console.log(`${pass} نجح، ${fail} فشل`);
if (fail > 0) process.exit(1);
