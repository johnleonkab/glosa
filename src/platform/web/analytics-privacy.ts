/**
 * App addresses contain the names of spaces and documents (`/owner/repo/path/file.md`), which can
 * be private. Analytics only ever sees the shape of the address, never those names.
 */

/** Routes whose address carries no names. Everything else is `/:owner/:repo/*`. */
const PUBLIC_ROUTES = new Set(['', 'settings', 'self-hosting']);

export function redactPath(pathname: string): string {
  const segments = pathname.split('/').filter(Boolean);
  const first = segments[0] ?? '';
  if (PUBLIC_ROUTES.has(first)) return pathname.split(/[?#]/)[0] ?? '/';
  if (segments.length <= 2) return '/[space]';
  return '/[space]/[document]';
}

/** Redacts an address of this app; other addresses (e.g. an external referrer) keep their host only. */
export function redactUrl(value: string, origin: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return value;
  }
  if (url.origin !== origin) return url.origin;
  return origin + redactPath(url.pathname);
}

type Bag = Record<string, unknown>;

const isBag = (value: unknown): value is Bag =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Rewrites, in place, every top-level property that holds an address or a path. */
function redactBag(bag: Bag, origin: string) {
  for (const [key, value] of Object.entries(bag)) {
    if (typeof value !== 'string') continue;
    if (/pathname$/i.test(key)) bag[key] = redactPath(value);
    else if (/(url|referrer)$/i.test(key) && /^https?:\/\//.test(value)) {
      bag[key] = redactUrl(value, origin);
    }
  }
}

/** For PostHog's `before_send`: removes space and document names from an event. */
export function redactEvent<
  T extends { properties?: unknown; $set?: unknown; $set_once?: unknown },
>(event: T, origin: string): T {
  for (const bag of [event.properties, event.$set, event.$set_once]) {
    if (isBag(bag)) redactBag(bag, origin);
  }
  return event;
}
