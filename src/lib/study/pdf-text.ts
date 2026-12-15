import "server-only";

import { extractText, getDocumentProxy } from "unpdf";

import { cleanExtractedText } from "@/lib/study/text";

const MAX_PAGES = 30;

/**
 * نص PDF نصّي. الملفات الممسوحة ضوئيًا بترجع فاضي، وده بيتخزّن فاضي
 * عشان السؤال اللي بعده ما يعيدش تحميل نفس الملف.
 */
export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  try {
    const total = pdf.numPages;
    const count = Math.min(total, MAX_PAGES);
    const pages = Array.from({ length: count }, (_, index) => index + 1);
    const extracted = await extractText(pdf, { mergePages: true, pages });
    return cleanExtractedText(extracted.text).slice(0, 30000);
  } finally {
    const task = (pdf as { loadingTask?: { destroy: () => Promise<void> } }).loadingTask;
    if (task) await task.destroy().catch(() => undefined);
  }
}
