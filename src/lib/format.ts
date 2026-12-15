/**
 * التسمية والتنسيق العربي المستخدم في كل المنصة.
 *
 * قاعدة ثابتة: نكتب دائماً "الفصل الأول · الدرس الثاني" ولا نكتب "1-2".
 */

export type UiLocale = "ar" | "en";

const ORDINALS = [
  "",
  "الأول",
  "الثاني",
  "الثالث",
  "الرابع",
  "الخامس",
  "السادس",
  "السابع",
  "الثامن",
  "التاسع",
  "العاشر",
  "الحادي عشر",
  "الثاني عشر",
  "الثالث عشر",
  "الرابع عشر",
  "الخامس عشر",
  "السادس عشر",
  "السابع عشر",
  "الثامن عشر",
  "التاسع عشر",
  "العشرون",
];

export function ordinal(n: number): string {
  return ORDINALS[n] ?? `رقم ${n}`;
}

/**
 * "الفصل الأول" أو "مراجعة شاملة".
 *
 * حاوية المراجعات العابرة للفصول لا تأخذ رقماً: ترتيبها بين الفصول لا
 * معنى له، وهي أختٌ لها لا واحدةٌ منها. الطالب لا يرى «الفصل الثامن»
 * حتى لو كان رقمها الداخلي ٨.
 */
export function chapterName(
  position: number,
  kind: string = "chapter",
  locale: UiLocale = "ar",
): string {
  if (locale === "en") {
    return kind === "review" ? "Closing reviews" : `Chapter ${position}`;
  }
  return kind === "review" ? "مراجعة شاملة" : `الفصل ${ordinal(position)}`;
}

/** سطر تحت عنوان الحاوية — يوضح أنها ليست فصلاً دراسياً جديداً. */
export function chapterHint(kind: string, title: string, locale: UiLocale = "ar"): string {
  if (locale === "en" && kind === "review") {
    return "Not a new chapter. These reviews pull earlier chapters together.";
  }
  return kind === "review" ? "مش فصل جديد — مراجعات بتجمع فصول فاتت" : title;
}

/**
 * تسميات البنك وحدها. المحتوى يبقي «مراجعة» و«ختام» لأن الملف هناك ختام
 * درس، والبنك أسئلة تخلط فصولاً — فالطالب لا يظنها درساً جديداً ولا مراجعة
 * بالمعنى الدراسي.
 */
export function bankChapterName(
  position: number,
  kind: string = "chapter",
  locale: UiLocale = "ar",
): string {
  if (locale === "en") return kind === "review" ? "Mixed questions" : chapterName(position, kind, locale);
  return kind === "review" ? "أسئلة شاملة" : chapterName(position, kind);
}

export function bankChapterHint(kind: string, locale: UiLocale = "ar"): string | null {
  if (kind !== "review") return null;
  return locale === "en"
    ? "Questions that connect more than one chapter"
    : "أسئلة بتربط أكتر من فصل";
}

/** «ختام الترم الأول» → «الترم الأول» في قائمة البنك فقط. */
export function bankLessonTitle(title: string, locale: UiLocale = "ar"): string {
  const stripped =
    locale === "en"
      ? title.replace(/^Closing\s+(the\s+)?/i, "").trim()
      : title.replace(/^ختام\s+/u, "").trim();
  return stripped.length > 0 ? stripped : title;
}

/**
 * ماذا تغطي كل مراجعة في حاوية المراجعات، بجملة يقرأها الطالب قبل ما يدخل.
 *
 * الترتيب هو ترتيب الدروس داخل الحاوية لا رقم فصل.
 */
