import { publicPage } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { publicBlockContext } from "@/lib/public/block-context";
import { publicHomeContent } from "@/lib/public/queries";
import { renderBlocks } from "@/lib/public/render-blocks";

export default publicPage(async () => {
  const content = await publicHomeContent(db());
  if (!content) return null;
  return (
    <>
      {content.title ? <h1>{content.title}</h1> : null}
      {await renderBlocks(content.blocks, publicBlockContext)}
    </>
  );
});
