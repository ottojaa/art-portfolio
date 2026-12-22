import type { Viewport } from "next";
import { cmsLayout } from "@/lib/auth/guard";
import { t } from "@/lib/labels";
import "@/components/cms/cms.css";

export const metadata = { title: t.cms.title, robots: { index: false, follow: false } };
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#f6f2eb" };

// The editors fill the screen, without the CMS's menu: the page and its panel need all of it. Each page checks the
// session itself too.
export default cmsLayout(async ({ children }) => <>{children}</>);
