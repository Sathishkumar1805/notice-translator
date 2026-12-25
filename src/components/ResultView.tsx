import { useEffect, useRef } from 'react';
import type { Item, Result } from '../../shared/schema';
import { missedSentences, TARGET_GRADE } from '../../shared/summarize';
import styles from './ResultView.module.css';

export const DISCLAIMER =
  'This is a plain-language summary, not legal or benefits advice. Check the original letter and the official agency website before acting.';
// A fixed address. A link written by the model is never shown.
export const AGENCY_LINK = 'https://www.usa.gov/agency-index';

const KIND = { date: 'Date', amount: 'Amount', deadline: 'Deadline' } as const;

export function ResultView({ result, mock }: { result: Result; mock: boolean }) {
  const { summary, found, missing, grades, originalText } = result;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [result]);
  // Copied from the letter by code, so it does not depend on the model.
  const quotes = missedSentences(originalText, missing);
  const isMissing = (item: Item) => missing.some((m) => m.kind === item.kind && m.value === item.value);

  return (
    <section aria-labelledby="result-heading">
      <h2 id="result-heading" ref={heading} tabIndex={-1}>
        Your summary
      </h2>
      {mock && <p className={styles.mock}>Mock mode: no AWS services or AI model were used.</p>}
      <p className={styles.disclaimer}>
        {DISCLAIMER}{' '}
        <a href={AGENCY_LINK} target="_blank" rel="noreferrer">
          Find the official agency website (opens in a new tab)
        </a>
      </p>
      {missing.length > 0 && (
        <div className={styles.warning}>
          <p>
            <strong>Warning:</strong> the summary leaves out {missing.length} item{missing.length > 1 ? 's' : ''} from your
            notice: {missing.map((m) => m.raw).join('; ')}.
          </p>
          {quotes.length > 0 ? (
            <>
              <p>Not in the summary. Read this from your letter:</p>
              <ul>
                {quotes.map((quote) => (
                  <li key={quote}>
                    <q>{quote}</q>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>Read the original text.</p>
          )}
        </div>
      )}
      <div className={styles.columns}>
        <article className={styles.card} aria-label="Plain-language summary">
          <h3>What it says</h3>
          <p>{summary.what_it_says}</p>
          <h3>What you must do</h3>
          {summary.what_you_must_do.length ? (
            <ul>
              {summary.what_you_must_do.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          ) : (
            <p>No action is listed.</p>
          )}
          <h3>Deadline</h3>
          <p>{summary.deadline ?? 'None listed.'}</p>
          <h3>Amounts</h3>
          {summary.amounts.length ? (
            <ul>
              {summary.amounts.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          ) : (
            <p>None listed.</p>
          )}
          <h3>Agency contact</h3>
          <p>{summary.agency_contact ?? 'None listed.'}</p>
        </article>
        <article className={styles.card} aria-label="Original text">
          <h3>Original text</h3>
          <pre className={styles.original} tabIndex={0}>
            {originalText}
          </pre>
        </article>
      </div>

      <div className={styles.columns}>
        <section className={styles.card} aria-labelledby="checks">
          <h3 id="checks">Dates and amounts check</h3>
          {found.length === 0 ? (
            <p>No dates or amounts were found in the original.</p>
          ) : (
            <ul className={styles.checks}>
              {found.map((item) => (
                <li key={`${item.kind}-${item.value}`} className={isMissing(item) ? styles.missing : styles.ok}>
                  <span aria-hidden="true">{isMissing(item) ? '✗' : '✓'}</span> {KIND[item.kind]}: {item.raw} —{' '}
                  <strong>{isMissing(item) ? 'Missing from summary' : 'In summary'}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={styles.card} aria-labelledby="reading">
          <h3 id="reading">Reading grade level</h3>
          <dl className={styles.grades}>
            <div>
              <dt>Original</dt>
              <dd>{grades.original}</dd>
            </div>
            <div>
              <dt>Summary</dt>
              <dd>{grades.rewrite}</dd>
            </div>
          </dl>
          <p>
            {grades.rewrite <= TARGET_GRADE
              ? `The summary meets the target of grade ${TARGET_GRADE} or lower.`
              : `The summary is above the target of grade ${TARGET_GRADE}.`}{' '}
            Flesch-Kincaid estimate.
          </p>
        </section>
      </div>
    </section>
  );
}
