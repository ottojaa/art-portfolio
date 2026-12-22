"use client";

// The visitor's name for hearts (remembered on this device) and the site's one message line. Hearts themselves are
// stored by the server against an anonymous device cookie; this keeps only the name.

const NAME_KEY = "sydan-nimi";
type Listener = () => void;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

let asking: { resolve: (name: string | null) => void } | null = null;
let message = { text: "", id: 0 };

export const heartStore = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  name(): string {
    try {
      return localStorage.getItem(NAME_KEY) ?? "";
    } catch {
      return "";
    }
  },
  setName(name: string) {
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // Private mode without storage: the name lasts for this page only.
    }
    emit();
  },
  /** Opens the name dialog; resolves with the name, or null if the visitor cancels. */
  askName(): Promise<string | null> {
    asking?.resolve(null);
    return new Promise((resolve) => {
      asking = { resolve };
      emit();
    });
  },
  asking: () => asking !== null,
  answer(name: string | null) {
    const pendingAsk = asking;
    asking = null;
    pendingAsk?.resolve(name);
    emit();
  },
  toast(text: string) {
    message = { text, id: message.id + 1 };
    emit();
  },
  message: () => message
};
