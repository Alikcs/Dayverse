import { describe, expect, it } from 'vitest';
import { createSnapshot } from '../../domain/snapshot';
import type { StorageLike } from '../../ports/storage';
import { getStateKey, getStorageNamespace, SnapshotRepository } from './snapshotRepository';

class MemoryStorage implements StorageLike {
  values = new Map<string, string>();
  failWrites = false;
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.failWrites) throw new DOMException('Full', 'QuotaExceededError');
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}
const now = new Date('2026-12-09T12:00:00Z');
const id = 'a4d25b7f-ecdf-4b99-949a-78c95c21f55f';
function setup() {
  const storage = new MemoryStorage();
  const repository = new SnapshotRepository(storage, getStorageNamespace('/repo/'), {
    now: () => now,
  });
  return { storage, repository, initial: createSnapshot(now, id) };
}

describe('local snapshot persistence', () => {
  it('isolates nested Pages apps and index.html paths consistently', () => {
    expect(getStateKey('/')).toBe('dayverse:/:state');
    expect(getStateKey('/repo/index.html')).toBe(getStateKey('/repo/'));
    expect(getStateKey('/repo')).toBe(getStateKey('/repo/'));
    expect(getStateKey('/one/')).not.toBe(getStateKey('/two/'));
  });

  it('round-trips an initial snapshot and a revisioned profile update', () => {
    const { repository, initial } = setup();
    expect(repository.load()).toBeNull();
    repository.save(initial, null);
    const changed = {
      ...initial,
      revision: 1,
      data: { ...initial.data, profile: { ...initial.data.profile, displayName: 'Анна' } },
    };
    repository.save(changed, 0);
    expect(repository.load()).toEqual(changed);
  });

  it('does not overwrite broken JSON or an unsupported version', () => {
    const { repository, storage, initial } = setup();
    for (const raw of ['{broken', JSON.stringify({ ...initial, schemaVersion: 99 })]) {
      storage.setItem(repository.key, raw);
      expect(() => repository.load()).toThrow();
      expect(() => repository.save(initial, null)).toThrow();
      expect(storage.getItem(repository.key)).toBe(raw);
    }
  });

  it('preserves the prior snapshot if storage quota rejects a write', () => {
    const { repository, storage, initial } = setup();
    repository.save(initial, null);
    storage.failWrites = true;
    expect(() => repository.save({ ...initial, revision: 1 }, 0)).toThrow('не сохранены');
    expect(repository.load()).toEqual(initial);
  });

  it('rejects a stale revision and an installation replaced by reset', () => {
    const { repository, storage, initial } = setup();
    repository.save(initial, null);
    repository.save({ ...initial, revision: 1 }, 0);
    expect(() => repository.save({ ...initial, revision: 1 }, 0)).toThrow('другой вкладке');
    storage.setItem(
      repository.key,
      JSON.stringify({ ...initial, installationId: '733c1347-569d-4414-9f35-df1cbbac69be' }),
    );
    expect(() => repository.save({ ...initial, revision: 1 }, 0)).toThrow('другой вкладке');
  });

  it('removes only this app snapshot', () => {
    const { repository, storage, initial } = setup();
    repository.save(initial, null);
    storage.setItem('another-app', 'keep');
    repository.remove();
    expect(repository.load()).toBeNull();
    expect(storage.getItem('another-app')).toBe('keep');
  });

  it('resets malformed data with one replacement and preserves it if the replacement fails', () => {
    const { repository, storage, initial } = setup();
    storage.setItem(repository.key, '{broken original');
    storage.failWrites = true;
    expect(() => repository.replaceForReset(initial)).toThrow('не сохранены');
    expect(storage.getItem(repository.key)).toBe('{broken original');
    storage.failWrites = false;
    expect(repository.replaceForReset(initial)).toEqual(initial);
    expect(repository.load()).toEqual(initial);
  });
});
