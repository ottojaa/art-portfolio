"use client";

// One work's wall in each colour version and its own room, in the artwork editor, with the work's page drawn beside
// them from the form as she changes it. They are part of the work's edits: a public work keeps them waiting for its
// Julkaise like any other change.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { NavPage } from "@/components/public/site-header";
import { framePath } from "@/components/preview/protocol";
import type { CmsArtwork } from "@/lib/artworks/cms-view";
import { artworkInput } from "@/lib/artworks/input";
import { previewArtwork } from "@/lib/artworks/preview";
import { BANDS, BAND_KEYS, COLOUR_VERSIONS, WALLS, WALL_KEYS, type ColourVersion, type RoomSettings, type SiteSettings } from "@/lib/documents/content";
import { t, te } from "@/lib/labels";
import { accentOf, wallFor } from "@/lib/site/colour";
import { Swatches, Switch, type Swatch } from "./controls";
import { PageFrame } from "./editor-shell";
import { RoomControls } from "./room-controls";
import { autoSwatch } from "./walls";
import styles from "./builder.module.css";

const a = te.artworkLook;
const b = te.builder;
const wallName = (key: string) => (t.room.walls as Record<string, string>)[key] ?? key;

/** The fields of the artwork form this part changes. Colours are hex; "" is automatic. */
export interface ArtworkLookValues {
  wallColour: string;
  valoTint: string;
  bandColour: string;
  room: RoomSettings | null;
}

const FIELD: Record<ColourVersion, "wallColour" | "valoTint" | "bandColour"> = { huoneet: "wallColour", valo: "valoTint", graafinen: "bandColour" };
/** The widths the page is drawn at, then shrunk to fit: a phone's, readable as it is, or a computer's. */
const DRAW_WIDTH = { phone: 400, computer: 1280 } as const;

function options(version: ColourVersion, autoHex: string | null): Swatch[] {
  const auto = autoSwatch(autoHex, "");
  if (version === "graafinen") return [auto, ...BAND_KEYS.map((k) => ({ value: BANDS[k], name: b.walls.bands[k], hex: BANDS[k] }))];
  return [auto, ...WALL_KEYS.map((k) => ({ value: WALLS[k], name: wallName(k), hex: WALLS[k] }))];
}

export function ArtworkLook({
  artwork,
  values,
  form,
  site,
  menu,
  onChange
}: {
  artwork: CmsArtwork;
  values: ArtworkLookValues;
  /** The whole form, as the server takes it, for the page beside. */
  form: unknown;
  site: SiteSettings;
  menu: NavPage[];
  onChange: (update: Partial<ArtworkLookValues>) => void;
}) {
  const [version, setVersion] = useState<ColourVersion>(site.colourVersion);
  const [width, setWidth] = useState<keyof typeof DRAW_WIDTH>("phone");
  const widthName = useId();
  const versionName = useId();
  const main = artwork.photos.find((p) => p.isMain) ?? artwork.photos[0];
  const colours = main?.averageColour ? { averageColour: main.averageColour, palette: main.palette ?? [] } : null;
  const autoHex: Record<ColourVersion, string | null> = {
    huoneet: colours ? wallFor(colours) : null,
    valo: colours ? accentOf(colours) : null,
    graafinen: colours ? accentOf(colours) : null
  };

  // The page beside: drawn from the form when it reads as a work (a half-typed number doesn't), else as saved.
  const work = useMemo(() => {
    const parsed = artworkInput.safeParse(form);
    return previewArtwork(artwork, parsed.success ? parsed.data : artwork.input);
  }, [artwork, form]);
  const message = useMemo(() => ({ settings: site, menu, version, work }), [site, menu, version, work]);

  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / DRAW_WIDTH[width]));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);

  const hasSize = Boolean(work.widthCm && work.heightCm);

  return (
    <div className={styles.artworkLook}>
      <p className="hint">{a.hint}</p>
      {COLOUR_VERSIONS.map((v) => (
        <Swatches
          key={v}
          label={`${b.walls[v]} · ${t.settings.colourVersions[v]}`}
          value={values[FIELD[v]]}
          options={options(v, autoHex[v])}
          note={a.autoNote[v]}
          onChange={(value) => {
            setVersion(v);
            onChange({ [FIELD[v]]: value });
          }}
        />
      ))}
      <Switch
        label={a.ownRoom}
        hint={a.ownRoomHint}
        checked={values.room !== null}
        onChange={(on) => onChange({ room: on ? structuredClone(site.room) : null })}
      />
      {values.room ? <RoomControls room={values.room} onChange={(_label, room) => onChange({ room })} /> : null}
      {!hasSize ? <p className="hint">{a.noSize}</p> : null}

      <div className={styles.artworkPreview}>
        <fieldset className={styles.control}>
          <legend className={styles.label}>{a.previewVersion}</legend>
          <div className={styles.pillRow}>
            {COLOUR_VERSIONS.map((v) => (
              <label key={v} className={styles.pillOption}>
                <input type="radio" name={versionName} checked={version === v} onChange={() => setVersion(v)} />
                <span>{t.settings.colourVersions[v]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className={styles.control}>
          <legend className={styles.label}>{te.preview.width}</legend>
          <div className={styles.pillRow}>
            {(["phone", "computer"] as const).map((w) => (
              <label key={w} className={styles.pillOption}>
                <input type="radio" name={widthName} checked={width === w} onChange={() => setWidth(w)} />
                <span>{w === "phone" ? te.preview.phone : te.preview.computer}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div ref={stage} className={styles.artworkFrame} aria-label={a.preview}>
          <div className={styles.artworkScaled} style={{ width: DRAW_WIDTH[width], height: `${100 / scale}%`, transform: `scale(${scale})` }}>
            <PageFrame src={`${framePath(`/teokset/${artwork.slug}`)}?muokkaa=1`} message={message} />
          </div>
        </div>
      </div>
    </div>
  );
}
