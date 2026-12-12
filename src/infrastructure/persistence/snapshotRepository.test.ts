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

  it('migrates schema 1 in memory preserving profile/avatar/namespace and upgrades on first atomic save', () => {
    const { repository, storage, initial } = setup();
    const avatarAssetId = '1c120f0b-9fc9-4be7-82f7-457e0ca1ecf3';
    const legacy = {
      ...initial,
      schemaVersion: 1,
      revision: 7,
      data: {
        profile: {
          ...initial.data.profile,
          displayName: 'Анна',
          avatarAssetId,
          interestCategoryIds: ['science'],
        },
        settings: initial.data.settings,
        onboardingDismissed: true,
      },
    };
    const raw = JSON.stringify(legacy);
    storage.setItem(repository.key, raw);
    const migrated = repository.load()!;
    expect(migrated.schemaVersion).toBe(4);
    expect(migrated.revision).toBe(7);
    expect(migrated.installationId).toBe(legacy.installationId);
    expect(migrated.updatedAt).toBe(legacy.updatedAt);
    expect(migrated.data.profile).toEqual(legacy.data.profile);
    expect(migrated.data.events).toEqual([]);
    expect(migrated.data.habits).toEqual([]);
    expect(migrated.data.habitChecks).toEqual([]);
    expect(migrated.data.dailyResults).toEqual([]);
    expect(storage.getItem(repository.key)).toBe(raw);
    expect(repository.matchesSnapshot(migrated)).toBe(true);
    storage.failWrites = true;
    expect(() => repository.save({ ...migrated, revision: 8 }, 7)).toThrow('не сохранены');
    expect(storage.getItem(repository.key)).toBe(raw);
    storage.failWrites = false;
    repository.save({ ...migrated, revision: 8 }, 7);
    expect(JSON.parse(storage.getItem(repository.key)!).schemaVersion).toBe(4);
    expect(repository.load()?.data.profile.avatarAssetId).toBe(avatarAssetId);
  });

  it('does not migrate corrupt legacy data or silently accept unknown legacy fields', () => {
    const { repository, storage, initial } = setup();
    for (const data of [
      {
        profile: { ...initial.data.profile, birthDate: '2027-01-01' },
        settings: initial.data.settings,
        onboardingDismissed: true,
      },
      { ...initial.data },
    ]) {
      const raw = JSON.stringify({ ...initial, schemaVersion: 1, data });
      storage.setItem(repository.key, raw);
      expect(() => repository.load()).toThrow();
      expect(storage.getItem(repository.key)).toBe(raw);
    }
  });
});
