import { describe, expect, it } from 'vitest';
import { redactEvent, redactPath, redactUrl } from './analytics-privacy.ts';

const ORIGIN = 'https://glosa.example';

describe('redactPath', () => {
  it('keeps routes that carry no names', () => {
    expect(redactPath('/')).toBe('/');
    expect(redactPath('/settings/account')).toBe('/settings/account');
    expect(redactPath('/self-hosting')).toBe('/self-hosting');
  });

  it('hides space and document names', () => {
    expect(redactPath('/acme/secret-plans')).toBe('/[space]');
    expect(redactPath('/acme/secret-plans/q3/launch.md')).toBe('/[space]/[document]');
  });
});

describe('redactUrl', () => {
  it('redacts this app and drops the query', () => {
    expect(redactUrl(`${ORIGIN}/acme/plans/a.md?x=1#h`, ORIGIN)).toBe(
      `${ORIGIN}/[space]/[document]`,
    );
  });

  it('keeps only the host of other sites', () => {
    expect(redactUrl('https://github.com/acme/plans/issues/3', ORIGIN)).toBe('https://github.com');
  });
});

describe('redactEvent', () => {
  it('rewrites addresses in properties and person properties', () => {
    const event = {
      properties: {
        $current_url: `${ORIGIN}/acme/plans/a.md`,
        $pathname: '/acme/plans/a.md',
        $prev_pageview_pathname: '/acme/plans',
        $referrer: `${ORIGIN}/acme/plans`,
        scope: 'selection',
      },
      $set_once: {
        $initial_current_url: `${ORIGIN}/acme/plans/a.md`,
        $initial_pathname: '/acme/plans',
      },
    };
    expect(redactEvent(event, ORIGIN)).toEqual({
      properties: {
        $current_url: `${ORIGIN}/[space]/[document]`,
        $pathname: '/[space]/[document]',
        $prev_pageview_pathname: '/[space]',
        $referrer: `${ORIGIN}/[space]`,
        scope: 'selection',
      },
      $set_once: {
        $initial_current_url: `${ORIGIN}/[space]/[document]`,
        $initial_pathname: '/[space]',
      },
    });
  });
});
