import styles from './Progress.module.css';

/** One entry for the upload, then one for each backend stage. */
export const STEPS = ['Uploading your notice', 'Reading the file', 'Hiding personal details', 'Writing and checking the summary'];

export function Progress({ step }: { step: number }) {
  return (
    <div className={styles.progress}>
      {/* No value: the bar moves for as long as work is running. */}
      <progress aria-label="Working on your notice" />
      <ol>
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined} className={i === step ? styles.current : undefined}>
            {i < step ? '✓ ' : ''}
            {label}
            {i < step && <span className={styles.done}> (done)</span>}
          </li>
        ))}
      </ol>
      <p>This can take up to a minute.</p>
    </div>
  );
}
