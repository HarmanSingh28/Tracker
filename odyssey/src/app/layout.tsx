import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ThemeFoucScript } from "@/components/theme/theme-fouc-script";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-playfair-display",
});

export const metadata: Metadata = {
  title: "Odyssey - Habit & Schedule Tracker",
  description: "Accountability scheduler, habit tracker, journey map and performance analytics",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Odyssey",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <head>
        {/* PERF-10a. These four lines fetched a Google-hosted icon font on every cold
            start - two preconnects plus a render-blocking stylesheet - for a font the app
            never used. All 45 icon-importing files draw with `lucide-react`; the
            `.material-symbols-outlined` class that referenced this font was applied by
            nothing and has been deleted alongside it.

            Inter and Playfair are unaffected: `next/font/google` above already downloads
            and self-hosts those at build time, so they were never an external fetch.

            Removing this is not a subsetting exercise. The font was dead, and the network
            cost was being paid anyway. */}
        {/* Anti-FOUC Theme Script: executes synchronously before DOM paint.
            Rendered server-side only (BUG-22)  -  see theme-fouc-script.tsx for
            why the client branch returns null. */}
        <ThemeFoucScript />
      </head>
      <body className={`${inter.variable} ${playfairDisplay.variable} min-h-screen flex flex-col text-on-surface font-body-md antialiased`} suppressHydrationWarning>
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
