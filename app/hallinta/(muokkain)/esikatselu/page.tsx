import { PreviewScreen } from "@/components/cms/builder/preview-screen";
import { cmsPage } from "@/lib/auth/guard";

/** Only the site's own addresses: `/`, a page, all works, one work. */
const cleanPath = (value: unknown) => {
  const path = typeof value === "string" ? value : "/";
  return /^\/[a-z0-9\-/]*$/i.test(path) && !path.startsWith("//") && !path.startsWith("/hallinta") ? path : "/";
};

/** Back to the CMS page she came from. */
const cleanBack = (value: unknown) => (typeof value === "string" && /^\/hallinta(\/[a-z0-9\-/]*)?$/i.test(value) && !value.includes("esikatselu") ? value : "/hallinta");

export default cmsPage(async ({ searchParams }) => {
  const search = await searchParams;
  return <PreviewScreen path={cleanPath(search.polku)} back={cleanBack(search.takaisin)} />;
});
