import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir: './tests',
 testMatch: '**/*.spec.ts',
 workers: 1,
 timeout: 120000,
 expect: {timeout:15000},
 use: {
  baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:3100',
  channel: 'chrome',
  viewport: {width:1440,height:1000},
  screenshot: 'only-on-failure',
  trace: 'retain-on-failure',
 },
});
