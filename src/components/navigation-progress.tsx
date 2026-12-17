"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

import { progressOrigin } from "@/lib/progress-origin";

/** أزرار التنقّل اللي بتستخدم router.push تنادي ده عشان الشريط يتحرك فورًا. */
export const NAV_PROGRESS_EVENT = "pp-nav-progress";

export function beginNavigationProgress() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NAV_PROGRESS_EVENT));
}

export function NavigationProgress() {
  return (
    <Suspense fallback={null}>
      <NavigationProgressBar />
    </Suspense>
  );
}

function NavigationProgressBar() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [phase, setPhase] = useState<"idle" | "run" | "done">("idle");
  const [origin, setOrigin] = useState<"left" | "right">("right");
  const phaseRef = useRef(phase);
  const hideTimer = useRef(0);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    if (phaseRef.current !== "run") return;
    setPhase("done");
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setPhase("idle"), 220);
  }, [pathname, search]);

  useEffect(() => {
    function start() {
      window.clearTimeout(hideTimer.current);
      setOrigin(readingDirection());
      setPhase("run");
    }

    function onClick(event: MouseEvent) {
      if (shouldShowProgress(event)) start();
    }

    const stuck = window.setInterval(() => {
      setPhase((current) => (current === "run" ? "idle" : current));
    }, 12000);

    window.addEventListener(NAV_PROGRESS_EVENT, start);
    document.addEventListener("click", onClick, true);
    return () => {
      window.clearInterval(stuck);
      window.clearTimeout(hideTimer.current);
      window.removeEventListener(NAV_PROGRESS_EVENT, start);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  if (phase === "idle") return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5">
      <div
        className={`nav-progress${origin === "left" ? " origin-left" : ""}${phase === "done" ? " nav-progress-done" : ""}`}
      />
    </div>
  );
}

function readingDirection(): "left" | "right" {
  const shell = document.querySelector("main")?.closest("[dir]")?.getAttribute("dir");
  return progressOrigin(shell, document.documentElement.getAttribute("dir"));
}

function shouldShowProgress(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const target = event.target;
  if (!(target instanceof Element)) return false;
  const anchor = target.closest("a");
  if (!(anchor instanceof HTMLAnchorElement)) return false;
  if (anchor.target === "_blank" || anchor.hasAttribute("download")) return false;
  const href = anchor.getAttribute("href");
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
    return false;
  }

  let url: URL;
  try {
    url = new URL(anchor.href);
  } catch {
    return false;
  }
  if (url.origin !== window.location.origin) return false;
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}
