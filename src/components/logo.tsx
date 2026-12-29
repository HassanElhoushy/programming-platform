import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

type Locale = "ar" | "en";

function logoSrc(locale: Locale, tone: "light" | "dark") {
  const lang = locale === "en" ? "en" : "ar";
  return `/brand/logo-${lang}-${tone}.svg`;
}

/**
 * شعار الحوشي. العربي للمسار العربي، والإنجليزي لمسار اللغات.
 * النسختان الفاتحة والداكنة موجودتان معاً، والوضع هو اللي يختار الظاهرة.
 */
export function Logo({
  className,
  locale = "ar",
}: {
  className?: string;
  locale?: Locale;
  tone?: "ink" | "invert";
}) {
  const label = locale === "en" ? brand.en.short : brand.ar.short;
  return (
    <span className={cn("inline-flex shrink-0 items-center", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoSrc(locale, "light")}
        alt=""
        className="h-8 w-auto dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={logoSrc(locale, "dark")}
        alt=""
        className="hidden h-8 w-auto dark:block"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function LogoWordmark({
  className,
  locale = "ar",
}: {
  className?: string;
  label?: string;
  tone?: "ink" | "invert";
  locale?: Locale;
}) {
  return <Logo className={className} locale={locale} />;
}
