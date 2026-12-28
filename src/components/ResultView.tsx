import { useEffect, useRef, useState } from 'react';
import { deadlineCalendar } from '../../shared/calendar';
import { explain, longDate, workedDates } from '../../shared/dates';
import { findInvented, type Range } from '../../shared/evidence';
import { extractItems } from '../../shared/extract';
import { proofOf } from '../../shared/proof';
import { findMixups } from '../../shared/roles';
import type { Item, Result } from '../../shared/schema';
import { missedSentences, TARGET_GRADE } from '../../shared/summarize';
import { PhotoProof } from './PhotoProof';
import styles from './ResultView.module.css';
import { TryChecks } from './TryChecks';

export const DISCLAIMER =
  'This is a plain-language summary, not legal or benefits advice. Check the original letter and the official agency website before acting.';
// A fixed address. A link written by the model is never shown.
export const AGENCY_LINK = 'https://www.usa.gov/agency-index';

const NONE: Range[] = [];
const KIND = { date: 'Date', amount: 'Amount', deadline: 'Deadline', contact: 'Contact' } as const;

/** The letter, with the chosen sentences marked. */
function Letter({ text, ranges, keepPage }: { text: string; ranges: Range[]; keepPage: boolean }) {
  const first = useRef<HTMLElement>(null);
  useEffect(() => {
    // The braces matter: newer browsers return a promise here, and React would call it as a cleanup and crash.
    const mark = first.current;
    if (!mark) return;
    if (!keepPage) return void mark.scrollIntoView?.({ block: 'center' });
    // Under a photo only the text box scrolls, so the marked photo stays on screen.
    const box = mark.parentElement!;
    box.scrollTop += mark.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3;
  }, [ranges, keepPage]);
  let at = 0;
  return (
    <pre className={styles.original} tabIndex={0}>
      {ranges.flatMap(([start, end], i) => {
        const before = text.slice(at, start);
        at = end;
        return [before, <mark key={start} ref={i === 0 ? first : undefined}>{text.slice(start, end)}</mark>];
      })}
      {text.slice(at)}
    </pre>
  );
}

