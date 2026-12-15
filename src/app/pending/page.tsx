import { redirect } from "next/navigation";
import { Clock, Ban } from "lucide-react";

import { signOutAction } from "@/app/actions/auth";
import { AuthShell } from "@/components/auth-shell";
import { getAuthUser, getSessionUser, recordPresence } from "@/lib/auth";

import { BASIC_PRICE_EGP, whatsappHref } from "../offer-config";

export const metadata = { title: "بانتظار الموافقة · منصة البرمجة" };

export default async function PendingPage() {
  const session = await getSessionUser();

  if (!session) {
    const user = await getAuthUser();
    if (!user) redirect("/login");

    // جلسة قائمة بلا ملف مستخدم. لا نحوّل من هنا إلى أي مكان، وإلا عادت
    // حلقة التحويل — بل نشرح الحالة ونتيح الخروج.
    return (
      <AuthShell title="الحساب مش مكتمل">
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <Ban className="size-6 text-ink-3" strokeWidth={1.5} />
          <p className="text-sm leading-relaxed text-ink-2">
            الحساب اتعمل بس بياناته ناقصة على المنصة. سجّل خروج وادخل تاني،
            ولو الرسالة فضلت ظاهرة كلّم المدرّس.
          </p>
          <form action={signOutAction} className="w-full">
            <button type="submit" className="btn btn-secondary w-full">
              تسجيل الخروج
            </button>
          </form>
        </div>
      </AuthShell>
    );
  }

  if (session.profile.role === "admin") redirect("/admin");
  if (session.profile.role === "assistant") {
    if (session.profile.status === "active") redirect("/admin/students");
  } else if (session.profile.status === "active") {
    redirect("/dashboard");
  } else if (session.profile.status === "pending") {
    redirect("/content");
  }

  await recordPresence(session.profile);

  const blocked = session.profile.status === "blocked";
  const Icon = blocked ? Ban : Clock;
  const studentName = session.profile.full_name.trim().split(/\s+/)[0] || session.profile.full_name;
  const trackLabel = session.profile.track === "en" ? "لغات" : "عربي";
  const email = session.email?.trim();
  const whatsappText = [
    `السلام عليكم، أنا ${session.profile.full_name.trim()}، طالب ${trackLabel}.`,
    `عملت حساب على منصة البرمجة برقم ${session.profile.phone}${email ? ` والإيميل ${email}` : ""}.`,
    `ببعت إيصال دفع الباقة الأساسية (${BASIC_PRICE_EGP} جنيه) عشان يتفعّل الحساب بعد تأكيد الدفع.`,
  ].join(" ");
  const whatsappUrl = whatsappHref(whatsappText);

  return (
    <AuthShell title={blocked ? "الحساب موقوف" : "حسابك بانتظار الموافقة"}>
      <div className="flex flex-col items-center gap-4 py-2 text-center">
        <Icon className="size-6 text-ink-3" strokeWidth={1.5} />

        <p className="text-sm leading-relaxed text-ink-2">
          {blocked ? (
            <>حسابك موقوف حالياً. كلّم المدرّس لو تفتكر إن فيه خطأ.</>
          ) : (
            <>
              أهلاً {studentName}، اتعمل حسابك بنجاح. الدرس الأول مجاني. لتفعيل باقي
              مسارك، حوّل <span className="tnum">{BASIC_PRICE_EGP}</span> جنيه عن طريق
              إنستاباي أو فودافون كاش، وابعت صورة الإيصال على واتساب. الحساب بيتفعّل
              بعد تأكيد الدفع، وغالباً في نفس اليوم.
            </>
          )}
        </p>

        {blocked ? (
          <form action={signOutAction} className="w-full">
            <button type="submit" className="btn btn-secondary w-full">
              تسجيل الخروج
            </button>
          </form>
        ) : (
          <div className="flex w-full flex-col">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-center font-medium text-white hover:bg-slate-800"
            >
              <svg viewBox="0 0 24 24" aria-hidden className="size-5">
                <path
                  fill="currentColor"
                  d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"
                />
              </svg>
              ابعت الإيصال على واتساب
            </a>
            <form action={signOutAction} className="w-full">
              <button
                type="submit"
                className="mt-3 w-full rounded-xl border border-slate-200 py-3 font-medium text-slate-600 hover:bg-slate-50"
              >
                تسجيل الخروج
              </button>
            </form>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