export function reviewScope(position: number, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    switch (position) {
      case 1:
        return "Questions that mix chapters 1 and 2: information technology and society, and cybersecurity.";
      case 2:
        return "Questions that mix chapters 3 and 4: web applications, and website and media design.";
      case 3:
        return "Questions on the whole first term: society, security, web applications, and media design.";
      case 4:
        return "Questions that mix chapters 5 and 6: collecting and cleaning data, and analysis and communication.";
      case 5:
        return "Questions on the whole second term: data, statistical analysis, and machine learning.";
      case 6:
        return "Questions on the whole course, from society and security through to language models.";
      default:
        return "Questions that mix more than one chapter. This is not a new chapter.";
    }
  }
  switch (position) {
    case 1:
      return "أسئلة تخلط الفصل الأول والثاني: تكنولوجيا المعلومات والمجتمع، والأمن السيبراني.";
    case 2:
      return "أسئلة تخلط الفصل الثالث والرابع: تطبيقات الويب، وتصميم المواقع والوسائط.";
    case 3:
      return "أسئلة على الترم الأول كله: المجتمع، والأمن، وتطبيقات الويب، وتصميم الوسائط.";
    case 4:
      return "أسئلة تخلط الفصل الخامس والسادس: جمع البيانات وتنقيتها، والتحليل والتواصل.";
    case 5:
      return "أسئلة على الترم الثاني كله: البيانات، والتحليل الإحصائي، والتعلم الآلي.";
    case 6:
      return "أسئلة على المنهج من أوله لآخره: من المجتمع والأمن لحد نماذج اللغة.";
    default:
      return "أسئلة تخلط أكتر من فصل — مش فصل جديد.";
  }
}

/**
 * "الدرس الثاني" أو "مراجعة الفصل".
 *
 * المراجعة تسكن الهيكل كدرس لأن كل ملف وامتحان يحتاج درساً يحويه، لكنها
 * ليست درساً خامساً بل ختام الفصل — فالترقيم يبقى داخلياً للترتيب، والكلمة
 * وحدها تتبع النوع.
 */
export function lessonName(
  position: number,
  kind: string = "lesson",
  locale: UiLocale = "ar",
): string {
  if (locale === "en") return kind === "review" ? "Chapter close" : `Lesson ${position}`;
  return kind === "review" ? "مراجعة الفصل" : `الدرس ${ordinal(position)}`;
}

/** "الفصل الأول · الدرس الثاني" أو "الفصل الأول · مراجعة الفصل" */
export function lessonPath(
  chapterPosition: number,
  lessonPosition: number,
  lessonKind: string = "lesson",
  chapterKind: string = "chapter",
  locale: UiLocale = "ar",
): string {
  // داخل حاوية المراجعات لا رقم فصل ولا رقم درس — العنوان وحده يكفي،
  // و"مراجعة شاملة · مراجعة الفصل" تكرار بلا فائدة.
  if (chapterKind === "review") return chapterName(0, "review", locale);
  return `${chapterName(chapterPosition, "chapter", locale)} · ${lessonName(lessonPosition, lessonKind, locale)}`;
}

export const CHAPTER_KIND_LABELS: Record<string, string> = {
  chapter: "فصل",
  review: "مراجعة شاملة",
};

export const LESSON_KIND_LABELS: Record<string, string> = {
  lesson: "درس",
  review: "مراجعة",
};

/**
 * مستوى سؤال البنك بكلمة يقرؤها الطالب.
 *
 * "تفريق" لا "فخ": الكلمة نفسها تقول له ما المطلوب منه — أن يفرّق بين
 * مفهومين متقاربين — بدل أن توحي بأن السؤال يتصيّده.
 */
export const QUESTION_TIER_LABELS: Record<string, string> = {
  definition: "تعريف",
  application: "تطبيق",
  trap: "تفريق",
};

/*
 * المنطقة الزمنية مثبّتة على القاهرة عمداً: بدونها يُنسّق الخادم التاريخ
 * بتوقيت UTC ويُنسّقه المتصفح بتوقيت الجهاز، فيختلف النصّان ويشتكي React
 * من عدم تطابق الـ hydration.
 */
const DATE_OPTS: Intl.DateTimeFormatOptions = {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "long",
  day: "numeric",
};

const DATETIME_OPTS: Intl.DateTimeFormatOptions = {
  ...DATE_OPTS,
  hour: "numeric",
  minute: "2-digit",
};

export function formatDate(
  value: string | Date | null | undefined,
  locale: UiLocale = "ar",
): string {
  if (!value) return "—";
  const tag = locale === "en" ? "en-GB" : "ar-EG-u-nu-latn";
  return new Intl.DateTimeFormat(tag, DATE_OPTS).format(new Date(value));
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale: UiLocale = "ar",
): string {
  if (!value) return "—";
  const tag = locale === "en" ? "en-GB" : "ar-EG-u-nu-latn";
  return new Intl.DateTimeFormat(tag, DATETIME_OPTS).format(new Date(value));
}

