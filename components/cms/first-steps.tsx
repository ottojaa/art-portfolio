// Hello on a new site: three steps, each a link that ticks itself off (lib/first-steps.ts says when).
import Link from "next/link";
import { closeFirstStepsAction } from "@/app/hallinta/_actions/first-steps";
import type { FirstSteps as Steps } from "@/lib/first-steps";
import { te } from "@/lib/labels";
import { Icon } from "./icons";
import styles from "./first-steps.module.css";

const f = te.firstSteps;

export function FirstSteps({ steps }: { steps: Steps }) {
  const { painting, name, home } = steps;
  const list = [
    {
      key: "painting",
      done: painting.done,
      href: painting.draft ? `/hallinta/teokset/${painting.draft.id}` : painting.done ? "/hallinta/teokset" : "/hallinta/teokset/uusi",
      title: f.painting,
      hint: painting.done ? f.paintingDone : painting.draft ? f.paintingWaiting(painting.draft.title) : f.paintingHint
    },
    { key: "name", done: name.done, href: "/hallinta/asetukset", title: f.name, hint: name.done ? f.nameDone : name.waiting ? f.nameWaiting : f.nameHint },
    { key: "home", done: home.done, href: `/hallinta/sivut/${home.id}`, title: f.home, hint: home.done ? f.homeDone : home.waiting ? f.homeWaiting : f.homeHint }
  ];
  return (
    <section className={styles.steps} aria-labelledby="alkuun">
      <h2 id="alkuun" className={styles.title}>
        {f.title}
      </h2>
      <ol className={styles.list}>
        {list.map((step, i) => (
          <li key={step.key}>
            <Link href={step.href} className={styles.step} data-done={step.done || undefined}>
              <span className={styles.mark} aria-hidden="true">
                {step.done ? <Icon name="check" size={24} /> : i + 1}
              </span>
              <span>
                <span className={styles.name}>
                  {step.title}
                  {step.done ? <span className="visually-hidden"> ({f.done})</span> : null}
                </span>
                <span className={styles.hint}>{step.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
      <form action={closeFirstStepsAction} className={styles.foot}>
        <button type="submit" className={`quiet ${styles.close}`}>
          {f.close}
        </button>
      </form>
    </section>
  );
}
