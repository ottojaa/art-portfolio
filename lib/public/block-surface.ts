import type { SurfaceWalls } from "@/lib/documents/content";
import { blockSurface, surfaceAttributes } from "@/lib/site/colour";

/** The attributes a home or text-page block's section carries: its colour in each version, and its key. */
export function blockSection(key: string, title: string, walls: SurfaceWalls, bandIndex: number, defaultWall?: string) {
  return { "data-block": key, "data-block-title": title, ...surfaceAttributes(blockSurface(walls, bandIndex, defaultWall)) };
}
