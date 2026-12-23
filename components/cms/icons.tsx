// The CMS's few icons, drawn in one line weight. Always beside a text label, or with one for screen readers.
import type { SVGProps } from "react";

const paths = {
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  phone: "M8 3h8v18H8zM11 18h2",
  desktop: "M3 5h18v11H3zM9 20h6M12 16v4",
  home: "M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z",
  artworks: "M4 5h16v14H4zM4 15l4.5-4 3.5 3 3-2.5L20 15",
  plus: "M12 5v14M5 12h14",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  pages: "M7 4h7l4 4v12H7zM14 4v4h4",
  settings: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  bin: "M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13",
  key: "M14 10a4 4 0 1 0-3.9 4.9L10 15H8v2H6v2H4v-3l5.1-5.1A4 4 0 0 0 14 10z",
  external: "M14 5h5v5M19 5l-8 8M17 14v5H5V7h5",
  signOut: "M15 12H4M8 8l-4 4 4 4M13 4h6v16h-6",
  pencil: "M5 19l1-4L16 5l3 3L9 18zM14 7l3 3",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  eyeOff: "M4 4l16 16M10.6 6A9.6 9.6 0 0 1 12 5.5C18 5.5 21.5 12 21.5 12a17 17 0 0 1-3 3.7M7 7.5A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.5-1.2",
  clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2",
  gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7S10.5 3.5 8 4.5 9 7 12 7zm0 0s1.5-3.5 4-2.5S15 7 12 7z",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  left: "M15 18l-6-6 6-6",
  right: "M9 6l6 6-6 6",
  camera: "M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  image: "M4 5h16v14H4zM9 10a1.5 1.5 0 1 0 0-.01M4 17l5-5 4 4 2.5-2.5L20 17",
  crop: "M7 3v14h14M3 7h14v14",
  check: "M5 12.5l4.5 4.5L19 7.5",
  star: "M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20",
  close: "M6 6l12 12M18 6 6 18",
  alert: "M12 4 3 20h18zM12 10v4.5M12 17.5h.01",
  restore: "M5 12a7 7 0 1 0 2-4.9M5 4v4h4",
  upload: "M12 16V5M7 10l5-5 5 5M5 19h14",
  wifiOff: "M3 3l18 18M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 4-2.3M19 12.9a10 10 0 0 0-3.5-2.1M12 19.5h.01"
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 22, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" || name === "grip" ? 3.2 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={paths[name]} />
    </svg>
  );
}
