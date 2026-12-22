import type { Viewport } from "next";
import { Shell } from "@/components/cms/shell";
import { UploadProvider } from "@/components/cms/upload/upload-queue";
import { cmsLayout } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { t } from "@/lib/labels";
import { publicSettings } from "@/lib/public/queries";
import "@/components/cms/cms.css";

export const metadata = { title: t.cms.title, robots: { index: false, follow: false } };
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#f6f2eb" };

// The pages below check the session themselves too; this only keeps the navigation from showing to anyone else.
export default cmsLayout(async ({ children, session }) => {
  const settings = await publicSettings(db());
  return (
    <Shell siteName={settings.siteName} username={session.username}>
      <UploadProvider>{children}</UploadProvider>
    </Shell>
  );
});
