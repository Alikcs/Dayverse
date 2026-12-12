import type { Snapshot } from '../../domain/models';
import { validateSnapshot, ValidationError } from '../../domain/snapshot';
import type { Clock, StorageLike } from '../../ports/storage';

export class PersistenceError extends Error {
  constructor(
    message: string,
    public readonly code: 'unavailable' | 'quota' | 'corrupt' | 'conflict',
  ) {
    super(message);
    this.name = 'PersistenceError';
  }
}

export function getStorageNamespace(pathname: string): string {
  let base = pathname.replace(/\/index\.html$/i, '/').replace(/\/+/g, '/');
  if (!base.startsWith('/')) base = `/${base}`;
  if (!base.endsWith('/')) base += '/';
  return `dayverse:${base}`;
}

export function getStateKey(pathname: string): string {
  return `${getStorageNamespace(pathname)}:state`;
}

export function storageError(error: unknown): PersistenceError {
  if (error instanceof PersistenceError) return error;
  if (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  ) {
    return new PersistenceError(
      'Недостаточно места в браузере. Изменения не сохранены. Экспортируйте данные и освободите место.',
      'quota',
    );
  }
  return new PersistenceError(
    'Браузер не разрешает сохранить данные. Проверьте доступ к локальному хранилищу.',
    'unavailable',
  );
}

export class SnapshotRepository {
  readonly key: string;
  constructor(
    private readonly storage: StorageLike,
    namespace: string,
    private readonly clock: Clock = { now: () => new Date() },
  ) {
    this.key = `${namespace}:state`;
  }

  readRaw(): string | null {
    try {
      return this.storage.getItem(this.key);
    } catch (error) {
      throw storageError(error);
    }
  }

  load(): Snapshot | null {
    const raw = this.readRaw();
    if (raw === null) return null;
    if (raw.length > 2_000_000)
      throw new PersistenceError(
        'Локальные данные превышают допустимый размер. Экспортируйте исходный JSON.',
        'corrupt',
      );
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new PersistenceError(
        'Не удалось прочитать локальный JSON. Исходные данные сохранены.',
        'corrupt',
      );
    }
    try {
      return validateSnapshot(value, this.clock.now());
    } catch (error) {
      throw new PersistenceError(
        error instanceof ValidationError ? error.message : 'Локальные данные повреждены.',
        'corrupt',
      );
    }
  }

  matchesSnapshot(snapshot: Snapshot): boolean {
    return JSON.stringify(this.load()) === JSON.stringify(snapshot);
  }

  save(snapshot: Snapshot, expectedRevision: number | null): Snapshot {
    const validated = validateSnapshot(snapshot, this.clock.now());
    const current = this.load();
    if (
      (current?.revision ?? null) !== expectedRevision ||
      (current && current.installationId !== snapshot.installationId)
    ) {
      throw new PersistenceError(
        'Данные изменились в другой вкладке. Перечитайте их перед сохранением; введённые поля пока остаются на экране.',
        'conflict',
      );
    }
    if (current && validated.revision !== current.revision + 1) {
      throw new PersistenceError(
        'Некорректная версия записи. Перечитайте локальные данные.',
        'conflict',
      );
    }
    if (!current && validated.revision !== 0) {
      throw new PersistenceError(
        'Локальные данные удалены в другой вкладке. Перечитайте их.',
        'conflict',
      );
    }
    const raw = JSON.stringify(validated);
    if (raw.length > 2_000_000)
      throw new PersistenceError(
        'Слишком большой объём данных. Изменения не сохранены; экспортируйте JSON.',
        'quota',
      );
    try {
      this.storage.setItem(this.key, raw);
    } catch (error) {
      throw storageError(error);
    }
    return validated;
  }

  remove(): void {
    try {
      this.storage.removeItem(this.key);
    } catch (error) {
      throw storageError(error);
    }
  }

  /** One atomic setItem also works when the previous JSON cannot be parsed. */
  replaceForReset(snapshot: Snapshot): Snapshot {
    const validated = validateSnapshot(snapshot, this.clock.now());
    if (validated.revision !== 0)
      throw new PersistenceError('Сброс должен создавать новый локальный снимок.', 'conflict');
    try {
      this.storage.setItem(this.key, JSON.stringify(validated));
    } catch (error) {
      throw storageError(error);
    }
    return validated;
  }
}
