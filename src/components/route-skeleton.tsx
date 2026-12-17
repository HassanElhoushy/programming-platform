/**
 * هيكل الصفحة وهو بيحمّل. من غير نص عشان العربي والإنجليزي يشوفوا
 * نفس الشكل، ومن غير طلب للقاعدة عشان النقرة ترسم فورًا.
 * الاتجاه منطقي: يمين في العربي وشمال في الإنجليزي من dir الصفحة.
 */

export function RouteSkeleton({
  variant = "list",
}: {
  variant?: "dashboard" | "list" | "detail" | "question" | "select" | "overview";
}) {
  if (variant === "question") return <QuestionSkeleton />;
  if (variant === "dashboard") return <DashboardSkeleton />;
  if (variant === "overview") return <OverviewSkeleton />;
  if (variant === "select") return <SelectSkeleton />;
  if (variant === "detail") return <DetailSkeleton />;
  return <ListSkeleton />;
}

function Bone({ className }: { className: string }) {
  return <div className={`rounded-[6px] bg-line ${className}`} />;
}

function ListSkeleton() {
  return (
    <div aria-busy="true" className="route-skeleton">
      <HeaderBones />
      <div className="flex flex-col gap-2">
        {["w-2/3", "w-1/2", "w-3/5", "w-2/5"].map((width) => (
          <article key={width} className="card px-4 py-3.5">
            <Bone className="h-3 w-24" />
            <Bone className={`mt-2 h-4 ${width}`} />
            <Bone className="mt-2 h-3 w-1/3" />
          </article>
        ))}
      </div>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" className="route-skeleton">
      <Bone className="mb-4 h-4 w-28" />
      <HeaderBones />
      <div className="card mb-3 px-4 py-4">
        <Bone className="h-4 w-1/2" />
        <Bone className="mt-3 h-3 w-full" />
        <Bone className="mt-2 h-3 w-4/5" />
      </div>
      <div className="flex flex-col gap-2">
        <article className="card px-4 py-3.5">
          <Bone className="h-4 w-2/3" />
          <Bone className="mt-2 h-3 w-1/3" />
        </article>
        <article className="card px-4 py-3.5">
          <Bone className="h-4 w-1/2" />
          <Bone className="mt-2 h-3 w-2/5" />
        </article>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" className="route-skeleton">
      <Bone className="mb-6 h-8 w-40" />
      <div className="card mb-8 grid grid-cols-2">
        <div className="px-4 py-3.5">
          <Bone className="h-3 w-16" />
          <Bone className="mt-2 h-6 w-10" />
        </div>
        <div className="border-s-[0.5px] border-line px-4 py-3.5">
          <Bone className="h-3 w-20" />
          <Bone className="mt-2 h-6 w-12" />
        </div>
      </div>
      <Bone className="mb-3 h-4 w-32" />
      <div className="flex flex-col gap-2">
        <article className="card px-4 py-3.5">
          <Bone className="h-4 w-1/2" />
          <Bone className="mt-2 h-3 w-1/3" />
        </article>
        <article className="card px-4 py-3.5">
          <Bone className="h-4 w-2/5" />
          <Bone className="mt-2 h-3 w-1/4" />
        </article>
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" className="route-skeleton">
      <HeaderBones />
      <div className="grid gap-2 sm:grid-cols-2">
        {["a", "b", "c", "d"].map((key) => (
          <article key={key} className="card px-4 py-4">
            <Bone className="h-3 w-28" />
            <Bone className="mt-3 h-7 w-12" />
            <Bone className="mt-2 h-3 w-3/4" />
          </article>
        ))}
      </div>
    </div>
  );
}

function SelectSkeleton() {
  return (
    <div aria-busy="true" className="route-skeleton">
      <Bone className="mb-4 h-4 w-28" />
      <HeaderBones />
      <div className="flex flex-col gap-5">
        {["w-40", "w-32"].map((width) => (
          <section key={width}>
            <div className="mb-2 flex items-center gap-2">
              <Bone className="size-4 shrink-0" />
              <Bone className={`h-4 ${width}`} />
            </div>
            <div className="flex flex-col gap-2">
              <article className="card flex items-center gap-3 px-4 py-3">
                <Bone className="size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Bone className="h-4 w-1/2" />
                  <Bone className="mt-2 h-3 w-1/3" />
                </div>
              </article>
              <article className="card flex items-center gap-3 px-4 py-3">
                <Bone className="size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Bone className="h-4 w-2/5" />
                  <Bone className="mt-2 h-3 w-1/4" />
                </div>
              </article>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function QuestionSkeleton() {
  return (
    <div aria-busy="true" className="route-skeleton">
      <Bone className="mb-4 h-4 w-28" />
      <Bone className="h-3 w-36" />
      <Bone className="mt-2 h-6 w-2/3" />
      <article className="card mt-6 px-4 py-5 sm:px-5">
        <Bone className="h-4 w-full" />
        <Bone className="mt-2 h-4 w-4/5" />
        <div className="mt-5 flex flex-col gap-2">
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
          <Bone className="h-11 w-full" />
        </div>
      </article>
    </div>
  );
}

function HeaderBones() {
  return (
    <div className="mb-6">
      <Bone className="h-7 w-44 max-w-full" />
      <Bone className="mt-2 h-4 w-72 max-w-full" />
    </div>
  );
}