function download(date: string) {
  const file = deadlineCalendar(date, DISCLAIMER, `${crypto.randomUUID()}@notice-translator`);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([file], { type: 'text/calendar' }));
  link.download = `deadline-${date}.ics`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function ResultView({ result, mock, jobId, photo }: { result: Result; mock: boolean; jobId?: string; photo?: Blob }) {
  const { layout, summary, found, missing, grades, originalText, unsure = [], doubts = [], meaningChecked, sources } = result;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [result]);
  // Copied from the letter by code, so it does not depend on the model.
  const quotes = missedSentences(originalText, missing);
  // A figure the photo reader doubted is covered by the "Hard to read" box, not called invented.
  const doubted = new Set(extractItems(unsure.join('. ')).map((i) => i.value));
  const invented = findInvented(originalText, summary).filter((i) => !doubted.has(i.value));
  const mixups = findMixups(originalText, summary);
  const [shown, setShown] = useState<{ line: string; ranges: Range[]; of: Result }>();
  const current = shown?.of === result ? shown : undefined;
  const dated = found.filter((i) => i.kind === 'deadline' && /^\d{4}-/.test(i.value));
  const worked = workedDates(originalText);
  /** A summary line, with a button when the letter has a sentence to show for it. */
  const proven = (line: string) => {
    const { ranges, backed } = proofOf(originalText, line, sources);
    return (
      <>
        {line}
        {ranges.length > 0 && (
          <button
            type="button"
            className={styles.proof}
            aria-label={`Show in letter: ${line}`}
            aria-pressed={current?.line === line}
            onClick={() => setShown(current?.line === line ? undefined : { line, ranges, of: result })}
          >
            Show in letter
          </button>
        )}
        {!backed && <span className={styles.unbacked}>The source sentence does not match. Check your letter.</span>}
      </>
    );
  };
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
      <p className={styles.scope}>
        <strong>Checks look for mistakes but cannot catch all of them.</strong> Read your letter before you act.
      </p>
      {unsure.length > 0 && (
        <div className={styles.warning}>
          <p>
            <strong>Hard to read:</strong> we are not sure about {unsure.join('; ')}. Compare every date and amount with your
            paper letter, or take a clearer photo.
          </p>
        </div>
      )}
      {missing.length > 0 && (
        <div className={styles.warning}>
          <p>
            <strong>Warning:</strong> the summary leaves out {missing.length} item{missing.length > 1 ? 's' : ''} from your
            notice: {missing.map((m) => m.raw).join('; ')}.
          </p>
          <p>{quotes.length > 0 ? 'The sentence from your letter is added to the summary below.' : 'Read the original text.'}</p>
        </div>
      )}
      {invented.length > 0 && (
        <div className={styles.warning}>
          <p>
            <strong>Check this:</strong> the summary mentions {invented.map((i) => i.raw).join('; ')}, which we could not find
            in your letter. Trust the letter.
          </p>
        </div>
      )}
      {mixups.length + doubts.length > 0 && (
        <div className={styles.warning}>
          {mixups.length > 0 && (
            <>
              <p>
                <strong>Possible mix-up:</strong>
              </p>
              <ul>
                {mixups.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </>
          )}
          {doubts.length > 0 && (
            <>
              <p>
                <strong>Second reading:</strong> an AI check could not match these statements to your letter.
              </p>
              <ul>
                {doubts.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      <p role="status" className={styles.hidden}>
        {current ? 'The matching sentence is highlighted in the original text.' : ''}
      </p>
      <div className={styles.columns}>
        <article className={styles.card} aria-label="Plain-language summary">
          <h3>What it says</h3>
          <p>{proven(summary.what_it_says)}</p>
          <h3>What you must do</h3>
          {summary.what_you_must_do.length ? (
            <ul>
              {summary.what_you_must_do.map((step) => (
                <li key={step}>{proven(step)}</li>
              ))}
            </ul>
          ) : (
            <p>No action is listed.</p>
          )}
          <h3>Deadline</h3>
          <p>{summary.deadline ? proven(summary.deadline) : 'None listed.'}</p>
          {dated.map((d) => (
            <button key={d.value} type="button" className={styles.calendar} onClick={() => download(d.value)}>
              Add {d.raw} to your calendar
            </button>
          ))}
          {worked.map((w) => (
            <div key={w.date} className={styles.worked}>
              <p>
                <strong>Date worked out from "{w.phrase}":</strong> {explain(w)}
              </p>
              <p>
                {w.assumed
                  ? 'Your letter does not say when the count starts. We used the date on the letter. Check with the agency.'
                  : 'Your letter does not print this date. Check it before you rely on it.'}
              </p>
              {!dated.some((d) => d.value === w.date) && (
                <button type="button" className={styles.calendar} onClick={() => download(w.date)}>
                  Add {longDate(w.date)} to your calendar
                </button>
              )}
            </div>
          ))}
          <h3>Amounts</h3>
          {summary.amounts.length ? (
            <ul>
              {summary.amounts.map((a) => (
                <li key={a}>{proven(a)}</li>
              ))}
            </ul>
          ) : (
            <p>None listed.</p>
          )}
          <h3>Agency contact</h3>
          <p>{summary.agency_contact ? proven(summary.agency_contact) : 'None listed.'}</p>
          {quotes.length > 0 && (
            <>
              <h3>Also in your letter</h3>
              <p>The summary left this out. These are your letter's own words:</p>
              <ul>
                {quotes.map((quote) => (
                  <li key={quote}>
                    <q>{quote}</q>
                  </li>
                ))}
              </ul>
            </>
          )}
        </article>
        <article className={styles.card} aria-label="Original text">
          {photo && layout ? (
            <>
              <h3>Your letter</h3>
              <PhotoProof photo={photo} layout={layout} ranges={current?.ranges ?? NONE} />
              <h3>Text we read from it</h3>
            </>
          ) : (
            <h3>Original text</h3>
          )}
          <Letter text={originalText} ranges={current?.ranges ?? NONE} keepPage={!!(photo && layout)} />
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
          {invented.length > 0 ? (
            <p>Not found in your letter: {invented.map((i) => i.raw).join('; ')}.</p>
          ) : (
            unsure.length === 0 && <p>No date or amount was found in the summary that is not in your letter.</p>
          )}
          {meaningChecked === false && <p>The second AI reading did not run this time.</p>}
          {meaningChecked && doubts.length === 0 && <p>A second AI reading raised no doubts. It can miss things.</p>}
          <p>Dates, amounts and contacts are checked by code. Read the letter for everything else.</p>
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
      {jobId && !mock && <TryChecks jobId={jobId} />}
    </section>
  );
}
