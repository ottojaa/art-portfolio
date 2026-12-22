"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/labels";

const NAME_KEY = "sydan-nimi";

/** The heart: a name (remembered on this device) and a toggle. It learns only whether this device has hearted. */
export function HeartButton({ artworkId }: { artworkId: string }) {
  const [hearted, setHearted] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (nameInput.current) nameInput.current.value = localStorage.getItem(NAME_KEY) ?? "";
    fetch(`/api/sydan?teos=${encodeURIComponent(artworkId)}`)
      .then((response) => response.json())
      .then((body: { hearted: string[] }) => setHearted(body.hearted.includes(artworkId)))
      .catch(() => setHearted(false));
  }, [artworkId]);

  async function toggle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const website = String(form.get("website") ?? "");
    const name = String(form.get("name") ?? localStorage.getItem(NAME_KEY) ?? "");
    if (!hearted && !name.trim()) {
      setMessage(t.hearts.nameRequired);
      return;
    }
    const response = await fetch("/api/sydan", {
      method: hearted ? "DELETE" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ artworkId, name: name.trim(), website })
    });
    if (response.status === 429) {
      setMessage(t.hearts.tooMany);
      return;
    }
    if (response.ok) {
      localStorage.setItem(NAME_KEY, name.trim());
      setHearted(!hearted);
      setMessage("");
    }
  }

  return (
    <form onSubmit={toggle}>
      {hearted ? null : (
        <label>
          {t.hearts.yourName} <input ref={nameInput} name="name" maxLength={80} required />
        </label>
      )}
      {/* Left empty by people; filled in by bots. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-10000px" }} />
      <button type="submit" disabled={hearted === null}>
        {hearted ? `♥ ${t.hearts.takeBack}` : `♡ ${t.hearts.give}`}
      </button>
      {message ? <p role="alert">{message}</p> : null}
    </form>
  );
}
