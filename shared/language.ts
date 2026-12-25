import { detect } from 'tinyld';

export function isEnglish(text: string): boolean {
  // Numbers and symbols carry no language signal.
  const words = text.replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  return detect(words.slice(0, 5000)) === 'en';
}
