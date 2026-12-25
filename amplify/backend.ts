import { defineBackend } from '@aws-amplify/backend';
import { NoticeService } from './custom/notice';
import { Ops } from './custom/ops';

const backend = defineBackend({});
const stack = backend.createStack('notice');

// Set these in the shell for the sandbox, or in the Amplify console for a branch.
const appOrigin = (process.env.APP_ORIGIN ?? 'http://localhost:5173').replace(/\/$/, '');
if (process.env.AWS_BRANCH && !process.env.APP_ORIGIN) throw new Error('APP_ORIGIN must be set for branch deployments');

const notice = new NoticeService(stack, 'Notice', {
  appOrigin,
  modelId: process.env.BEDROCK_MODEL_ID ?? 'us.amazon.nova-2-lite-v1:0',
});
new Ops(stack, 'Ops', { functions: notice.functions, stateMachine: notice.stateMachine, alertEmail: process.env.BUDGET_EMAIL });

backend.addOutput({ custom: { apiUrl: notice.api.url } });
