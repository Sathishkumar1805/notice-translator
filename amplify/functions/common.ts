import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { ErrorCode } from '../../shared/errors';
import type { Placeholders } from '../../shared/mask';
import type { Layout } from '../../shared/photo';
import type { Stage } from '../../shared/schema';
import type { Evaluated, RetryState } from '../../shared/summarize';

export const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

export const env = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`missing environment variable ${name}`);
  return value;
};

export interface Job {
  jobId: string;
  status: 'CREATED' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  contentType: string;
  expiresAt: number;
  originalText?: string;
  unsure?: string[];
  layout?: Layout;
  doubts?: string[];
  meaningChecked?: boolean;
  maskedText?: string;
  placeholders?: Placeholders;
  latest?: Evaluated;
  best?: Evaluated;
  retry?: RetryState;
  errorCode?: ErrorCode;
  stage?: Stage;
}

export interface State {
  jobId: string;
  kind?: 'image' | 'pdf';
  errorCode?: ErrorCode;
  retry?: boolean;
  system?: boolean;
}

export const uploadKey = (jobId: string) => `uploads/${jobId}`;

export async function getJob(jobId: string): Promise<Job | undefined> {
  const out = await db.send(new GetCommand({ TableName: env('TABLE_NAME'), Key: { jobId }, ConsistentRead: true }));
  return out.Item as Job | undefined;
}

export async function requireJob(jobId: string): Promise<Job> {
  const job = await getJob(jobId);
  if (!job) throw new Error('job not found');
  return job;
}

export async function updateJob(jobId: string, values: Partial<Job>): Promise<void> {
  const entries = Object.entries(values).filter(([, v]) => v !== undefined);
  await db.send(new UpdateCommand({
    TableName: env('TABLE_NAME'),
    Key: { jobId },
    UpdateExpression: `SET ${entries.map((_, i) => `#k${i} = :v${i}`).join(', ')}`,
    ConditionExpression: 'attribute_exists(jobId)',
    ExpressionAttributeNames: Object.fromEntries(entries.map(([k], i) => [`#k${i}`, k])),
    ExpressionAttributeValues: Object.fromEntries(entries.map(([, v], i) => [`:v${i}`, v])),
  }));
}

/** Logs only the job ID, timing, numbers and error names. Never notice text. */
export const log = (fields: Record<string, string | number | boolean | undefined>) => console.log(JSON.stringify(fields));

export function logged<E, R>(name: string, idOf: (event: E) => string | undefined, run: (event: E) => Promise<R>) {
  return async (event: E): Promise<R> => {
    const started = Date.now();
    try {
      const result = await run(event);
      log({ fn: name, jobId: idOf(event), ms: Date.now() - started });
      return result;
    } catch (error) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';
      log({ fn: name, jobId: idOf(event), ms: Date.now() - started, error: errorName });
      // Rethrow with the name only: a message could carry part of the input.
      const clean = new Error(errorName);
      clean.name = errorName;
      throw clean;
    }
  };
}
