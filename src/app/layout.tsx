import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { Boot } from "@/components/chrome/Boot";
import { Footer } from "@/components/chrome/Footer";
import { Header } from "@/components/chrome/Header";
import { THEME_COLORS, THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

// Variable fonts, self-hosted by next/font at build. Bricolage keeps its optical-size and width
// axes (design.md 3.2); weight is omitted so the full variable range loads as one file.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  display: "swap",
  variable: "--font-bricolage",
  adjustFontFallback: true,
});
const geist = Geist({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist",
});
const geistMono = Geist_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "Tanjil Ahmed | Full-Stack Software Engineer",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${bricolage.variable} ${geist.variable} ${geistMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        {/* No-JS fallback only: noscript content is never parsed into elements when scripting is on,
            so it cannot collide with the meta the inline script creates. */}
        <noscript>
          <meta name="theme-color" content={THEME_COLORS.dark} />
        </noscript>
      </head>
      <body className="min-h-dvh bg-bg font-sans text-fg-2 antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Boot />
        <Header />
        <div id="top">
          {children}
          <Footer />
        </div>
      </body>
    </html>
  );
}
