// Every block type the page builder knows. Adding one: a file in this folder, and its line here.
// (tests/documents.test.tsx fails if a file here is missing from this list.)
import type { BlockDefinition } from "./define";
import { hero } from "./hero";
import { kaikkiTeokset } from "./kaikki-teokset";
import { kokonaisuus } from "./kokonaisuus";
import { teksti } from "./teksti";
import { viimeksiLisatyt } from "./viimeksi-lisatyt";

export const blockDefinitions: BlockDefinition[] = [hero, viimeksiLisatyt, kokonaisuus, teksti, kaikkiTeokset] as BlockDefinition[];

export function blockDefinition(type: string): BlockDefinition | undefined {
  return blockDefinitions.find((definition) => definition.type === type);
}
