import type { ReactNode } from "react";
import { cmsLayout } from "@/lib/auth/guard";
// The public site's own styles, in the public layout's order, and nothing of the CMS: this is the page itself, drawn
// inside the CMS's editors and preview.
import "../../(public)/styles/base.css";
import "../../(public)/styles/sali.css";
import "../../(public)/styles/heroes.css";
import "../../(public)/styles/versions.css";
import "../../(public)/styles/r4.css";
import "../../(public)/styles/site.css";

export const metadata = { robots: { index: false, follow: false } };

export default cmsLayout(async ({ children }: { children: ReactNode }) => <>{children}</>);
