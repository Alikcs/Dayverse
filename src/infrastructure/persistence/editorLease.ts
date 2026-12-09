import type { StorageLike } from '../../ports/storage';
import { storageError } from './snapshotRepository';

interface Lease {
  owner: string;
  expiresAt: number;
}

/** Compatibility fallback; Web Locks is preferred for transactional writes across tabs. */
export class EditorLease {
  readonly key: string;
  constructor(
    private readonly storage: StorageLike,
    namespace: string,
    private readonly owner: string,
    private readonly now: () => number = Date.now,
    private readonly ttl = 15_000,
  ) {
    this.key = `${namespace}:editor`;
  }

  private read(): Lease | null {
    let raw: string | null;
    try {
      raw = this.storage.getItem(this.key);
    } catch (error) {
      throw storageError(error);
    }
    if (!raw) return null;
    try {
      const value: unknown = JSON.parse(raw);
      if (
        value &&
        typeof value === 'object' &&
        'owner' in value &&
        typeof value.owner === 'string' &&
        'expiresAt' in value &&
        typeof value.expiresAt === 'number' &&
        Number.isFinite(value.expiresAt)
      ) {
        return { owner: value.owner, expiresAt: value.expiresAt };
      }
    } catch {
      /* An invalid expired lease never invalidates user data. */
    }
    return null;
  }

  acquire(): boolean {
    const lease = this.read();
    if (lease && lease.owner !== this.owner && lease.expiresAt > this.now()) return false;
    try {
      this.storage.setItem(
        this.key,
        JSON.stringify({ owner: this.owner, expiresAt: this.now() + this.ttl }),
      );
    } catch (error) {
      throw storageError(error);
    }
    return this.read()?.owner === this.owner;
  }

  owns(): boolean {
    const lease = this.read();
    return lease?.owner === this.owner && lease.expiresAt > this.now();
  }

  renew(): boolean {
    if (this.read()?.owner !== this.owner) return false;
    return this.acquire();
  }

  release(): void {
    if (this.read()?.owner !== this.owner) return;
    try {
      this.storage.removeItem(this.key);
    } catch {
      /* Lease expires without cleanup. */
    }
  }
}
