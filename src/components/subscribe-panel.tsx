import { MessageCircle } from "lucide-react";

import { formatDate } from "@/lib/format";
import { activationWhatsAppHref } from "@/lib/whatsapp";
import type { ContentTrack } from "@/lib/types";

/**
 * قفل التجربة أو انتهاء السنة. الزر هو نفس واتساب التفعيل.
 * النص بيتقال هنا مش على /pending، عشان صفحة الانتظار تفضل زي ما هي.
 */
export function SubscribePanel({
  mode,
  fullName,
  phone,
  track,
  email,
  endsOn,
}: {
  mode: "trial" | "expired";
  fullName: string;
  phone: string;
  track: ContentTrack;
  email: string | null;
  endsOn?: string | null;
}) {
  const en = track === "en";
  const href = activationWhatsAppHref({ fullName, phone, track, email });
  const until = endsOn ? formatDate(endsOn, en ? "en" : "ar") : null;

  const title =
    mode === "expired"
      ? en
        ? "The yearly package has ended"
        : "باقة السنة خلّصت"
      : en
        ? "The rest of the course is locked"
        : "باقي المنهج مقفول";

  const body =
    mode === "expired"
      ? en
        ? `Access from the basic package stopped${until ? ` on ${until}` : ""}. Lessons the teacher opened for you one by one are still there. Message on WhatsApp if you still have an exam.`
        : `صلاحية الباقة الأساسية وقفت${until ? ` يوم ${until}` : ""}. الدروس اللي المدرّس فاتحها لك لوحدها لسه موجودة. لو لسه عندك امتحان، ابعت على واتساب.`
      : en
        ? "The first lesson of your track is free: its video, files, and practice sets. The other lessons, exams, and the question bank open when the account is activated."
        : "الدرس الأول في مسارك مفتوح تجربته: شرحه وملفاته وتدريباته. باقي الدروس والامتحانات وبنك الأسئلة بيفتحوا لما الحساب يتفعّل.";

  return (
    <section className="card mb-6 px-4 py-4 sm:px-5">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <p className="mt-1 text-sm leading-relaxed text-ink-2">{body}</p>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary mt-3"
      >
        <MessageCircle className="size-4" strokeWidth={1.5} />
        {en ? "Message on WhatsApp to activate" : "تواصل عبر واتساب لتفعيل الحساب"}
      </a>
    </section>
  );
}
