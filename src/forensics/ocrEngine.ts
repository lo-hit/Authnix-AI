import { createWorker } from 'tesseract.js';

export interface OcrResult {
  text: string;
  confidence: number;
  engineNote: string;
}

/**
 * Runs local Tesseract.js OCR with a strict timeout so offline/sandboxed containers
 * degrade gracefully without blocking or fabricating OCR text.
 */
export async function runImageOcr(
  imageBuffer: Buffer,
  timeoutMs = 12000
): Promise<OcrResult> {
  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    const ocrPromise = (async (): Promise<OcrResult> => {
      worker = await createWorker('eng');
      const { data } = await worker.recognize(imageBuffer);
      const cleanText = (data.text || '').trim();
      const confidence = Math.max(0, Math.min(100, Math.round(data.confidence || 0)));
      return {
        text: cleanText,
        confidence,
        engineNote: cleanText
          ? `Tesseract.js OCR completed with ${confidence}% mean character confidence.`
          : 'Tesseract.js completed but detected no readable text characters.',
      };
    })();

    const timeoutPromise = new Promise<OcrResult>((resolve) => {
      setTimeout(() => {
        resolve({
          text: '',
          confidence: 0,
          engineNote:
            'Local OCR engine timed out (traineddata network fetch unavailable in current environment). Visual forensics completed independently.',
        });
      }, timeoutMs);
    });

    return await Promise.race([ocrPromise, timeoutPromise]);
  } catch (err) {
    return {
      text: '',
      confidence: 0,
      engineNote: `Local OCR unavailable: ${err instanceof Error ? err.message : 'worker initialization failed'}.`,
    };
  } finally {
    if (worker) {
      try {
        await (worker as Awaited<ReturnType<typeof createWorker>>).terminate();
      } catch {
        // ignore termination cleanup errors
      }
    }
  }
}
