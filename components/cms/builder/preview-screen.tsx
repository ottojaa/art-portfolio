"use client";

// The whole site as it will look once she publishes, full screen and without the panel: her drafts of the pages
// and the look, and the works as their Julkaise would make them. Links stay inside the preview; hearts can't be
// given here. At a phone's width or a computer's.
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { framePath, type FrameMessage } from "@/components/preview/protocol";
import { te } from "@/lib/labels";
import { Icon } from "../icons";
import styles from "./builder.module.css";

const p = te.preview;

export function PreviewScreen({ path, back }: { path: string; back: string }) {
  const router = useRouter();
  const [width, setWidth] = useState<"phone" | "computer">("computer");
  const widthName = useId();
  const frame = useRef<HTMLIFrameElement>(null);
  // The address follows the page she browses to, so a reload stays there.
  useEffect(() => {
    const onMessage = (event: MessageEvent<FrameMessage>) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow || event.data?.to !== "editor") return;
      if (event.data.type === "navigated") history.replaceState(history.state, "", `/hallinta/esikatselu?polku=${encodeURIComponent(event.data.path)}&takaisin=${encodeURIComponent(back)}`);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [back]);
  // Back where she came from by address: the frame's own links are in the browser's history too.
  const close = () => router.push(back);
  return (
    <div className={`cms ${styles.preview}`}>
      <header className={styles.previewBar}>
        <h1>{p.title}</h1>
        <p className="hint">{p.lead}</p>
        <fieldset className={styles.previewWidth}>
          <legend className="visually-hidden">{p.width}</legend>
          {(["phone", "computer"] as const).map((w) => (
            <label key={w} className={styles.pillOption}>
              <input type="radio" name={widthName} checked={width === w} onChange={() => setWidth(w)} />
              <span>
                <Icon name={w === "phone" ? "phone" : "desktop"} size={18} />
                {w === "phone" ? p.phone : p.computer}
              </span>
            </label>
          ))}
        </fieldset>
        <button type="button" className="primary" onClick={close}>
          <Icon name="close" size={18} />
          {p.close}
        </button>
      </header>
      <div className={styles.previewStage} data-width={width}>
        <iframe ref={frame} className={styles.frame} src={framePath(path)} title={p.title} />
      </div>
    </div>
  );
}
