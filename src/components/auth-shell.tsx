import type { ReactNode } from "react";
import Link from "next/link";

import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { brand } from "@/lib/brand";

export function AuthShell({
  title,
  subtitle,
  quietTitle = false,
  locale = "ar",
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  quietTitle?: boolean;
  locale?: "ar" | "en";
  children: ReactNode;
  footer?: ReactNode;
}) {
  const brandName = locale === "en" ? brand.en.short : brand.ar.short;
  const homeLabel = locale === "en" ? "Home" : "الصفحة الرئيسية";

  return (
    <main className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="absolute end-4 top-4 z-20">
        <ThemeToggle locale={locale} />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-7 flex flex-col items-center gap-3 text-center">
          <Link
            href="/"
            className="flex flex-col items-center gap-3 text-ink"
            aria-label={homeLabel}
          >
            <Logo locale={locale} className="[&_img]:h-10" />
            {title === brandName || title === brand.ar.short ? (
              <h1 className="sr-only">{title}</h1>
            ) : (
              <span className="sr-only">{brandName}</span>
            )}
          </Link>
          {title === brandName || title === brand.ar.short ? (
            subtitle ? <p className="text-sm text-ink-2">{subtitle}</p> : null
          ) : (
            <div>
              <h1 className={quietTitle ? "text-sm text-ink-2" : "text-lg font-semibold text-ink"}>
                {title}
              </h1>
              {subtitle ? (
                <p className="mt-1 text-sm text-ink-2">{subtitle}</p>
              ) : null}
            </div>
          )}
        </div>

        <div className="card px-5 py-6">{children}</div>

        {footer ? (
          <div className="mt-5 text-center text-sm text-ink-2">{footer}</div>
        ) : null}
      </div>
    </main>
  );
}
