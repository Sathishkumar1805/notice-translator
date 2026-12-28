import { Progress, STEPS } from './components/Progress';
import { ResultView } from './components/ResultView';
import { UploadForm } from './components/UploadForm';
import { useNotice } from './useNotice';

export function App() {
  const { state, process } = useNotice();
  const status = state.phase === 'loading' ? `Step ${state.step + 1} of ${STEPS.length}: ${STEPS[state.step]}…` : state.phase === 'done' ? 'Your summary is ready.' : '';

  return (
    <main>
      <h1>Notice Translator</h1>
      <p>Upload a public government notice and get it in plain English. Demo only: English notices.</p>
      <p>Do not upload documents you are not allowed to share. Uploaded files and results expire within about a day.</p>
      <UploadForm busy={state.phase === 'loading'} onFile={process} />
      {/* The live region stays on the page so screen readers hear every change. */}
      <p role="status" aria-live="polite" className={state.phase === 'loading' ? 'busy' : undefined}>
        {status}
      </p>
      {state.phase === 'loading' && <Progress step={state.step} />}
      <div aria-live="assertive">{state.phase === 'error' && <p className="error">{state.message}</p>}</div>
      {state.phase === 'done' && <ResultView result={state.result} mock={state.mock} jobId={state.jobId} photo={state.photo} />}
    </main>
  );
}
