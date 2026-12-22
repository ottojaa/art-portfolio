import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { quadrantImage, runScript, servedTestDatabase } from "./helpers";

describe("pnpm seed:demo", () => {
  it("fills an empty database through the photo pipeline, once, and never in production", async () => {
    const folder = await fs.mkdtemp(path.join(os.tmpdir(), "seed-demo-"));
    const storage = await fs.mkdtemp(path.join(os.tmpdir(), "seed-storage-"));
    const served = await servedTestDatabase();
    try {
      await quadrantImage(600, 400).jpeg().toFile(path.join(folder, "a.jpg"));
      await quadrantImage(400, 600).png().toFile(path.join(folder, "b.png"));
      await fs.writeFile(
        path.join(folder, "demo.json"),
        JSON.stringify({
          settings: { siteName: "Elämän värit" },
          home: { title: "", blocks: [{ type: "teksti", props: { title: "Tervetuloa", body: "Hei." } }, { type: "viimeksi-lisatyt", props: {} }] },
          pages: [{ title: "Taiteilijasta", blocks: [{ type: "teksti", props: { body: "Tekstiä." } }] }],
          artworks: [
            { file: "a.jpg", title: "Ensimmäinen", widthCm: 60, heightCm: 40, media: ["akryyli"] },
            { file: "b.png", title: "Toinen", widthCm: 40, heightCm: 60, status: "draft", given: true, givenTo: "Joku" }
          ]
        })
      );
      const environment = { DATABASE_URL: served.url, STORAGE_DIR: storage };

      const refused = await runScript("seed-demo.ts", [folder], { ...environment, NODE_ENV: "production" });
      expect(refused.code).toBe(1);
      expect(refused.output).toContain("refuses to run in production");

      const seeded = await runScript("seed-demo.ts", [folder], environment);
      expect(seeded.output).toContain("Done.");
      const works = await served.db.selectFrom("artworks").select(["title", "status"]).orderBy("sort_order").execute();
      expect(works).toEqual([
        { title: "Ensimmäinen", status: "published" },
        { title: "Toinen", status: "draft" }
      ]);
      expect(await served.db.selectFrom("photo_renditions").select("id").execute()).toHaveLength(2);
      expect(await served.db.selectFrom("document_versions").select("id").execute()).toHaveLength(3);

      const again = await runScript("seed-demo.ts", [folder], environment);
      expect(again.code).toBe(1);
      expect(again.output).toContain("not empty");
    } finally {
      await served.close();
      await fs.rm(folder, { recursive: true, force: true });
      await fs.rm(storage, { recursive: true, force: true });
    }
  });
});
