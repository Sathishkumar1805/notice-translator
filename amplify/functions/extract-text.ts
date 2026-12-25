// Free OCR inside Lambda: tesseract.js for photos, pdfjs for the text layer of PDFs.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker, type Worker } from 'tesseract.js';
import { disagreements, joinSplitAmounts } from '../../shared/reading';

const resolve = (name: string) => createRequire(import.meta.url).resolve(name);

export interface Reading {
  text: string;
  /** Figures the two ways of reading the photo did not agree on. */
  unsure: string[];
}

// Tesseract's two ways of turning a photo into black and white.
const ADAPTIVE = '2'; // copes with shadows and dim light
const PLAIN = '0';
/** Below this confidence the photo is probably sideways or upside down. */
const LOW = 60;

async function read(worker: Worker, image: Buffer, method: string, rotateRadians: number) {
  await worker.setParameters({ thresholding_method: method } as unknown as Parameters<Worker['setParameters']>[0]);
  const { data } = await worker.recognize(image, { rotateRadians });
  return { text: joinSplitAmounts(data.text.trim()), confidence: data.confidence };
}

export async function textFromImage(bytes: Uint8Array): Promise<Reading> {
  // The language data ships with the function, so nothing is downloaded at run time.
  const langPath = join(dirname(resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
  const worker = await createWorker('eng', 1, { langPath, cacheMethod: 'none', gzip: true });
  try {
    const image = Buffer.from(bytes);
    let turn = 0;
    let best = await read(worker, image, ADAPTIVE, turn);
    for (const radians of [-Math.PI / 2, Math.PI / 2, Math.PI]) {
      if (best.confidence >= LOW) break;
      const turned = await read(worker, image, ADAPTIVE, radians);
      if (turned.confidence > best.confidence) [best, turn] = [turned, radians];
    }
    const second = await read(worker, image, PLAIN, turn);
    return { text: best.text, unsure: best.text ? disagreements(best.text, second.text) : [] };
  } finally {
    await worker.terminate();
  }
}

export async function textFromPdf(bytes: Uint8Array): Promise<string> {
  // A copy, because pdfjs takes ownership of the buffer it is given.
  const loading = getDocument({ data: new Uint8Array(bytes), verbosity: VerbosityLevel.ERRORS });
  try {
    const pdf = await loading.promise;
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const content = await (await pdf.getPage(number)).getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''));
    }
    return pages.join('\n\n').trim();
  } finally {
    await loading.destroy();
  }
}
