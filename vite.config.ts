import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { mockApi } from './dev/mockApi';

// Amplify Gen 3 cannot set response headers for a static site, so the policy ships in the page.
// Build only: the dev server needs inline scripts.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://*.execute-api.us-east-2.amazonaws.com https://*.s3.us-east-2.amazonaws.com https://s3.us-east-2.amazonaws.com; object-src 'none'; base-uri 'none'; form-action 'self'";

const securityMeta = (): Plugin => ({
  name: 'security-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head' },
  ],
});

export default defineConfig({
  plugins: [react(), mockApi(), securityMeta()],
  test: { environment: 'jsdom', include: ['tests/**/*.test.{ts,tsx}'], setupFiles: ['tests/setup.ts'] },
});
