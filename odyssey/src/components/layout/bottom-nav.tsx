"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, CheckCircle2, Compass, BarChart3, Target } from "lucide-react";

/** Exported for the nav/shortcut parity test (C10 / CONS-3). */
export const navItems = [
  { path: "/planner", label: "Schedule", Icon: Calendar },
  { path: "/habits", label: "Habits", Icon: CheckCircle2 },
  { path: "/journey", label: "Journey", Icon: Compass },
  { path: "/stats", label: "Stats", Icon: BarChart3 },
  { path: "/focus", label: "Focus", Icon: Target },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    /* Fully opaque bar (no /97 tint): the owner asked for the chrome to be
       solid, not see-through. No backdrop-blur -- same scroll-jank reason as
       the fixed header. */
    <nav className="fixed bottom-0 w-full z-40 pb-safe bg-surface-container-lowest border-t border-outline/10">
      <div className="h-[var(--app-nav-h)] px-1 flex items-center justify-around max-w-xl sm:max-w-2xl mx-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.path;
          const IconComponent = item.Icon;
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`relative flex flex-col items-center justify-center min-w-[46px] px-1.5 py-1 gap-1 transition-all duration-200 active:scale-90 ${
                isActive
                  ? "text-primary font-bold"
                  : "text-on-surface-variant/70 hover:text-on-surface"
              }`}
            >
              <div className="relative">
                <IconComponent
                  className={`w-5 h-5 transition-transform duration-200 ${
                    isActive ? "stroke-[2.5] scale-110" : "stroke-[1.75]"
                  }`}
                />
                {isActive && (
                  <span className="absolute -inset-1 rounded-full bg-primary/20 blur-xs -z-10 animate-in fade-in zoom-in duration-300" />
                )}
              </div>
              <span
                className={`font-label-sm text-[10px] transition-all duration-200 ${
                  isActive ? "font-bold text-primary" : "font-medium"
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
