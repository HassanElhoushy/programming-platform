import type { ReactNode } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";

import { signOutAction } from "@/app/actions/auth";
import { LogoWordmark } from "@/components/logo";
import { Nav, type NavItem } from "@/components/nav";
import { StickyHeader } from "@/components/sticky-header";
import { ThemeToggle } from "@/components/theme-toggle";
import { brand } from "@/lib/brand";

export function AppShell({
  items,
  userName,
  homeHref,
  wordmarkTitle = brand.ar.full,
  signOutLabel = "تسجيل الخروج",
  navLabel = "التنقل الرئيسي",
  locale = "ar",
  children,
}: {
  items: NavItem[];
  userName: string;
  homeHref: string;
  wordmark?: string;
  wordmarkTitle?: string;
  signOutLabel?: string;
  navLabel?: string;
  locale?: "ar" | "en";
  children: ReactNode;
}) {
  return (
    <div className="relative z-10 flex min-h-dvh flex-col">
      <StickyHeader>
        <div className="mx-auto w-full max-w-5xl px-4">
          <div className="flex h-14 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <Link href={homeHref} className="shrink-0" title={wordmarkTitle}>
                <LogoWordmark locale={locale} />
              </Link>
              <ThemeToggle locale={locale} className="shrink-0" />
            </div>

            <div className="flex min-w-0 items-center gap-1">
              <span className="max-w-24 truncate text-sm text-ink-2 sm:max-w-40">
                {userName}
              </span>
              <form action={signOutAction} className="shrink-0">
                <button
                  type="submit"
                  className="btn btn-ghost px-2"
                  aria-label={signOutLabel}
                  title={signOutLabel}
                >
                  <LogOut className="size-4" strokeWidth={1.5} />
                </button>
              </form>
            </div>
          </div>

          <div className="pb-1.5">
            <Nav items={items} label={navLabel} />
          </div>
        </div>
      </StickyHeader>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
