// MOCK ONLY. Stands in for Guardrails and Bedrock so the app and evaluation run without AWS.
import { findAmounts, findDates, findDeadlines } from './extract';
import type { Services } from './pipeline';

export const mockServices: Services = {
  async findPii(text) {
    const patterns: [string, RegExp][] = [
      ['EMAIL', /[\w.+-]+@[\w-]+\.[\w.]+/g],
      ['PHONE', /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g],
      ['NAME', /(?<=^Dear )[A-Z][a-z]+(?: [A-Z][a-z]+)*/gm],
    ];
    return patterns.flatMap(([type, re]) => [...text.matchAll(re)].map((m) => ({ type, match: m[0] })));
  },
  async callModel(maskedText) {
    const amounts = findAmounts(maskedText).map((a) => a.raw);
    const dates = findDates(maskedText).map((d) => d.raw);
    const deadlines = findDeadlines(maskedText).map((d) => d.raw);
    return JSON.stringify({
      what_it_says: `This is a notice from a public office. ${dates.map((d) => `It lists ${d}.`).join(' ')}`.trim(),
      what_you_must_do: ['Read the letter.', 'Act on time.'],
      deadline: deadlines.length ? `${deadlines.join('. ')}.` : null,
      amounts,
      agency_contact: maskedText.match(/\[PHONE_1\]/)?.[0] ?? null,
    });
  },
};
