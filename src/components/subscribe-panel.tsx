import { MessageCircle } from "lucide-react";

import { BASIC_PRICE_EGP } from "@/app/offer-config";
import { PaymentMethods } from "@/components/payment-methods";
import { formatDate } from "@/lib/format";
import type { ContentTrack } from "@/lib/types";
import { activationWhatsAppHref } from "@/lib/whatsapp";

/**
 * قفل التجربة أو انتهاء السنة.
 * الطالب الجديد بيوصل هنا من /content مش من /pending، فلوحة التجربة
 * هي المكان اللي يشوف فيه السعر وأرقام الدفع.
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

  if (mode === "expired") {
    return (
      <section className="card mb-6 px-4 py-4 sm:px-5">
        <h2 className="text-sm font-semibold text-ink">
          {en ? "The yearly package has ended" : "باقة السنة خلّصت"}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-ink-2">
          {en
            ? `Access from the basic package stopped${until ? ` on ${until}` : ""}. Lessons the teacher opened for you one by one are still there. Message on WhatsApp if you still have an exam.`
            : `صلاحية الباقة الأساسية وقفت${until ? ` يوم ${until}` : ""}. الدروس اللي المدرّس فاتحها لك لوحدها لسه موجودة. لو لسه عندك امتحان، ابعت على واتساب.`}
        </p>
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

  return (
    <section className="card mb-6 px-4 py-4 sm:px-5">
      <h2 className="text-sm font-semibold text-ink">
        {en ? "The rest of the course is locked" : "باقي المنهج مقفول"}
      </h2>
      <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-2">
        {en
          ? "The first lesson of your track is completely open to try: its video and files, practice set, exam, and question bank. The rest of the lessons, exams, and banks open when the account is activated."
          : "الدرس الأول في مسارك مفتوح تجربته بالكامل: فيديوه وملفاته، وتدريبه، وامتحانه، وبنك أسئلته. باقي الدروس والامتحانات وبنوك الأسئلة بتفتح لما الحساب يتفعّل."}
      </p>

      <div className="mt-4 border-t-[0.5px] border-line pt-4">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">
              {en ? "Basic package" : "الباقة الأساسية"}
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink-2">
              {en
                ? "One payment, valid until the last exam of this school year."
                : "دفعة واحدة، سارية لحد آخر امتحان في السنة الدراسية."}
            </p>
          </div>
          <p className="shrink-0">
            <span className="tnum text-2xl font-semibold text-ink">{BASIC_PRICE_EGP}</span>
            <span className="ms-1.5 text-sm text-ink-2">{en ? "EGP" : "جنيه"}</span>
          </p>
        </div>

        <p className="mb-2 mt-4 text-sm font-medium text-ink">
          {en ? "Pay with one of these" : "حوّل بإحدى الطريقتين"}
        </p>
        <PaymentMethods locale={en ? "en" : "ar"} />

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-2">
          {en
            ? "Send a screenshot of the receipt on WhatsApp. The account is activated after the payment is confirmed, usually the same day."
            : "ابعت صورة الإيصال على واتساب. الحساب بيتفعّل بعد تأكيد الدفع، وغالباً في نفس اليوم."}
        </p>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary mt-4 w-full sm:w-auto"
        >
          <MessageCircle className="size-4" strokeWidth={1.5} />
          {en ? "Send the receipt on WhatsApp" : "ابعت الإيصال على واتساب"}
        </a>
      </div>
    </section>
  );
}
