// Free OCR inside Lambda: tesseract.js for photos, pdfjs for the text layer of PDFs.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';

const resolve = (name: string) => createRequire(import.meta.url).resolve(name);

export async function textFromImage(bytes: Uint8Array): Promise<string> {
  // The language data ships with the function, so nothing is downloaded at run time.
  const langPath = join(dirname(resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
  const worker = await createWorker('eng', 1, { langPath, cacheMethod: 'none', gzip: true });
  try {
    const { data } = await worker.recognize(Buffer.from(bytes));
    return data.text.trim();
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
