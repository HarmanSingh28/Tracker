"use client";

/**
 * Anti-FOUC theme bootstrap (BUG-22).
 *
 * This must execute synchronously from the served HTML, before the body is
 * painted, or the app flashes the wrong theme on every cold load. That is why
 * it is an inline script in <head> and not, say, `next/script` with
 * `strategy="beforeInteractive"`: in the App Router that strategy queues the
 * body into `self.__next_s` and only executes it from `appBootstrap` — after
 * the Next runtime has loaded, i.e. AFTER first paint. FOUC would return.
 *
 * React 19 (16.2+ dev overlay) flags every <script> rendered inside a
 * component with "Scripts inside React components are never executed when
 * rendering on the client" — a false positive here: the browser executes this
 * script from the SSR HTML during parse, and React's client render never
 * needs to run it. The fix is the one next-themes shipped (PR #386): render
 * the script ONLY on the server. On the client this component returns null,
 * React drops the extra server node silently, and the warning never fires.
 * `suppressHydrationWarning` mirrors next-themes' own script.
 *
 * The script body must stay self-contained: it runs before any bundle is
 * parsed, so readString/THEME_STORAGE_KEY/logWarn do not exist here. The key
 * must match THEME_STORAGE_KEY in theme-store.ts.
 */
export function ThemeFoucScript() {
  if (typeof window !== "undefined") return null;
  return (
    <script
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `
          (function() {
            try {
              var stored = localStorage.getItem('odyssey_theme_mode') || 'system';
              var isDark = stored === 'dark' || (stored === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
              var root = document.documentElement;
              root.classList.toggle('dark', isDark);
              root.classList.toggle('light', !isDark);
              root.style.colorScheme = isDark ? 'dark' : 'light';
            } catch (e) { /* private mode / storage disabled */ }
          })();
        `,
      }}
    />
  );
}
