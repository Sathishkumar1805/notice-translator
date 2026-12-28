import { randomUUID } from 'node:crypto';
import { S3Client } from '@aws-sdk/client-s3';
import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { messageFor } from '../../shared/errors';
import { createJobSchema, jobIdSchema, MAX_BYTES, type JobView } from '../../shared/schema';
import { db, env, getJob, logged, updateJob, uploadKey, type Job } from './common';

const s3 = new S3Client({});
const sfn = new SFNClient({});
const TTL_SECONDS = 24 * 60 * 60;

const reply = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': env('APP_ORIGIN'),
    'Cache-Control': 'no-store',
  },
  body: JSON.stringify(body),
});

async function createJob(body: string | null) {
  let json: unknown;
  try {
    json = JSON.parse(body ?? '');
  } catch {
    return reply(400, { message: messageFor('INVALID_FILE') });
  }
  const input = createJobSchema.safeParse(json);
  if (!input.success) return reply(400, { message: messageFor('INVALID_FILE') });

  const jobId = randomUUID();
  const { contentType } = input.data;
  await db.send(new PutCommand({
    TableName: env('TABLE_NAME'),
    Item: { jobId, status: 'CREATED', contentType, expiresAt: Math.floor(Date.now() / 1000) + TTL_SECONDS } satisfies Job,
  }));
  const upload = await createPresignedPost(s3, {
    Bucket: env('BUCKET_NAME'),
    Key: uploadKey(jobId),
    Expires: 300,
    Fields: { 'Content-Type': contentType },
    Conditions: [['content-length-range', 1, MAX_BYTES], ['eq', '$Content-Type', contentType]],
  });
  return reply(201, { jobId, upload });
}

async function startJob(job: Job) {
  if (job.status !== 'CREATED') return reply(409, { message: 'This job has already started.' });
  try {
    // The execution name is the job ID, so a job cannot run twice.
    await sfn.send(new StartExecutionCommand({
      stateMachineArn: env('STATE_MACHINE_ARN'), name: job.jobId, input: JSON.stringify({ jobId: job.jobId }),
    }));
  } catch (error) {
    if ((error as Error).name !== 'ExecutionAlreadyExists') throw error;
  }
  await updateJob(job.jobId, { status: 'PROCESSING' });
  return reply(202, {});
}

function view(job: Job): JobView {
  if (job.status === 'FAILED') return { status: 'FAILED', errorCode: job.errorCode, message: messageFor(job.errorCode) };
  if (job.status !== 'SUCCEEDED' || !job.best) return { status: job.status === 'CREATED' ? 'CREATED' : 'PROCESSING', stage: job.stage };
  return { status: 'SUCCEEDED', result: { ...job.best, originalText: job.originalText ?? '', unsure: job.unsure, layout: job.layout, doubts: job.doubts, meaningChecked: job.meaningChecked } };
}

export const handler = logged<APIGatewayProxyEvent, APIGatewayProxyResult>(
  'api', (e) => e.pathParameters?.id, async (event) => {
    if (event.resource === '/jobs' && event.httpMethod === 'POST') return createJob(event.body);

    const id = jobIdSchema.safeParse(event.pathParameters?.id);
    const job = id.success ? await getJob(id.data) : undefined;
    if (!job) return reply(404, { message: 'Not found.' });
    // TTL deletion is approximate, so check the expiry time here too.
    if (job.expiresAt * 1000 <= Date.now()) return reply(410, { message: messageFor('EXPIRED') });

    if (event.httpMethod === 'POST') return startJob(job);
    return reply(200, view(job));
  });
