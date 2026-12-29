"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** هيدر ثابت. الخط الفاصل يظهر بعد ما الصفحة تتحرك، من غير ما يغطّي المحتوى. */
export function StickyHeader({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const publish = () => {
      const height = `${Math.ceil(node.getBoundingClientRect().height)}px`;
      document.documentElement.style.setProperty("--app-header-h", height);
      document.documentElement.style.scrollPaddingTop = height;
    };
    publish();
    const observer = new ResizeObserver(publish);
    observer.observe(node);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--app-header-h");
      document.documentElement.style.scrollPaddingTop = "";
    };
  }, []);

  return (
    <header
      ref={ref}
      data-scrolled={scrolled ? "true" : "false"}
      className={cn(
        "sticky top-0 z-20 border-b-[0.5px] bg-page",
        scrolled ? "border-line" : "border-transparent",
        className,
      )}
    >
      {children}
    </header>
  );
}
