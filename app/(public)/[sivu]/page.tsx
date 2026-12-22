import { notFound } from "next/navigation";
import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { HOME_SLUG } from "@/lib/documents/repo";
import { publicBlockContext } from "@/lib/public/block-context";
import { publicPageContent } from "@/lib/public/queries";
import { renderBlocks } from "@/lib/public/render-blocks";

export default publicPage(async ({ params }: { params: Promise<{ sivu: string }> }) => {
  const { sivu } = await params;
  const content = sivu === HOME_SLUG ? undefined : await publicPageContent(db(), sivu);
  if (!content) notFound();
  return (
    <>
      <h1>{content.title}</h1>
      {await renderBlocks(content.blocks, publicBlockContext)}
    </>
  );
});
