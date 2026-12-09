import { describe, expect, it } from 'vitest';
import { EditorLease } from './editorLease';

describe('single editor compatibility lease', () => {
  it('blocks the second editor and lets it acquire an expired lease', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
    };
    let time = 0;
    const first = new EditorLease(storage, 'test', 'first', () => time, 100);
    const second = new EditorLease(storage, 'test', 'second', () => time, 100);
    expect(first.acquire()).toBe(true);
    expect(second.acquire()).toBe(false);
    time = 101;
    expect(second.acquire()).toBe(true);
    expect(first.owns()).toBe(false);
    first.release();
    expect(second.owns()).toBe(true);
  });
});
