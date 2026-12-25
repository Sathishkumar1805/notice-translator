import { GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PDFDocument } from 'pdf-lib';
import { MAX_BYTES, MAX_PAGES } from '../../shared/schema';
import { env, logged, requireJob, uploadKey, type State } from './common';

const s3 = new S3Client({});

export function sniffType(bytes: Uint8Array): string | undefined {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46)) return 'application/pdf';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  return undefined;
}

export const handler = logged<State, State>('validate', (e) => e.jobId, async ({ jobId }) => {
  const job = await requireJob(jobId);
  const target = { Bucket: env('BUCKET_NAME'), Key: uploadKey(jobId) };
  const invalid: State = { jobId, errorCode: 'INVALID_FILE' };

  const head = await s3.send(new HeadObjectCommand(target));
  if (!head.ContentLength || head.ContentLength > MAX_BYTES) return invalid;
  const object = await s3.send(new GetObjectCommand(target));
  const bytes = await object.Body!.transformToByteArray();
  const type = sniffType(bytes);
  if (!type || type !== job.contentType) return invalid;

  if (type !== 'application/pdf') return { jobId, kind: 'image' };
  try {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    return pdf.getPageCount() > MAX_PAGES ? { jobId, errorCode: 'TOO_MANY_PAGES' } : { jobId, kind: 'pdf' };
  } catch {
    return invalid;
  }
});
