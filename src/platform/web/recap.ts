import { RecapError, type RecapSummary, type RecapWriter } from '../../core/recap/types.ts';
import { CSRF_HEADER } from './auth.ts';

/** Asks the Glosa server, which holds the Gemini key, to write a recap. */
export const writeRecap: RecapWriter = async (request) => {
  let res: Response;
  try {
    res = await fetch('/api/recap', {
      method: 'POST',
      headers: { ...CSRF_HEADER, 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(request),
    });
  } catch {
    throw new RecapError('failed');
  }
  if (res.ok) return (await res.json()) as RecapSummary;
  throw new RecapError(res.status === 401 ? 'signed-out' : res.status === 503 ? 'busy' : 'failed');
};
