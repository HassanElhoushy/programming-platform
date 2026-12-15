"use server";

import { revalidatePath } from "next/cache";

import { requireStudent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const RPC_MESSAGES: Record<string, string> = {
  EXAM_CLOSED: "ده مقفول دلوقتي. هتقدر تعيد لما يتفتح.",
  BANK_NOT_AN_EXAM: "ده بنك أسئلة، مش امتحان.",
  FORBIDDEN: "الإعادة مش متاحة لحسابك.",
  UNAUTHENTICATED: "سجّل دخولك تاني وحاول.",
  ATTEMPT_NOT_FOUND: "مفيش محاولة متسلّمة تعيدها.",
  ATTEMPT_IN_PROGRESS: "لسه فيه محاولة مفتوحة. كمّلها أو سلّمها الأول.",
  RETAKE_LIMIT: "خلّصت محاولات الإعادة. لو محتاج محاولة كمان، كلّم المدرّس.",
};

function messageFor(error: { message: string }): string {
  for (const [code, text] of Object.entries(RPC_MESSAGES)) {
    if (error.message.includes(code)) return text;
  }
  return "حصلت مشكلة والإعادة ما تمتش. حاول تاني.";
}

/**
 * يلغي المحاولة المتسلّمة ويبدأ واحدة جديدة. التصحيح مش هنا:
 * التسليم بعد كده يعدّي من submitExamAction زي أي محاولة.
 */
export async function retakeExamAction(examId: string): Promise<{ error?: string }> {
  await requireStudent();
  const supabase = await createClient();

  const { error } = await supabase.rpc("retake_exam", { p_exam_id: examId });
  if (error) return { error: messageFor(error) };

  revalidatePath(`/exams/${examId}`);
  revalidatePath("/results");
  revalidatePath("/dashboard");
  revalidatePath("/content", "layout");
  return {};
}
