import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { codeFlags } from '../../shared/checks';
import { MISTAKES, plant, type Mistake } from '../../shared/mistakes';
import { jobIdSchema, type Trial } from '../../shared/schema';
import { claimsOf } from '../../shared/verify';
import { db, env, getJob, logged } from './common';
import { secondReading } from './reading';

/** Each try costs a model call, so one job gets only this many. */
export const MAX_TRIES = 12;

const bodySchema = z.object({ mistake: z.enum(Object.keys(MISTAKES) as [Mistake, ...Mistake[]]) }).strict();

const reply = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': env('APP_ORIGIN'), 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

/** Plants one fixed kind of mistake in a finished summary and reports what the checks say. The job is not changed. */
export const handler = logged<APIGatewayProxyEvent, APIGatewayProxyResult>(
  'try', (e) => e.pathParameters?.id, async (event) => {
    let json: unknown;
    try {
      json = JSON.parse(event.body ?? '');
    } catch {
      return reply(400, { message: 'Choose a mistake from the list.' });
    }
    const body = bodySchema.safeParse(json);
    const id = jobIdSchema.safeParse(event.pathParameters?.id);
    if (!body.success) return reply(400, { message: 'Choose a mistake from the list.' });
    const job = id.success ? await getJob(id.data) : undefined;
    if (!job?.best || job.status !== 'SUCCEEDED' || job.expiresAt * 1000 <= Date.now()) return reply(404, { message: 'Not found.' });

    const { summary, sources } = job.best;
    const planted = plant(summary, body.data.mistake, sources);
    if (!planted) return reply(422, { message: 'This summary has nothing to change in that way. Pick another mistake.' });

    try {
      await db.send(new UpdateCommand({
        TableName: env('TABLE_NAME'),
        Key: { jobId: job.jobId },
        UpdateExpression: 'ADD tries :one',
        ConditionExpression: 'attribute_not_exists(tries) OR tries < :max',
        ExpressionAttributeValues: { ':one': 1, ':max': MAX_TRIES },
      }));
    } catch (error) {
      if ((error as Error).name !== 'ConditionalCheckFailedException') throw error;
      return reply(429, { message: 'You have used all the tries for this notice.' });
    }

    // Only warnings and doubts that the real summary did not already have count as catching the mistake.
    const original = job.originalText ?? '';
    const already = new Set(codeFlags(original, summary, sources));
    const oldClaims = new Set(claimsOf(summary));
    const reading = await secondReading(job, planted.summary);
    return reply(200, {
      before: planted.before,
      after: planted.after,
      code: codeFlags(original, planted.summary, planted.sources).filter((f) => !already.has(f)),
      reading: (reading.doubts ?? []).filter((d) => !oldClaims.has(d)),
      readingRan: reading.meaningChecked ?? false,
    } satisfies Trial);
  });
