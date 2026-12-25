export const ERROR_MESSAGES = {
  INVALID_FILE: 'This file cannot be read. Upload a PDF, JPEG or PNG of 10 MB or less.',
  TOO_MANY_PAGES: 'This PDF has too many pages. The limit is 10 pages.',
  OCR_FAILED: 'We could not read the text in this file. Try a clearer copy.',
  OCR_TIMEOUT: 'Reading the file took too long. Please try again.',
  NO_TEXT: 'No readable notice was found. For a scanned PDF, upload a photo (JPEG or PNG) of the page instead.',
  NOT_ENGLISH: 'No readable notice was found. This demo supports English notices only.',
  NOT_NOTICE: 'This does not look like a government or agency notice, so we did not summarize it.',
  TOO_LONG: 'This notice is too long for the demo.',
  MASKING_FAILED: 'We could not protect the personal details, so we stopped. Please try again.',
  MODEL_BLOCKED: 'This notice could not be processed safely.',
  MODEL_INVALID: 'We could not create a reliable summary. Please try again.',
  EXPIRED: 'This result has expired. Please upload the notice again.',
  INTERNAL: 'Something went wrong. Please try again.',
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

/** Codes that mean our system failed, as opposed to the input being unsuitable. */
export const SYSTEM_ERRORS: ReadonlySet<ErrorCode> = new Set(['OCR_TIMEOUT', 'MASKING_FAILED', 'INTERNAL']);

export const isErrorCode = (v: unknown): v is ErrorCode => typeof v === 'string' && Object.hasOwn(ERROR_MESSAGES, v);
export const messageFor = (code: unknown): string => ERROR_MESSAGES[isErrorCode(code) ? code : 'INTERNAL'];
