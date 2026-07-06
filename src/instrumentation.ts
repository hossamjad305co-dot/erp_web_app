/**
 * Next.js Instrumentation Hook
 *
 * This file is auto-discovered by Next.js and its `register` function
 * is called once when the server starts, before it handles any requests.
 *
 * @see https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateConfig } = await import('./services/config');
    validateConfig();

    const { registerDefaultPlugins } = await import('./services/reports/plugins/default-reports');
    registerDefaultPlugins();
  }
}
