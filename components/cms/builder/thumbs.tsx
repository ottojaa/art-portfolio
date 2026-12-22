// Little pictures of what each hero style and each kind of section looks like, drawn as plain shapes: a wall, the
// paintings on it and lines for the text. Decorative: the name beside each says what it is.
import type { ReactNode } from "react";

const W = "#e7dfd2";
const DARK = "#2f4a4f";
const ART = ["#c4562f", "#e3c13b", "#2f6db3", "#6e1f2e", "#7a9a6a"];
const TEXT = "#5b544b";

const lines = (x: number, y: number, widths: number[], colour = TEXT) =>
  widths.map((w, i) => <rect key={i} x={x} y={y + i * 7} width={w} height={i === 0 ? 4 : 2.5} rx={1} fill={colour} opacity={i === 0 ? 0.9 : 0.55} />);

function Frame({ children, bg = W }: { children: ReactNode; bg?: string }) {
  return (
    <svg viewBox="0 0 96 60" aria-hidden="true" focusable="false">
      <rect width="96" height="60" rx="5" fill={bg} />
      {children}
    </svg>
  );
}

export const HERO_THUMBS: Record<string, ReactNode> = {
  seina: (
    <Frame bg={DARK}>
      {lines(8, 22, [26, 30, 22], "#f3efe6")}
      <rect x="46" y="12" width="40" height="30" fill={ART[0]} stroke="#f3efe6" strokeWidth="1.5" />
    </Frame>
  ),
  lahikuva: (
    <Frame>
      <rect x="0" y="0" width="60" height="60" rx="5" fill={ART[2]} />
      <circle cx="22" cy="40" r="12" fill={ART[1]} opacity=".8" />
      <circle cx="40" cy="18" r="8" fill={ART[0]} opacity=".7" />
      {lines(66, 22, [22, 24, 18])}
    </Frame>
  ),
  ripustus: (
    <Frame bg="#8d4a3b">
      {lines(8, 10, [30, 34], "#f3efe6")}
      <rect x="10" y="30" width="22" height="18" fill={ART[1]} />
      <rect x="38" y="26" width="16" height="22" fill={ART[2]} />
      <rect x="60" y="32" width="26" height="16" fill={ART[4]} />
    </Frame>
  ),
  varikentta: (
    <Frame>
      <rect x="0" y="0" width="52" height="60" rx="5" fill={ART[0]} />
      <rect x="47" y="0" width="5" height="60" fill={ART[3]} />
      {lines(8, 22, [28, 32, 22], "#fff6ee")}
      <rect x="60" y="14" width="28" height="34" fill={ART[2]} stroke="#fff" strokeWidth="1.5" />
    </Frame>
  ),
  vuorottelu: (
    <Frame bg="#b7bfae">
      {lines(8, 22, [26, 30, 22])}
      <rect x="46" y="12" width="36" height="28" fill={ART[4]} />
      <circle cx="58" cy="50" r="2" fill={TEXT} />
      <circle cx="65" cy="50" r="2" fill={TEXT} opacity=".4" />
      <circle cx="72" cy="50" r="2" fill={TEXT} opacity=".4" />
    </Frame>
  ),
  panoraama: (
    <Frame>
      <rect width="96" height="60" rx="5" fill={ART[2]} />
      <circle cx="20" cy="44" r="18" fill={ART[1]} opacity=".75" />
      <circle cx="78" cy="14" r="14" fill={ART[0]} opacity=".7" />
      <rect x="22" y="20" width="52" height="22" rx="3" fill="#000" opacity=".25" />
      {lines(30, 24, [36, 30, 24], "#fff")}
    </Frame>
  )
};

export const SECTION_THUMBS: Record<string, ReactNode> = {
  hero: HERO_THUMBS.seina,
  "viimeksi-lisatyt": (
    <Frame>
      {lines(8, 8, [30])}
      <rect x="8" y="22" width="20" height="16" fill={ART[0]} />
      <rect x="32" y="18" width="14" height="20" fill={ART[2]} />
      <rect x="50" y="24" width="24" height="14" fill={ART[1]} />
      <rect x="78" y="20" width="12" height="18" fill={ART[3]} />
      <rect x="8" y="46" width="22" height="2" fill={TEXT} opacity=".5" />
    </Frame>
  ),
  kokonaisuus: (
    <Frame bg="#d8c9b1">
      {lines(8, 8, [34, 46])}
      <rect x="10" y="26" width="26" height="22" fill={ART[2]} />
      <rect x="42" y="30" width="18" height="18" fill={ART[0]} />
      <rect x="66" y="26" width="20" height="22" fill={ART[4]} />
    </Frame>
  ),
  teksti: (
    <Frame>
      {lines(18, 10, [40, 60, 56, 60, 44])}
      <rect x="18" y="46" width="2" height="8" fill={ART[0]} />
      <rect x="24" y="48" width="40" height="3" rx="1" fill={TEXT} opacity=".7" />
    </Frame>
  ),
  "kaikki-teokset": (
    <Frame>
      <rect x="8" y="14" width="12" height="10" fill={ART[0]} />
      <rect x="22" y="12" width="9" height="12" fill={ART[2]} />
      <rect x="33" y="15" width="14" height="9" fill={ART[1]} />
      <rect x="49" y="13" width="8" height="11" fill={ART[3]} />
      <rect x="59" y="14" width="12" height="10" fill={ART[4]} />
      <rect x="73" y="12" width="10" height="12" fill={ART[0]} />
      {lines(8, 34, [44, 30])}
    </Frame>
  )
};
