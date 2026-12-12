import { describe, expect, it } from 'vitest';
import { base64ToBytes, decodeUtf8, encodeUtf8Base64 } from './encoding.ts';
import { fileKind, isEditable } from './files.ts';

describe('encoding', () => {
  it('round-trips non-ASCII Markdown', () => {
    const text = '# Glosa\n\nAñadir «comillas» y emoji ✍️';
    expect(decodeUtf8(base64ToBytes(encodeUtf8Base64(text)))).toBe(text);
  });
  it('detects binary content', () => {
    expect(decodeUtf8(new Uint8Array([0xff, 0xfe, 0x00, 0xc3]))).toBeNull();
  });
});

describe('fileKind', () => {
  it('only treats Markdown as editable', () => {
    expect(isEditable('notes/Plan.MD')).toBe(true);
    expect(isEditable('src/app.ts')).toBe(false);
    expect(fileKind('LICENSE')).toBe('text');
    expect(fileKind('cover.webp')).toBe('image');
    expect(fileKind('archive.zip')).toBe('other');
  });
});
