import {
  applyStudentPackageAction,
  revokeStudentPackageAction,
} from "@/app/actions/admin-students";
import { ActionButton } from "@/components/action-button";
import { SectionTitle } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format";
import { schoolYearIsOpen } from "@/lib/school-year";
import type { ContentTrack, UserStatus } from "@/lib/types";

/**
 * ضغطة واحدة للحساب والصلاحية مع بعض.
 * المدة تاريخ السنة الدراسية، مش تاريخ على الطالب.
 * التحكم التفصيلي يفضل للمدرّس تحت البطاقة دي.
 */
export function PackageCard({
  studentId,
  status,
  fullAccess,
  track,
  showGranularHint,
  endsOn,
  yearError,
}: {
  studentId: string;
  status: UserStatus;
  fullAccess: boolean;
  track: ContentTrack;
  showGranularHint: boolean;
  endsOn: string | null;
  yearError: string | null;
}) {
  const trackName = track === "en" ? "اللغات" : "العربي";
  const packageOn = status === "active" && fullAccess;
  const assistantBlocked = !showGranularHint && status === "blocked";
  const showActivate = !packageOn && !assistantBlocked;
  const showRevoke = status === "active" || fullAccess;
  const partial = showActivate && showRevoke;
  const open = schoolYearIsOpen(endsOn);
  const until = endsOn ? formatDate(endsOn) : null;

  const lead = yearError
    ? "مش قادرين نقرأ آخر يوم في السنة. لو الملف لسه متطبقش على قاعدة البيانات، شغّله الأول."
    : packageOn && until && open
      ? `الباقة شغالة: الطالب شايف كل محتوى مسار ${trackName} لغاية ${until} شامل.`
      : packageOn && until && !open
        ? `الباقة متسجّلة على مسار ${trackName}، بس خلّصت يوم ${until}. المحتوى الشامل اتقفل. غيّر آخر يوم في السنة من قائمة الطلبة لو الامتحان لسه جاي، من غير ما تفعّل الطالب تاني.`
        : packageOn
          ? `الباقة متسجّلة على مسار ${trackName}، بس آخر يوم في السنة لسه متحددش. لحد ما يتحدد الصلاحية هتفضل مفتوحة.`
          : until
            ? `التفعيل هيفتح الحساب ويدّي الطالب كل محتوى مسار ${trackName} لغاية ${until} شامل. المسار نفسه ما بيتغيّرش من هنا.`
            : `التفعيل هيفتح الحساب ويدّي الطالب كل محتوى مسار ${trackName}. آخر يوم في السنة لسه متحددش، فالباقة هتفضل مفتوحة لحد ما يتحدد.`;

  const confirm = until
    ? `الحساب هيتفعّل، والطالب هيشوف كل محتوى مسار ${trackName} لغاية ${until} شامل.`
    : `الحساب هيتفعّل، والطالب هيشوف كل محتوى مسار ${trackName}. آخر يوم في السنة لسه متحددش.`;

  return (
    <section className="mb-8">
      <SectionTitle>الباقة الأساسية</SectionTitle>
      <div className="card flex flex-col gap-3 px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-ink-2">{lead}</p>

        {assistantBlocked ? (
          <p className="text-sm leading-relaxed text-ink-2">
            الحساب ده المدرّس موقفه. المساعد يفعّل اللي مستني بس، ومش يقدر يرجّع حساب موقوف.
          </p>
        ) : null}

        {partial && !assistantBlocked ? (
          <p className="text-xs leading-relaxed text-ink-3">
            الحساب نصه مفتوح. فعّل الباقة عشان الفتح يخلّص، أو أوقف الحساب عشان يتقفل خالص.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {showActivate ? (
            <ActionButton
              action={applyStudentPackageAction.bind(null, studentId, "basic")}
              className="btn btn-primary"
              confirm={confirm}
            >
              فعّل الباقة الأساسية
            </ActionButton>
          ) : null}

          {showRevoke ? (
            <ActionButton
              action={revokeStudentPackageAction.bind(null, studentId, "basic")}
              className="btn btn-danger"
              confirm="الحساب هيتوقف، والصلاحية الشاملة هتتشال. درجاته هتفضل محفوظة."
            >
              أوقف الحساب واسحب الباقة
            </ActionButton>
          ) : null}
        </div>

        {showGranularHint ? (
          <p className="text-xs leading-relaxed text-ink-3">
            لو عايز تفعّل الحساب من غير المحتوى، أو تفتح درس واحد، التحكم التفصيلي تحت.
            المساعد يشوف تاريخ انتهاء الباقة ومش يقدر يغيّره.
          </p>
        ) : (
          <p className="text-xs leading-relaxed text-ink-3">
            لو المسار مش هو اللي اتفقوا عليه، سيبه للمدرّس يغيّره قبل التفعيل.
          </p>
        )}
      </div>
    </section>
  );
}
