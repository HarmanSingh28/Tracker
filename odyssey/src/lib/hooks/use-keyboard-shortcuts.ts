"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { dismissTopEscape, hasOpenDismissible } from "@/lib/utils/escape-dismiss";

/** C10: 1-5 switch main screens; Escape closes the newest open panel.
 * Exported for the nav/shortcut parity test (CONS-3). */
export const TAB_KEYS: Record<string, string> = {
  "1": "/planner",
  "2": "/habits",
  "3": "/journey",
  "4": "/stats",
  "5": "/focus",
};

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable ||
    target.getAttribute("role") === "textbox"
  );
}

export function useKeyboardShortcuts(): void {
  const pathname = usePathname();
  const router = useRouter();
  // Refs, not effect deps: Next 16's useRouter() is a new object on every
  // navigation (BUG-25), which would re-register this listener constantly.
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);

  useEffect(() => {
    pathnameRef.current = pathname;
    routerRef.current = router;
  }, [pathname, router]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (dismissTopEscape()) {
          event.preventDefault();
          // A panel may have its own Escape listener (the weekly review did);
          // the newest panel alone owns this key press.
          event.stopImmediatePropagation();
        }
        return;
      }
      if (
        event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        event.repeat || isTextEntry(event.target) || hasOpenDismissible()
      ) {
        return;
      }
      const route = TAB_KEYS[event.key];
      if (!route || pathnameRef.current === route) return;
      event.preventDefault();
      routerRef.current.push(route);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