/** "٢٣ دقيقة و ١٢ ثانية" بصيغة مختصرة مناسبة للجداول */
export function formatDuration(
  seconds: number | null | undefined,
  locale: UiLocale = "ar",
): string {
  if (seconds == null) return "—";
  if (locale === "en") {
    if (seconds < 60) return `${seconds} sec`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins < 60) return secs === 0 ? `${mins} min` : `${mins} min ${secs} sec`;
    const hours = Math.floor(mins / 60);
    const restMins = mins % 60;
    return restMins === 0 ? `${hours} hr` : `${hours} hr ${restMins} min`;
  }
  if (seconds < 60) return `${seconds} ثانية`;

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;

  if (mins < 60) {
    return secs === 0 ? `${mins} دقيقة` : `${mins} دقيقة و ${secs} ثانية`;
  }

  const hours = Math.floor(mins / 60);
  const restMins = mins % 60;
  return restMins === 0 ? `${hours} ساعة` : `${hours} ساعة و ${restMins} دقيقة`;
}

/** عدّاد الحل: mm:ss أو h:mm:ss */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/**
 * نفس تطبيع `normalize_ar` في Postgres: تشكيل وتطويل، وأ/إ/آ/ى/ة،
 * وأرقام عربية. يُستخدم في المراجعة ليظهر أي فراغ اتعدّ صحيح وأيّه غلط
 * بنفس قاعدة التصحيح، من غير ما نعيد التصحيح في المتصفح.
 */
export function normalizeAr(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[ؤئ]/g, "ء")
    .replace(/[٠١٢٣٤٥٦٧٨٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim();
}

/** يحذف الأصفار العشرية غير المفيدة: 7.50 -> "7.5" و 7.00 -> "7" */
export function formatPoints(value: number | string | null | undefined): string {
  if (value == null) return "—";
  const n = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(n)) return "—";
  return String(Math.round(n * 100) / 100);
}

export function formatScore(
  earned: number | null | undefined,
  total: number | null | undefined,
  locale: UiLocale = "ar",
): string {
  if (earned == null || total == null) return "—";
  const of = locale === "en" ? "of" : "من";
  return `${formatPoints(earned)} ${of} ${formatPoints(total)}`;
}

export function percentage(
  earned: number | null | undefined,
  total: number | null | undefined,
): string {
  if (earned == null || !total) return "—";
  return `${Math.round((Number(earned) / Number(total)) * 100)}%`;
}

export function formatFileSize(
  bytes: number | null | undefined,
  locale: UiLocale = "ar",
): string {
  if (!bytes) return "—";
  if (locale === "en") {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
}

/*
 * المسمّيات العربية. الدوال تقبل string لأن الحقول العائدة من Supabase بلا
 * أنواع مولّدة، فتصل كسلاسل عامة؛ والبحث الآمن أوضح من نثر التحويلات
 * في كل موضع استدعاء.
 */
export const QUESTION_TYPE_LABELS: Record<string, string> = {
  mcq_single: "اختيار من متعدد",
  mcq_multi: "اختر كل ما ينطبق",
  true_false: "صح أو خطأ",
  fill_blank: "إكمال فراغات",
  essay: "سؤال مقالي",
  matching: "توصيل",
  ordering: "ترتيب",
  classification: "تصنيف",
};

export const EXAM_KIND_LABELS: Record<string, string> = {
  practice: "تدريب",
  exam: "امتحان",
  bank: "بنك أسئلة",
};

export function tierLabel(tier: string, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    if (tier === "definition") return "Definition";
    if (tier === "application") return "Application";
    if (tier === "trap") return "Distinction";
  }
  return QUESTION_TIER_LABELS[tier] ?? tier;
}

export function questionTypeLabel(type: string, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    const en: Record<string, string> = {
      mcq_single: "Multiple choice",
      mcq_multi: "Choose all that apply",
      true_false: "True or false",
      fill_blank: "Fill in the blanks",
      essay: "Essay",
      matching: "Matching",
      ordering: "Ordering",
      classification: "Classification",
    };
    return en[type] ?? type;
  }
  return QUESTION_TYPE_LABELS[type] ?? type;
}

