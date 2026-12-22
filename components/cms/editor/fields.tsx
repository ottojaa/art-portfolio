"use client";

// The editor's field pieces: a labelled input with its error beside it, a row of choices, and a section that
// opens. Every input has a real label; an error is tied to its input with aria-describedby.
import { useId, type ReactNode } from "react";
import styles from "./editor.module.css";

interface TextProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  inputMode?: "text" | "numeric" | "decimal";
  list?: string;
  suffix?: string;
  multiline?: boolean;
  rows?: number;
  autoComplete?: string;
  className?: string;
  name?: string;
  placeholder?: string;
}

export function TextField({ label, value, onChange, error, hint, inputMode, list, suffix, multiline, rows = 3, className, name, placeholder }: TextProps) {
  const id = useId();
  const described = [hint ? `${id}-hint` : "", error?.trim() ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  const common = {
    id,
    name,
    value,
    placeholder,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value)
  };
  return (
    <div className={`${styles.field} ${className ?? ""}`}>
      <label htmlFor={id}>{label}</label>
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
      <div className={suffix ? styles.withSuffix : undefined}>
        {multiline ? (
          <textarea {...common} rows={rows} />
        ) : (
          <input {...common} type="text" inputMode={inputMode} list={list} autoComplete="off" enterKeyHint="next" />
        )}
        {suffix ? <span className={styles.suffix}>{suffix}</span> : null}
      </div>
      {error?.trim() ? (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A choice of one, as a row of large buttons (a radio group underneath). */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <fieldset className={styles.choice}>
      <legend>{label}</legend>
      <div className={styles.pills}>
        {options.map(([option, text]) => (
          <label key={option} className={styles.pill}>
            <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Several at once, as toggles. */
export function Toggles({ label, values, options, onChange }: { label: string; values: string[]; options: [string, string][]; onChange: (values: string[]) => void }) {
  return (
    <fieldset className={styles.choice}>
      <legend>{label}</legend>
      <div className={styles.pills}>
        {options.map(([option, text]) => (
          <label key={option} className={styles.pill}>
            <input
              type="checkbox"
              checked={values.includes(option)}
              onChange={(event) => onChange(event.target.checked ? [...values, option] : values.filter((v) => v !== option))}
            />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (checked: boolean) => void; hint?: string }) {
  return (
    <label className={styles.check}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {hint ? <span className={`hint ${styles.checkHint}`}>{hint}</span> : null}
      </span>
    </label>
  );
}

/** A group of fields that opens and closes, with what it holds summed up while closed. */
export function Section({ title, summary, children, open, id }: { title: string; summary?: string; children: ReactNode; open?: boolean; id?: string }) {
  return (
    <details className={styles.section} open={open} id={id}>
      <summary className={styles.sectionSummary}>
        <span className={styles.sectionTitle}>{title}</span>
        {summary ? <span className={styles.sectionValue}>{summary}</span> : null}
      </summary>
      <div className={styles.sectionBody}>{children}</div>
    </details>
  );
}
