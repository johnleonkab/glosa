/** The server refuses more than this (server/recap.ts keeps the same number). */
export const MAX_MATERIAL_CHARS = 120_000;

/** The recap as the AI writes it. Plain text only: it is never rendered as Markdown or HTML. */
export interface RecapSummary {
  /** One or two sentences with the gist. */
  overview: string;
  points: {
    title: string;
    detail: string;
    /** Ids of the versions and proposals it comes from (V1, P12). */
    sources: string[];
  }[];
}

export class RecapError extends Error {
  readonly reason: 'busy' | 'signed-out' | 'failed';
  constructor(reason: RecapError['reason']) {
    super(`The recap could not be written (${reason}).`);
    this.name = 'RecapError';
    this.reason = reason;
  }
}

/** Asks the AI for a recap. Throws RecapError. */
export type RecapWriter = (request: {
  language: 'es' | 'en';
  material: string;
}) => Promise<RecapSummary>;
