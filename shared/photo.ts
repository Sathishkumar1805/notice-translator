import type { Range } from './sentences';

/** A word of the photo: where it is in the text, then its box as fractions of the upright photo. */
export type Word = [start: number, end: number, x: number, y: number, width: number, height: number];

export interface Layout {
  /** Degrees clockwise the photo was turned to be read. */
  turn: 0 | 90 | 180 | 270;
  words: Word[];
}

/** Finds where each word the reader saw sits in the text made from the reading. */
export function placeWords(
  text: string,
  words: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }[],
  width: number,
  height: number,
): Word[] {
  const round = (n: number) => Math.round(n * 10_000) / 10_000;
  let from = 0;
  return words.flatMap(({ text: word, bbox }): Word[] => {
    const start = text.indexOf(word, from);
    if (start < 0 || !word) return [];
    from = start + word.length;
    return [[start, from, round(bbox.x0 / width), round(bbox.y0 / height), round((bbox.x1 - bbox.x0) / width), round((bbox.y1 - bbox.y0) / height)]];
  });
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The boxes to mark for some ranges of the text, with words next to each other joined into one. */
export function boxesFor(ranges: Range[], words: Word[]): Box[] {
  const boxes: Box[] = [];
  for (const [start, end, x, y, width, height] of words) {
    if (!ranges.some(([a, b]) => start < b && end > a)) continue;
    const last = boxes.at(-1);
    const sameLine = last && Math.abs(last.y + last.height / 2 - (y + height / 2)) < height / 2;
    if (last && sameLine && x >= last.x && x - (last.x + last.width) < height * 2) {
      const top = Math.min(last.y, y);
      last.height = Math.max(last.y + last.height, y + height) - top;
      last.y = top;
      last.width = x + width - last.x;
    } else boxes.push({ x, y, width, height });
  }
  return boxes;
}
