import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { DM_Sans, Geist_Mono, Great_Vibes } from "next/font/google";
import { Providers } from "@/components/providers";
import { Shell } from "@/components/shell";
import { TINT_BOOT } from "@/lib/tint";
import "./globals.css";

const sans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm",
});

const mono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

const script = Great_Vibes({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-script",
});

export const metadata: Metadata = {
  title: {
    default: "Sync",
    template: "%s · Sync",
  },
  description: "Sync, da venda ao envio.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${sans.variable} ${mono.variable} ${script.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full">
        <script dangerouslySetInnerHTML={{ __html: TINT_BOOT }} />
        <Providers>
          <Suspense fallback={<div className="min-h-svh bg-background" />}>
            <Shell>{children}</Shell>
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}
