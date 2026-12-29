"use client";

import { Moon, Sun } from "lucide-react";

import { THEME_STORAGE_KEY } from "@/lib/theme";
import { cn } from "@/lib/utils";

function applyTheme(theme: "light" | "dark") {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* التخزين مقفول: المظهر يتغيّر في الصفحة الحالية فقط */
  }
}

export function ThemeToggle({
  locale = "ar",
  className,
}: {
  locale?: "ar" | "en";
  className?: string;
}) {
  const en = locale === "en";

  function toggle() {
    const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
    applyTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "inline-flex items-center rounded-full border-[0.5px] border-line bg-surface p-1 text-ink-2",
        className,
      )}
      aria-label={en ? "Switch light and dark mode" : "تبديل الوضع الفاتح والداكن"}
      title={en ? "Light / dark" : "فاتح / داكن"}
    >
      <span className="grid size-8 place-items-center rounded-full bg-brand text-on-brand dark:bg-transparent dark:text-ink-2">
        <Sun className="size-4" strokeWidth={1.75} />
      </span>
      <span className="grid size-8 place-items-center rounded-full dark:bg-brand dark:text-on-brand">
        <Moon className="size-4" strokeWidth={1.75} />
      </span>
    </button>
  );
}
