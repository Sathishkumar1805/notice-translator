// Synthesizes the backend locally to check it. Creates nothing in AWS.
import { execFileSync } from 'node:child_process';

execFileSync('npx', ['tsx', 'amplify/backend.ts'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    CDK_OUTDIR: 'cdk.out',
    CDK_CONTEXT_JSON: JSON.stringify({
      'amplify-backend-namespace': 'local', 'amplify-backend-name': 'check', 'amplify-backend-type': 'sandbox',
    }),
  },
});
console.log('Synth finished: cdk.out');
