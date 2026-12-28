// Free OCR inside Lambda: tesseract.js for photos, pdfjs for the text layer of PDFs.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { Jimp, JimpMime } from 'jimp';
import { createWorker, type Worker } from 'tesseract.js';
import { placeWords, type Layout } from '../../shared/photo';
import { disagreements, joinSplitAmounts } from '../../shared/reading';

const resolve = (name: string) => createRequire(import.meta.url).resolve(name);

export interface Reading {
  text: string;
  /** Figures the two ways of reading the photo did not agree on. */
  unsure: string[];
  /** Where each word is on the photo, to show it to the reader. */
  layout?: Layout;
}

// Tesseract's two ways of turning a photo into black and white.
const ADAPTIVE = '2'; // copes with shadows and dim light
const PLAIN = '0';
/** Below this confidence the photo is probably sideways or upside down. */
const LOW = 60;
/** More words than this would not fit in one database record, so the photo is not marked. */
const MARKABLE = 3000;
/** Larger photos are shrunk to this. Print stays sharp, and the function does not run out of memory. */
const MAX_PIXELS = 12_500_000;
/** Smaller photos are enlarged toward this, at most twice. On small print the reader runs words together. */
const SHARP_PIXELS = 4_000_000;

async function read(worker: Worker, image: Buffer, method: string) {
  await worker.setParameters({ thresholding_method: method } as unknown as Parameters<Worker['setParameters']>[0]);
  const { data } = await worker.recognize(image, {}, { text: true, blocks: true });
  const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  return { text: joinSplitAmounts(data.text.trim()), confidence: data.confidence, words };
}

export async function textFromImage(bytes: Uint8Array): Promise<Reading> {
  // The language data ships with the function, so nothing is downloaded at run time.
  const langPath = join(dirname(resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
  const worker = await createWorker('eng', 1, { langPath, cacheMethod: 'none', gzip: true });
  try {
    // Applies the camera's rotation tag, so the size is that of the upright photo.
    // Without it the photo is still read, only not turned or marked.
    // The library's own memory limit is too low for a 24 megapixel phone photo. Jimp.read would drop this option.
    const picture = await Jimp.fromBuffer(Buffer.from(bytes), { 'image/jpeg': { maxMemoryUsageInMB: 1024 } }).catch(() => undefined);
    const pixels = picture ? picture.bitmap.width * picture.bitmap.height : 0;
    if (pixels > MAX_PIXELS) picture!.scale(Math.sqrt(MAX_PIXELS / pixels));
    else if (pixels && pixels < SHARP_PIXELS) picture!.scale(Math.min(2, Math.sqrt(SHARP_PIXELS / pixels)));
    // The reader gets the upright copy: by itself it only understands one of the two ways to write that tag.
    let image: Buffer = picture ? await picture.getBuffer(JimpMime.png) : Buffer.from(bytes);
    let turn: Layout['turn'] = 0;
    let best = await read(worker, image, ADAPTIVE);
    // A turned copy of the whole photo. Turning inside the reader keeps the frame size and cuts off text.
    for (const degrees of [90, 270, 180] as const) {
      if (best.confidence >= LOW || !picture) break;
      // The library turns counterclockwise.
      const copy = await picture.clone().rotate(360 - degrees).getBuffer(JimpMime.png);
      const turned = await read(worker, copy, ADAPTIVE);
      if (turned.confidence > best.confidence) [best, image, turn] = [turned, copy, degrees];
    }
    const second = await read(worker, image, PLAIN);
    let layout: Layout | undefined;
    if (picture && best.words.length <= MARKABLE) {
      const { width, height } = picture.bitmap;
      const [across, down] = turn % 180 === 0 ? [width, height] : [height, width];
      layout = { turn, words: placeWords(best.text, best.words, across, down) };
    }
    return {
      text: best.text,
      unsure: best.text ? disagreements(best.text, second.text) : [],
      layout,
    };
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
