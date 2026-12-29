// @vitest-environment node
import { readFileSync } from 'node:fs';
import { Jimp, JimpMime } from 'jimp';
import { describe, expect, it } from 'vitest';
import { textFromImage } from '../amplify/functions/extract-text';
import { boxesFor, placeWords, type Word } from '../shared/photo';

describe('marks on the photo', () => {
  it('finds words in the text, including an amount the reader split', () => {
    const box = { x0: 10, y0: 20, x1: 30, y1: 40 };
    const words = placeWords('Pay $316.00 now', ['Pay', '$31', '6.00', 'now'].map((text) => ({ text, bbox: box })), 100, 200);
    expect(words.map(([a, b]) => [a, b])).toEqual([[0, 3], [4, 7], [7, 11], [12, 15]]);
    expect(words[0]!.slice(2)).toEqual([0.1, 0.1, 0.2, 0.1]);
  });
  it('joins neighbors on one line and keeps lines apart', () => {
    const words: Word[] = [[0, 3, 0.1, 0.1, 0.1, 0.02], [4, 7, 0.21, 0.1, 0.1, 0.02], [8, 11, 0.1, 0.2, 0.1, 0.02]];
    expect(boxesFor([[0, 11]], words)).toHaveLength(2);
    expect(boxesFor([[4, 7]], words)).toEqual([{ x: 0.21, y: 0.1, width: 0.1, height: 0.02 }]);
  });
  it('keeps words apart on a small photo', async () => {
    const { text } = await textFromImage(readFileSync('public/samples/fictional-parking-citation.png'));
    expect(text).toContain('A vehicle registered');
  }, 60_000);
  it('reads a grainy 12 megapixel photo in seconds, not minutes', async () => {
    const picture = await Jimp.read(readFileSync('public/samples/fictional-water-shutoff.png'));
    picture.resize({ w: 3024, h: 4032 });
    const { data } = picture.bitmap;
    // Repeatable grain: the same picture on every run.
    for (let i = 0, seed = 7; i < data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      for (let c = 0; c < 3; c++) data[i + c] = Math.max(0, Math.min(255, data[i + c]! + (seed % 220) - 110));
    }
    const { text } = await textFromImage(await picture.getBuffer(JimpMime.jpeg, { quality: 80 }));
    expect(text).toContain('$184.50');
    expect(text).toContain('March 5, 2027');
  }, 60_000);
  it('reads a sideways photo without cutting off the top', async () => {
    const picture = await Jimp.read(readFileSync('public/samples/fictional-water-shutoff.png'));
    const sideways = await picture.rotate(90).getBuffer(JimpMime.png);
    const { text, layout } = await textFromImage(sideways);
    expect(text).toContain('MAPLE HARBOR WATER OFFICE');
    expect(text).toContain('Notice date: February 1, 2027');
    expect(layout!.turn).toBe(90);
    const [, , x, y] = layout!.words[0]!;
    expect(x).toBeLessThan(0.2);
    expect(y).toBeLessThan(0.2);
  }, 60_000);
  it.each([['a', 1], ['a 24 megapixel', 5.1]])('reads %s phone photo saved sideways with a little-endian rotation tag', async (_, size) => {
    const picture = await Jimp.read(readFileSync('public/samples/fictional-water-shutoff.png'));
    if (size > 1) picture.scale(size);
    process.stdout.write(`pixels ${picture.bitmap.width * picture.bitmap.height}\n`);
    const jpeg = await picture.rotate(90).getBuffer(JimpMime.jpeg);
    // A camera tag: "II" for little-endian, then orientation 6, "turn a quarter clockwise".
    const tag = Buffer.from('ffe100224578696600004949' + '2a000800000001001201030001000000' + '0600000000000000', 'hex');
    const { text, layout } = await textFromImage(Buffer.concat([jpeg.subarray(0, 2), tag, jpeg.subarray(2)]));
    expect(text).toContain('MAPLE HARBOR WATER OFFICE');
    expect(layout!.turn).toBe(0);
  }, 120_000);
});
