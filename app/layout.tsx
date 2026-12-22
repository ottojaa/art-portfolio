import type { Metadata } from "next";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { publicSettings } from "@/lib/public/queries";
import { sans, serif } from "./fonts";

// Every page reads the database, so nothing is rendered at build time.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const settings = await publicSettings(db());
  return {
    title: { default: settings.siteName, template: `%s · ${settings.siteName}` },
    robots: settings.searchVisible ? undefined : { index: false, follow: false }
  };
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={t.lang} className={`${serif.variable} ${sans.variable}`}>
      <body style={{ fontFamily: "var(--font-sans)" }}>{children}</body>
    </html>
  );
}
