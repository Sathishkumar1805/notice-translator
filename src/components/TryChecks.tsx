import { useState, type FormEvent } from 'react';
import { MISTAKES, type Mistake } from '../../shared/mistakes';
import type { Trial } from '../../shared/schema';
import { tryMistake, UserError } from '../api';
import styles from './ResultView.module.css';

export function TryChecks({ jobId }: { jobId: string }) {
  const [mistake, setMistake] = useState<Mistake>('dates_swapped');
  const [state, setState] = useState<{ busy?: boolean; trial?: Trial; message?: string }>({});

  async function run(event: FormEvent) {
    event.preventDefault();
    setState({ busy: true });
    try {
      setState({ trial: await tryMistake(jobId, mistake) });
    } catch (error) {
      setState({ message: error instanceof UserError ? error.message : 'Something went wrong. Please try again.' });
    }
  }
  const { busy, trial, message } = state;
  const caught = !!trial && trial.code.length + trial.reading.length > 0;

  return (
    <section className={styles.card} aria-labelledby="try">
      <h3 id="try">Try to fool the checks</h3>
      <p>Plant a mistake in a copy of this summary and see whether the checks catch it. Your summary above does not change.</p>
      <form onSubmit={run} className={styles.try}>
        <label htmlFor="mistake">Mistake to plant</label>
        <select id="mistake" value={mistake} onChange={(e) => setMistake(e.target.value as Mistake)}>
          {Object.entries(MISTAKES).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" disabled={busy}>
          {busy ? 'Checking…' : 'Plant it'}
        </button>
      </form>
      <div role="status">
        {message && <p>{message}</p>}
        {trial && (
          <>
            <p>
              <strong>We changed:</strong> <q>{trial.before}</q> <strong>to:</strong> <q>{trial.after}</q>
            </p>
            <p className={caught ? styles.ok : styles.missing}>
              <strong>{caught ? 'Caught.' : 'Not caught. This is why you should read your letter.'}</strong>
            </p>
            <h4>Code checks</h4>
            {trial.code.length ? (
              <ul>{trial.code.map((c) => <li key={c}>{c}</li>)}</ul>
            ) : (
              <p>No new warning.</p>
            )}
            <h4>Second AI reading</h4>
            {!trial.readingRan ? (
              <p>Did not run.</p>
            ) : trial.reading.length ? (
              <ul>{trial.reading.map((c) => <li key={c}>Could not match: {c}</li>)}</ul>
            ) : (
              <p>No new doubt.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
