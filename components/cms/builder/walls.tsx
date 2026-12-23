"use client";

// The colour choices the panel offers, with their names, from the same tables the site paints with.
import { BANDS, BAND_KEYS, COLOUR_VERSIONS, HOME_WALLS, WALLS, WALL_KEYS, type ColourVersion, type SurfaceWalls } from "@/lib/documents/content";
import { PANORAMA_EXTRA } from "@/lib/heroes/readability";
import { t, te } from "@/lib/labels";
import { Swatches, type Swatch } from "./controls";
import styles from "./builder.module.css";

const b = te.builder;
const wallName = (key: string) => (t.room.walls as Record<string, string>)[key] ?? key;

export const autoSwatch = (hex: string | null = null, value = "auto"): Swatch => ({ value, name: b.auto, hex, auto: true });
export const herWalls = (): Swatch[] => WALL_KEYS.map((k) => ({ value: k, name: wallName(k), hex: WALLS[k] }));
export const bandSwatches = (): Swatch[] => BAND_KEYS.map((k) => ({ value: k, name: b.walls.bands[k], hex: BANDS[k] }));
export const homeWalls = (): Swatch[] => (Object.keys(HOME_WALLS) as (keyof typeof HOME_WALLS)[]).map((k) => ({ value: k, name: wallName(k), hex: HOME_WALLS[k] }));
export const panoramaBackgrounds = (autoHex: string | null): Swatch[] => [
  autoSwatch(autoHex),
  ...herWalls(),
  ...(Object.keys(PANORAMA_EXTRA) as (keyof typeof PANORAMA_EXTRA)[]).map((k) => ({ value: k, name: b.hero.bgNames[k], hex: PANORAMA_EXTRA[k] }))
];

/** The swatches for one colour version's surface choice. */
export const versionSwatches = (version: ColourVersion, autoHex: string | null = null): Swatch[] =>
  version === "graafinen" ? [autoSwatch(autoHex), ...bandSwatches()] : [autoSwatch(autoHex), ...herWalls()];

/**
 * A block's or page's colour, one choice per colour version: the version in use first, the others folded away (each
 * keeps its own choice).
 */
export function SurfaceWallsControl({
  walls,
  version,
  onChange,
  notes = b.walls.autoNote
}: {
  walls: SurfaceWalls;
  version: ColourVersion;
  onChange: (walls: SurfaceWalls) => void;
  notes?: Record<ColourVersion, string>;
}) {
  const control = (v: ColourVersion) => (
    <Swatches
      key={v}
      label={`${b.walls[v]} · ${t.settings.colourVersions[v]}`}
      value={walls[v]}
      options={versionSwatches(v)}
      note={notes[v]}
      onChange={(value) => onChange({ ...walls, [v]: value } as SurfaceWalls)}
    />
  );
  return (
    <>
      {control(version)}
      <details className={styles.others}>
        <summary>{b.walls.others}</summary>
        <p className="hint">{b.walls.othersHint}</p>
        {COLOUR_VERSIONS.filter((v) => v !== version).map(control)}
      </details>
    </>
  );
}
