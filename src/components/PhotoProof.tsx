import { useEffect, useRef, useState } from 'react';
import { boxesFor, type Layout } from '../../shared/photo';
import type { Range } from '../../shared/sentences';
import styles from './ResultView.module.css';

/** iPhones leave a canvas blank above about 16 million pixels. This is well below, and still sharp. */
const MAX_PIXELS = 4_000_000;

/** The reader's own photo, turned upright, with the chosen sentences marked. It never leaves the page. */
export function PhotoProof({ photo, layout, ranges }: { photo: Blob; layout: Layout; ranges: Range[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<ImageBitmap>();

  useEffect(() => {
    let current = true;
    // Applies the camera's rotation tag, as the text reader does.
    void createImageBitmap(photo).then((bitmap) => current && setImage(bitmap), () => undefined);
    return () => {
      current = false;
    };
  }, [photo]);

  useEffect(() => {
    const target = canvas.current;
    const context = target?.getContext('2d');
    if (!image || !target || !context) return;
    const sideways = layout.turn % 180 !== 0;
    const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (image.width * image.height)));
    const [width, height] = [image.width * scale, image.height * scale];
    target.width = sideways ? height : width;
    target.height = sideways ? width : height;
    context.translate(target.width / 2, target.height / 2);
    context.rotate((layout.turn * Math.PI) / 180);
    context.drawImage(image, -width / 2, -height / 2, width, height);
    context.setTransform(1, 0, 0, 1, 0, 0);

    const boxes = boxesFor(ranges, layout.words);
    // Multiply keeps the ink readable under the marker.
    context.globalCompositeOperation = 'multiply';
    context.fillStyle = '#ffe066';
    for (const b of boxes) {
      const pad = b.height * target.height * 0.2;
      context.fillRect(b.x * target.width - pad, b.y * target.height - pad, b.width * target.width + pad * 2, b.height * target.height + pad * 2);
    }
    context.globalCompositeOperation = 'source-over';
    const box = frame.current;
    if (boxes[0] && box) {
      box.scrollTo?.({ top: boxes[0].y * target.clientHeight - box.clientHeight / 3, behavior: 'instant' });
      box.scrollIntoView?.({ block: 'nearest' });
    }
  }, [image, layout, ranges]);

  return (
    <div className={styles.photo} ref={frame} tabIndex={0}>
      <canvas ref={canvas} role="img" aria-label="Your photo of the letter. The same words are in the text below." />
    </div>
  );
}
