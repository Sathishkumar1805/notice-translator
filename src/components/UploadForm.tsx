import { useEffect, useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import styles from './UploadForm.module.css';

const samplesSchema = z.array(z.object({ file: z.string(), title: z.string(), type: z.string() }));
type Sample = z.infer<typeof samplesSchema>[number];

interface Props {
  busy: boolean;
  onFile: (getFile: () => Promise<File>) => void;
}

export function UploadForm({ busy, onFile }: Props) {
  const [file, setFile] = useState<File>();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [chosen, setChosen] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const clear = () => {
    setFile(undefined);
    if (input.current) {
      input.current.value = '';
      input.current.focus(); // the Clear button disappears, so keep keyboard focus nearby
    }
  };

  useEffect(() => {
    fetch('/samples/index.json')
      .then((r) => r.json())
      .then((data) => setSamples(samplesSchema.parse(data)))
      .catch(() => setSamples([]));
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (file) onFile(async () => file);
  };

  const trySample = () => {
    const sample = samples[chosen];
    if (!sample) return;
    onFile(async () => {
      const response = await fetch(`/samples/${sample.file}`);
      return new File([await response.blob()], sample.file, { type: sample.type });
    });
  };

  return (
    <div className={styles.panels}>
      <form className={styles.panel} onSubmit={submit}>
        <h2>Upload a notice</h2>
        <label htmlFor="notice-file">PDF or photo (JPEG or PNG), up to 10 MB and 10 pages</label>
        <input
          id="notice-file"
          ref={input}
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          onChange={(e) => setFile(e.target.files?.[0])}
          disabled={busy}
        />
        <button type="submit" disabled={busy || !file}>
          Explain this notice
        </button>
        {file && (
          <button type="button" className={styles.secondary} onClick={clear} disabled={busy}>
            Clear selection
          </button>
        )}
      </form>
      <div className={styles.panel}>
        <h2>No notice handy?</h2>
        <label htmlFor="sample">Fictional sample notice</label>
        <select id="sample" value={chosen} onChange={(e) => setChosen(Number(e.target.value))} disabled={busy}>
          {samples.map((s, i) => (
            <option key={s.file} value={i}>
              {s.title}
            </option>
          ))}
        </select>
        <button type="button" onClick={trySample} disabled={busy || samples.length === 0}>
          Try a sample notice
        </button>
      </div>
    </div>
  );
}
