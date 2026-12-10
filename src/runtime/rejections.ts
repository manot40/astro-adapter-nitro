import { AsyncLocalStorage } from 'node:async_hooks';

interface Logger {
  error(message: string): void;
}
interface RequestContext {
  url: string;
  logger: Logger;
}
type Runner = <T>(ctx: RequestContext, fn: () => Promise<T>) => Promise<T>;

let runner: Runner | undefined;

const format = (reason: unknown) => (reason instanceof Error ? reason.stack || reason.message : String(reason));

/**
 * Logs unhandled rejections with the URL of the request that caused them, as
 * `@astrojs/node` does. Installs one listener per process.
 */
export function installRejectionLogging(fallbackLogger: Logger): Runner {
  if (runner) return runner;
  const proc = (globalThis as { process?: NodeJS.Process }).process;
  if (typeof proc?.on !== 'function') {
    runner = (_ctx, fn) => fn();
    return runner;
  }
  const storage = new AsyncLocalStorage<RequestContext>();
  proc.on('unhandledRejection', (reason) => {
    const store = storage.getStore();
    if (!store) {
      fallbackLogger.error(`Unhandled rejection outside request context\n${format(reason)}`);
      proc.exitCode = 1;
      return;
    }
    store.logger.error(`Unhandled rejection while rendering ${store.url}\n${format(reason)}`);
  });
  runner = (ctx, fn) => storage.run(ctx, fn);
  return runner;
}