export function examKindLabel(kind: string, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    if (kind === "practice") return "Practice";
    if (kind === "exam") return "Exam";
    if (kind === "bank") return "Question bank";
  }
  return EXAM_KIND_LABELS[kind] ?? kind;
}

export function examLevelLabel(level: string, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    if (level === "basic") return "Basic";
    if (level === "advanced") return "Advanced";
  }
  return EXAM_LEVEL_LABELS[level] ?? level;
}

export function fileKindLabel(kind: string, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    if (kind === "explanation") return "Explanation";
    if (kind === "slides") return "Slides";
  }
  return FILE_KIND_LABELS[kind] ?? kind;
}

/** نكرة: "تدريب" أو "امتحان" */
export function kindNoun(kind: string, locale: UiLocale = "ar"): string {
  if (locale === "en") return examKindLabel(kind, "en").toLowerCase();
  return EXAM_KIND_LABELS[kind] ?? "تدريب";
}

/**
 * معرفة: "التدريب" أو "الامتحان".
 * تُستخدم في الجمل الموجّهة للطالب — "ابدأ الامتحان"، "أسئلة التدريب" —
 * فتتبع الكلمة نوع العنصر بدل كلمة واحدة تخيف في موضع وتُضلّل في آخر.
 */
export function kindDefinite(kind: string, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    if (kind === "bank") return "the question bank";
    return `the ${kindNoun(kind, "en")}`;
  }
  if (kind === "bank") return "بنك الأسئلة";
  return `ال${kindNoun(kind)}`;
}

export const EXAM_LEVEL_LABELS: Record<string, string> = {
  basic: "أساسي",
  advanced: "متقدم",
};

export const FILE_KIND_LABELS: Record<string, string> = {
  explanation: "شرح",
  slides: "سلايدز",
};

/**
 * القائمة المنسدلة في التوصيل والتصنيف ضيقة. الإنجليزي يتكتب مرة في رأس
 * السؤال، والاختيار نفسه يفضل عربي (أو الرمز الإنجليزي لو مفيش عربي، زي GET).
 */
export function choiceShortLabel(body: string): string {
  const t = body.trim();
  if (!/[\u0600-\u06FF]/.test(t)) return t;
  return t
    .replace(/\s*\([^)]*[A-Za-z][^)]*\)\s*$/u, "")
    .replace(/\s+[A-Za-z][A-Za-z0-9+.\-\/ ]*$/u, "")
    .trim();
}

/**
 * التوصيل والتصنيف يخفون الاختيارات داخل قائمة منسدلة. نلحقها بنص السؤال
 * بين قوسين حتى يراها الطالب وهو بيقرأ، من غير ما يفتح القائمة.
 * لو النص فيه القائمة بالفعل (اتخزّنت في القاعدة) مش هتتكرر.
 */
/** المحاولات الزيادة المتبقية فوق المحاولة الحالية. */
export function extraAttemptsLeftLabel(left: number, locale: UiLocale = "ar"): string {
  if (locale === "en") {
    if (left === 0) return "No retakes left";
    if (left === 1) return "1 retake left";
    return `${left} retakes left`;
  }
  if (left === 0) return "مفيش محاولات زيادة";
  if (left === 1) return "باقي لك محاولة واحدة";
  if (left === 2) return "باقي لك محاولتين";
  return `باقي لك ${left} محاولات`;
}

export function withChoiceList(
  type: string,
  body: string,
  options: { role?: string; body: string }[],
  locale: UiLocale = "ar",
): string {
  if (type !== "matching" && type !== "classification") return body;
  const picks = options
    .filter((o) => o.role === "choice")
    .map((o) => o.body.trim())
    .filter(Boolean);
  if (picks.length === 0) return body;
  const sep = locale === "en" ? ", " : "، ";
  const wrapped = `(${picks.join(sep)})`;
  const trimmed = body.trim();
  if (trimmed.includes(wrapped)) return trimmed;
  const stem = trimmed.replace(/[.\s]+$/, "");
  return `${stem}. ${wrapped}`;
}
