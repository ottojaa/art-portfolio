"use client";

// The colours a work is found under in the site's colour filter: those found in its main photo, with her
// corrections. Each is a swatch she can take away or put back; missing ones can be added; one button goes back to
// what the photo says.
import { t } from "@/lib/labels";
import { COLOUR_FAMILIES, effectiveColours, type ColourFamily } from "@/lib/photos/families";
import { Icon } from "../icons";
import styles from "./editor.module.css";

/** A representative shade of each colour family, for the swatches only. */
const SHADES: Record<ColourFamily, string> = {
  punainen: "#c0392b",
  oranssi: "#e07b2a",
  keltainen: "#e8c22c",
  "vihreä": "#4f8a3c",
  sininen: "#2f5fa8",
  violetti: "#7d4c9e",
  vaaleanpunainen: "#e59ab5",
  ruskea: "#8a5a3b",
  musta: "#222222",
  valkoinen: "#f7f5f0"
};

interface Props {
  found: string[];
  /** Each family's share of the picture, 0–1. */
  shares: Record<string, number>;
  added: string[];
  removed: string[];
  palette: string[];
  onChange: (added: string[], removed: string[]) => void;
}

export function Colours({ found, shares, added, removed, palette, onChange }: Props) {
  const e = t.studio.editor;
  const shown = effectiveColours(found, added, removed);
  const listed = COLOUR_FAMILIES.filter((f) => shown.includes(f) || (found.includes(f) && removed.includes(f)));
  const addable = COLOUR_FAMILIES.filter((f) => !listed.includes(f));
  const name = (family: ColourFamily) => t.colours[family];
  const share = (family: ColourFamily) => (shares[family] ? e.colourShare(Math.max(1, Math.round(shares[family]! * 100))) : "");

  const toggle = (family: ColourFamily) => {
    if (shown.includes(family)) {
      // Taking away: a found colour is marked removed; one she added is simply no longer added.
      if (added.includes(family)) onChange(added.filter((f) => f !== family), removed);
      else onChange(added, [...removed, family]);
    } else {
      onChange(added, removed.filter((f) => f !== family));
    }
  };

  return (
    <div className={styles.colours}>
      {palette.length ? (
        <div className={styles.palette} aria-label={e.paletteFound} role="img">
          {palette.map((hex) => (
            <span key={hex} style={{ background: hex }} />
          ))}
        </div>
      ) : null}
      {listed.length === 0 && found.length === 0 ? <p className="hint">{e.noColoursYet}</p> : null}
      <ul className={styles.swatches}>
        {listed.map((family) => {
          const on = shown.includes(family);
          return (
            <li key={family}>
              <button
                type="button"
                className={`${styles.swatch} ${on ? "" : styles.swatchOff}`}
                aria-pressed={on}
                aria-label={`${on ? e.colourOn(name(family)) : e.colourOff(name(family))} ${share(family)}`.trim()}
                onClick={() => toggle(family)}
              >
                <span className={styles.chip} style={{ background: SHADES[family] }} />
                <span>{name(family)}</span>
                {share(family) ? <span className={styles.swatchNote}>{share(family)}</span> : null}
                {on ? <Icon name="check" size={18} /> : <Icon name="close" size={16} />}
                {added.includes(family) ? <span className={styles.swatchNote}>{e.colourAdded}</span> : null}
                {!on ? <span className={styles.swatchNote}>{e.colourRemoved}</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
      {addable.length ? (
        <details className={styles.addColour}>
          <summary className="button">
            <Icon name="plus" size={18} />
            {e.addColour}
          </summary>
          <ul className={styles.swatches}>
            {addable.map((family) => (
              <li key={family}>
                <button type="button" className={styles.swatch} onClick={() => onChange([...added, family], removed.filter((f) => f !== family))}>
                  <span className={styles.chip} style={{ background: SHADES[family] }} />
                  <span>{name(family)}</span>
                  {share(family) ? <span className={styles.swatchNote}>{share(family)}</span> : null}
                  <Icon name="plus" size={16} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {added.length || removed.length ? (
        <button type="button" className="quiet" onClick={() => onChange([], [])}>
          <Icon name="restore" size={18} />
          {e.resetColours}
        </button>
      ) : null}
    </div>
  );
}
