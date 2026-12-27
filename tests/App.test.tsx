import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { AGENCY_LINK, DISCLAIMER } from '../src/components/ResultView';

const result = {
  summary: { what_it_says: 'You owe a fee.', what_you_must_do: ['Pay it.'], deadline: 'March 5, 2027', amounts: [], agency_contact: null },
  found: [{ kind: 'amount', value: '10.00', raw: '$10' }],
  missing: [{ kind: 'amount', value: '10.00', raw: '$10' }],
  grades: { original: 12.3, rewrite: 4.1 },
  originalText: 'You must pay $10 by March 5, 2027.',
};

function serve(view: unknown) {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('index.json')) return json([]);
    if (url.endsWith('/jobs')) return json({ jobId: 'j', upload: { url: '/up', fields: {} } }, 201);
    if (url === '/up') return new Response(null, { status: 204 });
    if (init?.method === 'POST') return json({}, 202);
    return view === 'pending' ? new Promise<Response>(() => {}) : json(view);
  }));
}

async function upload() {
  render(<App />);
  await userEvent.upload(screen.getByLabelText(/PDF or photo/), new File(['x'], 'n.png', { type: 'image/png' }));
  await userEvent.click(screen.getByRole('button', { name: 'Explain this notice' }));
}

afterEach(() => vi.unstubAllGlobals());

describe('App states', () => {
  it('shows labeled upload controls', () => {
    serve({});
    render(<App />);
    expect(screen.getByRole('button', { name: 'Explain this notice' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Try a sample notice' })).toBeInTheDocument();
  });
  it('clears the chosen file', async () => {
    serve({});
    render(<App />);
    const input = screen.getByLabelText<HTMLInputElement>(/PDF or photo/);
    await userEvent.upload(input, new File(['x'], 'n.png', { type: 'image/png' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(input.files).toHaveLength(0);
    expect(input).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Explain this notice' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument();
  });
  it('announces loading', async () => {
    serve('pending');
    await upload();
    expect(await screen.findByText(/Step 2 of 4: Reading the file/)).toHaveAttribute('aria-live', 'polite');
  });
  it('shows which step is running', async () => {
    serve({ status: 'PROCESSING', stage: 'MASKING' });
    await upload();
    expect(await screen.findByText(/Step 3 of 4/)).toBeInTheDocument();
    expect(screen.getByRole('listitem', { current: 'step' })).toHaveTextContent('Hiding personal details');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
  it('shows the error from the server', async () => {
    serve({ status: 'FAILED', message: 'No readable notice was found. This demo supports English notices only.' });
    await upload();
    expect(await screen.findByText('No readable notice was found. This demo supports English notices only.')).toBeInTheDocument();
  });
  it('highlights the proof, flags an added fact and offers a calendar entry', async () => {
    const originalText = 'Hello. You must pay $10 by March 5, 2027. Goodbye.';
    serve({ status: 'SUCCEEDED', result: {
      ...result, originalText, missing: [],
      summary: { ...result.summary, what_it_says: 'You owe $99.' },
      found: [{ kind: 'deadline', value: '2027-03-05', raw: 'March 5, 2027' }],
    } });
    await upload();
    const show = await screen.findByRole('button', { name: 'Show in letter: March 5, 2027' });
    await userEvent.click(show);
    expect(show).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('mark')).toHaveTextContent('You must pay $10 by March 5, 2027.');
    expect(screen.getByText(/which we could not find/)).toHaveTextContent('$99');
    expect(screen.getByRole('button', { name: 'Add March 5, 2027 to your calendar' })).toBeInTheDocument();
  });
  it('survives a second press when scrolling returns a promise, as newer browsers do', async () => {
    Element.prototype.scrollIntoView = () => Promise.resolve() as unknown as void;
    serve({ status: 'SUCCEEDED', result: { ...result, missing: [] } });
    await upload();
    const [show] = await screen.findAllByRole('button', { name: /Show in letter/ });
    for (let i = 0; i < 3; i++) await userEvent.click(show!);
    expect(screen.getByRole('heading', { name: 'Your summary' })).toBeInTheDocument();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });
  it('shows the result, warning, scores, original text and disclaimer', async () => {
    serve({ status: 'SUCCEEDED', result });
    await upload();
    expect(await screen.findByRole('heading', { name: 'Your summary' })).toHaveFocus();
    expect(screen.getByText(/leaves out 1 item/)).toBeInTheDocument();
    expect(screen.getByText("The summary left this out. These are your letter's own words:")).toBeInTheDocument();
    expect(document.querySelector('q')).toHaveTextContent('You must pay $10 by March 5, 2027');
    expect(screen.getByText('Missing from summary')).toBeInTheDocument();
    expect(screen.getByText('12.3')).toBeInTheDocument();
    expect(screen.getByText('You must pay $10 by March 5, 2027.')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(DISCLAIMER.slice(0, 40)))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /official agency website/ })).toHaveAttribute('href', AGENCY_LINK);
  });
});
