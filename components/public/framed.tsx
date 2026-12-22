import type { ReactNode } from "react";
import { framing, frameStyle } from "@/lib/public/artwork-facts";
import type { FrameFields } from "@/lib/public/types";

/**
 * A picture inside the frame she entered: the frame and mat as padding in % of the outer width, so the true
 * proportions hold at any size, and glazing as a faint reflection. Unframed works are the picture alone.
 */
export function Framed({ work, children }: { work: FrameFields & { widthCm: number | null; heightCm: number | null }; children: ReactNode }) {
  const f = framing(work);
  if (f.kind === "none") return <>{children}</>;
  return (
    <span className={`fr fr-${f.kind} gl-${f.glazing}`} style={frameStyle(work)}>
      <span className={`fr-mat${f.matCm ? "" : " no-mat"}`}>{children}</span>
      <i className="fr-glass" aria-hidden="true" />
    </span>
  );
}
