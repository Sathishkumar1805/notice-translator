// MOCK ONLY: a local stand-in for the AWS backend, used by `npm run dev` without a deployment.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import { messageFor } from '../shared/errors';
import { isEnglish } from '../shared/language';
import { mockServices } from '../shared/mockServices';
import type { Layout } from '../shared/photo';
import { runPipeline } from '../shared/pipeline';
import type { JobView } from '../shared/schema';

const jobs = new Map<string, JobView>();

async function bodyOf(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('latin1');
}

async function process(body: string): Promise<JobView> {
  const name = /filename="([^"]+)"/.exec(body)?.[1];
  const samples = JSON.parse(readFileSync('public/samples/index.json', 'utf8')) as { file: string; text: string }[];
  let text = samples.find((s) => s.file === name)?.text;
  // Sample photos are really read, so the marks on the photo can be tried without AWS.
  let layout: Layout | undefined;
  if (text && name!.endsWith('.png')) {
    const { textFromImage } = await import('../amplify/functions/extract-text');
    ({ text, layout } = await textFromImage(readFileSync(`public/samples/${name}`)));
  }
  if (!text) return { status: 'FAILED', message: 'Mock mode can only read the sample notices.' };
  if (!isEnglish(text)) return { status: 'FAILED', errorCode: 'NOT_ENGLISH', message: messageFor('NOT_ENGLISH') };
  const { result } = await runPipeline(text, mockServices);
  return { status: 'SUCCEEDED', mock: true, result: { ...result, originalText: text, layout } };
}

export const mockApi = (): Plugin => ({
  name: 'mock-api',
  configureServer(server) {
    server.middlewares.use('/mock-api', async (req, res) => {
      const [, resource, id, action] = (req.url ?? '').split('?')[0]!.split('/');
      const send = (status: number, value: unknown) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(value));
      };
      if (resource === 'upload' && id) {
        jobs.set(id, await process(await bodyOf(req)));
        return send(200, {});
      }
      if (req.method === 'POST' && !id) {
        const jobId = randomUUID();
        return send(201, { jobId, upload: { url: `/mock-api/upload/${jobId}`, fields: {} } });
      }
      if (action === 'start') return send(202, {});
      const view = id ? jobs.get(id) : undefined;
      return view ? send(200, view) : send(404, { message: 'Not found.' });
    });
  },
});
