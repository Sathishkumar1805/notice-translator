import { useCallback, useEffect, useRef, useState } from 'react';
import { ERROR_MESSAGES } from '../shared/errors';
import { STAGES, type Result } from '../shared/schema';
import { checkFile, submitNotice, UserError, waitForResult } from './api';

export type NoticeState =
  | { phase: 'idle' }
  | { phase: 'loading'; step: number }
  | { phase: 'error'; message: string }
  | { phase: 'done'; jobId: string; result: Result; mock: boolean; photo?: File };

export function useNotice() {
  const [state, setState] = useState<NoticeState>({ phase: 'idle' });
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  const process = useCallback(async (getFile: () => Promise<File>) => {
    current.current?.abort();
    const controller = (current.current = new AbortController());
    const set = (next: NoticeState) => !controller.signal.aborted && setState(next);
    try {
      set({ phase: 'loading', step: 0 });
      const file = await getFile();
      const problem = checkFile(file);
      if (problem) return set({ phase: 'error', message: problem });
      const jobId = await submitNotice(file);
      set({ phase: 'loading', step: 1 });
      const view = await waitForResult(jobId, controller.signal, (stage) =>
        set({ phase: 'loading', step: STAGES.indexOf(stage) + 1 }),
      );
      if (view.result) set({ phase: 'done', jobId, result: view.result, mock: view.mock ?? false, photo: file.type.startsWith('image/') ? file : undefined });
      else set({ phase: 'error', message: view.message ?? ERROR_MESSAGES.INTERNAL });
    } catch (error) {
      set({ phase: 'error', message: error instanceof UserError ? error.message : ERROR_MESSAGES.INTERNAL });
    }
  }, []);

  return { state, process };
}
