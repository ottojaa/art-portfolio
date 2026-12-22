"use client";

// Undo and redo for everything she does in an editor since she opened it. Each change is a step with a name, so the
// buttons can say what they undo; typing in one field (the same `group`) within a moment is one step, not a letter
// at a time. Undoing is itself a change, so it saves like any other.
import { useCallback, useEffect, useRef, useState } from "react";

interface Step<V> {
  values: V;
  label: string;
  group?: string;
  at: number;
}

const MERGE_MS = 1500;
const LIMIT = 200;

export function useHistory<V>(values: V, setValues: (change: (values: V) => V) => void) {
  const current = useRef(values);
  useEffect(() => {
    current.current = values;
  });
  const past = useRef<Step<V>[]>([]);
  const future = useRef<Step<V>[]>([]);
  // What the buttons say, kept as state: the stacks live in refs so a quick run of changes never reads a stale one.
  const [labels, setLabels] = useState<{ undo: string | null; redo: string | null }>({ undo: null, redo: null });
  const showLabels = useCallback(() => setLabels({ undo: past.current.at(-1)?.label ?? null, redo: future.current.at(-1)?.label ?? null }), []);

  /** One change: `label` names it for the undo button; `group` merges quick changes to the same thing. */
  const change = useCallback(
    (label: string, update: (values: V) => V, group?: string) => {
      const now = Date.now();
      const last = past.current.at(-1);
      if (group && last && last.group === group && now - last.at < MERGE_MS) last.at = now;
      else {
        past.current.push({ values: current.current, label, group, at: now });
        if (past.current.length > LIMIT) past.current.shift();
      }
      future.current = [];
      const next = update(current.current);
      current.current = next;
      setValues(() => next);
      showLabels();
    },
    [setValues, showLabels]
  );

  const travel = useCallback(
    (from: typeof past, to: typeof past): string | null => {
      const step = from.current.pop();
      if (!step) return null;
      to.current.push({ ...step, values: current.current, group: undefined });
      current.current = step.values;
      setValues(() => step.values);
      showLabels();
      return step.label;
    },
    [setValues, showLabels]
  );

  return {
    change,
    undo: useCallback(() => travel(past, future), [travel]),
    redo: useCallback(() => travel(future, past), [travel]),
    undoLabel: labels.undo,
    redoLabel: labels.redo
  };
}
