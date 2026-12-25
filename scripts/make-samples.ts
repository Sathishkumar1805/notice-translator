// Writes the fictional sample notices as PDF and PNG files. Every name, number and agency is invented.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { SAMPLES } from './samples';

const OUT = 'public/samples';
mkdirSync(OUT, { recursive: true });

async function pdf(text: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([612, 792]);
  page.drawText(text, { x: 56, y: 736, size: 11, font, lineHeight: 15, maxWidth: 500 });
  return doc.save();
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 850, height: 1100 } });
const index = [];
for (const sample of SAMPLES) {
  const file = `fictional-${sample.id}.${sample.format}`;
  if (sample.format === 'pdf') writeFileSync(`${OUT}/${file}`, await pdf(sample.text));
  else {
    await page.setContent('<body style="margin:0;padding:60px;font:18px/1.5 Georgia,serif;white-space:pre-wrap"></body>');
    await page.locator('body').evaluate((body, text) => (body.textContent = text), sample.text);
    await page.screenshot({ path: `${OUT}/${file}`, fullPage: true });
  }
  index.push({ file, title: sample.title, type: sample.format === 'pdf' ? 'application/pdf' : 'image/png', text: sample.text });
}
await browser.close();
writeFileSync(`${OUT}/index.json`, JSON.stringify(index, null, 2));
console.log(`Wrote ${index.length} samples`);
