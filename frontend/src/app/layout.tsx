import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/common/ToastProvider";

const instrumentSerif = Instrument_Serif({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
});

const ibmPlexSans = IBM_Plex_Sans({
  variable: "--font-sans-plex",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-mono-plex",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "VeriDesk DCM — Kinetic Institutional IPO Terminal",
  description:
    "AU Small Finance Bank Equity Capital Markets & Treasury IPO due diligence, 28-digit Decimal engine, live dual-firewall governance, and IC memo automation.",
};

const THEME_BOOT_SCRIPT = `(function(){try{var v=window.localStorage.getItem("veridesk_theme_v2");var t=v==="light"?"light":"dark";var el=document.documentElement;el.setAttribute("data-theme",t);el.classList.toggle("theme-light",t==="light");}catch(e){document.documentElement.setAttribute("data-theme","dark");document.documentElement.classList.remove("theme-light");}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${instrumentSerif.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          id="veridesk-theme-boot"
          dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }}
        />
      </head>
      <body className="min-h-full bg-[var(--vd-canvas)] text-[var(--vd-ink)] font-sans selection:bg-[var(--vd-brass-soft)] selection:text-[var(--vd-ink)]">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
