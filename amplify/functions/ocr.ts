import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Layout } from '../../shared/photo';
import { env, log, logged, updateJob, uploadKey, type State } from './common';
import { textFromImage, textFromPdf } from './extract-text';

const s3 = new S3Client({});

export const handler = logged<State, State>('ocr', (e) => e.jobId, async ({ jobId, kind }) => {
  await updateJob(jobId, { stage: 'READING' });
  const object = await s3.send(new GetObjectCommand({ Bucket: env('BUCKET_NAME'), Key: uploadKey(jobId) }));
  const bytes = await object.Body!.transformToByteArray();
  let text: string;
  let unsure: string[] = [];
  let layout: Layout | undefined;
  try {
    if (kind === 'pdf') text = await textFromPdf(bytes);
    else ({ text, unsure, layout } = await textFromImage(bytes));
  } catch {
    return { jobId, errorCode: 'OCR_FAILED' };
  }
  log({ fn: 'ocr', jobId, kind, characters: text.length, unsure: unsure.length });
  if (!text) return { jobId, errorCode: 'NO_TEXT' };
  await updateJob(jobId, { originalText: text, unsure, layout });
  return { jobId };
});
