import {
  generateMysteryCaseWithReport,
  type GenerateMysteryOptions,
  type MysteryGenerationResult,
} from './mysteryGenerator';
import type { WorkerResponseMessage } from './mystery.worker';

/**
 * Generates and verifies a mystery case asynchronously via Web Worker when
 * supported by the browser, falling back seamlessly to the main thread in
 * headless/test environments or restricted CSP contexts.
 */
export async function generateCaseAsync(
  options: GenerateMysteryOptions,
): Promise<MysteryGenerationResult> {
  if (typeof Worker === 'undefined') {
    return generateMysteryCaseWithReport(options);
  }

  return new Promise<MysteryGenerationResult>((resolve) => {
    let worker: Worker | null = null;
    const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const fallbackToMainThread = () => {
      if (worker) {
        worker.terminate();
        worker = null;
      }
      resolve(generateMysteryCaseWithReport(options));
    };

    const timer = setTimeout(fallbackToMainThread, 6000);

    try {
      worker = new Worker(new URL('./mystery.worker.ts', import.meta.url), {
        type: 'module',
      });

      worker.onmessage = (event: MessageEvent<WorkerResponseMessage>) => {
        if (event.data.requestId !== requestId) return;
        clearTimeout(timer);
        worker?.terminate();
        if (event.data.ok && event.data.result) {
          resolve(event.data.result);
        } else {
          resolve(generateMysteryCaseWithReport(options));
        }
      };

      worker.onerror = () => {
        clearTimeout(timer);
        fallbackToMainThread();
      };

      worker.postMessage({ requestId, options });
    } catch {
      clearTimeout(timer);
      fallbackToMainThread();
    }
  });
}
