import {
  generateMysteryCaseWithReport,
  type GenerateMysteryOptions,
  type MysteryGenerationResult,
} from './mysteryGenerator';

export interface WorkerRequestMessage {
  requestId: string;
  options: GenerateMysteryOptions;
}

export interface WorkerResponseMessage {
  requestId: string;
  ok: boolean;
  result?: MysteryGenerationResult;
  error?: string;
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequestMessage>) => void) | null;
  postMessage: (message: WorkerResponseMessage) => void;
};

workerScope.onmessage = (event: MessageEvent<WorkerRequestMessage>) => {
  const { requestId, options } = event.data;
  try {
    const result = generateMysteryCaseWithReport(options);
    workerScope.postMessage({ requestId, ok: true, result });
  } catch (err) {
    workerScope.postMessage({
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker generation error',
    });
  }
};
