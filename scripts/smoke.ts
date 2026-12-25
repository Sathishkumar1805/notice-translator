// Sends sample notices through a deployed backend. Each run calls AWS and costs a little.
// Usage: npx tsx scripts/smoke.ts fictional-water-shutoff.png [more files]
import { readFileSync } from 'node:fs';
import { createdJobSchema, jobViewSchema } from '../shared/schema';

const outputs = JSON.parse(readFileSync('amplify_outputs.json', 'utf8')) as { custom: { apiUrl: string } };
const api = outputs.custom.apiUrl.replace(/\/$/, '');

async function json(response: Response): Promise<unknown> {
  const body = await response.text();
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${body.slice(0, 200)}`);
  return JSON.parse(body);
}

for (const file of process.argv.slice(2)) {
  const started = Date.now();
  const bytes = readFileSync(`public/samples/${file}`);
  const contentType = file.endsWith('.pdf') ? 'application/pdf' : 'image/png';
  const { jobId, upload } = createdJobSchema.parse(await json(await fetch(`${api}/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType, size: bytes.length }),
  })));

  const form = new FormData();
  for (const [key, value] of Object.entries(upload.fields)) form.append(key, value);
  form.append('file', new Blob([bytes], { type: contentType }), file);
  const uploaded = await fetch(upload.url, { method: 'POST', body: form });
  if (!uploaded.ok) throw new Error(`upload failed: HTTP ${uploaded.status}`);
  await json(await fetch(`${api}/jobs/${jobId}/start`, { method: 'POST' }));

  let view = jobViewSchema.parse(await json(await fetch(`${api}/jobs/${jobId}`)));
  for (let i = 0; i < 90 && view.status === 'PROCESSING'; i++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    view = jobViewSchema.parse(await json(await fetch(`${api}/jobs/${jobId}`)));
  }

  console.log(`\n== ${file}: ${view.status} in ${((Date.now() - started) / 1000).toFixed(1)}s (job ${jobId})`);
  if (view.message) console.log(view.errorCode, view.message);
  if (view.result) {
    const { summary, missing, grades } = view.result;
    console.log(JSON.stringify(summary, null, 2));
    console.log('grades', grades, 'missing', missing.map((m) => m.raw));
  }
}
