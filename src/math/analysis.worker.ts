import { runAnalysis, type AnalysisRequest } from './analysis';
import { mathError } from './engine';
self.onmessage = (e: MessageEvent<AnalysisRequest>) => {
  try {
    self.postMessage({ ok: true, result: runAnalysis(e.data) });
  } catch (error) {
    self.postMessage({
      ok: false,
      error: mathError(error),
    });
  }
};
